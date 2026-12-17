"""Telegram -> Google Drive article intake bot & photo-finder trigger for АТО (ato-site).

Polls Telegram `getUpdates` (private DMs only by default, unless TG_INTAKE_CHAT_ID
is explicitly set) for:
  - Menu & commands: /start, /menu, /article, /photos, /status
  - Inline & reply keyboard buttons:
      * "📝 Прислать статью"
      * "🖼 Подобрать фото для статьи"
      * "ℹ️ Статус"
  - Explicit command-only article submissions:
      * Tap "📝 Прислать статью" or send /article -> next file/text is uploaded
      * Send "/article <text>" or a file with caption starting with "/article"
    (Regular messages without active /article mode are NOT uploaded to Drive.)

Routing rules:
  - Default folder: "редакция спарка" (1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw)
  - Caption or text contains #навёрстку / #наверстку / #финал:
    "На вёрстку" (1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR)

Photo search trigger:
  - /photos <название | ссылка> or button "🖼 Подобрать фото для статьи"
    dispatches `.github/workflows/find-photos.yml` via GitHub REST API
    using SYNC_PAT / GH_TOKEN / GITHUB_TOKEN.
"""

from __future__ import annotations

import base64
import datetime as dt
import hashlib
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

import requests

DEFAULT_SPARK_FOLDER_ID = "1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw"  # редакция спарка
DEFAULT_LAYOUT_FOLDER_ID = "1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR"  # На вёрстку
DEFAULT_OFFSET_FILE = ".github/tg_intake_offset.json"
DEFAULT_REPO = "igud-talmidei-haeshivot-moscow/ato-site"
FIND_PHOTOS_WORKFLOW = "find-photos.yml"
MIN_ARTICLE_TEXT_LEN = 10
MAX_UPLOADS_PER_RUN = 5
MAX_RECENT_HASHES = 50

BTN_ARTICLE = "📝 Прислать статью"
BTN_PHOTOS = "🖼 Подобрать фото для статьи"
BTN_STATUS = "ℹ️ Статус"

ALLOWED_EXTENSIONS = {".docx", ".doc", ".pdf", ".txt"}
MIME_BY_EXT = {
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".doc": "application/msword",
    ".pdf": "application/pdf",
    ".txt": "text/plain",
}
LAYOUT_TAG_RE = re.compile(r"(?i)(?:^|\s)#(?:навёрстку|наверстку|финал)(?=\s|$|[.,!?;:])")
ARTICLE_CMD_RE = re.compile(r"^/article(?:@\w+)?(?:\s+(.*))?$", flags=re.IGNORECASE | re.DOTALL)
URL_RE = re.compile(r"https?://\S+")


def normalize_button_text(raw: str) -> str:
    """Strip emojis, variation selectors (U+FE0F/U+FE0E), punctuation, and lowercase."""
    cleaned = re.sub(r"[\ufe0e\ufe0f]", "", raw or "")
    cleaned = re.sub(r"[^A-Za-z0-9\u0400-\u04FF\u0590-\u05FF\s]+", " ", cleaned)
    return re.sub(r"\s+", " ", cleaned).strip().lower()


def match_menu_button(raw: str) -> str | None:
    norm = normalize_button_text(raw)
    if not norm:
        return None
    if norm in ("прислать статью", "отправить статью", "статья") or norm.startswith("прислать статью"):
        return "article"
    if norm in ("подобрать фото для статьи", "подобрать фото", "найти фото", "фото") or norm.startswith("подобрать фото"):
        return "photos"
    if norm in ("статус", "статус бота", "проверить статус") or norm.startswith("статус"):
        return "status"
    return None


def sanitize_filename_part(value: str, fallback: str = "article", max_len: int = 60) -> str:
    """Keep letters (incl. Cyrillic/Hebrew), digits, hyphens, and underscores."""
    cleaned = re.sub(r"[^\w\u0400-\u04FF\u0590-\u05FF\-]+", "_", (value or "").strip(), flags=re.UNICODE)
    cleaned = re.sub(r"_+", "_", cleaned).strip("_")
    return cleaned[:max_len] or fallback


