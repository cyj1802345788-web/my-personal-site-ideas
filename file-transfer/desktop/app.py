"""飞书互传：托盘图标 + 状态小窗口，负责在后台启动 / 停止 bridge。

运行：pythonw desktop\\app.py        （桌面快捷方式“飞书互传”就是这条命令）
参数：--tray            启动时只在托盘显示，不弹窗口（开机自启用）
      --make-shortcut   在桌面创建“飞书互传”快捷方式后退出
      --demo            演示模式：不连飞书、不改配置，用内置示例数据预览窗口
      --selftest        配合 --demo 使用：验证界面初始化后自动退出
      --bridge          （仅 exe 内部使用）以 bridge 身份运行
关闭窗口 = 缩小到托盘；右键托盘图标 →“退出”才真正退出（同时停止 bridge）。
"""
import base64
import ctypes
import json
import os
import queue
import re
import shutil
import subprocess
import sys
import threading
import time
import uuid
import winreg
from pathlib import Path

APP_NAME = "飞书互传"
FROZEN = getattr(sys, "frozen", False)
if FROZEN:  # 打包成 exe：exe 放在项目根目录，图标打包在 exe 内部
    ROOT = Path(sys.executable).resolve().parent
    RES_DIR = Path(getattr(sys, "_MEIPASS", ROOT))
else:
    ROOT = Path(__file__).resolve().parent.parent
    RES_DIR = Path(__file__).resolve().parent

ICON_PATH = RES_DIR / "app.ico"
BRIDGE_DIR = ROOT / "bridge"
CONFIG_PATH = BRIDGE_DIR / "config.json"
LOG_DIR = ROOT / "logs"
STATUS_PATH = LOG_DIR / "status.json"
BRIDGE_LOG = LOG_DIR / "bridge.log"
BRIDGE_ERR = LOG_DIR / "bridge_stderr.log"
MODELS_CACHE = LOG_DIR / "models.json"
SHOW_FLAG = LOG_DIR / ".show_window"
INBOX, OUTBOX = ROOT / "inbox", ROOT / "outbox"

NO_WINDOW = getattr(subprocess, "CREATE_NO_WINDOW", 0)
EXIT_ALREADY_RUNNING = 3  # 与 bridge/main.py 一致
RUN_ID_ENV = "FEISHU_HUCHUAN_RUN_ID"
STRENGTHS = ["low", "medium", "high", "xhigh"]
DEFAULT_LABEL = "agy 默认模型"
RUN_KEY = r"Software\Microsoft\Windows\CurrentVersion\Run"
MODEL_CHECK_SEC = 10 * 60

DEMO_MODELS = [
    ["gemini-4-neon-low", "Gemini 4 Neon (low)"],
    ["gemini-4-neon-medium", "Gemini 4 Neon (medium)"],
    ["gemini-4-neon-high", "Gemini 4 Neon (high)"],
    ["gemini-4-neon-xhigh", "Gemini 4 Neon (xhigh)"],
    ["gemini-3-pro-low", "Gemini 3 Pro (low)"],
    ["gemini-3-pro-medium", "Gemini 3 Pro (medium)"],
    ["gemini-3-pro-high", "Gemini 3 Pro (high)"],
    ["gemini-3-flash", "Gemini 3 Flash"],
]


def _tz_offset() -> float | None:
    try:
        return read_config().get("timezone_offset_hours", 8)
    except Exception:
        return 8


def fmt_time(fmt: str, t: float | None = None, tz_offset: float | None = 8) -> str:
    ts = time.time() if t is None else t
    if tz_offset is None:
        return time.strftime(fmt, time.localtime(ts))
    return time.strftime(fmt, time.gmtime(ts + float(tz_offset) * 3600))


def dur(sec) -> str:
    sec = int(sec or 0)
    return f"{sec} 秒" if sec < 60 else f"{sec // 60} 分 {sec % 60} 秒"


COLORS = {"green": "#1f9d55", "amber": "#d99a00", "red": "#d93025", "gray": "#9aa0a6"}
FEISHU_TEXT = {
    "connecting": ("正在连接……", "amber"),
    "connected": ("已连接", "green"),
    "reconnecting": ("断开了，正在重连……", "amber"),
    "disconnected": ("已断开，等待重连", "red"),
    "failed": ("连接失败，自动重试中", "red"),
}


