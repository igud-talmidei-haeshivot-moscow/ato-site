import base64
import html
import io
import re
from collections import deque
from pathlib import Path

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
LOGO_PATH = REPO_ROOT / "logo.png"


def _to_data_uri(raw_bytes: bytes, mime: str = "image/jpeg") -> str:
    b64 = base64.b64encode(raw_bytes).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _load_logo_data_uri() -> str:
    """Готовит белый инвертированный логотип АТО без белой плашки и нижней подписи."""
    if not LOGO_PATH.exists():
        return ""
    try:
        with Image.open(LOGO_PATH) as src:
            im = src.convert("RGBA")
        w, h = im.size
        px = im.load()

        # 1. Удаляем внешний белый фон заливкой BFS от краёв, сохраняя внутреннюю «א»
        visited = bytearray(w * h)
        q: deque[tuple[int, int]] = deque()
        for x in range(w):
            q.append((x, 0))
            q.append((x, h - 1))
        for y in range(h):
            q.append((0, y))
            q.append((w - 1, y))

        while q:
            cx, cy = q.popleft()
            idx = cy * w + cx
            if visited[idx]:
                continue
            visited[idx] = 1
            r, g, b, a = px[cx, cy]
            if r >= 232 and g >= 232 and b >= 232:
                px[cx, cy] = (r, g, b, 0)
                if cx > 0:
                    q.append((cx - 1, cy))
                if cx + 1 < w:
                    q.append((cx + 1, cy))
                if cy > 0:
                    q.append((cx, cy - 1))
                if cy + 1 < h:
                    q.append((cx, cy + 1))
            elif r >= 200 and g >= 200 and b >= 200:
                lum = (r + g + b) / 3.0
                new_a = max(0, min(a, int((232 - lum) / 32.0 * 255)))
                px[cx, cy] = (r, g, b, new_a)

        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)

        # 2. Обрезаем нижнюю русскую/английскую подпись под «איגוד תלמידי הישיבות»
        cw, ch = im.size
        cpx = im.load()
        row_dark = [
            sum(
                1
                for x in range(cw)
                if cpx[x, y][3] > 40
                and (cpx[x, y][0] + cpx[x, y][1] + cpx[x, y][2]) / 3.0 < 185
            )
            for y in range(ch)
        ]
        thresh = max(4, int(cw * 0.008))
        bands: list[tuple[int, int]] = []
        in_band = False
        band_start = 0
        for y, cnt in enumerate(row_dark):
            if cnt > thresh and not in_band:
                in_band = True
                band_start = y
            elif cnt <= thresh and in_band:
                in_band = False
                if y - band_start >= 3:
                    bands.append((band_start, y))
        if in_band and ch - band_start >= 3:
            bands.append((band_start, ch))

        cut_y: int | None = None
        for b_start, b_end in bands:
            b_h = b_end - b_start
            if b_start >= int(ch * 0.50) and b_h >= max(18, int(ch * 0.10)):
                cut_y = min(ch, b_end + 4)
                break
        if cut_y is None:
            cut_y = int(ch * 0.80)
        im = im.crop((0, 0, cw, cut_y))

        bbox = im.getbbox()
        if bbox:
            im = im.crop(bbox)

        # 3. Перекрашиваем тёмные элементы в чистый белый (#FFFFFF),
        #    а светлую внутреннюю «א» делаем прозрачной под тёмно-синий фон
        fw, fh = im.size
        fpx = im.load()
        for y in range(fh):
            for x in range(fw):
                r, g, b, a = fpx[x, y]
                if a == 0:
                    continue
                lum = 0.299 * r + 0.587 * g + 0.114 * b
                if lum <= 110:
                    fpx[x, y] = (255, 255, 255, a)
                elif lum >= 215:
                    fpx[x, y] = (255, 255, 255, 0)
                else:
                    inv = (215.0 - lum) / (215.0 - 110.0)
                    new_a = max(0, min(a, int(round(a * inv))))
                    fpx[x, y] = (255, 255, 255, new_a)

        buf = io.BytesIO()
        im.save(buf, format="PNG", optimize=True)
        return _to_data_uri(buf.getvalue(), "image/png")
    except Exception:
        return _to_data_uri(LOGO_PATH.read_bytes(), "image/png")


