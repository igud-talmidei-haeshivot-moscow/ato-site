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
    "ATO-PhotoFinder/1.4 "
    "(https://igud-talmidei-haeshivot-moscow.github.io/ato-site/; contact: @ATO_Moscow)"
)

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "").strip()
TG_BOT_TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
TG_CHAT_ID = os.environ.get("TG_CHAT_ID", "").strip()

# Опциональные расширения
PEXELS_API_KEY = os.environ.get("PEXELS_API_KEY", "").strip()
UNSPLASH_ACCESS_KEY = os.environ.get("UNSPLASH_ACCESS_KEY", "").strip()
PHOTO_BANK_CSV_URL = os.environ.get("PHOTO_BANK_CSV_URL", "").strip()

ARTICLE_TITLE = os.environ.get("ARTICLE_TITLE", "").strip()
ARTICLE_SOURCE = os.environ.get("ARTICLE_SOURCE", "").strip()
ARTICLE_RUBRIC = os.environ.get("ARTICLE_RUBRIC", "").strip()
PHOTO_COUNT = max(1, min(10, int(os.environ.get("PHOTO_COUNT", "6") or "6")))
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


# ================= GEMINI API (ДИНАМИЧЕСКИЙ ВЫБОР И ПЕРЕБОР СВОБОДНЫХ МОДЕЛЕЙ) =================

def discover_gemini_models(prefer_vision: bool = False) -> list[str]:
    """Запрашивает у Google API актуальные модели с поддержкой generateContent и сортирует по задаче."""
    candidates: list[str] = []
    if GEMINI_MODEL:
        candidates.append(GEMINI_MODEL)

    skip_words = (
        "tts", "audio", "image", "imagen", "veo", "embedding",
        "aqa", "live", "robotics", "computer-use", "deep-research",
        "bisect", "1.0", "2.0", "pro-vision",
    )

    def _model_rank(name: str) -> tuple[int, str]:
        low = name.lower()
        is_preview = any(tag in low for tag in ("preview", "exp", "experimental", "thinking"))
        is_lite = "lite" in low
        is_flash = "flash" in low
        is_pro = "pro" in low
        is_omni = "omni" in low

        if is_omni:
            tier = 10
        elif prefer_vision:
            # Для анализа фото ставим полноценные Flash и Pro выше слабых Lite-версий
            if is_flash and not is_lite and not is_preview and low != "gemini-flash-latest":
                tier = 70
            elif low == "gemini-pro-latest" or (is_pro and not is_preview):
                tier = 65
            elif is_flash and not is_lite and is_preview:
                tier = 60
            elif low == "gemini-flash-latest":
                tier = 55
            elif is_pro and is_preview:
                tier = 50
            elif is_flash and is_lite and not is_preview:
                tier = 30
            else:
                tier = 20
        else:
            if is_flash and not is_lite and not is_preview and low != "gemini-flash-latest":
                tier = 60
            elif is_flash and is_lite and not is_preview:
                tier = 55
            elif low == "gemini-flash-latest":
                tier = 50
            elif is_flash and is_preview:
                tier = 40
            elif low == "gemini-pro-latest" or (is_pro and not is_preview):
                tier = 25
            else:
                tier = 15
        return (tier, name)

    try:
        resp = requests.get(
            f"https://generativelanguage.googleapis.com/v1beta/models?key={GEMINI_API_KEY}",
            timeout=20,
        )
        if resp.ok:
            discovered: list[str] = []
            for m in resp.json().get("models", []):
                name = m.get("name", "").replace("models/", "").strip()
                methods = m.get("supportedGenerationMethods", [])
                if "generateContent" not in methods:
                    continue
                low = name.lower()
                if "gemini-" not in low or any(bad in low for bad in skip_words):
                    continue
                discovered.append(name)

            discovered.sort(key=_model_rank, reverse=True)
            for name in discovered:
                if name not in candidates:
                    candidates.append(name)
        else:
            print(f"Предупреждение списка моделей Gemini: HTTP {resp.status_code}")
    except Exception as exc:
        print(f"Предупреждение: не удалось получить список моделей Gemini: {exc}")

    for fallback in ("gemini-flash-lite-latest", "gemini-flash-latest", "gemini-pro-latest"):
        if fallback not in candidates:
            candidates.append(fallback)

    return candidates[:15]


def _repair_json_quotes(text: str) -> str:
    """Экранирует неэкранированные двойные кавычки внутри JSON-строк (ивритские חב\"ד, י\"ד и цитаты)."""
    out: list[str] = []
    in_string = False
    n = len(text)
    i = 0
    while i < n:
        ch = text[i]
        if ch == "\\" and in_string:
            out.append(ch)
            if i + 1 < n:
                out.append(text[i + 1])
                i += 2
                continue
        elif ch == '"':
            if not in_string:
                in_string = True
                out.append(ch)
            else:
                j = i + 1
                while j < n and text[j] in " \t\r\n":
                    j += 1
                next_ch = text[j] if j < n else ""
                if next_ch in (",", "}", "]", ":", ""):
                    in_string = False
                    out.append(ch)
                else:
                    out.append('\\"')
        else:
            out.append(ch)
        i += 1
    repaired = "".join(out)
    repaired = re.sub(r",\s*([}\]])", r"\1", repaired)
    return repaired


def parse_json_response(text: str) -> dict:
    cleaned = (text or "").strip()
    cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
    cleaned = re.sub(r"\s*```$", "", cleaned)

    match = re.search(r"\{[\s\S]*\}", cleaned)
    raw_json = match.group(0) if match else cleaned

    try:
        return json.loads(raw_json)
    except json.JSONDecodeError:
        return json.loads(_repair_json_quotes(raw_json))


