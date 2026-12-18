"""网络面板界面：诊断与流向 / 分流列表 / 特定节点（第二阶段：分流列表可改线路、删除、加网站、加程序）。"""
import os
import pathlib
import subprocess
import sys
import threading
import time
import traceback

from PySide6.QtCore import (QEvent, QItemSelection, QItemSelectionModel, QObject, QPoint, QPointF, QRectF, QSize, Qt,
                            QTimer, Signal)
from PySide6.QtGui import QBrush, QColor, QFont, QIcon, QKeySequence, QPainter, QPen
from PySide6.QtWidgets import (QAbstractItemView, QApplication, QCheckBox, QComboBox, QFileDialog, QFrame, QGridLayout,
                               QDialog, QDialogButtonBox, QHBoxLayout, QHeaderView, QLabel, QLineEdit, QListWidget,
                               QListWidgetItem, QMainWindow, QMenu, QMessageBox, QPlainTextEdit, QPushButton,
                               QRadioButton, QSplitter, QStackedWidget, QSystemTrayIcon, QTableWidget,
                               QTableWidgetItem, QToolTip, QTreeWidget, QTreeWidgetItem, QVBoxLayout, QWidget)

from . import apply as apply_mod
from . import (app_settings, appinfo, bjtime, choices, config, config_read, demo, diagnose, procnames, recent,
               refresh_nodes, rules_write, safe, style, winicon)
from .clash_api import ClashAPI
from .flows import (MODE_BOTH, MODE_HOST, MODE_PROCESS, FlowTracker, hit_rules, live_rule_indexes,
                    real_host, real_process)
from .nodes import LINE_REJECT, NodeIndex, line_direct, node_label, node_latency, target_health

OK_COLOR = style.OK_COLOR
BAD_COLOR = style.BAD_COLOR
GREY = style.GREY_COLOR
MULT_COLOR = style.MULT_COLOR  # 大于 1 倍的订阅节点（深琥珀棕橙，与主强调色暖橙区分）


def line_color(name):
    hex_c = config.current().line_colors.get(name)
    return QColor(hex_c) if hex_c else None
RESTORE_TEXT = '恢复'                # 修改列里最近修改过的规则显示的“恢复”按钮
LIGHT_INTERVAL_MS = 2 * 60 * 1000   # 实测一次约 4 秒、CPU 约 0.1 秒
HIDDEN_SWEEP_MS = 10000             # 缩到托盘时“特定节点”多久查一次窗口关没关（平时 3 秒）
FLOW_INTERVAL_MS = 2000
NODE_REFRESH_S = 30


# ---------- 后台任务：耗时操作放到线程里，结果通过信号送回界面线程 ----------
class _Bridge(QObject):
    done = Signal(object, object)


_bridge = None


def run_bg(fn, on_done, on_error=None):
    def work():
        try:
            res = fn()
            _bridge.done.emit(on_done, res)
        except Exception as e:
            msg = safe.redact(f'{type(e).__name__}: {e}')
            _bridge.done.emit(on_error or (lambda m: None), msg)
    threading.Thread(target=work, daemon=True).start()


def _deliver(cb, res):
    try:
        cb(res)
    except Exception:
        traceback.print_exc()


class SortItem(QTableWidgetItem):
    """按 UserRole 里的数值排序的表格项。"""

    def __init__(self, text, key=None):
        super().__init__(text)
        self.setData(Qt.UserRole, key if key is not None else text)

    def __lt__(self, other):
        a, b = self.data(Qt.UserRole), other.data(Qt.UserRole)
        try:
            return a < b
        except TypeError:
            return str(a) < str(b)


def make_table(headers, stretch_col=None):
    t = QTableWidget(0, len(headers))
    t.setHorizontalHeaderLabels(headers)
    t.verticalHeader().setVisible(False)
    t.verticalHeader().setDefaultSectionSize(36)
    t.setShowGrid(False)
    t.setEditTriggers(QAbstractItemView.NoEditTriggers)
    t.setSelectionBehavior(QAbstractItemView.SelectRows)
    t.setAlternatingRowColors(False)
    t.setMouseTracking(True)
    h = t.horizontalHeader()
    h.setDefaultAlignment(Qt.AlignLeft | Qt.AlignVCenter)
    h.setHighlightSections(False)
    h.setSectionResizeMode(QHeaderView.ResizeToContents)
    if stretch_col is not None:
        h.setSectionResizeMode(stretch_col, QHeaderView.Stretch)
    return t


def copy_text(lines):
    """把几行文字放进剪贴板（去重、保持顺序）。返回放进去的行数。"""
    lines = list(dict.fromkeys(x for x in lines if x))
    if lines:
        QApplication.clipboard().setText('\n'.join(lines))
    return len(lines)


class ClickLabel(QLabel):
    """能点的标签（左上角小火图标）。"""
    clicked = Signal()

    def mouseReleaseEvent(self, e):
        if e.button() == Qt.LeftButton and self.rect().contains(e.position().toPoint()):
            self.clicked.emit()
        super().mouseReleaseEvent(e)


class CopyKeys(QObject):
    """在表格 / 列表上按 Ctrl+C 时调用 fn（代替 Qt 自带的只复制当前一格）。"""

    def __init__(self, widget, fn):
        super().__init__(widget)
        self.fn = fn
        widget.installEventFilter(self)

    def eventFilter(self, obj, e):
        if e.type() == QEvent.KeyPress and e.matches(QKeySequence.Copy):
            self.fn()
            return True
        return False


def _add_card_title(layout, text):
    bar = QFrame()
    bar.setObjectName('titleAccent')
    lab = QLabel(text)
    lab.setObjectName('cardTitle')
    layout.addWidget(bar)
    layout.addWidget(lab)
    return lab


# ---------- 共享状态 ----------
class State:
    def __init__(self, demo_mode=False):
        self.demo = bool(demo_mode)
        self.api = demo.DemoClashAPI() if self.demo else ClashAPI()
        self.profile = None
        self.runtime = None
        self.proxies = {}
        self.idx = NodeIndex()
        self.idx_time = 0
        self.lock = threading.Lock()
        if self.demo:
            self.reload()

    def reload(self):
        """读配置和节点信息（正式模式在后台线程里调用，演示模式从内存读取）。"""
        if self.demo:
            rt = demo.build_demo_runtime()
            prof = {'name': config.current().active_profile or 'Split-Demo', 'is_expected': True,
                    'files': {}, 'selected': []}
            px = self.api.proxies()
            pv = self.api.providers()
            idx = NodeIndex(px, pv)
            with self.lock:
                self.profile, self.runtime, self.proxies, self.idx = prof, rt, px, idx
                self.idx_time = time.time()
            return True
        prof = config_read.active_profile()
        rt = config_read.runtime_config()
        px = self.api.proxies()
        pv = self.api.providers()
        idx = NodeIndex(px, pv)
        with self.lock:
            self.profile, self.runtime, self.proxies, self.idx = prof, rt, px, idx
            self.idx_time = time.time()
        return True

    def source_texts(self):
        if self.demo:
            return demo.DEMO_MAIN_YAML, demo.DEMO_OVER_YAML, demo.DEMO_GROUPS_YAML
        with self.lock:
            prof = self.profile
        f = prof['files']
        rd = lambda k: pathlib.Path(f[k]).read_text(encoding='utf-8') if f.get(k) else None
        return rd('main'), rd('rules'), rd('groups')


# ---------- 诊断：后台定时跑，结果交给线路图（界面上不再单独显示诊断表） ----------
class DiagRunner(QObject):
    def __init__(self, state, status):
        super().__init__()
        self.state, self.status = state, status
        self.running = False
        self.listeners = []   # 诊断开始 / 结束 / 出错时通知，参数 (kind, 内容)
        self.timer = QTimer(self)
        self.timer.timeout.connect(lambda: self.start(False))
        if not state.demo:
            self.timer.start(LIGHT_INTERVAL_MS)

    def _notify(self, kind, payload):
        for cb in self.listeners:
            try:
                cb(kind, payload)
            except Exception:
                traceback.print_exc()

    def start(self, detailed):
        if self.running:
            return
        if self.state.demo:
            self.running = True
            self._notify('start', detailed)
            QTimer.singleShot(80, lambda: self._done(demo.demo_diag(detailed=detailed)))
            return
        self.running = True
        self._notify('start', detailed)

        def job():
            self.state.reload()
            return diagnose.run(self.state.api, self.state.runtime, self.state.idx, detailed)
        run_bg(job, self._done, self._fail)

    def load_demo(self, detailed=False, fixed_broken=True):
        self._done(demo.demo_diag(detailed=detailed, fixed_broken=fixed_broken))

    def _fail(self, msg):
        self.running = False
        self._notify('fail', msg)

    def _done(self, res):
        self.running = False
        self._notify('done', res)
        self.status(f'检测完成 {res["time"]}')


# ---------- 线路连通图（放在实时流向上方） ----------
class ChainView(QWidget):
    """画一条线路：点名之间连线。通 = 绿色实线；不通 = 红色虚线，中间打叉；无法判断 = 灰色虚线，中间一个 ?。"""
    SEG_W = 104      # 每段连线长度
    PEN_W = 2.2      # 线粗
    MARK = 10        # 叉 / 问号占的宽度
    PAD = 8          # 节点胶囊和连线之间的空隙
    PILL_PX = 10     # 节点胶囊左右内边距
    PILL_H = 26      # 节点胶囊高度

    def __init__(self, points, segs):
        super().__init__()
        self.points, self.segs = points, segs
        tips = [f'{points[k]} → {points[k + 1]}：'
                + {True: '通', False: '不通', None: '无法判断'}[s['ok']] + (f'（{s["note"]}）' if s['note'] else '')
                for k, s in enumerate(segs)]
        self.setToolTip('\n'.join(tips))

    def sizeHint(self):
        fm = self.fontMetrics()
        pills = sum(fm.horizontalAdvance(p) + 2 * self.PILL_PX for p in self.points)
        w = pills + len(self.segs) * (self.SEG_W + 2 * self.PAD)
        return QSize(w + 8, max(self.PILL_H + 6, fm.height() + 12))

    def minimumSizeHint(self):
        return self.sizeHint()

    def paintEvent(self, _):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        fm = self.fontMetrics()
        y = self.height() / 2
        x = 2.0
        for i, name in enumerate(self.points):
            if i:
                self._seg(p, x + self.PAD, x + self.PAD + self.SEG_W, y, self.segs[i - 1]['ok'])
                x += self.SEG_W + 2 * self.PAD
            pw = fm.horizontalAdvance(name) + 2 * self.PILL_PX
            pill = QRectF(x, y - self.PILL_H / 2, pw, self.PILL_H)
            p.setPen(QPen(style.NODE_PILL_BORDER, 1))
            p.setBrush(style.NODE_PILL_BG)
            p.drawRoundedRect(pill, 6, 6)
            p.setPen(style.NODE_PILL_TEXT)
            p.drawText(pill, Qt.AlignCenter, name)
            x += pw
        p.end()

    def _seg(self, p, x0, x1, y, ok):
        color = OK_COLOR if ok else (BAD_COLOR if ok is False else GREY)
        pen = QPen(color, self.PEN_W, Qt.SolidLine, Qt.RoundCap)
        if ok:
            p.setPen(pen)
            p.drawLine(QPointF(x0, y), QPointF(x1, y))
            p.setPen(Qt.NoPen)
            p.setBrush(color)
            p.drawEllipse(QPointF(x0, y), 2.5, 2.5)
            p.drawEllipse(QPointF(x1, y), 2.5, 2.5)
            return
        pen.setStyle(Qt.DashLine)
        p.setPen(pen)
        mid = (x0 + x1) / 2
        gap = 11
        p.drawLine(QPointF(x0, y), QPointF(mid - gap, y))
        p.drawLine(QPointF(mid + gap, y), QPointF(x1, y))
        p.setPen(Qt.NoPen)
        p.setBrush(style.BAD_BG if ok is False else style.GREY_BG)
        p.drawEllipse(QPointF(mid, y), 8.5, 8.5)
        pen.setStyle(Qt.SolidLine)
        pen.setWidthF(1.8)
        p.setPen(pen)
        h = 4.0
        if ok is False:
            p.drawLine(QPointF(mid - h, y - h), QPointF(mid + h, y + h))
            p.drawLine(QPointF(mid - h, y + h), QPointF(mid + h, y - h))
        else:
            fm = self.fontMetrics()
            p.drawText(QPointF(mid - fm.horizontalAdvance('?') / 2, y + (fm.ascent() - fm.descent()) / 2), '?')


