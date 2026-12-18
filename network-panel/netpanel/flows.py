"""实时流向：把 /connections 的连接按“程序 / 网站”汇总，显示每一行此刻的下载速度。

网速的算法：每次轮询记下每条连接目前的上下行字节，
和上一次读到的相减，再除以两次读取的间隔秒数。
- 两次读取之间新出现的连接：它的字节都是这段时间里产生的，从 0 算起。
- 第一次读取时还没有上一次，网速都记为 0。
- 已断开的连接不再显示。
"""
import re
import threading

from . import config_read, safe
from .nodes import NodeIndex

MODE_PROCESS = 'process'
MODE_HOST = 'host'
MODE_BOTH = 'both'


def conn_process(meta):
    p = meta.get('process') or ''
    if p:
        return p
    # 经专用端口进来的（如 7890 / 7891）没有进程名，用入口名称代替
    name = meta.get('inboundName') or ''
    port = meta.get('inboundPort')
    if name.startswith('DEFAULT-MIXED') or not name:
        return '（未知程序）'
    return f'（专用端口 {port}）'


_LOGIC = ('and', 'or', 'not')
_COND_START = re.compile(r'\(([A-Za-z][A-Za-z0-9-]*),')


def _norm_type(t):
    return re.sub(r'[-_\s]', '', t or '').lower()


def _logic_sig(payload):
    """组合规则的比较用写法：按顺序取出每个小条件“类型=内容”。

    配置里写 ((PROCESS-NAME,msedge.exe),(DOMAIN,a.com))，
    内核报 ((ProcessName,msedge.exe) && (Domain,a.com))；两种写法取出来一样。
    """
    payload = payload or ''
    ms = list(_COND_START.finditer(payload))
    out = []
    for i, m in enumerate(ms):
        t = _norm_type(m.group(1))
        if t in _LOGIC:
            continue
        end = ms[i + 1].start() if i + 1 < len(ms) else len(payload)
        pl = re.sub(r'[()&|!\s]', '', payload[m.end():end]).strip(',').lower()
        out.append(f'{t}={pl}')
    return '\n'.join(out)


def rule_key(t, payload):
    """规则的比较用写法：内核报 ProcessPathRegex、配置里写 PROCESS-PATH-REGEX，去掉横线、空白再小写；
    组合规则（AND / OR / NOT）两边的连接写法不同，比较里面的小条件。"""
    tn = _norm_type(t)
    if tn in _LOGIC:
        return tn, _logic_sig(payload)
    return tn, re.sub(r'\s', '', payload or '').lower()


def live_rule_indexes(rules, keys):
    """rules：[(序号, 规则文字)]；keys：当前连接命中的 rule_key 集合。返回正在用的规则序号。

    条件完全一样的几条规则，内核只会命中排在最前的那条，所以只算第一条。
    """
    out, seen = set(), set()
    for index, text in rules:
        p = config_read.parse_rule(text)
        k = rule_key(p['type'], p['payload'])
        if k in seen:
            continue
        seen.add(k)
        if k in keys:
            out.add(index)
    return out


def hit_rules(rules, keys):
    """rules：[(序号, 规则文字)]；keys：某一行连接命中的 rule_key 集合。按规则顺序返回命中的规则序号（列表）。"""
    live = live_rule_indexes(rules, keys)
    return [i for i, _ in rules if i in live]


def real_host(host):
    """能拿来复制 / 加网站规则的网站名；（IP 地址，已隐藏）、（无主机名）这类占位返回空串。"""
    return '' if not host or host.startswith('（') else host


def real_process(name):
    """能拿来复制 / 加程序规则的程序名；（未知程序）、（专用端口 …）返回空串。"""
    return '' if not name or name.startswith('（') else name


def conn_host(meta):
    return safe.show_host(meta.get('host') or meta.get('sniffHost') or meta.get('destinationIP') or '')