def call_gemini(
    parts: list[dict], temperature: float = 0.25, timeout: int = 180, prefer_vision: bool = False
) -> dict:
    models = discover_gemini_models(prefer_vision=prefer_vision)
    per_model_timeout = min(timeout, 120)
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": temperature,
            "responseMimeType": "application/json",
        },
    }

    tried_errors: list[str] = []

    for model_name in models:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        try:
            resp = requests.post(
                endpoint,
                params={"key": GEMINI_API_KEY},
                json=payload,
                timeout=per_model_timeout,
            )
            if resp.status_code == 200:
                data = resp.json()
                cand = (data.get("candidates") or [{}])[0]
                out_parts = cand.get("content", {}).get("parts", [])
                out_text = "".join(p.get("text", "") for p in out_parts).strip()
                if not out_text:
                    tried_errors.append(f"{model_name}: пустой ответ")
                    print(f"Модель {model_name} вернула пустой ответ, переключаюсь на следующую...")
                    continue
                result = parse_json_response(out_text)
                print(f"Успешный ответ от модели: {model_name}")
                return result

            if resp.status_code == 400 and "API_KEY_INVALID" in resp.text:
                raise RuntimeError("Неверный GEMINI_API_KEY в секретах репозитория.")

            short_err = resp.text[:140].replace("\n", " ")
            tried_errors.append(f"{model_name} (HTTP {resp.status_code})")
            print(f"Модель {model_name} недоступна/занята (HTTP {resp.status_code}: {short_err}), пробую следующую...")
            if resp.status_code in (429, 503):
                time.sleep(1.5)
            continue

        except (requests.exceptions.Timeout, requests.exceptions.ConnectionError) as exc:
            tried_errors.append(f"{model_name} (таймаут/сеть)")
            print(f"Модель {model_name} не ответила вовремя ({exc}), пробую следующую...")
            continue
        except json.JSONDecodeError as exc:
            tried_errors.append(f"{model_name} (невалидный JSON)")
            print(f"Модель {model_name} вернула некорректный JSON ({exc}), пробую следующую...")
            continue

    summary = "; ".join(tried_errors[-6:]) if tried_errors else "список моделей пуст"
    raise RuntimeError(f"Ни одна из {len(models)} проверенных моделей Gemini не ответила: {summary}")

