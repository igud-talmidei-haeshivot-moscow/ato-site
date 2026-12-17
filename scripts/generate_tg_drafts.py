import base64
import csv
import datetime as dt
import io
import json
import os
import re
import sys
import time
from pathlib import Path
from zoneinfo import ZoneInfo

import requests

# ================= КОНФИГУРАЦИЯ =================
ARTICLES_CSV_URL = (
    "https://docs.google.com/spreadsheets/d/e/"
    "2PACX-1vTAAuPFgjW2LESsVaPw7HYqytvR-3uGhouUlH-0jDbw6sz_UMrWhK2vWi5tBBh4Re17DeG-6mzIcQmT"
    "/pub?gid=0&single=true&output=csv"
)
SITE_BASE_URL = "https://igud-talmidei-haeshivot-moscow.github.io/ato-site/"
ARCHIVE_SHEET_ID = "1LfdjFX7AtPS-s8mzWMTcWnDHw6ABnSsO6uHakRDrdG4"
TG_PROMPTS_CSV_URL = (
    os.environ.get("TG_PROMPTS_CSV_URL", "").strip()
    or f"https://docs.google.com/spreadsheets/d/{ARCHIVE_SHEET_ID}/gviz/tq?tqx=out:csv&sheet=TG_Prompts"
)
DATE_PROMPT_FILE = Path("prompts/tg_draft_prompt.txt")
ARTICLE_PROMPT_FILE = Path("prompts/tg_article_prompt.txt")
SITE_UPDATE_PROMPT_FILE = Path("prompts/tg_site_update_prompt.txt")
SENT_LOG_FILE = Path(".github/tg_drafts_sent.json")

GEMINI_API_KEY = os.environ.get("GEMINI_API_KEY", "").strip()
GEMINI_MODEL = os.environ.get("GEMINI_MODEL", "").strip()
TG_BOT_TOKEN = os.environ.get("TG_BOT_TOKEN", "").strip()
TG_CHAT_ID = os.environ.get("TG_CHAT_ID", "").strip()

MANUAL_ARTICLE_QUERY = os.environ.get("ARTICLE_QUERY", "").strip()
POST_MODE = os.environ.get("POST_MODE", "auto").strip().lower()
UPDATE_NOTES = os.environ.get("UPDATE_NOTES", "").strip()
FORCE_RESEND = os.environ.get("FORCE_RESEND", "false").lower() == "true"
_REMOTE_PROMPTS_CACHE: dict[str, str] | None = None

DAYS_AHEAD = 2
MSK_TZ = ZoneInfo("Europe/Moscow")

HEBREW_MONTHS_RU = {
    "nisan": "Нисана",
    "iyyar": "Ияра",
    "sivan": "Сивана",
    "tamuz": "Тамуза",
    "av": "Ава",
    "elul": "Элула",
    "tishrei": "Тишрея",
    "cheshvan": "Хешвана",
    "kislev": "Кислева",
    "tevet": "Тевета",
    "shvat": "Швата",
    "adar": "Адара",
    "adar i": "Адара I",
    "adar ii": "Адара II",
}

PARASHA_RU_MAP = {
    "parashat bereshit": "Берешит", "parashat noach": "Ноах", "parashat lech-lecha": "Лех-Леха",
    "parashat vayera": "Ваера", "parashat chayei sara": "Хаей Сара", "parashat toldot": "Толдот",
    "parashat vayetze": "Ваеце", "parashat vayishlach": "Ваишлах", "parashat vayeshev": "Ваешев",
    "parashat miketz": "Микец", "parashat vayigash": "Ваигаш", "parashat vayechi": "Ваехи",
    "parashat shemot": "Шмот", "parashat vaera": "Ваэра", "parashat bo": "Бо",
    "parashat beshalach": "Бешалах", "parashat yitro": "Итро", "parashat mishpatim": "Мишпатим",
    "parashat terumah": "Трума", "parashat tetzaveh": "Тецаве", "parashat ki tisa": "Ки Тиса",
    "parashat vayakhel": "Ваякгель", "parashat pekudei": "Пкудей", "parashat vayikra": "Ваикра",
    "parashat tzav": "Цав", "parashat shmini": "Шмини", "parashat tazria": "Тазриа",
    "parashat metzora": "Мецора", "parashat achrei mot": "Ахарей Мот", "parashat kedoshim": "Кдошим",
    "parashat emor": "Эмор", "parashat behar": "Бегар", "parashat bechukotai": "Бехукотай",
    "parashat bamidbar": "Бемидбар", "parashat naso": "Насо", "parashat beha'alotcha": "Бегаалотха",
    "parashat sh'lach": "Шлах", "parashat korach": "Корах", "parashat chukat": "Хукат",
    "parashat balak": "Балак", "parashat pinchas": "Пинхас", "parashat matot": "Матот",
    "parashat masei": "Масей", "parashat devarim": "Дварим", "parashat vaetchanan": "Ваэтханан",
    "parashat eikev": "Экев", "parashat re'eh": "Рээ", "parashat shoftim": "Шофтим",
    "parashat ki teitzei": "Ки Теце", "parashat ki tavo": "Ки Таво", "parashat nitzavim": "Ницавим",
    "parashat vayeilech": "Ваелех", "parashat ha'azinu": "Гаазину", "parashat vezot haberakhah": "Везот Габраха",
}

