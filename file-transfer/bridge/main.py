"""飞书互传 bridge：飞书单聊机器人 ↔ 电脑上的 agy。

运行：平时由桌面界面（desktop\\app.py / 桌面快捷方式“飞书互传”）在后台启动；
也可以 python bridge\\main.py 或双击项目根目录的 启动.bat（会开黑窗口）。同一时间只能运行一个。
"""
import ctypes
import json
import logging
import os
import re
import sys
import threading
import time
from collections import deque
from pathlib import Path

import lark_oapi as lark
from lark_oapi.api.im.v1 import P2ImMessageReceiveV1

if getattr(sys, "frozen", False):  # 打包成 exe 时：exe 放在项目根目录
    BASE_DIR = Path(sys.executable).resolve().parent
else:
    BASE_DIR = Path(__file__).resolve().parent.parent
CONFIG_PATH = BASE_DIR / "bridge" / "config.json"
STATUS_PATH = BASE_DIR / "logs" / "status.json"  # 给桌面界面读的运行状态
EXIT_ALREADY_RUNNING = 3  # 已有一个 bridge 在运行时的退出码，界面据此提示、不自动重启
INBOX = BASE_DIR / "inbox"
OUTBOX = BASE_DIR / "outbox"
LOG_DIR = BASE_DIR / "logs"
LOG_DIR.mkdir(exist_ok=True)


class _RedactSecrets(logging.Filter):
    """不让长连接地址里的临时凭证写进日志。"""
    _pat = re.compile(r"(access_key|ticket)=[^&\s\]]+")

    def filter(self, record: logging.LogRecord) -> bool:
        msg = record.getMessage()
        if "access_key=" in msg or "ticket=" in msg:
            record.msg = self._pat.sub(r"\1=***", msg)
            record.args = None
        return True


def _setup_logging(tz_offset_hours: float | None = 8) -> None:
    fmt = logging.Formatter("%(asctime)s %(levelname)s %(message)s")
    if tz_offset_hours is not None:
        offset_sec = float(tz_offset_hours) * 3600
        fmt.converter = lambda t: time.gmtime(t + offset_sec)
    handlers = [logging.FileHandler(LOG_DIR / "bridge.log", encoding="utf-8")]
    if sys.stdout:  # 无窗口运行（桌面界面启动、exe）时没有 stdout
        handlers.append(logging.StreamHandler(sys.stdout))
    for h in handlers:
        h.setFormatter(fmt)
        h.addFilter(_RedactSecrets())
    logging.basicConfig(level=logging.INFO, handlers=handlers, force=True)
    # 飞书 SDK 自带一个输出到屏幕的 handler，会让每行出现两遍；去掉它，统一走上面的 handler
    logging.getLogger("Lark").handlers.clear()


log = logging.getLogger("bridge")


def single_instance() -> None:
    """同一时间只允许一个 bridge（多个实例时飞书只随机推给其中一个）。用 Windows 命名互斥锁实现。"""
    global _MUTEX
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _MUTEX = k32.CreateMutexW(None, False, "FeishuHuchuan_Bridge_Mutex")
    if ctypes.get_last_error() == 183:  # ERROR_ALREADY_EXISTS
        log.error("已经有一个 bridge 在运行（可能是 启动.bat 的黑窗口或桌面界面开的），本次不再启动。")
        sys.exit(EXIT_ALREADY_RUNNING)


# ---------- 运行状态（写到 logs/status.json，桌面界面每隔几秒读一次） ----------
STATE = {
    "pid": os.getpid(),
    "run_id": os.environ.get("FEISHU_HUCHUAN_RUN_ID", ""),  # 界面用它认出是不是自己启动的那个 bridge
    "feishu": "connecting",
    "feishu_since": time.time(),
}


def set_feishu(state: str) -> None:
    if STATE["feishu"] != state:
        STATE["feishu"], STATE["feishu_since"] = state, time.time()


class _FeishuWatcher(logging.Handler):
    """飞书 SDK 连上、断开、重连时都会写日志，据此判断连接状态。"""

    def emit(self, record: logging.LogRecord) -> None:
        msg = record.getMessage()
        if "disconnected to" in msg:
            set_feishu("disconnected")
        elif "connected to" in msg:
            set_feishu("connected")
        elif "trying to reconnect" in msg:
            set_feishu("reconnecting")
        elif "connect failed" in msg:
            set_feishu("failed")


