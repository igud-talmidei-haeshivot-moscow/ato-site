import base64
import html
import io
import re
from pathlib import Path

from PIL import Image

REPO_ROOT = Path(__file__).resolve().parent.parent
LOGO_PATH = REPO_ROOT / "logo.png"


def _to_data_uri(raw_bytes: bytes, mime: str = "image/jpeg") -> str:
    b64 = base64.b64encode(raw_bytes).decode("ascii")
    return f"data:{mime};base64,{b64}"


def _load_logo_data_uri() -> str:
    if LOGO_PATH.exists():
        return _to_data_uri(LOGO_PATH.read_bytes(), "image/png")
    return ""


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
1. `badge_num`: короткое число или метка для белого левого блока плашки (например: "19", "25", "НОВОЕ", или "" если плашка целиком золотая).
2. `badge_label`: короткая подпись для золотого блока плашки В ВЕРХНЕМ РЕГИСТРЕ (например: "КИСЛЕВА", "НЕДЕЛЬНАЯ ГЛАВА", "НА САЙТЕ", "СТАТЬЯ").
3. `cover_title`: главный крупный заголовок в 2–3 коротких слова/строки (до 45 символов), в стиле «РОШ А-ШАНА ХАСИДИЗМА» или «ХАНУКА – ПРАЗДНИК СВЕТА».
4. `cover_hook`: интригующий вопрос или подзаголовок (до 85 символов), например «Что скрывает главный день года?».
5. `cover_quote`: одна короткая цитата или яркий вывод (до 125 символов) для нижней части обложки.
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

    badge_num = html.escape((meta.get("badge_num") or "").strip())
    badge_label = html.escape((meta.get("badge_label") or "АТО • МОСКВА").strip().upper())
    cover_title = html.escape((meta.get("cover_title") or "ИГУД ТАЛМИДЕЙ А-ЕШИВОТ").strip().upper())
    cover_hook = html.escape((meta.get("cover_hook") or "").strip())
    cover_quote = html.escape((meta.get("cover_quote") or "").strip())

    t_len = len(meta.get("cover_title") or "")
    if t_len <= 24:
        title_size = "74px"
    elif t_len <= 42:
        title_size = "62px"
    else:
        title_size = "52px"

    badge_num_html = f'<span class="pill-num">{badge_num}</span>' if badge_num else ""
    hook_html = f'<div class="hook">{cover_hook}</div>' if cover_hook else ""
    quote_html = (
        f'<div class="divider"></div><div class="quote">{cover_quote}</div>'
        if cover_quote
        else ""
    )
    logo_html = f'<img src="{logo_uri}" alt="ATO" class="logo-img" />' if logo_uri else '<div class="logo-fallback">א • АТО МОСКВА</div>'
    subject_html = (
        f'<div class="subject-wrap"><img src="{subject_uri}" class="subject-img" alt="" /></div>'
        if subject_uri
        else ""
    )

    return f"""<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  html, body {{
    width: 1200px;
    height: 1200px;
    overflow: hidden;
    background: #071A36;
    font-family: "DejaVu Sans", "Liberation Sans", "Noto Sans", Arial, sans-serif;
  }}
  .canvas {{
    position: relative;
    width: 1200px;
    height: 1200px;
    background:
      radial-gradient(circle at 82% 28%, rgba(229, 193, 88, 0.20) 0%, rgba(229, 193, 88, 0) 45%),
      radial-gradient(circle at 22% 72%, rgba(18, 60, 118, 0.45) 0%, rgba(7, 26, 54, 0) 60%),
      linear-gradient(135deg, #051226 0%, #071A36 48%, #0A274D 100%);
    color: #FFFFFF;
  }}
  .geo-overlay {{
    position: absolute;
    inset: 0;
    pointer-events: none;
    z-index: 2;
  }}
  .subject-wrap {{
    position: absolute;
    top: 0;
    right: 0;
    width: 720px;
    height: 1192px;
    z-index: 1;
    overflow: hidden;
  }}
  .subject-img {{
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: center 20%;
    -webkit-mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.45) 26%, rgba(0,0,0,1) 58%);
    mask-image: linear-gradient(to right, rgba(0,0,0,0) 0%, rgba(0,0,0,0.45) 26%, rgba(0,0,0,1) 58%);
    filter: contrast(1.04) saturate(1.05);
  }}
  .left-scrim {{
    position: absolute;
    inset: 0;
    background: linear-gradient(90deg, rgba(5, 18, 38, 0.92) 0%, rgba(7, 26, 54, 0.80) 46%, rgba(7, 26, 54, 0.15) 78%, rgba(7, 26, 54, 0) 100%);
    z-index: 2;
  }}
  .corner-badge {{
    position: absolute;
    top: 0;
    left: 0;
    width: 550px;
    height: 265px;
    z-index: 5;
  }}
  .logo-box {{
    position: absolute;
    top: 26px;
    left: 52px;
    width: 390px;
    height: 195px;
    display: flex;
    align-items: center;
    justify-content: flex-start;
    z-index: 6;
  }}
  .logo-img {{
    max-width: 375px;
    max-height: 185px;
    object-fit: contain;
  }}
  .logo-fallback {{
    font-size: 32px;
    font-weight: 800;
    color: #071A36;
  }}
  .content {{
    position: relative;
    z-index: 4;
    padding: 330px 64px 70px 76px;
    max-width: 730px;
    height: 1190px;
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
  }}
  .pill {{
    display: inline-flex;
    align-items: stretch;
    align-self: flex-start;
    margin-bottom: 34px;
    box-shadow: 0 10px 28px rgba(0, 0, 0, 0.35);
    border-radius: 3px;
    overflow: hidden;
  }}
  .pill-num {{
    background: #FFFFFF;
    color: #071A36;
    font-size: 42px;
    font-weight: 800;
    padding: 12px 24px;
    line-height: 1.1;
    letter-spacing: 0.5px;
  }}
  .pill-label {{
    background: linear-gradient(90deg, #D5AA3F 0%, #F1D37A 55%, #C79B34 100%);
    color: #071A36;
    font-size: 40px;
    font-weight: 800;
    padding: 12px 28px;
    line-height: 1.1;
    letter-spacing: 1px;
  }}
  .headline {{
    font-family: "DejaVu Serif", "Liberation Serif", Georgia, serif;
    font-size: {title_size};
    font-weight: 800;
    line-height: 1.08;
    color: #FFFFFF;
    letter-spacing: 0.6px;
    text-shadow: 0 4px 18px rgba(0, 0, 0, 0.45);
    margin-bottom: 30px;
  }}
  .hook {{
    font-size: 38px;
    font-weight: 500;
    line-height: 1.24;
    color: #E5C158;
    margin-bottom: 34px;
    text-shadow: 0 2px 12px rgba(0, 0, 0, 0.45);
  }}
  .divider {{
    width: 560px;
    height: 2px;
    background: linear-gradient(90deg, #D5AA3F 0%, rgba(213, 170, 63, 0.25) 100%);
    margin-bottom: 30px;
  }}
  .quote {{
    font-family: "DejaVu Serif", "Liberation Serif", Georgia, serif;
    font-style: italic;
    font-size: 29px;
    line-height: 1.36;
    color: rgba(255, 255, 255, 0.94);
    max-width: 660px;
    text-shadow: 0 2px 10px rgba(0, 0, 0, 0.5);
  }}
  .bottom-bar {{
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 10px;
    background: linear-gradient(90deg, #B68A28 0%, #F1D37A 50%, #B68A28 100%);
    z-index: 6;
  }}
</style>
</head>
<body>
  <div class="canvas">
    {subject_html}
    <div class="left-scrim"></div>

    <svg class="geo-overlay" viewBox="0 0 1200 1200" fill="none">
      <g stroke="#E5C158" stroke-opacity="0.18" stroke-width="1.4">
        <path d="M980 0 L1200 220 M1060 0 L1200 140 M900 0 L1200 300" />
        <path d="M960 1200 L1200 960 M1040 1200 L1200 1040 M1110 880 L1200 970" />
        <polygon points="1090,80 1165,155 1090,230 1015,155" />
        <polygon points="1080,990 1170,1080 1080,1170 990,1080" />
      </g>
      <g fill="#F6DF96" fill-opacity="0.45">
        <circle cx="1115" cy="240" r="3" />
        <circle cx="1150" cy="310" r="2" />
        <circle cx="1070" cy="410" r="2.5" />
        <circle cx="1165" cy="520" r="3" />
        <circle cx="1120" cy="790" r="2.5" />
        <circle cx="1160" cy="890" r="2" />
      </g>
    </svg>

    <svg class="corner-badge" viewBox="0 0 550 265" fill="none">
      <defs>
        <linearGradient id="silverWave" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#F6F8FA" />
          <stop offset="100%" stop-color="#D6DDE6" />
        </linearGradient>
        <linearGradient id="goldEdge" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="#B98E2E" />
          <stop offset="50%" stop-color="#F0D27A" />
          <stop offset="100%" stop-color="#C9A23F" />
        </linearGradient>
      </defs>
      <path d="M0,0 L545,0 C515,145 395,245 215,252 L0,252 Z" fill="url(#silverWave)" />
      <path d="M0,252 L215,252 C395,245 515,145 545,0" stroke="url(#goldEdge)" stroke-width="4" fill="none" />
    </svg>

    <div class="logo-box">{logo_html}</div>

    <div class="content">
      <div class="pill">
        {badge_num_html}
        <span class="pill-label">{badge_label}</span>
      </div>
      <div class="headline">{cover_title}</div>
      {hook_html}
      {quote_html}
    </div>

    <div class="bottom-bar"></div>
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
        page.set_content(html_doc, wait_until="load")
        png_bytes = page.screenshot(type="png")
        browser.close()

    with Image.open(io.BytesIO(png_bytes)) as img:
        rgb = img.convert("RGB")
        if rgb.size != (1200, 1200):
            rgb = rgb.resize((1200, 1200), Image.Resampling.LANCZOS)
        out = io.BytesIO()
        rgb.save(out, format="JPEG", quality=92, optimize=True)
        return out.getvalue()
