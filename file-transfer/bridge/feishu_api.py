"""和飞书接口打交道的函数：发文字、发文件、下载消息里的文件/图片。"""
import json
import logging
import re
from datetime import datetime, timedelta, timezone
from pathlib import Path

import lark_oapi as lark
from lark_oapi.api.im.v1 import (
    CreateFileRequest,
    CreateFileRequestBody,
    CreateMessageRequest,
    CreateMessageRequestBody,
    GetMessageResourceRequest,
)

log = logging.getLogger("bridge")

_client: lark.Client | None = None
_tz: timezone | None = timezone(timedelta(hours=8))

MAX_UPLOAD = 30 * 1024 * 1024  # 飞书上传文件上限 30 MB

# 扩展名 → 飞书上传类型；其余一律 stream（通用文件）
_FILE_TYPES = {
    ".pdf": "pdf",
    ".doc": "doc", ".docx": "doc",
    ".xls": "xls", ".xlsx": "xls",
    ".ppt": "ppt", ".pptx": "ppt",
}


def init(app_id: str, app_secret: str, tz_offset_hours: float | None = 8) -> None:
    global _client, _tz
    _client = lark.Client.builder().app_id(app_id).app_secret(app_secret).build()
    _tz = timezone(timedelta(hours=float(tz_offset_hours))) if tz_offset_hours is not None else None


def _now() -> datetime:
    return datetime.now(_tz) if _tz is not None else datetime.now()


def _send(open_id: str, msg_type: str, content: dict) -> bool:
    req = (
        CreateMessageRequest.builder()
        .receive_id_type("open_id")
        .request_body(
            CreateMessageRequestBody.builder()
            .receive_id(open_id)
            .msg_type(msg_type)
            .content(json.dumps(content, ensure_ascii=False))
            .build()
        )
        .build()
    )
    resp = _client.im.v1.message.create(req)
    if not resp.success():
        log.error("发送 %s 失败 code=%s msg=%s log_id=%s", msg_type, resp.code, resp.msg, resp.get_log_id())
        return False
    return True


def send_text(open_id: str, text: str) -> bool:
    ok = _send(open_id, "text", {"text": text})
    if ok:
        log.info("已回复：%s", text)
    return ok


def upload_file(path: Path) -> str:
    """上传文件到飞书，返回 file_key。失败抛 RuntimeError。"""
    file_type = _FILE_TYPES.get(path.suffix.lower(), "stream")
    with open(path, "rb") as f:
        req = (
            CreateFileRequest.builder()
            .request_body(
                CreateFileRequestBody.builder()
                .file_type(file_type)
                .file_name(path.name)
                .file(f)
                .build()
            )
            .build()
        )
        resp = _client.im.v1.file.create(req)
    if not resp.success():
        raise RuntimeError(f"上传失败 code={resp.code} msg={resp.msg} log_id={resp.get_log_id()}")
    return resp.data.file_key


def send_file(open_id: str, path: Path) -> None:
    """上传并以文件消息发送。失败抛 RuntimeError。"""
    key = upload_file(path)
    if not _send(open_id, "file", {"file_key": key}):
        raise RuntimeError("文件已上传，但发送消息失败，详见日志")
    log.info("已发送文件 %s", path)


def size_text(n: int) -> str:
    return f"{n / 1024 / 1024:.1f} MB" if n >= 1024 * 1024 else f"{max(n // 1024, 1)} KB"


def send_local_file(open_id: str, raw_path: str | Path, outbox: Path, announce: bool = True) -> bool:
    """检查后发送电脑上的文件；超过 30 MB 先压 zip 到 outbox。返回是否发出。"""
    import zipfile

    path = Path(raw_path)
    if not path.is_absolute():
        send_text(open_id, f"请发完整路径（从盘符开始），例如 D:\\资料\\报告.pdf\n你发的是：{raw_path}")
        return False
    if not path.exists():
        send_text(open_id, f"找不到这个文件：{path}")
        return False
    if path.is_dir():
        send_text(open_id, f"这是一个文件夹，不是文件：{path}\n目前只能发单个文件。")
        return False
    size = path.stat().st_size
    if size == 0:
        send_text(open_id, f"这个文件是空的（0 字节），飞书不允许发送空文件：{path}")
        return False

    to_send = path
    if size > MAX_UPLOAD:
        send_text(open_id, f"{path.name} 有 {size_text(size)}，超过飞书 30 MB 上限，正在压缩……")
        outbox.mkdir(exist_ok=True)
        zip_path = outbox / f"{path.stem}.zip"
        n = 1
        while zip_path.exists():
            zip_path = outbox / f"{path.stem}_{n}.zip"
            n += 1
        with zipfile.ZipFile(zip_path, "w", zipfile.ZIP_DEFLATED) as z:
            z.write(path, arcname=path.name)
        zsize = zip_path.stat().st_size
        if zsize > MAX_UPLOAD:
            send_text(open_id, f"压缩后仍有 {size_text(zsize)}，发不了。\n原文件在电脑上：{path}\n压缩包在：{zip_path}")
            return False
        to_send = zip_path
    elif announce:
        send_text(open_id, f"正在发送 {path.name}（{size_text(size)}）……")

    send_file(open_id, to_send)
    return True


_BAD_CHARS = re.compile(r'[\\/:*?"<>|\x00-\x1f]')


def safe_name(name: str) -> str:
    """去掉 Windows 文件名里不允许的字符。"""
    name = _BAD_CHARS.sub("_", name).strip(" .")
    return name or "未命名"


def _guess_image_ext(data: bytes) -> str:
    if data.startswith(b"\x89PNG"):
        return ".png"
    if data.startswith(b"GIF8"):
        return ".gif"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return ".jpg"


def download_resource(message_id: str, key: str, res_type: str, save_dir: Path, file_name: str | None = None) -> Path:
    """下载消息里的文件或图片。res_type 为 "file" 或 "image"。成功返回保存路径，失败抛 RuntimeError。"""
    req = GetMessageResourceRequest.builder().message_id(message_id).file_key(key).type(res_type).build()
    resp = _client.im.v1.message_resource.get(req)
    if not resp.success():
        raise RuntimeError(f"下载失败 code={resp.code} msg={resp.msg} log_id={resp.get_log_id()}")

    data = resp.file.read()
    if res_type == "image":
        base = file_name or "图片"
        if not Path(base).suffix:
            base += _guess_image_ext(data)
    else:
        base = file_name or resp.file_name or "文件"

    save_dir.mkdir(parents=True, exist_ok=True)
    stamp = _now().strftime("%Y%m%d-%H%M%S")
    path = save_dir / f"{stamp}_{safe_name(base)}"
    n = 1
    while path.exists():  # 同一秒收到同名文件时不覆盖
        path = save_dir / f"{stamp}_{n}_{safe_name(base)}"
        n += 1
    path.write_bytes(data)
    log.info("已保存 %s（%d 字节）", path, len(data))
    return path
