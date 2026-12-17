"""Telegram -> Google Drive article intake bot for АТО (ato-site).

Polls Telegram `getUpdates` for author submissions (.docx, .doc, .pdf, .txt,
or plain pasted text) and uploads them to Google Drive through a Google Apps
Script webhook (GAS_INTAKE_WEBHOOK_URL), without needing a Service Account JSON.

Routing rules:
  - Default folder: "редакция спарка" (1amwwzEks1r-hGhilJGrK2VIg5Na0ZExw)
  - Caption or text contains #навёрстку / #наверстку / #финал:
    "На вёрстку" (1aZ3USWNcEYmjYUnHPRWGRL30RBJj6lbR)

Required environment variables:
  TG_BOT_TOKEN             Bot token from @BotFather
  GAS_INTAKE_WEBHOOK_URL   Deployed Google Apps Script Web App URL

Optional environment variables:
  TG_INTAKE_CHAT_ID        Restrict intake to a specific chat/group ID
  TG_INTAKE_TOPIC_ID       Restrict intake to a specific forum topic ID
  SPARK_EDIT_FOLDER_ID     Override default "редакция спарка" folder ID
  LAYOUT_FOLDER_ID         Override "На вёрстку" folder ID
  TG_OFFSET_FILE           Offset file path (default: .github/tg_intake_offset.json)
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

ALLOWED_EXTENSIONS = {".docx", ".doc", ".pdf", ".txt"}
MIME_BY_EXT = {
    ".docx": "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
    ".doc": "application/msword",
    ".pdf": "application/pdf",
    ".txt": "text/plain",
}
LAYOUT_TAG_RE = re.compile(r"(?i)(?:^|\s)#(?:навёрстку|наверстку|финал)(?=\s|$|[.,!?;:])")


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


def tg_send_reply(
    token: str,
    chat_id: int | str,
    reply_to_message_id: int,
    text: str,
    thread_id: int | None = None,
) -> None:
    params: dict[str, Any] = {
        "chat_id": chat_id,
        "reply_to_message_id": reply_to_message_id,
        "text": text,
        "disable_web_page_preview": True,
    }
    if thread_id is not None:
        params["message_thread_id"] = thread_id
    tg_request(token, "sendMessage", **params)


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
    resp.raise_for_status()
    try:
        data = resp.json()
    except ValueError as exc:
        raise RuntimeError(f"GAS webhook returned non-JSON response: {resp.text[:300]}") from exc
    if not data.get("ok"):
        raise RuntimeError(f"GAS webhook error: {data}")
    return data


def load_offset(offset_file: Path) -> int:
    if not offset_file.exists():
        return 0
    try:
        raw = json.loads(offset_file.read_text(encoding="utf-8"))
        return int(raw.get("offset", 0))
    except (ValueError, json.JSONDecodeError):
        return 0


def save_offset(offset_file: Path, offset: int) -> None:
    offset_file.parent.mkdir(parents=True, exist_ok=True)
    offset_file.write_text(
        json.dumps({"offset": offset}, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def extract_author(msg: dict[str, Any]) -> str:
    sender = msg.get("from") or {}
    full_name = " ".join(
        part for part in (sender.get("first_name", ""), sender.get("last_name", "")) if part
    ).strip()
    return full_name or sender.get("username") or "unknown_author"


def should_process_message(
    msg: dict[str, Any],
    allowed_chat_id: str,
    allowed_topic_id: str,
) -> bool:
    if allowed_chat_id and str(msg.get("chat", {}).get("id", "")) != allowed_chat_id:
        return False
    if allowed_topic_id and str(msg.get("message_thread_id", "")) != allowed_topic_id:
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


def handle_message(
    token: str,
    webhook_url: str,
    default_folder_id: str,
    layout_folder_id: str,
    msg: dict[str, Any],
) -> None:
    chat_id = msg["chat"]["id"]
    msg_id = msg["message_id"]
    thread_id = msg.get("message_thread_id")

    author = sanitize_filename_part(extract_author(msg), fallback="author", max_len=30)
    date_str = dt.datetime.fromtimestamp(msg["date"], tz=dt.timezone.utc).strftime("%Y-%m-%d")

    doc = msg.get("document")
    caption = (msg.get("caption") or "").strip()
    text = (msg.get("text") or "").strip()

    if doc:
        orig_name = doc.get("file_name") or "submission.txt"
        ext = Path(orig_name).suffix.lower()
        if ext not in ALLOWED_EXTENSIONS:
            tg_send_reply(
                token,
                chat_id,
                msg_id,
                (
                    f"Неподдерживаемый формат файла: {ext or 'без расширения'}. "
                    f"Отправьте {', '.join(sorted(ALLOWED_EXTENSIONS))} или обычный текст."
                ),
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

    elif text and not text.startswith("/"):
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
    else:
        return

    file_url = result.get("url", "")
    reply_lines = [
        f"Принято в «{folder_label}».",
        f"Файл: {target_name}",
    ]
    if file_url:
        reply_lines.append(file_url)
    tg_send_reply(token, chat_id, msg_id, "\n".join(reply_lines), thread_id=thread_id)
    print(f"Uploaded '{target_name}' -> {folder_label} ({result.get('fileId', '')})")


def main() -> int:
    token = (os.environ.get("TG_BOT_TOKEN") or os.environ.get("TELEGRAM_BOT_TOKEN") or "").strip()
    webhook_url = (os.environ.get("GAS_INTAKE_WEBHOOK_URL") or "").strip()
    if not token:
        print("Ошибка: не задан секрет TG_BOT_TOKEN", file=sys.stderr)
        return 1
    if not webhook_url:
        print("Ошибка: не задан секрет GAS_INTAKE_WEBHOOK_URL", file=sys.stderr)
        return 1

    default_folder_id = (os.environ.get("SPARK_EDIT_FOLDER_ID") or DEFAULT_SPARK_FOLDER_ID).strip()
    layout_folder_id = (os.environ.get("LAYOUT_FOLDER_ID") or DEFAULT_LAYOUT_FOLDER_ID).strip()
    allowed_chat_id = (os.environ.get("TG_INTAKE_CHAT_ID") or "").strip()
    allowed_topic_id = (os.environ.get("TG_INTAKE_TOPIC_ID") or "").strip()
    offset_file = Path((os.environ.get("TG_OFFSET_FILE") or DEFAULT_OFFSET_FILE).strip())

    offset = load_offset(offset_file)
    updates = tg_request(
        token,
        "getUpdates",
        offset=offset,
        timeout=5,
        allowed_updates=["message"],
    )
    if not updates:
        print("No new Telegram submissions.")
        return 0

    next_offset = offset
    for upd in updates:
        update_id = int(upd["update_id"])
        msg = upd.get("message")
        if msg and should_process_message(msg, allowed_chat_id, allowed_topic_id):
            handle_message(token, webhook_url, default_folder_id, layout_folder_id, msg)
        next_offset = max(next_offset, update_id + 1)

    if next_offset != offset:
        save_offset(offset_file, next_offset)
        print(f"Saved Telegram offset: {next_offset}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
