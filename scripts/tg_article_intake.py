"""Telegram -> Google Drive article intake bot & photo-finder trigger for АТО (ato-site).

Polls Telegram `getUpdates` for:
  - Menu & commands: /start, /menu, /article, /photos, /status
  - Inline & reply keyboard buttons:
      * "📝 Прислать статью"
      * "🖼 Подобрать фото для статьи"
      * "ℹ️ Статус"
  - Author submissions (.docx, .doc, .pdf, .txt, or plain pasted text),
    uploaded to Google Drive via Google Apps Script webhook (GAS_INTAKE_WEBHOOK_URL).

Routing rules:
  - Default folder: "редакция спарка" (1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw)
  - Caption or text contains #навёрстку / #наверстку / #финал:
    "На вёрстку" (1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR)

Photo search trigger:
  - /photos <название | ссылка> or button "🖼 Подобрать фото для статьи"
    dispatches `.github/workflows/find-photos.yml` via GitHub REST API
    using SYNC_PAT / GH_TOKEN / GITHUB_TOKEN.

Required environment variables:
  TG_BOT_TOKEN             Bot token from @BotFather
  GAS_INTAKE_WEBHOOK_URL   Deployed Google Apps Script Web App URL (for uploads)

Optional environment variables:
  SYNC_PAT / GH_TOKEN / GITHUB_TOKEN   GitHub token with `actions: write` for workflow_dispatch
  GITHUB_REPOSITORY                    Target repo (default: igud-talmidei-haeshivot-moscow/ato-site)
  TG_INTAKE_CHAT_ID                    Restrict intake to a specific chat/group ID
  TG_INTAKE_TOPIC_ID                   Restrict intake to a specific forum topic ID
  SPARK_EDIT_FOLDER_ID                 Override default "редакция спарка" folder ID
  LAYOUT_FOLDER_ID                     Override "На вёрстку" folder ID
  TG_OFFSET_FILE                       State file path (default: .github/tg_intake_offset.json)
"""

from __future__ import annotations

import base64
import datetime as dt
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
URL_RE = re.compile(r"https?://\S+")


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
        {"command": "article", "description": "Как прислать статью на Диск"},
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


def load_state(state_file: Path) -> dict[str, Any]:
    default_state: dict[str, Any] = {"offset": 0, "pending_photos": {}}
    if not state_file.exists():
        return default_state
    try:
        raw = json.loads(state_file.read_text(encoding="utf-8"))
        if not isinstance(raw, dict):
            return default_state
        return {
            "offset": int(raw.get("offset", 0)),
            "pending_photos": raw.get("pending_photos") if isinstance(raw.get("pending_photos"), dict) else {},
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
    chat_id: int | str | None,
    thread_id: int | str | None,
    allowed_chat_id: str,
    allowed_topic_id: str,
) -> bool:
    if allowed_chat_id and str(chat_id or "") != allowed_chat_id:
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
        f"• {BTN_ARTICLE} — отправьте файл (.docx, .doc, .pdf, .txt) или текст статьи.\n"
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