def tg_request(token: str, method: str, **params: Any) -> Any:
    url = f"https://api.telegram.org/bot{token}/{method}"
    resp = requests.post(url, json=params, timeout=30)
    resp.raise_for_status()
    data = resp.json()
    if not data.get("ok"):
        raise RuntimeError(f"Telegram API error ({method}): {data}")
    return data["result"]


def tg_send_message(
    token: str,
    chat_id: int | str,
    text: str,
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
    reply_markup: dict[str, Any] | None = None,
) -> None:
    params: dict[str, Any] = {
        "chat_id": chat_id,
        "text": text,
        "disable_web_page_preview": True,
    }
    if reply_to_message_id is not None:
        params["reply_to_message_id"] = reply_to_message_id
    if thread_id is not None:
        params["message_thread_id"] = thread_id
    if reply_markup is not None:
        params["reply_markup"] = reply_markup
    tg_request(token, "sendMessage", **params)


def tg_answer_callback(token: str, callback_query_id: str, text: str = "") -> None:
    try:
        params: dict[str, Any] = {"callback_query_id": callback_query_id}
        if text:
            params["text"] = text
        tg_request(token, "answerCallbackQuery", **params)
    except Exception as exc:
        print(f"Warning: answerCallbackQuery failed: {exc}")


def tg_register_commands(token: str) -> None:
    commands = [
        {"command": "menu", "description": "Показать меню бота"},
        {"command": "article", "description": "Прислать статью на Диск"},
        {"command": "photos", "description": "Подобрать фото для статьи"},
        {"command": "status", "description": "Проверить статус бота"},
    ]
    try:
        tg_request(token, "setMyCommands", commands=commands)
    except Exception as exc:
        print(f"Warning: setMyCommands failed: {exc}")


def build_menu_inline_keyboard() -> dict[str, Any]:
    return {
        "inline_keyboard": [
            [{"text": BTN_ARTICLE, "callback_data": "menu:article"}],
            [{"text": BTN_PHOTOS, "callback_data": "menu:photos"}],
            [{"text": BTN_STATUS, "callback_data": "menu:status"}],
        ]
    }


def build_menu_reply_keyboard() -> dict[str, Any]:
    return {
        "keyboard": [
            [{"text": BTN_ARTICLE}],
            [{"text": BTN_PHOTOS}],
            [{"text": BTN_STATUS}],
        ],
        "resize_keyboard": True,
    }


def tg_download_file(token: str, file_id: str) -> bytes:
    file_info = tg_request(token, "getFile", file_id=file_id)
    file_path = file_info["file_path"]
    url = f"https://api.telegram.org/file/bot{token}/{file_path}"
    resp = requests.get(url, timeout=60)
    resp.raise_for_status()
    return resp.content


def upload_via_gas(
    webhook_url: str,
    folder_id: str,
    filename: str,
    content: bytes,
    mime_type: str,
) -> dict[str, Any]:
    payload = {
        "filename": filename,
        "mimeType": mime_type,
        "contentBase64": base64.b64encode(content).decode("ascii"),
        "folderId": folder_id,
    }
    resp = requests.post(webhook_url, json=payload, timeout=90, allow_redirects=True)
    if resp.status_code >= 400:
        safe_body = re.sub(r"https?://\S+", "[URL]", (resp.text or "")[:300]).replace("\n", " ").strip()
        hint = ""
        if resp.status_code in (401, 403):
            hint = (
                " Проверьте развёртывание Web App в script.google.com: "
                "Execute as = Me (От моего имени), Who has access = Anyone (Все), "
                "и что в секрете GAS_INTAKE_WEBHOOK_URL указан актуальный URL .../exec (не .../dev)."
            )
        raise RuntimeError(
            f"GAS webhook HTTP {resp.status_code} ({resp.reason}): {safe_body or 'empty body'}.{hint}"
        )
    try:
        data = resp.json()
    except ValueError as exc:
        safe_body = re.sub(r"https?://\S+", "[URL]", (resp.text or "")[:300]).replace("\n", " ").strip()
        raise RuntimeError(f"GAS webhook returned non-JSON response: {safe_body}") from exc
    if not data.get("ok"):
        raise RuntimeError(f"GAS webhook error: {data}")
    return data


