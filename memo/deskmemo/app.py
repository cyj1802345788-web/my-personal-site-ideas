# -*- coding: utf-8 -*-
"""
桌面备忘录（PySide6 版）
- 始终在最上面：被别的程序的窗口盖住时，半秒内自己回到最上面（不抢键盘）
- 拖动条：只有这里能拖动窗口；右侧 › 折叠到屏幕右边缘（只留一个时间条，点时间条展开）、
  ︽ 展开/收起提醒总览、✎ 修改待办、✕ 退出（需确认）
- 待办区：只读，按住左键从左往右划 = 完成，划线后逐渐淡出；到期的日期提醒排在最上面
- 提醒总览：待办区和时间区之间，默认收起
- 时间区：东八区日期和时间，精确到秒；有到期提醒时日期变橙色，左侧显示"提醒 N"；
  右上角按钮一键切换到第二时区（默认固定 UTC-5，在下面 SECOND_TZ_HOURS 处修改）
所有"今天"、提醒日期和提醒时间都按北京时间（UTC+8）计算。
启动参数 --demo：演示模式，用 demo 文件夹里的虚构数据，不读写正式的 tasks.json。
"""
import ctypes
import json
import os
import sys
import time
import traceback
import winsound
from ctypes import wintypes
from datetime import date, datetime, timezone, timedelta
from pathlib import Path

from PySide6.QtCore import (Qt, QTimer, QPoint, QPointF, QRect, QRectF, Signal,
                            QEasingCurve, QPropertyAnimation)
from PySide6.QtGui import (QAction, QActionGroup, QColor, QFont, QFontMetrics,
                           QGuiApplication, QPainter, QPainterPath, QPen, QRegion)
from PySide6.QtWidgets import (QApplication, QFrame, QHBoxLayout, QLabel, QLineEdit,
                               QMenu, QMessageBox, QPushButton, QScrollArea,
                               QVBoxLayout, QWidget)

from .calendar_popup import CalendarPopup
from . import demo
from .reminder_dialog import ReminderDialog, ReminderPopup
from .reminder_overview import OverviewList
from .reminders import due_label, is_due, parse_date, parse_time, sort_key

APP_DIR = Path(__file__).resolve().parent.parent
DEMO = "--demo" in sys.argv
# 演示模式的数据单独放在 demo 文件夹里，每次启动都重新生成，不碰正式数据
DATA_DIR = APP_DIR / "demo" if DEMO else APP_DIR
DATA_FILE = DATA_DIR / "tasks.json"
DONE_LOG = DATA_DIR / "done.log"
ERROR_LOG = APP_DIR / "error.log"

# 东八区：中国不实行夏令时，固定 UTC+8 与北京时间一致，且不受系统时区设置影响
TZ_CN = timezone(timedelta(hours=8), "UTC+8")
# 第二时区：点时间区右上角的按钮切换过去。默认固定 UTC-5（美国东部标准时间，不跟夏令时变），
# 想对照别的地方就改这两行，比如 SECOND_TZ_HOURS = 9、SECOND_TZ_LABEL = "UTC+9"（日本）
SECOND_TZ_HOURS = -5
SECOND_TZ_LABEL = "UTC-5"
TZ_US = timezone(timedelta(hours=SECOND_TZ_HOURS), SECOND_TZ_LABEL)
WEEKDAYS = "一二三四五六日"

BG = "#1f2026"
BAR_BG = "#2b2d35"
TIME_BG = "#24262d"
FG = "#e9e9ec"
FG_DIM = "#8a8d96"
ACCENT = "#5b8def"
STRIKE = "#ff7a7a"
BTN_HOVER = "#41444f"
CLOSE_HOVER = "#c94a4a"
ENTRY_BG = "#30323b"
SEP = "#3a3c45"
TZ_ACCENT = "#d97757"     # 显示第二时区时的强调色（橙色）
REMIND = "#d97757"        # 日期提醒：待办里的圆点、日期行、"提醒 N"
REMIND_FG = "#ffa45c"     # 日期提醒在待办里的前缀文字，如 [16:00]
OV_BG = "#1b1c21"         # 提醒总览的底色

WIDTH = 280
BAR_HEIGHT = 30
SWIPE_DONE_RATIO = 0.6    # 划过待办区宽度的 60% 才算完成
FADE_SEC = 0.6            # 淡出时长
RETRACT_SEC = 0.15        # 没划够时横线缩回的时长
MAX_VISIBLE_ROWS = 10
UNDO_LIMIT = 20

# 折叠后贴在屏幕右边缘的时间条：左边把手 + 右边时间
FOLD_HANDLE_W = 20
FOLD_TIME_W = 110
FOLD_W = FOLD_HANDLE_W + FOLD_TIME_W
FOLD_H = 56
FOLD_DATE_H = 24             # 时间区上方日期那一行的高度
FOLD_RADIUS = 6
FOLD_HOVER_BG = "#30323b"     # 悬停时时间区的底色
FOLD_REMIND_HOVER = "#e88a6a"  # 有到期提醒时，悬停把手的颜色
FOLD_OUT_MS = 200             # 备忘录滑出 / 滑回的时长
FOLD_BAR_MS = 150             # 时间条滑入 / 滑出的时长

FONT_UI = "Microsoft YaHei UI"


def log_error(text):
    try:
        with open(ERROR_LOG, "a", encoding="utf-8") as f:
            f.write(f"[{datetime.now(TZ_CN):%Y-%m-%d %H:%M:%S}]\n{text}\n")
    except Exception:
        pass


def load_data():
    try:
        with open(DATA_FILE, encoding="utf-8") as f:
            data = json.load(f)
        if isinstance(data, dict):
            return data
        raise ValueError("tasks.json 格式不对")
    except FileNotFoundError:
        return {}
    except Exception:
        log_error(traceback.format_exc())
        try:  # 文件损坏时先备份，避免被新数据覆盖
            os.replace(DATA_FILE, DATA_FILE.with_name(
                f"tasks.broken-{datetime.now(TZ_CN):%Y%m%d%H%M%S}.json"))
        except Exception:
            pass
        return {}


def now_text():
    return datetime.now(TZ_CN).strftime("%Y-%m-%d %H:%M:%S")


def migrate_done_log():
    """第一次使用"已完成"功能时，从 done.log 导入以前划掉的记录（扣掉已撤销的）。"""
    done = []
    try:
        lines = DONE_LOG.read_text(encoding="utf-8").splitlines()
    except FileNotFoundError:
        return done
    except Exception:
        log_error(traceback.format_exc())
        return done
    for line in lines:
        parts = line.split("\t", 2)
        if len(parts) != 3:
            continue
        when, action, text = parts
        if action == "完成":
            done.append({"text": text, "time": when})
        elif action == "撤销完成":
            for i in range(len(done) - 1, -1, -1):
                if done[i]["text"] == text:
                    done.pop(i)
                    break
    return done


def color(hex_code, alpha=1.0):
    c = QColor(hex_code)
    c.setAlphaF(max(0.0, min(1.0, alpha)))
    return c


# 单独的 user32 实例并声明参数类型：不声明时 -1 / -2 在 64 位系统上会被当成 32 位整数传出，
# Windows 收到的不是 HWND_TOPMOST / HWND_NOTOPMOST，置顶切换就不生效
_user32 = ctypes.WinDLL("user32", use_last_error=True)
_user32.SetWindowPos.argtypes = [wintypes.HWND, wintypes.HWND, ctypes.c_int, ctypes.c_int,
                                 ctypes.c_int, ctypes.c_int, ctypes.c_uint]
_user32.SetWindowPos.restype = wintypes.BOOL
_user32.GetWindowLongW.argtypes = [wintypes.HWND, ctypes.c_int]
_user32.GetWindowLongW.restype = ctypes.c_long

HWND_TOPMOST, HWND_NOTOPMOST = -1, -2
SWP_KEEP = 0x0001 | 0x0002 | 0x0010  # NOSIZE | NOMOVE | NOACTIVATE


def set_native_topmost(widget, on):
    """直接用 Windows 接口切换置顶，避免 Qt 重新创建窗口导致闪烁。"""
    try:
        hwnd = int(widget.winId())
        _user32.SetWindowPos(hwnd, HWND_TOPMOST if on else HWND_NOTOPMOST, 0, 0, 0, 0, SWP_KEEP)
        # Windows 偶尔不接受直接置顶（实测）；先取消置顶再置顶一次就能生效
        if on and not _user32.GetWindowLongW(hwnd, -20) & WS_EX_TOPMOST:
            _user32.SetWindowPos(hwnd, HWND_NOTOPMOST, 0, 0, 0, 0, SWP_KEEP)
            _user32.SetWindowPos(hwnd, HWND_TOPMOST, 0, 0, 0, 0, SWP_KEEP)
    except Exception:
        log_error(traceback.format_exc())


