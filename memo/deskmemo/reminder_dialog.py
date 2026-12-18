# -*- coding: utf-8 -*-
"""
提醒相关的小窗口：
- ReminderDialog：在日历上双击某一天（或在总览里双击某条）弹出，增删改这一天的提醒
- ReminderPopup：到了设定的北京时间，在备忘录旁边弹出的提醒卡片
"""
from PySide6.QtCore import Qt, Signal
from PySide6.QtGui import QFont
from PySide6.QtWidgets import (QComboBox, QDialog, QFrame, QHBoxLayout, QLabel, QLineEdit,
                               QPushButton, QVBoxLayout, QWidget)

from .reminders import NO_TIME, WEEKDAYS, parse_date, parse_time

BG = "#1f2026"
FG = "#e9e9ec"
FG_DIM = "#8a8d96"
ENTRY_BG = "#30323b"
SEP = "#3a3c45"
ACCENT = "#5b8def"
STRIKE = "#ff7a7a"
BTN_HOVER = "#41444f"
CLOSE_HOVER = "#c94a4a"
REMIND = "#d97757"
ERROR_FG = "#ff8a8a"
FONT_UI = "Microsoft YaHei UI"

EDIT_STYLE = (f"QLineEdit{{background:{ENTRY_BG};color:{FG};border:1px solid {ENTRY_BG};"
              f"padding:3px 4px;selection-background-color:{ACCENT};}}"
              f"QLineEdit:focus{{border:1px solid {ACCENT};}}")
COMBO_STYLE = (f"QComboBox{{background:{ENTRY_BG};color:{FG};border:1px solid {ENTRY_BG};"
               f"padding:2px 4px;}}"
               f"QComboBox:focus{{border:1px solid {ACCENT};}}"
               f"QComboBox:disabled{{background:#262830;color:#5d606a;border:1px solid #262830;}}"
               f"QComboBox QAbstractItemView{{background:{ENTRY_BG};color:{FG};"
               f"selection-background-color:{ACCENT};border:1px solid {SEP};outline:none;}}"
               f"QComboBox QLineEdit{{background:transparent;color:{FG};border:none;padding:0;}}"
               f"QComboBox:disabled QLineEdit{{color:#5d606a;}}")
NO_HOUR = "不设"
NO_MIN = "--"
HOUR_CHOICES = [NO_HOUR] + [f"{h:02d}" for h in range(24)]
MIN_CHOICES = [f"{m:02d}" for m in range(0, 60, 10)]


def flat_button(text, hover=BTN_HOVER, font=None):
    b = QPushButton(text)
    b.setFont(font or QFont("Segoe UI Symbol", 11))
    b.setCursor(Qt.CursorShape.PointingHandCursor)
    b.setFocusPolicy(Qt.FocusPolicy.NoFocus)
    b.setAutoDefault(False)   # 对话框里按回车不要触发按钮
    b.setDefault(False)
    b.setStyleSheet(f"QPushButton{{color:{FG};background:transparent;border:none;border-radius:4px;"
                    f"padding:2px 6px;}}QPushButton:hover{{background:{hover};}}")
    return b


