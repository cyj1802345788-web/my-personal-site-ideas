# -*- coding: utf-8 -*-
"""
日历小窗：点时间区的日期行弹出。
- 按月（‹ ›）、按年（« »）翻动；"回到本月"一键跳回
- 今天（北京时间）用橙色框标出
- 鼠标移到某一天：出现浅色框，上方弹出农历小框（有提醒时一并列出）
- 有提醒的日期，格子底部中间一个小圆点；双击某一天编辑这天的提醒
- 点 ✕、按 Esc、点窗口外任何地方都会关闭
"""
import time
from html import escape as html_escape
from datetime import date, timedelta

from PySide6.QtCore import QEvent, QPoint, QPointF, QRect, Qt, Signal
from PySide6.QtGui import QColor, QFont, QPainter
from PySide6.QtWidgets import (QFrame, QGridLayout, QHBoxLayout, QLabel, QPushButton,
                               QVBoxLayout, QWidget)

from .lunar import holiday_mark, lunar_info
from .outside_click import OutsideClickObserver
from .reminders import sort_key

# 背景、边框沿用 app.py 的深色主题；文字比主窗口更亮，弹窗不透明，任何桌面背景上都看得清
BG = "#1f2026"
FG = "#ffffff"
FG_DIM = "#b4b7bf"           # 星期行
SEP = "#3a3c45"
BTN_HOVER = "#41444f"
CLOSE_HOVER = "#c94a4a"
DISABLED_FG = "#555862"
OTHER_MONTH_FG = "#6b6e78"   # 上个月、下个月的日期
WEEKEND_FG = "#ff9d9d"       # 周六、周日
TODAY_BORDER = "#d97757"     # 今天的框（橙色）
TODAY_BG = "rgba(217,119,87,0.22)"
TODAY_HOVER_BG = "rgba(217,119,87,0.42)"      # 鼠标停在今天上：底色加深
HOVER_BORDER = "rgba(255,255,255,0.45)"       # 鼠标停留的那一天：浅色框
HOVER_BG = "rgba(255,255,255,0.08)"
TIP_BG = "#30323b"                            # 农历小框
TIP_BORDER = "#4a4d57"
HOLIDAY_FG = "#ffa45c"                        # 假日角标（右下角一个字）
DOT_FG = "#ffa45c"                            # 有提醒的日期：底部的小圆点
DOT_DONE_FG = "#7d808a"                       # 这一天的提醒都已划掉：圆点变灰
NOTE_FG = DOT_FG                              # 悬停小框里的提醒文字
NOTE_DONE_FG = DOT_DONE_FG

FONT_UI = "Microsoft YaHei UI"
WEEK_NAMES = "一二三四五六日"
CELL_W, CELL_H = 38, 34      # 比纯数字时大一些，右下角要放得下假日角标
# date 类型能表示 1~9999 年；网格会多显示下个月的几天，所以最多翻到 9998 年
MIN_YEAR, MAX_YEAR = 1, 9998


class DayCell(QLabel):
    """日期格子：数字在左上，法定节日当天在右下角写一个字，有提醒时底部中间一个小圆点；
    鼠标进出、双击时通知日历。"""
    entered = Signal(object)
    left = Signal(object)
    doubleClicked = Signal(object)

    def __init__(self):
        super().__init__()
        self.day = None
        self.mark = None      # 假日角标，如中秋节为"中"
        self.dim = False      # 不在本月的日期，角标和圆点变淡
        self.dot = None       # None = 没有提醒；"pending" = 有没划掉的；"done" = 都已划掉
        self.is_today = False # 今天的格子底色是橙色，圆点改用白色才看得清
        self.setAlignment(Qt.AlignmentFlag.AlignLeft | Qt.AlignmentFlag.AlignTop)
        self.setContentsMargins(5, 2, 0, 0)
        mark_font = QFont(FONT_UI, 9)
        mark_font.setBold(True)
        self.mark_font = mark_font

    def paintEvent(self, e):
        super().paintEvent(e)
        if not self.mark and not self.dot:
            return
        p = QPainter(self)
        p.setRenderHint(QPainter.RenderHint.Antialiasing)
        p.setRenderHint(QPainter.RenderHint.TextAntialiasing)
        if self.dim:
            p.setOpacity(0.45)
        if self.mark:
            p.setFont(self.mark_font)
            p.setPen(QColor(HOLIDAY_FG))
            p.drawText(QRect(0, 0, self.width() - 2, self.height()),
                       Qt.AlignmentFlag.AlignRight | Qt.AlignmentFlag.AlignBottom, self.mark)
        if self.dot:
            p.setPen(Qt.PenStyle.NoPen)
            if self.dot == "done":
                p.setBrush(QColor(DOT_DONE_FG))
            else:
                p.setBrush(QColor("#ffffff" if self.is_today else DOT_FG))
            p.drawEllipse(QPointF(self.width() / 2, self.height() - 7), 2.5, 2.5)
        p.end()

    def mouseDoubleClickEvent(self, e):
        if e.button() == Qt.MouseButton.LeftButton:
            self.doubleClicked.emit(self)
            e.accept()
        else:
            super().mouseDoubleClickEvent(e)

    def enterEvent(self, e):
        self.entered.emit(self)
        super().enterEvent(e)

    def leaveEvent(self, e):
        self.left.emit(self)
        super().leaveEvent(e)


