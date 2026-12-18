"""“更新节点”：马上让内核把自动选节点的分组（Fallback）测一遍，不通的节点立刻换掉；
再断开还卡在已被换掉、且刚测不通的订阅节点上的旧连接（程序会自己重连到新节点）。

只做测速和断开连接，不改配置文件、不改任何分组的手动选择。
URLTest 分组不测：内核对它测速时会清掉手动指定的节点，交给内核按原来的时间自己测。
锁定项和固定线路上的连接一律不断。
"""
import concurrent.futures
import urllib.parse

from . import config
from .nodes import NodeIndex, node_label

AUTO_TYPES = {'Fallback'}
TIMEOUT_MS = 5000


def auto_levels(idx):
    """要测的分组，按层次分批：先测最里层（成员都是节点的），再测包着它们的外层。"""
    groups = idx.groups
    depth = {}

    def d(name, seen=()):
        if name in depth:
            return depth[name]
        if name in seen:
            return 0
        g = groups.get(name) or {}
        inner = [d(m, seen + (name,)) for m in g.get('all') or [] if m in groups]
        depth[name] = 1 + max(inner, default=0)
        return depth[name]

    auto = sorted(n for n, g in groups.items() if g.get('type') in AUTO_TYPES)
    levels = {}
    for n in auto:
        levels.setdefault(d(n), []).append(n)
    return [levels[k] for k in sorted(levels)]


def label(idx, node):
    return node_label(node) if node in idx.sub_nodes else (node or '—')


def changes(before, after):
    """分组当前选择变了的：[(分组, 原来最终节点, 现在最终节点)]。"""
    out = []
    for name, g in after.groups.items():
        if name not in before.groups or g.get('type') not in AUTO_TYPES:
            continue
        if before.groups[name].get('now') != g.get('now'):
            out.append((name, label(before, before.resolve(name)), label(after, after.resolve(name))))
    return out


def stale_connections(conns, idx):
    """该断开的连接 id：最终节点是订阅节点、它刚测不通、而且它所在的分组已经换到别的节点了。"""
    cfg = config.current()
    protected_groups = set(cfg.fixed_groups) | ({cfg.locked_group} if cfg.locked_group else set())
    locked_procs = set(cfg.locked_processes)
    locked_words = set(cfg.locked_keywords)
    out = []
    for c in conns or []:
        chains = c.get('chains') or []
        cid = c.get('id')
        if not cid or len(chains) < 2:
            continue
        node, entry = chains[0], chains[-1]
        proc = ((c.get('metadata') or {}).get('process') or '').lower()
        if node not in idx.sub_nodes:
            continue
        if proc in locked_procs or any(w in proc for w in locked_words):
            continue
        if any(g in protected_groups for g in chains):
            continue
        ms = (idx.delay.get(node) or (None,))[0]
        if ms == 0 and idx.resolve(entry) != node:
            out.append(cid)
    return out


def run(api, close=True):
    """跑一次。返回 {'changes': [...], 'closed': 断开几条, 'tested': 测了几个分组, 'failed': [没测成的分组]}。"""
    idx = NodeIndex(api.proxies(), api.providers())
    default_url = config.current().delay_url
    tested, failed = 0, []

    def one(name):
        g = idx.groups[name]
        url = g.get('testUrl') or default_url
        try:
            api.get('/group/' + urllib.parse.quote(name, safe='') + '/delay',
                    {'url': url, 'timeout': str(TIMEOUT_MS)})
            return True
        except Exception:
            return False

    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        for level in auto_levels(idx):
            for name, ok in zip(level, ex.map(one, level)):
                tested += 1
                if not ok:
                    failed.append(name)
    after = NodeIndex(api.proxies(), api.providers())
    closed = 0
    if close:
        for cid in stale_connections(api.connections().get('connections'), after):
            try:
                st, _ = api.close_connection(cid)
                closed += st in (200, 204)
            except Exception:
                pass
    return {'changes': changes(idx, after), 'closed': closed, 'tested': tested, 'failed': failed}


def summary(res):
    """状态栏上的一句话。"""
    parts = [f'{g}：{a} → {b}' for g, a, b in res['changes']]
    text = '；'.join(parts) if parts else '节点都没有更换（当前用的节点都通，或者没有能换的）'
    if res['closed']:
        text += f'；已断开 {res["closed"]} 条卡在坏节点上的旧连接'
    if res['failed']:
        text += '；没测成：' + '、'.join(res['failed'])
    return '更新节点完成：' + text
