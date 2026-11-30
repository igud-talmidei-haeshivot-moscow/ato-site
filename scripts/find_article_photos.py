import base64
import concurrent.futures
import csv
import html
import io
import json
import os
import re
import sys
import time
from urllib.parse import quote_plus, urljoin

import requests

# ================= КОНФИГУРАЦИЯ =================
USER_AGENT = (
    "ATO-PhotoFinder/1.2 "
    "(https://igud-talmidei-haeshivot-moscow.github.io/ato-site/; contact: @ATO_Moscow)"
)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "").strip()
TG_BOT_TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
TG_CHAT_ID = os.environ.get("TG_CHAT_ID", "").strip()

# Опциональные расширения
PEXELS_API_KEY = os.environ.get("PEXELS_API_KEY", "").strip()
PHOTO_BANK_CSV_URL = os.environ.get("PHOTO_BANK_CSV_URL", "").strip()

ARTICLE_TITLE = os.environ.get("ARTICLE_TITLE", "").strip()
ARTICLE_SOURCE = os.environ.get("ARTICLE_SOURCE", "").strip()
ARTICLE_RUBRIC = os.environ.get("ARTICLE_RUBRIC", "").strip()
PHOTO_COUNT = max(1, min(6, int(os.environ.get("PHOTO_COUNT", "4") or "4")))

_PHOTO_BANK_CACHE: list[dict] | None = None


# ================= ВСПОМОГАТЕЛЬНЫЕ ФУНКЦИИ =================
def strip_html(raw: str) -> str:
    text = re.sub(r"<[^>]+>", " ", raw or "")
    text = html.unescape(text)
    return re.sub(r"\s+", " ", text).strip()


def normalize_ru(text: str) -> str:
    clean = (text or "").lower().replace("ё", "е")
    clean = re.sub(r"[^a-zа-я0-9]+", " ", clean)
    return re.sub(r"\s+", " ", clean).strip()


def extract_drive_file_id(url: str) -> str:
    match = re.search(
        r"(?:drive\.google\.com/file/d/|lh3\.googleusercontent\.com/d/|[?&]id=)([a-zA-Z0-9_-]+)",
        url or "",
    )
    return match.group(1) if match else ""


def extract_google_doc_id(url: str) -> str:
    match = re.search(r"docs\.google\.com/document/d/([a-zA-Z0-9_-]+)", url or "")
    return match.group(1) if match else ""


def upgrade_image_urls(raw_url: str) -> tuple[str, str]:
    """Превращает превью Google Drive / CDN в пару (thumb_url, full_url) высокого качества."""
    clean = (raw_url or "").strip()
    if not clean:
        return "", ""
    drive_id = extract_drive_file_id(clean)
    if drive_id:
        return (
            f"https://lh3.googleusercontent.com/d/{drive_id}=w800",
            f"https://lh3.googleusercontent.com/d/{drive_id}=s0",
        )
    if "googleusercontent.com/" in clean:
        base = re.sub(r"=[swh]\d+[^/?#]*$", "", clean)
        return f"{base}=w800", f"{base}=s0"
    return clean, clean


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


# ================= ЗАГРУЗКА СВОЕЙ МЕДИАТЕКИ (PHOTO_BANK CSV) =================
def load_photo_bank_rows(force_reload: bool = False) -> list[dict]:
    global _PHOTO_BANK_CACHE
    if _PHOTO_BANK_CACHE is not None and not force_reload:
        return _PHOTO_BANK_CACHE

    if not PHOTO_BANK_CSV_URL:
        _PHOTO_BANK_CACHE = []
        return []

    rows_parsed: list[dict] = []
    try:
        resp = requests.get(PHOTO_BANK_CSV_URL, headers={"User-Agent": USER_AGENT}, timeout=20)
        resp.raise_for_status()
        raw_rows = list(csv.reader(io.StringIO(resp.content.decode("utf-8-sig", errors="replace"))))
        for idx, row in enumerate(raw_rows[1:], 1):
            if len(row) < 3:
                continue
            name = (row[0] or "").strip()
            folder_tags = (row[1] or "").strip()
            url = (row[2] or "").strip()
            notes = (row[3] or "").strip() if len(row) > 3 else ""
            drive_page = (row[4] or "").strip() if len(row) > 4 else url
            if not url:
                continue

            drive_id = extract_drive_file_id(url) or extract_drive_file_id(drive_page)
            if drive_id:
                thumb_url = f"https://lh3.googleusercontent.com/d/{drive_id}=w800"
                full_url = f"https://lh3.googleusercontent.com/d/{drive_id}=s0"
                page_url = drive_page or f"https://drive.google.com/file/d/{drive_id}/view"
            else:
                thumb_url = url
                full_url = url
                page_url = drive_page or url

            rows_parsed.append(
                {
                    "row_id": idx,
                    "name": name or f"Фото #{idx}",
                    "folder": folder_tags,
                    "notes": notes,
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": page_url,
                    "haystack": normalize_ru(f"{name} {folder_tags} {notes}"),
                }
            )
        print(f"Загружено фото из Медиатеки АТО (Photo_Bank): {len(rows_parsed)}")
    except Exception as exc:
        print(f"Предупреждение при загрузке Photo_Bank: {exc}")

    _PHOTO_BANK_CACHE = rows_parsed
    return rows_parsed


