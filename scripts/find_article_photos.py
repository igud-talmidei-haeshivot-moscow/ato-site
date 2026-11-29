import base64
import csv
import html
import io
import json
import os
import re
import sys
import time
from urllib.parse import urlparse

import requests

# ================= КОНФИГУРАЦИЯ =================
USER_AGENT = (
    "ATO-PhotoFinder/1.0 "
    "(https://igud-talmidei-haeshivot-moscow.github.io/ato-site/; contact: @ATO_Moscow)"
)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "").strip()
TG_BOT_TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
TG_CHAT_ID = os.environ.get("TG_CHAT_ID", "").strip()

# Опциональные расширения (работает и без них)
PEXELS_API_KEY = os.environ.get("PEXELS_API_KEY", "").strip()
PHOTO_BANK_CSV_URL = os.environ.get("PHOTO_BANK_CSV_URL", "").strip()

ARTICLE_TITLE = os.environ.get("ARTICLE_TITLE", "").strip()
ARTICLE_SOURCE = os.environ.get("ARTICLE_SOURCE", "").strip()
ARTICLE_RUBRIC = os.environ.get("ARTICLE_RUBRIC", "").strip()
PHOTO_COUNT = max(1, min(6, int(os.environ.get("PHOTO_COUNT", "4") or "4")))


# ================= ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ =================
def strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def extract_drive_file_id(url: str) -> str:
    match = re.search(r"(?:drive\.google\.com/file/d/|[?&]id=)([a-zA-Z0-9_-]+)", url or "")
    return match.group(1) if match else ""


def extract_google_doc_id(url: str) -> str:
    match = re.search(r"docs\.google\.com/document/d/([a-zA-Z0-9_-]+)", url or "")
    return match.group(1) if match else ""


def detect_image_mime(data: bytes) -> str:
    if len(data) < 12:
        return ""
    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return ""


def fetch_image_bytes(url: str, max_bytes: int = 16 * 1024 * 1024, timeout: int = 25) -> tuple[bytes, str]:
    headers = {"User-Agent": USER_AGENT, "Accept": "image/*,*/*;q=0.8"}
    resp = requests.get(url, headers=headers, timeout=timeout, allow_redirects=True)
    resp.raise_for_status()
    data = resp.content
    if len(data) > max_bytes:
        raise RuntimeError(f"Файл слишком большой ({len(data) // (1024 * 1024)} МБ)")
    mime = detect_image_mime(data)
    if not mime:
        raise RuntimeError("Ответ сервера не является картинкой JPG/PNG/WebP")
    return data, mime


def load_article_input(source_input: str) -> tuple[str, bytes | None, str]:
    """Принимает ссылку на Google Док, ссылку на PDF в Google Диске или обычный текст."""
    raw = (source_input or "").strip()
    if not raw:
        return "", None, "только заголовок"

    doc_id = extract_google_doc_id(raw)
    if doc_id:
        export_url = f"https://docs.google.com/document/d/{doc_id}/export?format=txt"
        resp = requests.get(export_url, headers={"User-Agent": USER_AGENT}, timeout=45, allow_redirects=True)
        resp.raise_for_status()
        text = resp.text.lstrip("\ufeff").strip()
        if text.lower().startswith("<!doctype html") or "<html" in text[:400].lower():
            raise RuntimeError(
                "Google Документ недоступен для скачивания. Откройте доступ «Все, у кого есть ссылка (Читатель)»."
            )
        return text[:25000], None, "Google Документ"

    drive_id = extract_drive_file_id(raw)
    if drive_id:
        dl_url = f"https://drive.google.com/uc?export=download&confirm=t&id={drive_id}"
        resp = requests.get(dl_url, headers={"User-Agent": USER_AGENT}, timeout=60, allow_redirects=True)
        resp.raise_for_status()
        data = resp.content
        if data.startswith(b"%PDF"):
            if len(data) > 18 * 1024 * 1024:
                raise RuntimeError("PDF превышает 18 МБ — сожмите файл перед анализом.")
            return "", data, "PDF с Google Диска"
        text = data.decode("utf-8", errors="ignore").strip()
        if text.lower().startswith("<!doctype html") or "<html" in text[:400].lower():
            raise RuntimeError(
                "Файл на Google Диске закрыт. Откройте доступ «Все, у кого есть ссылка»."
            )
        return text[:25000], None, "Текстовый файл с Google Диска"

    return raw[:25000], None, "Текст из поля запуска"