HOLIDAY_ALIASES = [
    ("chanukah", "Ханука"),
    ("sukkot", "Суккот"),
    ("yom kippur", "Йом Кипур"),
    ("rosh hashana", "Рош а-Шана"),
    ("purim", "Пурим"),
    ("pesach", "Песах"),
    ("shavuot", "Шавуот"),
    ("tu bishvat", "Ту би-Шват"),
    ("lag baomer", "Лаг ба-Омер"),
]


# ================= РАБОТА С ТЕГАМИ (ИЗОЛИРОВАННЫЙ БЛОК) =================
def normalize_calendar_tag(raw: str) -> str:
    """Повторяет normalizeCalendarTag() из app.js для единой логики с сайтом."""
    text = (raw or "").lower()
    replacements = [
        (r"parshat\s+", "parashat "),
        (r"vayeira", "vayera"),
        (r"vayetzei", "vayetze"),
        (r"heshvan", "cheshvan"),
        (r"kislew", "kislev"),
        (r"teves", "tevet"),
        (r"sh'vat|shevat", "shvat"),
        (r"tishri", "tishrei"),
        (r"\s+", " "),
    ]
    for pattern, repl in replacements:
        text = re.sub(pattern, repl, text)
    return text.strip()


def parse_article_tags(raw_tags: str) -> list[str]:
    return [t for t in (normalize_calendar_tag(x) for x in (raw_tags or "").split(",")) if t]


def resolve_manual_occasion(article: dict) -> str:
    """Превращает первый календарный тег статьи в понятный русский повод для ручного запуска."""
    for tag in article.get("tags", []):
        if tag in PARASHA_RU_MAP:
            return f"Недельная глава {PARASHA_RU_MAP[tag]}"
        for h_key, h_ru in HOLIDAY_ALIASES:
            if h_key in tag:
                return h_ru
        date_match = re.match(r"^(\d{1,2})\s+(.+)$", tag)
        if date_match:
            day_str, month_key = date_match.group(1), date_match.group(2).strip()
            month_ru = HEBREW_MONTHS_RU.get(month_key)
            if month_ru:
                return f"{day_str} {month_ru}"
    return article["title"]


# ================= ЗАГРУЗКА СТАТЕЙ И КАЛЕНДАРЯ =================
def fetch_articles() -> list[dict]:
    resp = requests.get(ARTICLES_CSV_URL, timeout=30)
    resp.raise_for_status()
    text = resp.content.decode("utf-8-sig")
    rows = list(csv.reader(io.StringIO(text)))

    articles = []
    article_id = 0
    for row in rows[1:]:
        if not row or not row[0].strip():
            continue
        article_id += 1
        padded = row + [""] * max(0, 7 - len(row))
        articles.append({
            "id": article_id,
            "title": padded[0].strip(),
            "rubric": padded[1].strip(),
            "author": padded[2].strip(),
            "desc": padded[3].strip(),
            "pdf_url": padded[4].strip(),
            "audio_url": padded[5].strip(),
            "tags": parse_article_tags(padded[6]),
        })
    return articles