class LineStatus(QFrame):
    """各条线路的连通图，标题旁边红字提醒出口异常。"""

    REPORT_QSS = ('QPushButton { color: #DC2626; background: #FEF2F2; border: 1px solid #FCA5A5;'
                  ' border-radius: 6px; padding: 3px 12px; font-weight: 600; }'
                  'QPushButton:hover { background: #FEE2E2; }'
                  'QPushButton:disabled { color: #B8BCC4; background: #F7F8FA; border-color: #E5E7EB;'
                  ' font-weight: 400; }')

    def __init__(self, runner):
        super().__init__()
        self.setObjectName('card')
        self.runner = runner
        self.problem = False      # 最近一轮检测固定线路有没有哪段不通
        self.want_report = False  # 点了“诊断报告”：等详细检测跑完弹报告
        cfg = config.current()
        self.btn_report = QPushButton('诊断报告')
        self.btn_report.setStyleSheet(self.REPORT_QSS)
        self.btn_report.setEnabled(False)
        self.btn_report.setToolTip(f'{cfg.fixed_display}各段都正常，没有问题可报告')
        self.btn_report.clicked.connect(self._ask_report)
        v = QVBoxLayout(self)
        v.setContentsMargins(18, 14, 18, 14)
        v.setSpacing(12)
        top = QHBoxLayout()
        top.setSpacing(8)
        _add_card_title(top, '线路连通')
        self.warn = QLabel('')
        self.warn.setObjectName('warnLabel')
        self.warn.setVisible(False)
        top.addWidget(self.warn)
        top.addStretch(1)
        self.time_lab = QLabel('尚未检测')
        self.time_lab.setObjectName('mutedLabel')
        top.addWidget(self.time_lab)
        self.btn = QPushButton('立即检测')
        self.btn.clicked.connect(lambda: runner.start(False))
        top.addWidget(self.btn)
        full_label = '详细检测（SSH）' if (cfg.relay_enabled and (cfg.ssh_host or runner.state.demo)) else '详细检测'
        self.btn_full = QPushButton(full_label)
        self.btn_full.clicked.connect(lambda: runner.start(True))
        top.addWidget(self.btn_full)
        self.btn_nodes = QPushButton('更新节点')
        self.btn_nodes.setToolTip(f'马上测一遍自动选节点的分组，不通的节点立刻换掉，\n'
                                  f'并断开还卡在坏{cfg.sub_display}节点上的旧连接（程序会自己重连到新节点）。\n'
                                  f'不改配置文件，不动{cfg.fixed_display}与{cfg.locked_label}连接。')
        top.addWidget(self.btn_nodes)
        v.addLayout(top)
        self.grid = QGridLayout()
        self.grid.setContentsMargins(2, 0, 2, 0)
        self.grid.setHorizontalSpacing(14)
        self.grid.setVerticalSpacing(6)
        self.grid.setColumnStretch(2, 1)
        v.addLayout(self.grid)
        runner.listeners.append(self.on_diag)

    def _set_warn(self, text):
        self.warn.setText(text)
        self.warn.setVisible(bool(text))

    def on_diag(self, kind, payload):
        cfg = config.current()
        busy = kind == 'start'
        self.btn.setEnabled(not busy)
        self.btn_full.setEnabled(not busy)
        if kind == 'start':
            self.time_lab.setText('检测中…（详细检测约 30 秒）' if payload else '检测中…')
        elif kind == 'fail':
            self.time_lab.setText('检测出错')
            self._set_warn('检测出错：' + payload)
            if self.want_report:
                self.want_report = False
                QMessageBox.warning(self, f'{cfg.fixed_display}诊断报告', '详细检测出错，没能生成报告：' + payload)
        elif kind == 'done':
            self.time_lab.setText(f'{"详细" if payload["detailed"] else ""}检测于 {payload["time"]}')
            self._set_warn('；'.join(diagnose.exit_warnings(payload)))
            self.problem = diagnose.fixed_problem(payload)
            self.show_lines(diagnose.line_status(payload))
            if self.want_report:
                if payload['detailed']:
                    self.want_report = False
                    self._show_report(diagnose.fixed_report(payload))
                else:
                    QTimer.singleShot(0, lambda: self.runner.start(True))
        self._sync_report_btn()

    def _sync_report_btn(self):
        cfg = config.current()
        if self.want_report:
            self.btn_report.setText('检测中…')
            self.btn_report.setEnabled(False)
            return
        self.btn_report.setText('诊断报告')
        self.btn_report.setEnabled(self.problem)
        tip_on = f'{cfg.fixed_display}有一段不通：点这里先跑一次详细检测，再给出问题报告，可一键复制'
        tip_off = f'{cfg.fixed_display}各段都正常，没有问题可报告'
        self.btn_report.setToolTip(tip_on if self.problem else tip_off)

    def _ask_report(self):
        """点“诊断报告”：先跑一次详细检测，跑完弹出报告。"""
        self.want_report = True
        self._sync_report_btn()
        if not self.runner.running:
            self.runner.start(True)

    def _show_report(self, text):
        cfg = config.current()
        dlg = QDialog(self)
        dlg.setWindowTitle(f'{cfg.fixed_display}诊断报告')
        dlg.resize(760, 560)
        v = QVBoxLayout(dlg)
        tip = QLabel('下面的报告不含 IP、服务器地址和密码，可以直接复制给 AI 帮忙排查。')
        tip.setObjectName('mutedLabel')
        v.addWidget(tip)
        box = QPlainTextEdit(text)
        box.setReadOnly(True)
        v.addWidget(box, 1)
        h = QHBoxLayout()
        h.addStretch(1)
        copy = QPushButton('一键复制')
        copy.setObjectName('primaryBtn')

        def do_copy():
            QApplication.clipboard().setText(text)
            copy.setText('已复制')
        copy.clicked.connect(do_copy)
        h.addWidget(copy)
        close = QPushButton('关闭')
        close.clicked.connect(dlg.accept)
        h.addWidget(close)
        v.addLayout(h)
        dlg.exec()

    def show_lines(self, lines):
        while self.grid.count():
            w = self.grid.takeAt(0).widget()
            if w is not None and w is not self.btn_report:
                w.deleteLater()
        prev = None
        for i, ln in enumerate(lines):
            name = QLabel(ln['line'] if ln['line'] != prev else '')
            name.setObjectName('lineName')
            name.setMinimumWidth(76)
            prev = ln['line']
            self.grid.addWidget(name, i, 0, Qt.AlignVCenter | Qt.AlignLeft)
            self.grid.addWidget(ChainView(ln['points'], ln['segs']), i, 1)
            if ln.get('role') == 'fixed':   # 固定线路右边：诊断报告（有一段不通才能点）
                self.grid.addWidget(self.btn_report, i, 2, Qt.AlignVCenter | Qt.AlignLeft)


# ---------- 实时流向（诊断与流向页的下半部分） ----------
def latency_cell(lat, line):
    """延迟列的 (文字, 排序值, 提示)。排序值越大越靠前（默认从大到小排）：不通 > 慢 > 快 > 没测。"""
    when = f'（测于北京时间 {lat["when"]}）' if lat.get('when') else ''
    direct = line_direct()
    if lat['ok'] is False:
        return '--', 10 ** 9, '最近一次测速没通：当前没网' + when
    if lat['ms'] is not None:
        what = ('直连：打开几个国内网站的平均用时（含建立连接，所以比节点测速的数大）'
                if line == direct else '最近一次测速')
        return f'{lat["ms"]} ms', lat['ms'], f'{what} {lat["ms"]} ms' + when
    if lat['ok'] is True:
        return '通', 0, '最近一次检测是通的' + when
    if line == LINE_REJECT:
        return '—', -2, '拒绝的连接，不测延迟'
    if line == direct:
        return '未测', -1, '直连的延迟要等第一轮诊断跑完（打开面板后几秒）'
    return '未测', -1, '还没有测过这个节点'


_icons = {}


def app_icon(path):
    """程序文件自带的图标；没有路径返回空图标。演示模式下支持 demo:// 虚拟图标。"""
    if not path:
        return QIcon()
    k = path.lower()
    if k not in _icons:
        _icons[k] = demo.demo_icon(k) if k.startswith('demo://') else winicon.file_icon(path)
    return _icons[k]


def flow_name_tip(r):
    """实时流向第 0 列的提示：全名、实际程序（显示名是启动它的软件时）、命中的规则。"""
    lines = [r['name']]
    procs = [x for x in map(real_process, r.get('procs') or []) if x]
    if r.get('vias'):
        lines.append(f'实际程序：{"、".join(procs)}（由 {r["name"].split("  ·  ")[0]} 启动）')
    elif procs and r.get('icon'):
        lines.append('程序：' + '、'.join(procs))
    if r.get('rule'):
        lines.append(f'命中规则：{r["rule"]}')
    return '\n'.join(lines)