# ---------------------------------------------------------------- 判断备忘录有没有被盖住

for _name, _args, _res in (
        ("GetWindow", [wintypes.HWND, ctypes.c_uint], wintypes.HWND),
        ("GetWindowRect", [wintypes.HWND, ctypes.POINTER(wintypes.RECT)], wintypes.BOOL),
        ("IsWindow", [wintypes.HWND], wintypes.BOOL),
        ("IsWindowVisible", [wintypes.HWND], wintypes.BOOL),
        ("IsIconic", [wintypes.HWND], wintypes.BOOL),
        ("GetClassNameW", [wintypes.HWND, wintypes.LPWSTR, ctypes.c_int], ctypes.c_int),
        ("GetWindowThreadProcessId", [wintypes.HWND, ctypes.POINTER(wintypes.DWORD)], wintypes.DWORD)):
    getattr(_user32, _name).argtypes = _args
    getattr(_user32, _name).restype = _res
_dwmapi = ctypes.WinDLL("dwmapi")
_dwmapi.DwmGetWindowAttribute.argtypes = [wintypes.HWND, wintypes.DWORD, ctypes.c_void_p, wintypes.DWORD]
_dwmapi.DwmGetWindowAttribute.restype = ctypes.c_long

GW_HWNDPREV = 3
WS_EX_TRANSPARENT, WS_EX_TOPMOST = 0x20, 0x8
# 别的程序的右键菜单、鼠标提示：一闪而过，不跟它们抢，免得菜单被备忘录挡住一截
SKIP_CLASSES = {"#32768", "tooltips_class32"}


def window_rect(hwnd):
    r = wintypes.RECT()
    if not _user32.GetWindowRect(hwnd, ctypes.byref(r)):
        return None
    return (r.left, r.top, r.right, r.bottom)


def window_shown(hwnd):
    """窗口存在、可见、没最小化、没被系统“隐身”（比如后台挂起的应用窗口）。"""
    if not _user32.IsWindow(hwnd) or not _user32.IsWindowVisible(hwnd) or _user32.IsIconic(hwnd):
        return False
    cloaked = wintypes.DWORD(0)
    _dwmapi.DwmGetWindowAttribute(hwnd, 14, ctypes.byref(cloaked), ctypes.sizeof(cloaked))  # DWMWA_CLOAKED
    return not cloaked.value


def covered_by_other(hwnd):
    """在窗口层叠顺序里从 hwnd 往上找：有没有别的程序的窗口排在上面、并且和备忘录重叠。
    跳过：看不见 / 最小化 / 点得穿的透明层 / 右键菜单和鼠标提示 / 备忘录自己进程的窗口。"""
    me = window_rect(hwnd)
    if me is None:
        return False
    own_pid = os.getpid()
    cls = ctypes.create_unicode_buffer(64)
    h = _user32.GetWindow(hwnd, GW_HWNDPREV)
    while h:
        pid = wintypes.DWORD()
        _user32.GetWindowThreadProcessId(h, ctypes.byref(pid))
        if pid.value != own_pid and window_shown(h) \
                and not _user32.GetWindowLongW(h, -20) & WS_EX_TRANSPARENT:
            _user32.GetClassNameW(h, cls, 64)
            r = window_rect(h)
            if cls.value not in SKIP_CLASSES and r and r[2] > r[0] and r[3] > r[1] and \
                    r[0] < me[2] and me[0] < r[2] and r[1] < me[3] and me[1] < r[3]:
                return True
        h = _user32.GetWindow(h, GW_HWNDPREV)
    return False


# ---------------------------------------------------------------- 待办区（只读 + 划掉）

class TaskList(QWidget):
    completed = Signal(int, str)   # 任务 id，完成时间（东八区）

    def __init__(self, parent=None):
        super().__init__(parent)
        self.font_task = QFont(FONT_UI, 11)
        self.font_hint = QFont(FONT_UI, 9)
        self.fm = QFontMetrics(self.font_task)
        self.tasks = []
        self.rows = []
        self.anim = {}       # 任务 id -> {"kind": swipe/fade/retract, "p": 进度, "fade": 淡出程度}
        self.swipe = None
        self.timer = QTimer(self)
        self.timer.setInterval(16)
        self.timer.timeout.connect(self.step)
        self.setFixedWidth(WIDTH)

    # 布局
    def set_tasks(self, tasks):
        self.tasks = tasks
        ids = {t["id"] for t in tasks}
        for tid in list(self.anim):
            if tid not in ids:
                del self.anim[tid]
        self.relayout()

    def relayout(self):
        pad, pady = 14, 7
        text_left = pad + 14
        text_w = WIDTH - text_left - pad
        y = 6
        self.rows = []
        for t in self.tasks:
            # 日期提醒带一个橙色前缀，如 [16:00]、[今天]、[已过2天]
            prefix = t.get("prefix", "")
            text = f"{prefix} {t['text']}" if prefix else t["text"]
            r = self.fm.boundingRect(QRect(0, 0, text_w, 100000),
                                     Qt.TextFlag.TextWordWrap, text)
            h = max(r.height(), self.fm.lineSpacing())
            self.rows.append({
                "prefix": prefix, "prefix_w": self.fm.horizontalAdvance(prefix) if prefix else 0,
                "reminder": bool(t.get("reminder")),
                "id": t["id"], "text": text, "top": y,
                "text_left": text_left, "text_top": y + pady, "text_w": text_w,
                "text_h": h, "ink_w": max(1, r.width()), "bottom": y + pady * 2 + h,
                "need": max(40, text_w * SWIPE_DONE_RATIO),
            })
            y += pady * 2 + h
        self.setFixedHeight(y + 6 if self.tasks else 46)
        self.update()

    def max_height(self):
        return 12 + MAX_VISIBLE_ROWS * (self.fm.lineSpacing() + 14)

    def row_at(self, y):
        for row in self.rows:
            if row["top"] <= y < row["bottom"]:
                return row
        return None

    # 绘制
    def paintEvent(self, event):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        if not self.rows:
            p.setFont(self.font_hint)
            p.setPen(color(FG_DIM))
            p.drawText(self.rect(), Qt.AlignmentFlag.AlignCenter, "暂无待办，点右上角 ✎ 添加")
            return
        p.setFont(self.font_task)
        ls = self.fm.lineSpacing()
        for row in self.rows:
            st = self.anim.get(row["id"])
            alpha = 1.0 - (st["fade"] if st else 0.0)
            # 圆点
            cy = row["text_top"] + ls / 2
            p.setPen(Qt.PenStyle.NoPen)
            p.setBrush(color(REMIND if row["reminder"] else ACCENT, alpha))
            p.drawEllipse(14, int(cy - 3), 6, 6)
            # 文字
            rect = QRect(row["text_left"], row["text_top"], row["text_w"], row["text_h"])
            flags = Qt.TextFlag.TextWordWrap | Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignTop
            if row["prefix"]:
                # 整段文字画两遍：前缀区域用橙色，其余用白色，换行位置和测量时完全一致
                pr = QRect(row["text_left"] - 2, row["text_top"] - 2, row["prefix_w"] + 3, ls + 2)
                p.save()
                p.setClipRegion(QRegion(rect.adjusted(-3, -3, 3, 3)).subtracted(QRegion(pr)))
                p.setPen(color(FG, alpha))
                p.drawText(rect, flags, row["text"])
                p.restore()
                p.save()
                p.setClipRect(pr)
                p.setPen(color(REMIND_FG, alpha))
                p.drawText(rect, flags, row["text"])
                p.restore()
            else:
                p.setPen(color(FG, alpha))
                p.drawText(rect, flags, row["text"])
            # 删除线
            prog = max(0.0, min(1.0, st["p"])) if st else 0.0
            if prog > 0:
                pen = QPen(color(STRIKE, alpha), 2)
                pen.setCapStyle(Qt.PenCapStyle.RoundCap)
                p.setPen(pen)
                x0 = row["text_left"] - 2
                span = row["ink_w"] + 4
                n = max(1, round(row["text_h"] / ls))
                for i in range(n):
                    ly = row["text_top"] + ls * (i + 0.55)
                    p.drawLine(int(x0), int(ly), int(x0 + span * prog), int(ly))

    # 划动
    def mousePressEvent(self, e):
        if e.button() != Qt.MouseButton.LeftButton:
            e.ignore()
            return
        row = self.row_at(e.position().y())
        if row is None:
            return
        st = self.anim.get(row["id"])
        if st and st["kind"] == "fade":
            return
        prog = st["p"] if st else 0.0     # 正在缩回时又按住，接着划
        self.anim[row["id"]] = {"kind": "swipe", "p": prog, "fade": 0.0}
        self.swipe = {"id": row["id"], "x0": e.position().x() - prog * row["need"], "need": row["need"]}
        self.update()

    def mouseMoveEvent(self, e):
        if not self.swipe:
            return
        st = self.anim.get(self.swipe["id"])
        if st is None:
            self.swipe = None
            return
        st["p"] = max(0.0, min(1.0, (e.position().x() - self.swipe["x0"]) / self.swipe["need"]))
        self.update()

    def mouseReleaseEvent(self, e):
        if not self.swipe or e.button() != Qt.MouseButton.LeftButton:
            return
        tid = self.swipe["id"]
        self.swipe = None
        st = self.anim.get(tid)
        if st is None:
            return
        now = time.monotonic()
        if st["p"] >= 1.0:
            # 完成时间按松开鼠标的这一刻记录
            st.update(kind="fade", t0=now, done_at=now_text())
        elif st["p"] > 0:
            st.update(kind="retract", t0=now, p0=st["p"])
        else:
            del self.anim[tid]
        if not self.timer.isActive():
            self.timer.start()
        self.update()

    def step(self):
        now = time.monotonic()
        finished = []
        for tid, st in list(self.anim.items()):
            if st["kind"] == "fade":
                st["fade"] = min(1.0, (now - st["t0"]) / FADE_SEC)
                if st["fade"] >= 1.0:
                    finished.append((tid, st["done_at"]))
            elif st["kind"] == "retract":
                st["p"] = st["p0"] * (1 - (now - st["t0"]) / RETRACT_SEC)
                if st["p"] <= 0:
                    del self.anim[tid]
        if not any(s["kind"] in ("fade", "retract") for s in self.anim.values()):
            self.timer.stop()
        self.update()
        for tid, when in finished:
            self.anim.pop(tid, None)
            self.completed.emit(tid, when)

    def settle(self):
        """立即结束所有动画：正在淡出的直接算完成，其余复原。"""
        self.swipe = None
        self.timer.stop()
        done = [(tid, st["done_at"]) for tid, st in self.anim.items() if st["kind"] == "fade"]
        self.anim.clear()
        for tid, when in done:
            self.completed.emit(tid, when)
        self.update()