# ================= ШАГ 1: ВИЗУАЛЬНЫЙ ПЛАН СТАТЬИ =================
def plan_visuals_with_gemini(
    title: str,
    rubric: str,
    text_content: str,
    pdf_bytes: bytes | None,
    photo_count: int,
    bank_rows: list[dict] | None = None,
) -> dict:
    slot_count = min(max(3, photo_count), 6)
    catalog_text = format_bank_catalog_for_prompt(bank_rows or [])
    bank_section = ""
    if catalog_text:
        bank_section = f"""
ДОСТУПНАЯ СОБСТВЕННАЯ МЕДИАТЕКА ЖУРНАЛА АТО (небольшой локальный архив редакции):
Указывай номера в `bank_row_ids` (числами без #) ТОЛЬКО если файл из списка ниже напрямую и точно совпадает с конкретным эпизодом статьи. Если точного совпадения нет — оставляй `bank_row_ids: []`, чтобы система нашла свежие фотографии на хабадских сайтах!
{catalog_text}
"""

    prompt = f"""Ты — арт-директор и бильд-редактор хасидского журнала учеников ешивы «Кунтрес Тмимим» (сообщество АТО • Томхей Тмимим Москва, Хабад).
Проанализируй статью и составь точный план подбора фотографий для вёрстки на A4, чтобы у редактора и верстальщика был богатый выбор живых кадров из хабадских фотоархивов (Chabadpedia, RebbeDrive, JEM Living Archive, Chabad.org).

ДАННЫЕ СТАТЬИ:
- Название: {title or "(определи из текста)"}
- Рубрика: {rubric or "Авто"}
{bank_section}

ПРАВИЛА СОСТАВЛЕНИЯ ЗАПРОСОВ:
1. В `chabadpedia_he_queries` дай 3 точных запроса НА ИВРИТЕ для Chabadpedia. Еврейские даты пиши СТРОГО буквами (гематрией), а не цифрами: "ה' טבת", "דידן נצח", "י\"ט כסלו", "י\"ד כסלו", "הרבי מליובאוויטש", "ספריית אגודת חסידי חב\"ד", "770", "התוועדות".
2. В `chabadpedia_en_queries` дай 3 точных запроса НА АНГЛИЙСКОМ для Chabadpedia (например: "Hey Teves", "5 Tevet", "Didan Notzach", "770", "Chabad Library", "Farbrengen").
3. В `rebbedrive_queries` дай 3 коротких запроса НА АНГЛИЙСКОМ (1–3 слова) для RebbeDrive, JEM Living Archive и Chabad.org. Используй ашкеназскую транслитерацию дат и терминов Хабада: "Hey Teves", "Hei Teves", "Didan Notzach", "Seforim", "Yud Tes Kislev", "Farbrengen", "770", "Dollars", "Frierdiker Rebbe".
4. В `wikimedia_queries` дай 2 запроса НА АНГЛИЙСКОМ для исторических мест, городов, старинных книг и свитков.
5. В `stock_queries` дай 2 строго предметных запроса НА АНГЛИЙСКОМ без абстракций и БЕЗ случайных городских сцен (пример: "open antique book on wooden table", "old jewish library shelves warm light", "hebrew manuscript wooden desk", "shabbat candles glowing dark"). СТРОГО ЗАПРЕЩЕНО составлять запросы, которые ведут на современные уличные фото, прохожих/пешеходов, машины, перекрёстки, витрины, случайные городские фасады или каталожные фото книг на белом фоне. Если статья касается галахи, псак-дина или Мошиаха (например, «псак-дин о Мошиахе»), подбирай запросы про старинные книги, рукописи, Рамбам/Шулхан Арух, учебные столы ешивы, 770 и архивные кадры изучения Торы. Разнообразь темы слотов — не дублируй общие портреты Ребе или фарбренгены в каждом слоте, подбирай конкретные места, книги и сцены учёбы.
6. В `bank_keywords` пиши 1–2 русских ключевых слова только по узкой теме слота (не пиши общее слово "Ребе", если статья не о конкретном файле из списка).
7. Подготовь ровно {slot_count} визуальных слота в тексте.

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
      "bank_row_ids": [],
      "bank_keywords": ["свадьба"],
      "chabadpedia_he_queries": ["חתונת הרבי", "י\"ד כסלו"],
      "chabadpedia_en_queries": ["14 Kislev", "770"],
      "rebbedrive_queries": ["14 Kislev", "Farbrengen"],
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



# ================= СПЕЦИАЛЬНЫЙ РЕЖИМ ОБЛОЖКИ: ТОЛЬКО ФОТО ЛЮБАВИЧСКОГО РЕБЕ =================
_REBBE_COVER_THEMES = [
    ("farbrengen", "התוועדות הרבי מליובאוויטש", "Lubavitcher Rebbe farbrengen", "Rebbe farbrengen"),
    ("speaking", "הרבי מליובאוויטש מדבר", "Lubavitcher Rebbe Menachem Mendel Schneerson speaking", "Rebbe speaking"),
    ("reading", "הרבי מליובאוויטש קורא מכתב", "Lubavitcher Rebbe reading letters book", "Rebbe study"),
    ("770", "הרבי מליובאוויטש 770", "Lubavitcher Rebbe 770", "Rebbe 770"),
    ("smiling", "הרבי מליובאוויטש מחייך", "Lubavitcher Rebbe smiling portrait", "Rebbe smiling"),
    ("blessing", "הרבי מליובאוויטש ברכה", "Lubavitcher Rebbe blessing dollars", "Rebbe dollars"),
    ("study", "הרבי מליובאוויטש לומד", "Lubavitcher Rebbe Menachem Mendel Schneerson study", "Rebbe seforim"),
]


def _is_cover_only_mode(rubric: str = "", photo_count: int = 4, cover_only: bool | None = None) -> bool:
    if cover_only is True:
        return True
    if cover_only is False:
        return False
    env_flag = os.environ.get("COVER_ONLY", "").strip().lower()
    if env_flag in ("1", "true", "yes"):
        return True
    rub_low = (rubric or "").lower()
    if "обложк" in rub_low or "cover" in rub_low:
        return True
    return photo_count == 1


def build_rebbe_cover_plan(title: str = "", rubric: str = "", occasion: str = "") -> dict:
    """Формирует план поиска строго подлинных фотографий Любавичского Ребе с вариативностью под тему."""
    import hashlib

    seed_text = f"{title}|{rubric}|{occasion}".strip().lower()
    idx = int(hashlib.sha256(seed_text.encode("utf-8")).hexdigest(), 16) % len(_REBBE_COVER_THEMES)

    # Берём 3 разных темы/ракурса, чтобы обложки разных постов не повторяли один и тот же кадр
    chosen = [
        _REBBE_COVER_THEMES[idx],
        _REBBE_COVER_THEMES[(idx + 2) % len(_REBBE_COVER_THEMES)],
        _REBBE_COVER_THEMES[(idx + 4) % len(_REBBE_COVER_THEMES)],
    ]
    slots = []
    for slot_id, (theme_key, he_q, en_q, rd_q) in enumerate(chosen, 1):
        slots.append(
            {
                "id": slot_id,
                "placement_ru": f"Портретная обложка Telegram (Любавичский Ребе, {theme_key})",
                "caption_ru": "Любавичский Ребе",
                "bank_row_ids": [],
                "bank_keywords": ["ребе", "фото ребе"],
                "chabadpedia_he_queries": [he_q, "הרבי מליובאוויטש"],
                "chabadpedia_en_queries": [en_q, "Lubavitcher Rebbe"],
                "rebbedrive_queries": [rd_q, "Rebbe 770", "Lubavitcher Rebbe"],
                "wikimedia_queries": ["Menachem Mendel Schneerson Lubavitcher Rebbe"],
                "stock_queries": [],
            }
        )
    return {
        "summary": (
            f"Подбор строго подлинной фотографии Любавичского Ребе (Менахема-Мендла Шнеерсона) "
            f"для вертикального слота обложки Telegram-поста «{title or occasion or 'АТО'}»."
        ),
        "article_type": "historical",
        "abstract_note": "",
        "cover_only": True,
        "slots": slots,
    }


# ================= ШАГ 2: ПОИСК КАНДИДАТОВ ПО ИСТОЧНИКАМ =================
def _bank_item_to_candidate(item: dict, slot_id: int, priority: int) -> dict:
    folder_label = f" ({item['folder']})" if item.get("folder") else ""
    return {
        "source": f"Медиатека АТО{folder_label}",
        "source_group": "drive",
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
    """Поиск по вашей Медиатеке АТО (лист Photo_Bank)."""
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
            picked.append(_bank_item_to_candidate(by_id[r_id], slot_id, priority=14))

    tokens: list[str] = []
    for kw in keywords or []:
        for w in normalize_ru(kw).split():
            if len(w) >= 4 and w not in ("ребе", "фото", "разное", "обложки"):
                tokens.append(w)
                if len(w) >= 6:
                    tokens.append(w[:5])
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

    for score, item in scored[:2]:
        used_ids.add(item["row_id"])
        picked.append(_bank_item_to_candidate(item, slot_id, priority=11 + min(score, 3)))

    return picked[:3]


# ================= MEDIAWIKI-АРХИВЫ: CHABADPEDIA (HE/EN) И WIKIMEDIA =================
def _fetch_mediawiki_file_infos(
    api_url: str,
    source_label: str,
    file_titles: list[str],
    slot_id: int,
    min_width: int,
    min_height: int,
    is_chabad_archive: bool,
) -> list[dict]:
    if not file_titles:
        return []
    results: list[dict] = []
    params = {
        "action": "query",
        "format": "json",
        "titles": "|".join(file_titles[:30]),
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
        "iiurlwidth": 800,
    }
    try:
        resp = requests.get(api_url, params=params, headers={"User-Agent": USER_AGENT}, timeout=18)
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
            if w < min_width or h < min_height:
                continue
            ratio = w / max(h, 1)
            if ratio < 0.45 or ratio > 2.4:
                continue
            full_url = ii.get("url", "")
            thumb_url = ii.get("thumburl") or full_url
            if not full_url:
                continue
            raw_title = (page.get("title") or "").replace("File:", "").replace("קובץ:", "").rsplit(".", 1)[0]
            low_title = raw_title.lower()
            if any(bad in low_title for bad in ("logo", "icon", "flag_of", "map_of", "ambox", "stub", "favicon", "banner")):
                continue

            meta = ii.get("extmetadata") or {}
            lic = strip_html((meta.get("LicenseShortName") or {}).get("value", source_label))
            prio = (13 if w >= 900 else 11) if is_chabad_archive else (4 if w >= 1200 else 2)

            results.append(
                {
                    "source": source_label,
                    "source_group": "chabad_web" if is_chabad_archive else "general",
                    "slot_id": slot_id,
                    "title": raw_title[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": ii.get("descriptionurl", full_url),
                    "width": w,
                    "height": h,
                    "license": lic[:60],
                    "priority": prio,
                }
            )
    except Exception as exc:
        print(f"Предупреждение imageinfo {source_label}: {exc}")
    return results


def search_mediawiki_archive(
    api_url: str,
    source_label: str,
    query: str,
    slot_id: int,
    limit: int = 10,
    min_width: int = 500,
    min_height: int = 350,
    is_chabad_archive: bool = False,
) -> list[dict]:
    """Ищет и в пространстве файлов (namespace 6), и внутри статей энциклопедии (namespace 0)."""
    results: list[dict] = []

    # 1. Прямой поиск по файлам (без сломанного filetype:bitmap)
    try:
        resp = requests.get(
            api_url,
            params={
                "action": "query",
                "format": "json",
                "list": "search",
                "srsearch": query,
                "srnamespace": 6,
                "srlimit": max(limit, 10),
            },
            headers={"User-Agent": USER_AGENT},
            timeout=16,
        )
        if resp.ok:
            hits = resp.json().get("query", {}).get("search", [])
            file_titles = [h.get("title", "") for h in hits if h.get("title")]
            results.extend(
                _fetch_mediawiki_file_infos(
                    api_url, source_label, file_titles, slot_id, min_width, min_height, is_chabad_archive
                )
            )
    except Exception as exc:
        print(f"Предупреждение {source_label} NS6 ({query}): {exc}")

# 2. Для Chabadpedia — ВСЕГДА достаём фото со страниц статей (namespace 0) и ставим их выше сканов из NS6
    if is_chabad_archive:
        article_results: list[dict] = []
        try:
            resp_art = requests.get(
                api_url,
                params={
                    "action": "query",
                    "format": "json",
                    "generator": "search",
                    "gsrsearch": query,
                    "gsrnamespace": 0,
                    "gsrlimit": 8,
                    "prop": "images",
                    "imlimit": 30,
                },
                headers={"User-Agent": USER_AGENT},
                timeout=16,
            )
            if resp_art.ok:
                pages = resp_art.json().get("query", {}).get("pages", {})
                embedded_files: list[str] = []
                for p in pages.values():
                    for im in p.get("images") or []:
                        ft = im.get("title", "")
                        if ft and ft.lower().endswith((".jpg", ".jpeg", ".png")):
                            if ft not in embedded_files:
                                embedded_files.append(ft)
                article_results = _fetch_mediawiki_file_infos(
                    api_url, source_label, embedded_files[:30], slot_id, min_width, min_height, True
                )
        except Exception as exc:
            print(f"Предупреждение {source_label} NS0 ({query}): {exc}")

        seen_article_urls = {it["full_url"] for it in article_results}
        results = article_results + [it for it in results if it["full_url"] not in seen_article_urls]

    return results[: max(limit, 15)]


def search_chabadpedia_he(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    return search_mediawiki_archive(
        api_url="https://chabadpedia.co.il/api.php",
        source_label="Chabadpedia (HE)",
        query=query,
        slot_id=slot_id,
        limit=limit,
        min_width=450,
        min_height=320,
        is_chabad_archive=True,
    )


def search_chabadpedia_en(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    return search_mediawiki_archive(
        api_url="https://chabadpedia.com/api.php",
        source_label="Chabadpedia (EN)",
        query=query,
        slot_id=slot_id,
        limit=limit,
        min_width=450,
        min_height=320,
        is_chabad_archive=True,
    )


def search_wikimedia(query: str, slot_id: int, limit: int = 5) -> list[dict]:
    """Бесплатный поиск по Wikimedia Commons без API-ключа."""
    return search_mediawiki_archive(
        api_url="https://commons.wikimedia.org/w/api.php",
        source_label="Wikimedia Commons",
        query=query,
        slot_id=slot_id,
        limit=limit,
        min_width=700,
        min_height=450,
        is_chabad_archive=False,
    )


# ================= ПОИСК ПО REBBEDRIVE, JEM LIVING ARCHIVE И CHABAD.ORG =================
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
                low_v = v.lower()
                if any(ext in low_v for ext in (".jpg", ".jpeg", ".png", ".webp", "googleusercontent.com", "cloudinary", "amazonaws")):
                    if v.startswith("http") or v.startswith("/"):
                        if not any(bad in low_v for bad in ("logo", "icon", "favicon", "avatar", "sprite", "og-image")):
                            if not img_url or any(good in kl for good in ("large", "full", "original", "src", "image", "photo", "url")):
                                img_url = v
                if kl in ("title", "caption", "name", "description", "alt", "event", "hebrewdate") and 2 <= len(v.strip()) <= 180:
                    if not title:
                        title = v.strip()
                if kl in ("url", "link", "href", "slug", "path") and ("/photo" in low_v or "drive.google" in low_v):
                    page_url = v.strip()
            elif isinstance(v, (dict, list)):
                _walk_json_for_images(v, out, depth + 1)

        if img_url:
            out.append({"raw_url": img_url, "title": title, "page_url": page_url})
    elif isinstance(node, list):
        for item in node:
            _walk_json_for_images(item, out, depth + 1)


def _search_chabad_org_http(query: str) -> list[dict]:
    found: list[dict] = []
    seen_imgs: set[str] = set()
    target_url = f"https://www.chabad.org/search/results.asp?searchWord={quote_plus(query + ' Rebbe')}"

    def _collect_media_from_html(html_text: str, page_url: str) -> None:
        for m in re.finditer(
            r'https?://[^"\'\s<>]*chabad\.org/media/images/[^"\'\s<>]+\.(?:jpg|jpeg|png)',
            html_text,
            flags=re.IGNORECASE,
        ):
            u = m.group(0)
            low = u.lower()
            if u in seen_imgs:
                continue
            if any(bad in low for bad in ("logo", "icon", "promo", "banner", "avatar", "button", "spacer", "thumb_")):
                continue
            seen_imgs.add(u)
            found.append({"raw_url": u, "title": f"Chabad.org: {query}", "page_url": page_url})

    try:
        resp = requests.get(target_url, headers={"User-Agent": USER_AGENT}, timeout=15, allow_redirects=True)
        if not resp.ok:
            return []
        _collect_media_from_html(resp.text, target_url)

        # Заходим в первые 3 найденные статьи и забираем иллюстрации оттуда
        article_links: list[str] = []
        for m in re.finditer(
            r'href=["\'](/(?:therebbe|library|holidays|multimedia)/[^"\'#?]+\.htm[^"\']*)["\']',
            resp.text,
            flags=re.IGNORECASE,
        ):
            full_link = urljoin("https://www.chabad.org", m.group(1))
            if full_link not in article_links:
                article_links.append(full_link)
            if len(article_links) >= 6:
                break

        for art_url in article_links:
            try:
                art_resp = requests.get(art_url, headers={"User-Agent": USER_AGENT}, timeout=12, allow_redirects=True)
                if art_resp.ok:
                    _collect_media_from_html(art_resp.text, art_url)
            except Exception:
                continue
    except Exception as exc:
        print(f"Chabad.org HTTP ({query}): {exc}")

    return found


def _extract_images_from_browser_page(page) -> list[dict]:
    """Собирает только крупные фото (теги <img> и карточки background-image), отсекая мелкие UI-иконки."""
    return page.evaluate(
        """() => {
            const out = [];
            const seen = new Set();
            const pushItem = (rawUrl, caption, pageUrl) => {
                if (!rawUrl || rawUrl.startsWith('data:')) return;
                const low = rawUrl.toLowerCase();
                if (low.includes('logo') || low.includes('icon') || low.includes('avatar') || low.includes('spinner') || low.endsWith('.svg')) return;
                if (seen.has(rawUrl)) return;
                seen.add(rawUrl);
                out.push({
                    raw_url: rawUrl,
                    title: (caption || '').trim().slice(0, 140),
                    page_url: pageUrl || window.location.href
                });
            };

            for (const img of document.querySelectorAll('img')) {
                const nw = img.naturalWidth || img.width || 0;
                const nh = img.naturalHeight || img.height || 0;
                if ((nw > 0 && nw < 280) || (nh > 0 && nh < 200)) continue;
                const src = img.currentSrc || img.getAttribute('src') || img.getAttribute('data-src') || '';
                const linkEl = img.closest('a');
                const cap = img.alt || img.title || (linkEl ? linkEl.innerText : '');
                pushItem(src, cap, linkEl ? linkEl.href : window.location.href);
            }

            for (const el of document.querySelectorAll('[style*="background-image"]')) {
                const rect = el.getBoundingClientRect();
                if (rect.width > 0 && rect.width < 220) continue;
                const bg = el.style.backgroundImage || '';
                const m = bg.match(/url\\(["']?([^"')]+)["']?\\)/i);
                if (m) {
                    const linkEl = el.closest('a');
                    pushItem(m[1], el.innerText || '', linkEl ? linkEl.href : window.location.href);
                }
            }
            return out;
        }"""
    )


def search_chabad_web_archives_batch(slot_queries: list[tuple[int, str]], per_query_limit: int = 6) -> list[dict]:
    """Ищет фото Ребе на RebbeDrive, JEM Living Archive и Chabad.org."""
    if not slot_queries:
        return []

    raw_hits: list[tuple[int, str, str, dict]] = []
    seen_urls: set[str] = set()

    def register_hit(source_name: str, base_url: str, slot_id: int, query: str, item: dict) -> bool:
        raw_u = urljoin(base_url, item.get("raw_url") or "")
        if not raw_u.startswith("http"):
            return False
        thumb_u, full_u = upgrade_image_urls(raw_u)
        dedup_key = full_u.split("?")[0].split("=")[0]
        if dedup_key in seen_urls:
            return False
        seen_urls.add(dedup_key)
        page_u = urljoin(base_url, item.get("page_url") or base_url)
        raw_hits.append(
            (
                slot_id,
                query,
                source_name,
                {
                    "title": (item.get("title") or f"{source_name}: {query}")[:140],
                    "thumb_url": thumb_u,
                    "full_url": full_u,
                    "page_url": page_u,
                },
            )
        )
        return True

   # 1. Быстрый поиск по Chabad.org (до 6 запросов)
    for slot_id, q in slot_queries:
        for it in _search_chabad_org_http(q)[:per_query_limit]:
            register_hit("Chabad.org", "https://www.chabad.org", slot_id, q, it)

    # 2. Гарантированный браузерный поиск по SPA-архивам RebbeDrive и JEM Living Archive
    spa_sites = [
        {
            "name": "RebbeDrive",
            "base": "https://www.rebbedrive.com",
            "url": lambda q: f"https://www.rebbedrive.com/photos?q={quote_plus(q)}",
        },
        {
            "name": "JEM Living Archive",
            "base": "https://thelivingarchive.org",
            "url": lambda q: f"https://thelivingarchive.org/search?q={quote_plus(q)}",
        },
    ]

    try:
        from playwright.sync_api import sync_playwright

        with sync_playwright() as p:
            browser = p.chromium.launch(headless=True)
            context = browser.new_context(
                user_agent=USER_AGENT,
                viewport={"width": 1440, "height": 1080},
            )
            page = context.new_page()

            net_ctx = {"source": "", "base": "", "slot_id": 1, "q": "", "items": []}

            def on_response(response) -> None:
                try:
                    if response.status != 200 or not net_ctx["source"]:
                        return
                    ctype = (response.headers.get("content-type") or "").lower()
                    if "json" not in ctype:
                        return
                    payload = response.json()
                    extracted_json: list[dict] = []
                    _walk_json_for_images(payload, extracted_json)
                    for hit in extracted_json:
                        net_ctx["items"].append(
                            (net_ctx["source"], net_ctx["base"], net_ctx["slot_id"], net_ctx["q"], hit)
                        )
                except Exception:
                    pass

            page.on("response", on_response)

            for site in spa_sites:
                for slot_id, q in slot_queries:
                    try:
                        net_ctx["source"] = site["name"]
                        net_ctx["base"] = site["base"]
                        net_ctx["slot_id"] = slot_id
                        net_ctx["q"] = q

                        page.goto(site["url"](q), wait_until="domcontentloaded", timeout=25000)
                        page.wait_for_timeout(3500)

                        # Пробуем также ввести запрос в видимое поле поиска на странице
                        search_input = page.locator(
                            'input[type="search"]:visible, input[placeholder*="Search" i]:visible, input[type="text"]:visible'
                        ).first
                        if search_input.count() > 0:
                            try:
                                search_input.fill(q)
                                search_input.press("Enter")
                                page.wait_for_timeout(2200)
                            except Exception:
                                pass

                        page.evaluate("window.scrollBy(0, 1400)")
                        page.wait_for_timeout(1200)
                        page.evaluate("window.scrollBy(0, 1400)")
                        page.wait_for_timeout(1200)

                        dom_items = _extract_images_from_browser_page(page)
                        added = 0
                        for it in dom_items:
                            if register_hit(site["name"], site["base"], slot_id, q, it):
                                added += 1
                            if added >= per_query_limit:
                                break
                    except Exception as exc:
                        print(f"{site['name']} browser ({q}): {exc}")

            net_ctx["source"] = ""
            # Добавляем кадры, перехваченные из сетевых JSON-ответов API галереи
            per_site_json: dict[str, int] = {}
            for src_name, base_u, s_id, query_str, hit in net_ctx["items"]:
                if per_site_json.get(src_name, 0) >= 20:
                    continue
                if register_hit(src_name, base_u, s_id, query_str, hit):
                    per_site_json[src_name] = per_site_json.get(src_name, 0) + 1

            browser.close()
    except ImportError:
        print("Playwright не установлен — пропускаю SPA-галереи.")
    except Exception as exc:
        print(f"Предупреждение browser-поиска: {exc}")

    prio_map = {"RebbeDrive": 13, "JEM Living Archive": 12, "Chabad.org": 11}
    results: list[dict] = []
    for slot_id, q, src_name, data in raw_hits:
        results.append(
            {
                "source": src_name,
                "source_group": "chabad_web",
                "slot_id": slot_id,
                "title": data["title"],
                "thumb_url": data["thumb_url"],
                "full_url": data["full_url"],
                "page_url": data["page_url"],
                "width": 0,
                "height": 0,
                "license": f"{src_name} Archive",
                "priority": prio_map.get(src_name, 11),
            }
        )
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
                    "source_group": "general",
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
                    "source_group": "general",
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

def search_unsplash(query: str, slot_id: int, limit: int = 8) -> list[dict]:
    """Опциональный поиск по Unsplash (включается, если задан секрет UNSPLASH_ACCESS_KEY)."""
    if not UNSPLASH_ACCESS_KEY:
        return []
    results: list[dict] = []
    try:
        resp = requests.get(
            "https://api.unsplash.com/search/photos",
            params={"query": query, "per_page": min(limit, 15)},
            headers={"Authorization": f"Client-ID {UNSPLASH_ACCESS_KEY}", "User-Agent": USER_AGENT},
            timeout=15,
        )
        resp.raise_for_status()
        for photo in resp.json().get("results", []):
            w = int(photo.get("width") or 0)
            h = int(photo.get("height") or 0)
            if w < 1000 or h < 650:
                continue
            urls = photo.get("urls") or {}
            full_url = urls.get("regular") or urls.get("full") or ""
            thumb_url = urls.get("small") or urls.get("thumb") or full_url
            if not full_url:
                continue
            results.append(
                {
                    "source": "Unsplash",
                    "source_group": "general",
                    "slot_id": slot_id,
                    "title": (photo.get("alt_description") or photo.get("description") or query)[:120],
                    "thumb_url": thumb_url,
                    "full_url": full_url,
                    "page_url": (photo.get("links") or {}).get("html") or full_url,
                    "width": w,
                    "height": h,
                    "license": "Unsplash License",
                    "priority": 4,
                }
            )
    except Exception as exc:
        print(f"Предупреждение Unsplash ({query}): {exc}")
    return results


def _round_robin_by_source(items: list[dict], limit: int) -> list[dict]:
    """Чередует кандидатов с разных сайтов (Chabadpedia, RebbeDrive, JEM, Chabad.org), чтобы ни один сайт не вытеснил остальные."""
    by_src: dict[str, list[dict]] = {}
    for it in items:
        by_src.setdefault(it["source"], []).append(it)
    for lst in by_src.values():
        lst.sort(key=lambda x: (-x.get("priority", 1), -(x.get("width", 0) * x.get("height", 0))))

    out: list[dict] = []
    idx = 0
    while len(out) < limit:
        added = False
        for src in sorted(by_src.keys()):
            if idx < len(by_src[src]):
                out.append(by_src[src][idx])
                added = True
                if len(out) >= limit:
                    break
        if not added:
            break
        idx += 1
    return out


def collect_candidates(plan: dict, bank_rows: list[dict] | None = None, photo_count: int = 4) -> list[dict]:
    seen_urls: set[str] = set()
    drive_pool: list[dict] = []
    chabad_web_pool: list[dict] = []
    general_pool: list[dict] = []

    def add_items(items: list[dict]) -> None:
        for item in items:
            key = item["full_url"].split("?")[0].split("=")[0]
            if key in seen_urls:
                continue
            seen_urls.add(key)
            grp = item.get("source_group", "general")
            if grp == "drive":
                drive_pool.append(item)
            elif grp == "chabad_web":
                chabad_web_pool.append(item)
            else:
                general_pool.append(item)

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
       # Внутри collect_candidates(..., photo_count: int = 4):
        for q in (slot.get("rebbedrive_queries") or [])[:3]:
            rebbedrive_tasks.append((slot_id, q))

    # 1. Поиск по хабадским фотосайтам (RebbeDrive + JEM Living Archive + Chabad.org)
    if rebbedrive_tasks:
        add_items(search_chabad_web_archives_batch(rebbedrive_tasks, per_query_limit=7))

    # 2. Параллельный опрос API-архивов (Chabadpedia HE/EN + Wikimedia + Pexels + Unsplash + Openverse)
    with concurrent.futures.ThreadPoolExecutor(max_workers=10) as ex:
        futures = []
        for slot in plan.get("slots", []):
            slot_id = int(slot.get("id", 1))
            for q in (slot.get("chabadpedia_he_queries") or [])[:3]:
                futures.append(ex.submit(search_chabadpedia_he, q, slot_id, 10))
            for q in (slot.get("chabadpedia_en_queries") or [])[:3]:
                futures.append(ex.submit(search_chabadpedia_en, q, slot_id, 10))
            for q in (slot.get("wikimedia_queries") or [])[:2]:
                futures.append(ex.submit(search_wikimedia, q, slot_id, 10))
            for q in (slot.get("stock_queries") or [])[:2]:
                if PEXELS_API_KEY:
                    futures.append(ex.submit(search_pexels, q, slot_id, 8))
                if UNSPLASH_ACCESS_KEY:
                    futures.append(ex.submit(search_unsplash, q, slot_id, 8))
                futures.append(ex.submit(search_openverse, q, slot_id, 8))
        for fut in concurrent.futures.as_completed(futures):
            try:
                add_items(fut.result())
            except Exception as exc:
                print(f"Предупреждение при поиске: {exc}")

    # Диагностика в лог GitHub Actions: сколько кандидатов отдал каждый источник
    source_stats: dict[str, int] = {}
    for item in drive_pool + chabad_web_pool + general_pool:
        src_name = item.get("source", "unknown")
        source_stats[src_name] = source_stats.get(src_name, 0) + 1
    print("Статистика по источникам (до квотирования):", json.dumps(source_stats, ensure_ascii=False))

    # Динамическая квотированная сборка в проверку Vision под PHOTO_COUNT
    web_limit = max(36, photo_count * 6)
    gen_limit = max(12, photo_count * 2)

    drive_picked = sorted(drive_pool, key=lambda x: -x.get("priority", 1))[:4]
    web_picked = _round_robin_by_source(chabad_web_pool, limit=web_limit)
    gen_picked = _round_robin_by_source(general_pool, limit=gen_limit)

    balanced = drive_picked + web_picked + gen_picked

    stats: dict[str, int] = {}
    for it in balanced:
        label = "Медиатека АТО" if it["source"].startswith("Медиатека АТО") else it["source"]
        stats[label] = stats.get(label, 0) + 1
    plan["_source_stats"] = stats

    stats_line = ", ".join(f"{k}: {v}" for k, v in stats.items()) or "ничего не найдено"
    print(f"Собрано в проверку Gemini Vision ({len(balanced)} шт.): {stats_line}")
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
    cover_only: bool = False,
) -> list[dict]:
    if not candidates:
        return []
    is_cover = bool(cover_only or plan.get("cover_only"))

    slots_desc = json.dumps(plan.get("slots", []), ensure_ascii=False, indent=2)
    intro_prompt = f"""Ты — строгий главный бильд-редактор хасидского журнала ешивы «Кунтрес Тмимим» (АТО • Москва, Хабад).
