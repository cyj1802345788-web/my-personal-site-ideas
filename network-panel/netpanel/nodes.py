"""节点名解析（地区、倍率）和“线路”判断。

倍率：部分订阅会在节点名里标注 “| 2x”“| 0.5x” 或 “2x”，没写默认为 1 倍。
线路显示名从配置（config.current()）读取。
"""
import re

from . import bjtime, config

_MULT = re.compile(r'(?:\|\s*|\s+)(\d+(?:\.\d+)?)\s*[xX×](?:\b|$)')
_TAGS = re.compile(r'\[([^\]]+)\]')
_FLAG = re.compile('[\U0001F1E6-\U0001F1FF]{2}\\s*')

REGIONS = [('台湾', '台湾'), ('日本', '日本'), ('香港', '香港'), ('美国', '美国'),
           ('新加坡', '新加坡'), ('韩国', '韩国'), ('英国', '英国'), ('德国', '德国')]

LINE_REJECT = '拒绝'
LINE_OTHER = '其他'


def line_direct():
    return config.current().direct_display


def line_sub():
    return config.current().sub_display


def line_fixed():
    return config.current().fixed_display


def parse_node(name):
    """返回 {'name', 'short', 'region', 'mult', 'tags'}；short 是去掉国旗的名字。"""
    n = name or ''
    m = _MULT.search(n)
    mult = float(m.group(1)) if m else 1.0
    region = next((r for k, r in REGIONS if k in n), '')
    tags = _TAGS.findall(n)
    short = re.sub(r'\s{2,}', ' ', _FLAG.sub('', n)).strip()
    return {'name': n, 'short': short, 'region': region, 'mult': mult, 'tags': tags}


def node_label(name):
    """节点名 + 倍率合成一个短名，如“日本 01 1x”“新加坡 02 2x”；名字里没写倍率的显示 1x。"""
    info = parse_node(name)
    base = re.sub(r'\s{2,}', ' ', _MULT.sub(' ', info['short'])).strip()
    return f"{base} {'%g' % info['mult']}x"


def fmt_mult(mult):
    if mult is None:
        return '—'
    return ('%g' % mult) + ' 倍'


class NodeIndex:
    """区分订阅节点（默认线路）和本地直写节点（固定线路），并记录分组与最近测速结果。

    由 /proxies 和 /providers/proxies 建立：带 provider 的为订阅节点；
    没有 provider 且非内置策略的节点（如本地自建节点）归入固定线路节点。
    """
    GROUP_TYPES = {'Selector', 'Fallback', 'URLTest', 'LoadBalance', 'Relay'}
    BUILTIN = {'DIRECT', 'REJECT', 'REJECT-DROP', 'PASS', 'PASS-RULE', 'COMPATIBLE', 'GLOBAL'}

    def __init__(self, proxies=None, providers=None):
        self.sub_nodes = set()
        self.fixed_nodes = set()
        self.groups = {}
        self.provider_of = {}
        self.alive = {}        # 节点名 → True / False（内核最近一次测速通不通）
        self.delay = {}        # 节点名 → (毫秒，0 表示没通；内核给的测速时间)
        self.order = []        # 订阅节点的原始顺序
        if proxies:
            self.update(proxies, providers)

    def update(self, proxies, providers=None):
        """proxies 来自 /proxies；providers 来自 /providers/proxies（订阅节点只在这里）。"""
        self.sub_nodes.clear()
        self.fixed_nodes.clear()
        self.groups.clear()
        self.provider_of = {}
        self.alive = {}
        self.delay = {}
        self.order = []
        for pname, pv in (providers or {}).items():
            if pv.get('vehicleType') in ('HTTP', 'File') and pname != 'default':
                for q in pv.get('proxies') or []:
                    qname = q.get('name')
                    if not qname:
                        continue
                    self.sub_nodes.add(qname)
                    self.provider_of[qname] = pname
                    self.order.append(qname)
                    if 'alive' in q:
                        self.alive[qname] = bool(q.get('alive'))
                    self._keep_delay(qname, q)
        for name, v in proxies.items():
            t = v.get('type')
            if 'alive' in v and name not in self.alive:
                self.alive[name] = bool(v.get('alive'))
            if name not in self.delay:
                self._keep_delay(name, v)
            if t in self.GROUP_TYPES:
                self.groups[name] = v
            elif name in self.BUILTIN or t in ('Direct', 'Reject', 'RejectDrop', 'Pass', 'Compatible'):
                continue
            elif v.get('provider-name') and v.get('provider-name') != 'default':
                self.sub_nodes.add(name)
            else:
                self.fixed_nodes.add(name)

    def _keep_delay(self, name, v):
        hist = v.get('history') or []
        last = hist[-1] if hist and isinstance(hist[-1], dict) else None
        if name and last is not None:
            self.delay[name] = (int(last.get('delay') or 0), last.get('time') or '')

    def line_of_node(self, node):
        if node == 'DIRECT':
            return line_direct()
        if node in ('REJECT', 'REJECT-DROP'):
            return LINE_REJECT
        if node in self.fixed_nodes:
            return line_fixed()
        if node in self.sub_nodes:
            return line_sub()
        return LINE_OTHER

    def resolve(self, name, depth=0):
        """顺着分组的当前选择一路找到最终节点。"""
        g = self.groups.get(name)
        if g is None or depth > 8:
            return name
        now = g.get('now')
        return self.resolve(now, depth + 1) if now else name

    def describe_chain(self, chains):
        """chains 是 mihomo 给的链路（最终节点在前，规则指向的组在最后）。

        返回 (线路, 节点显示名, 倍率或 None, 路径文字)。
        """
        if not chains:
            return LINE_OTHER, '—', None, ''
        node = chains[0]
        line = self.line_of_node(node)
        path = ' → '.join(reversed(chains))
        if line == line_sub():
            info = parse_node(node)
            return line, node_label(node), info['mult'], path
        if line == line_fixed():
            return line, node, None, path
        return line, node if line == LINE_OTHER else line, None, path