# ---------------------------------------------------------------- 总览展开/收起按钮

class ArrowButton(QPushButton):
    """拖动条上的双箭头：朝上 = 点击展开提醒总览；展开后朝下 = 点击收起。"""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setCheckable(True)
        self.setFixedSize(34, BAR_HEIGHT)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.setAttribute(Qt.WidgetAttribute.WA_Hover)
        self.setStyleSheet("QPushButton{background:transparent;border:none;}")
        self.toggled.connect(self.update_tip)
        self.update_tip(False)

    def update_tip(self, on):
        self.setToolTip("收起提醒总览" if on else "展开提醒总览")
        self.update()

    def paintEvent(self, e):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        if self.isChecked() or self.underMouse():
            p.fillRect(self.rect(), QColor(BTN_HOVER))
        pen = QPen(QColor(FG), 1.6)
        pen.setCapStyle(Qt.PenCapStyle.RoundCap)
        pen.setJoinStyle(Qt.PenJoinStyle.RoundJoin)
        p.setPen(pen)
        cx, cy = self.width() / 2, self.height() / 2
        s = 1 if self.isChecked() else -1      # 展开后朝下，收起时朝上
        for k in (-2.5, 2.5):
            y = cy + k
            p.drawPolyline([QPointF(cx - 4.5, y - s * 2.2), QPointF(cx, y + s * 2.2),
                            QPointF(cx + 4.5, y - s * 2.2)])


# ---------------------------------------------------------------- 编辑模式

LINE_EDIT_STYLE = (f"QLineEdit{{background:{ENTRY_BG};color:{FG};border:1px solid {ENTRY_BG};"
                   f"padding:3px 4px;selection-background-color:{ACCENT};}}"
                   f"QLineEdit:focus{{border:1px solid {ACCENT};}}")


class EditPanel(QWidget):
    saveRequested = Signal()
    cancelRequested = Signal()
    contentChanged = Signal()

    def __init__(self, tasks, parent=None):
        super().__init__(parent)
        self.setFixedWidth(WIDTH)
        font = QFont(FONT_UI, 11)
        self.font_task = font
        lay = QVBoxLayout(self)
        lay.setContentsMargins(10, 8, 10, 4)
        lay.setSpacing(6)
        self.rows_layout = QVBoxLayout()
        self.rows_layout.setSpacing(6)
        lay.addLayout(self.rows_layout)
        self.rows = []
        for t in tasks:
            self.add_row(t["id"], t["text"])

        self.new_edit = QLineEdit()
        self.new_edit.setFont(font)
        self.new_edit.setPlaceholderText("输入新待办，回车添加")
        self.new_edit.setStyleSheet(LINE_EDIT_STYLE)
        self.new_edit.returnPressed.connect(self.add_from_new)
        lay.addWidget(self.new_edit)

        hint = QLabel("回车添加 · ✓ 保存 · Esc 取消")
        hint.setFont(QFont(FONT_UI, 9))
        hint.setStyleSheet(f"color:{FG_DIM};background:transparent;")
        hint.setAlignment(Qt.AlignmentFlag.AlignCenter)
        lay.addWidget(hint)

    def add_row(self, tid, text):
        box = QWidget()
        h = QHBoxLayout(box)
        h.setContentsMargins(0, 0, 0, 0)
        h.setSpacing(6)
        edit = QLineEdit(text)
        edit.setFont(self.font_task)
        edit.setStyleSheet(LINE_EDIT_STYLE)
        delete = QPushButton("删除")
        delete.setFont(QFont(FONT_UI, 9))
        delete.setCursor(Qt.CursorShape.PointingHandCursor)
        delete.setStyleSheet(f"QPushButton{{color:{FG_DIM};background:transparent;border:none;padding:0 2px;}}"
                             f"QPushButton:hover{{color:{STRIKE};}}")
        h.addWidget(edit, 1)
        h.addWidget(delete)
        row = {"id": tid, "box": box, "edit": edit}
        delete.clicked.connect(lambda: self.delete_row(row))
        edit.returnPressed.connect(lambda: self.focus_next(row))
        self.rows_layout.addWidget(box)
        box.show()  # 立即标记为显示，否则计算高度时会漏算这一行
        self.rows.append(row)

    def delete_row(self, row):
        self.rows.remove(row)
        row["box"].setParent(None)
        row["box"].deleteLater()
        self.contentChanged.emit()

    def focus_next(self, row):
        i = self.rows.index(row)
        (self.rows[i + 1]["edit"] if i + 1 < len(self.rows) else self.new_edit).setFocus()

    def add_from_new(self):
        text = self.new_edit.text().strip()
        if text:
            self.add_row(None, text)
            self.new_edit.clear()
            self.contentChanged.emit()

    def collect(self):
        result = [(r["id"], r["edit"].text().strip()) for r in self.rows]
        pending = self.new_edit.text().strip()
        if pending:
            result.append((None, pending))
        return [(tid, text) for tid, text in result if text]

    def keyPressEvent(self, e):
        if e.key() == Qt.Key.Key_Escape:
            self.cancelRequested.emit()
        else:
            super().keyPressEvent(e)


# ---------------------------------------------------------------- 拖动条

class DragBar(QFrame):
    dragFinished = Signal()

    def __init__(self, window):
        super().__init__(window)
        self.window_ = window
        self.offset = None
        self.setObjectName("bar")
        self.setFixedHeight(BAR_HEIGHT)
        self.setCursor(Qt.CursorShape.SizeAllCursor)

    def mousePressEvent(self, e):
        if e.button() == Qt.MouseButton.LeftButton:
            self.offset = e.globalPosition().toPoint() - self.window_.pos()
        else:
            e.ignore()

    def mouseMoveEvent(self, e):
        if self.offset is not None:
            target = e.globalPosition().toPoint() - self.offset
            w = self.window_
            x, y = w.clamp_to_screen(target.x(), target.y(), w.width(), w.height())
            w.move(x, y)

    def mouseReleaseEvent(self, e):
        if self.offset is not None and e.button() == Qt.MouseButton.LeftButton:
            self.offset = None
            self.dragFinished.emit()


# ---------------------------------------------------------------- 折叠按钮