def load_config() -> dict:
    if not CONFIG_PATH.exists():
        sys.exit(f"找不到配置文件：{CONFIG_PATH}\n请复制 config.example.json 为 config.json 并填写。")
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    if not cfg.get("app_id") or not cfg.get("app_secret"):
        sys.exit("config.json 里的 app_id 或 app_secret 还没填。")
    cfg.setdefault("allowed_open_ids", [])
    return cfg


def apply_proxy(proxy: str) -> None:
    """统一代理：配置了 proxy 时，bridge 和 agy 统一走该规则端口（注意确保飞书域名直连或可通）。"""
    if not proxy:
        return
    for k in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
        os.environ[k] = proxy
    os.environ["NO_PROXY"] = os.environ["no_proxy"] = "localhost,127.0.0.1,::1"
    log.info("代理统一设为 %s", proxy)


END_WORDS = {"结束本轮对话", "结束对话", "新对话", "结束本轮", "结束"}

# 去重：飞书可能重复推送同一条消息
_seen_ids: deque = deque(maxlen=500)
_seen_lock = threading.Lock()


def already_seen(message_id: str) -> bool:
    with _seen_lock:
        if message_id in _seen_ids:
            return True
        _seen_ids.append(message_id)
        return False


# 只认"发"后面紧跟盘符路径的写法，避免把"发现……""发给我……"这类普通句子误当成指令
_SEND_CMD = re.compile(r"^发\s*[:：]?\s*[\"'“”‘’「]?([A-Za-z]:[\\/].*)$", re.S)
_QUOTES = "\"'“”‘’「」 \t\r\n"


def parse_send_cmd(text: str) -> str | None:
    """`发 D:\\a.pdf` → 路径字符串；不是发文件指令返回 None。"""
    m = _SEND_CMD.match(text.strip())
    if not m:
        return None
    return m.group(1).strip().strip(_QUOTES)


def post_to_text(body: dict) -> str:
    """富文本（post）消息 → 纯文字。手机上带换行、引用、格式的文字会以 post 类型发来。"""
    if "content" not in body:  # 有的版本外面多包一层语言，如 {"zh_cn": {...}}
        body = next((v for v in body.values() if isinstance(v, dict) and "content" in v), {})
    lines = []
    for para in body.get("content") or []:
        parts = []
        for el in para or []:
            tag = el.get("tag")
            if tag in ("text", "a", "code_inline"):
                parts.append(el.get("text", ""))
            elif tag == "at":
                parts.append("@" + (el.get("user_name") or ""))
            elif tag == "code_block":
                parts.append(el.get("text", ""))
        lines.append("".join(parts))
    title = (body.get("title") or "").strip()
    text = "\n".join(lines).strip()
    return f"{title}\n{text}".strip() if title else text