def get_calendar_context() -> dict:
    """Возвращает еврейскую дату через +2 дня, праздники через +2 дня и главу недели (ср/чт)."""
    now_msk = dt.datetime.now(MSK_TZ).date()
    target_date = now_msk + dt.timedelta(days=DAYS_AHEAD)

    conv_resp = requests.get(
        "https://www.hebcal.com/converter",
        params={
            "cfg": "json",
            "gy": target_date.year,
            "gm": target_date.month,
            "gd": target_date.day,
            "g2h": 1,
        },
        timeout=20,
    )
    conv_resp.raise_for_status()
    conv = conv_resp.json()

    hy = str(conv.get("hy", now_msk.year))
    hd = conv.get("hd")
    hm = normalize_calendar_tag(conv.get("hm", ""))
    target_date_tag = normalize_calendar_tag(f"{hd} {hm}")
    target_date_ru = f"{hd} {HEBREW_MONTHS_RU.get(hm, conv.get('hm', ''))}".strip()

    holiday_tags: dict[str, str] = {}
    parasha_tag = ""
    parasha_ru = ""

    # Праздники ровно через +2 дня
    cal_target_resp = requests.get(
        "https://www.hebcal.com/hebcal",
        params={
            "v": 1,
            "cfg": "json",
            "maj": "on",
            "min": "on",
            "mod": "on",
            "nx": "on",
            "start": target_date.isoformat(),
            "end": target_date.isoformat(),
        },
        timeout=20,
    )
    if cal_target_resp.ok:
        for ev in cal_target_resp.json().get("items", []):
            if ev.get("category") == "holiday":
                norm = normalize_calendar_tag(ev.get("title", ""))
                holiday_tags[norm] = ev.get("title", "")
                for key, ru_label in HOLIDAY_ALIASES:
                    if key in norm:
                        holiday_tags[key] = ru_label

    # Недельную главу проверяем в среду (2) и четверг (3) утром по Москве
    if now_msk.weekday() in (2, 3):
        week_end = now_msk + dt.timedelta(days=5)
        parasha_resp = requests.get(
            "https://www.hebcal.com/hebcal",
            params={
                "v": 1,
                "cfg": "json",
                "s": "on",
                "start": now_msk.isoformat(),
                "end": week_end.isoformat(),
            },
            timeout=20,
        )
        if parasha_resp.ok:
            for ev in parasha_resp.json().get("items", []):
                if ev.get("category") == "parashat":
                    parasha_tag = normalize_calendar_tag(ev.get("title", ""))
                    parasha_ru = PARASHA_RU_MAP.get(
                        parasha_tag,
                        re.sub(r"^Parashat\s+", "", ev.get("title", ""), flags=re.I),
                    )
                    break

    return {
        "hebrew_year": hy,
        "target_date_tag": target_date_tag,
        "target_date_ru": target_date_ru,
        "holiday_tags": holiday_tags,
        "parasha_tag": parasha_tag,
        "parasha_ru": parasha_ru,
    }


# ================= PDF + GEMINI + TELEGRAM =================
def extract_drive_file_id(url: str) -> str:
    match = re.search(r"(?:drive\.google\.com/file/d/|[?&]id=)([a-zA-Z0-9_-]+)", url or "")
    return match.group(1) if match else ""


def download_pdf_bytes(pdf_url: str) -> bytes:
    file_id = extract_drive_file_id(pdf_url)
    download_url = (
        f"https://drive.google.com/uc?export=download&confirm=t&id={file_id}"
        if file_id
        else pdf_url
    )
    resp = requests.get(download_url, timeout=60, allow_redirects=True)
    resp.raise_for_status()
    data = resp.content

    if not data.startswith(b"%PDF"):
        raise RuntimeError(
            "Google Диск вернул не PDF (проверьте, что для файла открыт доступ «Все, у кого есть ссылка»)."
        )
    if len(data) > 18 * 1024 * 1024:
        raise RuntimeError("PDF превышает 18 МБ — сожмите файл перед отправкой в Gemini.")
    return data



REQUIRED_PROMPT_PLACEHOLDERS = {
    "date": ("{occasion}", "{title}", "{rubric}", "{article_url}"),
    "article": ("{title}", "{rubric}", "{article_url}"),
    "site_update": ("{update_notes}", "{git_context}", "{site_data_context}", "{site_url}"),
}

LOCAL_PROMPT_FILES = {
    "date": DATE_PROMPT_FILE,
    "article": ARTICLE_PROMPT_FILE,
    "site_update": SITE_UPDATE_PROMPT_FILE,
}