# ================= GEMINI API (ДИНАМИЧЕСКИЙ ВЫБОР МОДЕЛИ) =================
def discover_gemini_models() -> list[str]:
    candidates: list[str] = []
    if GEMINI_MODEL:
        candidates.append(GEMINI_MODEL)

    try:
        resp = requests.get(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={GEMINI_API_KEY}",
            timeout=20,
        )
        if resp.ok:
            models = resp.json().get("models", [])
            scored: list[tuple[int, str]] = []
            for m in models:
                name = m.get("name", "").replace("models/", "")
                methods = m.get("supportedGenerationMethods", [])
                if "generateContent" not in methods:
                    continue
                low = name.lower()
                if "flash" not in low:
                    continue
                if any(bad in low for bad in ("tts", "audio", "image", "embedding", "live", "thinking", "lite")):
                    continue
                score = 50
                if "2.5-flash" in low:
                    score = 100
                elif "2.0-flash" in low:
                    score = 90
                elif "flash-latest" in low:
                    score = 80
                if "preview" in low or "exp" in low:
                    score -= 10
                scored.append((score, name))
            scored.sort(key=lambda x: (-x[0], x[1]))
            for _, name in scored:
                if name not in candidates:
                    candidates.append(name)
    except Exception as exc:
        print(f"Предупреждение: не удалось получить список моделей Gemini: {exc}")

    for fallback in ("gemini-2.5-flash", "gemini-flash-latest", "gemini-2.0-flash"):
        if fallback not in candidates:
            candidates.append(fallback)
    return candidates[:5]


def parse_json_response(text: str) -> dict:
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        return json.loads(cleaned)
    except json.JSONDecodeError:
        match = re.search(r"\{[\s\S]*\}", cleaned)
        if match:
            return json.loads(match.group(0))
        raise


def call_gemini(parts: list[dict], temperature: float = 0.25, timeout: int = 180) -> dict:
    models = discover_gemini_models()
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": temperature,
            "responseMimeType": "application/json",
        },
    }
    last_error = "Неизвестная ошибка Gemini API"

    for model_name in models:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        for attempt in range(2):
            try:
                resp = requests.post(
                    endpoint,
                    params={"key": GEMINI_API_KEY},
                    json=payload,
                    timeout=timeout,
                )
                if resp.status_code == 200:
                    data = resp.json()
                    cand = (data.get("candidates") or [{}])[0]
                    out_parts = cand.get("content", {}).get("parts", [])
                    out_text = "".join(p.get("text", "") for p in out_parts).strip()
                    if not out_text:
                        raise RuntimeError("Gemini вернул пустой ответ")
                    return parse_json_response(out_text)
                if resp.status_code in (429, 500, 502, 503, 504):
                    last_error = f"{model_name} HTTP {resp.status_code}: {resp.text[:200]}"
                    time.sleep(3 * (attempt + 1))
                    continue
                last_error = f"{model_name} HTTP {resp.status_code}: {resp.text[:250]}"
                break
            except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as exc:
                last_error = f"{model_name} сеть/таймаут: {exc}"
                time.sleep(3)
            except Exception as exc:
                last_error = f"{model_name} ошибка парсинга: {exc}"
                break

    raise RuntimeError(f"Не удалось получить JSON от Gemini: {last_error}")