class FoldButton(QPushButton):
    """拖动条上朝右的箭头：点击后备忘录折叠到屏幕右边缘，只留时间条。"""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.setFixedSize(34, BAR_HEIGHT)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.setAttribute(Qt.WidgetAttribute.WA_Hover)
        self.setStyleSheet("QPushButton{background:transparent;border:none;}")
        self.setToolTip("折叠到右边，只显示时间")

    def paintEvent(self, e):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        if self.underMouse() or self.isDown():
            p.fillRect(self.rect(), QColor(BTN_HOVER))
        pen = QPen(QColor(FG), 1.6)   # 和提醒总览的双箭头一样粗
        pen.setCapStyle(Qt.PenCapStyle.RoundCap)
        pen.setJoinStyle(Qt.PenJoinStyle.RoundJoin)
        p.setPen(pen)
        cx, cy = self.width() / 2, self.height() / 2
        p.drawPolyline([QPointF(cx - 2.2, cy - 4.5), QPointF(cx + 2.2, cy),
                        QPointF(cx - 2.2, cy + 4.5)])


DRAG_THRESHOLD = 4   # 时间条：按下后上下移动超过这么多像素才算拖动，否则算点击


# ---------------------------------------------------------------- 折叠后的时间条

class FoldBar(QWidget):
    """折叠后贴在屏幕右边缘的小时间条。左边把手：‹ 和待办条数（有到期提醒时变橙色）；
    右边：上面一行小字日期，下面是时间（UTC-5 时变橙色）。单击展开；按住可以上下拖动换高度。"""
    clicked = Signal()
    dragFinished = Signal()
    menuRequested = Signal(QPoint)

    def __init__(self):
        super().__init__(None, Qt.WindowType.FramelessWindowHint | Qt.WindowType.Tool |
                         Qt.WindowType.NoDropShadowWindowHint | Qt.WindowType.WindowStaysOnTopHint |
                         Qt.WindowType.WindowDoesNotAcceptFocus)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setAttribute(Qt.WidgetAttribute.WA_ShowWithoutActivating)
        self.setWindowTitle("桌面备忘录（已折叠）")
        self.setFixedSize(FOLD_W, FOLD_H)
        self.setCursor(Qt.CursorShape.PointingHandCursor)
        self.setToolTip("展开备忘录")
        self.time_text = ""
        self.date_text = ""
        self.us = False
        self.count = 0
        self.remind = False
        self.hover = False
        self.press = None
        self.y0 = 0
        self.dragging = False
        self.font_time = QFont("Segoe UI", 16)
        self.font_time.setBold(True)
        self.font_num = QFont("Segoe UI")
        self.font_num.setPixelSize(10)
        self.font_num.setBold(True)
        self.font_date = QFont("Segoe UI", 13)   # 比时间小一号，同色加粗
        self.font_date.setBold(True)

    def set_time(self, text, us, date_text=None):
        if date_text is None:
            date_text = self.date_text
        if text != self.time_text or us != self.us or date_text != self.date_text:
            self.time_text, self.us, self.date_text = text, us, date_text
            self.update()

    def set_status(self, count, remind):
        if count != self.count or remind != self.remind:
            self.count, self.remind = count, remind
            self.update()

    def paintEvent(self, e):
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        w, h, hw = self.width(), self.height(), FOLD_HANDLE_W
        # 左边圆角、右边贴屏幕边缘不圆
        path = QPainterPath()
        path.addRoundedRect(QRectF(0, 0, w + FOLD_RADIUS, h), FOLD_RADIUS, FOLD_RADIUS)
        p.setClipPath(path)
        if self.remind:
            handle_bg, handle_fg = (FOLD_REMIND_HOVER if self.hover else REMIND), "#ffffff"
        else:
            handle_bg, handle_fg = (BTN_HOVER if self.hover else BAR_BG), FG
        p.fillRect(QRect(0, 0, hw, h), QColor(handle_bg))
        p.fillRect(QRect(hw, 0, w - hw, h), QColor(FOLD_HOVER_BG if self.hover else TIME_BG))
        # 把手：朝左的小箭头，下面是待办条数
        pen = QPen(QColor(handle_fg), 1.6)
        pen.setCapStyle(Qt.PenCapStyle.RoundCap)
        pen.setJoinStyle(Qt.PenJoinStyle.RoundJoin)
        p.setPen(pen)
        cx = hw / 2
        cy = h / 2 - 6 if self.count else h / 2
        p.drawPolyline([QPointF(cx + 2, cy - 4), QPointF(cx - 2, cy), QPointF(cx + 2, cy + 4)])
        if self.count:
            p.setFont(self.font_num)
            p.drawText(QRectF(0, h / 2 + 1, hw, h / 2 - 1), Qt.AlignmentFlag.AlignHCenter | Qt.AlignmentFlag.AlignTop,
                       "99+" if self.count > 99 else str(self.count))
        # 日期（上面一行小字）
        dh = FOLD_DATE_H
        p.setFont(self.font_date)
        p.setPen(QColor(TZ_ACCENT if self.us else FG))
        p.drawText(QRect(hw, 3, w - hw, dh), Qt.AlignmentFlag.AlignHCenter | Qt.AlignmentFlag.AlignBottom,
                   self.date_text)
        # 时间
        p.setFont(self.font_time)
        p.setPen(QColor(TZ_ACCENT if self.us else FG))
        p.drawText(QRect(hw, dh, w - hw, h - dh - 2), Qt.AlignmentFlag.AlignHCenter | Qt.AlignmentFlag.AlignTop,
                   self.time_text)

    def enterEvent(self, e):
        self.hover = True
        self.update()

    def leaveEvent(self, e):
        self.hover = False
        self.update()

    def mousePressEvent(self, e):
        if e.button() != Qt.MouseButton.LeftButton:
            e.ignore()
            return
        self.press = e.globalPosition().toPoint()
        self.y0 = self.y()
        self.dragging = False

    def mouseMoveEvent(self, e):
        if self.press is None:
            return
        dy = e.globalPosition().toPoint().y() - self.press.y()
        if not self.dragging and abs(dy) < DRAG_THRESHOLD:
            return
        self.dragging = True
        self.setCursor(Qt.CursorShape.SizeVerCursor)
        screen = self.screen() or QGuiApplication.primaryScreen()
        a = screen.availableGeometry()
        self.move(self.x(), max(a.y(), min(self.y0 + dy, a.y() + a.height() - self.height())))

    def mouseReleaseEvent(self, e):
        if self.press is None or e.button() != Qt.MouseButton.LeftButton:
            return
        self.press = None
        if self.dragging:
            self.dragging = False
            self.setCursor(Qt.CursorShape.PointingHandCursor)
            self.dragFinished.emit()
        elif self.rect().contains(e.position().toPoint()):
            self.clicked.emit()

    def contextMenuEvent(self, e):
        self.menuRequested.emit(e.globalPos())


class TimeBox(QFrame):
    """时间区：右上角浮着一个时区切换按钮（不占布局，不改变窗口高度）。"""

    def __init__(self, parent=None):
        super().__init__(parent)
        self.corner = None       # 右上角：UTC-5 按钮
        self.left_corner = None  # 左上角："提醒 N"
        self.anchor = None   # 按钮与这个控件（日期行）垂直居中对齐

    def place_corner(self):
        for b, right in ((self.corner, True), (self.left_corner, False)):
            if b is None:
                continue
            b.adjustSize()
            y = 6
            if self.anchor is not None:
                y = self.anchor.y() + (self.anchor.height() - b.height()) // 2
            b.move(self.width() - b.width() - 8 if right else 8, max(2, y))
            b.raise_()

    def resizeEvent(self, e):
        super().resizeEvent(e)
        self.place_corner()


class ClickLabel(QLabel):
    """能点的文字标签（日期行点击打开日历）。"""
    clicked = Signal()

    def mousePressEvent(self, e):
        if e.button() == Qt.MouseButton.LeftButton:
            self.clicked.emit()
            e.accept()
        else:
            e.ignore()


def make_scroll(widget):
    s = QScrollArea()
    s.setWidget(widget)
    s.setWidgetResizable(False)
    s.setFrameShape(QFrame.Shape.NoFrame)
    s.setHorizontalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
    s.setVerticalScrollBarPolicy(Qt.ScrollBarPolicy.ScrollBarAlwaysOff)
    s.setStyleSheet("QScrollArea{background:transparent;border:none;}")
    s.viewport().setAutoFillBackground(False)
    widget.setAutoFillBackground(False)
    return s


# ---------------------------------------------------------------- 主窗口