# ---------------------------------------------------------------- 工具函数
def read_config() -> dict:
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def save_model(model_id: str) -> None:
    """只改 agy_model，其他配置原样保留。"""
    cfg = read_config()
    cfg["agy_model"] = model_id
    tmp = CONFIG_PATH.with_suffix(".tmp")
    tmp.write_text(json.dumps(cfg, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
    os.replace(tmp, CONFIG_PATH)


def tail(path: Path, n: int = 600) -> str:
    try:
        with open(path, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - n))
            return f.read().decode("utf-8", "replace").strip()
    except OSError:
        return ""


def fetch_models(cfg: dict) -> list[list[str]]:
    """运行 `agy models`：能拿到列表说明 agy 已登录、网络和代理正常（不消耗额度）。"""
    env = os.environ.copy()
    proxy = cfg.get("proxy") or ""
    if proxy:
        for k in ("HTTP_PROXY", "HTTPS_PROXY", "ALL_PROXY", "http_proxy", "https_proxy", "all_proxy"):
            env[k] = proxy
        env["NO_PROXY"] = env["no_proxy"] = "localhost,127.0.0.1,::1"
    raw = (cfg.get("agy_path") or "agy").strip()
    agy = shutil.which(raw) or raw
    r = subprocess.run([agy, "models"], capture_output=True, timeout=90, env=env,
                       stdin=subprocess.DEVNULL, creationflags=NO_WINDOW)
    out = r.stdout.decode("utf-8", "replace")
    models = []
    for line in out.splitlines():
        if "\t" in line:
            mid, name = line.split("\t", 1)
            if mid.strip():
                models.append([mid.strip(), name.strip()])
    if not models:
        err = (r.stderr.decode("utf-8", "replace") or out).strip()
        raise RuntimeError(err[-200:] or f"agy 退出码 {r.returncode}")
    return models


def group_models(models: list[list[str]]) -> dict:
    """gemini-4-neon-medium → 模型“Gemini 4 Neon” + 强度 medium；没有强度后缀的单独成一项。
    返回 {显示名: {强度: 模型ID}}，无强度的用键 ""。"""
    fams: dict[str, dict[str, str]] = {DEFAULT_LABEL: {"": ""}}
    for mid, name in models:
        base, _, suf = mid.rpartition("-")
        if base and suf in STRENGTHS:
            label = re.sub(r"\s*\((low|medium|high|xhigh)\)\s*$", "", name, flags=re.I) or base
            fams.setdefault(label, {})[suf] = mid
        else:
            fams[name or mid] = {"": mid}
    return fams


def find_model(fams: dict, model_id: str) -> tuple[str, str] | None:
    for label, st in fams.items():
        for s, mid in st.items():
            if mid == model_id:
                return label, s
    return None


def model_display(fams: dict, model_id: str) -> str:
    if not model_id:
        return DEFAULT_LABEL
    hit = find_model(fams, model_id)
    if not hit:
        return model_id
    return f"{hit[0]}（{hit[1]}）" if hit[1] else hit[0]


# ---------------------------------------------------------------- 开机自启、快捷方式
def launch_cmd() -> tuple[str, str]:
    """（程序, 参数）：界面本身的启动方式。"""
    if FROZEN:
        return sys.executable, ""
    pyw = Path(sys.executable).with_name("pythonw.exe")
    return str(pyw if pyw.exists() else sys.executable), f'"{Path(__file__).resolve()}"'


def autostart_enabled() -> bool:
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY) as k:
            winreg.QueryValueEx(k, APP_NAME)
        return True
    except OSError:
        return False


def set_autostart(on: bool) -> None:
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, RUN_KEY, 0, winreg.KEY_SET_VALUE) as k:
        if on:
            exe, args = launch_cmd()
            winreg.SetValueEx(k, APP_NAME, 0, winreg.REG_SZ, f'"{exe}" {args} --tray'.replace("  ", " "))
        else:
            try:
                winreg.DeleteValue(k, APP_NAME)
            except FileNotFoundError:
                pass