def derive_cover_meta_fallback(draft: str, title: str, occasion: str = "", mode: str = "date") -> dict:
    """Надёжный локальный фолбэк для извлечения текстов обложки из готового черновика поста."""
    plain_lines = []
    for line in (draft or "").splitlines():
        clean = re.sub(r"<[^>]+>", "", line).strip()
        if clean and not clean.startswith("http") and not clean.startswith("#"):
            plain_lines.append(clean)

    first_line = plain_lines[0] if plain_lines else (title or "Игуд Талмидей а-Ешивот")
    hook = ""
    headline = title or first_line

    parts = re.split(r"(?<=[.!?])\s+", first_line, maxsplit=1)
    if len(parts) == 2:
        headline = parts[0].rstrip(".")
        hook = parts[1]
    else:
        headline = first_line.rstrip(".")

    quote_match = re.search(r"<blockquote>([\s\S]*?)</blockquote>", draft or "", flags=re.I)
    quote = re.sub(r"<[^>]+>", "", quote_match.group(1)).strip() if quote_match else ""
    if not quote and len(plain_lines) >= 2:
        quote = plain_lines[1][:130]

    badge_num = ""
    badge_label = "СТАТЬЯ АТО"
    if mode == "site_update":
        badge_num = "НОВОЕ"
        badge_label = "НА САЙТЕ"
    elif occasion:
        m = re.match(r"^(\d{1,2})\s+(.+)$", occasion.strip())
        if m:
            badge_num = m.group(1)
            badge_label = m.group(2).upper()
        else:
            badge_label = occasion.strip().upper()[:24]

    return {
        "badge_num": badge_num,
        "badge_label": badge_label,
        "cover_title": headline[:72],
        "cover_hook": hook[:110],
        "cover_quote": quote[:150],
    }


def extract_cover_meta_with_gemini(
    draft: str,
    title: str,
    occasion: str = "",
    mode: str = "date",
) -> dict:
    """Просит Gemini компактно оформить 5 текстовых элементов обложки в стиле АТО."""
    fallback = derive_cover_meta_fallback(draft, title, occasion, mode)
    try:
        import find_article_photos as photo_finder
    except Exception:
        return fallback

    prompt = f"""Подготовь короткие тексты для квадратной обложки Telegram-поста сообщества АТО (Томхей Тмимим Москва).

РЕЖИМ: {mode}
ПОВОД: {occasion or "—"}
ЗАГОЛОВОК: {title}
ТЕКСТ ПОСТА:
{draft[:1200]}

ПРАВИЛА:
1. `badge_num`: короткое число или метка для начала бирюзово-голубой плашки даты (например: "10", "19", "НОВОЕ", или "" если нужна только подпись).
2. `badge_label`: короткая подпись В ВЕРХНЕМ РЕГИСТРЕ (например: "ТЕВЕТА", "КИСЛЕВА", "НЕДЕЛЬНАЯ ГЛАВА", "НА САЙТЕ", "СТАТЬЯ").
3. `cover_title`: главный крупный заголовок в 2–3 коротких слова/строки (до 45 символов), в стиле «ПСАК-ДИН О МОШИАХЕ» или «РОШ А-ШАНА ХАСИДИЗМА».
4. `cover_hook`: интригующий вопрос или подзаголовок (до 85 символов), например «Как галахическое постановление изменило реальность?».
5. `cover_quote`: короткая подводка/лид (до 125 символов) для левой колонки под подзаголовком.
6. Пиши «Б-г», «Б-жественный» строго через дефис. Никаких HTML-тегов.

Верни строго JSON:
{{
  "badge_num": "",
  "badge_label": "",
  "cover_title": "",
  "cover_hook": "",
  "cover_quote": ""
}}"""

    try:
        res = photo_finder.call_gemini([{"text": prompt}], temperature=0.2, timeout=35)
        return {
            "badge_num": str(res.get("badge_num") or fallback["badge_num"]).strip()[:14],
            "badge_label": str(res.get("badge_label") or fallback["badge_label"]).strip()[:28],
            "cover_title": str(res.get("cover_title") or fallback["cover_title"]).strip()[:72],
            "cover_hook": str(res.get("cover_hook") or fallback["cover_hook"]).strip()[:110],
            "cover_quote": str(res.get("cover_quote") or fallback["cover_quote"]).strip()[:150],
        }
    except Exception as exc:
        print(f"Предупреждение при генерации метаданных обложки ({exc}), использую локальный разбор.")
        return fallback


