import base64
import concurrent.futures
import csv
import hashlib
import html
import io
import json
import os
import re
import sys
from pathlib import Path

try:
    import pymupdf
except ImportError:
    import fitz as pymupdf

import requests
from PIL import Image, ImageOps

# Гарантируем доступ к соседнему модулю find_article_photos.py
_SCRIPTS_DIR = str(Path(__file__).resolve().parent)
if _SCRIPTS_DIR not in sys.path:
    sys.path.insert(0, _SCRIPTS_DIR)

import find_article_photos as photo_finder
import generate_tg_cover as cover_gen

SITE_BASE_URL = "https://igud-talmidei-haeshivot-moscow.github.io/ato-site/"
TG_BOT_TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
TG_CHAT_ID = os.environ.get("TG_CHAT_ID", "").strip()
TG_COVERS_CSV_URL = os.environ.get("TG_COVERS_CSV_URL", "").strip()

HEBREW_MONTHS_RU = {
    "nisan": "нисана",
    "iyyar": "ияра",
    "sivan": "сивана",
    "tamuz": "тамуза",
    "av": "ава",
    "elul": "элула",
    "tishrei": "тишрея",
    "cheshvan": "хешвана",
    "kislev": "кислева",
    "tevet": "тевета",
    "shvat": "швата",
    "adar": "адара",
}


# ================= ПОДГОТОВКА ИЗОБРАЖЕНИЯ ДЛЯ TELEGRAM =================
def normalize_image_for_telegram(raw_bytes: bytes, max_side: int = 1600) -> tuple[bytes, int, int]:
    """Приводит любую картинку (PNG/RGBA/CMYK/WebP/большой JPG) к чёткому RGB JPEG до 1600 px."""
    with Image.open(io.BytesIO(raw_bytes)) as img:
        img = ImageOps.exif_transpose(img)
        if img.mode in ("RGBA", "LA") or (img.mode == "P" and "transparency" in img.info):
            bg = Image.new("RGB", img.size, (255, 255, 255))
            rgba = img.convert("RGBA")
            bg.paste(rgba, mask=rgba.split()[-1])
            img = bg
        elif img.mode != "RGB":
            img = img.convert("RGB")

        w, h = img.size
        if max(w, h) > max_side:
            scale = max_side / float(max(w, h))
            img = img.resize(
                (max(1, int(w * scale)), max(1, int(h * scale))),
                Image.Resampling.LANCZOS,
            )
            w, h = img.size

        out = io.BytesIO()
        img.save(out, format="JPEG", quality=90, optimize=True)
        return out.getvalue(), w, h


def visible_html_len(html_text: str) -> int:
    plain = re.sub(r"<[^>]+>", "", html_text or "")
    return len(html.unescape(plain))


# ================= ПРИОРИТЕТ 0: ПАПКА ГОТОВЫХ ОБЛОЖЕК TELEGRAM (TG_COVERS) =================
def load_tg_covers_rows() -> list[dict]:
    if not TG_COVERS_CSV_URL:
        return []
    rows_parsed: list[dict] = []
    try:
        resp = requests.get(TG_COVERS_CSV_URL, headers={"User-Agent": photo_finder.USER_AGENT}, timeout=15)
        resp.raise_for_status()
        raw_rows = list(csv.reader(io.StringIO(resp.content.decode("utf-8-sig", errors="replace"))))
        for idx, row in enumerate(raw_rows[1:], 1):
            if len(row) < 3:
                continue
            name = (row[0] or "").strip()
            folder = (row[1] or "").strip()
            url = (row[2] or "").strip()
            notes = (row[3] or "").strip() if len(row) > 3 else ""
            if not url:
                continue
            drive_id = photo_finder.extract_drive_file_id(url)
            full_url = f"https://lh3.googleusercontent.com/d/{drive_id}=s0" if drive_id else url
            fallback_url = f"https://lh3.googleusercontent.com/d/{drive_id}" if drive_id else url
            rows_parsed.append(
                {
                    "row_id": idx,
                    "name": name,
                    "folder": folder,
                    "notes": notes,
                    "full_url": full_url,
                    "fallback_url": fallback_url,
                    "norm_name": photo_finder.normalize_ru(name),
                    "norm_all": photo_finder.normalize_ru(f"{name} {folder} {notes}"),
                }
            )
        print(f"Проверено готовых обложек в TG_Covers: {len(rows_parsed)}")
    except Exception as exc:
        print(f"Предупреждение при чтении TG_Covers: {exc}")
    return rows_parsed


