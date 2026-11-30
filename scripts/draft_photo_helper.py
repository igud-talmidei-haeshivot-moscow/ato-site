import base64
import concurrent.futures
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

SITE_BASE_URL = "https://igud-talmidei-haeshivot-moscow.github.io/ato-site/"
TG_BOT_TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
TG_CHAT_ID = os.environ.get("TG_CHAT_ID", "").strip()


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
        img.save(out, format="JPEG", quality=88, optimize=True)
        return out.getvalue(), w, h


def visible_html_len(html_text: str) -> int:
    plain = re.sub(r"<[^>]+>", "", html_text or "")
    return len(html.unescape(plain))


# ================= ПРИОРИТЕТ 1: ИЗВЛЕЧЕНИЕ ФОТО ИЗ PDF СТАТЬИ =================
def extract_pdf_illustrations(pdf_bytes: bytes, max_candidates: int = 5) -> list[dict]:
    doc = pymupdf.open(stream=pdf_bytes, filetype="pdf")
    total_pages = len(doc)

    # Считаем, на скольких страницах встречается каждый xref (отсеиваем шаблонные фоны и логотипы)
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


# ================= ПРИОРИТЕТ 2: БЫСТРЫЙ АВТОПОИСК ОДНОЙ ОБЛОЖКИ =================
def plan_cover_queries_from_draft(title: str, rubric: str, draft: str) -> dict:
    """Строит точные запросы по уже готовому тексту поста (без повторной отправки тяжёлого PDF)."""
    prompt = f"""Ты — бильд-редактор Telegram-канала хасидского сообщества учеников ешивы АТО (Москва, Хабад).
Нужна ОДНА сильная, уместная фотография-обложка к этому посту.

ЗАГОЛОВОК СТАТЬИ: {title}
РУБРИКА: {rubric or "Авто"}
ТЕКСТ ПОСТА:
{draft[:1500]}

ПРАВИЛА:
1. Пиши запросы СТРОГО НА АНГЛИЙСКОМ ЯЗЫКЕ (2–5 конкретных слов).
2. В `wikimedia_queries` дай 2 точных запроса для исторических мест, личностей Хабада, 770, книг, свитков (пример: "770 Eastern Parkway Brooklyn", "Peter and Paul Fortress Saint Petersburg", "Tanya Chabad book").
3. В `stock_queries` дай 2 предметных атмосферных запроса без абстракций (пример: "open antique book warm light", "shabbat candles glowing dark").
4. Избегай тем с чужой религиозной символикой или офисными стоками.

Верни строго JSON:
{{
  "wikimedia_queries": ["query 1", "query 2"],
  "stock_queries": ["query 1", "query 2"],
  "bank_keywords": ["ключевое слово 1", "ключевое слово 2"]
}}"""
    return photo_finder.call_gemini([{"text": prompt}], temperature=0.3, timeout=45)


def collect_fast_cover_candidates(queries: dict, max_candidates: int = 6) -> list[dict]:
    pool: list[dict] = []
    seen_urls: set[str] = set()

    def add_items(items: list[dict]) -> None:
        for item in items:
            key = item["full_url"].split("?")[0]
            if key in seen_urls:
                continue
            seen_urls.add(key)
            pool.append(item)

    bank_kw = queries.get("bank_keywords") or []
    wiki_qs = (queries.get("wikimedia_queries") or [])[:2]
    stock_qs = (queries.get("stock_queries") or [])[:2]

    # Параллельный опрос быстрых источников (Photo Bank + Wikimedia + Pexels)
    with concurrent.futures.ThreadPoolExecutor(max_workers=5) as ex:
        futures = []
        if bank_kw and photo_finder.PHOTO_BANK_CSV_URL:
            futures.append(ex.submit(photo_finder.search_photo_bank, bank_kw, 1))
        for q in wiki_qs:
            futures.append(ex.submit(photo_finder.search_wikimedia, q, 1, 4))
        if photo_finder.PEXELS_API_KEY:
            for q in stock_qs:
                futures.append(ex.submit(photo_finder.search_pexels, q, 1, 3))

        for fut in concurrent.futures.as_completed(futures):
            try:
                add_items(fut.result())
            except Exception as exc:
                print(f"Предупреждение при поиске: {exc}")

    # Openverse подключаем только если быстрые источники дали меньше 3 кандидатов
    if len(pool) < 3 and stock_qs:
        try:
            add_items(photo_finder.search_openverse(stock_qs[0], 1, limit=4))
        except Exception as exc:
            print(f"Предупреждение Openverse: {exc}")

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

    print("2/3. Параллельный поиск кандидатов...")
    candidates = collect_fast_cover_candidates(queries, max_candidates=6)
    print(f"Найдено кандидатов: {len(candidates)}")
    if not candidates:
        return None, ""

    # Параллельная загрузка превью (до 8 сек на всё вместо 1–2 минут)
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
        res_str = f"{cand['width']}×{cand['height']} px" if cand.get("width") else "размер не указан"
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

    # Пробуем скачать оригинал быстро (до 15 сек); если не успел — сразу берём уже скачанное превью (800 px достаточно для TG)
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


# ================= ПОДБОР + ОТПРАВКА ЧЕРНОВИКА С ФОТО =================
def select_cover_photo_for_draft(article: dict, draft: str, pdf_bytes: bytes) -> tuple[bytes | None, str]:
    try:
        pdf_candidates = extract_pdf_illustrations(pdf_bytes)
        print(f"Извлечено потенциальных иллюстраций из PDF: {len(pdf_candidates)}")
        if pdf_candidates:
            chosen = pick_best_pdf_image_with_vision(article.get("title", ""), draft, pdf_candidates)
            if chosen:
                return chosen, "из PDF статьи"
    except Exception as exc:
        print(f"Предупреждение при разборе изображений PDF: {exc}")

    try:
        return find_fallback_photo_online(article, draft)
    except Exception as exc:
        print(f"Предупреждение при внешнем подборе фото: {exc}")
        return None, ""


def build_article_reply_markup(article: dict) -> str:
    article_url = f"{SITE_BASE_URL}#article-{article['id']}"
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
    pdf_bytes: bytes,
    fallback_sender,
) -> None:
    """Подбирает фото (PDF -> быстрый автопоиск) и отправляет черновик с обложкой в Telegram."""
    photo_bytes, photo_source = select_cover_photo_for_draft(article, draft, pdf_bytes)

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
