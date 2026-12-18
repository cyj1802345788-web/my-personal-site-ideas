"""网络面板外观样式：浅色扁平风格、暖橙强调色、卡片化布局与自定义轻量绘制。"""
import math

from PySide6.QtCore import QEvent, QObject, QPointF, QRect, QRectF, QSize, Qt, Signal
from PySide6.QtGui import QBrush, QColor, QFont, QFontMetricsF, QIcon, QPainter, QPainterPath, QPalette, QPen, QPixmap
from PySide6.QtWidgets import (QCheckBox, QComboBox, QHeaderView, QProxyStyle, QStyle,
                               QStyleOptionViewItem, QStyledItemDelegate, QTreeWidget)

from . import config

# ---------- 色彩系统（固定浅色，不跟随系统深色模式） ----------
BG_APP = '#F5F6F8'           # 右侧主内容区极浅灰底
BG_CARD = '#FFFFFF'          # 卡片与侧边栏纯白底
BG_SUBTLE = '#F7F8FA'        # 表头、节点胶囊、弱悬停底
BG_GROUP = '#F3F5F8'         # 分流列表分组小标题底色
BORDER_LIGHT = '#E8EAEE'     # 卡片与分隔线细边框
BORDER_INPUT = '#DCDFE6'     # 输入框与次要按钮边框
ROW_DIVIDER = '#F0F2F5'      # 表格行间细横线

TEXT_PRIMARY = '#1F2329'     # 主文字
TEXT_SECONDARY = '#646A73'   # 次级文字
TEXT_MUTED = '#8F959E'       # 弱提示 / 时间 / 序号

# 主强调色：火绒风格暖橙（导航选中、主按钮“应用”、输入焦点边框）
ACCENT = '#FF7A26'
ACCENT_HOVER = '#F26A14'
ACCENT_PRESSED = '#DF5C0B'
ACCENT_SOFT = '#FFF4EC'
ACCENT_BORDER = '#FFD4B8'

# 状态与语义色
OK_COLOR = QColor('#16A34A')       # 正常 / 连通绿
OK_BG = QColor('#ECFDF3')
BAD_COLOR = QColor('#DC2626')      # 故障 / 不通 / 网速 0 的红 “--”
BAD_BG = QColor('#FEF2F2')
GREY_COLOR = QColor('#8F959E')     # “--” / 锁定 / 受保护 / 无法判断
GREY_BG = QColor('#F3F4F6')

# 倍率 > 1 醒目色：深琥珀棕橙（与主强调色明快暖橙 #FF7A26 明显区分）
MULT_COLOR = QColor('#B45309')
MULT_BG = QColor('#FEF3C7')

# 线路徽章配色（背景，前景）：从当前配置动态读取
def line_badge_colors(text):
    pair = config.current().badge_colors.get(text)
    if pair:
        return QColor(pair[0]), QColor(pair[1])
    return QColor(BG_SUBTLE), QColor(TEXT_SECONDARY)

# 节点胶囊配色（线路连通图）
NODE_PILL_BG = QColor('#F7F8FA')
NODE_PILL_BORDER = QColor('#E2E6EC')
NODE_PILL_TEXT = QColor(TEXT_PRIMARY)


# ---------- 纯 QPainter 极简矢量图标（无外部素材） ----------
def make_brand_pixmap(size=26):
    """左侧栏顶部极简几何网络图标（暖橙圆角方块 + 白色连线节点）。"""
    pm = QPixmap(size, size)
    pm.fill(Qt.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.Antialiasing)
    p.setPen(Qt.NoPen)
    p.setBrush(QColor(ACCENT))
    p.drawRoundedRect(QRectF(1, 1, size - 2, size - 2), 7, 7)

    # 极简三点连通折线
    pen = QPen(QColor('#FFFFFF'), 1.9, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin)
    p.setPen(pen)
    p1 = QPointF(size * 0.27, size * 0.63)
    p2 = QPointF(size * 0.50, size * 0.36)
    p3 = QPointF(size * 0.73, size * 0.58)
    p.drawLine(p1, p2)
    p.drawLine(p2, p3)
    p.setBrush(QColor('#FFFFFF'))
    p.setPen(Qt.NoPen)
    for pt in (p1, p2, p3):
        p.drawEllipse(pt, 2.3, 2.3)
    p.end()
    return pm


def _draw_nav_pixmap(kind, color, size=18):
    pm = QPixmap(size, size)
    pm.fill(Qt.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.Antialiasing)
    pen = QPen(QColor(color), 1.65, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin)
    p.setPen(pen)
    p.setBrush(Qt.NoBrush)
    if kind == 'flow':
        # 极简网络连通折线 / 脉搏图形
        path = QPainterPath()
        path.moveTo(2.0, size * 0.54)
        path.lineTo(size * 0.30, size * 0.54)
        path.lineTo(size * 0.44, size * 0.24)
        path.lineTo(size * 0.60, size * 0.76)
        path.lineTo(size * 0.74, size * 0.46)
        path.lineTo(size - 2.0, size * 0.46)
        p.drawPath(path)
    elif kind == 'node':
        # 瞄准圈：指定一个节点
        c = size / 2.0
        p.drawEllipse(QPointF(c, c), size * 0.34, size * 0.34)
        p.drawEllipse(QPointF(c, c), 2.0, 2.0)
        for a, b in (((c, 1.5), (c, 4.6)), ((c, size - 4.6), (c, size - 1.5)),
                     ((1.5, c), (4.6, c)), ((size - 4.6, c), (size - 1.5, c))):
            p.drawLine(QPointF(*a), QPointF(*b))
    elif kind == 'gear':
        # 齿轮：8 个齿的外轮廓 + 中间小圆
        c = size / 2.0
        r_out, r_in, n = size * 0.44, size * 0.33, 8
        path = QPainterPath()
        for i in range(n * 4):
            a = math.pi * 2 * (i - 0.5) / (n * 4)
            r = r_out if i % 4 in (1, 2) else r_in
            pt = QPointF(c + r * math.cos(a), c + r * math.sin(a))
            path.moveTo(pt) if i == 0 else path.lineTo(pt)
        path.closeSubpath()
        p.drawPath(path)
        p.drawEllipse(QPointF(c, c), size * 0.13, size * 0.13)
    else:
        # 极简三条分流规则滑块图形
        for y_ratio, dot_ratio in ((0.28, 0.34), (0.52, 0.68), (0.76, 0.46)):
            y = size * y_ratio
            dx = size * dot_ratio
            p.drawLine(QPointF(2.5, y), QPointF(dx - 2.4, y))
            p.drawLine(QPointF(dx + 2.4, y), QPointF(size - 2.5, y))
            p.drawEllipse(QPointF(dx, y), 2.1, 2.1)
    p.end()
    return pm