def parse_photo_args(raw: str) -> tuple[str, str]:
    """Extract (article_title, article_source) matching find-photos.yml inputs."""
    cleaned = (raw or "").strip()
    if not cleaned:
        return "", ""

    if "|" in cleaned:
        left, right = cleaned.split("|", 1)
        title = left.strip()
        source = right.strip() or title
        return title[:120], source

    url_match = URL_RE.search(cleaned)
    if url_match:
        url = url_match.group(0)
        rest = (cleaned[:url_match.start()] + " " + cleaned[url_match.end():]).strip(" -—:,")
        title = rest[:120] if rest else "Статья из ссылки"
        return title, url

    return cleaned[:120], cleaned


def dispatch_find_photos(
    gh_token: str,
    repo: str,
    article_title: str,
    article_source: str,
    rubric: str = "Авто",
    photo_count: str = "6",
) -> tuple[bool, str]:
    if not gh_token:
        return False, "Не задан токен GitHub (SYNC_PAT / GH_TOKEN) в секретах репозитория."

    endpoint = f"https://api.github.com/repos/{repo}/actions/workflows/{FIND_PHOTOS_WORKFLOW}/dispatches"
    headers = {
        "Authorization": f"Bearer {gh_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    payload = {
        "ref": "main",
        "inputs": {
            "article_title": article_title,
            "article_source": article_source,
            "rubric": rubric,
            "photo_count": photo_count,
        },
    }
    resp = requests.post(endpoint, headers=headers, json=payload, timeout=30)
    if resp.status_code == 204:
        return True, f"https://github.com/{repo}/actions/workflows/{FIND_PHOTOS_WORKFLOW}"
    if resp.status_code == 403:
        return (
            False,
            "GitHub отклонил запуск (HTTP 403). Проверьте, что у токена SYNC_PAT "
            "включено право Actions: Read and write.",
        )
    return False, f"GitHub API HTTP {resp.status_code}: {resp.text[:250]}"


def parse_allowed_users(raw: str) -> tuple[set[str], set[str]]:
    """Parse comma-separated numeric Telegram user IDs and/or @usernames."""
    ids: set[str] = set()
    usernames: set[str] = set()
    for part in (raw or "").split(","):
        token = part.strip()
        if not token:
            continue
        if token.startswith("@"):
            usernames.add(token[1:].lower())
        elif token.isdigit():
            ids.add(token)
        else:
            usernames.add(token.lower())
    return ids, usernames


def is_user_allowed(
    sender: dict[str, Any] | None,
    allowed_ids: set[str],
    allowed_usernames: set[str],
) -> bool:
    if not allowed_ids and not allowed_usernames:
        return True
    sender = sender or {}
    uid = str(sender.get("id") or "").strip()
    uname = str(sender.get("username") or "").strip().lower()
    if uid and uid in allowed_ids:
        return True
    if uname and uname in allowed_usernames:
        return True
    return False


def content_hash(raw: bytes) -> str:
    return hashlib.sha256(raw).hexdigest()[:16]