def load_remote_prompts() -> dict[str, str]:
    global _REMOTE_PROMPTS_CACHE
    if _REMOTE_PROMPTS_CACHE is not None:
        return _REMOTE_PROMPTS_CACHE

    loaded: dict[str, str] = {}
    if TG_PROMPTS_CSV_URL:
        try:
            resp = requests.get(TG_PROMPTS_CSV_URL, timeout=15)
            resp.raise_for_status()
            rows = list(csv.reader(io.StringIO(resp.content.decode("utf-8-sig", errors="replace"))))
            for row in rows[1:]:
                if len(row) < 2:
                    continue
                k = (row[0] or "").strip().lower()
                txt = (row[1] or "").strip()
                if k and txt:
                    loaded[k] = txt
            if loaded:
                print(f"Загружены промпты из Google Sheets (TG_Prompts): {list(loaded.keys())}")
        except Exception as exc:
            print(f"Предупреждение при чтении TG_Prompts ({exc}), использую локальные prompts/*.txt")

    _REMOTE_PROMPTS_CACHE = loaded
    return loaded


def load_prompt_template(mode: str) -> str:
    remote = load_remote_prompts()
    required = REQUIRED_PROMPT_PLACEHOLDERS.get(mode, ())
    candidate = remote.get(mode, "")
    if candidate and all(ph in candidate for ph in required):
        return candidate
    if candidate:
        print(f"Промпт '{mode}' в TG_Prompts не содержит обязательные плейсхолдеры {required}, откат к файлу.")

    local_path = LOCAL_PROMPT_FILES.get(mode, DATE_PROMPT_FILE)
    if not local_path.exists():
        raise RuntimeError(f"Не найден файл промпта: {local_path}")
    return local_path.read_text(encoding="utf-8")


def gather_site_update_context() -> tuple[str, str]:
    import subprocess

    user_facing_prefixes = ("data/", "audio/")
    user_facing_exact = {"index.html", "style.css", "app.js", "manifest.json", "sw.js", "logo.png"}

    def _is_user_facing(path: str) -> bool:
        p = path.strip()
        return p in user_facing_exact or p.startswith(user_facing_prefixes)

    user_commits: list[str] = []
    user_files: list[str] = []
    try:
        raw_log = subprocess.check_output(
            ["git", "log", "-n", "15", "--name-only", "--pretty=format:COMMIT|%h|%ad|%s", "--date=short"],
            text=True,
            stderr=subprocess.DEVNULL,
            timeout=10,
        )
        cur_msg = ""
        cur_files: list[str] = []
        blocks: list[tuple[str, list[str]]] = []
        for line in raw_log.splitlines():
            if line.startswith("COMMIT|"):
                if cur_msg:
                    blocks.append((cur_msg, cur_files))
                cur_msg = line
                cur_files = []
            elif line.strip():
                cur_files.append(line.strip())
        if cur_msg:
            blocks.append((cur_msg, cur_files))

        for msg, files in blocks:
            uf = [f for f in files if _is_user_facing(f)]
            if uf and "[skip ci]" not in msg:
                parts = msg.split("|", 3)
                subj = parts[3] if len(parts) > 3 else msg
                date_str = parts[2] if len(parts) > 2 else ""
                user_commits.append(f"- {date_str}: {subj}".strip())
                for f in uf:
                    if f not in user_files:
                        user_files.append(f)
                if len(user_commits) >= 5:
                    break
    except Exception:
        pass

    git_lines: list[str] = []
    if user_commits:
        git_lines.append("Недавние обновления интерфейса и разделов сайта:\n" + "\n".join(user_commits))
    if user_files:
        git_lines.append("Обновлённые разделы сайта: " + ", ".join(user_files))

    git_context = (
        "\n\n".join(git_lines)
        if git_lines
        else "Пользовательские обновления сайта: свежие материалы и разделы (см. актуальные разделы сайта ниже)."
    )

    site_parts: list[str] = []
    quiz_path = Path("data/quiz.json")
    if quiz_path.exists():
        try:
            qdata = json.loads(quiz_path.read_text(encoding="utf-8"))
            items = qdata.get("items", []) if isinstance(qdata, dict) else []
            topics = sorted({str(x.get("topic", "")).strip() for x in items if x.get("topic")})
            levels = sorted({str(x.get("level", "")).strip() for x in items if x.get("level")})
            site_parts.append(
                f"Раздел квизов на сайте: {len(items)} вопросов; "
                f"темы: {', '.join(topics) or '—'}; уровни: {', '.join(levels) or '—'}."
            )
        except Exception:
            pass

    index_path = Path("index.html")
    if index_path.exists():
        try:
            html_txt = index_path.read_text(encoding="utf-8")
            tabs = re.findall(r'data-mode=["\']([^"\']+)["\'][^>]*>([^<]+)<', html_txt)
            if tabs:
                tab_str = ", ".join(label.strip() for _, label in tabs if label.strip())
                site_parts.append(f"Основные разделы сайта: {tab_str}")
        except Exception:
            pass

    site_data_context = "\n".join(site_parts) if site_parts else "Данные сайта: стандартная сборка АТО."
    return git_context, site_data_context


