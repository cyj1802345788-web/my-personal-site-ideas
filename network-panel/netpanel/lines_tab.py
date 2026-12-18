"""“特定节点”页：粘贴网址，选直连 / 固定线路 / 默认线路某个节点，单独开一个 Edge 窗口（逻辑在 edge_line.py）。"""
from PySide6.QtCore import Qt, QTimer
from PySide6.QtWidgets import (QAbstractItemView, QButtonGroup, QFrame, QGridLayout, QHBoxLayout, QHeaderView, QLabel,
                               QLineEdit, QMessageBox, QPushButton, QTableWidgetItem, QVBoxLayout, QWidget)

from . import config, demo, style
from . import edge_line as E
from .nodes import node_label, node_latency
from .ui import _add_card_title, line_color, make_table, run_bg

SWEEP_MS = 3000
SEG_QSS = ('QPushButton { background: #FFFFFF; border: 1px solid #D9DCE1; border-radius: 0px; padding: 5px 16px;'
           ' color: #1F2329; }'
           'QPushButton:hover { background: #F5F6F8; }'
           'QPushButton:checked { background: #FFF4EC; border-color: #FF7A26; color: #FF7A26; font-weight: 600; }'
           'QPushButton#segL { border-top-left-radius: 6px; border-bottom-left-radius: 6px; }'
           'QPushButton#segR { border-top-right-radius: 6px; border-bottom-right-radius: 6px; }')
OK_QSS = 'color: #16A34A; font-weight: 600;'
BAD_QSS = 'color: #DC2626; font-weight: 600;'


def _muted(text):
    lab = QLabel(text)
    lab.setObjectName('mutedLabel')
    return lab


def exit_text(ip, loc, ms=None):
    s = f'{ip}（{E.loc_name(loc)}）' if loc else str(ip)
    return s + (f' · 用时 {ms / 1000:.1f} 秒' if ms is not None else '')