Ниже даны пронумерованные кандидаты фото для статьи «{title}» (рубрика: {rubric or "Авто"}).

СУТЬ СТАТЬИ:
{plan.get("summary", "")}

РАЗДЕЛЫ СТАТЬИ (ориентиры для привязки):
{slots_desc}

КРИТИЧЕСКИ ВАЖНОЕ ПРАВИЛО ПРОВЕРКИ ИЗОБРАЖЕНИЯ:
Сначала внимательно рассмотри САМУ КАРТИНКУ глазами, не доверяя имени файла и не подгоняя описание под текст статьи!
1. Прочитай крупные заголовки на иврите/английском, если они есть на снимке: если на странице написано «בבלי» (Талмуд), это лист Гемары, а НЕ книга «Тания»; если на фото зелёные летние деревья, НЕ пиши «в заснеженном Бруклине»; если люди стоят строем на улице, НЕ пиши «во время учёбы за книгами».
2. Подпись `caption_ru` пиши СТРОГО по тому, что реально изображено на фотографии. Никогда не выдумывай город издания, год, сезон или событие, которых не видно на кадре или в его точном названии.
3. Если кадр вообще не подходит ни к одному разделу статьи по реальному содержанию — отклоняй его, а не притягивай за уши.

ЧЕК-ЛИСТ ОТСЕВА:
1. Нескромные изображения (строго соблюдай стандарты цниюта хасидской ешивы).
2. Любые сканы страниц книг, листов Талмуда («בבלי»), газетных полос, документов и сплошного текста без живой фотографии.
3. Современные студийные/магазинные вырезки и предметные фото книг на однотонном белом или студийном фоне (например, ряд томов «Мишне Тора» на белом фоне) — ОТКЛОНЯЙ. Выбирай живые архивные снимки, старинные титульные листы, раскрытые книги на столе, полки библиотеки или сцены учёбы.
4. Водяные знаки коммерческих стоков (Shutterstock, Getty, iStock, Alamy, Depositphotos) или крупный текст по центру кадра (маленькая угловая отметка «JEM» или «RebbeDrive» в углу допустима).
5. Размытые кадры, обрезанные лица/головы, искажённый ивритский текст.
6. ЖЁСТКИЙ ШТРАФ И ОТБРОС (score <= 3 или вообще не включай в `selected`): случайные современные уличные фотографии, прохожие/пешеходы, автомобили, припаркованные машины, дорожный трафик, современные перекрёстки, случайные вывески/магазины и проходные городские сцены, не имеющие ПРЯМОГО отношения к теме статьи. Например, к статье о «псак-дин о Мошиахе» или галахическом постановлении должны подбираться книги, рукописи, Рамбам/Шулхан Арух, учебные столы, 770 и архивные кадры изучения Торы — а НЕ случайные современные улицы или прохожие.