def make_nav_icon(kind):
    icon = QIcon()
    icon.addPixmap(_draw_nav_pixmap(kind, TEXT_SECONDARY), QIcon.Normal, QIcon.Off)
    icon.addPixmap(_draw_nav_pixmap(kind, ACCENT), QIcon.Selected, QIcon.Off)
    icon.addPixmap(_draw_nav_pixmap(kind, ACCENT), QIcon.Active, QIcon.Off)
    return icon


# ---------- 轻量自定义 ProxyStyle：清晰复选框对勾、下拉箭头、树展开箭头 ----------
class CleanLightStyle(QProxyStyle):
    def __init__(self):
        super().__init__('Fusion')

    def drawPrimitive(self, elem, opt, p, widget=None):
        if elem == QStyle.PE_FrameFocusRect:
            return  # 去掉难看的虚线焦点框

        if elem == QStyle.PE_IndicatorCheckBox:
            p.save()
            p.setRenderHint(QPainter.Antialiasing)
            r = QRectF(opt.rect).adjusted(1.5, 1.5, -1.5, -1.5)
            checked = bool(opt.state & QStyle.State_On)
            enabled = bool(opt.state & QStyle.State_Enabled)
            hover = bool(opt.state & QStyle.State_MouseOver)
            if checked:
                fill = QColor(ACCENT) if enabled else QColor('#FFB98C')
                p.setPen(Qt.NoPen)
                p.setBrush(fill)
                p.drawRoundedRect(r, 3.5, 3.5)
                pen = QPen(QColor('#FFFFFF'), 1.8, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin)
                p.setPen(pen)
                p.drawLine(QPointF(r.left() + r.width() * 0.22, r.top() + r.height() * 0.52),
                           QPointF(r.left() + r.width() * 0.43, r.top() + r.height() * 0.72))
                p.drawLine(QPointF(r.left() + r.width() * 0.43, r.top() + r.height() * 0.72),
                           QPointF(r.left() + r.width() * 0.78, r.top() + r.height() * 0.28))
            else:
                border = QColor(ACCENT) if (hover and enabled) else QColor('#C5CAD3')
                p.setPen(QPen(border, 1.2))
                p.setBrush(QColor('#FFFFFF') if enabled else QColor('#F5F6F8'))
                p.drawRoundedRect(r, 3.5, 3.5)
            p.restore()
            return

        if elem == QStyle.PE_IndicatorArrowDown:
            p.save()
            p.setRenderHint(QPainter.Antialiasing)
            cx = opt.rect.center().x()
            cy = opt.rect.center().y()
            color = QColor(TEXT_SECONDARY) if (opt.state & QStyle.State_Enabled) else QColor('#C0C4CC')
            p.setPen(QPen(color, 1.5, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
            p.drawLine(QPointF(cx - 3.5, cy - 1.5), QPointF(cx, cy + 2.0))
            p.drawLine(QPointF(cx, cy + 2.0), QPointF(cx + 3.5, cy - 1.5))
            p.restore()
            return

        if elem == QStyle.PE_IndicatorBranch:
            has_children = bool(opt.state & QStyle.State_Children)
            p.save()
            p.setRenderHint(QPainter.Antialiasing)
            if has_children:
                # 分组行左侧同步浅灰背景，使分组标题栏贯通整行
                p.fillRect(opt.rect, QColor(BG_GROUP))
                p.setPen(QPen(QColor(BORDER_LIGHT), 1))
                p.drawLine(opt.rect.bottomLeft(), opt.rect.bottomRight())
                cx = opt.rect.center().x()
                cy = opt.rect.center().y()
                p.setPen(QPen(QColor(TEXT_SECONDARY), 1.6, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
                if opt.state & QStyle.State_Open:
                    p.drawLine(QPointF(cx - 3.5, cy - 1.5), QPointF(cx, cy + 2.2))
                    p.drawLine(QPointF(cx, cy + 2.2), QPointF(cx + 3.5, cy - 1.5))
                else:
                    p.drawLine(QPointF(cx - 1.5, cy - 3.5), QPointF(cx + 2.2, cy))
                    p.drawLine(QPointF(cx + 2.2, cy), QPointF(cx - 1.5, cy + 3.5))
            else:
                if opt.state & QStyle.State_Selected:
                    p.fillRect(opt.rect, QColor(ACCENT_SOFT))
                elif opt.state & QStyle.State_MouseOver:
                    p.fillRect(opt.rect, QColor('#F8F9FB'))
                else:
                    p.fillRect(opt.rect, QColor(BG_CARD))
                p.setPen(QPen(QColor(ROW_DIVIDER), 1))
                p.drawLine(opt.rect.bottomLeft(), opt.rect.bottomRight())
            p.restore()
            return

        super().drawPrimitive(elem, opt, p, widget)


# ---------- 左侧竖排导航项委托 ----------
class NavItemDelegate(QStyledItemDelegate):
    def sizeHint(self, option, index):
        return QSize(160, 50)

    def paint(self, p, option, index):
        p.save()
        p.setRenderHint(QPainter.Antialiasing)
        selected = bool(option.state & QStyle.State_Selected)
        hovered = bool(option.state & QStyle.State_MouseOver)

        pill = QRectF(option.rect).adjusted(10, 3, -10, -3)
        if selected:
            p.setPen(Qt.NoPen)
            p.setBrush(QColor(ACCENT_SOFT))
            p.drawRoundedRect(pill, 8, 8)
            # 左侧暖橙圆角竖条指示器
            bar = QRectF(pill.left(), pill.top() + 9, 3.2, pill.height() - 18)
            p.setBrush(QColor(ACCENT))
            p.drawRoundedRect(bar, 1.6, 1.6)
        elif hovered:
            p.setPen(Qt.NoPen)
            p.setBrush(QColor('#F5F6F8'))
            p.drawRoundedRect(pill, 8, 8)

        icon = index.data(Qt.DecorationRole)
        text = index.data(Qt.DisplayRole) or ''
        x = pill.left() + 16
        if isinstance(icon, QIcon) and not icon.isNull():
            mode = QIcon.Selected if selected else QIcon.Normal
            pm = icon.pixmap(18, 18, mode)
            iy = pill.top() + (pill.height() - 18) / 2
            p.drawPixmap(int(x), int(iy), pm)
            x += 26

        f = QFont(option.font)
        f.setPixelSize(14)
        f.setWeight(QFont.DemiBold if selected else QFont.Normal)
        p.setFont(f)
        p.setPen(QColor(ACCENT) if selected else QColor(TEXT_PRIMARY))
        text_rect = QRectF(x, pill.top(), pill.right() - x - 8, pill.height())
        p.drawText(text_rect, Qt.AlignVCenter | Qt.AlignLeft, text)
        p.restore()


# ---------- 自定义纯外观控件：清晰下拉箭头、暖橙勾选框、贯通分组树分支 ----------
class StyledComboBox(QComboBox):
    """带极简现代向下小箭头的下拉框（不受 QSS 隐藏默认箭头影响）。"""

    def paintEvent(self, e):
        super().paintEvent(e)
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        cx = self.width() - 14.0
        cy = self.height() / 2.0
        color = QColor(TEXT_SECONDARY) if self.isEnabled() else QColor('#C0C4CC')
        p.setPen(QPen(color, 1.5, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
        p.drawLine(QPointF(cx - 3.5, cy - 1.5), QPointF(cx, cy + 2.0))
        p.drawLine(QPointF(cx, cy + 2.0), QPointF(cx + 3.5, cy - 1.5))
        p.end()


class StyledCheckBox(QCheckBox):
    """圆角浅色复选框：勾选时暖橙填充 + 清晰白色对勾。"""

    def paintEvent(self, e):
        p = QPainter(self)
        p.setRenderHint(QPainter.Antialiasing)
        box_sz = 16.0
        bx = 1.0
        by = (self.height() - box_sz) / 2.0
        r = QRectF(bx, by, box_sz, box_sz)
        checked = self.isChecked()
        enabled = self.isEnabled()
        hover = self.underMouse()
        if checked:
            fill = QColor(ACCENT) if enabled else QColor('#FFB98C')
            p.setPen(Qt.NoPen)
            p.setBrush(fill)
            p.drawRoundedRect(r, 4.0, 4.0)
            p.setPen(QPen(QColor('#FFFFFF'), 1.8, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
            p.drawLine(QPointF(r.left() + 3.5, r.top() + 8.3),
                       QPointF(r.left() + 6.7, r.top() + 11.4))
            p.drawLine(QPointF(r.left() + 6.7, r.top() + 11.4),
                       QPointF(r.left() + 12.5, r.top() + 4.8))
        else:
            border = QColor(ACCENT) if (hover and enabled) else QColor('#C5CAD3')
            p.setPen(QPen(border, 1.3))
            p.setBrush(QColor('#FFFFFF') if enabled else QColor('#F5F6F8'))
            p.drawRoundedRect(r, 4.0, 4.0)

        p.setFont(self.font())
        p.setPen(QColor(TEXT_PRIMARY) if enabled else QColor('#B8BDC7'))
        text_rect = QRectF(bx + box_sz + 7.0, 0, self.width() - (bx + box_sz + 7.0), self.height())
        p.drawText(text_rect, Qt.AlignVCenter | Qt.AlignLeft, self.text())
        p.end()

    def sizeHint(self):
        fm = self.fontMetrics()
        return QSize(16 + 7 + fm.horizontalAdvance(self.text()) + 6, max(24, fm.height() + 6))


class StyledTreeWidget(QTreeWidget):
    """分流列表树：让分组行浅灰底色和细横线贯通左侧分支区，并绘制清晰展开箭头。"""

    def drawBranches(self, painter, rect, index):
        is_group = not index.parent().isValid()
        painter.save()
        painter.setRenderHint(QPainter.Antialiasing)
        if is_group:
            painter.fillRect(rect, QColor(BG_GROUP))
            painter.setPen(QPen(QColor(BORDER_LIGHT), 1))
            painter.drawLine(rect.bottomLeft(), rect.bottomRight())
            if self.model().hasChildren(index):
                cx = rect.center().x() + 1.0
                cy = rect.center().y()
                painter.setPen(QPen(QColor(TEXT_SECONDARY), 1.6, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
                if self.isExpanded(index):
                    painter.drawLine(QPointF(cx - 3.6, cy - 1.6), QPointF(cx, cy + 2.2))
                    painter.drawLine(QPointF(cx, cy + 2.2), QPointF(cx + 3.6, cy - 1.6))
                else:
                    painter.drawLine(QPointF(cx - 1.6, cy - 3.6), QPointF(cx + 2.2, cy))
                    painter.drawLine(QPointF(cx + 2.2, cy), QPointF(cx - 1.6, cy + 3.6))
        else:
            sel = self.selectionModel() and self.selectionModel().isSelected(index)
            painter.fillRect(rect, QColor(ACCENT_SOFT) if sel else QColor(BG_CARD))
            painter.setPen(QPen(QColor(ROW_DIVIDER), 1))
            painter.drawLine(rect.bottomLeft(), rect.bottomRight())
        painter.restore()


class CollapseHeader(QHeaderView):
    """分流列表表头：第 0 列画“折叠箭头 + 序号”（箭头紧挨着序号），点这一格就全部折叠 / 全部展开。

    这一格的文字由这里自己画（表头项里第 0 列留空），这样箭头位置能跟着文字走。
    点击也在这里自己判断：QTreeView 装表头时会把“可点击”关掉，不能靠 sectionClicked。
    """
    ARROW_W = 12     # 箭头占的宽度
    GAP = 4          # 箭头和“序号”之间的空隙
    PAD_R = 10       # “序号”右边留白（和下面序号数字的右边对齐）
    toggled = Signal()

    def __init__(self, parent=None, label='序号'):
        super().__init__(Qt.Horizontal, parent)
        self.label = label
        self.expanded = True
        self._pressed = False
        self.setMouseTracking(True)

    def set_expanded(self, on):
        if on != self.expanded:
            self.expanded = on
            self.viewport().update()

    def _label_font(self):
        f = QFont(self.font())
        f.setPixelSize(12)
        f.setWeight(QFont.DemiBold)
        return f

    def sectionSizeFromContents(self, i):
        s = super().sectionSizeFromContents(i)
        if i != 0:
            return s
        tw = QFontMetricsF(self._label_font()).horizontalAdvance(self.label)
        return QSize(max(s.width(), int(tw) + self.ARROW_W + self.GAP + self.PAD_R + 14), s.height())

    def _on_first(self, e):
        return self.logicalIndexAt(e.position().toPoint()) == 0

    def mouseMoveEvent(self, e):
        self.viewport().setCursor(Qt.PointingHandCursor if self._on_first(e) else Qt.ArrowCursor)
        super().mouseMoveEvent(e)

    def mousePressEvent(self, e):
        if e.button() == Qt.LeftButton and self._on_first(e):
            self._pressed = True
            e.accept()
            return
        super().mousePressEvent(e)

    def mouseReleaseEvent(self, e):
        if self._pressed and e.button() == Qt.LeftButton:
            self._pressed = False
            if self._on_first(e):
                self.toggled.emit()
            e.accept()
            return
        super().mouseReleaseEvent(e)

    def paintSection(self, p, rect, i):
        super().paintSection(p, rect, i)
        if i != 0:
            return
        p.save()
        p.setClipRect(rect)     # 基类画完这一格后裁剪区是空的，不重设的话画不出来
        p.setRenderHint(QPainter.Antialiasing)
        f = self._label_font()
        p.setFont(f)
        p.setPen(QColor(TEXT_SECONDARY))
        tw = QFontMetricsF(f).horizontalAdvance(self.label)
        text_rect = QRectF(rect.right() - self.PAD_R - tw, rect.top(), tw + 1, rect.height())
        p.drawText(text_rect, Qt.AlignVCenter | Qt.AlignLeft, self.label)
        p.setPen(QPen(QColor(TEXT_SECONDARY), 1.6, Qt.SolidLine, Qt.RoundCap, Qt.RoundJoin))
        cx, cy = text_rect.left() - self.GAP - self.ARROW_W / 2, rect.center().y() + 0.5
        if self.expanded:
            p.drawLine(QPointF(cx - 3.6, cy - 1.6), QPointF(cx, cy + 2.2))
            p.drawLine(QPointF(cx, cy + 2.2), QPointF(cx + 3.6, cy - 1.6))
        else:
            p.drawLine(QPointF(cx - 1.6, cy - 3.6), QPointF(cx + 2.2, cy))
            p.drawLine(QPointF(cx + 2.2, cy), QPointF(cx - 1.6, cy + 3.6))
        p.restore()


# ---------- 实时流向表委托：细横线、线路圆角徽章、倍率深琥珀醒目标签 ----------
FLOW_OP_COL = 4   # 实时流向表的“操作”列
FLOW_PAD = 10     # 实时流向格子里文字的左右留白
FLOW_ICON = 16    # 程序图标大小
FLOW_ICON_GAP = 6


def flow_text_left(index):
    """实时流向某一格文字离格子左边多远：第 0 列放了程序图标（含空图标占位）就再往右让出图标的位置。
    画字（FlowTableDelegate）和选字（TextSelection）都用它，两边才对得齐。"""
    if index.column() == 0 and isinstance(index.data(Qt.DecorationRole), QIcon):
        return FLOW_PAD + FLOW_ICON + FLOW_ICON_GAP
    return FLOW_PAD


class TextSelection(QObject):
    """表格某一列里“像普通文字一样”选字：按住左键拖动选一段，双击选一个词（网址、程序名）。

    选区按行标识（key_of 返回）记下来，表格每 2 秒重画后还在；委托画字前调用 highlight() 画浅蓝底。
    按住 Ctrl / Shift 点击、或在别的列拖动，照旧是选整行。
    """
    HL = QColor('#C9DDFF')
    SEPS = set(' \t·,，→()（）[]【】:：;；|"\'<>')

    def __init__(self, view, col, key_of, pad_l, pad_r):
        super().__init__(view)
        self.view, self.col, self.key_of = view, col, key_of
        self.pad_l, self.pad_r = pad_l, pad_r
        self.key, self.text, self.a, self.b = None, '', 0, 0
        self.dragging = False
        self.left_x = 0.0
        self.font = view.font()
        view.viewport().installEventFilter(self)

    # ----- 对外 -----
    def selected(self):
        """选中的文字；没选就是空串。"""
        lo, hi = sorted((self.a, self.b))
        return self.text[lo:hi].strip() if self.key is not None else ''

    def clear(self):
        if self.key is not None:
            self.key, self.text, self.a, self.b = None, '', 0, 0
            self.view.viewport().update()

    def keep_only(self, keys):
        """表格重画后这一行没了：选区作废。"""
        if self.key is not None and self.key not in keys:
            self.clear()

    def highlight(self, p, index, text_rect, font):
        """委托画字前调用：这一格有选区就画底色。"""
        if self.key is None or self.a == self.b or index.column() != self.col or self.key_of(index) != self.key:
            return
        text = index.data(Qt.DisplayRole) or ''
        if text != self.text:
            return
        lo, hi = sorted((self.a, self.b))
        fm = QFontMetricsF(font)
        x0 = text_rect.left() + fm.horizontalAdvance(text[:lo])
        x1 = min(text_rect.left() + fm.horizontalAdvance(text[:hi]), text_rect.right())
        if x1 <= x0:
            return
        h = fm.height() + 2
        y = text_rect.top() + (text_rect.height() - h) / 2
        p.fillRect(QRectF(x0, y, x1 - x0, h), self.HL)

    # ----- 内部 -----
    def _font(self, index):
        f = index.data(Qt.FontRole)
        return f.resolve(self.view.font()) if isinstance(f, QFont) else self.view.font()

    def _pos(self, x):
        """横坐标 → 第几个字前面。"""
        fm = QFontMetricsF(self.font)
        dx = x - self.left_x
        best, best_d = 0, abs(dx)
        for i in range(1, len(self.text) + 1):
            d = abs(fm.horizontalAdvance(self.text[:i]) - dx)
            if d < best_d:
                best, best_d = i, d
        return best

    def _word(self, i):
        t, seps = self.text, self.SEPS
        if i >= len(t) or t[i] in seps:
            i = max(0, i - 1)
        if not t or t[i] in seps:
            return i, i
        lo = i
        while lo > 0 and t[lo - 1] not in seps:
            lo -= 1
        hi = i
        while hi < len(t) and t[hi] not in seps:
            hi += 1
        return lo, hi

    def _hit(self, pos):
        idx = self.view.indexAt(pos)
        if not idx.isValid() or idx.column() != self.col or self.key_of(idx) is None:
            return None
        return idx

    def _start(self, idx, x):
        self.key, self.text = self.key_of(idx), idx.data(Qt.DisplayRole) or ''
        self.font = self._font(idx)
        pad = self.pad_l(idx) if callable(self.pad_l) else self.pad_l   # 前面有图标的格子文字更靠右
        self.left_x = self.view.visualRect(idx).left() + pad
        self.a = self.b = self._pos(x)
        self.view.setFocus(Qt.MouseFocusReason)    # 之后按 Ctrl+C 才会到这张表
        self.view.setCurrentIndex(idx)      # 同时选中这一行（右键菜单按行用）

    def eventFilter(self, obj, e):
        t = e.type()
        if t not in (QEvent.MouseButtonPress, QEvent.MouseMove, QEvent.MouseButtonRelease,
                     QEvent.MouseButtonDblClick, QEvent.Leave):
            return False
        vp = self.view.viewport()
        if t == QEvent.Leave:
            if not self.dragging:
                vp.unsetCursor()
            return False
        pos = e.position().toPoint()
        plain = not (e.modifiers() & (Qt.ControlModifier | Qt.ShiftModifier))
        if t == QEvent.MouseMove:
            if self.dragging:
                self.b = self._pos(pos.x())
                vp.update()
                return True
            if self._hit(pos) is not None:
                vp.setCursor(Qt.IBeamCursor)
            else:
                vp.unsetCursor()
            return False
        if t == QEvent.MouseButtonRelease:
            if self.dragging and e.button() == Qt.LeftButton:
                self.dragging = False
                return True
            return False
        if e.button() != Qt.LeftButton:
            return False
        idx = self._hit(pos) if plain else None
        if idx is None:
            self.clear()
            return False
        self._start(idx, pos.x())
        if t == QEvent.MouseButtonDblClick:
            self.a, self.b = self._word(self.a)
            self.dragging = False
        else:
            self.dragging = True
        vp.update()
        return True


class FlowTableDelegate(QStyledItemDelegate):
    def sizeHint(self, option, index):
        base = super().sizeHint(option, index)
        col = index.column()
        if col == 1:
            return QSize(max(base.width() + 26, 94), 36)
        if col == 2:
            return QSize(max(base.width() + 30, 132), 36)
        if col == FLOW_OP_COL:
            return QSize(56, 36)
        return QSize(base.width() + 18, 36)

    def paint(self, p, option, index):
        opt = QStyleOptionViewItem(option)
        self.initStyleOption(opt, index)
        p.save()
        p.setRenderHint(QPainter.Antialiasing)

        selected = bool(opt.state & QStyle.State_Selected)
        hovered = bool(opt.state & QStyle.State_MouseOver)
        if selected:
            p.fillRect(opt.rect, QColor(ACCENT_SOFT))
        elif hovered:
            p.fillRect(opt.rect, QColor('#F8F9FB'))
        else:
            p.fillRect(opt.rect, QColor(BG_CARD))

        # 底部 1px 细分隔线
        p.setPen(QPen(QColor(ROW_DIVIDER), 1))
        p.drawLine(opt.rect.bottomLeft(), opt.rect.bottomRight())

        col = index.column()
        text = index.data(Qt.DisplayRole) or ''

        if col == FLOW_OP_COL:      # 操作列：三个点，鼠标在这一行上时颜色加深
            cx, cy = opt.rect.center().x() + 0.5, opt.rect.center().y() + 0.5
            p.setPen(Qt.NoPen)
            p.setBrush(QColor(TEXT_PRIMARY if hovered or selected else TEXT_MUTED))
            for dx in (-6.0, 0.0, 6.0):
                p.drawEllipse(QPointF(cx + dx, cy), 1.7, 1.7)
            p.restore()
            return

        if col == 1 and text:
            bg, fg = line_badge_colors(text)
            f = QFont(opt.font)
            f.setPixelSize(12)
            f.setWeight(QFont.Medium)
            p.setFont(f)
            fm = p.fontMetrics()
            tw = fm.horizontalAdvance(text)
            bw = min(tw + 18, opt.rect.width() - 10)
            bh = 22
            bx = opt.rect.left() + max(6, (opt.rect.width() - bw) / 2)
            by = opt.rect.top() + (opt.rect.height() - bh) / 2
            pill = QRectF(bx, by, bw, bh)
            p.setPen(Qt.NoPen)
            p.setBrush(bg)
            p.drawRoundedRect(pill, 5, 5)
            p.setPen(fg)
            p.drawText(pill, Qt.AlignCenter, text)
            p.restore()
            return

        if col == 2 and text:
            fg_brush = index.data(Qt.ForegroundRole)
            is_mult = isinstance(fg_brush, QBrush) and fg_brush.color() == MULT_COLOR
            if is_mult:
                f = QFont(opt.font)
                f.setBold(True)
                p.setFont(f)
                fm = p.fontMetrics()
                tw = fm.horizontalAdvance(text)
                bw = min(tw + 16, opt.rect.width() - 12)
                bh = 22
                bx = opt.rect.left() + 8
                by = opt.rect.top() + (opt.rect.height() - bh) / 2
                pill = QRectF(bx, by, bw, bh)
                p.setPen(Qt.NoPen)
                p.setBrush(MULT_BG)
                p.drawRoundedRect(pill, 5, 5)
                p.setPen(MULT_COLOR)
                elided = fm.elidedText(text, Qt.ElideRight, int(bw - 12))
                p.drawText(pill.adjusted(6, 0, -6, 0), Qt.AlignVCenter | Qt.AlignLeft, elided)
                p.restore()
                return

        # 其余列（程序/网站、普通节点、网速）
        p.setFont(opt.font)
        fg_brush = index.data(Qt.ForegroundRole)
        color = fg_brush.color() if isinstance(fg_brush, QBrush) else QColor(TEXT_PRIMARY)
        p.setPen(color)
        align = index.data(Qt.TextAlignmentRole)
        if align is None:
            align = Qt.AlignLeft | Qt.AlignVCenter
        pad_r = 14 if col == 3 else FLOW_PAD
        icon = index.data(Qt.DecorationRole) if col == 0 else None
        if isinstance(icon, QIcon) and not icon.isNull():
            ir = QRect(opt.rect.left() + FLOW_PAD, opt.rect.top() + (opt.rect.height() - FLOW_ICON) // 2,
                       FLOW_ICON, FLOW_ICON)
            icon.paint(p, ir)
        text_rect = opt.rect.adjusted(flow_text_left(index), 0, -pad_r, 0)
        sel = getattr(self, 'text_sel', None)
        if sel is not None:
            sel.highlight(p, index, text_rect, opt.font)
        elided = p.fontMetrics().elidedText(text, Qt.ElideRight, max(10, text_rect.width()))
        p.drawText(text_rect, int(align), elided)
        p.restore()


# ---------- 分流列表树委托：分组小标题、状态圆点胶囊、细横线 ----------
class RulesTreeDelegate(QStyledItemDelegate):
    def sizeHint(self, option, index):
        is_group = not index.parent().isValid()
        h = 38 if is_group else 34
        if is_group:
            return QSize(super().sizeHint(option, index).width(), h)
        col = index.column()
        if col == 0:
            return QSize(42, h)
        if col == 2:
            return QSize(82, h)
        return QSize(super().sizeHint(option, index).width(), h)

    def paint(self, p, option, index):
        opt = QStyleOptionViewItem(option)
        self.initStyleOption(opt, index)
        is_group = not index.parent().isValid()
        col = index.column()
        text = index.data(Qt.DisplayRole) or ''

        p.save()
        p.setRenderHint(QPainter.Antialiasing)

        if is_group:
            p.fillRect(opt.rect, QColor(BG_GROUP))
            p.setPen(QPen(QColor(BORDER_LIGHT), 1))
            p.drawLine(opt.rect.bottomLeft(), opt.rect.bottomRight())
            if col == 1 and text:
                bar = QRectF(opt.rect.left() + 2, opt.rect.top() + 11, 3, opt.rect.height() - 22)
                p.setPen(Qt.NoPen)
                p.setBrush(QColor(ACCENT))
                p.drawRoundedRect(bar, 1.5, 1.5)
                f = QFont(opt.font)
                f.setPixelSize(13)
                f.setBold(True)
                p.setFont(f)
                p.setPen(QColor(TEXT_PRIMARY))
                p.drawText(opt.rect.adjusted(12, 0, -8, 0), Qt.AlignVCenter | Qt.AlignLeft, text)
            p.restore()
            return

        selected = bool(opt.state & QStyle.State_Selected)
        hovered = bool(opt.state & QStyle.State_MouseOver)
        if selected:
            p.fillRect(opt.rect, QColor(ACCENT_SOFT))
        elif hovered:
            p.fillRect(opt.rect, QColor('#F8F9FB'))
        else:
            p.fillRect(opt.rect, QColor(BG_CARD))

        p.setPen(QPen(QColor(ROW_DIVIDER), 1))
        p.drawLine(opt.rect.bottomLeft(), opt.rect.bottomRight())

        # 第 2 列：状态（小圆点 + 文字圆角胶囊）
        if col == 2 and text:
            if text == '正常':
                dot_c, bg_c, txt_c = OK_COLOR, OK_BG, OK_COLOR
            elif text == '故障':
                dot_c, bg_c, txt_c = BAD_COLOR, BAD_BG, BAD_COLOR
            else:
                dot_c, bg_c, txt_c = GREY_COLOR, GREY_BG, GREY_COLOR

            f = QFont(opt.font)
            f.setPixelSize(12)
            f.setWeight(QFont.Medium)
            p.setFont(f)
            fm = p.fontMetrics()
            tw = fm.horizontalAdvance(text)
            bw = tw + 24
            bh = 22
            bx = opt.rect.left() + max(4, (opt.rect.width() - bw) / 2)
            by = opt.rect.top() + (opt.rect.height() - bh) / 2
            pill = QRectF(bx, by, bw, bh)
            p.setPen(Qt.NoPen)
            p.setBrush(bg_c)
            p.drawRoundedRect(pill, 11, 11)
            p.setBrush(dot_c)
            p.drawEllipse(QPointF(pill.left() + 10, pill.center().y()), 3.0, 3.0)
            p.setPen(txt_c)
            p.drawText(QRectF(pill.left() + 17, pill.top(), pill.width() - 21, pill.height()),
                       Qt.AlignVCenter | Qt.AlignLeft, text)
            p.restore()
            return

        # 第 0 列：序号（柔和浅灰，右对齐）
        if col == 0:
            f = QFont(opt.font)
            f.setPixelSize(12)
            p.setFont(f)
            p.setPen(QColor(TEXT_MUTED))
            p.drawText(opt.rect.adjusted(2, 0, -10, 0), Qt.AlignVCenter | Qt.AlignRight, text)
            p.restore()
            return

        # 第 3 列：修改列（待改动用深琥珀加粗；锁定/受保护用淡灰小标签）
        if col == 3 and text:
            fg_brush = index.data(Qt.ForegroundRole)
            is_pending = isinstance(fg_brush, QBrush) and fg_brush.color() == MULT_COLOR
            if is_pending:
                f = QFont(opt.font)
                f.setBold(True)
                p.setFont(f)
                p.setPen(MULT_COLOR)
                text_rect = opt.rect.adjusted(8, 0, -8, 0)
                elided = p.fontMetrics().elidedText(text, Qt.ElideRight, max(10, text_rect.width()))
                p.drawText(text_rect, Qt.AlignVCenter | Qt.AlignLeft, elided)
                p.restore()
                return
            if text == '恢复':       # 最近修改过的规则：可点的“恢复”小按钮（暖橙描边，悬停时填浅橙）
                f = QFont(opt.font)
                f.setPixelSize(12)
                p.setFont(f)
                bw = p.fontMetrics().horizontalAdvance(text) + 22
                bh = 22
                pill = QRectF(opt.rect.left() + 8, opt.rect.top() + (opt.rect.height() - bh) / 2, bw, bh)
                p.setPen(QPen(QColor(ACCENT_BORDER), 1))
                p.setBrush(QColor(ACCENT_SOFT) if hovered else QColor(BG_CARD))
                p.drawRoundedRect(pill, 11, 11)
                p.setPen(QColor(ACCENT_PRESSED))
                p.drawText(pill, Qt.AlignCenter, text)
                p.restore()
                return
            if text in ('锁定', '受保护'):
                f = QFont(opt.font)
                f.setPixelSize(11)
                p.setFont(f)
                fm = p.fontMetrics()
                bw = fm.horizontalAdvance(text) + 14
                bh = 20
                pill = QRectF(opt.rect.left() + 8, opt.rect.top() + (opt.rect.height() - bh) / 2, bw, bh)
                p.setPen(QPen(QColor('#E5E7EB'), 1))
                p.setBrush(QColor('#F7F8FA'))
                p.drawRoundedRect(pill, 4, 4)
                p.setPen(QColor(TEXT_MUTED))
                p.drawText(pill, Qt.AlignCenter, text)
                p.restore()
                return

        # 第 1 列（规则）及默认绘制
        p.setFont(opt.font)
        fg_brush = index.data(Qt.ForegroundRole)
        color = fg_brush.color() if isinstance(fg_brush, QBrush) else QColor(TEXT_PRIMARY)
        p.setPen(color)
        text_rect = opt.rect.adjusted(8, 0, -8, 0)
        sel = getattr(self, 'text_sel', None)
        if sel is not None:
            sel.highlight(p, index, text_rect, opt.font)
        elided = p.fontMetrics().elidedText(text, Qt.ElideRight, max(10, text_rect.width()))
        p.drawText(text_rect, Qt.AlignVCenter | Qt.AlignLeft, elided)
        p.restore()


# ---------- 集中样式表 ----------
APP_QSS = f"""
* {{
    font-family: "Microsoft YaHei UI", "Microsoft YaHei", sans-serif;
    font-size: 13px;
    color: {TEXT_PRIMARY};
    outline: 0;
}}

QMainWindow {{
    background: {BG_APP};
}}

QWidget#centralHost, QStackedWidget#contentStack {{
    background: {BG_APP};
}}

/* 左侧竖排导航栏 */
QFrame#sidebar {{
    background: {BG_CARD};
    border: none;
    border-right: 1px solid {BORDER_LIGHT};
}}

QLabel#brandTitle {{
    font-size: 16px;
    font-weight: 700;
    color: {TEXT_PRIMARY};
    background: transparent;
}}

QListWidget#navList {{
    background: transparent;
    border: none;
    padding: 4px 0px;
}}

QListWidget#navList::item {{
    border: none;
    background: transparent;
}}

/* 左下角齿轮（设置） */
QPushButton#gearBtn {{
    background: transparent;
    border: none;
    border-radius: 8px;
    color: {TEXT_SECONDARY};
    font-size: 14px;
    text-align: left;
    padding: 8px 12px 8px 16px;
}}

QPushButton#gearBtn:hover {{
    background: #F5F6F8;
    color: {TEXT_PRIMARY};
}}

/* 圆角卡片容器 */
QFrame#card {{
    background: {BG_CARD};
    border: 1px solid {BORDER_LIGHT};
    border-radius: 10px;
}}

QFrame#pendingCard {{
    background: {BG_CARD};
    border: 1px solid {ACCENT_BORDER};
    border-radius: 10px;
}}

/* 卡片小标题与暖橙竖条 */
QFrame#titleAccent {{
    background: {ACCENT};
    border: none;
    border-radius: 2px;
    min-width: 3px;
    max-width: 3px;
    min-height: 15px;
    max-height: 15px;
}}

QLabel#cardTitle {{
    font-size: 15px;
    font-weight: 700;
    color: {TEXT_PRIMARY};
    background: transparent;
}}

QLabel#mutedLabel {{
    font-size: 12px;
    color: {TEXT_SECONDARY};
    background: transparent;
}}

QLabel#lineName {{
    font-size: 13px;
    font-weight: 600;
    color: {TEXT_SECONDARY};
    background: transparent;
    padding: 2px 0px;
}}

QLabel#warnLabel {{
    font-size: 13px;
    font-weight: 700;
    color: {BAD_COLOR.name()};
    background: {BAD_BG.name()};
    border-radius: 5px;
    padding: 2px 8px;
}}

/* 按钮：次要按钮（默认）与暖橙主按钮（“应用”） */
QPushButton {{
    background: {BG_CARD};
    color: {TEXT_PRIMARY};
    border: 1px solid {BORDER_INPUT};
    border-radius: 6px;
    padding: 5px 14px;
    min-height: 20px;
}}

QPushButton:hover {{
    background: #FFF9F5;
    border-color: #FFAA73;
    color: {ACCENT};
}}

QPushButton:pressed {{
    background: {ACCENT_SOFT};
    border-color: {ACCENT};
    color: {ACCENT_PRESSED};
}}

QPushButton:disabled {{
    background: #F5F6F8;
    border-color: #E8EAEE;
    color: #B8BDC7;
}}

QPushButton#primaryBtn {{
    background: {ACCENT};
    color: #FFFFFF;
    border: 1px solid {ACCENT};
    font-weight: 600;
    padding: 5px 18px;
}}

QPushButton#primaryBtn:hover {{
    background: {ACCENT_HOVER};
    border-color: {ACCENT_HOVER};
    color: #FFFFFF;
}}

QPushButton#primaryBtn:pressed {{
    background: {ACCENT_PRESSED};
    border-color: {ACCENT_PRESSED};
    color: #FFFFFF;
}}

QPushButton#primaryBtn:disabled {{
    background: #FFD1B3;
    border-color: #FFD1B3;
    color: #FFFFFF;
}}

QPushButton#inlineOkBtn {{
    background: {ACCENT};
    color: #FFFFFF;
    border: 1px solid {ACCENT};
    border-radius: 5px;
    padding: 2px 8px;
    min-height: 18px;
    font-size: 12px;
    font-weight: 600;
}}

QPushButton#inlineOkBtn:hover {{
    background: {ACCENT_HOVER};
    border-color: {ACCENT_HOVER};
}}

QPushButton#inlineCancelBtn {{
    background: {BG_CARD};
    color: {TEXT_SECONDARY};
    border: 1px solid {BORDER_INPUT};
    border-radius: 5px;
    padding: 2px 8px;
    min-height: 18px;
    font-size: 12px;
}}

QPushButton#inlineCancelBtn:hover {{
    background: {BG_SUBTLE};
    color: {TEXT_PRIMARY};
}}

/* 输入框与搜索框：获得焦点时暖橙边框 */
QLineEdit {{
    background: {BG_CARD};
    border: 1px solid {BORDER_INPUT};
    border-radius: 6px;
    padding: 5px 10px;
    min-height: 20px;
    selection-background-color: {ACCENT_SOFT};
    selection-color: {TEXT_PRIMARY};
}}

QLineEdit:hover {{
    border-color: #C2C7D0;
}}

QLineEdit:focus {{
    border: 1.5px solid {ACCENT};
    background: {BG_CARD};
}}

/* 下拉框 */
QComboBox {{
    background: {BG_CARD};
    border: 1px solid {BORDER_INPUT};
    border-radius: 6px;
    padding: 4px 26px 4px 10px;
    min-height: 20px;
}}

QComboBox:hover {{
    border-color: #C2C7D0;
}}

QComboBox:focus, QComboBox:on {{
    border: 1.5px solid {ACCENT};
}}

QComboBox:disabled {{
    background: #F5F6F8;
    color: #B8BDC7;
    border-color: #E8EAEE;
}}

QComboBox::drop-down {{
    subcontrol-origin: padding;
    subcontrol-position: top right;
    width: 24px;
    border: none;
    background: transparent;
}}

QComboBox::down-arrow {{
    image: none;
    width: 0px;
    height: 0px;
}}

QComboBox QAbstractItemView {{
    background: {BG_CARD};
    border: 1px solid {BORDER_LIGHT};
    border-radius: 6px;
    padding: 4px;
    selection-background-color: {ACCENT_SOFT};
    selection-color: {ACCENT};
}}

/* 复选框 */
QCheckBox {{
    spacing: 6px;
    color: {TEXT_PRIMARY};
    background: transparent;
}}

QCheckBox::indicator {{
    width: 16px;
    height: 16px;
}}

/* 表格与树表 */
QTableWidget, QTreeWidget {{
    background: {BG_CARD};
    border: 1px solid {BORDER_LIGHT};
    border-radius: 8px;
    gridline-color: transparent;
    selection-background-color: {ACCENT_SOFT};
    selection-color: {TEXT_PRIMARY};
}}

QHeaderView {{
    background: {BG_SUBTLE};
    border: none;
}}

QHeaderView::section {{
    background: {BG_SUBTLE};
    color: {TEXT_SECONDARY};
    font-size: 12px;
    font-weight: 600;
    padding: 7px 10px;
    border: none;
    border-bottom: 1px solid {BORDER_LIGHT};
}}

QHeaderView::section:hover {{
    background: #EFF1F5;
}}

QTreeWidget::branch {{
    background: transparent;
    border-image: none;
    image: none;
}}

/* 待应用改动列表 */
QListWidget#pendingList {{
    background: {BG_SUBTLE};
    border: 1px solid {BORDER_LIGHT};
    border-radius: 6px;
    padding: 4px;
}}

QListWidget#pendingList::item {{
    padding: 5px 8px;
    border-radius: 4px;
}}

QListWidget#pendingList::item:selected {{
    background: {ACCENT_SOFT};
    color: {TEXT_PRIMARY};
}}

/* 分割条 */
QSplitter::handle {{
    background: transparent;
    height: 10px;
}}

/* 右键菜单与弹窗 */
QMenu {{
    background: {BG_CARD};
    border: 1px solid {BORDER_LIGHT};
    border-radius: 8px;
    padding: 5px;
}}

QMenu::item {{
    padding: 6px 24px 6px 14px;
    border-radius: 5px;
}}

QMenu::item:selected {{
    background: {ACCENT_SOFT};
    color: {ACCENT};
}}

QMenu::item:disabled {{
    color: #B8BDC7;
    background: transparent;
}}

QDialog, QMessageBox {{
    background: {BG_CARD};
}}

/* 状态栏 */
QStatusBar {{
    background: {BG_CARD};
    border-top: 1px solid {BORDER_LIGHT};
    color: {TEXT_SECONDARY};
    font-size: 12px;
    padding: 2px 12px;
}}

QStatusBar::item {{
    border: none;
}}

/* 细窄扁平滚动条 */
QScrollBar:vertical {{
    background: transparent;
    width: 8px;
    margin: 2px 1px;
}}

QScrollBar::handle:vertical {{
    background: #D4D8E0;
    border-radius: 4px;
    min-height: 28px;
}}

QScrollBar::handle:vertical:hover {{
    background: #B4BAC6;
}}

QScrollBar::add-line:vertical, QScrollBar::sub-line:vertical,
QScrollBar::add-page:vertical, QScrollBar::sub-page:vertical {{
    background: transparent;
    height: 0px;
}}

QScrollBar:horizontal {{
    background: transparent;
    height: 8px;
    margin: 1px 2px;
}}

QScrollBar::handle:horizontal {{
    background: #D4D8E0;
    border-radius: 4px;
    min-width: 28px;
}}

QScrollBar::handle:horizontal:hover {{
    background: #B4BAC6;
}}

QScrollBar::add-line:horizontal, QScrollBar::sub-line:horizontal,
QScrollBar::add-page:horizontal, QScrollBar::sub-page:horizontal {{
    background: transparent;
    width: 0px;
}}

QToolTip {{
    background: #2B303A;
    color: #FFFFFF;
    border: none;
    border-radius: 5px;
    padding: 6px 9px;
    font-size: 12px;
}}
"""


def _light_palette():
    pal = QPalette()
    pal.setColor(QPalette.Window, QColor(BG_APP))
    pal.setColor(QPalette.WindowText, QColor(TEXT_PRIMARY))
    pal.setColor(QPalette.Base, QColor(BG_CARD))
    pal.setColor(QPalette.AlternateBase, QColor(BG_SUBTLE))
    pal.setColor(QPalette.ToolTipBase, QColor('#2B303A'))
    pal.setColor(QPalette.ToolTipText, QColor('#FFFFFF'))
    pal.setColor(QPalette.Text, QColor(TEXT_PRIMARY))
    pal.setColor(QPalette.Button, QColor(BG_CARD))
    pal.setColor(QPalette.ButtonText, QColor(TEXT_PRIMARY))
    pal.setColor(QPalette.Highlight, QColor(ACCENT_SOFT))
    pal.setColor(QPalette.HighlightedText, QColor(TEXT_PRIMARY))
    pal.setColor(QPalette.PlaceholderText, QColor(TEXT_MUTED))
    pal.setColor(QPalette.Mid, QColor(BORDER_LIGHT))
    pal.setColor(QPalette.Dark, QColor(BORDER_INPUT))
    pal.setColor(QPalette.Light, QColor(BG_CARD))
    return pal


def apply_theme(app):
    """在应用上强制启用浅色主题、统一字体与样式表。"""
    if app is None:
        return
    if not isinstance(app.style(), CleanLightStyle):
        app.setStyle(CleanLightStyle())
    app.setPalette(_light_palette())
    font = QFont('Microsoft YaHei UI')
    font.setPixelSize(13)
    app.setFont(font)
    app.setStyleSheet(APP_QSS)