class TimePicker(QWidget):
    """时间：小时（不设 / 00–23）和分钟（每 10 分钟一档）分开选，也能直接输入具体数字。"""

    def __init__(self, value=""):
        super().__init__()
        self._last_min = "00"
        self._bad_field = None

        lay = QHBoxLayout(self)
        lay.setContentsMargins(0, 0, 0, 0)
        lay.setSpacing(3)

        self.hour_cb = self._make_combo(HOUR_CHOICES, 58, 12)
        self.colon = QLabel(":")
        self.colon.setFont(QFont(FONT_UI, 9))
        self.colon.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.colon.setFixedWidth(7)
        self.min_cb = self._make_combo(MIN_CHOICES, 52, len(MIN_CHOICES))

        lay.addWidget(self.hour_cb)
        lay.addWidget(self.colon)
        lay.addWidget(self.min_cb)

        self.hour_cb.currentTextChanged.connect(self._on_hour_changed)
        self.min_cb.currentTextChanged.connect(self._on_min_changed)
        self.set_value(value)

    def _make_combo(self, items, width, max_visible):
        cb = QComboBox()
        cb.setEditable(True)
        cb.addItems(items)
        cb.setMaxVisibleItems(max_visible)
        cb.setInsertPolicy(QComboBox.InsertPolicy.NoInsert)
        cb.setFont(QFont(FONT_UI, 9))
        cb.setFixedWidth(width)
        cb.setStyleSheet(COMBO_STYLE)
        cb.lineEdit().setAlignment(Qt.AlignmentFlag.AlignCenter)
        return cb

    def set_value(self, value=""):
        tm = parse_time(value) if value else ""
        self._bad_field = None
        if tm:
            h, m = tm.split(":")
            self._last_min = m
            self.hour_cb.setCurrentText(h)
            self._set_min_enabled(True)
            self.min_cb.setCurrentText(m)
        else:
            self._last_min = "00"
            self.hour_cb.setCurrentText(NO_HOUR)
            self._set_min_enabled(False)

    def _set_min_enabled(self, on):
        self.min_cb.setEnabled(on)
        self.colon.setStyleSheet(f"color:{FG if on else FG_DIM};background:transparent;")
        self.min_cb.blockSignals(True)
        self.min_cb.setCurrentText(self._last_min if on else NO_MIN)
        self.min_cb.blockSignals(False)

    def _on_hour_changed(self, text):
        ht = text.strip()
        unset = ht in ("", NO_HOUR, NO_TIME, NO_MIN)
        if unset:
            if self.min_cb.isEnabled():
                cur_m = self.min_cb.currentText().strip()
                if cur_m.isdigit() and 0 <= int(cur_m) <= 59:
                    self._last_min = f"{int(cur_m):02d}"
            self._set_min_enabled(False)
        elif not self.min_cb.isEnabled():
            self._set_min_enabled(True)

    def _on_min_changed(self, text):
        if not self.min_cb.isEnabled():
            return
        mt = text.strip()
        if mt.isdigit() and 0 <= int(mt) <= 59:
            self._last_min = f"{int(mt):02d}"

    def setFocus(self):
        target = self._bad_field or self.hour_cb
        target.setFocus()
        if target.lineEdit():
            target.lineEdit().selectAll()

    def value(self):
        """返回 ""（不设时间）、"HH:MM"（合法时间），或 None（格式有误）。"""
        self._bad_field = None
        ht = self.hour_cb.currentText().strip().replace("：", ":")
        if ht in ("", NO_HOUR, NO_TIME, NO_MIN):
            return ""
        # 兼容习惯性在小时框直接输入完整时间（如 16:15、1615）
        if ":" in ht or (ht.isdigit() and len(ht) in (3, 4)):
            parsed = parse_time(ht)
            if parsed is None:
                self._bad_field = self.hour_cb
            return parsed
        if not ht.isdigit() or not (0 <= int(ht) <= 23):
            self._bad_field = self.hour_cb
            return None
        mt = self.min_cb.currentText().strip()
        if mt in ("", NO_MIN):
            m = 0
        elif mt.isdigit() and 0 <= int(mt) <= 59:
            m = int(mt)
        else:
            self._bad_field = self.min_cb
            return None
        return f"{int(ht):02d}:{m:02d}"