ЗАДАЧА:
Отобрать до {photo_count} РАЗНООБРАЗНЫХ, строго релевантных живых фотографий (книги/сфарим, рукописи, учебные столы, 770, фарбренгены, портреты Ребе, архивные кадры изучения Торы и хасидские события) с честными подписями по фактам изображения. Если кандидат лишь косвенно напоминает тему (или это случайное современное уличное фото) — НЕ добавляй его в `selected`.
ВАЖНО ПО РАЗНООБРАЗИЮ: если слот посвящён конкретной теме, книге или историческому месту, снижай оценку (`score`) общим портретам Ребе и однотипным кадрам фарбренгена, чтобы итоговая подборка не повторяла один и тот же тип снимка.

Верни строго JSON:
{{
  "selected": [
    {{
      "candidate_num": 1,
      "slot_id": 1,
      "score": 9,
      "visual_type": "portrait_rebbe | farbrengen | book_seforim | place_770 | archival_event | study_scene",
      "placement_ru": "Куда поставить в статье",
      "caption_ru": "Готовая аккуратная журнальная подпись на русском",
      "why_ru": "1 короткое предложение, почему кадр сильный и подходит"
    }}
  ],
  "rejected_summary_ru": "Кратко (1 строка), почему отсеяны остальные"
}}"""

    if is_cover:
        intro_prompt = f"""Ты — главный бильд-редактор Telegram-канала сообщества АТО (Томхей Тмимим Москва, Хабад).