class FlowTab(QFrame):
    COLS = ['程序 / 网站', '线路', '节点', '延迟', '操作']
    COL_DELAY = 3
    COL_OP = style.FLOW_OP_COL
    KEY_ROLE = Qt.UserRole + 1   # 第 0 列里存这一行的标识 (程序/网站, 线路, 节点)

    def __init__(self, state, status):
        super().__init__()
        self.setObjectName('card')
        self.state, self.status = state, status
        self.tracker = FlowTracker(app_of=demo.demo_app_lookup if state.demo else appinfo.lookup)
        self.listeners = []      # 每读完一轮连接调用（分流列表的“只看正在用的”）
        self.busy = False
        self.on_edit = None      # 修改分流规则：主窗口接到分流列表
        self.rows_by_key = {}    # 表格里每一行的数据（按行标识）
        self.menu_open = False   # 菜单或修改窗口开着时先不刷新表格
        self.diag_res = None     # 最近一轮诊断结果（直连的延迟从这里取）
        v = QVBoxLayout(self)
        v.setContentsMargins(18, 14, 18, 16)
        v.setSpacing(12)
        top = QHBoxLayout()
        top.setSpacing(10)
        _add_card_title(top, '实时流向')
        self.mode = style.StyledComboBox()
        self.mode.addItem('按程序', MODE_PROCESS)
        self.mode.addItem('按网站', MODE_HOST)
        self.mode.addItem('程序 + 网站', MODE_BOTH)
        self.mode.setCurrentIndex(2)
        self.mode.currentIndexChanged.connect(self.render)
        top.addWidget(self.mode)
        self.filter = QLineEdit()
        self.filter.setPlaceholderText('筛选：输入程序名、网站、线路或节点')
        self.filter.textChanged.connect(self.render)
        top.addWidget(self.filter, 1)
        self.only_bad = style.StyledCheckBox('只看不通')
        self.only_bad.toggled.connect(self.render)
        top.addWidget(self.only_bad)
        self.pause = style.StyledCheckBox('暂停刷新')
        self.pause.toggled.connect(lambda _=False: self._resume())
        top.addWidget(self.pause)
        self.lab = QLabel('正在读取连接…')
        self.lab.setObjectName('mutedLabel')
        top.addWidget(self.lab)
        v.addLayout(top)
        self.table = make_table(self.COLS, stretch_col=0)
        dlg = style.FlowTableDelegate(self.table)
        self.table.setItemDelegate(dlg)
        self.table.horizontalHeaderItem(1).setTextAlignment(Qt.AlignCenter)
        self.table.horizontalHeaderItem(self.COL_DELAY).setTextAlignment(Qt.AlignRight | Qt.AlignVCenter)
        self.table.horizontalHeaderItem(self.COL_DELAY).setToolTip(
            '这一行当前所走节点最近一次测速的延迟；红色 -- 表示最近一次测速没通（当前没网）')
        self.table.horizontalHeaderItem(self.COL_OP).setTextAlignment(Qt.AlignCenter)
        hh = self.table.horizontalHeader()
        hh.setSectionResizeMode(self.COL_DELAY, QHeaderView.Fixed)
        hh.setSectionResizeMode(self.COL_OP, QHeaderView.Fixed)
        self.table.setColumnWidth(self.COL_DELAY, 110)
        self.table.setColumnWidth(self.COL_OP, 56)
        self.table.setColumnWidth(1, 96)
        self.table.setSortingEnabled(True)
        self.table.sortItems(self.COL_DELAY, Qt.DescendingOrder)
        hh.sortIndicatorChanged.connect(self._no_sort_op)
        # “程序 / 网站”列：按住左键拖动选文字、双击选一个词；其他列拖动、Ctrl / Shift 点击选多行
        self.table.setSelectionMode(QAbstractItemView.ExtendedSelection)
        self.tsel = style.TextSelection(self.table, 0, lambda ix: self._key_at(ix.row()), style.flow_text_left, 10)
        dlg.text_sel = self.tsel
        self.table.setContextMenuPolicy(Qt.CustomContextMenu)
        self.table.customContextMenuRequested.connect(self._context_menu)
        self.table.cellClicked.connect(self._cell_clicked)
        CopyKeys(self.table, self.copy_selected)
        # 鼠标停在列表上时暂停刷新：移进来立刻显示红字，移出去马上补一次刷新
        self.table.installEventFilter(self)
        v.addWidget(self.table, 1)
        self.timer = QTimer(self)
        self.timer.timeout.connect(self.poll)
        if not state.demo:
            self.timer.start(FLOW_INTERVAL_MS)
            QTimer.singleShot(300, self.poll)

    def load_demo(self):
        data = self.state.api.connections()
        self.tracker.update(data.get('connections') or [], self.state.idx, time.time())
        for f in self.listeners:
            f()
        self.render()

    def poll(self):
        if self.state.demo or self.busy:
            return
        self.busy = True

        def job():
            if time.time() - self.state.idx_time > NODE_REFRESH_S:
                self.state.reload()
            data = self.state.api.connections()
            self.tracker.update(data.get('connections') or [], self.state.idx, time.time())
            return True
        run_bg(job, self.done, self.fail)

    def done(self, _):
        self.busy = False
        for f in self.listeners:
            f()
        self._resume()

    def eventFilter(self, obj, e):
        if obj is self.table and e.type() in (QEvent.Enter, QEvent.Leave):
            QTimer.singleShot(0, self._resume)   # 等 Qt 更新完“鼠标在不在列表上”再判断
        return super().eventFilter(obj, e)

    def _pause_reason(self):
        """表格现在为什么不自动刷新；不用暂停时返回空字符串。"""
        if self.pause.isChecked():
            return '已暂停刷新'
        if self.menu_open:
            return '已暂停刷新（正在操作）'
        if self.table.underMouse():
            return '已暂停刷新（鼠标在列表上）'
        return ''

    def _set_lab(self, text, red=False):
        self.lab.setText(text)
        self.lab.setStyleSheet(f'color: {BAD_COLOR.name()}; font-weight: 600;' if red else '')

    def _resume(self):
        """暂停中就显示红字；不暂停就刷新一次表格。"""
        reason = self._pause_reason()
        if reason:
            self._set_lab(reason, red=True)
        elif self.isVisible():
            self.render()

    def fail(self, msg):
        self.busy = False
        self._set_lab('读取连接出错：' + msg)

    def on_diag(self, kind, payload):
        if kind == 'done':
            self.diag_res = payload

    def render(self):
        # 正在拖选、菜单或修改窗口开着：这一轮先不刷新，免得行跳走
        if self.menu_open or QApplication.mouseButtons() & Qt.LeftButton:
            return
        mode = self.mode.currentData()
        rows = self.tracker.rows(mode)
        f = self.filter.text().strip()
        if f:
            rows = [r for r in rows
                    if config_read.match_query(' '.join((r['name'], r['line'], r['node'], *r['procs'])), f)]
        for r in rows:
            r['lat'] = node_latency(r.get('node_raw'), self.state.idx, self.diag_res)
        if self.only_bad.isChecked():
            rows = [r for r in rows if r['lat']['ok'] is False]
        reason = self._pause_reason()   # 勾着“暂停刷新”时筛选、切换显示方式仍会重画，红字留着
        self._set_lab(reason or f'北京时间 {bjtime.now()}', red=bool(reason))
        t = self.table
        keep = set(self._selected_keys())
        col, order = t.horizontalHeader().sortIndicatorSection(), t.horizontalHeader().sortIndicatorOrder()
        t.setSortingEnabled(False)
        t.setRowCount(len(rows))
        self.rows_by_key = {}
        for i, r in enumerate(rows):
            bg = line_color(r['line'])
            text, sort_v, tip = latency_cell(r['lat'], r['line'])
            key = (r['name'], r['line'], r['node'])
            self.rows_by_key[key] = r
            items = [
                SortItem(r['name'], r['name'].lower()),
                SortItem(r['line']),
                SortItem(r['node']),
                SortItem(text, sort_v),
                SortItem('', 0),
            ]
            items[0].setData(self.KEY_ROLE, key)
            if mode != MODE_HOST:    # 程序在前面：放图标（没图标的也留出位置，文字对齐）
                items[0].setData(Qt.DecorationRole, app_icon(r.get('icon')))
            items[self.COL_OP].setToolTip('复制网站名、程序名，或修改分流规则')
            if r['mult'] and r['mult'] > 1:
                items[2].setForeground(QBrush(MULT_COLOR))
                mf = items[2].font()
                mf.setBold(True)
                items[2].setFont(mf)
            if r['lat']['ok'] is False:
                items[3].setForeground(QBrush(BAD_COLOR))
                bf = items[3].font()
                bf.setBold(True)
                items[3].setFont(bf)
            elif r['lat']['ms'] is None:
                items[3].setForeground(QBrush(QColor(style.TEXT_MUTED)))
            items[3].setTextAlignment(Qt.AlignRight | Qt.AlignVCenter)
            items[3].setToolTip(tip)
            items[0].setToolTip(flow_name_tip(r))
            for j, it in enumerate(items):
                if bg is not None and j == 1:
                    it.setBackground(QBrush(bg))
                t.setItem(i, j, it)
        t.setSortingEnabled(True)
        t.sortItems(col, order)
        self._reselect(keep)
        self.tsel.keep_only(self.rows_by_key)

    # ----- 选中、复制、操作菜单 -----
    def _no_sort_op(self, col, _order):
        """操作列不参与排序：点它的表头时改回按延迟排（不通的在最上面）。"""
        if col == self.COL_OP:
            QTimer.singleShot(0, lambda: self.table.sortItems(self.COL_DELAY, Qt.DescendingOrder))

    def _key_at(self, row):
        it = self.table.item(row, 0)
        return it.data(self.KEY_ROLE) if it is not None else None

    def _selected_keys(self):
        """选中的行（按表格里从上到下的顺序）。"""
        sm = self.table.selectionModel()
        rows = sorted(i.row() for i in sm.selectedRows(0)) if sm else []
        return [k for k in (self._key_at(r) for r in rows) if k is not None]

    def _reselect(self, keys):
        """表格重画后把原来选中的行再选上（行按网速重新排过）。"""
        t = self.table
        sel = QItemSelection()
        for row in range(t.rowCount()):
            if self._key_at(row) in keys:
                sel.select(t.model().index(row, 0), t.model().index(row, t.columnCount() - 1))
        t.selectionModel().select(sel, QItemSelectionModel.ClearAndSelect)

    def _selected_rows(self):
        return [self.rows_by_key[k] for k in self._selected_keys() if k in self.rows_by_key]

    def _copy(self, lines, what):
        n = copy_text(lines)
        self.status(f'已复制 {n} 个{what}' if n else f'没有可复制的{what}')

    def copy_text_sel(self):
        txt = self.tsel.selected()
        if copy_text([txt]):
            self.status('已复制：' + (txt if len(txt) <= 60 else txt[:60] + '…'))

    def copy_selected(self):
        """Ctrl+C：选了文字就复制选中的文字，没选文字就复制选中行的“程序 / 网站”。"""
        if self.tsel.selected():
            self.copy_text_sel()
        else:
            self._copy([r['name'] for r in self._selected_rows()], '程序 / 网站')

    def _show_menu(self, rows, edit_row, global_pos, with_text=False):
        """右键菜单和操作列“⋯”共用：复制网站名、复制程序名、修改分流规则；
        右键时如果框选了文字，最上面多一项“复制”（复制选中的文字）。"""
        hosts = [h for r in rows for h in map(real_host, r['hosts']) if h]
        procs = [x for r in rows for x in map(real_process, r['procs']) if x]
        m = QMenu(self)
        m.setToolTipsVisible(True)
        txt = self.tsel.selected() if with_text else ''
        if txt:
            a = m.addAction('复制')
            a.setToolTip(txt)
            a.triggered.connect(lambda _=False: self.copy_text_sel())
            m.addSeparator()
        h = m.addAction('复制网站名')
        h.setEnabled(bool(hosts))
        h.triggered.connect(lambda _=False: self._copy(hosts, '网站名'))
        if not hosts:
            h.setToolTip('没有网站名（按程序显示，或者只有 IP 地址）')
        pa = m.addAction('复制程序名')
        pa.setEnabled(bool(procs))
        pa.triggered.connect(lambda _=False: self._copy(procs, '程序名'))
        if not procs:
            pa.setToolTip('没有程序名（按网站显示，或者是专用端口 / 未知程序）')
        m.addSeparator()
        e = m.addAction('修改分流规则…')
        e.setEnabled(edit_row is not None and self.on_edit is not None)
        picked = []
        e.triggered.connect(lambda _=False: picked.append(edit_row))
        # 菜单和修改窗口开着的整段时间都不刷新表格；修改窗口等菜单关掉后再打开
        self.menu_open = True
        self._resume()
        try:
            m.exec(global_pos)
            if picked:
                self.on_edit(picked[0])
        finally:
            self.menu_open = False
            QTimer.singleShot(0, self._resume)

    def _context_menu(self, pos):
        idx = self.table.indexAt(pos)
        rows = self._selected_rows()
        if not rows:
            return
        edit_row = self.rows_by_key.get(self._key_at(idx.row())) if idx.isValid() else None
        self._show_menu(rows, edit_row, self.table.viewport().mapToGlobal(pos), with_text=True)

    def _cell_clicked(self, row, col):
        if col != self.COL_OP:
            return
        r = self.rows_by_key.get(self._key_at(row))
        if r is None:
            return
        rect = self.table.visualRect(self.table.model().index(row, col))
        self._show_menu([r], r, self.table.viewport().mapToGlobal(rect.bottomLeft()))


# ---------- 分流列表页 ----------
# 系统通用程序：很多东西借它联网，按它分流影响面大，加之前要确认
GENERIC_EXES = {'powershell.exe', 'pwsh.exe', 'cmd.exe', 'explorer.exe', 'wscript.exe', 'cscript.exe',
                'rundll32.exe', 'svchost.exe', 'conhost.exe', 'mshta.exe', 'python.exe', 'pythonw.exe',
                'node.exe', 'java.exe', 'javaw.exe', 'curl.exe', 'git.exe', 'bash.exe', 'wsl.exe'}