class ReminderDialog(QDialog):
    def __init__(self, day, reminders, parent=None):
        """reminders：这一天已有的提醒（只读取，不在这里修改）。确认后用 rows() 取结果。"""
        super().__init__(parent, Qt.WindowType.Dialog | Qt.WindowType.FramelessWindowHint |
                         Qt.WindowType.WindowStaysOnTopHint | Qt.WindowType.NoDropShadowWindowHint)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setWindowTitle("提醒")
        self.day = day
        self.rows_ = []
        self.drag_offset = None

        frame = QFrame(self)
        frame.setObjectName("dlg")
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.addWidget(frame)
        lay = QVBoxLayout(frame)
        lay.setContentsMargins(12, 8, 8, 12)
        lay.setSpacing(6)

        head = QHBoxLayout()
        title = QLabel(f"{day.month}月{day.day}日 星期{WEEKDAYS[day.weekday()]} 的提醒")
        tf = QFont(FONT_UI, 10)
        tf.setBold(True)
        title.setFont(tf)
        title.setStyleSheet(f"color:#ffffff;background:transparent;")
        head.addWidget(title, 1)
        close = flat_button("✕", CLOSE_HOVER)
        close.setFixedSize(26, 26)
        close.clicked.connect(self.reject)
        head.addWidget(close)
        lay.addLayout(head)

        self.rows_layout = QVBoxLayout()
        self.rows_layout.setSpacing(6)
        lay.addLayout(self.rows_layout)
        for r in reminders:
            self.add_row(r["id"], r["text"], r["time"], r["done"])

        new_box = QHBoxLayout()
        new_box.setSpacing(6)
        self.new_edit = QLineEdit()
        self.new_edit.setFont(QFont(FONT_UI, 10))
        self.new_edit.setPlaceholderText("输入新提醒，回车添加")
        self.new_edit.setStyleSheet(EDIT_STYLE)
        self.new_edit.returnPressed.connect(self.add_from_new)
        self.new_time = TimePicker()
        new_box.addWidget(self.new_edit, 1)
        new_box.addWidget(self.new_time)
        new_box.addSpacing(34)   # 和上面各行的"删除"对齐
        lay.addLayout(new_box)

        self.hint = QLabel()
        self.hint.setFont(QFont(FONT_UI, 9))
        self.hint.setAlignment(Qt.AlignmentFlag.AlignCenter)
        self.set_hint()
        lay.addWidget(self.hint)

        foot = QHBoxLayout()
        foot.addStretch(1)
        ok = QPushButton("✓ 保存")
        ok.setFont(QFont(FONT_UI, 9))
        ok.setCursor(Qt.CursorShape.PointingHandCursor)
        ok.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        ok.setAutoDefault(False)
        ok.setDefault(False)
        ok.setFixedHeight(26)
        ok.setStyleSheet(f"QPushButton{{color:white;background:{ACCENT};border:none;border-radius:4px;"
                         f"padding:0 14px;}}QPushButton:hover{{background:#6f9cf2;}}")
        ok.clicked.connect(self.try_accept)
        foot.addWidget(ok)
        lay.addLayout(foot)

        self.setStyleSheet(f"#dlg{{background:{BG};border:1px solid {SEP};border-radius:8px;}}")
        self.setFixedWidth(368)
        self.new_edit.setFocus()

    # ------------------------------------------------------------ 行
    def add_row(self, rid, text, time_text, done=False):
        box = QWidget()
        h = QHBoxLayout(box)
        h.setContentsMargins(0, 0, 0, 0)
        h.setSpacing(6)
        edit = QLineEdit(text)
        font = QFont(FONT_UI, 10)
        if done:   # 已经划掉的提醒：灰色加删除线，仍可修改或删除
            font.setStrikeOut(True)
            edit.setToolTip("已完成")
        edit.setFont(font)
        edit.setStyleSheet(EDIT_STYLE + (f"QLineEdit{{color:{FG_DIM};}}" if done else ""))
        combo = TimePicker(time_text)
        delete = QPushButton("删除")
        delete.setFont(QFont(FONT_UI, 9))
        delete.setCursor(Qt.CursorShape.PointingHandCursor)
        delete.setFocusPolicy(Qt.FocusPolicy.NoFocus)
        delete.setAutoDefault(False)
        delete.setFixedWidth(28)
        delete.setStyleSheet(f"QPushButton{{color:{FG_DIM};background:transparent;border:none;padding:0;}}"
                             f"QPushButton:hover{{color:{STRIKE};}}")
        h.addWidget(edit, 1)
        h.addWidget(combo)
        h.addWidget(delete)
        row = {"id": rid, "box": box, "edit": edit, "time": combo}
        delete.clicked.connect(lambda: self.delete_row(row))
        edit.returnPressed.connect(lambda: self.new_edit.setFocus())
        self.rows_layout.addWidget(box)
        box.show()
        self.rows_.append(row)
        self.adjustSize()

    def delete_row(self, row):
        self.rows_.remove(row)
        row["box"].setParent(None)
        row["box"].deleteLater()
        self.adjustSize()

    def add_from_new(self):
        text = self.new_edit.text().strip()
        if not text:
            return
        tm = self.new_time.value()
        if tm is None:
            self.set_hint("时间不对，小时填 0–23，分钟填 0–59", error=True)
            self.new_time.setFocus()
            return
        self.add_row(None, text, tm)
        self.new_edit.clear()
        self.new_time.set_value("")
        self.set_hint()
        self.new_edit.setFocus()

    def set_hint(self, text=None, error=False):
        self.hint.setText(text or "时间按北京时间 · 回车添加 · Esc 取消")
        self.hint.setStyleSheet(f"color:{ERROR_FG if error else FG_DIM};background:transparent;")

    # ------------------------------------------------------------ 保存
    def try_accept(self):
        # 新输入框里还没按回车的内容也算上
        if self.new_edit.text().strip():
            self.add_from_new()
            if self.new_edit.text().strip():   # 时间不合法，没加进去
                return
        for row in self.rows_:
            if row["time"].value() is None:
                self.set_hint("时间不对，小时填 0–23，分钟填 0–59", error=True)
                row["time"].setFocus()
                return
        self.accept()

    def rows(self):
        """[(提醒 id 或 None, 文字, 时间)]，文字为空的行视为删除。"""
        result = []
        for row in self.rows_:
            text = row["edit"].text().strip()
            if text:
                result.append((row["id"], text, row["time"].value() or ""))
        return result

    # ------------------------------------------------------------ 拖动（按住空白处拖）
    def mousePressEvent(self, e):
        if e.button() == Qt.MouseButton.LeftButton:
            self.drag_offset = e.globalPosition().toPoint() - self.pos()

    def mouseMoveEvent(self, e):
        if self.drag_offset is not None:
            self.move(e.globalPosition().toPoint() - self.drag_offset)

    def mouseReleaseEvent(self, e):
        self.drag_offset = None