Нужно выбрать ОДНУ (или лучшие до {photo_count}) **строго подлинную фотографию Любавичского Ребе (рабби Менахема-Мендла Шнеерсона)** для вертикального портретного слота квадратной обложки 1200×1200 (рамка 472×856 px, `object-fit: cover`).

ПОСТ: «{title}» (рубрика: {rubric or "Обложка"})

ЖЁСТКИЕ ОБЯЗАТЕЛЬНЫЕ ТРЕБОВАНИЯ:
1. В кадре ОБЯЗАН быть **сам Любавичский Ребе** — узнаваемый, чёткий, живой снимок (на фарбренгене, за выступлением, за чтением писем/книг, с хасидами, у 770, улыбающийся или дающий благословение).
2. Предпочитай вертикальные или хорошо кадрируемые снимки с пространством над головой/шляпой Ребе, чтобы при кадрировании в узкий портретный прямоугольник не обрезались шляпа, лоб и лицо.
3. СТРОГО ОТКЛОНЯЙ (не добавляй в `selected`):
   - любые фото БЕЗ Любавичского Ребе (других раввинов, случайных людей, толпы без Ребе);
   - книги/сфарим/рукописи/здания без самого Ребе в кадре;
   - современные уличные сцены, пешеходов, машины, вывески, товары, мемы, коллажи, сканы документов и обложки;
   - размытые снимки, сильно обрезанные лица или крупные водяные знаки коммерческих стоков по центру (маленькая пометка JEM / RebbeDrive в углу допустима).