def _expand_article_match_keys(article: dict) -> list[str]:
    keys: list[str] = []
    norm_title = photo_finder.normalize_ru(article.get("title", ""))
    if len(norm_title) >= 3:
        keys.append(norm_title)

    raw_tags = article.get("calendar_tags") or article.get("tags") or ""
    for tag in str(raw_tags).split(","):
        t = photo_finder.normalize_ru(tag)
        if not t:
            continue
        keys.append(t)
        m = re.match(r"^(\d{1,2})\s+([a-z]+)$", t)
        if m and m.group(2) in HEBREW_MONTHS_RU:
            keys.append(f"{m.group(1)} {HEBREW_MONTHS_RU[m.group(2)]}")
        if "chanukah" in t:
            keys.append("ханука")
        if "purim" in t:
            keys.append("пурим")
        if "pesach" in t:
            keys.append("песах")

    return list(dict.fromkeys(keys))


def _download_tg_cover(item: dict) -> tuple[bytes | None, str]:
    for url_try in (item["full_url"], item["fallback_url"]):
        try:
            raw_bytes, _ = photo_finder.fetch_image_bytes(url_try, max_bytes=16 * 1024 * 1024, timeout=20)
            jpeg_bytes, _, _ = normalize_image_for_telegram(raw_bytes)
            return jpeg_bytes, f"готовая обложка Telegram ({item['name']})"
        except Exception as exc:
            print(f"Не удалось скачать готовую обложку {url_try}: {exc}")
    return None, ""


def find_ready_tg_cover(article: dict, draft: str) -> tuple[bytes | None, str]:
    rows = load_tg_covers_rows()
    if not rows:
        return None, ""

    art_id = str(article.get("id", "")).strip()
    match_keys = _expand_article_match_keys(article)

    # 1. Мгновенный точный поиск по номеру статьи, названию или дате
    direct_matches: list[dict] = []
    for item in rows:
        n_name = item["norm_name"]
        n_all = item["norm_all"]

        # Совпадение по ID (например: "article-11", "11", "11 19 кислева")
        if art_id and (
            n_name == art_id
            or n_name.startswith(f"{art_id} ")
            or f"article {art_id}" in n_all
            or f"статья {art_id}" in n_all
        ):
            direct_matches.append(item)
            continue

        # Совпадение по точному названию статьи или календарной дате
        if any(k in n_all for k in match_keys):
            direct_matches.append(item)

    if len(direct_matches) == 1:
        print(f"Найдена точная готовая обложка в TG_Covers: «{direct_matches[0]['name']}»")
        return _download_tg_cover(direct_matches[0])

    # 2. Если совпало несколько обложек или названия нестандартные — 1 быстрый текстовый запрос к Gemini
    pool = direct_matches if direct_matches else rows[:60]
    catalog = "\n".join(
        f"[#{it['row_id']}] {it['name']}" + (f" (теги: {it['notes']})" if it["notes"] else "")
        for it in pool
    )
    prompt = f"""У редакции есть папка с ГОТОВЫМИ дизайнерскими обложками для постов Telegram.
Проверь, есть ли в списке обложка, сделанная ИМЕННО для этой статьи или её даты.

СТАТЬЯ: «{article.get('title', '')}» (ID #{art_id}, рубрика: {article.get('rubric', '')})
НАЧАЛО ПОСТА:
{draft[:450]}

СПИСОК ФАЙЛОВ В ПАПКЕ ГОТОВЫХ ОБЛОЖЕК:
{catalog}

СТРОГОЕ ПРАВИЛО:
Выбирай файл ТОЛЬКО если он точно соответствует теме/дате этой статьи (например, «19 Кислева» для статьи о 19 Кислева).
Если обложки под эту статью в папке нет — верни 0. Никогда не подставляй обложку от другой даты или темы.

Верни строго JSON:
{{"selected_row_id": 0, "reason_ru": "коротко"}}"""

    try:
        verdict = photo_finder.call_gemini([{"text": prompt}], temperature=0.1, timeout=30)
        sel_id = int(verdict.get("selected_row_id") or 0)
        print(f"TG_Covers вердикт: selected_row_id={sel_id} ({verdict.get('reason_ru', '')})")
        if sel_id:
            for it in pool:
                if it["row_id"] == sel_id:
                    return _download_tg_cover(it)
    except Exception as exc:
        print(f"Предупреждение при проверке TG_Covers через Gemini: {exc}")

    return None, ""