class MemoWindow(QWidget):
    def __init__(self):
        super().__init__(None, Qt.WindowType.FramelessWindowHint | Qt.WindowType.Tool |
                         Qt.WindowType.NoDropShadowWindowHint)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setWindowTitle("桌面备忘录（演示）" if DEMO else "桌面备忘录")

        data = load_data()
        self.next_id = 1
        self.tasks = []
        for t in data.get("tasks", []):
            text = str(t.get("text", "")).strip() if isinstance(t, dict) else ""
            if text:
                self.tasks.append({"id": self.alloc_id(), "text": text})
        if isinstance(data.get("done"), list):
            self.done = [{"text": str(d.get("text", "")), "time": str(d.get("time", ""))}
                         for d in data["done"] if isinstance(d, dict) and str(d.get("text", "")).strip()]
        else:
            self.done = migrate_done_log()
        self.reminders = []
        for r in data.get("reminders") or []:
            if not isinstance(r, dict):
                continue
            text = str(r.get("text", "")).strip()
            d = parse_date(r.get("date", ""))
            if not text or d is None:
                continue
            self.reminders.append({
                "id": self.alloc_id(), "date": d.isoformat(),
                "time": parse_time(r.get("time", "")) or "", "text": text,
                "done": bool(r.get("done")), "done_at": str(r.get("done_at", "") or ""),
                "notified": bool(r.get("notified"))})
        self.today_cn = datetime.now(TZ_CN).date()
        self.popups = []
        self.alpha = float(data.get("alpha", 0.88))
        # 始终在最上面：每 0.5 秒看一次有没有被别的程序的窗口盖住，盖住了就提回来
        self.top_timer = QTimer(self)
        self.top_timer.setInterval(500)
        self.top_timer.timeout.connect(self.keep_on_top)
        self.top_timer.start()
        self.pos_x = data.get("x")
        self.pos_bottom = data.get("bottom")
        # 折叠状态：折叠后只在屏幕右边缘留一个时间条；fold_y 是时间条顶边的屏幕坐标
        self.folded = bool(data.get("folded", False))
        fy = data.get("fold_y")
        self.fold_y = int(fy) if isinstance(fy, (int, float)) else None
        self.sliding = False
        self._anim = None
        self.undo_stack = []
        self.mode = "view"
        self.edit_panel = None
        self.edit_scroll = None

        self.setWindowFlag(Qt.WindowType.WindowStaysOnTopHint, True)
        self.setWindowOpacity(self.alpha)

        root = QVBoxLayout(self)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(0)

        self.panel = QFrame()
        self.panel.setObjectName("panel")
        self.panel.setFixedWidth(WIDTH)
        root.addWidget(self.panel)
        pl = QVBoxLayout(self.panel)
        pl.setContentsMargins(0, 0, 0, 0)
        pl.setSpacing(0)

        # 拖动条
        self.bar = DragBar(self)
        self.bar.dragFinished.connect(self.on_drag_finished)
        bl = QHBoxLayout(self.bar)
        bl.setContentsMargins(12, 0, 0, 0)
        bl.setSpacing(6)
        self.title = QLabel("待办事项")
        self.title.setFont(QFont(FONT_UI, 9))
        self.title.setStyleSheet(f"color:{FG_DIM};background:transparent;")
        self.title.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
        bl.addWidget(self.title)
        bl.addStretch(1)
        self.btn_fold = FoldButton()
        self.btn_fold.clicked.connect(self.collapse)
        bl.addWidget(self.btn_fold)
        self.btn_ov = ArrowButton()
        self.btn_ov.toggled.connect(self.toggle_overview)
        self.btn_edit = self.make_button("✎", BTN_HOVER, self.toggle_edit)
        self.btn_close = self.make_button("✕", CLOSE_HOVER, self.confirm_exit)
        bl.addWidget(self.btn_ov)
        bl.addWidget(self.btn_edit)
        bl.addWidget(self.btn_close)
        pl.addWidget(self.bar)

        # 待办区
        self.task_list = TaskList()
        self.task_list.completed.connect(self.complete_task)
        self.view_scroll = make_scroll(self.task_list)
        self.list_holder = QVBoxLayout()
        self.list_holder.setContentsMargins(0, 0, 0, 0)
        self.list_holder.addWidget(self.view_scroll)
        pl.addLayout(self.list_holder)

        # 提醒总览（默认收起，点拖动条上的箭头展开）
        self.ov_box = QFrame()
        self.ov_box.setObjectName("ovbox")
        ol = QVBoxLayout(self.ov_box)
        ol.setContentsMargins(0, 6, 0, 6)
        ol.setSpacing(2)
        self.ov_title = QLabel()
        self.ov_title.setFont(QFont(FONT_UI, 9))
        self.ov_title.setStyleSheet("color:#b4b7bf;background:transparent;padding-left:14px;")
        ol.addWidget(self.ov_title)
        self.ov_list = OverviewList(WIDTH)
        self.ov_list.clicked.connect(self.on_overview_click)
        self.ov_list.doubleClicked.connect(self.on_overview_double_click)
        self.ov_list.deleteRequested.connect(self.delete_reminder)
        self.ov_scroll = make_scroll(self.ov_list)
        ol.addWidget(self.ov_scroll)
        ov_hint = QLabel("单击跳到日历 · 双击修改 · 右键删除")
        ov_hint.setFont(QFont(FONT_UI, 8))
        ov_hint.setStyleSheet(f"color:{FG_DIM};background:transparent;padding-left:14px;")
        ol.addWidget(ov_hint)
        self.ov_box.hide()
        pl.addWidget(self.ov_box)

        sep = QFrame()
        sep.setObjectName("sep")
        sep.setFixedHeight(1)
        pl.addWidget(sep)

        # 时间区
        tbox = TimeBox()
        tbox.setObjectName("timebox")
        tl = QVBoxLayout(tbox)
        tl.setContentsMargins(0, 12, 0, 12)
        tl.setSpacing(0)
        self.lbl_date = ClickLabel()
        self.lbl_date.setFont(QFont(FONT_UI, 13))
        self.lbl_date.setStyleSheet(f"QLabel{{color:{FG_DIM};background:transparent;}}"
                                    f"QLabel:hover{{color:{FG};}}")
        self.lbl_date.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_date.setAttribute(Qt.WidgetAttribute.WA_Hover)  # 让 :hover 变色生效
        self.lbl_date.setCursor(Qt.CursorShape.PointingHandCursor)
        self.lbl_date.setToolTip("查看日历")
        self.lbl_date.clicked.connect(self.toggle_calendar)
        time_font = QFont("Segoe UI", 32)
        time_font.setBold(True)
        self.lbl_time = QLabel()
        self.lbl_time.setFont(time_font)
        self.lbl_time.setStyleSheet(f"color:{FG};background:transparent;")
        self.lbl_time.setAlignment(Qt.AlignmentFlag.AlignCenter)
        # 只占文字宽度，避免点日期两侧的空白也弹出日历
        tl.addWidget(self.lbl_date, 0, Qt.AlignmentFlag.AlignHCenter)
        tl.addWidget(self.lbl_time)
        pl.addWidget(tbox)

        # 右上角时区切换：按下 = 显示 UTC-5，再点回到北京时间
        self.btn_tz = QPushButton(SECOND_TZ_LABEL, tbox)
        self.btn_tz.setFont(QFont(FONT_UI, 8))
        self.btn_tz.setCheckable(True)
        self.btn_tz.setFixedHeight(18)
        self.btn_tz.setCursor(Qt.CursorShape.PointingHandCursor)
        self.btn_tz.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.btn_tz.setToolTip(f"切换到 {SECOND_TZ_LABEL}")
        self.btn_tz.setStyleSheet(
            f"QPushButton{{color:{FG_DIM};background:transparent;border:1px solid {SEP};"
            f"border-radius:4px;padding:0 5px;}}"
            f"QPushButton:hover{{background:{BTN_HOVER};color:{FG};}}"
            f"QPushButton:checked{{background:{TZ_ACCENT};border-color:{TZ_ACCENT};color:white;}}")
        self.btn_tz.toggled.connect(self.on_tz_toggled)
        # 左上角：有到期的日期提醒时显示"提醒 N"
        self.lbl_badge = QLabel(tbox)
        self.lbl_badge.setFont(QFont(FONT_UI, 8))
        self.lbl_badge.setFixedHeight(18)
        self.lbl_badge.setStyleSheet(f"color:white;background:{REMIND};border-radius:4px;padding:0 5px;")
        self.lbl_badge.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
        self.lbl_badge.hide()
        tbox.corner = self.btn_tz
        tbox.left_corner = self.lbl_badge
        tbox.anchor = self.lbl_date
        self.timebox = tbox

        self.setStyleSheet(
            f"#panel{{background:{BG};}}"
            f"#bar{{background:{BAR_BG};}}"
            f"#sep{{background:{SEP};}}"
            f"#ovbox{{background:{OV_BG};border-top:1px solid {SEP};}}"
            f"#timebox{{background:{TIME_BG};}}")

        # 日历小窗：固定按北京时间，不受 UTC-5 按钮影响
        self.calendar = CalendarPopup(lambda: datetime.now(TZ_CN).date(), self, self.reminders_on)
        # 双击日期时先让这次鼠标事件处理完，再打开编辑小窗
        self.calendar.editRequested.connect(
            lambda d: QTimer.singleShot(0, lambda: self.edit_day(d)))

        # 折叠后的时间条（独立的小窗口）
        self.fold = FoldBar()
        self.fold.setWindowOpacity(self.alpha)
        self.fold.clicked.connect(self.expand)
        self.fold.dragFinished.connect(self.on_fold_drag_finished)
        self.fold.menuRequested.connect(self.show_menu)

        self.clock = QTimer(self)
        self.clock.setSingleShot(True)
        self.clock.timeout.connect(self.tick)
        self.tick()

        self.refresh_all()
        if not isinstance(data.get("done"), list) and self.done:
            self.save()  # 迁移来的旧记录立即写入 tasks.json

    # ------------------------------------------------------------ 小工具
    def alloc_id(self):
        i = self.next_id
        self.next_id += 1
        return i

    def make_button(self, text, hover, slot):
        b = QPushButton(text)
        b.setFont(QFont("Segoe UI Symbol", 11))
        b.setFixedSize(34, BAR_HEIGHT)
        b.setCursor(Qt.CursorShape.PointingHandCursor)
        b.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        b.setStyleSheet(f"QPushButton{{color:{FG};background:transparent;border:none;}}"
                        f"QPushButton:hover{{background:{hover};}}")
        b.clicked.connect(slot)
        return b

    def save(self):
        data = {"tasks": [{"text": t["text"]} for t in self.tasks],
                "done": self.done,
                "reminders": [{k: r[k] for k in ("date", "time", "text", "done", "done_at", "notified")}
                              for r in sorted(self.reminders, key=sort_key)],
                "x": self.pos_x, "bottom": self.pos_bottom,
                "folded": self.folded, "fold_y": self.fold_y,
                "alpha": self.alpha}
        tmp = DATA_FILE.with_name(DATA_FILE.name + ".tmp")
        tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(tmp, DATA_FILE)

    def write_done_log(self, action, text, when=None):
        with open(DONE_LOG, "a", encoding="utf-8") as f:
            f.write(f"{when or now_text()}\t{action}\t{text}\n")

    # ------------------------------------------------------------ 时间
    def on_tz_toggled(self, us):
        self.lbl_time.setStyleSheet(f"color:{TZ_ACCENT if us else FG};background:transparent;")
        self.btn_tz.setToolTip("切回北京时间（UTC+8）" if us
                               else f"切换到 {SECOND_TZ_LABEL}")
        self.tick()

    def tick(self):
        us = self.btn_tz.isChecked()
        now = datetime.now(TZ_US if us else TZ_CN)
        self.lbl_date.setText(f"{now:%Y-%m-%d}  星期{WEEKDAYS[now.weekday()]}")
        self.lbl_time.setText(now.strftime("%H:%M:%S"))
        self.fold.set_time(now.strftime("%H:%M:%S"), us, f"{now:%m-%d} 周{WEEKDAYS[now.weekday()]}")
        if self.calendar.isVisible():
            self.calendar.refresh_today()
        # 提醒一律按北京时间：过了北京时间零点就刷新"今天"、"已过 N 天"等文字
        now_cn = datetime.now(TZ_CN)
        if now_cn.date() != self.today_cn:
            self.today_cn = now_cn.date()
            if hasattr(self, "task_list"):
                self.refresh_all()
        # 折叠时备忘录本体是隐藏的，提醒照样要按时弹出
        if self.isVisible() or self.fold.isVisible():
            self.check_alarms(now_cn)
        self.clock.start(1000 - now.microsecond // 1000 + 5)  # 对齐到下一个整秒

    # ------------------------------------------------------------ 日期提醒
    def reminders_on(self, day):
        iso = day.isoformat()
        return [r for r in self.reminders if r["date"] == iso]

    def due_reminders(self):
        return sorted((r for r in self.reminders if is_due(r, self.today_cn)), key=sort_key)

    def find_reminder(self, rid):
        for r in self.reminders:
            if r["id"] == rid:
                return r
        return None

    def check_alarms(self, now_cn):
        """设了时间的提醒：到了北京时间那一刻弹出一次（当天开机晚了也会补弹）。"""
        today, hm = now_cn.date().isoformat(), now_cn.strftime("%H:%M")
        fired = [r for r in self.reminders
                 if r["time"] and not r["done"] and not r["notified"]
                 and r["date"] == today and r["time"] <= hm]
        if not fired:
            return
        for r in sorted(fired, key=sort_key):
            r["notified"] = True
            self.show_popup(r)
        self.save()
        try:
            winsound.MessageBeep(winsound.MB_ICONASTERISK)
        except Exception:
            pass

    def show_popup(self, r):
        pop = ReminderPopup(r)
        pop.closed.connect(self.on_popup_closed)
        pop.adjustSize()
        # 折叠时以右边缘的时间条为准
        g = self.fold.geometry() if self.fold.isVisible() else self.geometry()
        a = self.screen_rect_for(g.center())
        x = g.x() - pop.width() - 10             # 优先放在备忘录（时间条）左边
        if x < a.x():
            x = g.x() + g.width() + 10
        y = g.y() + g.height() - pop.height()
        for other in self.popups:                # 多个提醒往上叠
            y = min(y, other.y() - pop.height() - 8)
        x = max(a.x(), min(x, a.x() + a.width() - pop.width()))
        y = max(a.y(), min(y, a.y() + a.height() - pop.height()))
        pop.move(x, y)
        pop.show()
        set_native_topmost(pop, True)
        self.popups.append(pop)

    def on_popup_closed(self, pop):
        if pop in self.popups:
            self.popups.remove(pop)
        pop.deleteLater()

    def edit_day(self, day):
        """编辑某一天的提醒（日历双击、总览双击都走这里）。"""
        cal = self.calendar
        cal.hold = True
        from_cal = cal.isVisible()
        # 从日历打开时以日历为父窗口：小窗关掉后焦点回到日历，日历不会被误关
        dlg = ReminderDialog(day, sorted(self.reminders_on(day), key=sort_key), cal if from_cal else self)
        dlg.adjustSize()
        g = cal.geometry() if from_cal else self.geometry()   # 盖在日历（或备忘录）上面居中
        x = g.x() + (g.width() - dlg.width()) // 2
        y = g.y() + (g.height() - dlg.height()) // 2
        a = self.screen_rect_for(QPoint(x + dlg.width() // 2, y + dlg.height() // 2))
        dlg.move(max(a.x(), min(x, a.x() + a.width() - dlg.width())),
                 max(a.y(), min(y, a.y() + a.height() - dlg.height())))
        try:
            ok = dlg.exec()
            if ok:
                self.apply_day_edit(day, dlg.rows())
        finally:
            dlg.deleteLater()
            if cal.isVisible():
                cal.render()
                cal.raise_()
                cal.activateWindow()
            # 小窗关闭引起的焦点切换处理完以后，再恢复"点外面就关日历"
            QTimer.singleShot(200, lambda: setattr(cal, "hold", False))

    def apply_day_edit(self, day, rows):
        iso = day.isoformat()
        existing = {r["id"]: r for r in self.reminders if r["date"] == iso}
        kept = [r for r in self.reminders if r["date"] != iso]
        now_cn = datetime.now(TZ_CN)
        for rid, text, tm in rows:
            r = existing.get(rid)
            if r is None:
                r = {"id": self.alloc_id(), "date": iso, "time": tm, "text": text,
                     "done": False, "done_at": "", "notified": False}
            else:
                if r["time"] != tm:
                    r["notified"] = False   # 改了时间就按新时间重新提醒
                r["text"], r["time"] = text, tm
            # 设的时间已经过去了（比如补记今天早上的事），就不再弹窗
            if tm and not r["notified"] and (iso, tm) <= (now_cn.date().isoformat(), now_cn.strftime("%H:%M")):
                r["notified"] = True
            kept.append(r)
        self.reminders = kept
        self.forget_missing_reminders()
        self.save()
        self.refresh_all()

    def delete_reminder(self, rid):
        r = self.find_reminder(rid)
        if r is None:
            return
        box = QMessageBox(QMessageBox.Icon.Question, "删除提醒",
                          f"删除 {r['date']} 的提醒：\n{r['text']}\n\n删除后无法恢复，确定吗？", parent=self)
        yes = box.addButton("删除", QMessageBox.ButtonRole.AcceptRole)
        no = box.addButton("取消", QMessageBox.ButtonRole.RejectRole)
        box.setDefaultButton(no)
        box.exec()
        if box.clickedButton() is not yes:
            return
        self.reminders = [x for x in self.reminders if x is not r]
        self.forget_missing_reminders()
        self.save()
        self.refresh_all()

    def forget_missing_reminders(self):
        """删掉的提醒不能再被"撤销上一次完成"恢复出来。"""
        alive = {id(r) for r in self.reminders}
        self.undo_stack = [u for u in self.undo_stack
                           if u["kind"] != "reminder" or id(u["rem"]) in alive]

    # ------------------------------------------------------------ 提醒总览
    def toggle_overview(self, on):
        self.ov_box.setVisible(on)
        if on:
            self.ov_scroll.verticalScrollBar().setValue(0)
        self.relayout()

    def refresh_overview(self):
        pending = [r for r in self.reminders if not r["done"]]
        self.ov_title.setText(f"提醒总览（{len(pending)} 条）")
        self.ov_list.set_reminders(pending, self.today_cn)

    def on_overview_click(self, rid):
        r = self.find_reminder(rid)
        d = parse_date(r["date"]) if r else None
        if d is not None:
            self.open_calendar(d.year, d.month)

    def on_overview_double_click(self, rid):
        r = self.find_reminder(rid)
        d = parse_date(r["date"]) if r else None
        if d is not None:
            self.edit_day(d)

    # ------------------------------------------------------------ 日历
    def toggle_calendar(self):
        cal = self.calendar
        if cal.isVisible():
            cal.hide()
            return
        # 日历开着时点日期行：外部点击监听可能已先把它关掉，这次点击就只关不开
        if time.monotonic() - cal.hidden_at < 0.3:
            return
        self.open_calendar()

    def open_calendar(self, year=None, month=None):
        cal = self.calendar
        if year is None:
            cal.go_home()  # 从日期行打开时，从本月开始
        else:
            cal.show_month(year, month)
        cal.adjustSize()  # 不跟主窗口的不透明度：日历固定不透明，避免背景透进来干扰
        w, h = cal.width(), cal.height()
        box_top = self.timebox.mapToGlobal(QPoint(0, 0)).y()
        a = self.screen_rect_for(QPoint(self.x() + self.width() // 2, box_top))
        x = self.x() + (self.width() - w) // 2
        y = box_top - h - 6                      # 优先放在时间区上方
        if y < a.y():                            # 上方放不下就放下方
            y = box_top + self.timebox.height() + 6
        x = max(a.x(), min(x, a.x() + a.width() - w))
        y = max(a.y(), min(y, a.y() + a.height() - h))
        cal.move(x, y)
        cal.show()
        cal.raise_()
        cal.activateWindow()

    # ------------------------------------------------------------ 位置与大小
    def screen_rect_for(self, point):
        screen = QGuiApplication.screenAt(point)
        if screen is None:  # 在所有屏幕之外时，取最近的那块
            def dist(s):
                g = s.availableGeometry()
                dx = max(g.left() - point.x(), 0, point.x() - g.right())
                dy = max(g.top() - point.y(), 0, point.y() - g.bottom())
                return dx * dx + dy * dy
            screen = min(QGuiApplication.screens(), key=dist)
        return screen.availableGeometry()

    def clamp_to_screen(self, x, y, w, h):
        """限制在所在显示器的可用区域内（不超出屏幕、不压任务栏）。"""
        a = self.screen_rect_for(QPoint(x + w // 2, y + h // 2))
        x = max(a.x(), min(x, a.x() + a.width() - w))
        y = max(a.y(), min(y, a.y() + a.height() - h))
        return x, y

    def relayout(self):
        tl = self.task_list
        ov = self.ov_list
        self.ov_scroll.setFixedHeight(min(ov.height(), ov.max_height()))
        if self.mode == "view":
            self.view_scroll.setFixedHeight(min(tl.height(), tl.max_height()))
        else:
            # 先让样式表生效，否则新输入框的高度会按无样式计算，导致被压扁
            self.edit_panel.ensurePolished()
            self.edit_panel.layout().invalidate()
            self.edit_panel.layout().activate()
            h = self.edit_panel.layout().sizeHint().height()
            self.edit_panel.setFixedHeight(h)
            self.edit_scroll.setFixedHeight(min(h, tl.max_height()))
        # 强制各层布局重新计算，否则会拿到变化前的旧高度
        for lay in (self.panel.layout(), self.layout()):
            lay.invalidate()
            lay.activate()
        w, h = WIDTH, self.layout().sizeHint().height()
        if self.pos_x is None or self.pos_bottom is None:
            a = QGuiApplication.primaryScreen().availableGeometry()
            self.pos_x = a.x() + a.width() - w - 16
            self.pos_bottom = a.y() + a.height() - 16
        x, y = self.clamp_to_screen(int(self.pos_x), int(self.pos_bottom) - h, w, h)
        self.setFixedSize(w, h)
        self.move(x, y)

    def on_drag_finished(self):
        self.pos_x = self.x()
        self.pos_bottom = self.y() + self.height()
        self.save()

    # ------------------------------------------------------------ 折叠 / 展开
    def start(self):
        """启动时按上次的状态显示：折叠着就只显示右边缘的时间条。"""
        if self.folded:
            self.show_fold(animate=False)
        else:
            self.show()
            set_native_topmost(self, True)

    def slide(self, widget, end, ms, curve, done=None):
        """把窗口在 ms 毫秒内滑到 end，结束后调用 done。"""
        self.sliding = True
        anim = QPropertyAnimation(widget, b"pos", self)
        anim.setDuration(ms)
        anim.setStartValue(widget.pos())
        anim.setEndValue(end)
        anim.setEasingCurve(curve)

        def finished():
            self.sliding = False
            self._anim = None
            if done is not None:
                done()
        anim.finished.connect(finished)
        self._anim = anim
        anim.start(QPropertyAnimation.DeletionPolicy.DeleteWhenStopped)

    def bar_offset(self):
        """拖动条中心离备忘录窗口顶边的距离。"""
        return self.bar.mapTo(self, QPoint(0, 0)).y() + self.bar.height() // 2

    def default_fold_y(self):
        """时间条和拖动条（"待办事项"那一条）垂直居中对齐。"""
        return self.y() + self.bar_offset() - FOLD_H // 2

    def fold_target(self):
        """时间条贴边后的位置：所在屏幕的右边缘，高度不超出屏幕。"""
        if self.fold_y is None:
            self.fold_y = self.default_fold_y()
        a = self.screen_rect_for(QPoint(int(self.pos_x) + WIDTH // 2, int(self.fold_y) + FOLD_H // 2))
        y = max(a.y(), min(int(self.fold_y), a.y() + a.height() - FOLD_H))
        return a, QPoint(a.x() + a.width() - FOLD_W, y)

    def show_fold(self, animate):
        a, end = self.fold_target()
        self.fold.move(QPoint(a.x() + a.width(), end.y()) if animate else end)
        self.fold.show()
        set_native_topmost(self.fold, True)
        if animate:
            self.slide(self.fold, end, FOLD_BAR_MS, QEasingCurve.Type.OutCubic)

    def collapse(self):
        if self.folded or self.sliding:
            return
        if self.mode == "view":
            self.task_list.settle()   # 正在淡出的直接算完成
        self.calendar.hide()
        self.folded = True
        self.fold_y = self.default_fold_y()
        self.save()
        a = self.screen_rect_for(self.geometry().center())
        self.slide(self, QPoint(a.x() + a.width(), self.y()), FOLD_OUT_MS,
                   QEasingCurve.Type.InCubic, self.after_collapse)

    def after_collapse(self):
        self.hide()
        # 隐藏后放回原位（退出确认等对话框以这里为准居中）；等这一轮事件处理完再挪，
        # 否则滑动动画最后一帧的位置会把它盖回去
        QTimer.singleShot(0, lambda: self.folded and self.relayout())
        self.show_fold(animate=True)

    def expand(self):
        if not self.folded or self.sliding:
            return
        self.slide(self.fold, QPoint(self.fold.x() + FOLD_W, self.fold.y()), FOLD_BAR_MS,
                   QEasingCurve.Type.InCubic, self.after_fold_hidden)

    def after_fold_hidden(self):
        self.fold.hide()
        self.folded = False
        # 展开后拖动条落在时间条所在的高度（时间条被上下拖过，备忘录就跟着换高度）；
        # 放不下时 relayout 会往上挪，不超出屏幕、不压任务栏
        self.relayout()
        top = self.fold.y() + FOLD_H // 2 - self.bar_offset()
        self.pos_bottom = top + self.height()
        self.relayout()
        self.pos_bottom = self.y() + self.height()
        self.save()
        end = self.pos()
        a = self.screen_rect_for(self.geometry().center())
        self.move(a.x() + a.width(), end.y())
        self.show()
        set_native_topmost(self, True)
        self.slide(self, end, FOLD_OUT_MS, QEasingCurve.Type.OutCubic)

    def on_fold_drag_finished(self):
        self.fold_y = self.fold.y()
        self.save()

    def wheelEvent(self, e):
        scroll = self.edit_scroll if self.mode == "edit" else self.view_scroll
        if self.ov_box.isVisible():   # 鼠标在提醒总览上时滚动总览
            vp = self.ov_scroll.viewport()
            if vp.rect().contains(vp.mapFromGlobal(e.globalPosition().toPoint())):
                scroll = self.ov_scroll
        if scroll is not None:
            bar = scroll.verticalScrollBar()
            bar.setValue(bar.value() - int(e.angleDelta().y() / 120 * self.task_list.fm.lineSpacing() * 2))

    # ------------------------------------------------------------ 完成 / 撤销
    def display_items(self):
        """待办区显示的内容：到期的日期提醒在最上面，后面是普通待办。"""
        items = [{"id": r["id"], "text": r["text"], "prefix": due_label(r, self.today_cn),
                  "reminder": True} for r in self.due_reminders()]
        return items + self.tasks

    def refresh_badge(self):
        n = len(self.due_reminders())
        self.fold.set_status(n + len(self.tasks), n > 0)
        self.lbl_badge.setText(f"提醒 {n}")
        self.lbl_badge.setVisible(n > 0)
        if n:
            self.lbl_date.setStyleSheet(f"QLabel{{color:{REMIND};background:transparent;}}"
                                        f"QLabel:hover{{color:{REMIND_FG};}}")
        else:
            self.lbl_date.setStyleSheet(f"QLabel{{color:{FG_DIM};background:transparent;}}"
                                        f"QLabel:hover{{color:{FG};}}")
        self.timebox.place_corner()

    def refresh_all(self):
        self.task_list.set_tasks(self.display_items())
        self.refresh_overview()
        self.refresh_badge()
        if self.calendar.isVisible():
            self.calendar.render()
        self.relayout()

    def complete_task(self, tid, when):
        for i, t in enumerate(self.tasks):
            if t["id"] == tid:
                self.tasks.pop(i)
                entry = {"text": t["text"], "time": when}
                self.done.append(entry)
                self.undo_stack.append({"kind": "task", "task": t, "index": i, "entry": entry})
                self.write_done_log("完成", t["text"], when)
                break
        else:
            r = self.find_reminder(tid)
            if r is not None and not r["done"]:
                r["done"], r["done_at"] = True, when
                text = f"{r['text']}（提醒 {r['date']}）"
                entry = {"text": text, "time": when}
                self.done.append(entry)
                self.undo_stack.append({"kind": "reminder", "rem": r, "entry": entry})
                self.write_done_log("完成", text, when)
        del self.undo_stack[:-UNDO_LIMIT]
        self.save()
        self.refresh_all()

    def undo(self):
        if not self.undo_stack or self.mode == "edit":
            return
        u = self.undo_stack.pop()
        entry = u["entry"]
        if u["kind"] == "task":
            self.tasks.insert(min(u["index"], len(self.tasks)), u["task"])
        else:
            u["rem"]["done"], u["rem"]["done_at"] = False, ""
        for i in range(len(self.done) - 1, -1, -1):
            if self.done[i] is entry:
                self.done.pop(i)
                break
        self.write_done_log("撤销完成", entry["text"])
        self.save()
        self.refresh_all()

    # ------------------------------------------------------------ 编辑模式
    def toggle_edit(self):
        if self.mode == "edit":
            self.save_edit()
        else:  # 待办视图或已完成视图都进入编辑
            self.enter_edit()

    def enter_edit(self):
        self.task_list.settle()
        self.mode = "edit"
        self.btn_edit.setText("✓")
        self.view_scroll.hide()
        self.edit_panel = EditPanel(self.tasks)
        self.edit_panel.saveRequested.connect(self.save_edit)
        self.edit_panel.cancelRequested.connect(self.exit_edit)
        self.edit_panel.contentChanged.connect(self.on_edit_changed)
        self.edit_scroll = make_scroll(self.edit_panel)
        self.list_holder.addWidget(self.edit_scroll)
        # 立即标记为显示：否则算高度时会漏掉编辑区，之后窗口只能向下撑大，
        # 时间区会被推到任务栏下面
        self.edit_scroll.show()
        self.relayout()
        self.edit_scroll.verticalScrollBar().setValue(self.edit_scroll.verticalScrollBar().maximum())
        self.activateWindow()
        self.edit_panel.new_edit.setFocus()

    def on_edit_changed(self):
        self.relayout()
        bar = self.edit_scroll.verticalScrollBar()
        QTimer.singleShot(0, lambda: bar.setValue(bar.maximum()))

    def save_edit(self):
        old_ids = {t["id"] for t in self.tasks}
        self.tasks = [{"id": tid if tid in old_ids else self.alloc_id(), "text": text}
                      for tid, text in self.edit_panel.collect()]
        self.save()
        self.exit_edit()

    def exit_edit(self):
        self.edit_scroll.hide()
        self.list_holder.removeWidget(self.edit_scroll)
        self.edit_scroll.deleteLater()
        self.edit_scroll = self.edit_panel = None
        self.mode = "view"
        self.btn_edit.setText("✎")
        self.view_scroll.show()
        self.task_list.set_tasks(self.display_items())
        self.relayout()

    # ------------------------------------------------------------ 右键菜单
    def contextMenuEvent(self, e):
        self.show_menu(e.globalPos())

    def show_menu(self, global_pos):
        """右键菜单：备忘录本体和折叠后的时间条共用。"""
        menu = QMenu(self.fold if self.fold.isVisible() else self)
        alpha_menu = menu.addMenu("不透明度")
        group = QActionGroup(alpha_menu)
        for v in (1.0, 0.9, 0.8, 0.7, 0.6, 0.5):
            act = alpha_menu.addAction(f"{int(v * 100)}%")
            act.setCheckable(True)
            act.setChecked(abs(self.alpha - v) < 0.01)
            act.triggered.connect(lambda checked=False, v=v: self.apply_alpha(v))
            group.addAction(act)
        menu.addSeparator()
        undo = menu.addAction("撤销上一次完成", self.undo)
        undo.setEnabled(bool(self.undo_stack) and self.mode != "edit")
        menu.addAction("打开完成记录", self.open_done_log)
        menu.addSeparator()
        menu.addAction("退出", self.confirm_exit)
        menu.exec(global_pos)

    def apply_alpha(self, v):
        self.alpha = v
        self.setWindowOpacity(v)
        self.fold.setWindowOpacity(v)
        self.save()

    # ------------------------------------------------------------ 始终在最上面
    def keep_on_top(self):
        """被别的程序的窗口盖住时，重新提到最上面（不抢键盘）；自己的弹窗随后再提到备忘录上面。"""
        try:
            # 折叠时看守的是右边缘的时间条
            target = self.fold if self.fold.isVisible() else self
            if not target.isVisible() or not covered_by_other(int(target.winId())):
                return
            set_native_topmost(target, True)
            for w in QApplication.topLevelWidgets():
                if w is not target and w.isVisible():
                    set_native_topmost(w, True)
        except Exception:
            log_error(traceback.format_exc())

    def open_done_log(self):
        if not DONE_LOG.exists():
            DONE_LOG.write_text("", encoding="utf-8")
        os.startfile(DONE_LOG)

    # ------------------------------------------------------------ 退出
    def confirm_exit(self):
        msg = "确定要退出备忘录吗？"
        if self.mode == "edit":
            msg = "正在编辑的内容还没保存，退出后这些修改会丢失。\n\n确定要退出吗？"
        box = QMessageBox(QMessageBox.Icon.Question, "退出备忘录", msg, parent=self)
        yes = box.addButton("退出", QMessageBox.ButtonRole.AcceptRole)
        no = box.addButton("取消", QMessageBox.ButtonRole.RejectRole)
        box.setDefaultButton(no)
        box.exec()
        if box.clickedButton() is yes:
            if self.mode == "view":
                self.task_list.settle()
            self.save()
            QApplication.instance().quit()


# ---------------------------------------------------------------- 启动

_mutex_handle = None


def ensure_single_instance():
    global _mutex_handle
    kernel32 = ctypes.WinDLL("kernel32", use_last_error=True)
    kernel32.CreateMutexW.restype = ctypes.c_void_p
    # 演示模式单独一把锁，可以和正式的备忘录同时开着
    name = "Local\\DeskMemo_Demo" if DEMO else "Local\\DeskMemo_SingleInstance"
    _mutex_handle = kernel32.CreateMutexW(None, False, name)
    return ctypes.get_last_error() != 183


def main():
    if not ensure_single_instance():
        return
    if DEMO:
        demo.prepare(DATA_DIR, datetime.now(TZ_CN).date())
    sys.excepthook = lambda *exc: log_error("".join(traceback.format_exception(*exc)))
    app = QApplication(sys.argv)
    app.setQuitOnLastWindowClosed(False)
    window = MemoWindow()
    window.start()
    sys.exit(app.exec())