def make_shortcut() -> str:
    exe, args = launch_cmd()
    icon = f"{exe},0" if FROZEN else str(ICON_PATH)

    def q(s: str) -> str:  # PowerShell 单引号字符串转义
        return "'" + str(s).replace("'", "''") + "'"

    ps = (
        "$d=[Environment]::GetFolderPath('Desktop');"
        f"$p=Join-Path $d {q(APP_NAME + '.lnk')};"
        "$s=(New-Object -ComObject WScript.Shell).CreateShortcut($p);"
        f"$s.TargetPath={q(exe)};$s.Arguments={q(args)};$s.WorkingDirectory={q(ROOT)};"
        f"$s.IconLocation={q(icon)};$s.Description={q('飞书互传：手机飞书远程操作电脑')};"
        "$s.Save();[Console]::OutputEncoding=[Text.Encoding]::UTF8;Write-Output $p"
    )
    enc = base64.b64encode(ps.encode("utf-16-le")).decode()
    r = subprocess.run(["powershell", "-NoProfile", "-ExecutionPolicy", "Bypass", "-EncodedCommand", enc],
                       capture_output=True, creationflags=NO_WINDOW)
    if r.returncode != 0:
        raise RuntimeError(r.stderr.decode("utf-8", "replace")[-500:])
    return r.stdout.decode("utf-8", "replace").strip()


# ---------------------------------------------------------------- bridge 进程管理
class Bridge:
    """在后台（无窗口）运行 bridge；意外退出自动重启，5 分钟内连续失败 3 次就停下报错。"""

    def __init__(self):
        self._lock = threading.Lock()
        self.proc: subprocess.Popen | None = None
        self.run_id = ""
        self.want = False
        self.fails: list[float] = []
        self.message = ""  # 给界面显示的提示（出错原因等）
        self.transient = False  # True：只是“正在自动重启”的提示，重启成功后自动清掉

    def _cmd(self) -> list[str]:
        if FROZEN:
            return [sys.executable, "--bridge"]
        py = Path(sys.executable)
        if py.name.lower() == "pythonw.exe" and py.with_name("python.exe").exists():
            py = py.with_name("python.exe")
        return [str(py), str(BRIDGE_DIR / "main.py")]

    def _spawn(self) -> None:  # 调用方持有锁
        LOG_DIR.mkdir(exist_ok=True)
        self.run_id = uuid.uuid4().hex
        env = dict(os.environ, PYTHONUTF8="1", PYTHONIOENCODING="utf-8")
        env[RUN_ID_ENV] = self.run_id
        tz = _tz_offset()
        with open(BRIDGE_ERR, "ab") as err:
            err.write(f"\n==== {fmt_time('%Y-%m-%d %H:%M:%S', tz_offset=tz)} 启动 bridge ====\n".encode("utf-8"))
            err.flush()
            self.proc = subprocess.Popen(self._cmd(), cwd=ROOT, env=env, stdin=subprocess.DEVNULL,
                                         stdout=subprocess.DEVNULL, stderr=err, creationflags=NO_WINDOW)
        threading.Thread(target=self._watch, args=(self.proc,), daemon=True).start()

    def start(self) -> None:
        with self._lock:
            self.want = True
            self.message = ""
            self.fails.clear()
            if self.proc is None:
                self._spawn()

    def _watch(self, proc: subprocess.Popen) -> None:
        code = proc.wait()
        with self._lock:
            if proc is not self.proc:
                return  # 是用户主动停的
            self.proc = None
            if not self.want:
                return
            self.transient = False
            if code == EXIT_ALREADY_RUNNING:
                self.want = False
                self.message = ("已经有另一个 bridge 在运行（可能是“启动.bat”打开的黑色窗口）。"
                                "请先关掉它，再点“启动”。")
                return
            now = time.time()
            self.fails = [t for t in self.fails if now - t < 300] + [now]
            if len(self.fails) >= 3:
                self.want = False
                last = tail(BRIDGE_ERR, 400).splitlines()
                self.message = "bridge 5 分钟内意外退出 3 次，已停止自动重启。最后的错误：" + (last[-1] if last else f"退出码 {code}")
                return
            self.message = f"bridge 意外退出（退出码 {code}），5 秒后自动重启。"
            self.transient = True
        time.sleep(5)
        with self._lock:
            if self.want and self.proc is None:
                self._spawn()

    def stop(self) -> None:
        with self._lock:
            self.want = False
            self.message = ""
            proc, self.proc = self.proc, None
        if proc and proc.poll() is None:  # agy 子进程一起结束
            subprocess.run(["taskkill", "/T", "/F", "/PID", str(proc.pid)], capture_output=True, creationflags=NO_WINDOW)

    def running(self) -> bool:
        p = self.proc
        return p is not None and p.poll() is None

    def status(self) -> dict | None:
        """bridge 写的状态文件；只认本次启动的那个 bridge、且 10 秒内更新过的。"""
        if not self.running():
            return None
        try:
            d = json.loads(STATUS_PATH.read_text(encoding="utf-8"))
        except (OSError, ValueError):
            return None
        if d.get("run_id") != self.run_id or time.time() - d.get("updated", 0) > 10:
            return None
        if self.transient:  # 重启后已正常运行
            self.message, self.transient = "", False
        return d