class CalendarPopup(QWidget):
    editRequested = Signal(object)   # 双击某一天：要编辑这天的提醒（参数是 date）

    def __init__(self, today_func, parent=None, reminders_func=None):
        """today_func：返回"今天"的 date，由调用方决定时区（备忘录里固定为北京时间）。
        reminders_func(date)：返回这一天的提醒列表，用来画格子底部的圆点和悬停小框。"""
        super().__init__(parent, Qt.WindowType.Tool | Qt.WindowType.FramelessWindowHint |
                         Qt.WindowType.WindowStaysOnTopHint | Qt.WindowType.NoDropShadowWindowHint)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setWindowTitle("日历")
        self.today_func = today_func
        self.reminders_func = reminders_func or (lambda d: [])
        self.today = today_func()
        self.year, self.month = self.today.year, self.today.month
        self.hidden_at = 0.0  # 最近一次关闭的时刻，用来避免"点日期行关闭后又立刻打开"
        self.hold = False     # 编辑提醒的小窗开着时为 True：点小窗、日历失去焦点都不关闭日历

        # 只旁观窗口外的鼠标按下，不拦截：那一下点击照常传给桌面或其他程序
        self.outside_click = OutsideClickObserver(self)
        self.outside_click.outsidePressed.connect(self.on_outside_click, Qt.ConnectionType.QueuedConnection)

        frame = QFrame(self)
        frame.setObjectName("cal")
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.addWidget(frame)
        lay = QVBoxLayout(frame)
        lay.setContentsMargins(10, 8, 10, 10)
        lay.setSpacing(6)

        # 标题行：« ‹  2026年11月  › »   ✕
        head = QHBoxLayout()
        head.setSpacing(2)
        head.addWidget(self._nav_button("«", "上一年", lambda: self.shift(-12)))
        head.addWidget(self._nav_button("‹", "上个月", lambda: self.shift(-1)))
        self.lbl_title = QLabel()
        title_font = QFont(FONT_UI, 11)
        title_font.setBold(True)
        self.lbl_title.setFont(title_font)
        self.lbl_title.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.lbl_title.setStyleSheet(f"color:{FG};background:transparent;")
        head.addWidget(self.lbl_title, 1)
        head.addWidget(self._nav_button("›", "下个月", lambda: self.shift(1)))
        head.addWidget(self._nav_button("»", "下一年", lambda: self.shift(12)))
        head.addSpacing(6)
        head.addWidget(self._nav_button("✕", "关闭", self.hide, CLOSE_HOVER))
        lay.addLayout(head)

        # 日期网格：第一行是星期，下面固定 6 行（翻月时窗口大小不变）
        grid = QGridLayout()
        grid.setHorizontalSpacing(2)
        grid.setVerticalSpacing(2)
        for c, name in enumerate(WEEK_NAMES):
            lbl = QLabel(name)
            week_font = QFont(FONT_UI, 9)
            week_font.setBold(True)
            lbl.setFont(week_font)
            lbl.setAlignment(Qt.AlignmentFlag.AlignCenter)
            lbl.setStyleSheet(f"color:{WEEKEND_FG if c >= 5 else FG_DIM};background:transparent;")
            grid.addWidget(lbl, 0, c)
        self.cells = []
        self.hover_cell = None
        cell_font = QFont("Segoe UI", 10)
        cell_font.setBold(True)
        for r in range(6):
            for c in range(7):
                cell = DayCell()
                cell.setFont(cell_font)
                cell.setFixedSize(CELL_W, CELL_H)
                cell.entered.connect(self.on_cell_entered)
                cell.left.connect(self.on_cell_left)
                cell.doubleClicked.connect(lambda c: self.editRequested.emit(c.day))
                grid.addWidget(cell, r + 1, c)
                self.cells.append(cell)
        lay.addLayout(grid)

        # 回到本月
        foot = QHBoxLayout()
        foot.addStretch(1)
        self.btn_home = QPushButton("回到本月")
        self.btn_home.setFont(QFont(FONT_UI, 9))
        self.btn_home.setFixedHeight(24)
        self.btn_home.setCursor(Qt.CursorShape.PointingHandCursor)
        self.btn_home.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        self.btn_home.setStyleSheet(
            f"QPushButton{{color:{FG};background:transparent;border:1px solid {SEP};"
            f"border-radius:4px;padding:0 12px;}}"
            f"QPushButton:hover{{background:{BTN_HOVER};}}"
            f"QPushButton:disabled{{color:{DISABLED_FG};border-color:#33353d;}}")
        self.btn_home.clicked.connect(self.go_home)
        foot.addWidget(self.btn_home)
        foot.addStretch(1)
        lay.addLayout(foot)

        # 农历小框：日历窗口里的浮层（不是单独窗口），不挡鼠标，移到被它盖住的格子照样能选中
        self.tip = QLabel(self)
        self.tip.setObjectName("tip")
        self.tip.setTextFormat(Qt.TextFormat.RichText)
        self.tip.setFont(QFont(FONT_UI, 9))
        self.tip.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.tip.setAttribute(Qt.WidgetAttribute.WA_TransparentForMouseEvents)
        self.tip.hide()

        self.setStyleSheet(f"#cal{{background:{BG};border:1px solid {SEP};border-radius:8px;}}"
                           f"#tip{{color:{FG};background:{TIP_BG};border:1px solid {TIP_BORDER};"
                           f"border-radius:6px;padding:4px 9px;}}")
        self.render()

    def _nav_button(self, text, tip, slot, hover=BTN_HOVER):
        b = QPushButton(text)
        b.setFont(QFont("Segoe UI Symbol", 11))
        b.setFixedSize(26, 26)
        b.setToolTip(tip)
        b.setCursor(Qt.CursorShape.PointingHandCursor)
        b.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        b.setStyleSheet(f"QPushButton{{color:{FG};background:transparent;border:none;border-radius:4px;}}"
                        f"QPushButton:hover{{background:{hover};}}")
        b.clicked.connect(slot)
        return b

    # ------------------------------------------------------------ 翻动与刷新
    def render(self):
        self.lbl_title.setText(f"{self.year}年{self.month}月")
        first = date(self.year, self.month, 1)
        start = first - timedelta(days=first.weekday())  # 网格从这一周的周一开始
        for i, cell in enumerate(self.cells):
            cell.day = start + timedelta(days=i)
            cell.setText(str(cell.day.day))
            cell.mark = holiday_mark(cell.day)
            cell.dim = cell.day.month != self.month
            cell.dot = self.dot_for(cell.day)
            cell.is_today = cell.day == self.today
            self.style_cell(cell)
            cell.update()
        self.btn_home.setEnabled((self.year, self.month) != (self.today.year, self.today.month))
        if self.hover_cell is not None:  # 鼠标还停在格子上（如过零点刷新），小框跟着更新
            self.show_tip(self.hover_cell)

    def day_reminders(self, d):
        try:
            return sorted(self.reminders_func(d), key=sort_key)
        except Exception:
            return []

    def dot_for(self, d):
        rems = self.day_reminders(d)
        if not rems:
            return None
        return "pending" if any(not r["done"] for r in rems) else "done"

    def style_cell(self, cell):
        d, hovered = cell.day, cell is self.hover_cell
        if d == self.today:
            bg = TODAY_HOVER_BG if hovered else TODAY_BG
            cell.setStyleSheet(f"color:#ffffff;background:{bg};"
                               f"border:2px solid {TODAY_BORDER};border-radius:5px;")
            return
        if d.month != self.month:
            fg = OTHER_MONTH_FG
        elif d.weekday() >= 5:
            fg = WEEKEND_FG
        else:
            fg = FG
        if hovered:
            cell.setStyleSheet(f"color:{fg};background:{HOVER_BG};"
                               f"border:2px solid {HOVER_BORDER};border-radius:5px;")
        else:
            cell.setStyleSheet(f"color:{fg};background:transparent;"
                               "border:2px solid transparent;border-radius:5px;")

    # ------------------------------------------------------------ 悬停与农历小框
    def on_cell_entered(self, cell):
        old, self.hover_cell = self.hover_cell, cell
        if old is not None and old is not cell:
            self.style_cell(old)
        self.style_cell(cell)
        self.show_tip(cell)

    def on_cell_left(self, cell):
        if self.hover_cell is cell:
            self.clear_hover()

    def clear_hover(self):
        cell, self.hover_cell = self.hover_cell, None
        if cell is not None:
            self.style_cell(cell)
        self.tip.hide()

    def show_tip(self, cell):
        info = lunar_info(cell.day)
        if info is None:
            html = f"<span style='color:{FG_DIM}'>无农历数据</span>"
        else:
            day_text, year_text, extras = info
            html = f"<b>{day_text}</b>"
            if cell.day == self.today:
                html += f" <span style='color:{TODAY_BORDER}'>今天</span>"
            html += f"<br><span style='color:{FG_DIM}'>{year_text}</span>"
            if extras:
                html += f"<br><span style='color:{TODAY_BORDER}'>{'  '.join(extras)}</span>"
        for r in self.day_reminders(cell.day):
            line = html_escape(f"{r['time']} {r['text']}" if r["time"] else r["text"])
            if r["done"]:
                html += f"<br><span style='color:{NOTE_DONE_FG}'><s>{line}</s></span>"
            else:
                html += f"<br><span style='color:{NOTE_FG}'>{line}</span>"
        self.tip.setText(html)
        self.tip.adjustSize()
        tw, th = self.tip.width(), self.tip.height()
        pos = cell.mapTo(self, QPoint(0, 0))
        x = pos.x() + (cell.width() - tw) // 2
        y = pos.y() - th - 3                       # 优先放在格子上方
        if y < 2:                                  # 上方放不下就放下方
            y = pos.y() + cell.height() + 3
        x = max(2, min(x, self.width() - tw - 2))
        self.tip.move(x, y)
        self.tip.show()
        self.tip.raise_()

    def shift(self, months):
        y, m = divmod(self.year * 12 + self.month - 1 + months, 12)
        if MIN_YEAR <= y <= MAX_YEAR:
            self.year, self.month = y, m + 1
            self.render()

    def show_month(self, year, month):
        self.today = self.today_func()
        if MIN_YEAR <= year <= MAX_YEAR:
            self.year, self.month = year, month
        self.render()

    def go_home(self):
        self.today = self.today_func()
        self.year, self.month = self.today.year, self.today.month
        self.render()

    def refresh_today(self):
        """每秒调用一次：过了零点就把"今天"的框挪到新的一天。"""
        t = self.today_func()
        if t == self.today:
            return
        was_home = (self.year, self.month) == (self.today.year, self.today.month)
        self.today = t
        if was_home:  # 原来停在本月的，跨月后跟着到新的本月
            self.year, self.month = t.year, t.month
        self.render()

    # ------------------------------------------------------------ 显示与关闭
    def on_outside_click(self):
        if not self.hold:
            self.hide()

    def showEvent(self, event):
        super().showEvent(event)
        try:
            self.outside_click.start(self.winId())
        except OSError:
            pass  # 监听失败时，✕、Esc、切到别的窗口仍然可以关闭

    def hideEvent(self, event):
        self.clear_hover()  # 窗口关掉时收不到"鼠标离开"，这里手动清掉
        self.outside_click.stop()
        self.hidden_at = time.monotonic()
        super().hideEvent(event)

    def keyPressEvent(self, event):
        if event.key() == Qt.Key.Key_Escape:
            self.hide()
        else:
            super().keyPressEvent(event)

    def event(self, event):
        if event.type() == QEvent.Type.WindowDeactivate and not self.hold:
            self.hide()
        return super().event(event)