# ================= ШАГ 1: ВИЗУАЛЬНЫЙ ПЛАН СТАТЬИ =================
def plan_visuals_with_gemini(
    title: str,
    rubric: str,
    text_content: str,
    pdf_bytes: bytes | None,
    photo_count: int,
) -> dict:
    slot_count = 2 if photo_count <= 3 else 3
    prompt = f"""Ты — арт-директор и бильд-редактор хасидского журнала учеников ешивы «Кунтрес Тмимим» (сообщество АТО • Томхей Тмимим Москва, Хабад).

Проанализируй статью и составь точный план подбора фотографий для вёрстки на A4, чтобы материал не выглядел «сухо».

ДАННЫЕ СТАТЬИ:
- Название: {title or "(определи из текста)"}
- Рубрика: {rubric or "Авто"}

ПРАВИЛА СОСТАВЛЕНИЯ ЗАПРОСОВ:
1. Пиши поисковые запросы СТРОГО НА АНГЛИЙСКОМ ЯЗЫКЕ (2–5 слов, максимально конкретные предметы, места или исторические имена).
2. Для исторических личностей Хабада, дат, мест, синагог, свитков и старых книг давай точные запросы в `wikimedia_queries` (пример: "Rabbi Sholom DovBer Schneersohn", "770 Eastern Parkway Brooklyn", "Torah scroll parchment", "Lubavitch synagogue historical", "old Hebrew book pages").
3. Для атмосферных и предметных кадров давай конкретные визуальные образы в `stock_queries` — НИКАКОЙ абстракции вроде "spirituality" или "soul". Используй живые предметы и сцены: "open antique book warm light", "shabbat candles glowing dark", "vintage leather books library", "old pocket watch wooden desk", "dramatic rain clouds sea", "menorah hanukkah flames".
4. Избегай тем, которые приведут к чужой религиозной символике (кресты, церкви, иконы, буддизм, рождественские ёлки) или неуместным стоковым портретам.
5. Если статья чисто философская/абстрактная и реальных исторических кадров к ней почти нет, укажи `article_type: "abstract"` и всё равно подбери сильные предметные/атмосферные образы + в `abstract_note` подскажи, какую книжную гравюру стоит сгенерировать при желании.
6. Подготовь ровно {slot_count} визуальных слота в тексте (например: открывающее фото в начало, середина к конкретному эпизоду, финальный акцент).

Верни строго JSON такого формата:
{{
  "summary": "1–2 коротких предложения о чём статья",
  "article_type": "historical | atmospheric | mixed | abstract",
  "abstract_note": "Короткий совет редактору (пустая строка, если реальных фото достаточно)",
  "slots": [
    {{
      "id": 1,
      "placement_ru": "Куда лучше поставить в вёрстке (коротко, 4–10 слов)",
      "caption_ru": "Готовая журнальная подпись под фото на русском (без кавычек вокруг)",
      "wikimedia_queries": ["exact english query 1", "exact english query 2"],
      "stock_queries": ["atmospheric english query 1", "atmospheric english query 2"],
      "bank_keywords": ["ключевое слово 1", "ключевое слово 2"]
    }}
  ]
}}"""

    parts: list[dict] = [{"text": prompt}]
    if pdf_bytes:
        parts.append(
            {
                "inline_data": {
                    "mime_type": "application/pdf",
                    "data": base64.b64encode(pdf_bytes).decode("ascii"),
                }
            }
        )
    elif text_content:
        parts.append({"text": f"\n\nТЕКСТ / ОПИСАНИЕ СТАТЬИ:\n{text_content}"})

    return call_gemini(parts, temperature=0.35, timeout=180)