def build_cover_html(meta: dict, subject_bytes: bytes | None = None) -> str:
    logo_uri = _load_logo_data_uri()
    subject_uri = _to_data_uri(subject_bytes, "image/jpeg") if subject_bytes else ""

    badge_num = (meta.get("badge_num") or "").strip()
    badge_label = (meta.get("badge_label") or "АТО • МОСКВА").strip().upper()
    pill_text = html.escape(f"{badge_num} {badge_label}".strip())

    raw_title = (meta.get("cover_title") or "ИГУД ТАЛМИДЕЙ А-ЕШИВОТ").strip().upper()
    cover_title = html.escape(raw_title)
    cover_hook = html.escape((meta.get("cover_hook") or "").strip())
    cover_quote = html.escape((meta.get("cover_quote") or "").strip())

    t_len = len(raw_title)
    if t_len <= 16:
        title_size = "96px"
        title_line = "0.96"
    elif t_len <= 24:
        title_size = "84px"
        title_line = "0.98"
    elif t_len <= 34:
        title_size = "72px"
        title_line = "1.00"
    elif t_len <= 48:
        title_size = "62px"
        title_line = "1.03"
    else:
        title_size = "52px"
        title_line = "1.06"

    hook_html = f'<div class="hook">{cover_hook}</div>' if cover_hook else ""
    quote_html = f'<div class="lead">{cover_quote}</div>' if cover_quote else ""
    logo_html = (
        f'<img src="{logo_uri}" alt="АТО" class="logo-img" />'
        if logo_uri
        else '<div class="logo-fallback">איגוד תלמידי הישיבות</div>'
    )
    if subject_uri:
        photo_html = f'<div class="photo-card"><img src="{subject_uri}" class="photo-img" alt="" /></div>'
    else:
        photo_html = (
            '<div class="photo-card photo-placeholder">'
            '<div class="placeholder-mark">א</div>'
            '<div class="placeholder-sub">איגוד תלמידי הישיבות</div>'
            "</div>"
        )

    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<link rel="preconnect" href="https://fonts.googleapis.com" />
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
<link href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@600;700&family=Inter:wght@400;500;600;700;800&family=Noto+Serif+Display:wdth,wght@62.5..100,600;62.5..100,700&family=Playfair+Display:wght@600;700;800&display=swap" rel="stylesheet" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1200px;
    height: 1200px;
    overflow: hidden;
    background: #09182B;
    font-family: "Inter", "DejaVu Sans", "Liberation Sans", "Noto Sans", Arial, sans-serif;
    color: #FFFFFF;
    -webkit-font-smoothing: antialiased;
  }}
  .canvas {{
    position: relative;
    width: 1200px;
    height: 1200px;
    background:
      radial-gradient(circle at 82% 18%, rgba(40, 185, 198, 0.12) 0%, rgba(13, 33, 58, 0) 44%),
      radial-gradient(circle at 18% 78%, rgba(56, 163, 216, 0.10) 0%, rgba(9, 24, 43, 0) 52%),
      linear-gradient(155deg, #09182B 0%, #0B1D33 52%, #0D213A 100%);
  }}

  /* Тонкая журнальная сетка */
  .grid-v-main {{
    position: absolute;
    top: 0;
    bottom: 0;
    left: 600px;
    width: 1px;
    background: rgba(255, 255, 255, 0.09);
    z-index: 2;
  }}
  .grid-h-header {{
    position: absolute;
    top: 212px;
    left: 0;
    right: 0;
    height: 1px;
    background: rgba(255, 255, 255, 0.11);
    z-index: 2;
  }}
  .grid-v-accent {{
    position: absolute;
    top: 212px;
    bottom: 0;
    left: 660px;
    width: 1px;
    background: rgba(255, 255, 255, 0.05);
    z-index: 1;
  }}
  .grid-h-accent {{
    position: absolute;
    top: 560px;
    left: 600px;
    right: 0;
    height: 1px;
    background: rgba(255, 255, 255, 0.05);
    z-index: 1;
  }}

  /* Верхняя полоса (шапка) */
  .header {{
    position: absolute;
    top: 0;
    left: 0;
    width: 1200px;
    height: 212px;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 76px 0 72px;
    z-index: 5;
  }}
  .logo-wrap {{
    display: flex;
    align-items: center;
    justify-content: flex-start;
    max-width: 310px;
    height: 128px;
  }}
  .logo-img {{
    max-width: 280px;
    max-height: 118px;
    width: auto;
    height: auto;
    object-fit: contain;
    display: block;
  }}
  .logo-fallback {{
    font-family: "Noto Serif Display", "Playfair Display", Georgia, serif;
    font-size: 28px;
    font-weight: 700;
    color: #FFFFFF;
    letter-spacing: 0.04em;
  }}
  .date-pill {{
    display: inline-flex;
    align-items: center;
    justify-content: center;
    padding: 15px 34px;
    border-radius: 999px;
    background: linear-gradient(90deg, #2E98D4 0%, #28B9C6 100%);
    color: #FFFFFF;
    font-family: "Inter", "DejaVu Sans", "Liberation Sans", Arial, sans-serif;
    font-size: 28px;
    font-weight: 800;
    line-height: 1;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    white-space: nowrap;
  }}

  /* Левая текстовая колонка */
  .left-col {{
    position: absolute;
    top: 212px;
    left: 0;
    width: 600px;
    height: 988px;
    padding: 64px 56px 96px 76px;
    display: flex;
    flex-direction: column;
    justify-content: center;
    z-index: 4;
  }}
  .headline {{
    font-family: "Noto Serif Display", "Playfair Display", "Cormorant Garamond", "DejaVu Serif", Georgia, serif;
    font-variation-settings: "wdth" 68, "wght" 700;
    font-size: {title_size};
    font-weight: 700;
    line-height: {title_line};
    letter-spacing: -0.025em;
    color: #FFFFFF;
    text-transform: uppercase;
    word-break: break-word;
    overflow-wrap: break-word;
  }}
  .accent-bar {{
    width: 100px;
    height: 5px;
    background: linear-gradient(90deg, #38A3D8 0%, #24B6C9 100%);
    border-radius: 2px;
    margin: 34px 0 36px 0;
  }}
  .hook {{
    font-family: "Inter", "DejaVu Sans", "Liberation Sans", Arial, sans-serif;
    font-size: 31px;
    font-weight: 700;
    line-height: 1.28;
    letter-spacing: -0.01em;
    color: #38A3D8;
    margin-bottom: 36px;
  }}
  .lead {{
    border-left: 3px solid #38A3D8;
    padding: 4px 0 4px 22px;
    font-family: "Inter", "DejaVu Sans", "Liberation Sans", Arial, sans-serif;
    font-size: 24px;
    font-weight: 400;
    line-height: 1.44;
    color: rgba(255, 255, 255, 0.90);
    max-width: 468px;
  }}

  /* Правая фото-колонка */
  .right-col {{
    position: absolute;
    top: 212px;
    left: 600px;
    width: 600px;
    height: 988px;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 44px 64px 72px 64px;
    z-index: 4;
  }}
  .photo-card {{
    width: 472px;
    height: 856px;
    border-radius: 26px;
    border: 1.5px solid rgba(160, 215, 240, 0.35);
    overflow: hidden;
    background: #0D213A;
  }}
  .photo-img {{
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 18%;
    display: block;
  }}
  .photo-placeholder {{
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 18px;
    background: linear-gradient(160deg, #0D213A 0%, #09182B 100%);
  }}
  .placeholder-mark {{
    font-family: "Noto Serif Display", "DejaVu Serif", Georgia, serif;
    font-size: 120px;
    font-weight: 700;
    color: rgba(56, 163, 216, 0.38);
    line-height: 1;
  }}
  .placeholder-sub {{
    font-size: 22px;
    color: rgba(255, 255, 255, 0.45);
    letter-spacing: 0.08em;
  }}
</style>
</head>
<body>
  <div class="canvas">
    <div class="grid-v-main"></div>
    <div class="grid-h-header"></div>
    <div class="grid-v-accent"></div>
    <div class="grid-h-accent"></div>

    <header class="header">
      <div class="logo-wrap">{logo_html}</div>
      <div class="date-pill">{pill_text}</div>
    </header>

    <section class="left-col">
      <div class="headline">{cover_title}</div>
      <div class="accent-bar"></div>
      {hook_html}
      {quote_html}
    </section>

    <section class="right-col">
      {photo_html}
    </section>
  </div>
</body>
</html>"""


def render_ato_cover(
    meta: dict,
    subject_bytes: bytes | None = None,
) -> bytes:
    """Рендерит квадратную обложку АТО (1200x1200 RGB JPEG) через Playwright."""
    from playwright.sync_api import sync_playwright

    html_doc = build_cover_html(meta, subject_bytes=subject_bytes)
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        page = browser.new_page(viewport={"width": 1200, "height": 1200})
        try:
            page.set_content(html_doc, wait_until="networkidle", timeout=15000)
        except Exception:
            page.set_content(html_doc, wait_until="load")
        try:
            page.evaluate("() => document.fonts.ready")
        except Exception:
            pass
        png_bytes = page.screenshot(type="png")
        browser.close()

    with Image.open(io.BytesIO(png_bytes)) as img:
        rgb = img.convert("RGB")
        if rgb.size != (1200, 1200):
            rgb = rgb.resize((1200, 1200), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        rgb.save(out, format="JPEG", quality=92, optimize=True)
        return out.getvalue()
