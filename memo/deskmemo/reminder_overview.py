# -*- coding: utf-8 -*-
"""
提醒总览：主窗口里待办区和时间区之间的列表，按日期排序列出还没完成的提醒。
每行：日期（今年只写月-日，其他年份写 27-03-10）、星期和时间、还剩几天、事项。
单击跳到日历对应的月份，双击修改这一天的提醒，右键删除。
"""
from PySide6.QtCore import QRect, Qt, QTimer, Signal
from PySide6.QtGui import QColor, QFont, QFontMetrics, QPainter
from PySide6.QtWidgets import QApplication, QMenu, QWidget

from .reminders import parse_date, remaining_text, short_date, sort_key, weekday_text

FG = "#e9e9ec"
FG_DIM = "#8a8d96"
SEP = "#2b2d35"
REMAIN_FG = "#ffa45c"
OVERDUE_FG = "#ff7a7a"
HOVER_BG = "#2a2c34"
FONT_UI = "Microsoft YaHei UI"
PAD = 14
GAP = 8
MAX_ROWS = 5


class OverviewList(QWidget):
    clicked = Signal(int)          # 提醒 id
    doubleClicked = Signal(int)
    deleteRequested = Signal(int)

    def __init__(self, width, parent=None):
        super().__init__(parent)
        self.setFixedWidth(width)
        self.setMouseTracking(True)
        self.font_row = QFont(FONT_UI, 9)
        self.fm = QFontMetrics(self.font_row)
        self.row_h = self.fm.lineSpacing() + 8
        self.rows = []
        self.hover = None
        self.pending_click = None
        self.click_timer = QTimer(self)
        self.click_timer.setSingleShot(True)
        self.click_timer.timeout.connect(self.fire_click)

    def max_height(self):
        return MAX_ROWS * self.row_h

    def set_reminders(self, reminders, today):
        rows = []
        for r in sorted(reminders, key=sort_key):
            d = parse_date(r["date"])
            if d is None:
                continue
            wk = weekday_text(d) + (f" {r['time']}" if r["time"] else "")
            rows.append({"id": r["id"], "cols": [short_date(d, today), wk, remaining_text(d, today)],
                         "text": r["text"], "overdue": d < today})
        self.rows = rows
        # 前三列按最宽的那一行对齐，剩下的宽度给事项
        self.widths = [max((self.fm.horizontalAdvance(row["cols"][i]) for row in rows), default=0)
                       for i in range(3)]
        self.hover = None
        self.setFixedHeight(len(rows) * self.row_h if rows else self.row_h)
        self.update()

    def row_at(self, y):
        i = int(y // self.row_h)
        return self.rows[i] if 0 <= i < len(self.rows) and y >= 0 else None

    def paintEvent(self, e):
        p = QPainter(self)
        p.setFont(self.font_row)
        if not self.rows:
            p.setPen(QColor(FG_DIM))
            p.drawText(self.rect(), Qt.AlignmentFlag.AlignCenter, "暂无提醒，在日历上双击日期添加")
            return
        vc = Qt.AlignmentFlag.AlignVCenter
        for i, row in enumerate(self.rows):
            top = i * self.row_h
            if row is self.hover:
                p.fillRect(0, top, self.width(), self.row_h, QColor(HOVER_BG))
            if i:
                p.setPen(QColor(SEP))
                p.drawLine(PAD, top, self.width() - PAD, top)
            x = PAD
            colors = [FG, FG_DIM, OVERDUE_FG if row["overdue"] else REMAIN_FG]
            for col, w, c in zip(row["cols"], self.widths, colors):
                p.setPen(QColor(c))
                p.drawText(QRect(x, top, w, self.row_h), Qt.AlignmentFlag.AlignLeft | vc, col)
                x += w + GAP
            avail = self.width() - PAD - x
            p.setPen(QColor(FG))
            text = self.fm.elidedText(row["text"], Qt.TextElideMode.ElideRight, max(10, avail))
            p.drawText(QRect(x, top, avail, self.row_h), Qt.AlignmentFlag.AlignRight | vc, text)

    # ------------------------------------------------------------ 鼠标
    def mouseMoveEvent(self, e):
        row = self.row_at(e.position().y())
        if row is not self.hover:
            self.hover = row
            self.setToolTip(row["text"] if row else "")
            self.update()

    def leaveEvent(self, e):
        self.hover = None
        self.update()

    def mousePressEvent(self, e):
        if e.button() != Qt.MouseButton.LeftButton:
            e.ignore()
            return
        row = self.row_at(e.position().y())
        if row is None:
            return
        # 等一下看是不是双击：是双击就只算双击，不跳日历
        self.pending_click = row["id"]
        self.click_timer.start(QApplication.doubleClickInterval())

    def mouseDoubleClickEvent(self, e):
        if e.button() != Qt.MouseButton.LeftButton:
            return
        self.click_timer.stop()
        self.pending_click = None
        row = self.row_at(e.position().y())
        if row is not None:
            self.doubleClicked.emit(row["id"])

    def fire_click(self):
        if self.pending_click is not None:
            rid, self.pending_click = self.pending_click, None
            self.clicked.emit(rid)

    def contextMenuEvent(self, e):
        row = self.row_at(e.pos().y())
        if row is None:
            e.ignore()   # 空白处交给主窗口的右键菜单
            return
        menu = QMenu(self)
        label = row["text"] if len(row["text"]) <= 12 else row["text"][:12] + "…"
        menu.addAction(f"删除：{label}", lambda: self.deleteRequested.emit(row["id"]))
        menu.exec(e.globalPos())
        e.accept()