# ================= ШАГ 2: ПОИСК КАНДИДАТОВ ПО ИСТОЧНИКАМ =================
def search_photo_bank(keywords: list[str], slot_id: int) -> list[dict]:
    """Опциональный поиск по вашей будущей вкладке Photo_Bank в Google Таблице."""
    if not PHOTO_BANK_CSV_URL or not keywords:
        return []
    results: list[dict] = []
    try:
        resp = requests.get(PHOTO_BANK_CSV_URL, timeout=20)
        resp.raise_for_status()
        rows = list(csv.reader(io.StringIO(resp.content.decode("utf-8-sig", errors="replace"))))
        kw_lower = [k.lower().strip() for k in keywords if k.strip()]
        for row in rows[1:]:
            if len(row) < 3:
                continue
            name, tags, url = row[0].strip(), row[1].strip(), row[2].strip()
            desc = row[3].strip() if len(row) > 3 else ""
            if not url:
                continue
            haystack = f"{name} {tags} {desc}".lower()
            score = sum(1 for k in kw_lower if k in haystack)
            if score <= 0:
                continue
            drive_id = extract_drive_file_id(url)
            direct_url = f"https://lh3.googleusercontent.com/d/{drive_id}" if drive_id else url
            results.append(
                {
                    "source": "ATO Photo Bank",
                    "slot_id": slot_id,
                    "title": name or "Фото из архива АТО",
                    "thumb_url": direct_url,
                    "full_url": direct_url,
                    "page_url": url,
                    "width": 2000,
                    "height": 1500,
                    "license": "Собственный архив АТО",
                    "priority": 3 + score,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Photo Bank: {exc}")
    return results[:4]


def search_wikimedia(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    """Бесплатный поиск по Wikimedia Commons без API-ключа."""
    results: list[dict] = []
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrsearch": f"{query} filetype:bitmap",
        "gsrnamespace": 6,
        "gsrlimit": limit,
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": 800,
    }
    try:
        resp = requests.get(
            "https://commons.wikimedia.org/w/api.php",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=25,
        )
        resp.raise_for_status()
        pages = resp.json().get("query", {}).get("pages", {})
        for page in pages.values():
            infos = page.get("imageinfo") or []
            if not infos:
                continue
            ii = infos[0]
            mime = (ii.get("mime") or "").lower()
            if mime not in ("image/jpeg", "image/png"):
                continue
            w = int(ii.get("width") or 0)
            h = int(ii.get("height") or 0)
            if w < 700 or h < 450:
                continue
            ratio = w / max(h, 1)
            if ratio < 0.45 or ratio > 2.4:
                continue
            full_url = ii.get("url", "")
            thumb_url = ii.get("thumburl") or full_url
            if not full_url:
                continue
            meta = ii.get("extmetadata") or {}
            lic = strip_html((meta.get("LicenseShortName") or {}).get("value", "Wikimedia Commons"))
            raw_title = (page.get("title") or "").replace("File:", "").rsplit(".", 1)[0]
            results.append(
                {
                    "source": "Wikimedia Commons",
                    "slot_id": slot_id,
                    "title": raw_title[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": ii.get("descriptionurl", full_url),
                    "width": w,
                    "height": h,
                    "license": lic[:60],
                    "priority": 2 if w >= 1200 else 1,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Wikimedia ({query}): {exc}")
    return results


def search_openverse(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    """Бесплатный поиск атмосферных CC-фото через Openverse без API-ключа."""
    results: list[dict] = []
    params = {
        "q": query,
        "page_size": limit,
        "mature": "false",
    }
    try:
        resp = requests.get(
            "https://api.openverse.org/v1/images/",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=20,
        )
        if resp.status_code != 200:
            print(f"Openverse HTTP {resp.status_code} для '{query}'")
            return []
        for item in resp.json().get("results", []):
            full_url = (item.get("url") or "").strip()
            thumb_url = (item.get("thumbnail") or full_url).strip()
            if not full_url:
                continue
            w = int(item.get("width") or 0)
            h = int(item.get("height") or 0)
            if w and h:
                if w < 1000 or h < 650:
                    continue
                ratio = w / max(h, 1)
                if ratio < 0.5 or ratio > 2.3:
                    continue
            lic = f"CC {item.get('license', '').upper()}".strip()
            results.append(
                {
                    "source": f"Openverse ({item.get('source', 'cc')})",
                    "slot_id": slot_id,
                    "title": strip_html(item.get("title") or query)[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": item.get("foreign_landing_url") or full_url,
                    "width": w,
                    "height": h,
                    "license": lic[:60],
                    "priority": 2 if w >= 1400 else 1,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Openverse ({query}): {exc}")
    return results


def search_pexels(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    """Опциональный поиск по Pexels (включается, если задан секрет PEXELS_API_KEY)."""
    if not PEXELS_API_KEY:
        return []
    results: list[dict] = []
    try:
        resp = requests.get(
            "https://api.pexels.com/v1/search",
            params={"query": query, "per_page": limit},
            headers={"Authorization": PEXELS_API_KEY, "User-Agent": USER_AGENT},
            timeout=20,
        )
        resp.raise_for_status()
        for photo in resp.json().get("photos", []):
            w = int(photo.get("width") or 0)
            h = int(photo.get("height") or 0)
            if w < 1200 or h < 800:
                continue
            src = photo.get("src") or {}
            full_url = src.get("large2x") or src.get("original") or ""
            thumb_url = src.get("medium") or src.get("large") or full_url
            if not full_url:
                continue
            results.append(
                {
                    "source": "Pexels",
                    "slot_id": slot_id,
                    "title": (photo.get("alt") or query)[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": photo.get("url") or full_url,
                    "width": w,
                    "height": h,
                    "license": "Pexels Free License",
                    "priority": 3,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Pexels ({query}): {exc}")
    return results


def collect_candidates(plan: dict) -> list[dict]:
    seen_urls: set[str] = set()
    pool: list[dict] = []

    def add_items(items: list[dict]) -> None:
        for item in items:
            key = item["full_url"].split("?")[0]
            if key in seen_urls:
                continue
            seen_urls.add(key)
            pool.append(item)

    for slot in plan.get("slots", []):
        slot_id = int(slot.get("id", 1))
        add_items(search_photo_bank(slot.get("bank_keywords") or [], slot_id))

        for q in (slot.get("wikimedia_queries") or [])[:2]:
            add_items(search_wikimedia(q, slot_id, limit=4))
            time.sleep(0.3)

        for q in (slot.get("stock_queries") or [])[:2]:
            if PEXELS_API_KEY:
                add_items(search_pexels(q, slot_id, limit=4))
            add_items(search_openverse(q, slot_id, limit=4))
            time.sleep(0.3)

    # Сортируем по приоритету и разрешению, равномерно беря кандидатов со всех слотов
    pool.sort(key=lambda x: (-x.get("priority", 1), -(x.get("width", 0) * x.get("height", 0))))
    by_slot: dict[int, list[dict]] = {}
    for item in pool:
        by_slot.setdefault(item["slot_id"], []).append(item)

    balanced: list[dict] = []
    max_candidates = 12
    round_idx = 0
    while len(balanced) < max_candidates:
        added_any = False
        for s_id in sorted(by_slot.keys()):
            if round_idx < len(by_slot[s_id]):
                balanced.append(by_slot[s_id][round_idx])
                added_any = True
                if len(balanced) >= max_candidates:
                    break
        if not added_any:
            break
        round_idx += 1
    return balanced


# ================= ШАГ 3: GEMINI VISION «КОШЕРНЫЙ» И ПОЛИГРАФИЧЕСКИЙ ФИЛЬТР =================
def curate_candidates_with_vision(
    title: str,
    rubric: str,
    plan: dict,
    candidates: list[dict],
    photo_count: int,
) -> list[dict]:
    if not candidates:
        return []

    slots_desc = json.dumps(plan.get("slots", []), ensure_ascii=False, indent=2)
    intro_prompt = f"""Ты — строгий главный бильд-редактор хасидского журнала ешивы «Кунтрес Тмимим» (АТО • Москва, Хабад).
Ниже даны пронумерованные кандидаты фото для статьи «{title}» (рубрика: {rubric or "Авто"}).

СУТЬ СТАТЬИ:
{plan.get("summary", "")}

ПЛАН СЛОТОВ В СТАТЬЕ:
{slots_desc}

ЖЁСТКИЙ ЧЕК-ЛИСТ ОТСЕВА (ОТКЛОНЯЙ БЕЗ ЖАЛОСТИ, ЕСЛИ ЕСТЬ ХОТЯ БЫ ОДИН ПУНКТ):
1. Любая нееврейская религиозная символика: кресты, церкви, иконы, статуи, мечети, буддийские символы, рождественские ёлки/венок.
2. Нескромные изображения (женщины в нескромной одежде, пляжи, романтика, неуместные портреты) — строго стандарты цниюта хасидской ешивы.
3. Водяные знаки, логотипы стоков, крупный посторонний текст поверх фото, мемы, коллажи, грязные кривые сканы, обрезанные головы.
4. Дешёвые «офисные» стоки (улыбающиеся люди в костюмах, рукопожатия, искусственные позы) и кадры мимо темы статьи.
5. Искажённый/бессмысленный ивритский текст или ошибки в святых предметах (если заметны).

ЗАДАЧА:
Выбери до {photo_count} ЛУЧШИХ и наиболее РАЗНООБРАЗНЫХ фотографий (желательно закрыть разные слоты статьи, не брать два почти одинаковых кадра).
Если достойных кадров меньше {photo_count} — верни только действительно хорошие (оценка 7–10). Если все плохие — верни пустой список `selected: []`.

Верни строго JSON:
{{
  "selected": [
    {{
      "candidate_num": 1,
      "slot_id": 1,
      "score": 9,
      "placement_ru": "Куда поставить в статье",
      "caption_ru": "Готовая аккуратная журнальная подпись на русском",
      "why_ru": "1 короткое предложение, почему кадр сильный и подходит"
    }}
  ],
  "rejected_summary_ru": "Кратко (1 строка), почему отсеяны остальные"
}}"""

    parts: list[dict] = [{"text": intro_prompt}]
    loaded_map: dict[int, dict] = {}
    num = 0

    for cand in candidates:
        try:
            img_bytes, mime = fetch_image_bytes(cand["thumb_url"], max_bytes=5 * 1024 * 1024, timeout=20)
        except Exception as exc:
            print(f"Пропуск превью ({cand['source']}): {exc}")
            continue

        num += 1
        loaded_map[num] = cand
        res_str = f"{cand['width']}×{cand['height']} px" if cand.get("width") else "размер не указан"
        parts.append(
            {
                "text": (
                    f"\n--- КАНДИДАТ #{num} ---\n"
                    f"Источник: {cand['source']} | Разрешение: {res_str} | Целевой слот: {cand['slot_id']}\n"
                    f"Название: {cand['title']}"
                )
            }
        )
        parts.append(
            {
                "inline_data": {
                    "mime_type": mime,
                    "data": base64.b64encode(img_bytes).decode("ascii"),
                }
            }
        )

    if not loaded_map:
        return []

    verdict = call_gemini(parts, temperature=0.2, timeout=180)
    picks: list[dict] = []
    used_nums: set[int] = set()

    for sel in verdict.get("selected", []):
        c_num = int(sel.get("candidate_num", 0))
        if c_num not in loaded_map or c_num in used_nums:
            continue
        used_nums.add(c_num)
        base = dict(loaded_map[c_num])
        base["score"] = sel.get("score", 8)
        base["placement_ru"] = sel.get("placement_ru") or "По смыслу в тексте"
        base["caption_ru"] = sel.get("caption_ru") or base["title"]
        base["why_ru"] = sel.get("why_ru") or ""
        picks.append(base)
        if len(picks) >= photo_count:
            break

    return picks


# ================= ПУБЛИЧНАЯ ФУНКЦИЯ (ГОТОВА ДЛЯ ЭТАПА 2 — TELEGRAM-БОТА) =================
def find_best_photos_for_article(
    title: str,
    source_input: str = "",
    rubric: str = "",
    photo_count: int = 4,
) -> tuple[dict, list[dict], str]:
    text_content, pdf_bytes, source_label = load_article_input(source_input)
    print(f"Источник статьи: {source_label}")

    print("1/3. Gemini составляет визуальный план статьи...")
    plan = plan_visuals_with_gemini(title, rubric, text_content, pdf_bytes, photo_count)

    print("2/3. Поиск кандидатов (Photo Bank / Wikimedia / Openverse / Pexels)...")
    candidates = collect_candidates(plan)
    print(f"Найдено уникальных кандидатов для проверки: {len(candidates)}")

    print("3/3. Gemini Vision проверяет кандидатов по редакционному фильтру...")
    picks = curate_candidates_with_vision(title, rubric, plan, candidates, photo_count)
    print(f"Одобрено фотографий: {len(picks)}")

    return plan, picks, source_label


# ================= ОТПРАВКА В ЗАКРЫТЫЙ КАНАЛ РЕДАКЦИИ TELEGRAM =================
def tg_send_message(text: str) -> None:
    resp = requests.post(
        f"https://api.telegram.org/bot{TG_BOT_TOKEN}/sendMessage",
        json={
            "chat_id": TG_CHAT_ID,
            "text": text[:4000],
            "parse_mode": "HTML",
            "disable_web_page_preview": True,
        },
        timeout=30,
    )
    if not resp.ok:
        raise RuntimeError(f"Telegram sendMessage HTTP {resp.status_code}: {resp.text[:300]}")


def make_safe_filename(index: int, title: str, mime: str) -> str:
    ext = ".png" if mime == "image/png" else ".webp" if mime == "image/webp" else ".jpg"
    slug = re.sub(r"[^a-zA-Z0-9]+", "_", title).strip("_").lower()[:36] or "article"
    return f"ato_photo_{index}_{slug}{ext}"


def send_results_to_telegram(title: str, rubric: str, plan: dict, picks: list[dict], source_label: str) -> None:
    safe_title = html.escape(title or "Без названия")
    safe_rubric = html.escape(rubric or "Авто")
    safe_summary = html.escape(plan.get("summary") or "")
    abstract_note = (plan.get("abstract_note") or "").strip()

    header_lines = [
        f"📸 <b>Подбор фото для статьи: «{safe_title}»</b>",
        f"<i>Рубрика: {safe_rubric} • Источник: {html.escape(source_label)}</i>",
    ]
    if safe_summary:
        header_lines.append(f"\n{safe_summary}")
    if abstract_note:
        header_lines.append(f"\n💡 <b>Совет арт-директора:</b> {html.escape(abstract_note)}")

    if not picks:
        header_lines.append(
            "\n⚠️ Подходящих реальных фото после строгой проверки не нашлось. "
            "Для этой статьи лучше сгенерировать книжную гравюру/иллюстрацию под палитру разворота."
        )
        tg_send_message("\n".join(header_lines))
        return

    header_lines.append(
        f"\nОтобрано вариантов: <b>{len(picks)}</b>. "
        "Файлы ниже отправлены <b>без сжатия</b> — можно сразу скачивать и отдавать в <code>article-typesetter</code>."
    )
    tg_send_message("\n".join(header_lines))

    for idx, pick in enumerate(picks, 1):
        w, h = int(pick.get("width") or 0), int(pick.get("height") or 0)
        if w and h:
            quality_badge = "✅ Годно для печати A4" if max(w, h) >= 1200 else "⚠️ Архивное разрешение (лучше небольшим блоком)"
            res_line = f"{w}×{h} px • {quality_badge}"
        else:
            res_line = "Оригинал без сжатия"

        caption = (
            f"<b>Вариант #{idx}</b> (оценка {pick['score']}/10)\n"
            f"📍 <b>Куда поставить:</b> {html.escape(pick['placement_ru'])}\n"
            f"📝 <b>Подпись:</b> {html.escape(pick['caption_ru'])}\n"
            f"💬 {html.escape(pick['why_ru'])}\n"
            f"📐 {html.escape(res_line)}\n"
            f"🔗 {html.escape(pick['source'])} ({html.escape(pick['license'])})"
        )[:1000]

        reply_markup = json.dumps(
            {"inline_keyboard": [[{"text": "Страница источника ↗", "url": pick["page_url"]}]]},
            ensure_ascii=False,
        )

        # Пытаемся скачать оригинал без сжатия; если сервер не отдал — берём превью
        img_bytes = b""
        mime = ""
        for url_try in (pick["full_url"], pick["thumb_url"]):
            try:
                img_bytes, mime = fetch_image_bytes(url_try, max_bytes=16 * 1024 * 1024, timeout=35)
                break
            except Exception as exc:
                print(f"Не удалось скачать {url_try}: {exc}")

        if img_bytes:
            fname = make_safe_filename(idx, pick["title"], mime)
            resp = requests.post(
                f"https://api.telegram.org/bot{TG_BOT_TOKEN}/sendDocument",
                data={
                    "chat_id": TG_CHAT_ID,
                    "caption": caption,
                    "parse_mode": "HTML",
                    "reply_markup": reply_markup,
                },
                files={"document": (fname, img_bytes, mime)},
                timeout=60,
            )
            if not resp.ok:
                print(f"sendDocument не сработал ({resp.status_code}), пробую sendPhoto...")
                resp2 = requests.post(
                    f"https://api.telegram.org/bot{TG_BOT_TOKEN}/sendPhoto",
                    data={
                        "chat_id": TG_CHAT_ID,
                        "caption": caption,
                        "parse_mode": "HTML",
                        "reply_markup": reply_markup,
                    },
                    files={"photo": (fname, img_bytes, mime)},
                    timeout=60,
                )
                if not resp2.ok:
                    tg_send_message(f"{caption}\nПрямая ссылка: {html.escape(pick['full_url'])}")
        else:
            tg_send_message(f"{caption}\nПрямая ссылка: {html.escape(pick['full_url'])}")

        time.sleep(1.0)


# ================= ТОЧКА ВХОДА =================
def main() -> int:
    for var_name, val in [
        ("GEMINI_API_KEY", GEMINI_API_KEY),
        ("TG_BOT_TOKEN", TG_BOT_TOKEN),
        ("TG_CHAT_ID", TG_CHAT_ID),
    ]:
        if not val:
            print(f"Ошибка: не задан секрет {var_name}", file=sys.stderr)
            return 1

    if not ARTICLE_TITLE and not ARTICLE_SOURCE:
        print("Ошибка: укажите хотя бы название статьи или ссылку/текст.", file=sys.stderr)
        return 1

    plan, picks, source_label = find_best_photos_for_article(
        title=ARTICLE_TITLE,
        source_input=ARTICLE_SOURCE,
        rubric=ARTICLE_RUBRIC,
        photo_count=PHOTO_COUNT,
    )
    send_results_to_telegram(ARTICLE_TITLE, ARTICLE_RUBRIC, plan, picks, source_label)
    print("Готово! Подборка отправлена в Telegram-канал редакции.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