# ================= ПРИОРИТЕТ 1: ИЗВЛЕЧЕНИЕ ФОТО ИЗ PDF СТАТЬИ =================
def extract_pdf_illustrations(pdf_bytes: bytes, max_candidates: int = 5) -> list[dict]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    total_pages = len(doc)

    xref_pages: dict[int, set[int]] = {}
    page_img_info: list[tuple[int, int, float]] = []

    for page_idx in range(total_pages):
        page = doc[page_idx]
        page_area = max(page.rect.width * page.rect.height, 1.0)
        for img in page.get_images(full=True):
            xref = img[0]
            xref_pages.setdefault(xref, set()).add(page_idx)
            rects = page.get_image_rects(xref)
            max_cov = 0.0
            for r in rects:
                cov = (r.width * r.height) / page_area
                if cov > max_cov:
                    max_cov = cov
            page_img_info.append((page_idx, xref, max_cov))

    candidates: list[dict] = []
    seen_xrefs: set[int] = set()
    seen_hashes: set[str] = set()

    for page_idx, xref, cov in page_img_info:
        if xref in seen_xrefs:
            continue
        seen_xrefs.add(xref)

        if total_pages >= 2 and len(xref_pages.get(xref, set())) >= 2:
            continue
        if cov > 0.72:
            continue

        try:
            base_img = doc.extract_image(xref)
        except Exception:
            continue
        if not base_img or not base_img.get("image"):
            continue

        w = int(base_img.get("width") or 0)
        h = int(base_img.get("height") or 0)
        if w < 350 or h < 250 or (w * h) < 120_000:
            continue

        ratio = w / max(h, 1)
        if ratio < 0.55 or ratio > 2.4:
            continue

        raw_bytes = base_img["image"]
        digest = hashlib.sha1(raw_bytes[:65536]).hexdigest()
        if digest in seen_hashes:
            continue
        seen_hashes.add(digest)

        try:
            jpeg_bytes, nw, nh = normalize_image_for_telegram(raw_bytes)
        except Exception:
            continue

        candidates.append(
            {
                "page": page_idx + 1,
                "width": nw,
                "height": nh,
                "area": w * h,
                "bytes": jpeg_bytes,
            }
        )

    doc.close()
    candidates.sort(key=lambda x: (x["page"], -x["area"]))
    return candidates[:max_candidates]


def pick_best_pdf_image_with_vision(title: str, draft: str, candidates: list[dict]) -> bytes | None:
    if not candidates:
        return None

    prompt = f"""Ты — бильд-редактор Telegram-канала хасидского сообщества учеников ешивы АТО (Москва).
Из PDF-файла статьи «{title}» извлечены пронумерованные изображения.

ТЕКСТ БУДУЩЕГО ПОСТА:
{draft[:1200]}

ЗАДАЧА:
Выбери ОДНО лучшее изображение, которое является настоящей фотографией или журнальной иллюстрацией для обложки этого поста.

СТРОГО ОТКЛОНЯЙ (выбирай 0, если все кандидаты такие):
- фоновые текстуры, подложки страниц, декоративные рамки, орнаменты, монеты/ноты с полей макета;
- скриншоты/сканы сплошного текста без иллюстрации;
- логотипы, гербы, пустые или обрезанные технические элементы.

Верни строго JSON:
{{
  "selected_num": 1,
  "score": 9,
  "reason_ru": "Короткое пояснение"
}}
Если ни один кандидат не годится на роль настоящей обложки (оценка ниже 7), верни "selected_num": 0."""

    parts: list[dict] = [{"text": prompt}]
    for idx, cand in enumerate(candidates, 1):
        parts.append(
            {
                "text": f"\n--- КАНДИДАТ ИЗ PDF #{idx} (стр. {cand['page']}, {cand['width']}×{cand['height']} px) ---"
            }
        )
        parts.append(
            {
                "inline_data": {
                    "mime_type": "image/jpeg",
                    "data": base64.b64encode(cand["bytes"]).decode("ascii"),
                }
            }
        )

    verdict = photo_finder.call_gemini(parts, temperature=0.15, timeout=60)
    sel_num = int(verdict.get("selected_num") or 0)
    score = int(verdict.get("score") or 0)
    print(f"PDF Vision вердикт: selected_num={sel_num}, score={score}, {verdict.get('reason_ru', '')}")

    if 1 <= sel_num <= len(candidates) and score >= 7:
        return candidates[sel_num - 1]["bytes"]
    return None