def resolve_lnk(path):
    """快捷方式（.lnk）指向的程序路径；解析不了返回空串。"""
    env = dict(os.environ, NETPANEL_LNK=str(path))
    cmd = ['powershell', '-NoProfile', '-NonInteractive', '-Command',
           '[Console]::OutputEncoding=[Text.Encoding]::UTF8;'
           '(New-Object -ComObject WScript.Shell).CreateShortcut($env:NETPANEL_LNK).TargetPath']
    try:
        r = subprocess.run(cmd, capture_output=True, env=env, timeout=15,
                           creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        return r.stdout.decode('utf-8', 'replace').strip()
    except (OSError, subprocess.SubprocessError):
        return ''


def line_name(target):
    """规则去向的中文名；“选-”分组原样显示。"""
    return config_read.line_of_target(target)


W = rules_write
# 这些条件一条规则就管着一大片流量（规则集、整类网站、IP 段、兜底、整个文件夹的程序……）
BROAD_TYPES = {'RULE-SET', 'GEOSITE', 'GEOIP', 'IP-ASN', 'MATCH', 'DOMAIN-KEYWORD', 'DOMAIN-REGEX',
               'PROCESS-PATH-REGEX', 'PROCESS-NAME-REGEX', 'NETWORK'} | set(config_read.IP_TYPES)


def is_broad(text):
    """这条规则是不是管着很多网站 / 程序（从实时流向改它时要提醒，默认不选它）。"""
    p = config_read.parse_rule(text)
    return any(t in BROAD_TYPES for t, _, neg in config_read.leaves(p['type'], p['payload']) if not neg)


def choice_text(proxy, node=None):
    """代理 + 节点的短名：直连 / 固定线路 / 默认线路 / 默认线路·日本（自动） / 默认线路·新加坡 02 2x。"""
    cfg = config.current()
    if proxy != cfg.sub_name:
        return proxy or '—'
    if not node or node == cfg.sub_default_group:
        return cfg.sub_name
    auto_label = dict(cfg.sub_auto_choices)
    return f'{cfg.sub_name}·' + (auto_label.get(node) or node_label(node))


def target_text(target, sel_now=None):
    """规则去向的短名；认不出的用配置里的中文名。"""
    p, n = W.current_choice(target, sel_now)
    return choice_text(p, n) if p else line_name(target)


def describe_op(op, sel_now=None):
    """待应用改动的一行说明。sel_now：“选-”分组 → 节点（含待新建的）。"""
    if op['kind'] == 'add_group':
        node = op.get('node')
        return f'新建分组  {op["name"]}' + (f'（固定走 {choice_text(W.line_sub(), node)}）' if node else '')
    if op['kind'] == 'delete_group':
        return f'删除分组  {op["name"]}（已没有规则用它）'
    p = config_read.parse_rule(op['rule'])
    desc = config_read.short_desc(op['rule'])
    t = lambda x: target_text(x, sel_now)
    if op['kind'] == 'add':
        return f'新增  {desc} → {t(p["target"])}'
    if op['kind'] == 'delete':
        return f'删除  {desc}（原来走 {t(p["target"])}）'
    return f'改线路  {desc}：{t(p["target"])} → {t(op["target"])}'


class LinePicker(QWidget):
    """修改列里的两个框：代理（从配置读）和节点（只有选订阅线路时能选）。"""

    def __init__(self, nodes, proxy=None, node=None, alive=None, buttons=True, on_ok=None, on_cancel=None):
        super().__init__()
        cfg = config.current()
        self._sub_name = cfg.sub_name
        pchoices = list(W.proxy_choices())
        auto_choices = list(W.node_auto_choices())
        h = QHBoxLayout(self)
        h.setContentsMargins(2, 0, 2, 0)
        h.setSpacing(4)
        self.proxy = style.StyledComboBox()
        self.proxy.addItems(pchoices)
        self.proxy.setPlaceholderText('代理')
        self.proxy.setFixedWidth(112)
        self.node = style.StyledComboBox()
        self.node.setPlaceholderText('节点')
        self.node.setMaxVisibleItems(20)
        self.node.view().setMinimumWidth(260)
        for g, label in auto_choices:
            self.node.addItem(label, g)
        if auto_choices:
            self.node.insertSeparator(len(auto_choices))
        alive = alive or {}
        for n in nodes:
            self.node.addItem(node_label(n) + ('（不通）' if alive.get(n) is False else ''), n)
        i = self.node.findData(node) if node else -1
        if node and i < 0:     # 节点已经不在订阅里了
            self.node.addItem(node_label(node) + '（已不在订阅里）', node)
            i = self.node.count() - 1
        default_i = self.node.findData(cfg.sub_default_group)
        self._pick = i if i >= 0 else (default_i if default_i >= 0 else 0)
        h.addWidget(self.proxy)
        h.addWidget(self.node, 1)
        if buttons:
            ok, no = QPushButton('确定'), QPushButton('取消')
            ok.setObjectName('inlineOkBtn')
            no.setObjectName('inlineCancelBtn')
            for b in (ok, no):
                b.setAutoDefault(False)
                b.setFixedWidth(50)
                h.addWidget(b)
            ok.clicked.connect(lambda: on_ok and on_ok(*self.value()))
            no.clicked.connect(lambda: on_cancel and on_cancel())
        self.proxy.setCurrentIndex(pchoices.index(proxy) if proxy in pchoices else -1)
        self.proxy.currentIndexChanged.connect(self._sync)
        self._sync()

    def _sync(self):
        is_sub = self.proxy.currentText() == self._sub_name and self.proxy.currentIndex() >= 0
        self.node.setEnabled(is_sub)
        if is_sub:
            if self.node.currentIndex() < 0 and self.node.count() > 0:
                self.node.setCurrentIndex(self._pick)
        else:
            if self.node.currentIndex() >= 0:
                self._pick = self.node.currentIndex()
            self.node.setCurrentIndex(-1)

    def value(self):
        p = self.proxy.currentText() if self.proxy.currentIndex() >= 0 else None
        n = self.node.currentData() if p == self._sub_name and self.node.currentIndex() >= 0 else None
        return p, n


class RulesTab(QWidget):
    COLS = ['序号', '规则', '状态', '修改']
    EDIT_COL = 3

    def __init__(self, state, status):
        super().__init__()
        self.state, self.status = state, status
        self.rules = []          # rules_with_source 的结果
        self.pending = []        # 待应用的改动（rules_write.build 的 ops，每项带 'for'：对应哪条规则）
        self.busy = False
        self.diag_res = None     # 最近一轮诊断结果（判断直连、固定线路通不通）
        self.editing = None      # 正在修改的 (表格行, 规则文字)
        self.restore_hint = None  # 点“恢复”打开的修改框：{'text', 'choice': (代理, 节点), 'ops'}
        self.collapsed = set()   # 折叠起来的分组（重画表格时保持）
        v = QVBoxLayout(self)
        v.setContentsMargins(16, 16, 16, 16)
        v.setSpacing(12)
        sp = QSplitter(Qt.Vertical)
        sp.setChildrenCollapsible(False)
        main_card = QFrame()
        main_card.setObjectName('card')
        cv = QVBoxLayout(main_card)
        cv.setContentsMargins(18, 14, 18, 16)
        cv.setSpacing(10)
        top = QHBoxLayout()
        top.setSpacing(8)
        _add_card_title(top, '分流列表')
        top.addSpacing(8)
        self.btn_refresh = QPushButton('刷新')
        self.btn_refresh.clicked.connect(self.refresh)
        self.btn_site = QPushButton('加网站')
        self.btn_site.setToolTip('给一个网站（含子域名）指定代理和节点')
        self.btn_site.clicked.connect(self.add_site)
        self.btn_prog = QPushButton('加程序')
        self.btn_prog.setToolTip('选一个程序或桌面快捷方式，给这个程序指定代理和节点')
        self.btn_prog.clicked.connect(self.add_prog)
        self.lab = QLabel('')
        self.lab.setObjectName('mutedLabel')
        top.addWidget(self.lab, 1)
        for b in (self.btn_refresh, self.btn_site, self.btn_prog):
            top.addWidget(b)
        cv.addLayout(top)
        # 筛选：搜索 + 只看正在用的（只隐藏行，不重画表格）
        self.tracker = None      # FlowTracker，由主窗口接上（实时流向一直在读连接）
        self.live_idx = set()    # 当前有连接经过的规则序号
        fl = QHBoxLayout()
        fl.setSpacing(10)
        self.search = QLineEdit()
        self.search.setPlaceholderText('搜索：程序、网站、线路（空格隔开多个词）')
        self.search.setClearButtonEnabled(True)
        self.search.textChanged.connect(self.apply_filter)
        fl.addWidget(self.search, 1)
        self.only_live = style.StyledCheckBox('只看正在用的')
        self.only_live.setToolTip('只显示现在有网络连接经过的规则，几秒更新一次')
        self.only_live.toggled.connect(self._live_toggled)
        fl.addWidget(self.only_live)
        self.only_recent = style.StyledCheckBox('最近修改')
        self.only_recent.setToolTip(f'只显示 {recent.DAYS} 天内在面板里新加或改过的规则（网站、程序、节点）')
        self.only_recent.toggled.connect(self.apply_filter)
        fl.addWidget(self.only_recent)
        self.filter_lab = QLabel('')
        self.filter_lab.setObjectName('mutedLabel')
        fl.addWidget(self.filter_lab)
        cv.addLayout(fl)
        self.tree = style.StyledTreeWidget()
        self.header = style.CollapseHeader(self.tree)
        self.tree.setHeader(self.header)
        self.header.toggled.connect(self.toggle_all)
        self.tree.setHeaderLabels(self.COLS)
        self.tree.headerItem().setText(0, '')       # “序号”和折叠箭头由 CollapseHeader 自己画
        self.tree.headerItem().setToolTip(0, '全部折叠 / 全部展开')
        self.tree.headerItem().setTextAlignment(0, Qt.AlignRight | Qt.AlignVCenter)
        self.tree.headerItem().setTextAlignment(2, Qt.AlignCenter)
        dlg = style.RulesTreeDelegate(self.tree)
        self.tree.setItemDelegate(dlg)
        self.tree.setIndentation(16)
        self.tree.setAnimated(True)
        self.tree.setMouseTracking(True)
        self.tree.setUniformRowHeights(False)
        hd = self.tree.header()
        hd.setDefaultAlignment(Qt.AlignLeft | Qt.AlignVCenter)
        hd.setHighlightSections(False)
        hd.setStretchLastSection(False)
        hd.setSectionResizeMode(QHeaderView.ResizeToContents)
        hd.setSectionResizeMode(1, QHeaderView.Stretch)
        hd.setSectionResizeMode(self.EDIT_COL, QHeaderView.Fixed)
        hd.resizeSection(self.EDIT_COL, 400)
        self.tree.setContextMenuPolicy(Qt.CustomContextMenu)
        self.tree.customContextMenuRequested.connect(self.menu)
        self.tree.setToolTip('右键一条规则：修改节点 / 删除 / 复制；在规则文字上按住左键拖动可选文字，'
                             '其他列拖动或 Ctrl / Shift 点击可选多条')
        # 规则列：按住左键拖动选文字、双击选一个词；其他列拖动、Ctrl / Shift 点击选多条；右键或 Ctrl+C 复制
        self.tree.setSelectionMode(QAbstractItemView.ExtendedSelection)
        self.tsel = style.TextSelection(
            self.tree, 1, lambda ix: ix.sibling(ix.row(), 0).data(Qt.UserRole) if ix.parent().isValid() else None,
            8, 8)
        dlg.text_sel = self.tsel
        CopyKeys(self.tree, self.copy_rules)
        self.tree.itemClicked.connect(self._item_clicked)
        self.tree.itemExpanded.connect(lambda it: self._group_toggled(it, True))
        self.tree.itemCollapsed.connect(lambda it: self._group_toggled(it, False))
        cv.addWidget(self.tree, 1)
        sp.addWidget(main_card)
        # 待应用的改动
        self.pend_box = QFrame()
        self.pend_box.setObjectName('pendingCard')
        pv = QVBoxLayout(self.pend_box)
        pv.setContentsMargins(18, 12, 18, 14)
        pv.setSpacing(8)
        ph = QHBoxLayout()
        ph.setSpacing(8)
        self.pend_lab = QLabel('')
        self.pend_lab.setObjectName('cardTitle')
        ph.addWidget(self.pend_lab, 1)
        self.btn_undo = QPushButton('撤销选中')
        self.btn_undo.clicked.connect(self.undo)
        self.btn_clear = QPushButton('全部撤销')
        self.btn_clear.clicked.connect(self.clear_pending)
        self.btn_apply = QPushButton('应用')
        self.btn_apply.setObjectName('primaryBtn')
        self.btn_apply.setToolTip(f'先在临时内核里验证，再写入并重新加载 Clash；{config.current().locked_label}检查不通过会自动恢复')
        self.btn_apply.clicked.connect(self.apply)
        for b in (self.btn_undo, self.btn_clear, self.btn_apply):
            ph.addWidget(b)
        pv.addLayout(ph)
        self.pend_list = QListWidget()
        self.pend_list.setObjectName('pendingList')
        self.pend_list.setSelectionMode(QAbstractItemView.ExtendedSelection)
        pv.addWidget(self.pend_list)
        sp.addWidget(self.pend_box)
        sp.setSizes([540, 140])
        v.addWidget(sp, 1)
        self.render_pending()
        if not state.demo:
            QTimer.singleShot(200, self.refresh)

    def load_demo(self):
        self.state.reload()
        main_t, over_t, _ = self.state.source_texts()
        import yaml as _yaml
        over = _yaml.safe_load(over_t) or {}
        with self.state.lock:
            rules = config_read.rules_with_source(self.state.profile, self.state.runtime,
                                                  main_text=main_t, over=over)
            name = self.state.profile['name']
            expected = self.state.profile['is_expected']
        for r in rules:
            r['short'] = config_read.short_desc(r['text'], prog_label=demo.demo_prog_label)
        demo.demo_recent_undo(rules)
        self.show((rules, name, expected))

    # ----- 读取和显示 -----
    def refresh(self):
        if self.state.demo:
            self.load_demo()
            return
        if self.busy:
            return
        self.lab.setText('读取中…')

        def job():
            self.state.reload()
            cdir = config.current().clash_dir
            with self.state.lock:
                rules = config_read.rules_with_source(self.state.profile, self.state.runtime)
                name = self.state.profile['name']
                expected = self.state.profile['is_expected']
            for r in rules:
                r['short'] = config_read.short_desc(r['text'])
            recent.mark(rules, recent.from_backups(cdir / 'split-backups'), recent.from_choices())
            recent.mark_undo(rules, cdir / 'split-backups')
            return rules, name, expected
        run_bg(job, self.show, lambda m: self.lab.setText('读取出错：' + m))

    def show(self, res):
        rules, name, expected = res
        self.rules = rules
        self.expected = expected
        want = config.current().active_profile
        warn = '' if expected else f'（注意：不是预期的 {want}，不能修改）'
        self.lab.setText(f'活动配置 {name}{warn} ｜ 规则 {len(rules)} 条 ｜ 北京时间 {bjtime.now()}')
        self.render_rules()
        if not self.state.demo:
            self._update_prog_names()

    def _update_prog_names(self):
        """后台读运行中程序在任务管理器里的名字；有新名字就只更新规则列（不重画，修改框不受影响）。"""
        conds = list(dict.fromkeys(c for r in self.rules for c in config_read.proc_conds(r['text'])))
        if not conds:
            return

        def done(n):
            if not n:
                return
            for r in self.rules:
                r['short'] = config_read.short_desc(r['text'])
            by_idx = {r['index']: r for r in self.rules}
            sel = self._sel_now()
            for i in range(self.tree.topLevelItemCount()):
                top = self.tree.topLevelItem(i)
                for j in range(top.childCount()):
                    it = top.child(j)
                    r = by_idx.get(it.data(0, Qt.UserRole))
                    if r:
                        it.setText(1, self._rule_label(r, sel))
            self.render_pending()
            self.apply_filter()
        run_bg(lambda: procnames.update_if_needed(conds), done, lambda m: None)

    @staticmethod
    def _rule_label(r, sel):
        """规则列：哪个程序、哪个网站；自建规则后面加“→ 走哪”。"""
        kind = W.line_kind(r['target'], r['state'])
        short = r.get('short') or r['desc']
        return short + (f'  →  {target_text(r["target"], sel)}' if kind == W.L_CUSTOM else '')

    def _texts(self):
        return [r['text'] for r in self.rules]

    def _sel_now(self):
        """运行中的“选-”分组 → 当前节点。"""
        with self.state.lock:
            return {n: g.get('now') for n, g in self.state.proxies.items()
                    if n.startswith(W.SEL_PREFIX) and g.get('type') == 'Selector'}

    def _sel_now_all(self):
        """运行中的，加上待新建的“选-”分组将要走的节点。"""
        d = self._sel_now()
        d.update({o['name']: o['node'] for o in self.pending if o['kind'] == 'add_group' and o.get('node')})
        return d

    def _taken(self, for_text=None):
        """已占用的分组名（运行中的 + 别的规则待新建的）。"""
        with self.state.lock:
            names = set(self.state.proxies)
            names |= {str(g.get('name')) for g in (self.state.runtime or {}).get('proxy-groups') or []}
        names |= {o['name'] for o in self.pending if o['kind'] == 'add_group' and o.get('for') != for_text}
        return names

    def _sub_nodes(self):
        """订阅线路全部节点（订阅里的顺序）和通不通。"""
        pv = W.sel_provider()
        with self.state.lock:
            idx = self.state.idx
            nodes = [n for n in idx.order if (not pv or idx.provider_of.get(n) == pv)] or list(idx.order)
            return nodes, dict(idx.alive)

    def _mark(self, text):
        """修改列要显示的待应用改动。"""
        ops = [o for o in self.pending if o.get('for') == text]
        if not ops:
            return ''
        if any(o['kind'] == 'delete' for o in ops):
            return '待删除'
        sel = self._sel_now_all()
        for o in ops:
            if o['kind'] == 'set_target':
                return '待改为 ' + target_text(o['target'], sel)
        return '待修改'

    def _paint_status(self, it, r):
        with self.state.lock:
            idx = self.state.idx
        ok = target_health(r['target'], idx, self.diag_res)
        text, color = ('正常', OK_COLOR) if ok is True else ('故障', BAD_COLOR) if ok is False else ('--', GREY)
        it.setText(2, text)
        it.setForeground(2, QBrush(color))

    def _paint_edit(self, it, r):
        mark = self._mark(r['text'])
        if mark:
            text, color = mark, MULT_COLOR
        elif r['state'] == '锁定':
            text, color = '锁定', GREY
        elif r['state'] == '保护':
            text, color = '受保护', GREY
        elif self._can_undo(r):
            text, color = RESTORE_TEXT, GREY
        else:
            text, color = '', GREY
        it.setText(self.EDIT_COL, text)
        it.setForeground(self.EDIT_COL, QBrush(color))
        if text == RESTORE_TEXT:
            it.setToolTip(self.EDIT_COL, self._undo_tip(r))

    @staticmethod
    def _can_undo(r):
        """这条规则能不能“恢复”：只有最近修改过、而且查得到改动前样子的才行。"""
        u = r.get('undo')
        if not u or not r.get('recent') or r['state'] in ('锁定', '保护', '系统'):
            return False
        if u['kind'] == 'added':
            return bool(r.get('can_delete'))
        if u['kind'] == 'edit':
            return bool(r.get('can_target'))
        return u['kind'] == 'select'

    def _undo_tip(self, r):
        u = r['undo']
        when = u['time'].astimezone(bjtime.BJ).strftime('%m-%d %H:%M')
        if u['kind'] == 'added':
            return f'点“恢复”：这条是 {when} 新加的，恢复就是删除它'
        if u['kind'] == 'edit':
            sel = {u['before_target']: u['before_node']} if u.get('before_node') else {}
            return f'点“恢复”：改回 {when} 修改之前的去向（{target_text(u["before_target"], sel)}）'
        prev = choice_text(W.line_sub(), u['prev']) if u.get('prev') else '（没有记录）'
        return f'点“恢复”：切回 {when} 切换之前的节点 {prev}'

    def render_rules(self):
        self.editing = None
        self.tree.clear()
        sel = self._sel_now()
        kinds = {}
        for r in self.rules:
            kinds.setdefault(W.line_kind(r['target'], r['state']), []).append(r)
        for kind in W.kind_order():
            items = kinds.get(kind)
            if not items:
                continue
            top = QTreeWidgetItem(['', f'{kind}（{len(items)} 条）'])
            top.setData(1, Qt.UserRole, kind)
            f = top.font(1)
            f.setBold(True)
            top.setFont(1, f)
            self.tree.addTopLevelItem(top)
            for r in items:
                where = target_text(r['target'], sel)
                it = QTreeWidgetItem([str(r['index']), self._rule_label(r, sel), '', ''])
                it.setData(0, Qt.UserRole, r['index'])
                self._paint_status(it, r)
                if r['state'] in ('锁定', '系统', '保护'):
                    for c in (0, 1):
                        it.setForeground(c, QBrush(GREY))
                tip = f'#{r["index"]}  {r["desc"]}\n走：{where}（{r["target"]}）' + \
                      (f'\n{r["state"]}：{r["note"]}' if r['note'] else '') + \
                      (f'\n最近修改：{r["recent"].astimezone(bjtime.BJ):%m-%d %H:%M}' if r.get('recent') else '')
                for c in range(len(self.COLS)):
                    it.setToolTip(c, tip)
                self._paint_edit(it, r)      # 放在提示之后：“恢复”格子有自己的提示
                top.addChild(it)
            top.setExpanded(kind not in self.collapsed)
        self._sync_header()
        self.tsel.keep_only({r['index'] for r in self.rules})
        self.apply_filter()

    # ----- 总折叠 -----
    def _tops(self):
        return [self.tree.topLevelItem(i) for i in range(self.tree.topLevelItemCount())]

    def _sync_header(self):
        self.header.set_expanded(any(t.isExpanded() for t in self._tops()) or not self._tops())

    def _group_toggled(self, it, opened):
        kind = it.data(1, Qt.UserRole)
        if kind is None:
            return
        if opened:
            self.collapsed.discard(kind)
        else:
            self.collapsed.add(kind)
        self._sync_header()

    def toggle_all(self):
        """表头箭头：有展开着的就全部折叠，全都折叠着就全部展开。"""
        tops = self._tops()
        opened = not any(t.isExpanded() for t in tops)
        for t in tops:
            t.setExpanded(opened)
        self._sync_header()

    # ----- 复制 -----
    def _selected_rules(self):
        """选中的规则（表格里从上到下；分组标题行、被筛掉的行不算）。"""
        return [r for top, it, r in self._rows()
                if it.isSelected() and not it.isHidden() and top.isExpanded()]

    def copy_text_sel(self):
        txt = self.tsel.selected()
        if copy_text([txt]):
            self.status('已复制：' + (txt if len(txt) <= 60 else txt[:60] + '…'))

    def copy_rules(self, raw=False, text_first=True):
        """复制选中规则的规则列文字（不带“→ 走哪”）；raw=True 复制规则原文（脱敏后）。
        Ctrl+C 时如果在规则文字上框选了一段，只复制选中的这段。"""
        if text_first and not raw and self.tsel.selected():
            return self.copy_text_sel()
        rs = self._selected_rules()
        lines = [safe.redact(r['text']) if raw else (r.get('short') or r['desc']) for r in rs]
        n = copy_text(lines)
        self.status(f'已复制 {n} 条' + ('规则原文' if raw else '') if n else '没有选中规则')

    def _rows(self):
        """表格里每一行规则：(分组行, 规则行, 规则)。"""
        by_idx = {r['index']: r for r in self.rules}
        for i in range(self.tree.topLevelItemCount()):
            top = self.tree.topLevelItem(i)
            for j in range(top.childCount()):
                it = top.child(j)
                r = by_idx.get(it.data(0, Qt.UserRole))
                if r:
                    yield top, it, r

    def _live_toggled(self, on):
        if on:
            self.on_flows()
        else:
            self.apply_filter()

    def on_flows(self):
        """实时流向读完一轮连接：勾着“只看正在用的”时更新筛选。"""
        if not self.only_live.isChecked() or self.tracker is None:
            return
        self.live_idx = live_rule_indexes([(r['index'], r['text']) for r in self.rules], self.tracker.hit_keys())
        self.apply_filter()

    def apply_filter(self):
        """按搜索词、“只看正在用的”、“最近修改”隐藏行（不重画表格；正在修改的那行一直显示）。"""
        q = self.search.text().strip()
        live = self.only_live.isChecked()
        rec = self.only_recent.isChecked()
        sel = self._sel_now()
        editing = self.editing[0] if self.editing else None
        shown, total = {}, {}
        for top, it, r in self._rows():
            kind = top.data(1, Qt.UserRole)
            hay = ' '.join((r.get('short') or '', r['desc'], r['text'], kind or '',
                            target_text(r['target'], sel), str(r['index'])))
            ok = (config_read.match_query(hay, q) and (not live or r['index'] in self.live_idx)
                  and (not rec or bool(r.get('recent'))))
            it.setHidden(not ok and it is not editing)
            total[id(top)] = total.get(id(top), 0) + 1
            shown[id(top)] = shown.get(id(top), 0) + (not it.isHidden())
        filtering = bool(q) or live or rec
        n_shown = 0
        for i in range(self.tree.topLevelItemCount()):
            top = self.tree.topLevelItem(i)
            kind, n, a = top.data(1, Qt.UserRole), shown.get(id(top), 0), total.get(id(top), 0)
            top.setText(1, f'{kind}（{n} / {a} 条）' if filtering else f'{kind}（{a} 条）')
            top.setHidden(filtering and n == 0)
            n_shown += n
        self.filter_lab.setText(f'显示 {n_shown} / {len(self.rules)} 条' if filtering else '')

    def on_diag(self, kind, payload):
        """诊断跑完：只更新状态列（不重画表格，正在打开的修改框不受影响）。"""
        if kind != 'done':
            return
        self.diag_res = payload
        by_idx = {r['index']: r for r in self.rules}
        for i in range(self.tree.topLevelItemCount()):
            top = self.tree.topLevelItem(i)
            for j in range(top.childCount()):
                it = top.child(j)
                r = by_idx.get(it.data(0, Qt.UserRole))
                if r:
                    self._paint_status(it, r)

    # ----- 改动：右键菜单、修改框、加网站、加程序 -----
    def _rule_at(self, item):
        if item is None or item.data(0, Qt.UserRole) is None:
            return None
        n = item.data(0, Qt.UserRole)
        return next((r for r in self.rules if r['index'] == n), None)

    def _can_edit(self):
        return not self.busy and getattr(self, 'expected', False)

    def menu(self, pos):
        it = self.tree.itemAt(pos)
        r = self._rule_at(it)
        n_sel = len(self._selected_rules())
        if r is None and not n_sel:
            return
        m = QMenu(self)
        m.setToolTipsVisible(True)
        if r is not None:
            self._edit_actions(m, it, r)
            m.addSeparator()
        txt = self.tsel.selected()
        if txt:
            a = m.addAction('复制选中的文字')
            a.setToolTip(txt)
            a.triggered.connect(lambda _=False: self.copy_text_sel())
        c = m.addAction(f'复制（{n_sel} 条）' if n_sel > 1 else '复制这条规则')
        c.setEnabled(n_sel > 0)
        c.triggered.connect(lambda _=False: self.copy_rules(text_first=False))
        c2 = m.addAction('复制规则原文')
        c2.setToolTip('完整的 Clash 规则写法，含被“等 N 个”省略的全部网站')
        c2.setEnabled(n_sel > 0)
        c2.triggered.connect(lambda _=False: self.copy_rules(raw=True))
        m.exec(self.tree.viewport().mapToGlobal(pos))

    def _edit_actions(self, m, it, r):
        """右键菜单里改这条规则的几项：修改节点、删除、撤销。"""
        ok_edit = self._can_edit()
        e = m.addAction('修改节点')
        e.setEnabled(ok_edit and r['can_target'])
        e.triggered.connect(lambda _=False: self.open_editor(it, r))
        d = m.addAction('删除')
        d.setEnabled(ok_edit and r['can_delete'])
        d.triggered.connect(lambda _=False: self.queue(W.plan_delete(r['text'], self._texts()), r['text']))
        rs = m.addAction('恢复到修改前')
        rs.setEnabled(self._can_undo(r) and not self.busy)
        rs.setToolTip(self._undo_tip(r) if self._can_undo(r) else f'只有 {recent.DAYS} 天内在面板里改过的规则才能恢复')
        rs.triggered.connect(lambda _=False: self.restore(it, r))
        if any(o.get('for') == r['text'] for o in self.pending):
            u = m.addAction('撤销这条的改动')
            u.setEnabled(not self.busy)
            u.triggered.connect(lambda _=False: self.undo_for(r['text']))
        why = r['note'] if not (r['can_target'] and r['can_delete']) else ''
        if r['state'] == '锁定':
            why = f'锁定：{config.current().locked_label}相关，不能改'
        if not ok_edit:
            why = '正在应用改动，或活动配置不是预期的那份'
        if why:
            e.setToolTip(why)
            d.setToolTip(why)

    def open_editor(self, it, r, preset=None):
        """在这条规则的修改列里放两个框（代理 / 节点）和确定、取消。preset：(代理, 节点) 预先填好（恢复用）。"""
        self.close_editor()
        target = r['target']
        for o in self.pending:      # 已有待应用的改动：框里先显示改动后的样子
            if o.get('for') == r['text'] and o['kind'] == 'set_target':
                target = o['target']
        proxy, node = preset or W.current_choice(target, self._sel_now_all())
        nodes, alive = self._sub_nodes()
        later = lambda fn: QTimer.singleShot(0, fn)   # 等按钮的点击处理完再动表格
        pk = LinePicker(nodes, proxy, node, alive,
                        on_ok=lambda p, n: later(lambda: self.edit_done(r, p, n)),
                        on_cancel=lambda: later(self.close_editor))
        self.tree.setItemWidget(it, self.EDIT_COL, pk)
        self.editing = (it, r['text'])
        self.tree.scrollToItem(it)

    def close_editor(self):
        self.restore_hint = None
        if self.editing:
            it, _ = self.editing
            self.editing = None
            self.tree.removeItemWidget(it, self.EDIT_COL)
            self.apply_filter()      # 修改框关了，这行不符合筛选就藏起来

    def edit_done(self, r, proxy, node):
        if not proxy:
            QMessageBox.information(self, '修改节点', '请先选代理')
            return
        hint = self.restore_hint
        if hint and hint['text'] == r['text'] and hint['choice'] == (proxy, node) and hint['ops']:
            self.close_editor()     # 恢复：框里没改，按修改前的去向原样改回（保留原分组名、国内直连自动等）
            self.queue(hint['ops'], r['text'])
            return
        try:
            res = W.plan_edit(r['text'], proxy, node, self._texts(), self._sel_now(),
                              self._taken(r['text']), set(self._sel_now()))
        except W.PlanError as e:
            QMessageBox.warning(self, '修改节点', str(e))
            return
        self.close_editor()
        others = [o for o in self.pending if o.get('for') != r['text']]
        if res[0] == 'ops':
            self.queue(res[1], r['text'])
            return
        if len(others) != len(self.pending):    # 改回了原样：去掉这条的待应用改动
            self.pending = others
            self.render_pending()
            self.render_rules()
        if res[0] == 'select':
            self._choose(res[1], res[2])

    def _item_clicked(self, it, col):
        if col == self.EDIT_COL and it.text(col) == RESTORE_TEXT and self.editing is None:
            r = self._rule_at(it)
            if r is not None:
                self.restore(it, r)

    def restore(self, it, r):
        """修改列“恢复”：把最近修改过的规则恢复到最近那次改动之前。"""
        title = '恢复到修改前'
        if not self._can_undo(r):
            QMessageBox.information(self, title, f'只有 {recent.DAYS} 天内在面板里改过的规则才能恢复。')
            return
        u = r['undo']
        if any(o.get('for') == r['text'] for o in self.pending):
            QMessageBox.information(self, title, '这条规则已经有待应用的改动，先撤销它再恢复。')
            return
        when = u['time'].astimezone(bjtime.BJ).strftime('%m-%d %H:%M')
        if u['kind'] == 'select':
            if not u.get('prev'):
                self.status('没有记录切换前是哪个节点，请自己选')
                self.open_editor(it, r)
                return
            if u['prev'] == u['node'] or u['prev'] == self._sel_now().get(u['group']):
                QMessageBox.information(self, title, '现在已经是切换前的节点了。')
                return
            ans = QMessageBox.question(
                self, title, f'{r.get("short") or r["desc"]}\n\n{when} 切换了节点。'
                f'\n切回 {choice_text(W.line_sub(), u["prev"])} 吗？（立刻生效，不用重新加载）')
            if ans == QMessageBox.Yes:
                self._choose(u['group'], u['prev'])
            return
        if not self._can_edit():
            QMessageBox.information(self, title, '正在应用改动，或活动配置不是预期的那份，现在不能改。')
            return
        if u['kind'] == 'added':
            ans = QMessageBox.question(
                self, title, f'{r.get("short") or r["desc"]}\n\n这条是 {when} 在面板里新加的，恢复就是删除它。'
                '\n加入待应用列表吗？（点“应用”后才生效）')
            if ans == QMessageBox.Yes:
                self.queue(W.plan_delete(r['text'], self._texts()), r['text'])
            return
        # 改过线路：修改框里先填好修改前的代理 / 节点，点“确定”进待应用列表
        bt, bn = u['before_target'], u.get('before_node')
        try:
            ops = W.plan_restore(r['text'], bt, bn, self._texts(), self._taken(r['text']), set(self._sel_now()))
        except W.PlanError as e:
            QMessageBox.information(self, title, str(e))
            return
        sel = dict(self._sel_now())
        if bn:
            sel[bt] = bn
        choice = W.current_choice(bt, sel)
        if not choice[0]:        # 原来的去向不在两个框的选项里（如别的分组）：直接问
            ans = QMessageBox.question(self, title, f'{r.get("short") or r["desc"]}\n\n改回 {when} 修改之前的去向：'
                                       f'{target_text(bt, sel)}？\n加入待应用列表吗？（点“应用”后才生效）')
            if ans == QMessageBox.Yes:
                self.queue(ops, r['text'])
            return
        self.open_editor(it, r, preset=choice)
        self.restore_hint = {'text': r['text'], 'choice': choice, 'ops': ops}
        self.status(f'已填好 {when} 修改之前的线路，点“确定”加入待应用列表' if ops else
                    '没有记录修改前用的是哪个节点，请自己选好后点“确定”')

    def _choose(self, group, node):
        """这条规则已有单独的分组：直接切节点，不用重新加载 Clash。"""
        if self.state.demo:
            QMessageBox.information(self, '演示模式', f'当前为演示模式，不会切换 Clash 分组「{group}」的节点。')
            return
        self.lab.setText('正在切换节点…')

        prev = self._sel_now().get(group)

        def job():
            n = choices.choose(self.state.api, group, node)
            try:
                recent.record_choice(group, n, prev=prev)     # 给“最近修改”和“恢复”用；记不上不影响切换
            except OSError:
                pass
            return n
        run_bg(job,
               lambda n: (self.status(f'已切换到 {choice_text(W.line_sub(), n)}'), self.refresh()),
               lambda m: QMessageBox.warning(self, '修改节点', '没有切换成功：' + m))

    def _insert_end(self):
        """新规则会插在运行规则的哪个位置（面板规则块末尾）。"""
        idx = [i for i, r in enumerate(self.rules) if r['source'] == '面板添加']
        if idx:
            return idx[-1] + 1
        locks = [i for i, r in enumerate(self.rules) if r['state'] == '锁定']
        return locks[-1] + 1 if locks else len(self.rules)

    def _ask_line(self, title, what, ask_domain=False):
        """弹窗选代理和节点（加网站时上面多一个网址框）。返回 (网址或程序名, 代理, 节点)；取消返回 None。"""
        dlg = QDialog(self)
        dlg.setWindowTitle(title)
        v = QVBoxLayout(dlg)
        edit = None
        if ask_domain:
            v.addWidget(QLabel('网址或域名（会包括它的所有子域名）：'))
            edit = QLineEdit()
            v.addWidget(edit)
        else:
            v.addWidget(QLabel(f'程序：{what}'))
        v.addWidget(QLabel(f'代理和节点（只有{W.line_sub()}能选节点）：'))
        nodes, alive = self._sub_nodes()
        pk = LinePicker(nodes, None, None, alive, buttons=False)
        pk.setMinimumWidth(380)
        v.addWidget(pk)
        bb = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        bb.accepted.connect(dlg.accept)
        bb.rejected.connect(dlg.reject)
        v.addWidget(bb)
        if dlg.exec() != QDialog.Accepted:
            return None
        p, n = pk.value()
        return (edit.text() if edit is not None else what), p, n

    def _add_rule(self, title, kind, value, proxy, node):
        """新增规则。前面已有规则会抢先命中时，问要不要改那条已有规则。"""
        try:
            text, ops = W.plan_add(kind, value, proxy, node, self._taken())
        except W.PlanError as e:
            QMessageBox.warning(self, title, str(e))
            return
        hits = W.shadowing(self._texts(), self._insert_end(), text)
        if hits:
            r = self.rules[hits[0][0]]
            msg = (f'已有第 {r["index"]} 条规则会先命中：\n{r.get("short") or r["desc"]} → {target_text(r["target"], self._sel_now())}'
                   '\n\n新规则加上也不会生效。')
            if r['can_target']:
                if QMessageBox.question(self, title, msg + '要改为修改这条已有规则的代理和节点吗？') == QMessageBox.Yes:
                    self.edit_done(r, proxy, node)
            else:
                QMessageBox.information(self, title, msg + '（这条已有规则受保护，不能改）')
            return
        self.queue(ops, text)

    # ----- 从实时流向来修改分流规则 -----
    def edit_from_flow(self, row):
        """实时流向一行的“修改分流规则…”：窗口里只选代理和节点，改哪条规则自动定：
        命中的规则只管具体网站 / 程序就改它；规则集、兜底这类宽规则不动，改为给这个网站
        （没有网站名时给这个程序）单独加一条规则；都不行才只好改宽规则（红字提醒）。

        改动进了待应用列表返回 True（主窗口会跳到分流列表页）。
        """
        title = '修改分流规则'
        if not self.rules:
            QMessageBox.information(self, title, '分流列表还没读出来，稍等几秒再试')
            return False
        if not self._can_edit():
            QMessageBox.information(self, title, '正在应用改动，或活动配置不是预期的那份，现在不能改')
            return False
        by_idx = {r['index']: r for r in self.rules}
        hits = [by_idx[i] for i in hit_rules([(r['index'], r['text']) for r in self.rules], row['rule_keys'])]
        editable = [r for r in hits if r['can_target']]
        dom, dom_why = self._flow_domain(row)
        proc, proc_why = self._flow_process(row)
        sel = self._sel_now_all()
        cur = editable[0] if editable else (hits[0] if hits else None)

        r = editable[0] if editable else None
        if r is not None and not is_broad(r['text']):
            how, what = 0, None
        elif dom:
            how, what = 1, f'将新增网站规则：{dom}（含子域名）'
        elif proc:
            how, what = 2, f'将新增程序规则：{proc}'
        elif r is not None:
            how, what = 0, None
        else:
            why = [x for x in (dom_why, proc_why) if x]
            if not hits:
                why.insert(0, '没对上规则：可能配置刚变过，到分流列表点“刷新”后再试')
            QMessageBox.information(self, title, '这条流量命中的规则不能改，也没法单独给它加规则：\n' + '\n'.join(why))
            return False
        if how == 0:
            what = f'将修改：第 {r["index"]} 条规则　{r.get("short") or r["desc"]} → {target_text(r["target"], sel)}'
            if len(hits) > 1:
                what += f'\n（这一行还命中了另外 {len(hits) - 1} 条规则，它们不变）'

        dlg = QDialog(self)
        dlg.setWindowTitle(title)
        dlg.setMinimumWidth(520)
        v = QVBoxLayout(dlg)
        v.setSpacing(8)
        v.addWidget(QLabel(f'流量：{row["name"]}　（{row["line"]} · {row["node"]}）'))
        what_lab = QLabel(what)
        what_lab.setObjectName('mutedLabel')
        v.addWidget(what_lab)
        if how == 0 and is_broad(r['text']):
            broad_lab = QLabel('注意：这条规则还管着别的网站或程序，改了会一起变')
            broad_lab.setObjectName('warnLabel')
            v.addWidget(broad_lab)
        v.addSpacing(4)
        v.addWidget(QLabel(f'代理和节点（只有{W.line_sub()}能选节点）：'))
        proxy0, node0 = W.current_choice(cur['target'], sel) if cur else (None, None)
        nodes, alive = self._sub_nodes()
        pk = LinePicker(nodes, proxy0, node0, alive, buttons=False)
        v.addWidget(pk)
        bb = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        bb.accepted.connect(dlg.accept)
        bb.rejected.connect(dlg.reject)
        v.addWidget(bb)

        while True:
            if dlg.exec() != QDialog.Accepted:
                return False
            p, n = pk.value()
            if p:
                break
            QMessageBox.information(self, title, '请先选代理')
        before = list(self.pending)
        if how == 0:
            self.edit_done(r, p, n)
        elif how == 1:
            self._add_rule(title, 'domain', dom, p, n)
        else:
            if proc.lower() in GENERIC_EXES and QMessageBox.question(
                    self, title, f'{proc} 是系统通用程序，很多别的程序、脚本都通过它联网，'
                    f'按它分流会一起改变这些流量的线路。\n\n确定要按 {proc} 分流吗？') != QMessageBox.Yes:
                return False
            self._add_rule(title, 'process', proc, p, n)
        return self.pending != before

    @staticmethod
    def _flow_domain(row):
        """流向这一行能用来加网站规则的域名；不能用时返回 ('', 原因)。"""
        hosts = [h for h in map(real_host, row['hosts']) if h]
        if len(hosts) > 1:
            return '', '这一行有好几个网站，切到“程序 + 网站”再选'
        if not hosts:
            return '', '没有网站名，只有 IP 地址'
        try:
            return W.normalize_domain(hosts[0]), ''
        except W.PlanError as e:
            return '', str(e)

    @staticmethod
    def _flow_process(row):
        """流向这一行能用来加程序规则的程序名；不能用时返回 ('', 原因)。"""
        procs = [x for x in map(real_process, row['procs']) if x]
        if len(procs) > 1:
            return '', '这一行有好几个程序，切到“程序 + 网站”再选'
        if not procs:
            return '', '不知道是哪个程序（专用端口或未知程序）'
        try:
            W.process_rule(procs[0], 'DIRECT')
        except W.PlanError as e:
            return '', str(e)
        return procs[0], ''

    def add_site(self):
        if not self._can_edit():
            return
        got = self._ask_line('加网站', '', ask_domain=True)
        if not got or not got[0].strip():
            return
        try:
            dom = W.normalize_domain(got[0])
        except W.PlanError as e:
            QMessageBox.warning(self, '加网站', str(e))
            return
        self._add_rule('加网站', 'domain', dom, got[1], got[2])

    def add_prog(self):
        if not self._can_edit():
            return
        start = str(pathlib.Path.home() / 'Desktop')
        path, _ = QFileDialog.getOpenFileName(self, '选程序或快捷方式', start, '程序或快捷方式 (*.exe *.lnk)')
        if not path:
            return
        if path.lower().endswith('.lnk'):
            target = resolve_lnk(path)
            if not target.lower().endswith('.exe'):
                QMessageBox.warning(self, '加程序', '这个快捷方式指向的不是程序（.exe），没法按程序分流')
                return
            path = target
        name = path.replace('/', '\\').rsplit('\\', 1)[-1]
        try:
            W.process_rule(name, 'DIRECT')
        except W.PlanError as e:
            QMessageBox.warning(self, '加程序', str(e))
            return
        if name.lower() in GENERIC_EXES:
            ans = QMessageBox.question(
                self, '加程序', f'{name} 是系统通用程序，很多别的程序、脚本都通过它联网，'
                f'按它分流会一起改变这些流量的线路。\n\n确定要按 {name} 分流吗？')
            if ans != QMessageBox.Yes:
                return
        got = self._ask_line('加程序', name)
        if got:
            self._add_rule('加程序', 'process', name, got[1], got[2])

    # ----- 待应用列表 -----
    def _source_texts(self):
        return self.state.source_texts()

    def _try(self, new):
        """离线试算一遍；通过返回 True，不通过弹窗说明原因。"""
        try:
            main, over, grp = self._source_texts()
            with self.state.lock:
                rt_groups = list((self.state.runtime or {}).get('proxy-groups') or [])
            W.build(main, over, self._texts(), new, grp, rt_groups)
        except W.PlanError as e:
            QMessageBox.warning(self, '不能这样改', str(e))
            return False
        except (OSError, KeyError, TypeError) as e:
            QMessageBox.warning(self, '不能这样改', safe.redact(f'{type(e).__name__}: {e}'))
            return False
        return True

    def queue(self, ops, for_text):
        """加入待应用列表。同一条规则只留最后一次修改（for_text 相同的旧改动换掉）；先离线试算，不通过不加。"""
        ops = [dict(o, **{'for': for_text}) for o in ops]
        new = [o for o in self.pending if o.get('for') != for_text] + ops
        if not self._try(new):
            return False
        self.pending = new
        self.render_pending()
        self.render_rules()
        return True

    def undo_for(self, text):
        self.pending = [o for o in self.pending if o.get('for') != text]
        self.render_pending()
        self.render_rules()

    def undo(self):
        """撤销选中的改动；同一条规则的几项改动（如新建分组 + 改线路）一起撤。"""
        rows = {self.pend_list.row(i) for i in self.pend_list.selectedItems()}
        fors = {self.pending[r].get('for') for r in rows} - {None}
        self.pending = [o for i, o in enumerate(self.pending) if i not in rows and o.get('for') not in fors]
        self.render_pending()
        self.render_rules()

    def clear_pending(self):
        self.pending = []
        self.render_pending()
        self.render_rules()

    def render_pending(self):
        self.pend_list.clear()
        sel = self._sel_now_all()
        for op in self.pending:
            self.pend_list.addItem(QListWidgetItem(describe_op(op, sel)))
        self.pend_lab.setText(f'待应用的改动：{len(self.pending)} 项')
        self.pend_box.setVisible(bool(self.pending) or self.busy)
        for b in (self.btn_undo, self.btn_clear, self.btn_apply):
            b.setEnabled(bool(self.pending) and not self.busy)
        for b in (self.btn_site, self.btn_prog, self.btn_refresh):
            b.setEnabled(not self.busy)

    # ----- 应用 -----
    def apply(self):
        if not self.pending or self.busy:
            return
        self.close_editor()
        if self.state.demo:
            QMessageBox.information(self, '演示模式', '当前为演示模式，不会写入配置文件或重新加载 Clash。')
            return
        sel = self._sel_now_all()
        lines = '\n'.join('· ' + describe_op(o, sel) for o in self.pending)
        ans = QMessageBox.question(
            self, '应用改动',
            f'将应用以下 {len(self.pending)} 项改动：\n\n{lines}\n\n'
            f'过程：先在临时内核里验证 → 写入配置并重新加载 Clash → 抽查{config.current().locked_label}流量和新规则。\n'
            '重新加载时现有连接会断开几秒。任何一项检查不通过都会自动恢复原配置。\n\n确定应用吗？')
        if ans != QMessageBox.Yes:
            return
        self.busy = True
        self.render_pending()
        ops = [dict(o) for o in self.pending]
        say = lambda m: _bridge.done.emit(self._progress, m)
        run_bg(lambda: apply_mod.apply(self.state.api, ops, say), self._applied, self._apply_failed)

    def _progress(self, msg):
        self.lab.setText(msg)
        self.status(msg)

    def _finish(self):
        self.busy = False
        self.render_pending()
        self.refresh()

    def _applied(self, res):
        detail = '\n'.join('· ' + s for s in res['summary'])
        if res['ok']:
            self.pending = []
            text = f'已应用 {len(res["summary"])} 项改动：\n{detail}\n\n备份：{res["backup"]}'
            if res['warnings']:
                text += '\n\n提示：\n' + '\n'.join('· ' + w for w in res['warnings'])
            QMessageBox.information(self, '应用完成', safe.redact(text))
        else:
            head = '改动没有生效，原配置已恢复。' if res['rolled_back'] else '改动没有写入，配置保持原样。'
            text = head + '\n\n原因：\n' + '\n'.join('· ' + p for p in res['problems'])
            if res['backup']:
                text += f'\n\n备份：{res["backup"]}'
            QMessageBox.warning(self, '应用未成功', safe.redact(text))
        self.status('应用完成' if res['ok'] else '应用未成功')
        self._finish()

    def _apply_failed(self, msg):
        QMessageBox.warning(self, '应用未成功', '改动没有写入：' + msg)
        self.status('应用未成功')
        self._finish()


# ---------- 诊断与流向页：上面线路连通图，下面实时流向 ----------
class DiagFlowTab(QWidget):
    def __init__(self, state, status):
        super().__init__()
        self.state, self.status = state, status
        self.diag = DiagRunner(state, status)
        self.lines = LineStatus(self.diag)
        self.flow = FlowTab(state, status)
        self.lines.btn_nodes.clicked.connect(self.refresh_nodes)
        v = QVBoxLayout(self)
        v.setContentsMargins(16, 16, 16, 16)
        v.setSpacing(12)
        v.addWidget(self.lines)
        v.addWidget(self.flow, 1)

    def refresh_nodes(self):
        """“更新节点”：后台让内核马上测自动选节点的分组，不通的换掉，断开卡在坏节点上的旧连接。"""
        if self.state.demo:
            QMessageBox.information(self, '演示模式', '当前为演示模式，不会连接 Clash 测速或断开连接。')
            return
        btn = self.lines.btn_nodes
        btn.setEnabled(False)
        btn.setText('更新中…')
        self.status('正在更新节点：测自动选节点的分组（约 5～15 秒）…')

        def job():
            res = refresh_nodes.run(self.state.api)
            self.state.reload()          # 读回换过之后的节点，延迟列马上能看到
            return res

        def done(res):
            btn.setEnabled(True)
            btn.setText('更新节点')
            self.status(refresh_nodes.summary(res))
            self.flow.render()
            self.diag.start(False)       # 线路连通图也按新节点重测一遍

        def fail(msg):
            btn.setEnabled(True)
            btn.setText('更新节点')
            self.status('更新节点出错：' + msg)
        run_bg(job, done, fail)


def apply_app_style(app):
    """应用统一浅色界面样式（入口与离屏截图共用）。"""
    style.apply_theme(app)


# ---------- 主窗口 ----------
class MainWindow(QMainWindow):
    def __init__(self, demo_mode=False):
        super().__init__()
        app = QApplication.instance()
        if app is not None and not isinstance(app.style(), style.CleanLightStyle):
            apply_app_style(app)
        cfg = config.current()
        self.demo_mode = bool(demo_mode)
        self.setWindowTitle(f'{cfg.app_name}（演示模式）' if self.demo_mode else cfg.app_name)
        self.resize(1160, 780)
        self.setMinimumSize(960, 620)
        self.state = State(demo_mode=self.demo_mode)
        self.settings = dict(app_settings.DEFAULTS) if self.demo_mode else app_settings.load()
        self.tray = None
        self.quitting = False       # True：真的要退出（托盘菜单“退出”或设置是直接退出）
        self.hidden_at = None       # 缩到托盘的时刻（time.time()）
        self.started = time.time()  # 面板启动时刻（点左上角小火图标看已运行多久）
        status = self.statusBar().showMessage
        self.main_tab = DiagFlowTab(self.state, status)
        self.diag, self.flow = self.main_tab.diag, self.main_tab.flow
        self.rules = RulesTab(self.state, status)
        self.diag.listeners.append(self.rules.on_diag)
        self.diag.listeners.append(self.flow.on_diag)
        self.rules.tracker = self.flow.tracker
        self.flow.listeners.append(self.rules.on_flows)
        from .lines_tab import LinesTab      # lines_tab 用到本模块的小工具，放这里导入免得循环
        self.lines = LinesTab(self.state, status)

        host = QWidget()
        host.setObjectName('centralHost')
        root = QHBoxLayout(host)
        root.setContentsMargins(0, 0, 0, 0)
        root.setSpacing(0)

        sidebar = QFrame()
        sidebar.setObjectName('sidebar')
        sidebar.setFixedWidth(180)
        sv = QVBoxLayout(sidebar)
        sv.setContentsMargins(0, 20, 0, 16)
        sv.setSpacing(16)

        brand = QHBoxLayout()
        brand.setContentsMargins(20, 0, 16, 4)
        brand.setSpacing(10)
        icon_lab = ClickLabel()
        icon_lab.setPixmap(style.make_brand_pixmap(26))
        icon_lab.setFixedSize(26, 26)
        icon_lab.setCursor(Qt.PointingHandCursor)
        icon_lab.setToolTip('点一下看面板已运行多久')
        icon_lab.clicked.connect(lambda: self.show_uptime(icon_lab))
        title_lab = QLabel(cfg.app_name)
        title_lab.setObjectName('brandTitle')
        brand.addWidget(icon_lab)
        brand.addWidget(title_lab, 1)
        sv.addLayout(brand)

        nav = QListWidget()
        nav.setObjectName('navList')
        nav.setItemDelegate(style.NavItemDelegate(nav))
        nav.setMouseTracking(True)
        nav.setHorizontalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        nav.setVerticalScrollBarPolicy(Qt.ScrollBarAlwaysOff)
        nav.addItem(QListWidgetItem(style.make_nav_icon('flow'), '诊断与流向'))
        nav.addItem(QListWidgetItem(style.make_nav_icon('rules'), '分流列表'))
        nav.addItem(QListWidgetItem(style.make_nav_icon('node'), '特定节点'))
        nav.setSpacing(4)
        sv.addWidget(nav, 1)

        gear = QPushButton('设置')
        gear.setObjectName('gearBtn')
        gear.setIcon(style.make_nav_icon('gear'))
        gear.setIconSize(QSize(18, 18))
        gear.setCursor(Qt.PointingHandCursor)
        gear.setToolTip('面板设置：关闭窗口时退出还是缩到托盘')
        gear.clicked.connect(self.open_settings)
        gl = QHBoxLayout()
        gl.setContentsMargins(10, 0, 10, 0)
        gl.addWidget(gear)
        sv.addLayout(gl)

        stack = QStackedWidget()
        stack.setObjectName('contentStack')
        stack.addWidget(self.main_tab)
        stack.addWidget(self.rules)
        stack.addWidget(self.lines)
        nav.currentRowChanged.connect(stack.setCurrentIndex)
        self.nav = nav
        self.stack = stack
        self.flow.on_edit = self._edit_from_flow
        stack.currentChanged.connect(lambda i: self.flow.render() if stack.widget(i) is self.main_tab else None)
        nav.setCurrentRow(0)

        root.addWidget(sidebar)
        root.addWidget(stack, 1)
        self.setCentralWidget(host)
        if self.demo_mode:
            self.load_demo_sync()
        else:
            QTimer.singleShot(500, lambda: self.diag.start(False))
            QTimer.singleShot(1500, self._restore_choices)
            self._sync_tray()

    def load_demo_sync(self, fixed_broken=True):
        """演示模式下同步填充全部三个标签页的数据（不启后台线程、不写文件）。"""
        self.state.reload()
        self.diag.load_demo(detailed=False, fixed_broken=fixed_broken)
        self.flow.load_demo()
        self.rules.load_demo()
        self.lines.load_demo()
        self.statusBar().showMessage('演示模式：所有数据均为内置示例，不会连接或修改 Clash')

    def show_uptime(self, anchor):
        """点左上角小火图标：在图标下方显示面板这次启动后已运行多久。"""
        text = bjtime.uptime_text(self.started, time.time())
        QToolTip.showText(anchor.mapToGlobal(QPoint(0, anchor.height() + 4)), text, anchor)
        self.statusBar().showMessage(text.replace(chr(10), '，'))

    def _edit_from_flow(self, row):
        """实时流向里“修改分流规则…”：改动进了待应用列表就跳到分流列表页，由用户检查后点应用。"""
        if self.rules.edit_from_flow(row):
            self.nav.setCurrentRow(1)
            self.statusBar().showMessage('已加入待应用的改动，检查后点“应用”')

    def _restore_choices(self):
        """启动时把“选-”分组的节点选择按记录补回去（Clash 重启后可能丢了）。"""
        def done(res):
            if res:
                self.statusBar().showMessage('已恢复选节点记录：' + '、'.join(g for g, _ in res))
                self.rules.refresh()
        run_bg(lambda: choices.restore(self.state.api), done,
               lambda m: self.statusBar().showMessage('选节点记录没能恢复：' + m))

    # ----- 设置、托盘 -----
    def open_settings(self):
        dlg = QDialog(self)
        dlg.setWindowTitle('设置')
        dlg.setMinimumWidth(440)
        v = QVBoxLayout(dlg)
        v.setContentsMargins(20, 18, 20, 14)
        v.setSpacing(8)
        v.addWidget(QLabel('点窗口右上角的关闭按钮时：'))
        r_exit = QRadioButton('直接退出面板')
        r_tray = QRadioButton('缩到右下角托盘，在后台继续运行')
        (r_tray if self.settings['close_action'] == app_settings.CLOSE_TRAY else r_exit).setChecked(True)
        v.addWidget(r_exit)
        v.addWidget(r_tray)
        note = QLabel('单击托盘里的小火图标打开面板，右击它选“退出”才真正退出。\n'
                      '后台运行时暂停实时流向和线路检测，内存约 100 MB。')
        note.setObjectName('mutedLabel')
        note.setWordWrap(True)
        v.addWidget(note)
        if not QSystemTrayIcon.isSystemTrayAvailable():
            r_tray.setEnabled(False)
            note.setText('这台电脑现在没有可用的托盘区，只能直接退出。')
        bb = QDialogButtonBox(QDialogButtonBox.Ok | QDialogButtonBox.Cancel)
        bb.button(QDialogButtonBox.Ok).setText('保存')
        bb.button(QDialogButtonBox.Cancel).setText('取消')
        bb.accepted.connect(dlg.accept)
        bb.rejected.connect(dlg.reject)
        v.addWidget(bb)
        if dlg.exec() != QDialog.Accepted:
            return
        action = app_settings.CLOSE_TRAY if r_tray.isChecked() else app_settings.CLOSE_EXIT
        if self.demo_mode:
            QMessageBox.information(self, '演示模式', '当前为演示模式，设置仅作展示，不会写入本地文件。')
            return
        try:
            self.settings = app_settings.update(close_action=action)
        except OSError as e:
            QMessageBox.warning(self, '设置', '设置没能保存：' + safe.redact(str(e)))
            return
        self._sync_tray()
        self.statusBar().showMessage('已保存：关闭窗口时' + ('缩到托盘' if action == app_settings.CLOSE_TRAY else '直接退出'))

    def _tray_mode(self):
        return (self.settings['close_action'] == app_settings.CLOSE_TRAY
                and QSystemTrayIcon.isSystemTrayAvailable())

    def _sync_tray(self):
        """托盘模式下托盘里一直有小火图标；直接退出模式下不放。"""
        if not self._tray_mode():
            if self.tray is not None:
                self.tray.hide()
            return
        if self.tray is None:
            icon = QApplication.windowIcon()
            if icon.isNull():
                icon = QIcon(style.make_brand_pixmap(32))
            self.tray = QSystemTrayIcon(icon, self)
            self.tray.setToolTip('网络面板')
            menu = QMenu(self)
            menu.addAction('显示面板', self.show_from_tray)
            menu.addSeparator()
            menu.addAction('退出', self.quit_app)
            self.tray.setContextMenu(menu)
            self.tray_menu = menu
            self.tray.activated.connect(
                lambda r: self.show_from_tray() if r in (QSystemTrayIcon.Trigger, QSystemTrayIcon.DoubleClick) else None)
        self.tray.show()

    def hide_to_tray(self):
        self.hide()
        self.hidden_at = time.time()
        self.flow.timer.stop()
        self.diag.timer.stop()
        self.lines.timer.setInterval(HIDDEN_SWEEP_MS)
        if not self.settings.get('tray_tip_shown') and self.tray is not None:
            self.tray.showMessage('网络面板还在后台运行', '单击托盘里的小火图标打开；右击它选“退出”才会真正退出。',
                                  QSystemTrayIcon.Information, 6000)
            try:
                self.settings = app_settings.update(tray_tip_shown=True)
            except OSError:
                pass

    def show_from_tray(self):
        """把窗口叫到前面：从托盘恢复、从最小化恢复、或已经开着就提到最前面。"""
        was_hidden = not self.isVisible()
        if was_hidden or self.isMinimized():
            self.showNormal()
        self.raise_()
        self.activateWindow()
        if not was_hidden:
            return
        away = time.time() - (self.hidden_at or time.time())
        self.hidden_at = None
        from .lines_tab import SWEEP_MS
        self.lines.timer.setInterval(SWEEP_MS)
        self.flow.timer.start(FLOW_INTERVAL_MS)
        self.flow.poll()
        self.diag.timer.start(LIGHT_INTERVAL_MS)
        if away * 1000 >= LIGHT_INTERVAL_MS:
            self.diag.start(False)

    def quit_app(self):
        self.quitting = True
        self.close()

    def closeEvent(self, e):
        if not self.quitting and self._tray_mode():
            e.ignore()
            self.hide_to_tray()
            return
        for w in (self.diag, self.flow, self.lines):
            w.timer.stop()
        if self.tray is not None:
            self.tray.hide()
        super().closeEvent(e)
        QApplication.quit()


def main(demo_mode=False, selftest=False):
    global _bridge
    app = QApplication.instance() or QApplication(sys.argv)
    apply_app_style(app)
    app.setQuitOnLastWindowClosed(False)
    _bridge = _Bridge()
    _bridge.done.connect(_deliver)
    try:
        w = MainWindow(demo_mode=demo_mode)
    except Exception as e:
        if selftest:
            print('启动失败:', safe.redact(f'{type(e).__name__}: {e}'), file=sys.stderr)
        else:
            QMessageBox.critical(None, config.current().app_name, '启动失败：' + safe.redact(f'{type(e).__name__}: {e}'))
        return 1
    if selftest:
        w.show()
        app.processEvents()
        ok = (w.flow.table.rowCount() > 0 and w.rules.tree.topLevelItemCount() > 0
              and w.lines.table.rowCount() > 0 and w.main_tab.lines.grid.count() > 0)
        w.quitting = True
        w.close()
        app.processEvents()
        return 0 if ok else 2
    w.show()
    return app.exec()