def format_bank_catalog_for_prompt(bank_rows: list[dict], max_items: int = 120) -> str:
    if not bank_rows:
        return ""
    lines = []
    for item in bank_rows[:max_items]:
        note_part = f" | Теги: {item['notes']}" if item["notes"] else ""
        lines.append(f"[#{item['row_id']}] Папка: {item['folder']} | Файл: {item['name']}{note_part}")
    return "\n".join(lines)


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
    bank_rows: list[dict] | None = None,
) -> dict:
    slot_count = 2 if photo_count <= 3 else 3
    catalog_text = format_bank_catalog_for_prompt(bank_rows or [])
    bank_section = ""
    if catalog_text:
        bank_section = f"""

ДОСТУПНАЯ СОБСТВЕННАЯ МЕДИАТЕКА ЖУРНАЛА АТО (высший приоритет!):
Ниже список реальных файлов на Google Диске редакции. Если для слота подходят папки/фото из Медиатеки (например, «Фото Ребе», «Фото Ребе Раяца», «Разные фото» и т.д.) — ОБЯЗАТЕЛЬНО укажи до 3 подходящих номеров в `bank_row_ids` (числами без #) и русские ключевые слова в `bank_keywords`.
{catalog_text}
"""

    prompt = f"""Ты — арт-директор и бильд-редактор хасидского журнала учеников ешивы «Кунтрес Тмимим» (сообщество АТО • Томхей Тмимим Москва, Хабад).

Проанализируй статью и составь точный план подбора фотографий для вёрстки на A4, чтобы материал не выглядел «сухо».

ДАННЫЕ СТАТЬИ:
- Название: {title or "(определи из текста)"}
- Рубрика: {rubric or "Авто"}
{bank_section}
ПРАВИЛА СОСТАВЛЕНИЯ ЗАПРОСОВ:
1. Пиши внешние поисковые запросы (`rebbedrive_queries`, `wikimedia_queries`, `stock_queries`) СТРОГО НА АНГЛИЙСКОМ ЯЗЫКЕ (2–4 слова, максимально конкретные).
2. В `rebbedrive_queries` дай 1–2 точных запроса для фотоархива Хабада RebbeDrive (например: "19 Kislev", "Farbrengen", "770", "Sukkos", "Chanukah", "Dollars", "Tanya", "Yeshiva", "Simchas Torah", "5750"). Если статья не связана с Ребе/Хабадом напрямую, всё равно укажи близкий хасидский сюжет (например, "Farbrengen" или "Study").
3. В `wikimedia_queries` дай 1–2 запроса для исторических мест, предыдущих Ребе, старинных книг и свитков.
4. В `stock_queries` дай 1–2 предметных атмосферных запроса без абстракций (пример: "open antique book warm light", "shabbat candles glowing dark").
5. В `bank_keywords` пиши короткие ключевые слова НА РУССКОМ (например: "Ребе", "Раяц", "770", "развороты"), а в `bank_row_ids` — номера подходящих файлов из каталога Медиатеки выше.
6. Подготовь ровно {slot_count} визуальных слота в тексте.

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
      "bank_row_ids": [1, 2],
      "bank_keywords": ["Ребе", "развороты"],
      "rebbedrive_queries": ["19 Kislev", "Farbrengen"],
      "wikimedia_queries": ["exact english query 1"],
      "stock_queries": ["atmospheric english query 1"]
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

    return call_gemini(parts, temperature=0.3, timeout=180)


# ================= ШАГ 2: ПОИСК КАНДИДАТОВ ПО ИСТОЧНИКАМ =================
def _bank_item_to_candidate(item: dict, slot_id: int, priority: int) -> dict:
    folder_label = f" ({item['folder']})" if item.get("folder") else ""
    return {
        "source": f"Медиатека АТО{folder_label}",
        "is_own_bank": True,
        "slot_id": slot_id,
        "title": item["name"],
        "thumb_url": item["thumb_url"],
        "full_url": item["full_url"],
        "page_url": item["page_url"],
        "width": 0,
        "height": 0,
        "license": "Собственная Медиатека АТО",
        "priority": priority,
    }


def search_photo_bank(
    keywords: list[str],
    slot_id: int,
    bank_rows: list[dict] | None = None,
    selected_row_ids: list[int] | None = None,
) -> list[dict]:
    """Поиск по вашей Медиатеке АТО (лист Photo_Bank): сначала точные ID от Gemini, затем по корням слов."""
    rows = bank_rows if bank_rows is not None else load_photo_bank_rows()
    if not rows:
        return []

    by_id = {r["row_id"]: r for r in rows}
    picked: list[dict] = []
    used_ids: set[int] = set()

    for raw_id in selected_row_ids or []:
        try:
            r_id = int(raw_id)
        except (TypeError, ValueError):
            continue
        if r_id in by_id and r_id not in used_ids:
            used_ids.add(r_id)
            picked.append(_bank_item_to_candidate(by_id[r_id], slot_id, priority=15))

    tokens: list[str] = []
    for kw in keywords or []:
        for w in normalize_ru(kw).split():
            if len(w) >= 3:
                tokens.append(w)
                if len(w) >= 6:
                    tokens.append(w[:5])
                elif len(w) == 5:
                    tokens.append(w[:4])
    tokens = list(dict.fromkeys(tokens))

    scored: list[tuple[int, dict]] = []
    if tokens:
        for item in rows:
            if item["row_id"] in used_ids:
                continue
            hay = item["haystack"]
            score = sum(1 for t in tokens if t in hay)
            if score > 0:
                scored.append((score, item))
        scored.sort(key=lambda x: -x[0])

    for score, item in scored[:4]:
        used_ids.add(item["row_id"])
        picked.append(_bank_item_to_candidate(item, slot_id, priority=12 + min(score, 3)))

    return picked[:5]


# ================= ПОИСК ПО REBBEDRIVE.COM/PHOTOS =================
def _walk_json_for_images(node, out: list[dict], depth: int = 0) -> None:
    if depth > 12 or len(out) >= 40:
        return
    if isinstance(node, dict):
        img_url = ""
        title = ""
        page_url = ""
        for k, v in node.items():
            kl = str(k).lower()
            if isinstance(v, str):
                if any(ext in v.lower() for ext in (".jpg", ".jpeg", ".png", ".webp", "googleusercontent.com", "rebbedrive")):
                    if v.startswith("http") or v.startswith("/"):
                        if "logo" not in v.lower() and "icon" not in v.lower():
                            if not img_url or "large" in kl or "full" in kl or "original" in kl or "src" in kl:
                                img_url = v
                if kl in ("title", "caption", "name", "description", "alt", "event") and 2 <= len(v.strip()) <= 180:
                    if not title:
                        title = v.strip()
                if kl in ("url", "link", "href", "slug", "path") and ("/photo" in v.lower() or "drive.google" in v.lower()):
                    page_url = v.strip()
            elif isinstance(v, (dict, list)):
                _walk_json_for_images(v, out, depth + 1)

        if img_url:
            out.append({"raw_url": img_url, "title": title, "page_url": page_url})
    elif isinstance(node, list):
        for item in node:
            _walk_json_for_images(item, out, depth + 1)


def _search_rebbedrive_http(query: str) -> list[dict]:
    """Быстрый поиск по RebbeDrive через HTTP + __NEXT_DATA__ / HTML."""
    found: list[dict] = []
    urls_to_try = [
        f"https://www.rebbedrive.com/photos?q={quote_plus(query)}",
        f"https://www.rebbedrive.com/photos?search={quote_plus(query)}",
    ]
    for target_url in urls_to_try:
        try:
            resp = requests.get(target_url, headers={"User-Agent": USER_AGENT}, timeout=15, allow_redirects=True)
            if not resp.ok:
                continue
            html_text = resp.text

            # 1. Пробуем распарсить JSON состояние страницы (Next.js __NEXT_DATA__)
            next_match = re.search(
                r'<script[^>]*id="__NEXT_DATA__"[^>]*>([\s\S]*?)</script>',
                html_text,
                flags=re.IGNORECASE,
            )
            if next_match:
                try:
                    data_tree = json.loads(next_match.group(1))
                    _walk_json_for_images(data_tree, found)
                except Exception:
                    pass

            # 2. Ищем прямые ссылки на картинки / Google Drive в HTML
            for m in re.finditer(
                r'https?://(?:lh3\.googleusercontent\.com/d/[a-zA-Z0-9_-]+(?:=[a-zA-Z0-9_-]+)?|[^"\'\s<>]+\.(?:jpg|jpeg|png|webp))',
                html_text,
                flags=re.IGNORECASE,
            ):
                u = m.group(0)
                if any(bad in u.lower() for bad in ("logo", "icon", "favicon", "avatar", "sprite", "og-image")):
                    continue
                found.append({"raw_url": u, "title": query, "page_url": target_url})

            if found:
                break
        except Exception as exc:
            print(f"RebbeDrive HTTP ({query}): {exc}")

    return found


def search_rebbedrive_batch(slot_queries: list[tuple[int, str]], per_query_limit: int = 4) -> list[dict]:
    """Ищет фото на rebbedrive.com/photos по списку (slot_id, query): сначала HTTP, затем headless Chromium."""
    if not slot_queries:
        return []

    raw_hits: list[tuple[int, str, dict]] = []
    seen_urls: set[str] = set()

    def register_hit(slot_id: int, query: str, item: dict) -> None:
        raw_u = urljoin("https://www.rebbedrive.com", item.get("raw_url") or "")
        if not raw_u.startswith("http"):
            return
        thumb_u, full_u = upgrade_image_urls(raw_u)
        dedup_key = full_u.split("?")[0].split("=")[0]
        if dedup_key in seen_urls:
            return
        seen_urls.add(dedup_key)
        page_u = urljoin("https://www.rebbedrive.com", item.get("page_url") or f"/photos?q={quote_plus(query)}")
        raw_hits.append(
            (
                slot_id,
                query,
                {
                    "title": (item.get("title") or query)[:140],
                    "thumb_url": thumb_u,
                    "full_url": full_u,
                    "page_url": page_u,
                },
            )
        )

    # Этап 1: быстрый HTTP-поиск
    for slot_id, q in slot_queries:
        items = _search_rebbedrive_http(q)
        for it in items[:per_query_limit]:
            register_hit(slot_id, q, it)

    # Этап 2: если страница рендерится на клиенте через JS — запускаем headless Chromium
    if len(raw_hits) < 2:
        try:
            from playwright.sync_api import sync_playwright

            with sync_playwright() as p:
                browser = p.chromium.launch(headless=True)
                context = browser.new_context(
                    user_agent=USER_AGENT,
                    viewport={"width": 1440, "height": 1000},
                )
                page = context.new_page()

                for slot_id, q in slot_queries:
                    try:
                        search_url = f"https://www.rebbedrive.com/photos?q={quote_plus(q)}"
                        page.goto(search_url, wait_until="networkidle", timeout=25000)
                        page.wait_for_timeout(1500)

                        # Если на странице есть поле поиска — дополнительно вводим запрос в него
                        search_input = page.locator(
                            'input[type="search"], input[placeholder*="Search" i], input[placeholder*="Поиск" i], input[type="text"]'
                        ).first
                        if search_input.count() > 0:
                            try:
                                search_input.fill(q)
                                search_input.press("Enter")
                                page.wait_for_timeout(2200)
                            except Exception:
                                pass

                        # Небольшая прокрутка для подгрузки lazy-load карточек
                        page.evaluate("window.scrollBy(0, 1200)")
                        page.wait_for_timeout(1000)

                        extracted = page.evaluate(
                            """() => {
                              const out = [];
                              const imgs = Array.from(document.querySelectorAll('img'));
                              for (const img of imgs) {
                                const src = img.currentSrc || img.src || img.getAttribute('data-src') || '';
                                if (!src || src.startsWith('data:')) continue;
                                const rect = img.getBoundingClientRect();
                                const w = img.naturalWidth || rect.width || 0;
                                const h = img.naturalHeight || rect.height || 0;
                                if (w < 160 || h < 120) continue;
                                const low = src.toLowerCase();
                                if (low.includes('logo') || low.includes('icon') || low.includes('avatar')) continue;

                                const linkEl = img.closest('a');
                                const cardEl = img.closest('figure, article, [class*="card" i], [class*="photo" i], [class*="item" i], div');
                                const caption = (
                                  img.alt ||
                                  (cardEl ? cardEl.innerText : '') ||
                                  ''
                                ).replace(/\\s+/g, ' ').trim().slice(0, 140);

                                out.push({
                                  raw_url: src,
                                  title: caption,
                                  page_url: linkEl ? linkEl.href : window.location.href
                                });
                              }
                              return out;
                            }"""
                        )
                        added_for_q = 0
                        for it in extracted:
                            before = len(raw_hits)
                            register_hit(slot_id, q, it)
                            if len(raw_hits) > before:
                                added_for_q += 1
                            if added_for_q >= per_query_limit:
                                break
                    except Exception as exc:
                        print(f"RebbeDrive Playwright ({q}): {exc}")

                browser.close()
        except ImportError:
            print("Playwright не установлен — использую только HTTP-поиск по RebbeDrive.")
        except Exception as exc:
            print(f"Предупреждение RebbeDrive browser: {exc}")

    results: list[dict] = []
    for slot_id, q, data in raw_hits:
        results.append(
            {
                "source": "RebbeDrive",
                "is_own_bank": True,
                "slot_id": slot_id,
                "title": data["title"] or f"RebbeDrive: {q}",
                "thumb_url": data["thumb_url"],
                "full_url": data["full_url"],
                "page_url": data["page_url"],
                "width": 0,
                "height": 0,
                "license": "RebbeDrive Archive",
                "priority": 11,
            }
        )
    print(f"Найдено кандидатов на RebbeDrive: {len(results)}")
    return results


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
            timeout=20,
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
                    "is_own_bank": False,
                    "slot_id": slot_id,
                    "title": raw_title[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": ii.get("descriptionurl", full_url),
                    "width": w,
                    "height": h,
                    "license": lic[:60],
                    "priority": 3 if w >= 1200 else 2,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Wikimedia ({query}): {exc}")
    return results


def search_openverse(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    """Бесплатный поиск атмосферных CC-фото через Openverse без API-ключа."""
    results: list[dict] = []
    params = {"q": query, "page_size": limit, "mature": "false"}
    try:
        resp = requests.get(
            "https://api.openverse.org/v1/images/",
            params=params,
            headers={"User-Agent": USER_AGENT},
            timeout=15,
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
                    "is_own_bank": False,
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
            timeout=15,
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
                    "is_own_bank": False,
                    "slot_id": slot_id,
                    "title": (photo.get("alt") or query)[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": photo.get("url") or full_url,
                    "width": w,
                    "height": h,
                    "license": "Pexels Free License",
                    "priority": 4,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Pexels ({query}): {exc}")
    return results


def collect_candidates(plan: dict, bank_rows: list[dict] | None = None) -> list[dict]:
    seen_urls: set[str] = set()
    own_pool: list[dict] = []
    ext_pool: list[dict] = []

    def add_items(items: list[dict]) -> None:
        for item in items:
            key = item["full_url"].split("?")[0].split("=")[0]
            if key in seen_urls:
                continue
            seen_urls.add(key)
            if item.get("is_own_bank"):
                own_pool.append(item)
            else:
                ext_pool.append(item)

    rebbedrive_tasks: list[tuple[int, str]] = []
    for slot in plan.get("slots", []):
        slot_id = int(slot.get("id", 1))
        add_items(
            search_photo_bank(
                slot.get("bank_keywords") or [],
                slot_id,
                bank_rows=bank_rows,
                selected_row_ids=slot.get("bank_row_ids") or [],
            )
        )
        for q in (slot.get("rebbedrive_queries") or [])[:2]:
            rebbedrive_tasks.append((slot_id, q))

    # Поиск по RebbeDrive (одной сессией на все слоты)
    if rebbedrive_tasks:
        add_items(search_rebbedrive_batch(rebbedrive_tasks[:4], per_query_limit=4))

    # Параллельный опрос остальных внешних источников
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        futures = []
        for slot in plan.get("slots", []):
            slot_id = int(slot.get("id", 1))
            for q in (slot.get("wikimedia_queries") or [])[:2]:
                futures.append(ex.submit(search_wikimedia, q, slot_id, 4))
            for q in (slot.get("stock_queries") or [])[:2]:
                if PEXELS_API_KEY:
                    futures.append(ex.submit(search_pexels, q, slot_id, 4))
                futures.append(ex.submit(search_openverse, q, slot_id, 3))
        for fut in concurrent.futures.as_completed(futures):
            try:
                add_items(fut.result())
            except Exception as exc:
                print(f"Предупреждение при внешнем поиске: {exc}")

    own_pool.sort(key=lambda x: -x.get("priority", 1))
    ext_pool.sort(key=lambda x: (-x.get("priority", 1), -(x.get("width", 0) * x.get("height", 0))))

    # Берём до 8 приоритетных кадров (Медиатека АТО + RebbeDrive), остальное (до 14) добираем из внешних
    balanced: list[dict] = own_pool[:8]
    by_slot: dict[int, list[dict]] = {}
    for item in ext_pool:
        by_slot.setdefault(item["slot_id"], []).append(item)

    max_candidates = 14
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

    print(
        f"В проверку Vision идёт: приоритетных (Медиатека АТО / RebbeDrive) — {len(own_pool[:8])}, "
        f"дополнительных — {len(balanced) - len(own_pool[:8])}"
    )
    return balanced


# ================= ШАГ 3: GEMINI VISION «КОШЕРНЫЙ» И ПОЛИГРАФИЧЕСКИЙ ФИЛЬТР =================
def _download_thumb(cand: dict) -> tuple[dict, bytes, str] | None:
    try:
        img_bytes, mime = fetch_image_bytes(cand["thumb_url"], max_bytes=5 * 1024 * 1024, timeout=12)
        return cand, img_bytes, mime
    except Exception as exc:
        print(f"Пропуск превью ({cand['source']}): {exc}")
        return None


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

ПРИОРИТЕТ ХАСИДСКИХ АРХИВОВ:
Кандидаты с источником «Медиатека АТО» и «RebbeDrive» — это аутентичные хасидские фотоархивы (Ребе, 770, фарбренгены, события Хабада). При хорошем качестве и соответствии теме ОТДАВАЙ ИМ ПРЕДПОЧТЕНИЕ. Но если конкретное фото не подходит по смыслу, размыто или является технической иконкой — спокойно отклоняй его.

ЖЁСТКИЙ ЧЕК-ЛИСТ ОТСЕВА (ОТКЛОНЯЙ БЕЗ ЖАЛОСТИ):
1. Любая нееврейская религиозная символика: кресты, церкви, иконы, статуи, мечети, буддийские символы, рождественские ёлки.
2. Нескромные изображения — строго стандарты цниюта хасидской ешивы.
3. Водяные знаки, логотипы стоков, крупный посторонний текст поверх фото, мемы, коллажи, грязные сканы, обрезанные головы.
4. Дешёвые «офисные» стоки и кадры мимо темы статьи.
5. Искажённый ивритский текст или ошибки в святых предметах.

ЗАДАЧА:
Выбери до {photo_count} ЛУЧШИХ и РАЗНООБРАЗНЫХ фотографий (желательно закрыть разные слоты статьи).
Если достойных кадров меньше {photo_count} — верни только хорошие (оценка 7–10).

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

    loaded_pairs: list[tuple[dict, bytes, str]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        for res in ex.map(_download_thumb, candidates):
            if res is not None:
                loaded_pairs.append(res)

    if not loaded_pairs:
        return []

    parts: list[dict] = [{"text": intro_prompt}]
    loaded_map: dict[int, dict] = {}
    for num, (cand, img_bytes, mime) in enumerate(loaded_pairs, 1):
        loaded_map[num] = cand
        res_str = f"{cand['width']}×{cand['height']} px" if cand.get("width") else "архивный оригинал"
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


# ================= ПУБЛИЧНАЯ ФУНКЦИЯ =================
def find_best_photos_for_article(
    title: str,
    source_input: str = "",
    rubric: str = "",
    photo_count: int = 4,
) -> tuple[dict, list[dict], str]:
    text_content, pdf_bytes, source_label = load_article_input(source_input)
    print(f"Источник статьи: {source_label}")

    bank_rows = load_photo_bank_rows()

    print("1/3. Gemini составляет визуальный план статьи (Медиатека АТО + RebbeDrive + архивы)...")
    plan = plan_visuals_with_gemini(title, rubric, text_content, pdf_bytes, photo_count, bank_rows=bank_rows)

    print("2/3. Поиск кандидатов (Медиатека АТО / RebbeDrive / Wikimedia / стоки)...")
    candidates = collect_candidates(plan, bank_rows=bank_rows)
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
            res_line = f"Архивный оригинал ({pick['source']})"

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