class LinesTab(QWidget):
    COLS = ['线路', '节点', '出口 IP', '网址', '浏览数据', '打开时间', '']

    def __init__(self, state, status):
        super().__init__()
        self.state, self.status = state, status
        self.busy = False
        self.sweeping = False
        self.sessions = []
        self.shown_ids = None
        cfg = config.current()
        last = {} if state.demo else E.load_last()

        v = QVBoxLayout(self)
        v.setContentsMargins(16, 16, 16, 16)
        v.setSpacing(12)

        # ----- 上：打开一个窗口 -----
        card = QFrame()
        card.setObjectName('card')
        cv = QVBoxLayout(card)
        cv.setContentsMargins(18, 14, 18, 16)
        cv.setSpacing(14)
        top = QHBoxLayout()
        top.setSpacing(8)
        _add_card_title(top, '特定节点')
        top.addSpacing(8)
        top.addWidget(_muted('单独开一个 Edge 窗口，这个窗口的全部流量只走所选线路'), 1)
        cv.addLayout(top)

        g = QGridLayout()
        g.setHorizontalSpacing(12)
        g.setVerticalSpacing(12)
        g.setColumnStretch(1, 1)
        g.addWidget(QLabel('网址'), 0, 0)
        self.url = QLineEdit()
        self.url.setPlaceholderText('粘贴网址，如 https://example.com')
        self.url.setClearButtonEnabled(True)
        self.url.returnPressed.connect(self.open_window)
        g.addWidget(self.url, 0, 1)

        g.addWidget(QLabel('线路'), 1, 0)
        row = QHBoxLayout()
        row.setSpacing(0)
        self.seg = QButtonGroup(self)
        self.seg.setExclusive(True)
        self.seg_btns = {}
        line_names = E.lines_tuple()
        for i, t in enumerate(line_names):
            b = QPushButton(t)
            b.setCheckable(True)
            b.setObjectName('segL' if i == 0 else 'segR' if i == len(line_names) - 1 else 'segM')
            b.setStyleSheet(SEG_QSS)
            self.seg.addButton(b)
            self.seg_btns[t] = b
            row.addWidget(b)
        self.seg_btns.get(last.get('line'), self.seg_btns[E.line_sub()]).setChecked(True)
        self.seg.buttonToggled.connect(lambda *_: self._sync())
        row.addSpacing(12)
        self.node = style.StyledComboBox()
        self.node.setFixedWidth(290)
        self.node.setMaxVisibleItems(20)
        self.node.view().setMinimumWidth(290)
        self.want_node = last.get('node')
        row.addWidget(self.node)
        row.addSpacing(10)
        self.node_hint = _muted(f'只在选{cfg.sub_name}时可选；不通的节点标“（不通）”')
        row.addWidget(self.node_hint)
        row.addStretch(1)
        g.addLayout(row, 1, 1)

        g.addWidget(QLabel('浏览数据'), 2, 0)
        drow = QHBoxLayout()
        drow.setSpacing(10)
        self.private = style.StyledCheckBox('无痕（关掉窗口后清空登录和记录）')
        self.private.setChecked(bool(last.get('private')))
        drow.addWidget(self.private)
        drow.addWidget(_muted('不勾：这条线路的登录状态保留到下次；和平时的 Edge 互不相通'))
        drow.addStretch(1)
        g.addLayout(drow, 2, 1)
        cv.addLayout(g)

        brow = QHBoxLayout()
        brow.setSpacing(8)
        self.btn_open = QPushButton('用 Edge 打开')
        self.btn_open.setObjectName('primaryBtn')
        self.btn_open.setToolTip('先经所选线路查一次出口 IP，通了再打开 Edge')
        self.btn_open.clicked.connect(self.open_window)
        self.btn_probe = QPushButton('只查出口 IP')
        self.btn_probe.setToolTip('只查这条线路现在通不通、出口在哪，不开浏览器')
        self.btn_probe.clicked.connect(self.probe)
        brow.addWidget(self.btn_open)
        brow.addWidget(self.btn_probe)
        brow.addSpacing(10)
        self.result = QLabel('')
        self.result.setWordWrap(True)
        self.result.setTextInteractionFlags(Qt.TextSelectableByMouse)
        brow.addWidget(self.result, 1)
        cv.addLayout(brow)
        self.tun_warn = QLabel(f'Clash 开着 TUN 模式：{cfg.direct_name}和{cfg.sub_name}的私有入口发出的流量可能被 Clash 接管，'
                               '以“只查出口 IP”的结果为准')
        self.tun_warn.setObjectName('warnLabel')
        self.tun_warn.setWordWrap(True)
        self.tun_warn.setVisible(False)
        cv.addWidget(self.tun_warn)
        v.addWidget(card)

        # ----- 下：已打开的窗口 -----
        card2 = QFrame()
        card2.setObjectName('card')
        c2 = QVBoxLayout(card2)
        c2.setContentsMargins(18, 14, 18, 16)
        c2.setSpacing(10)
        t2 = QHBoxLayout()
        t2.setSpacing(8)
        _add_card_title(t2, '已打开的窗口')
        t2.addSpacing(8)
        t2.addWidget(_muted('关掉 Edge 窗口后，这条线路的临时入口会自动停掉；关掉面板不影响已开的窗口'), 1)
        self.btn_close_all = QPushButton('全部关闭')
        self.btn_close_all.clicked.connect(self.close_all)
        t2.addWidget(self.btn_close_all)
        c2.addLayout(t2)
        self.table = make_table(self.COLS, stretch_col=3)
        self.table.setSelectionMode(QAbstractItemView.NoSelection)
        hd = self.table.horizontalHeader()
        hd.setSectionResizeMode(6, QHeaderView.Fixed)
        hd.resizeSection(6, 150)
        c2.addWidget(self.table, 1)
        self.empty = _muted('还没有打开的窗口')
        self.empty.setAlignment(Qt.AlignCenter)
        c2.addWidget(self.empty)
        v.addWidget(card2, 1)

        self.timer = QTimer(self)
        self.timer.timeout.connect(self.sweep)
        if state.demo:
            self.load_demo()
        else:
            self.timer.start(SWEEP_MS)
            QTimer.singleShot(300, self.sweep)
        self._sync()
        self._render()

    def load_demo(self):
        self.fill_nodes()
        self.sessions = demo.demo_sessions()
        self.shown_ids = None
        self._render()

    def _demo_tip(self, action):
        QMessageBox.information(self, '演示模式', f'当前为演示模式，不实际执行「{action}」（不会启动浏览器或本地内核）。')

    # ----- 节点框 -----
    def showEvent(self, e):
        super().showEvent(e)
        self.fill_nodes()
        if self.state.demo:
            return
        with self.state.lock:
            idx_empty = not self.state.idx.sub_nodes
        if idx_empty:
            run_bg(self.state.reload, lambda _: self.fill_nodes(), lambda m: None)

    def fill_nodes(self):
        pv = config.current().sub_provider
        with self.state.lock:
            idx = self.state.idx
            nodes = [n for n in idx.order if (not pv or idx.provider_of.get(n) == pv)] or list(idx.order)
            info = {n: node_latency(n, idx) for n in nodes}
            tun = bool(((self.state.runtime or {}).get('tun') or {}).get('enable'))
        cur = self.node.currentData() or self.want_node
        self.node.blockSignals(True)
        self.node.clear()
        for n in nodes:
            lat = info[n]
            if lat['ok'] is False:
                tail = '（不通）'
            elif lat['ms']:
                tail = f' · {lat["ms"]} ms'
            else:
                tail = ''
            self.node.addItem(' · '.join(node_label(n).rsplit(' ', 1)) + tail, n)
        i = self.node.findData(cur) if cur else -1
        if i < 0:
            i = next((k for k, n in enumerate(nodes) if info[n]['ok']), 0 if nodes else -1)
        self.node.setCurrentIndex(i)
        self.node.blockSignals(False)
        self.tun_warn.setVisible(tun)
        self._sync()

    def line(self):
        b = self.seg.checkedButton()
        return b.text() if b else E.line_sub()

    def _sync(self):
        is_sub = self.line() == E.line_sub()
        self.node.setEnabled(is_sub and not self.busy)
        self.node_hint.setVisible(is_sub)
        for b in (self.btn_open, self.btn_probe):
            b.setEnabled(not self.busy)

    def _choice(self):
        line = self.line()
        node = self.node.currentData() if line == E.line_sub() else None
        if line == E.line_sub() and not node:
            self._say(f'先选一个{E.line_sub()}节点（节点列表空的话，稍等几秒再试）', False)
            return None
        return line, node

    def _say(self, text, ok=None):
        self.result.setText(text)
        self.result.setStyleSheet(OK_QSS if ok else BAD_QSS if ok is False else '')

    def _what(self, line, node):
        return f'{line} {node_label(node)}' if node else line

    def _start(self, msg):
        self.busy = True
        self._sync()
        self._say(msg)

    def _end(self):
        self.busy = False
        self._sync()

    # ----- 查出口 / 打开 -----
    def probe(self):
        if self.state.demo:
            self._demo_tip('只查出口 IP')
            return
        c = self._choice()
        if not c or self.busy:
            return
        line, node = c
        with self.state.lock:
            rt = self.state.runtime
        self._start(f'正在经 {self._what(line, node)} 查出口…')

        def done(res):
            self._end()
            ip, loc, ms = res
            self._say(f'{self._what(line, node)} 通：出口 IP {exit_text(ip, loc, ms)}', True)

        def fail(msg):
            self._end()
            self._say(f'{self._what(line, node)} 不通：{msg}', False)
        run_bg(lambda: self._need_rt(rt) and E.probe(line, node, self._rt()), done, fail)

    def _need_rt(self, rt):
        if rt is None:
            self.state.reload()
        return True

    def _rt(self):
        with self.state.lock:
            return self.state.runtime

    def open_window(self):
        if self.state.demo:
            self._demo_tip('用 Edge 打开')
            return
        c = self._choice()
        if not c or self.busy:
            return
        line, node = c
        try:
            url = E.normalize_url(self.url.text())
        except ValueError as e:
            self._say(str(e), False)
            return
        private = self.private.isChecked()
        E.save_last({'line': line, 'node': node or self.want_node, 'private': private})
        if node:
            self.want_node = node
        with self.state.lock:
            rt = self.state.runtime
        self._start(f'正在经 {self._what(line, node)} 查出口，通了就打开 Edge…')

        def done(res):
            self._end()
            s, note = res
            self._say(f'已打开：出口 IP {exit_text(s["ip"], s["loc"], s.get("ms"))}' + (f'。{note}' if note else ''), True)
            self.status(f'已用 Edge 打开 {E.short_url(url)}（{self._what(line, node)}）')
            self.sweep()

        def fail(msg):
            self._end()
            self._say(f'没有打开：{msg}', False)
        run_bg(lambda: self._need_rt(rt) and E.open_window(line, node, url, private, self._rt()), done, fail)

    # ----- 已打开的窗口 -----
    def sweep(self):
        if self.state.demo or self.sweeping:
            return
        self.sweeping = True

        def done(res):
            self.sweeping = False
            alive, gone = res
            self.sessions = alive
            for s in gone:
                self.status(f'特定节点窗口已关闭：{self._what(s["line"], s.get("node"))}，临时入口已停')
            self._render()

        def fail(msg):
            self.sweeping = False
        run_bg(E.sweep, done, fail)

    def _render(self):
        ids = [s['id'] for s in self.sessions]
        self.empty.setVisible(not ids)
        self.table.setVisible(bool(ids))
        self.btn_close_all.setEnabled(bool(ids))
        if ids == self.shown_ids:
            return
        self.shown_ids = ids
        t = self.table
        t.setRowCount(0)
        t.setRowCount(len(self.sessions))
        for r, s in enumerate(self.sessions):
            vals = (s['line'], E.line_text(s), exit_text(s.get('ip'), s.get('loc')), E.short_url(s['url']),
                    '无痕' if s.get('private') else '保留', s.get('opened', ''))
            for c, txt in enumerate(vals):
                it = QTableWidgetItem(txt)
                if c == 0:
                    bg = line_color(s['line'])
                    if bg is not None:
                        it.setBackground(bg)
                if c == 3:
                    it.setToolTip(s['url'])
                t.setItem(r, c, it)
            cell = QWidget()
            h = QHBoxLayout(cell)
            h.setContentsMargins(4, 2, 4, 2)
            h.setSpacing(4)
            for label, fn in (('切到前面', self.front), ('关闭', self.close_one)):
                b = QPushButton(label)
                b.setObjectName('inlineCancelBtn')
                b.clicked.connect(lambda _=False, sid=s['id'], f=fn: QTimer.singleShot(0, lambda: f(sid)))
                h.addWidget(b)
            t.setCellWidget(r, 6, cell)

    def front(self, sid):
        if self.state.demo:
            self._demo_tip('切到前面')
            return
        if not E.bring_to_front(sid):
            self.status('没找到这个 Edge 窗口，可能刚关掉')
            self.sweep()

    def close_one(self, sid):
        if self.state.demo:
            self._demo_tip('关闭窗口')
            return
        self.status('正在关闭特定节点窗口…')

        def done(s):
            if s:
                self.status(f'已关闭：{self._what(s["line"], s.get("node"))}，临时入口已停')
            self.sweep()
        run_bg(lambda: E.close_window(sid), done, lambda m: self.status('关闭出错：' + m))

    def close_all(self):
        if self.state.demo:
            self._demo_tip('全部关闭')
            return
        ids = [s['id'] for s in self.sessions]
        if not ids:
            return
        self.status(f'正在关闭 {len(ids)} 个特定节点窗口…')

        def done(_):
            self.status('特定节点窗口已全部关闭')
            self.sweep()
        run_bg(lambda: [E.close_window(i) for i in ids], done, lambda m: self.status('关闭出错：' + m))