4. Присваивай высокий `score` (8–10) только самым выразительным, резким, портретно удачным кадрам Ребе.

Верни строго JSON:
{{
  "selected": [
    {{
      "candidate_num": 1,
      "slot_id": 1,
      "score": 9,
      "visual_type": "portrait_rebbe",
      "placement_ru": "Обложка Telegram",
      "caption_ru": "Любавичский Ребе",
      "why_ru": "1 короткое предложение, почему этот кадр Ребе идеально подходит на обложку"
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

    batch_size = 12
    picks: list[dict] = []
    rejected_notes: list[str] = []

    for start_idx in range(0, len(loaded_pairs), batch_size):
        chunk = loaded_pairs[start_idx : start_idx + batch_size]
        parts: list[dict] = [{"text": intro_prompt}]
        loaded_map: dict[int, dict] = {}
        for local_num, (cand, img_bytes, mime) in enumerate(chunk, 1):
            loaded_map[local_num] = cand
            res_str = f"{cand['width']}×{cand['height']} px" if cand.get("width") else "архивный оригинал"
            parts.append(
                {
                    "text": (
                        f"\n--- КАНДИДАТ #{local_num} ---\n"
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

        verdict = call_gemini(parts, temperature=0.15, timeout=120, prefer_vision=True)
        r_note = (verdict.get("rejected_summary_ru") or "").strip()
        if r_note:
            rejected_notes.append(r_note)
            print(f"Причины отсева Vision (пакет {start_idx // batch_size + 1}): {r_note}")

        used_local: set[int] = set()
        for sel in verdict.get("selected", []):
            c_num = int(sel.get("candidate_num", 0))
            if c_num not in loaded_map or c_num in used_local:
                continue
            used_local.add(c_num)
            base = dict(loaded_map[c_num])
            score_val = int(sel.get("score") or 0)
            vtype_val = (sel.get("visual_type") or "").strip().lower()
            if score_val < 5 or vtype_val in ("rejected", "irrelevant", "street_unrelated"):
                continue
            base["score"] = score_val
            base["visual_type"] = vtype_val
            base["placement_ru"] = sel.get("placement_ru") or "По смыслу в тексте"
            base["caption_ru"] = sel.get("caption_ru") or base["title"]
            base["why_ru"] = sel.get("why_ru") or ""
            picks.append(base)

    if rejected_notes:
        plan["_rejected_note"] = " | ".join(dict.fromkeys(rejected_notes))[:300]

    picks.sort(key=lambda x: (-int(x.get("score") or 0), -int(x.get("priority") or 0)))

    # Ограничиваем повторяющиеся общие портреты Ребе и фарбренгены (макс. 1 каждого типа,
    # если сам слот явно не запрашивает портрет или фарбренген).
    slot_lookup = {s.get("id"): s for s in plan.get("slots", []) if isinstance(s, dict)}
    final_picks: list[dict] = []
    type_counts: dict[str, int] = {}
    for cand in picks:
        vtype = cand.get("visual_type") or ""
        if not is_cover and vtype in ("portrait_rebbe", "farbrengen"):
            slot_info = slot_lookup.get(cand.get("slot_id"), {})
            slot_text = (
                f"{slot_info.get('placement_ru', '')} {cand.get('placement_ru', '')}"
            ).lower()
            explicitly_requested = (
                ("портрет" in slot_text or "ребе" in slot_text)
                if vtype == "portrait_rebbe"
                else ("фарбренген" in slot_text or "farbrengen" in slot_text)
            )
            if not explicitly_requested and type_counts.get(vtype, 0) >= 1:
                continue
        type_counts[vtype] = type_counts.get(vtype, 0) + 1
        final_picks.append(cand)
        if len(final_picks) >= photo_count:
            break

    if not final_picks and picks:
        final_picks = picks[:photo_count]
    return final_picks


# ================= ПУБЛИЧНАЯ ФУНКЦИЯ =================
def find_best_photos_for_article(
    title: str,
    source_input: str = "",
    rubric: str = "",
    photo_count: int = 4,
    cover_only: bool | None = None,
) -> tuple[dict, list[dict], str]:
    is_cover = _is_cover_only_mode(rubric=rubric, photo_count=photo_count, cover_only=cover_only)
    bank_rows = load_photo_bank_rows()

    if is_cover:
        source_label = "архивы фото Любавичского Ребе (Chabadpedia + RebbeDrive + JEM + Медиатека АТО)"
        print("Режим обложки Telegram: поиск строго подлинных фотографий Любавичского Ребе...")
        plan = build_rebbe_cover_plan(title=title, rubric=rubric)
        candidates = collect_candidates(plan, bank_rows=bank_rows, photo_count=max(photo_count, 3))
        print(f"Найдено уникальных кандидатов с Ребе: {len(candidates)}")
        picks = curate_candidates_with_vision(
            title, rubric, plan, candidates, photo_count=photo_count, cover_only=True
        )
        print(f"Одобрено обложечных фото Ребе: {len(picks)}")
        return plan, picks, source_label

    text_content, pdf_bytes, source_label = load_article_input(source_input)
    print(f"Источник статьи: {source_label}")

    print("1/3. Gemini составляет визуальный план статьи (Chabadpedia + RebbeDrive + JEM + Медиатека АТО)...")
    plan = plan_visuals_with_gemini(title, rubric, text_content, pdf_bytes, photo_count, bank_rows=bank_rows)

    print("2/3. Поиск кандидатов по всем хабадским и внешним архивам...")
    candidates = collect_candidates(plan, bank_rows=bank_rows, photo_count=photo_count)
    print(f"Найдено уникальных кандидатов для проверки: {len(candidates)}")

    print("3/3. Gemini Vision проверяет кандидатов по редакционному фильтру...")
    picks = curate_candidates_with_vision(title, rubric, plan, candidates, photo_count, cover_only=False)
    print(f"Одобрено фотографий: {len(picks)}")

    return plan, picks, source_label


def find_best_rebbe_cover_photo(
    title: str,
    rubric: str = "Обложка",
    occasion: str = "",
    exclude_urls: set[str] | None = None,
) -> dict | None:
    """Подбирает одну подлинную фотографию Любавичского Ребе для обложки Telegram-поста."""
    bank_rows = load_photo_bank_rows()
    plan = build_rebbe_cover_plan(title=title, rubric=rubric, occasion=occasion)
    candidates = collect_candidates(plan, bank_rows=bank_rows, photo_count=4)
    if exclude_urls:
        candidates = [
            c for c in candidates
            if c.get("full_url") not in exclude_urls and c.get("thumb_url") not in exclude_urls
        ]
    picks = curate_candidates_with_vision(title, rubric, plan, candidates, photo_count=3, cover_only=True)
    return picks[0] if picks else None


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
    stats = plan.get("_source_stats") or {}

    header_lines = [
        f"📸 <b>Подбор фото для статьи: «{safe_title}»</b>",
        f"<i>Рубрика: {safe_rubric} • Источник: {html.escape(source_label)}</i>",
    ]
    if safe_summary:
        header_lines.append(f"\n{safe_summary}")
    if stats:
        stats_str = ", ".join(f"{html.escape(k)} ({v})" for k, v in stats.items())
        header_lines.append(f"\n🔎 <b>Проверено кандидатов:</b> {stats_str}")
    if plan.get("_rejected_note"):
        header_lines.append(f"🧹 <b>Отсеяно Vision:</b> {html.escape(plan['_rejected_note'])}")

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