def main() -> None:
    cfg = load_config()
    tz_offset = cfg.get("timezone_offset_hours", 8)
    _setup_logging(tz_offset)
    single_instance()
    logging.getLogger("Lark").addHandler(_FeishuWatcher())
    apply_proxy(cfg.get("proxy", ""))

    import feishu_api  # noqa: E402  （代理设好后再导入）
    from agy_runner import AgyRunner  # noqa: E402
    from tasks import TaskManager  # noqa: E402

    feishu_api.init(cfg["app_id"], cfg["app_secret"], tz_offset)
    tm = TaskManager(AgyRunner(cfg, INBOX, OUTBOX, CONFIG_PATH), OUTBOX, cfg)

    help_text = (
        "可用指令：\n"
        "· 直接说要求：交给电脑上的 agy 处理，例如“在下载文件夹里找名字含报告的 pdf”\n"
        f"· 先发文件、再发要求：agy 会处理这个文件（{cfg.get('file_pair_minutes', 10)} 分钟内发要求有效）\n"
        "· 发 <完整路径>：直接把电脑上的文件发过来，例如 发 D:\\资料\\报告.pdf\n"
        "· 状态：查看正在处理和排队的任务\n"
        "· 停止：结束正在运行的任务\n"
        f"· 结束本轮对话：开始新对话（{cfg.get('session_idle_minutes', 30)} 分钟没有新指令也会自动结束）\n"
        "· 帮助：显示本说明"
    )

    def _status_writer() -> None:
        tmp = STATUS_PATH.with_suffix(".tmp")
        while True:
            try:
                data = dict(STATE, updated=time.time(), task=tm.brief())
                tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
                os.replace(tmp, STATUS_PATH)
            except Exception:
                log.exception("写状态文件失败")
            time.sleep(2)

    threading.Thread(target=_status_writer, daemon=True, name="status-writer").start()

    def handle_text(open_id: str, text: str) -> None:
        t = text.strip()
        cmd = t.rstrip("。.!！ ")
        if cmd in ("帮助", "help", "?", "？"):
            feishu_api.send_text(open_id, help_text)
        elif cmd == "状态":
            feishu_api.send_text(open_id, tm.status())
        elif cmd == "停止":
            feishu_api.send_text(open_id, tm.stop())
        elif cmd in END_WORDS:
            tm.end_session(open_id)
        elif (raw := parse_send_cmd(t)) is not None:
            feishu_api.send_local_file(open_id, raw, OUTBOX)
        elif not t:
            feishu_api.send_text(open_id, "没有收到文字内容。发“帮助”查看用法。")
        else:
            ahead, files = tm.submit(open_id, t)
            with_files = f"（连同文件 {'、'.join(p.name for p in files)}）" if files else ""
            if ahead:
                feishu_api.send_text(open_id, f"已收到{with_files}，前面还有 {ahead} 个任务，排到后自动开始。")
            else:
                feishu_api.send_text(open_id, f"已收到{with_files}，正在交给 agy 处理……（通常几十秒到几分钟，发“停止”可中断）")

    def handle(open_id: str, message_id: str, msg_type: str, content: str) -> None:
        """在后台线程里运行；事件回调本身要在 3 秒内返回。"""
        try:
            body = json.loads(content)
            if msg_type == "text":
                handle_text(open_id, body.get("text", ""))
            elif msg_type == "post":
                handle_text(open_id, post_to_text(body))
            elif msg_type in ("file", "image"):
                path = None
                tm.begin_download()
                try:
                    if msg_type == "file":
                        path = feishu_api.download_resource(
                            message_id, body["file_key"], "file", INBOX, body.get("file_name"))
                    else:
                        path = feishu_api.download_resource(message_id, body["image_key"], "image", INBOX)
                finally:
                    tm.end_download(path)
                feishu_api.send_text(
                    open_id,
                    f"已收到{'文件' if msg_type == 'file' else '图片'} {path.name}\n保存在：{path}\n"
                    f"如果还没发要求，请在 {cfg.get('file_pair_minutes', 10)} 分钟内发送（例如“把第二列填上今天日期”）。",
                )
            else:
                feishu_api.send_text(open_id, f"暂不支持 {msg_type} 类型的消息，目前支持文字（含带格式的文字）、文件、图片。")
        except Exception as e:
            log.exception("处理消息出错 message_id=%s", message_id)
            feishu_api.send_text(open_id, f"处理出错：{e}")

    def on_message(data: P2ImMessageReceiveV1) -> None:
        ev = data.event
        msg = ev.message
        sender = ev.sender
        open_id = sender.sender_id.open_id if sender and sender.sender_id else None

        if already_seen(msg.message_id):
            log.info("重复推送，忽略 %s", msg.message_id)
            return
        if msg.chat_type != "p2p" or sender.sender_type != "user":
            log.info("非单聊或非用户消息，忽略 chat_type=%s sender_type=%s", msg.chat_type, sender.sender_type)
            return

        allowed = cfg["allowed_open_ids"]
        if not allowed:
            log.warning("白名单为空。发消息人的 open_id = %s ，确认是你本人后写进 config.json 的 allowed_open_ids", open_id)
            return
        if open_id not in allowed:
            log.warning("不在白名单，忽略 open_id=%s type=%s", open_id, msg.message_type)
            return

        log.info("收到 type=%s content=%s", msg.message_type, msg.content)
        threading.Thread(
            target=handle, args=(open_id, msg.message_id, msg.message_type, msg.content), daemon=True
        ).start()

    handler = (
        lark.EventDispatcherHandler.builder("", "")
        .register_p2_im_message_receive_v1(on_message)
        .build()
    )
    ws = lark.ws.Client(cfg["app_id"], cfg["app_secret"], event_handler=handler, log_level=lark.LogLevel.INFO)
    log.info("bridge 启动，正在连接飞书……（按 Ctrl+C 退出）")
    ws.start()


if __name__ == "__main__":
    main()