# ---------------------------------------------------------------- 界面
def main_gui(start_hidden: bool, demo: bool = False, selftest: bool = False) -> None:
    import tkinter as tk
    from tkinter import messagebox, ttk

    from PIL import Image, ImageDraw
    if not selftest:
        import pystray

    try:
        ctypes.windll.shcore.SetProcessDpiAwareness(1)  # 高分屏下文字清晰
    except Exception:
        pass
    ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID("FeishuHuchuan.Desktop")

    bridge = Bridge()
    ui_q: queue.Queue = queue.Queue()  # 其他线程 → 界面线程
    demo_model_id = "gemini-4-neon-medium"
    if demo:
        model_state = {"state": "ok", "text": f"可用（agy 已登录，共 {len(DEMO_MODELS)} 个模型）", "time": None, "demo_time": "14:50"}
        fams: dict = group_models(DEMO_MODELS)
    else:
        model_state = {"state": "checking", "text": "检测中……", "time": None}
        fams = {DEFAULT_LABEL: {"": ""}}
        if MODELS_CACHE.exists():
            try:
                fams = group_models(json.loads(MODELS_CACHE.read_text(encoding="utf-8")))
            except Exception:
                pass

    root = tk.Tk()
    root.title(f"{APP_NAME}（演示模式）" if demo else APP_NAME)
    root.resizable(False, False)
    if ICON_PATH.exists():
        try:
            root.iconbitmap(default=str(ICON_PATH))
        except tk.TclError:
            pass
    style = ttk.Style()
    style.configure(".", font=("Microsoft YaHei UI", 10))
    style.configure("Head.TLabel", font=("Microsoft YaHei UI", 10, "bold"))
    style.configure("Hint.TLabel", foreground="#666666", font=("Microsoft YaHei UI", 9))

    frm = ttk.Frame(root, padding=(16, 12, 16, 12))
    frm.grid(sticky="nsew")
    row = 0

    def section(title: str) -> None:
        nonlocal row
        if row:
            ttk.Separator(frm).grid(row=row, column=0, columnspan=4, sticky="ew", pady=10)
            row += 1
        ttk.Label(frm, text=title, style="Head.TLabel").grid(row=row, column=0, columnspan=4, sticky="w", pady=(0, 4))
        row += 1

    def status_row(name: str) -> tuple[tk.Label, ttk.Label]:
        nonlocal row
        ttk.Label(frm, text=name).grid(row=row, column=0, sticky="w", padx=(0, 8), pady=2)
        cell = ttk.Frame(frm)
        cell.grid(row=row, column=1, columnspan=3, sticky="w")
        dot = tk.Label(cell, text="●", fg=COLORS["gray"], font=("Microsoft YaHei UI", 11))
        dot.pack(side="left")
        txt = ttk.Label(cell, text="")
        txt.pack(side="left", padx=(2, 0))
        row += 1
        return dot, txt

    def demo_notice(action: str) -> None:
        messagebox.showinfo(APP_NAME, f"当前为演示模式，点击“{action}”不会连接飞书或改动本地文件。")

    # --- 状态
    section("运行状态")
    bridge_dot, bridge_txt = status_row("后台程序")
    feishu_dot, feishu_txt = status_row("飞书连接")
    model_dot, model_txt = status_row("模型服务")
    ttk.Label(frm, text="当前任务").grid(row=row, column=0, sticky="nw", pady=2)
    task_txt = ttk.Label(frm, text="—", wraplength=380)
    task_txt.grid(row=row, column=1, columnspan=3, sticky="w", pady=2)
    row += 1
    msg_lbl = tk.Label(frm, text="", fg=COLORS["red"], wraplength=440, justify="left", font=("Microsoft YaHei UI", 9))
    msg_lbl.grid(row=row, column=0, columnspan=4, sticky="w")
    row += 1

    # --- 模型
    section("agy 模型")
    ttk.Label(frm, text="模型").grid(row=row, column=0, sticky="w", pady=2)
    fam_var, str_var = tk.StringVar(), tk.StringVar()
    fam_box = ttk.Combobox(frm, textvariable=fam_var, state="readonly", width=24)
    fam_box.grid(row=row, column=1, sticky="w")
    ttk.Label(frm, text="强度").grid(row=row, column=2, sticky="e", padx=(12, 4))
    str_box = ttk.Combobox(frm, textvariable=str_var, state="readonly", width=8)
    str_box.grid(row=row, column=3, sticky="w")
    row += 1
    cur_model_lbl = ttk.Label(frm, text="", style="Hint.TLabel")
    cur_model_lbl.grid(row=row, column=0, columnspan=3, sticky="w", pady=(4, 0))
    save_btn = ttk.Button(frm, text="保存")
    save_btn.grid(row=row, column=3, sticky="w", pady=(4, 0))
    row += 1

    # --- 文件夹
    section("文件夹")
    fbar = ttk.Frame(frm)
    fbar.grid(row=row, column=0, columnspan=4, sticky="w")
    row += 1

    def open_path(p: Path, is_dir: bool = True, label: str = "") -> None:
        if demo:
            demo_notice(label or "打开文件夹")
            return
        if is_dir:
            p.mkdir(parents=True, exist_ok=True)
        elif not p.exists():
            messagebox.showinfo(APP_NAME, f"还没有这个文件：\n{p}")
            return
        os.startfile(p)

    ttk.Button(fbar, text="手机发来的文件", command=lambda: open_path(INBOX, True, "手机发来的文件")).pack(side="left")
    ttk.Button(fbar, text="agy 产出的文件", command=lambda: open_path(OUTBOX, True, "agy 产出的文件")).pack(side="left", padx=6)
    ttk.Button(fbar, text="运行日志", command=lambda: open_path(BRIDGE_LOG, False, "运行日志")).pack(side="left")

    # --- 启动设置
    section("启动设置")
    auto_var = tk.BooleanVar(value=False if demo else autostart_enabled())

    def on_auto() -> None:
        if demo:
            auto_var.set(False)
            demo_notice("开机自启")
            return
        try:
            set_autostart(auto_var.get())
        except OSError as e:
            auto_var.set(autostart_enabled())
            messagebox.showerror(APP_NAME, f"设置开机自启失败：{e}")

    ttk.Checkbutton(frm, text="开机时自动启动（只在托盘显示，不弹窗口）", variable=auto_var,
                    command=on_auto).grid(row=row, column=0, columnspan=4, sticky="w")
    row += 1
    bbar = ttk.Frame(frm)
    bbar.grid(row=row, column=0, columnspan=4, sticky="w", pady=(6, 0))
    row += 1
    start_btn = ttk.Button(bbar, text="停止" if demo else "启动")
    start_btn.pack(side="left")
    restart_btn = ttk.Button(
        bbar, text="重启",
        command=(lambda: demo_notice("重启")) if demo else (lambda: (bridge.stop(), bridge.start(), refresh())),
    )
    restart_btn.pack(side="left", padx=6)
    hint_msg = (
        "演示模式：仅展示界面，不会连接飞书或改动任何本地文件。"
        if demo else
        "关闭窗口只会缩小到托盘；要彻底退出，请右键托盘图标 →“退出”。"
    )
    ttk.Label(frm, text=hint_msg, style="Hint.TLabel").grid(row=row, column=0, columnspan=4, sticky="w", pady=(10, 0))

    # ---------------- 模型下拉框
    def current_model() -> str:
        if demo:
            return demo_model_id
        try:
            return read_config().get("agy_model") or ""
        except Exception:
            return ""

    def strengths_of(label: str) -> list[str]:
        st = fams.get(label, {})
        return [s for s in STRENGTHS if s in st]

    def on_family(_=None) -> None:
        opts = strengths_of(fam_var.get())
        str_box["values"] = opts
        if opts:
            str_box.state(["!disabled", "readonly"])
            if str_var.get() not in opts:
                str_var.set("medium" if "medium" in opts else opts[0])
        else:
            str_var.set("—")
            str_box.state(["disabled"])

    def fill_models() -> None:
        cur = current_model()
        fam_box["values"] = list(fams.keys())
        hit = find_model(fams, cur)
        if hit:
            fam_var.set(hit[0])
            str_var.set(hit[1])
        elif cur:  # 配置里的模型不在列表里：先原样显示
            fam_var.set(cur)
        else:
            fam_var.set(DEFAULT_LABEL)
        on_family()
        cur_model_lbl.config(text=f"正在使用：{model_display(fams, cur)}　（保存后，下一个任务开始生效）")

    def on_save() -> None:
        nonlocal demo_model_id
        st = fams.get(fam_var.get())
        if st is None:
            messagebox.showwarning(APP_NAME, "请先选择一个模型。")
            return
        mid = st.get(str_var.get()) if strengths_of(fam_var.get()) else st.get("")
        if mid is None:
            messagebox.showwarning(APP_NAME, "请选择强度。")
            return
        if demo:
            demo_model_id = mid
            fill_models()
            demo_notice("保存模型")
            return
        try:
            save_model(mid)
        except Exception as e:
            messagebox.showerror(APP_NAME, f"保存失败：{e}")
            return
        fill_models()
        refresh()

    fam_box.bind("<<ComboboxSelected>>", on_family)
    save_btn.config(command=on_save)

    # ---------------- 模型服务检测（后台线程）
    checking = threading.Event()

    def check_models() -> None:
        if demo:
            demo_notice("重新检测")
            return
        if checking.is_set():
            return
        checking.set()
        model_state.update(state="checking", text="检测中……")

        def work() -> None:
            try:
                ms = fetch_models(read_config())
                MODELS_CACHE.write_text(json.dumps(ms, ensure_ascii=False), encoding="utf-8")
                ui_q.put(("models_ok", ms))
            except Exception as e:
                ui_q.put(("models_fail", str(e) or type(e).__name__))
            finally:
                checking.clear()

        threading.Thread(target=work, daemon=True).start()

    # 模型服务那一行后面加“重新检测”按钮
    ttk.Button(model_txt.master, text="重新检测", command=lambda: (check_models(), refresh())).pack(side="left", padx=(10, 0))

    # ---------------- 托盘
    def _fallback_icon() -> Image.Image:
        im = Image.new("RGBA", (64, 64), (0, 0, 0, 0))
        d = ImageDraw.Draw(im)
        d.rounded_rectangle((4, 4, 60, 60), radius=14, fill="#007aff")
        d.rounded_rectangle((18, 16, 46, 48), radius=4, fill="#ffffff")
        return im

    if ICON_PATH.exists():
        base_img = Image.open(ICON_PATH).convert("RGBA").resize((64, 64), Image.LANCZOS)
    else:
        base_img = _fallback_icon()
    tray_cache: dict[str, Image.Image] = {}

    def tray_image(color: str) -> Image.Image:
        if color not in tray_cache:
            im = base_img.copy()
            d = ImageDraw.Draw(im)
            d.ellipse((36, 36, 63, 63), fill=COLORS[color], outline="white", width=4)
            tray_cache[color] = im
        return tray_cache[color]

    def show_window() -> None:
        root.deiconify()
        root.state("normal")
        root.lift()
        root.attributes("-topmost", True)
        root.after(200, lambda: root.attributes("-topmost", False))
        root.focus_force()

    icon = None

    def quit_app() -> None:
        if not demo:
            st = bridge.status()
            if st and (st.get("task") or {}).get("current"):
                show_window()
                if not messagebox.askyesno(APP_NAME, "agy 还有任务在运行，退出会中断它。确定退出吗？"):
                    return
            bridge.stop()
        if icon is not None:
            icon.stop()
        root.destroy()

    def toggle_bridge() -> None:
        if demo:
            demo_notice("停止/启动后台程序")
            return
        if bridge.want or bridge.running():
            bridge.stop()
        else:
            bridge.start()
        refresh()

    def post(fn):  # 托盘菜单在另一个线程里回调，转交给界面线程
        return lambda *_: ui_q.put(("call", fn))

    if not selftest and not demo:
        icon = pystray.Icon(
            "FeishuHuchuan", tray_image("gray"), APP_NAME,
            menu=pystray.Menu(
                pystray.MenuItem("打开窗口", post(show_window), default=True),
                pystray.MenuItem(lambda _: "停止后台程序" if bridge.want or bridge.running() else "启动后台程序",
                                 post(toggle_bridge)),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("手机发来的文件", post(lambda: open_path(INBOX))),
                pystray.MenuItem("agy 产出的文件", post(lambda: open_path(OUTBOX))),
                pystray.Menu.SEPARATOR,
                pystray.MenuItem("退出", post(quit_app)),
            ),
        )
    start_btn.config(command=toggle_bridge)
    root.protocol("WM_DELETE_WINDOW", quit_app if demo else root.withdraw)  # 正式版关窗缩到托盘，演示版直接退出

    # ---------------- 定时刷新
    last_tray = {"color": None, "title": None}
    last_check = {"t": 0.0}

    def set_dot(dot: tk.Label, txt: ttk.Label, text: str, color: str) -> None:
        dot.config(fg=COLORS[color])
        txt.config(text=text)

    def refresh() -> None:
        if demo:
            set_dot(bridge_dot, bridge_txt, "运行中", "green")
            set_dot(feishu_dot, feishu_txt, "已连接（09:15 起）", "green")
            set_dot(model_dot, model_txt, f"{model_state['text']}（{model_state['demo_time']} 检测）", "green")
            task_txt.config(
                text="任务：“把季度汇总表里的本月数据补齐发回”（已 35 秒）\n"
                     "正在进行：核对数值并生成副本（2/3），本步已 12 秒"
            )
            start_btn.config(text="停止")
            restart_btn.state(["!disabled"])
            msg_lbl.config(text="")
            return

        tz = _tz_offset()
        running = bridge.running()
        st = bridge.status()
        # 后台程序
        if running:
            set_dot(bridge_dot, bridge_txt, "运行中" if st else "启动中（约 15 秒）……", "green" if st else "amber")
        elif bridge.want:
            set_dot(bridge_dot, bridge_txt, "意外退出，等待重启……", "amber")
        else:
            set_dot(bridge_dot, bridge_txt, "已停止", "gray")
        start_btn.config(text="停止" if (bridge.want or running) else "启动")
        restart_btn.state(["!disabled"] if running else ["disabled"])
        # 飞书
        if st:
            text, color = FEISHU_TEXT.get(st.get("feishu"), (st.get("feishu", "未知"), "amber"))
            if st.get("feishu") == "connected":
                text += fmt_time("（%H:%M 起）", st.get("feishu_since"), tz)
            task = st.get("task") or {}
            if task.get("current"):
                t = f"任务：“{task['current']}”（已 {dur(task.get('running_sec', 0))}）"
                if task.get("total"):
                    k, n = min(task.get("done", 0) + 1, task["total"]), task["total"]
                    if task.get("done", 0) >= n:
                        t += f"\n正在进行：{task.get('step') or '整理结果'}（{n}/{n} 已完成）"
                    else:
                        t += f"\n正在进行：{task.get('step') or f'第 {k} 步'}（{k}/{n}），本步已 {dur(task.get('step_sec', 0))}"
                else:
                    t += "\n正在进行：处理中（agy 还没报步骤）"
            else:
                t = "空闲"
            if task.get("queued"):
                t += f"，排队 {task['queued']} 个"
        elif running:
            text, color, t = "等待后台程序启动……", "amber", "—"
        else:
            text, color, t = "未连接（后台程序没在运行）", "gray", "—"
        set_dot(feishu_dot, feishu_txt, text, color)
        task_txt.config(text=t)
        # 模型服务
        ms = model_state
        mcolor = {"checking": "amber", "ok": "green", "warn": "amber", "fail": "red"}[ms["state"]]
        mtext = ms["text"] + (fmt_time("（%H:%M 检测）", ms["time"], tz) if ms["time"] and ms["state"] != "checking" else "")
        set_dot(model_dot, model_txt, mtext, mcolor)
        msg_lbl.config(text=bridge.message)
        # 托盘图标：飞书已连接=绿，连接中=黄，断开/出错=红，停止=灰
        if icon is not None:
            if not running and not bridge.want:
                tcolor = "red" if bridge.message else "gray"
            else:
                tcolor = color if st else "amber"
            title = f"{APP_NAME}：飞书{text}"
            if tcolor != last_tray["color"]:
                icon.icon = tray_image(tcolor)
                last_tray["color"] = tcolor
            if title != last_tray["title"]:
                icon.title = title[:120]
                last_tray["title"] = title
            icon.update_menu()

    def apply_models_ok(ms: list) -> None:
        nonlocal fams
        fams = group_models(ms)
        cur = current_model()
        if cur and not find_model(fams, cur):
            model_state.update(state="warn", text=f"可用，但配置的模型 {cur} 不在列表里", time=time.time())
        else:
            model_state.update(state="ok", text=f"可用（agy 已登录，共 {len(ms)} 个模型）", time=time.time())
        fill_models()

    def tick() -> None:
        try:
            while True:
                kind, data = ui_q.get_nowait()
                if kind == "call":
                    data()
                elif kind == "models_ok":
                    apply_models_ok(data)
                elif kind == "models_fail":
                    model_state.update(state="fail", text=f"不可用：{data[:80]}", time=time.time())
        except queue.Empty:
            pass
        if not root.winfo_exists():
            return
        if not demo and SHOW_FLAG.exists():  # 用户又双击了快捷方式：把已经开着的窗口调出来
            SHOW_FLAG.unlink(missing_ok=True)
            show_window()
        if not demo and time.time() - last_check["t"] > MODEL_CHECK_SEC:
            last_check["t"] = time.time()
            check_models()
        refresh()
        root.after(1000, tick)

    fill_models()
    if selftest:
        root.withdraw()
        refresh()
        root.update_idletasks()
        assert bridge_txt.cget("text") == "运行中"
        assert "已连接" in feishu_txt.cget("text")
        root.destroy()
        return

    if icon is not None:
        icon.run_detached()
    if not demo:
        bridge.start()
    if start_hidden:
        root.withdraw()
    refresh()
    root.after(100, tick)
    root.mainloop()


def single_gui_instance() -> bool:
    """界面也只开一个：已经开着时，通知它把窗口调出来，本次直接退出。"""
    global _GUI_MUTEX
    k32 = ctypes.WinDLL("kernel32", use_last_error=True)
    _GUI_MUTEX = k32.CreateMutexW(None, False, "FeishuHuchuan_GUI_Mutex")
    return ctypes.get_last_error() != 183


def main() -> None:
    args = sys.argv[1:]
    if "--bridge" in args:  # exe 内部：以 bridge 身份运行
        if not FROZEN:  # exe 里 bridge 的代码已打包在内部
            sys.path.insert(0, str(BRIDGE_DIR))
        import main as bridge_main  # noqa: E402
        bridge_main.main()
        return
    if "--make-shortcut" in args:
        print("已创建桌面快捷方式：", make_shortcut())
        return
    demo = "--demo" in args
    selftest = "--selftest" in args
    if demo:
        main_gui(start_hidden=False, demo=True, selftest=selftest)
        return
    LOG_DIR.mkdir(exist_ok=True)
    if not single_gui_instance():
        if "--tray" not in args:
            SHOW_FLAG.touch()
        return
    main_gui(start_hidden="--tray" in args)


if __name__ == "__main__":
    main()