def _call_gemini_text(parts: list[dict], temperature: float = 0.65, max_tokens: int = 1500) -> str:
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "temperature": temperature,
            "maxOutputTokens": max_tokens,
        },
    }

    headers = {
        "x-goog-api-key": GEMINI_API_KEY,
        "Content-Type": "application/json",
    }

    candidate_models = [GEMINI_MODEL] if GEMINI_MODEL else []
    try:
        m_resp = requests.get(
            "https://generativelanguage.googleapis.com/v1beta/models",
            headers=headers,
            timeout=15,
        )
        if m_resp.ok:
            skip_words = ("embedding", "aqa", "imagen", "veo", "tts", "audio", "robotics", "computer-use")
            discovered = []
            for m in m_resp.json().get("models", []):
                if "generateContent" not in m.get("supportedGenerationMethods", []):
                    continue
                short_name = m.get("name", "").replace("models/", "")
                low = short_name.lower()
                if "gemini-" in low and not any(w in low for w in skip_words):
                    discovered.append(short_name)
            discovered.sort(key=lambda n: (1 if "flash" in n.lower() else 0, n), reverse=True)
            for name in discovered:
                if name not in candidate_models:
                    candidate_models.append(name)
    except Exception:
        pass

    if not candidate_models:
        candidate_models = ["gemini-flash-latest"]

    resp = None
    last_error = "Не удалось получить ответ от Gemini API"
    for model_name in candidate_models[:5]:
        endpoint = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent"
        for attempt in range(2):
            resp = None
            try:
                resp = requests.post(endpoint, headers=headers, json=payload, timeout=(15, 240))
            except (requests.exceptions.ReadTimeout, requests.exceptions.ConnectionError) as exc:
                last_error = f"Gemini API ({model_name}) таймаут/сеть: {exc}"
                if attempt == 0:
                    print(f"Таймаут модели {model_name}, повтор через 6 сек...")
                    time.sleep(6)
                    continue
                print(f"Переключаюсь с {model_name} на следующую модель после таймаута...")
                break

            if resp.ok:
                print(f"Успешная генерация через модель: {model_name}")
                break
            last_error = f"Gemini API ({model_name}) HTTP {resp.status_code}: {resp.text[:300]}"
            if resp.status_code in (429, 503) and attempt == 0:
                print(f"Модель {model_name} занята (HTTP {resp.status_code}), повтор через 6 сек...")
                time.sleep(6)
                continue
            print(f"Переключаюсь с {model_name} на следующую модель (HTTP {resp.status_code})...")
            break
        if resp is not None and resp.ok:
            break

    if resp is None or not resp.ok:
        raise RuntimeError(last_error)

    body = resp.json()
    candidates = body.get("candidates") or []
    if not candidates:
        raise RuntimeError(f"Gemini не вернул текст: {json.dumps(body, ensure_ascii=False)[:400]}")

    parts_out = candidates[0].get("content", {}).get("parts", [])
    text = "".join(p.get("text", "") for p in parts_out).strip()
    if not text:
        raise RuntimeError("Gemini вернул пустой черновик.")

    text = re.sub(r"^```(?:html)?\s*", "", text, flags=re.I)
    text = re.sub(r"\s*```$", "", text).strip()
    return text