def target_health(target, idx, diag=None):
    """规则去向现在通不通：True 正常 / False 故障 / None 不知道。

    顺着分组找到最终节点：直连看诊断里的国内网站；固定线路节点看诊断的全程延迟，
    没诊断过就看内核测速；订阅节点看内核测速。
    """
    if target in ('REJECT', 'REJECT-DROP') or idx is None:
        return None
    node = idx.resolve(target)
    rows = (diag or {}).get('rows') or []

    def seg_ok(seg):
        rs = [r for r in rows if r.get('seg') == seg]
        return any(r.get('ok') for r in rs) if rs else None

    if node == 'DIRECT':
        return seg_ok('direct')
    if node in idx.fixed_nodes:
        ok = seg_ok('fixed_full')
        return ok if ok is not None else idx.alive.get(node)
    if node in idx.sub_nodes:
        return idx.alive.get(node)
    return None


def node_latency(node, idx, diag=None):
    """某个最终节点最近一次测到的延迟：{'ms': 毫秒或 None, 'ok': True / False / None, 'when': 北京时间}。

    ok=False 表示最近一次测没通（当前没网）；ok=None 表示没测过、或这种去向不测（拒绝等）。
    """
    none = {'ms': None, 'ok': None, 'when': ''}
    if not node or idx is None:
        return none
    diag = diag or {}
    rows = diag.get('rows') or []

    def from_diag(seg):
        rs = [r for r in rows if r.get('seg') == seg]
        if not rs:
            return none
        ms = [r['ms'] for r in rs if r.get('ok') and r.get('ms') is not None]
        if any(r.get('ok') for r in rs):
            return {'ms': round(sum(ms) / len(ms)) if ms else None, 'ok': True, 'when': diag.get('time', '')}
        return {'ms': None, 'ok': False, 'when': diag.get('time', '')}

    if node == 'DIRECT':
        return from_diag('direct')
    if node in idx.sub_nodes or node in idx.fixed_nodes:
        got = idx.delay.get(node)
        if got is not None:
            ms, when = got
            return {'ms': ms or None, 'ok': ms > 0, 'when': bjtime.from_iso(when)}
        if node in idx.fixed_nodes and diag.get('fixed_node') == node:
            return from_diag('fixed_full')
        a = idx.alive.get(node)
        return {'ms': None, 'ok': False if a is False else None, 'when': ''}
    return none