# ================= ПРИОРИТЕТ 2: БЫСТРЫЙ АВТОПОИСК (МЕДИАТЕКА + WIKIMEDIA/СТОКИ) =================
def plan_cover_queries_from_draft(title: str, rubric: str, draft: str) -> dict:
    prompt = f"""Ты — бильд-редактор Telegram-канала хасидского сообщества учеников ешивы АТО (Москва, Хабад).
Нужна ОДНА сильная, уместная фотография-обложка к этому посту.

ЗАГОЛОВОК СТАТЬИ: {title}
РУБРИКА: {rubric or "Авто"}
ТЕКСТ ПОСТА:
{draft[:1500]}

ПРАВИЛА:
1. Пиши внешние запросы СТРОГО НА АНГЛИЙСКОМ ЯЗЫКЕ (2–5 конкретных слов).
2. В `wikimedia_queries` дай 2 точных запроса для исторических мест, личностей Хабада, 770, книг, свитков.
3. В `stock_queries` дай 2 предметных атмосферных запроса без абстракций.
4. В `bank_keywords` дай 2–3 русских ключевых слова для поиска в Медиатеке АТО (например: "Ребе", "Раяц", "770", "развороты").

Верни строго JSON:
{{
  "wikimedia_queries": ["query 1", "query 2"],
  "stock_queries": ["query 1", "query 2"],
  "bank_keywords": ["ключевое слово 1", "ключевое слово 2"]
}}"""
    return photo_finder.call_gemini([{"text": prompt}], temperature=0.3, timeout=45)


def collect_fast_cover_candidates(queries: dict, max_candidates: int = 14) -> list[dict]:
    pool: list[dict] = []
    seen_urls: set[str] = set()

    def add_items(items: list[dict]) -> None:
        for item in items:
            key = item["full_url"].split("?")[0].split("=")[0]
            if key in seen_urls:
                continue
            seen_urls.add(key)
            pool.append(item)

    bank_kw = queries.get("bank_keywords") or []
    wiki_qs = (queries.get("wikimedia_queries") or [])[:2]
    stock_qs = (queries.get("stock_queries") or [])[:2]

    with concurrent.futures.ThreadPoolExecutor(max_workers=8) as ex:
        futures = []
        if bank_kw and photo_finder.PHOTO_BANK_CSV_URL:
            futures.append(ex.submit(photo_finder.search_photo_bank, bank_kw, 1))
        for q in wiki_qs:
            futures.append(ex.submit(photo_finder.search_chabadpedia_he, q, 1, 5))
            futures.append(ex.submit(photo_finder.search_chabadpedia_en, q, 1, 5))
            futures.append(ex.submit(photo_finder.search_wikimedia, q, 1, 6))
        for q in stock_qs:
            if photo_finder.PEXELS_API_KEY:
                futures.append(ex.submit(photo_finder.search_pexels, q, 1, 5))
            if getattr(photo_finder, "UNSPLASH_ACCESS_KEY", ""):
                futures.append(ex.submit(photo_finder.search_unsplash, q, 1, 5))
            futures.append(ex.submit(photo_finder.search_openverse, q, 1, 6))

        for fut in concurrent.futures.as_completed(futures):
            try:
                add_items(fut.result())
            except Exception as exc:
                print(f"Предупреждение при поиске: {exc}")

    pool.sort(key=lambda x: (-x.get("priority", 1), -(x.get("width", 0) * x.get("height", 0))))
    return pool[:max_candidates]


def download_candidate_thumb(cand: dict) -> tuple[dict, bytes, str] | None:
    try:
        img_bytes, mime = photo_finder.fetch_image_bytes(
            cand["thumb_url"],
            max_bytes=4 * 1024 * 1024,
            timeout=8,
        )
        return cand, img_bytes, mime
    except Exception as exc:
        print(f"Пропуск превью ({cand['source']}): {exc}")
        return None