def send_article_help(
    token: str,
    chat_id: int | str,
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
) -> None:
    text = (
        "Как прислать статью:\n"
        "1. Просто отправьте сюда файл (.docx, .doc, .pdf, .txt) или обычный текст.\n"
        "2. По умолчанию материал попадёт в папку «редакция спарка».\n"
        "3. Если добавить тег #навёрстку или #финал — файл сразу уйдёт в «На вёрстку».\n\n"
        "После сохранения бот ответит подтверждением и прямой ссылкой на Google Диск."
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
    reply_to_message_id: int | None = None,
    thread_id: int | None = None,
) -> None:
    gas_state = "настроен" if webhook_url else "не задан (GAS_INTAKE_WEBHOOK_URL)"
    gh_state = "настроен" if gh_token else "не задан (SYNC_PAT / GH_TOKEN)"
    text = (
        "Статус АТО БОТ:\n"
        f"• Загрузка на Google Диск (GAS): {gas_state}\n"
        f"• Автоподбор фото (GitHub Actions): {gh_state}\n"
        f"• Репозиторий: {repo}\n"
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


def handle_callback_query(
    token: str,
    webhook_url: str,
    gh_token: str,
    repo: str,
    state: dict[str, Any],
    allowed_chat_id: str,
    allowed_topic_id: str,
    cb: dict[str, Any],
) -> None:
    cb_id = cb["id"]
    data = (cb.get("data") or "").strip()
    msg = cb.get("message") or {}
    chat_id = msg.get("chat", {}).get("id")
    thread_id = msg.get("message_thread_id")
    if chat_id is None or not should_process_chat(chat_id, thread_id, allowed_chat_id, allowed_topic_id):
        tg_answer_callback(token, cb_id)
        return

    pending = state["pending_photos"]
    chat_key = str(chat_id)

    if data == "menu:article":
        pending.pop(chat_key, None)
        tg_answer_callback(token, cb_id, "Режим приёма статьи")
        send_article_help(token, chat_id, thread_id=thread_id)
    elif data == "menu:photos":
        pending[chat_key] = True
        tg_answer_callback(token, cb_id, "Жду название или ссылку на статью")
        send_photos_prompt(token, chat_id, thread_id=thread_id)
    elif data == "menu:status":
        pending.pop(chat_key, None)
        tg_answer_callback(token, cb_id, "Статус бота")
        send_status(token, chat_id, webhook_url, gh_token, repo, thread_id=thread_id)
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
    msg: dict[str, Any],
) -> None:
    chat_id = msg["chat"]["id"]
    chat_key = str(chat_id)
    msg_id = msg["message_id"]
    thread_id = msg.get("message_thread_id")
    pending = state["pending_photos"]

    doc = msg.get("document")
    caption = (msg.get("caption") or "").strip()
    text = (msg.get("text") or "").strip()

    # 1. Commands & keyboard button presses
    if text and not doc:
        cmd_match = re.match(r"^/([a-zA-Z0-9_]+)(?:@\w+)?(?:\s+(.*))?$", text, flags=re.DOTALL)
        if cmd_match:
            cmd = cmd_match.group(1).lower()
            args = (cmd_match.group(2) or "").strip()
            if cmd in ("start", "menu", "help"):
                pending.pop(chat_key, None)
                send_menu(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
                return
            if cmd == "article":
                pending.pop(chat_key, None)
                send_article_help(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
                return
            if cmd == "status":
                pending.pop(chat_key, None)
                send_status(token, chat_id, webhook_url, gh_token, repo, reply_to_message_id=msg_id, thread_id=thread_id)
                return
            if cmd == "photos":
                if args:
                    pending.pop(chat_key, None)
                    run_photo_dispatch(token, chat_id, msg_id, thread_id, gh_token, repo, args)
                else:
                    pending[chat_key] = True
                    send_photos_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
                return
            return

        if text == BTN_ARTICLE:
            pending.pop(chat_key, None)
            send_article_help(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
            return
        if text == BTN_PHOTOS:
            pending[chat_key] = True
            send_photos_prompt(token, chat_id, reply_to_message_id=msg_id, thread_id=thread_id)
            return
        if text == BTN_STATUS:
            pending.pop(chat_key, None)
            send_status(token, chat_id, webhook_url, gh_token, repo, reply_to_message_id=msg_id, thread_id=thread_id)
            return

        # Pending photo request from previous button click or bare /photos
        if pending.pop(chat_key, None):
            run_photo_dispatch(token, chat_id, msg_id, thread_id, gh_token, repo, text)
            return

    # 2. Article upload (.docx/.doc/.pdf/.txt or plain text)
    if not doc and not text:
        return

    if not webhook_url:
        tg_send_message(
            token,
            chat_id,
            "Не удалось сохранить статью: не задан секрет GAS_INTAKE_WEBHOOK_URL.",
            reply_to_message_id=msg_id,
            thread_id=thread_id,
        )
        return

    pending.pop(chat_key, None)
    author = sanitize_filename_part(extract_author(msg), fallback="author", max_len=30)
    date_str = dt.datetime.fromtimestamp(msg["date"], tz=dt.timezone.utc).strftime("%Y-%m-%d")

    if doc:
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
            return

        folder_id, folder_label = resolve_destination(caption, default_folder_id, layout_folder_id)
        caption_clean = LAYOUT_TAG_RE.sub(" ", caption).strip()
        stem = sanitize_filename_part(caption_clean or Path(orig_name).stem, fallback="article")
        target_name = f"{date_str}_{author}_{stem}{ext}"
        content = tg_download_file(token, doc["file_id"])
        mime_type = doc.get("mime_type") or MIME_BY_EXT[ext]

        result = upload_via_gas(webhook_url, folder_id, target_name, content, mime_type)
    else:
        folder_id, folder_label = resolve_destination(text, default_folder_id, layout_folder_id)
        text_clean = LAYOUT_TAG_RE.sub(" ", text).strip() or text
        first_line = text_clean.splitlines()[0][:50]
        stem = sanitize_filename_part(first_line, fallback="article")
        target_name = f"{date_str}_{author}_{stem}.txt"

        result = upload_via_gas(
            webhook_url,
            folder_id,
            target_name,
            text.encode("utf-8"),
            "text/plain",
        )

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
                upd["callback_query"],
            )
        elif "message" in upd:
            msg = upd["message"]
            if should_process_chat(
                msg.get("chat", {}).get("id"),
                msg.get("message_thread_id"),
                allowed_chat_id,
                allowed_topic_id,
            ):
                handle_message(
                    token,
                    webhook_url,
                    gh_token,
                    repo,
                    default_folder_id,
                    layout_folder_id,
                    state,
                    msg,
                )
        next_offset = max(next_offset, update_id + 1)

    state["offset"] = next_offset
    save_state(offset_file, state)
    print(f"Saved Telegram state (offset={next_offset}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