def generate_draft_with_gemini(
    article: dict,
    occasion: str,
    pdf_bytes: bytes,
    mode: str = "date",
) -> str:
    article_url = f"{SITE_BASE_URL}#article-{article['id']}"
    prompt_template = load_prompt_template(mode)
    prompt = prompt_template.format(
        occasion=occasion,
        title=article["title"],
        rubric=article["rubric"] or "Статьи АТО",
        article_url=article_url,
    )

    text = _call_gemini_text(
        [
            {"text": prompt},
            {
                "inline_data": {
                    "mime_type": "application/pdf",
                    "data": base64.b64encode(pdf_bytes).decode("ascii"),
                }
            },
        ]
    )

    final_tag = "#статья" if mode == "article" else "#дата"
    text = re.sub(
        r"#(?:новости|новость|спойлер|новый_выпуск|выпуск|афиша)(?:_[a-zA-Zа-яА-ЯёЁ0-9]+)?",
        "",
        text,
        flags=re.I,
    )
    if mode == "article":
        text = re.sub(r"#дата\b", "", text, flags=re.I)
    text = re.sub(r"(?:\s*#(?:дата|статья)\b)+\s*$", "", text, flags=re.I).strip()

    cta_line = f"Полную статью читайте на сайте АТО: {article_url}"
    if article_url not in text:
        if re.search(r"Полную статью читайте на сайте АТО\s*:?\s*$", text, flags=re.I):
            text = re.sub(
                r"Полную статью читайте на сайте АТО\s*:?\s*$",
                cta_line,
                text,
                flags=re.I,
            )
        else:
            text = f"{text}\n\n{cta_line}"

    text = re.sub(r"\n{3,}", "\n\n", text).strip()
    return f"{text}\n\n{final_tag}"


def generate_site_update_with_gemini(
    update_notes: str,
    git_context: str,
    site_data_context: str,
) -> str:
    prompt_template = load_prompt_template("site_update")
    prompt = prompt_template.format(
        update_notes=update_notes or "Новое обновление функционала и материалов на сайте АТО.",
        git_context=git_context,
        site_data_context=site_data_context,
        site_url=SITE_BASE_URL,
    )
    text = _call_gemini_text([{"text": prompt}])
    text = re.sub(
        r"#(?:новости|новость|спойлер|новый_выпуск|выпуск|афиша)(?:_[a-zA-Zа-яА-ЯёЁ0-9]+)?",
        "",
        text,
        flags=re.I,
    )
    if SITE_BASE_URL not in text:
        text = f"{text.rstrip()}\n\nОткрыть обновление на сайте АТО: {SITE_BASE_URL}"
    if not any(tag in text.lower() for tag in ("#обновление_сайта", "#обновлениесайта", "#обновления_сайта", "#обновлениясайта", "#обновление")):
        text = f"{text.rstrip()}\n\n#обновление_сайта"
    return re.sub(r"\n{3,}", "\n\n", text).strip()


def send_draft_to_telegram(draft_text: str, article: dict) -> None:
    article_url = article.get("custom_url") or f"{SITE_BASE_URL}#article-{article['id']}"
    buttons = [{"text": "Открыть на сайте", "url": article_url}]
    if article.get("pdf_url"):
        buttons.append({"text": "Исходник PDF", "url": article["pdf_url"]})
    reply_markup = {"inline_keyboard": [buttons]}

    api_url = f"https://api.telegram.org/bot{TG_BOT_TOKEN}/sendMessage"
    payload = {
        "chat_id": TG_CHAT_ID,
        "text": draft_text,
        "parse_mode": "HTML",
        "reply_markup": reply_markup,
    }
    resp = requests.post(api_url, json=payload, timeout=30)

    # Если ИИ случайно сломал HTML-тег — отправляем чистым текстом, чтобы черновик не потерялся
    if resp.status_code == 400:
        plain_text = re.sub(r"<[^>]+>", "", draft_text)
        payload["text"] = plain_text
        payload.pop("parse_mode", None)
        resp = requests.post(api_url, json=payload, timeout=30)

    if not resp.ok:
        raise RuntimeError(f"Telegram API HTTP {resp.status_code}: {resp.text[:300]}")


# ================= ЖУРНАЛ ОТПРАВЛЕННЫХ ЧЕРНОВИКОВ =================
def load_sent_log() -> dict:
    if not SENT_LOG_FILE.exists():
        return {}
    try:
        return json.loads(SENT_LOG_FILE.read_text(encoding="utf-8"))
    except json.JSONDecodeError:
        return {}