def load_state(state_file: Path) -> dict[str, Any]:
    default_state: dict[str, Any] = {"offset": 0, "pending_actions": {}, "recent_hashes": []}
    if not state_file.exists():
        return default_state
    try:
        raw = json.loads(state_file.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return default_state
        pending: dict[str, str] = {}
        if isinstance(raw.get("pending_actions"), dict):
            for k, v in raw["pending_actions"].items():
                if v in ("article", "photos"):
                    pending[str(k)] = v
        # Обратная совместимость со старым форматом pending_photos
        if isinstance(raw.get("pending_photos"), dict):
            for k, v in raw["pending_photos"].items():
                if v and str(k) not in pending:
                    pending[str(k)] = "photos"
        recent = raw.get("recent_hashes") if isinstance(raw.get("recent_hashes"), list) else []
        return {
            "offset": int(raw.get("offset", 0)),
            "pending_actions": pending,
            "recent_hashes": [str(x) for x in recent[-MAX_RECENT_HASHES:]],
        }
    except (ValueError, json.JSONDecodeError):
        return default_state


def save_state(state_file: Path, state: dict[str, Any]) -> None:
    state_file.parent.mkdir(parents=True, exist_ok=True)
    state_file.write_text(
        json.dumps(state, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def extract_author(msg: dict[str, Any]) -> str:
    sender = msg.get("from") or {}
    full_name = " ".join(
        part for part in (sender.get("first_name", ""), sender.get("last_name", "")) if part
    ).strip()
    return full_name or sender.get("username") or "unknown_author"


def should_process_chat(
    chat: dict[str, Any],
    thread_id: int | str | None,
    allowed_chat_id: str,
    allowed_topic_id: str,
) -> bool:
    chat_id = chat.get("id")
    if allowed_chat_id:
        if str(chat_id or "") != allowed_chat_id:
            return False
    else:
        # По умолчанию работаем ТОЛЬКО в личных сообщениях (DM), игнорируя группы/супергруппы/каналы
        if chat.get("type") != "private":
            return False
    if allowed_topic_id and str(thread_id or "") != allowed_topic_id:
        return False
    return True


def resolve_destination(
    caption_or_text: str,
    default_folder_id: str,
    layout_folder_id: str,
) -> tuple[str, str]:
    if LAYOUT_TAG_RE.search(caption_or_text or ""):
        return layout_folder_id, "На вёрстку"
    return default_folder_id, "редакция спарка"


def send_menu(
    token: str,
    chat_id: int | str,
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
) -> None:
    text = (
        "Меню АТО БОТ:\n\n"
        f"• {BTN_ARTICLE} — отправка файла (.docx, .doc, .pdf, .txt) или текста на Диск.\n"
        f"• {BTN_PHOTOS} — запуск автоподбора фото по названию или ссылке на Google Док/PDF.\n"
        f"• {BTN_STATUS} — проверка подключения к Диску и GitHub Actions.\n\n"
        "Команды: /menu, /article, /photos, /status"
    )
    tg_send_message(
        token,
        chat_id,
        text,
        reply_to_message_id=reply_to_message_id,
        thread_id=thread_id,
        reply_markup=build_menu_inline_keyboard(),
    )


def send_article_prompt(
    token: str,
    chat_id: int | str,
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
) -> None:
    text = (
        "Режим приёма статьи включён. Пришлите следующим сообщением:\n"
        "• файл (.docx, .doc, .pdf, .txt) или полный текст статьи.\n\n"
        "По умолчанию материал попадёт в «редакция спарка».\n"
        "Добавьте #навёрстку или #финал — и он сразу уйдёт в «На вёрстку».\n"
        "Также можно отправить всё сразу: /article <текст>."
    )
    tg_send_message(
        token,
        chat_id,
        text,
        reply_to_message_id=reply_to_message_id,
        thread_id=thread_id,
        reply_markup=build_menu_reply_keyboard(),
    )


def send_photos_prompt(
    token: str,
    chat_id: int | str,
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
) -> None:
    text = (
        "Пришлите название статьи или ссылку на Google Док / PDF.\n\n"
        "Примеры:\n"
        "• /photos 19 Кислева\n"
        "• /photos Ребе Рашаб | https://docs.google.com/document/d/...\n"
        "• Либо просто отправьте текст следующим сообщением — я запущу подбор фото автоматически."
    )
    tg_send_message(
        token,
        chat_id,
        text,
        reply_to_message_id=reply_to_message_id,
        thread_id=thread_id,
        reply_markup=build_menu_reply_keyboard(),
    )


def send_status(
    token: str,
    chat_id: int | str,
    webhook_url: str,
    gh_token: str,
    repo: str,
    sender: dict[str, Any] | None = None,
    allowlist_enabled: bool = False,
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
) -> None:
    gas_state = "настроен" if webhook_url else "не задан (GAS_INTAKE_WEBHOOK_URL)"
    gh_state = "настроен" if gh_token else "не задан (SYNC_PAT / GH_TOKEN)"
    sender = sender or {}
    uid = sender.get("id") or "—"
    uname = f" (@{sender['username']})" if sender.get("username") else ""
    access_state = "включён список TG_ALLOWED_USERS" if allowlist_enabled else "не задан (только личные сообщения)"
    text = (
        "Статус АТО БОТ:\n"
        f"• Ваш Telegram user_id: {uid}{uname}\n"
        f"• Ограничение доступа: {access_state}\n"
        f"• Загрузка на Google Диск (GAS): {gas_state}\n"
        f"• Автоподбор фото (GitHub Actions): {gh_state}\n"
        f"• Репозиторий: {repo}\n"
        "• Режим приёма: только личные сообщения и только по команде /article\n"
        "• Папки: «редакция спарка» (по умолчанию) и «На вёрстку» (#навёрстку / #финал)\n\n"
        "Бот проверяет новые сообщения каждые 15 минут."
    )
    tg_send_message(
        token,
        chat_id,
        text,
        reply_to_message_id=reply_to_message_id,
        thread_id=thread_id,
        reply_markup=build_menu_reply_keyboard(),
    )


def run_photo_dispatch(
    token: str,
    chat_id: int | str,
    msg_id: int,
    thread_id: int | None,
    gh_token: str,
    repo: str,
    raw_args: str,
) -> None:
    title, source = parse_photo_args(raw_args)
    if not title or not source:
        send_photos_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
        return

    ok, detail = dispatch_find_photos(gh_token, repo, title, source)
    if ok:
        tg_send_message(
            token,
            chat_id,
            (
                f"Подбор фото запущен для «{title}».\n"
                f"Источник: {source}\n"
                f"Результаты придут сюда в Telegram через пару минут.\n"
                f"Статус запуска: {detail}"
            ),
            reply_to_message_id=msg_id,
            thread_id=thread_id,
        )
        print(f"Dispatched {FIND_PHOTOS_WORKFLOW} for '{title}'")
    else:
        tg_send_message(
            token,
            chat_id,
            f"Не удалось запустить подбор фото.\n{detail}",
            reply_to_message_id=msg_id,
            thread_id=thread_id,
        )
        print(f"Failed to dispatch {FIND_PHOTOS_WORKFLOW}: {detail}")


def save_article_submission(
    token: str,
    webhook_url: str,
    default_folder_id: str,
    layout_folder_id: str,
    msg: dict[str, Any],
    doc: dict[str, Any] | None,
    state: dict[str, Any],
    run_uploads_by_user: dict[str, int],
    caption_override: str | None = None,
    text_override: str | None = None,
) -> bool:
    """Save a validated article submission via GAS. Returns True if uploaded."""
    chat_id = msg["chat"]["id"]
    msg_id = msg["message_id"]
    thread_id = msg.get("message_thread_id")

    if not webhook_url:
        tg_send_message(
            token,
            chat_id,
            "Не удалось сохранить статью: не задан секрет GAS_INTAKE_WEBHOOK_URL.",
            reply_to_message_id=msg_id,
            thread_id=thread_id,
        )
        return False

    sender_id = str((msg.get("from") or {}).get("id") or chat_id)
    if run_uploads_by_user.get(sender_id, 0) >= MAX_UPLOADS_PER_RUN:
        print(f"Rate limit reached for user {sender_id} ({MAX_UPLOADS_PER_RUN} uploads/run).")
        tg_send_message(
            token,
            chat_id,
            f"Достигнут лимит: не более {MAX_UPLOADS_PER_RUN} файлов за один запуск. Остальные отправьте позже.",
            reply_to_message_id=msg_id,
            thread_id=thread_id,
        )
        return False

    author = sanitize_filename_part(extract_author(msg), fallback="author", max_len=30)
    date_str = dt.datetime.fromtimestamp(msg["date"], tz=dt.timezone.utc).strftime("%Y-%m-%d")
    recent_hashes: list[str] = state.setdefault("recent_hashes", [])

    if doc:
        caption = (caption_override if caption_override is not None else (msg.get("caption") or "")).strip()
        orig_name = doc.get("file_name") or "submission.txt"
        ext = Path(orig_name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            tg_send_message(
                token,
                chat_id,
                (
                    f"Неподдерживаемый формат файла: {ext or 'без расширения'}. "
                    f"Отправьте {', '.join(sorted(ALLOWED_EXTENSIONS))} или обычный текст."
                ),
                reply_to_message_id=msg_id,
                thread_id=thread_id,
            )
            return False

        folder_id, folder_label = resolve_destination(caption, default_folder_id, layout_folder_id)
        caption_clean = LAYOUT_TAG_RE.sub(" ", caption).strip()
        stem = sanitize_filename_part(caption_clean or Path(orig_name).stem, fallback="article")
        target_name = f"{date_str}_{author}_{stem}{ext}"
        content = tg_download_file(token, doc["file_id"])
        digest = content_hash(content)
        if digest in recent_hashes:
            print(f"Skipping duplicate document upload ({digest}) in chat {chat_id}.")
            tg_send_message(
                token,
                chat_id,
                "Дубликат: этот файл уже был недавно загружен.",
                reply_to_message_id=msg_id,
                thread_id=thread_id,
            )
            return True
        mime_type = doc.get("mime_type") or MIME_BY_EXT[ext]

        result = upload_via_gas(webhook_url, folder_id, target_name, content, mime_type)
        recent_hashes.append(digest)
        state["recent_hashes"] = recent_hashes[-MAX_RECENT_HASHES:]
        run_uploads_by_user[sender_id] = run_uploads_by_user.get(sender_id, 0) + 1
    else:
        text = (text_override if text_override is not None else (msg.get("text") or "")).strip()
        if len(text) < MIN_ARTICLE_TEXT_LEN:
            tg_send_message(
                token,
                chat_id,
                f"Сообщение слишком короткое для статьи (меньше {MIN_ARTICLE_TEXT_LEN} символов). Пришлите текст или файл.",
                reply_to_message_id=msg_id,
                thread_id=thread_id,
            )
            return False

        folder_id, folder_label = resolve_destination(text, default_folder_id, layout_folder_id)
        text_clean = LAYOUT_TAG_RE.sub(" ", text).strip() or text
        first_line = text_clean.splitlines()[0][:50]
        stem = sanitize_filename_part(first_line, fallback="article")
        target_name = f"{date_str}_{author}_{stem}.txt"

        raw_bytes = text.encode("utf-8")
        digest = content_hash(raw_bytes)
        if digest in recent_hashes:
            print(f"Skipping duplicate text upload ({digest}) in chat {chat_id}.")
            tg_send_message(
                token,
                chat_id,
                "Дубликат: этот текст уже был недавно загружен.",
                reply_to_message_id=msg_id,
                thread_id=thread_id,
            )
            return True
        result = upload_via_gas(
            webhook_url,
            folder_id,
            target_name,
            raw_bytes,
            "text/plain",
        )
        recent_hashes.append(digest)
        state["recent_hashes"] = recent_hashes[-MAX_RECENT_HASHES:]
        run_uploads_by_user[sender_id] = run_uploads_by_user.get(sender_id, 0) + 1

    file_url = result.get("url", "")
    reply_lines = [
        f"Принято в «{folder_label}».",
        f"Файл: {target_name}",
    ]
    if file_url:
        reply_lines.append(file_url)
    tg_send_message(
        token,
        chat_id,
        "\n".join(reply_lines),
        reply_to_message_id=msg_id,
        thread_id=thread_id,
    )
    print(f"Uploaded '{target_name}' -> {folder_label} ({result.get('fileId', '')})")
    return True


def handle_callback_query(
    token: str,
    webhook_url: str,
    gh_token: str,
    repo: str,
    state: dict[str, Any],
    allowed_chat_id: str,
    allowed_topic_id: str,
    allowed_ids: set[str],
    allowed_usernames: set[str],
    cb: dict[str, Any],
) -> None:
    cb_id = cb["id"]
    data = (cb.get("data") or "").strip()
    sender = cb.get("from") or {}
    msg = cb.get("message") or {}
    chat = msg.get("chat") or {}
    chat_id = chat.get("id")
    thread_id = msg.get("message_thread_id")
    if (
        chat_id is None
        or not should_process_chat(chat, thread_id, allowed_chat_id, allowed_topic_id)
        or not is_user_allowed(sender, allowed_ids, allowed_usernames)
    ):
        tg_answer_callback(token, cb_id)
        return

    pending = state["pending_actions"]
    chat_key = str(chat_id)

    action = data.split(":", 1)[1] if data.startswith("menu:") else data
    action = action.strip().lower()
    if action == "article":
        pending[chat_key] = "article"
        tg_answer_callback(token, cb_id, "Жду файл или текст статьи")
        send_article_prompt(token, chat_id, thread_id=thread_id)
    elif action == "photos":
        pending[chat_key] = "photos"
        tg_answer_callback(token, cb_id, "Жду название или ссылку на статью")
        send_photos_prompt(token, chat_id, thread_id=thread_id)
    elif action == "status":
        pending.pop(chat_key, None)
        tg_answer_callback(token, cb_id, "Статус бота")
        send_status(token, chat_id, webhook_url, gh_token, repo, sender=sender, allowlist_enabled=bool(allowed_ids or allowed_usernames), thread_id=thread_id)
    else:
        tg_answer_callback(token, cb_id)


def handle_message(
    token: str,
    webhook_url: str,
    gh_token: str,
    repo: str,
    default_folder_id: str,
    layout_folder_id: str,
    state: dict[str, Any],
    run_uploads_by_user: dict[str, int],
    allowlist_enabled: bool,
    msg: dict[str, Any],
) -> None:
    chat_id = msg["chat"]["id"]
    chat_key = str(chat_id)
    msg_id = msg["message_id"]
    thread_id = msg.get("message_thread_id")
    pending = state["pending_actions"]

    doc = msg.get("document")
    caption = (msg.get("caption") or "").strip()
    text = (msg.get("text") or "").strip()

    # 1. File with explicit /article caption
    if doc:
        cap_match = ARTICLE_CMD_RE.match(caption)
        if cap_match:
            pending.pop(chat_key, None)
            save_article_submission(
                token,
                webhook_url,
                default_folder_id,
                layout_folder_id,
                msg,
                doc=doc,
                state=state,
                run_uploads_by_user=run_uploads_by_user,
                caption_override=(cap_match.group(1) or "").strip(),
            )
            return

        if pending.get(chat_key) == "article":
            if save_article_submission(
                token,
                webhook_url,
                default_folder_id,
                layout_folder_id,
                msg,
                doc=doc,
                state=state,
                run_uploads_by_user=run_uploads_by_user,
            ):
                pending.pop(chat_key, None)
            return

        # Regular file without /article mode -> do NOT auto-upload
        tg_send_message(
            token,
            chat_id,
            f"Чтобы прислать статью, нажмите «{BTN_ARTICLE}» или отправьте /article (либо добавьте /article в подпись к файлу).",
            reply_to_message_id=msg_id,
            thread_id=thread_id,
            reply_markup=build_menu_inline_keyboard(),
        )
        return

    if not text:
        return

    # 2. Commands & keyboard buttons
    cmd_match = re.match(r"^/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+(.*))?$", text, flags=re.DOTALL)
    if cmd_match:
        cmd = cmd_match.group(1).lower()
        args = (cmd_match.group(2) or "").strip()
        if cmd in ("start", "menu", "help"):
            pending.pop(chat_key, None)
            send_menu(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
            return
        if cmd == "status":
            pending.pop(chat_key, None)
            send_status(token, chat_id, webhook_url, gh_token, repo, sender=msg.get("from"), allowlist_enabled=allowlist_enabled, reply_to_message_id=msg_id, thread_id=thread_id)
            return
        if cmd == "article":
            if args:
                pending.pop(chat_key, None)
                save_article_submission(
                    token,
                    webhook_url,
                    default_folder_id,
                    layout_folder_id,
                    msg,
                    doc=None,
                    state=state,
                    run_uploads_by_user=run_uploads_by_user,
                    text_override=args,
                )
            else:
                pending[chat_key] = "article"
                send_article_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
            return
        if cmd == "photos":
            if args:
                pending.pop(chat_key, None)
                run_photo_dispatch(token, chat_id, msg_id, thread_id, gh_token, repo, args)
            else:
                pending[chat_key] = "photos"
                send_photos_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
            return
        return

    btn_action = match_menu_button(text)
    if btn_action == "article":
        pending[chat_key] = "article"
        send_article_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
        return
    if btn_action == "photos":
        pending[chat_key] = "photos"
        send_photos_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
        return
    if btn_action == "status":
        pending.pop(chat_key, None)
        send_status(token, chat_id, webhook_url, gh_token, repo, sender=msg.get("from"), allowlist_enabled=allowlist_enabled, reply_to_message_id=msg_id, thread_id=thread_id)
        return

    # 3. Pending action mode
    active_action = pending.get(chat_key)
    if active_action == "photos":
        pending.pop(chat_key, None)
        run_photo_dispatch(token, chat_id, msg_id, thread_id, gh_token, repo, text)
        return

    if active_action == "article":
        if save_article_submission(
            token,
            webhook_url,
            default_folder_id,
            layout_folder_id,
            msg,
            doc=None,
            state=state,
            run_uploads_by_user=run_uploads_by_user,
            text_override=text,
        ):
            pending.pop(chat_key, None)
        return

    # 4. No active mode -> do NOT auto-upload random messages; show short menu hint
    if len(text) < MIN_ARTICLE_TEXT_LEN:
        print(f"Ignoring short non-command message ({len(text)} chars) in chat {chat_id}.")
        return

    tg_send_message(
        token,
        chat_id,
        f"Чтобы прислать статью, нажмите «{BTN_ARTICLE}» или отправьте /article.",
        reply_to_message_id=msg_id,
        thread_id=thread_id,
        reply_markup=build_menu_inline_keyboard(),
    )


def main() -> int:
    token = (os.environ.get("TG_BOT_TOKEN") or os.environ.get("TELEGRAM_BOT_TOKEN") or "").strip()
    if not token:
        print("Ошибка: не задан секрет TG_BOT_TOKEN", file=sys.stderr)
        return 1

    webhook_url = (os.environ.get("GAS_INTAKE_WEBHOOK_URL") or "").strip()
    gh_token = (
        os.environ.get("SYNC_PAT")
        or os.environ.get("GH_TOKEN")
        or os.environ.get("GITHUB_TOKEN")
        or ""
    ).strip()
    repo = (os.environ.get("GITHUB_REPOSITORY") or DEFAULT_REPO).strip()

    default_folder_id = (os.environ.get("SPARK_EDIT_FOLDER_ID") or DEFAULT_SPARK_FOLDER_ID).strip()
    layout_folder_id = (os.environ.get("LAYOUT_FOLDER_ID") or DEFAULT_LAYOUT_FOLDER_ID).strip()
    allowed_chat_id = (os.environ.get("TG_INTAKE_CHAT_ID") or "").strip()
    allowed_topic_id = (os.environ.get("TG_INTAKE_TOPIC_ID") or "").strip()
    allowed_ids, allowed_usernames = parse_allowed_users(os.environ.get("TG_ALLOWED_USERS") or "")
    allowlist_enabled = bool(allowed_ids or allowed_usernames)
    offset_file = Path((os.environ.get("TG_OFFSET_FILE") or DEFAULT_OFFSET_FILE).strip())

    tg_register_commands(token)

    state = load_state(offset_file)
    offset = int(state["offset"])
    updates = tg_request(
        token,
        "getUpdates",
        offset=offset,
        timeout=5,
        allowed_updates=["message", "callback_query"],
    )
    if not updates:
        print("No new Telegram updates.")
        return 0

    next_offset = offset
    run_uploads_by_user: dict[str, int] = {}
    for upd in updates:
        update_id = int(upd["update_id"])
        if "callback_query" in upd:
            handle_callback_query(
                token,
                webhook_url,
                gh_token,
                repo,
                state,
                allowed_chat_id,
                allowed_topic_id,
                allowed_ids,
                allowed_usernames,
                upd["callback_query"],
            )
        elif "message" in upd:
            msg = upd["message"]
            if (
                should_process_chat(
                    msg.get("chat") or {},
                    msg.get("message_thread_id"),
                    allowed_chat_id,
                    allowed_topic_id,
                )
                and is_user_allowed(msg.get("from"), allowed_ids, allowed_usernames)
            ):
                handle_message(
                    token,
                    webhook_url,
                    gh_token,
                    repo,
                    default_folder_id,
                    layout_folder_id,
                    state,
                    run_uploads_by_user,
                    allowlist_enabled,
                    msg,
                )
        next_offset = max(next_offset, update_id + 1)

    state["offset"] = next_offset
    save_state(offset_file, state)
    print(f"Saved Telegram state (offset={next_offset}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