def find_fallback_photo_online(article: dict, draft: str) -> tuple[bytes | None, str]:
    title = article.get("title", "")
    rubric = article.get("rubric", "")

    print("1/3. Подбираю поисковые запросы по тексту черновика...")
    queries = plan_cover_queries_from_draft(title, rubric, draft)

    print("2/3. Параллельный поиск кандидатов (Медиатека АТО / Wikimedia / стоки)...")
    candidates = collect_fast_cover_candidates(queries, max_candidates=14)
    print(f"Найдено кандидатов: {len(candidates)}")
    if not candidates:
        return None, ""

    loaded: list[tuple[dict, bytes, str]] = []
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        for res in ex.map(download_candidate_thumb, candidates):
            if res is not None:
                loaded.append(res)

    if not loaded:
        return None, ""

    print(f"3/3. Gemini Vision оценивает {len(loaded)} превью...")
    prompt = f"""Ты — строгий бильд-редактор Telegram-канала хасидского сообщества учеников ешивы АТО (Москва, Хабад).
Выбери ОДНО лучшее фото-обложку к посту «{title}».

ТЕКСТ ПОСТА:
{draft[:1200]}

ЖЁСТКИЙ ЧЕК-ЛИСТ ОТСЕВА (отклоняй без жалости):
1. Любая нееврейская религиозная символика (кресты, церкви, иконы, статуи, ёлки).
2. Нескромные изображения (строго стандарты цниюта хасидской ешивы).
3. Водяные знаки, логотипы стоков, крупный посторонний текст, дешёвые офисные стоки.
4. Искажённый иврит или кадры мимо темы поста.

Верни строго JSON:
{{
  "selected_num": 1,
  "score": 9,
  "reason_ru": "Коротко почему кадр подходит"
}}
Если ни один кадр не тянет на 7+ из 10, верни "selected_num": 0."""

    parts: list[dict] = [{"text": prompt}]
    for idx, (cand, img_bytes, mime) in enumerate(loaded, 1):
        res_str = f"{cand['width']}×{cand['height']} px" if cand.get("width") else "архив АТО"
        parts.append(
            {
                "text": f"\n--- КАНДИДАТ #{idx} ({cand['source']}, {res_str}) ---\nНазвание: {cand['title']}"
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

    verdict = photo_finder.call_gemini(parts, temperature=0.15, timeout=60)
    sel_num = int(verdict.get("selected_num") or 0)
    score = int(verdict.get("score") or 0)
    print(f"Online Vision вердикт: selected_num={sel_num}, score={score}, {verdict.get('reason_ru', '')}")

    if not (1 <= sel_num <= len(loaded) and score >= 7):
        return None, ""

    chosen_cand, thumb_bytes, _ = loaded[sel_num - 1]
    source_name = chosen_cand.get("source", "внешний источник")

    try:
        full_bytes, _ = photo_finder.fetch_image_bytes(
            chosen_cand["full_url"],
            max_bytes=12 * 1024 * 1024,
            timeout=15,
        )
        jpeg_bytes, _, _ = normalize_image_for_telegram(full_bytes)
        return jpeg_bytes, source_name
    except Exception as exc:
        print(f"Оригинал недоступен/тяжёлый ({exc}), использую превью...")
        jpeg_bytes, _, _ = normalize_image_for_telegram(thumb_bytes)
        return jpeg_bytes, source_name


# ================= КАСКАД + ОТПРАВКА ЧЕРНОВИКА С ФОТО =================
def select_cover_photo_for_draft(
    article: dict,
    draft: str,
    pdf_bytes: bytes | None = None,
    occasion: str = "",
    mode: str = "date",
    cover_meta: dict | None = None,
) -> tuple[bytes | None, str]:
    # Приоритет 0: Готовая дизайнерская обложка из папки "Обложки для Telegram"
    if mode != "site_update":
        try:
            ready_bytes, ready_src = find_ready_tg_cover(article, draft)
            if ready_bytes:
                return ready_bytes, ready_src
        except Exception as exc:
            print(f"Предупреждение при поиске готовой обложки TG_Covers: {exc}")

    subject_bytes: bytes | None = None
    subject_src = ""

    # Приоритет 1: Фотография из самого PDF статьи
    if pdf_bytes:
        try:
            pdf_candidates = extract_pdf_illustrations(pdf_bytes)
            print(f"Извлечено потенциальных иллюстраций из PDF: {len(pdf_candidates)}")
            if pdf_candidates:
                chosen = pick_best_pdf_image_with_vision(article.get("title", ""), draft, pdf_candidates)
                if chosen:
                    subject_bytes = chosen
                    subject_src = "из PDF статьи"
        except Exception as exc:
            print(f"Предупреждение при разборе изображений PDF: {exc}")

    # Приоритет 2: Быстрый автопоиск (Медиатека АТО -> Chabadpedia / Wikimedia / стоки)
    if not subject_bytes:
        try:
            found_bytes, found_src = find_fallback_photo_online(article, draft)
            if found_bytes:
                subject_bytes = found_bytes
                subject_src = found_src
        except Exception as exc:
            print(f"Предупреждение при внешнем подборе фото: {exc}")

    # Приоритет 3: Автогенерация фирменной обложки АТО (Playwright 1200x1200)
    try:
        meta = cover_meta or cover_gen.extract_cover_meta_with_gemini(
            draft,
            title=article.get("title", ""),
            occasion=occasion,
            mode=mode,
        )
        rendered = cover_gen.render_ato_cover(meta, subject_bytes=subject_bytes)
        src_note = f"авто-обложка АТО + {subject_src}" if subject_src else "авто-обложка АТО (без фото)"
        return rendered, src_note
    except Exception as exc:
        print(f"Предупреждение при рендере авто-обложки АТО: {exc}")
        if subject_bytes:
            return subject_bytes, subject_src
        return None, ""


def build_article_reply_markup(article: dict) -> str:
    custom_url = article.get("custom_url")
    article_url = custom_url or f"{SITE_BASE_URL}#article-{article['id']}"
    buttons = [{"text": "Открыть на сайте", "url": article_url}]
    if article.get("pdf_url"):
        buttons.append({"text": "Исходник PDF", "url": article["pdf_url"]})
    return json.dumps({"inline_keyboard": [buttons]}, ensure_ascii=False)


def tg_send_photo(photo_bytes: bytes, caption: str, reply_markup: str | None = None) -> None:
    data = {
        "chat_id": TG_CHAT_ID,
        "caption": caption,
        "parse_mode": "HTML",
    }
    if reply_markup:
        data["reply_markup"] = reply_markup

    resp = requests.post(
        f"https://api.telegram.org/bot{TG_BOT_TOKEN}/sendPhoto",
        data=data,
        files={"photo": ("ato_cover.jpg", photo_bytes, "image/jpeg")},
        timeout=45,
    )
    if not resp.ok:
        raise RuntimeError(f"Telegram sendPhoto HTTP {resp.status_code}: {resp.text[:300]}")


def send_draft_with_photo_to_telegram(
    draft: str,
    article: dict,
    pdf_bytes: bytes | None,
    fallback_sender,
    occasion: str = "",
    mode: str = "date",
    cover_meta: dict | None = None,
) -> None:
    """Подбирает фото (TG_Covers -> PDF -> автопоиск -> авто-обложка АТО) и отправляет черновик в Telegram."""
    photo_bytes, photo_source = select_cover_photo_for_draft(
        article,
        draft,
        pdf_bytes=pdf_bytes,
        occasion=occasion,
        mode=mode,
        cover_meta=cover_meta,
    )

    if not photo_bytes:
        print("Подходящая обложка не найдена — отправляю стандартный текстовый черновик.")
        fallback_sender(draft, article)
        return

    print(f"Выбрана обложка для черновика ({photo_source}, {len(photo_bytes) // 1024} КБ).")
    reply_markup = build_article_reply_markup(article)

    if visible_html_len(draft) <= 1020:
        try:
            tg_send_photo(photo_bytes, caption=draft, reply_markup=reply_markup)
            return
        except Exception as exc:
            print(f"sendPhoto с полным текстом не прошёл ({exc}), отправляю раздельно...")

    try:
        safe_title = html.escape(article.get("title", "Статья АТО"))
        short_caption = (
            f"🖼 <b>Обложка к черновику: «{safe_title}»</b>\n"
            f"<i>Источник: {html.escape(photo_source)} • Текст поста длиннее лимита подписи (1024 симв.), "
            f"поэтому отправлен следующим сообщением.</i>"
        )
        tg_send_photo(photo_bytes, caption=short_caption)
    except Exception as exc:
        print(f"Не удалось отправить отдельную обложку: {exc}")

    fallback_sender(draft, article)