class FlowTracker:
    def __init__(self, app_of=None):
        """app_of(程序名, 程序路径) → (显示名, 图标路径, 实际程序名或 '')：程序的显示名（任务管理器里的叫法，
        见 appinfo.lookup）；不给就直接显示程序名。"""
        self.app_of = app_of
        self.live = {}      # 连接 id → 最新一条记录（含 down_speed / up_speed，单位 字节/秒）
        self.last_time = None
        self.lock = threading.Lock()  # 后台线程更新、界面线程读取，要互斥

    def _info(self, c, idx):
        m = c.get('metadata') or {}
        chains = c.get('chains') or []
        line, node, mult, path = idx.describe_chain(chains)
        proc = conn_process(m)
        app, icon, via = proc, '', ''
        if self.app_of is not None and not proc.startswith('（'):
            try:
                app, icon, via = self.app_of(proc, m.get('processPath') or '')
            except Exception:    # 显示名读不出来不能耽误读连接，退回程序名
                app, icon, via = proc, '', ''
            app = app or proc
        return {
            'process': proc,
            'app': app,              # 显示名（如 Microsoft Edge、Weixin）
            'icon': icon,            # 取图标用的程序路径（只在内存里）
            'via': via,              # 显示的是启动它的软件时，实际程序名（如 WeChatAppEx.exe）
            'host': conn_host(m),
            'line': line,
            'node': node,
            'node_raw': chains[0] if chains else '',   # 最终节点的原名（查延迟用）
            'mult': mult,
            # 只在内存里用来比对是哪条规则，不显示、不写文件
            'rule_key': rule_key(c.get('rule'), c.get('rulePayload')),
            'rule': (c.get('rule') or '') + ((',' + safe.redact(c.get('rulePayload'))) if c.get('rulePayload') else ''),
            'up': int(c.get('upload') or 0),
            'down': int(c.get('download') or 0),
        }

    def update(self, connections, idx: NodeIndex, now=None):
        """connections 是 /connections 返回的 connections 列表；now 是读取时刻（秒）。"""
        with self.lock:
            self._update(connections, idx, now or 0)

    def _update(self, connections, idx, now):
        first = self.last_time is None
        dt = None if first else now - self.last_time
        seen = {}
        for c in connections or []:
            cid = c.get('id')
            if not cid:
                continue
            info = self._info(c, idx)
            old = self.live.get(cid)
            if first or not dt or dt <= 0:
                info['down_speed'] = info['up_speed'] = 0.0
            else:
                prev_down, prev_up = (old['down'], old['up']) if old else (0, 0)
                info['down_speed'] = max(0, info['down'] - prev_down) / dt
                info['up_speed'] = max(0, info['up'] - prev_up) / dt
            seen[cid] = info
        self.live = seen
        self.last_time = now

    @staticmethod
    def _key(info, mode):
        app = info.get('app') or info['process']
        name = {MODE_PROCESS: app, MODE_HOST: info['host'],
                MODE_BOTH: app + '  ·  ' + info['host']}[mode]
        return (name, info['line'], info['node'], info['mult'])

    def rows(self, mode=MODE_PROCESS):
        """返回汇总行：name, line, node, mult, speed（下载 字节/秒）, up_speed, rule（示例）；
        rule_keys（这一行的连接命中的规则，比较用写法）、hosts、procs（按出现顺序，去重）、node_raw（最终节点原名）；
        icon（取图标用的程序路径，按网站显示时为空）、vias（显示的是启动它的软件时，实际程序名）。
        procs 永远是真实程序名（复制、加程序规则用），name 里的程序部分是显示名。"""
        with self.lock:
            agg = {}
            for info in self.live.values():
                k = self._key(info, mode)
                r = agg.setdefault(k, {'speed': 0.0, 'up_speed': 0.0, 'rule': info['rule'],
                                       'rule_keys': set(), 'hosts': {}, 'procs': {}, 'vias': {},
                                       'icon': info.get('icon', '') if mode != MODE_HOST else '',
                                       'node_raw': info.get('node_raw', '')})
                r['speed'] += info['down_speed']
                r['up_speed'] += info['up_speed']
                if info['rule_key'][0]:
                    r['rule_keys'].add(info['rule_key'])
                r['hosts'][info['host']] = None
                r['procs'][info['process']] = None
                if info.get('via'):
                    r['vias'][info['via']] = None
        out = [{'name': name, 'line': line, 'node': node, 'mult': mult,
                **r, 'hosts': list(r['hosts']), 'procs': list(r['procs']), 'vias': list(r['vias'])}
               for (name, line, node, mult), r in agg.items()]
        out.sort(key=lambda x: (-x['speed'], x['name']))
        return out

    def hit_keys(self):
        """当前连接命中的规则（rule_key 集合；没有规则的连接不算）。"""
        with self.lock:
            return {i['rule_key'] for i in self.live.values() if i['rule_key'][0]}

    def total_speed(self):
        """所有连接合计的下载速度（字节/秒）。"""
        with self.lock:
            return sum(i['down_speed'] for i in self.live.values())


def fmt_bytes(n):
    n = float(n or 0)
    for unit in ('B', 'KB', 'MB', 'GB'):
        if n < 1024 or unit == 'GB':
            return (f'{n:.0f} {unit}' if unit == 'B' else f'{n:.1f} {unit}')
        n /= 1024
    return f'{n:.1f} GB'


def fmt_speed(bps):
    """字节/秒 → “1.2 MB/s”；0 返回 None，由界面显示红色“--”。"""
    if not bps or bps < 1:
        return None
    return fmt_bytes(bps) + '/s'