class ReminderPopup(QWidget):
    """到点弹出的提醒卡片：点"知道了"或 ✕ 关闭；事项本身仍留在待办里，划掉才算完成。"""
    closed = Signal(object)

    def __init__(self, reminder, parent=None):
        super().__init__(parent, Qt.WindowType.Tool | Qt.WindowType.FramelessWindowHint |
                         Qt.WindowType.WindowStaysOnTopHint | Qt.WindowType.NoDropShadowWindowHint)
        self.setAttribute(Qt.WidgetAttribute.WA_TranslucentBackground)
        self.setAttribute(Qt.WidgetAttribute.WA_ShowWithoutActivating)
        self.setWindowTitle("提醒")
        self.reminder = reminder

        frame = QFrame(self)
        frame.setObjectName("pop")
        outer = QVBoxLayout(self)
        outer.setContentsMargins(0, 0, 0, 0)
        outer.addWidget(frame)
        lay = QVBoxLayout(frame)
        lay.setContentsMargins(12, 8, 8, 12)
        lay.setSpacing(6)

        head = QHBoxLayout()
        head.setSpacing(8)
        tag = QLabel("提醒")
        tag.setFont(QFont(FONT_UI, 8))
        tag.setFixedHeight(18)
        tag.setStyleSheet(f"color:white;background:{REMIND};border-radius:4px;padding:0 6px;")
        head.addWidget(tag)
        d = parse_date(reminder["date"])
        when = QLabel(f"{reminder['date']} 星期{WEEKDAYS[d.weekday()]} {reminder['time']}" if d else "")
        when.setFont(QFont(FONT_UI, 9))
        when.setStyleSheet(f"color:{FG_DIM};background:transparent;")
        head.addWidget(when, 1)
        close = flat_button("✕", CLOSE_HOVER)
        close.setFixedSize(24, 24)
        close.clicked.connect(self.close)
        head.addWidget(close)
        lay.addLayout(head)

        body = QLabel(reminder["text"])
        body.setWordWrap(True)
        body.setFont(QFont(FONT_UI, 12))
        body.setStyleSheet("color:#ffffff;background:transparent;padding:4px 0 8px 0;")
        lay.addWidget(body)

        foot = QHBoxLayout()
        foot.addStretch(1)
        ok = QPushButton("知道了")
        ok.setFont(QFont(FONT_UI, 9))
        ok.setCursor(Qt.CursorShape.PointingHandCursor)
        ok.setFixedHeight(24)
        ok.setStyleSheet(f"QPushButton{{color:white;background:transparent;border:1px solid {SEP};"
                         f"border-radius:4px;padding:0 12px;}}QPushButton:hover{{background:{BTN_HOVER};}}")
        ok.clicked.connect(self.close)
        foot.addWidget(ok)
        lay.addLayout(foot)

        self.setStyleSheet(f"#pop{{background:{BG};border:1px solid {REMIND};border-radius:8px;}}")
        self.setFixedWidth(270)

    def closeEvent(self, e):
        self.closed.emit(self)
        super().closeEvent(e)