def save_sent_log(data: dict) -> None:
    SENT_LOG_FILE.parent.mkdir(parents=True, exist_ok=True)
    SENT_LOG_FILE.write_text(
        json.dumps(data, ensure_ascii=False, indent=2, sort_keys=True) + "\n",
        encoding="utf-8",
    )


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

    articles = fetch_articles()
    cal = get_calendar_context()
    sent_log = load_sent_log()
    log_changed = False

    targets: list[tuple[dict, str, str, bool]] = []

    if POST_MODE == "site_update":
        git_ctx, site_ctx = gather_site_update_context()
        print("Генерация анонса обновления сайта (site_update)...")
        draft = generate_site_update_with_gemini(UPDATE_NOTES, git_ctx, site_ctx)
        site_article = {
            "id": 0,
            "title": "Обновление сайта АТО",
            "rubric": "Обновление сайта",
            "pdf_url": "",
            "custom_url": SITE_BASE_URL,
        }
        from draft_photo_helper import send_draft_with_photo_to_telegram
        import generate_tg_cover as cover_gen

        cover_meta = cover_gen.extract_cover_meta_with_gemini(
            draft,
            title="Обновление сайта АТО",
            occasion="На сайте",
            mode="site_update",
        )
        cover_meta["badge_num"] = "НОВОЕ"
        cover_meta["badge_label"] = "НА САЙТЕ"

        send_draft_with_photo_to_telegram(
            draft,
            site_article,
            b"",
            fallback_sender=send_draft_to_telegram,
            occasion="На сайте",
            mode="site_update",
            cover_meta=cover_meta,
        )
        print("Отправлен анонс обновления сайта в канал черновиков (режим=site_update).")
        return 0

    if MANUAL_ARTICLE_QUERY:
        q = MANUAL_ARTICLE_QUERY.lower()
        for art in articles:
            if not art["pdf_url"]:
                continue
            if (q.isdigit() and art["id"] == int(q)) or (q in art["title"].lower()):
                if POST_MODE in ("article", "date"):
                    mode = POST_MODE
                else:
                    mode = "date" if art["tags"] else "article"
                occasion = resolve_manual_occasion(art) if mode == "date" else ""
                targets.append((art, occasion, mode, False))  # ручной тест не блокирует будущую автоотправку
                break
        if not targets:
            print(f"Статья по запросу «{MANUAL_ARTICLE_QUERY}» не найдена.")
            return 1
    else:
        print(
            f"Проверка календаря (+{DAYS_AHEAD} дн.): дата={cal['target_date_tag']} ({cal['target_date_ru']}), "
            f"праздники={list(cal['holiday_tags'].keys())}, глава={cal['parasha_tag'] or '—'}"
        )
        for art in articles:
            if not art["pdf_url"] or not art["tags"]:
                continue

            occasion = ""
            if cal["target_date_tag"] in art["tags"]:
                occasion = cal["target_date_ru"]
            else:
                for h_tag, h_label in cal["holiday_tags"].items():
                    if h_tag in art["tags"]:
                        occasion = h_label
                        break
            if not occasion and cal["parasha_tag"] and cal["parasha_tag"] in art["tags"]:
                occasion = f"Недельная глава {cal['parasha_ru']}"

            if not occasion:
                continue

            sent_key = f"{cal['hebrew_year']}:article-{art['id']}"
            if sent_key in sent_log and not FORCE_RESEND:
                print(f"Пропуск (уже отправлялось в {cal['hebrew_year']}): {art['title']}")
                continue

            targets.append((art, occasion, "date", True))

    if not targets:
        print("На ближайшие даты подходящих статей нет — выходим молча.")
        return 0

    for art, occasion, mode, should_record in targets:
        mode_label = f"повод: {occasion}" if mode == "date" else "общая статья (#статья)"
        print(f"Генерация черновика: «{art['title']}» ({mode_label})...")
        pdf_bytes = download_pdf_bytes(art["pdf_url"])
        draft = generate_draft_with_gemini(art, occasion, pdf_bytes, mode=mode)
        from draft_photo_helper import send_draft_with_photo_to_telegram

        send_draft_with_photo_to_telegram(
            draft,
            art,
            pdf_bytes,
            fallback_sender=send_draft_to_telegram,
            occasion=occasion,
            mode=mode,
        )
        print(f"Отправлено в канал черновиков: «{art['title']}» (#article-{art['id']}, режим={mode})")

        if should_record:
            sent_key = f"{cal['hebrew_year']}:article-{art['id']}"
            sent_log[sent_key] = {
                "title": art["title"],
                "occasion": occasion,
                "sent_at": dt.datetime.now(MSK_TZ).isoformat(timespec="seconds"),
            }
            log_changed = True

    if log_changed:
        save_sent_log(sent_log)

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
