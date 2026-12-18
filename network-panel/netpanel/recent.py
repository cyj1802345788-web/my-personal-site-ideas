"""最近修改：哪些规则是最近几天在面板里新加或改过的（分流列表的“最近修改”）。

两个来源：
1. 面板每次“应用”留下的备份 split-backups\\netpanel-<UTC 时间>\\：比较 runtime-before.yaml 和
   runtime-candidate.yaml，改之后才有的规则文字就是这次新加或改过的（改线路、换成单独节点分组都会让文字变）。
   没执行或回滚了的那次，它的新规则不在现在的规则里，自然对不上，不会误标。
2. 已有单独“选-”分组的规则直接切节点，不重新加载、不留备份：切成功时记一笔（data\\recent_choices.json），
   记录里有分组名、节点名、切换前的节点和时间，没有地址和凭据。

恢复（分流列表修改列的“恢复”）：mark_undo() 给最近修改过的规则找出最近那次改动和改动前的样子。
备份里的 plan.json 记着当时的改动清单：'add' 新加的 → 恢复就是删除；'set_target' 改线路 → 恢复成原来的去向；
切节点 → 切回切换前的节点。原来的“选-”分组用的哪个节点，从换节点记录和备份里的 add_group 倒查。
"""
import datetime
import json
import pathlib
import re
import threading

import yaml

from .config_read import parse_rule
from .rules_write import SEL_PREFIX, PlanError, replace_target, sel_group_name

DAYS = 7
FILE = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'recent_choices.json'
_DIR_RE = re.compile(r'^netpanel-(\d{8}T\d{6}Z)$')
_lock = threading.Lock()
KEEP = 200     # 换节点记录最多留多少笔


def _utc_now():
    return datetime.datetime.now(datetime.timezone.utc)


def _stamp_time(name):
    """备份文件夹名 → 时间（UTC）；不是面板备份返回 None。"""
    m = _DIR_RE.match(name)
    if not m:
        return None
    try:
        return datetime.datetime.strptime(m.group(1), '%Y%m%dT%H%M%SZ').replace(tzinfo=datetime.timezone.utc)
    except ValueError:
        return None


def _rules_of(path):
    try:
        d = yaml.safe_load(pathlib.Path(path).read_text(encoding='utf-8')) or {}
    except (OSError, ValueError, yaml.YAMLError):
        return None
    return [str(r) for r in (d.get('rules') or [])] if isinstance(d, dict) else None


def from_backups(backup_dir, now=None, days=DAYS):
    """{规则文字: 最近一次改动的时间（UTC）}：days 天内面板备份里改之后才有的规则。"""
    now = now or _utc_now()
    since = now - datetime.timedelta(days=days)
    out = {}
    try:
        dirs = list(pathlib.Path(backup_dir).iterdir())
    except OSError:
        return out
    for d in dirs:
        t = _stamp_time(d.name)
        if t is None or t < since or not d.is_dir():
            continue
        before, after = _rules_of(d / 'runtime-before.yaml'), _rules_of(d / 'runtime-candidate.yaml')
        if before is None or after is None:
            continue
        old = set(before)
        for text in after:
            if text not in old and (text not in out or out[text] < t):
                out[text] = t
    return out


def _load(path):
    try:
        d = json.loads(pathlib.Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return []
    return [x for x in d if isinstance(x, dict) and isinstance(x.get('group'), str)
            and isinstance(x.get('time'), str)] if isinstance(d, list) else []


def record_choice(group, node, path=None, now=None, prev=None):
    """记一笔：group 这个分组从 prev 切到了 node（prev 不知道就不记）。"""
    path = pathlib.Path(path or FILE)
    t = (now or _utc_now()).strftime('%Y-%m-%dT%H:%M:%SZ')
    item = {'group': str(group), 'node': str(node), 'time': t}
    if prev:
        item['prev'] = str(prev)
    with _lock:
        items = _load(path) + [item]
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix('.tmp')
        tmp.write_text(json.dumps(items[-KEEP:], ensure_ascii=False, indent=1), encoding='utf-8')
        tmp.replace(path)


def from_choices(path=None, now=None, days=DAYS):
    """{分组名: 最近一次切节点的时间（UTC）}：days 天内的。"""
    now = now or _utc_now()
    since = now - datetime.timedelta(days=days)
    out = {}
    for x in _load(path or FILE):
        try:
            t = datetime.datetime.strptime(x['time'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)
        except ValueError:
            continue
        g = x['group']
        if t >= since and (g not in out or out[g] < t):
            out[g] = t
    return out


def mark(rules, by_text, by_group):
    """给每条规则填 r['recent']：最近一次改动的时间（UTC），没有就是 None。
    规则文字在备份里改过，或它走的分组最近切过节点，都算。"""
    for r in rules:
        ts = [t for t in (by_text.get(r['text']), by_group.get(r.get('target'))) if t]
        r['recent'] = max(ts) if ts else None
    return rules


# ---------- 恢复：最近那次改动之前是什么样 ----------
def _panel_backups(backup_dir):
    """面板备份 [(时间, 文件夹)]，新的在前。"""
    try:
        dirs = list(pathlib.Path(backup_dir).iterdir())
    except OSError:
        return []
    out = [(t, d) for d in dirs for t in [_stamp_time(d.name)] if t is not None and d.is_dir()]
    return sorted(out, key=lambda x: x[0], reverse=True)


def _plan_ops(d):
    """备份里 plan.json 的改动清单；没有或看不懂返回 []。"""
    try:
        x = json.loads((pathlib.Path(d) / 'plan.json').read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return []
    ops = x.get('ops') if isinstance(x, dict) else None
    return [o for o in ops if isinstance(o, dict)] if isinstance(ops, list) else []


def _records(path):
    """换节点记录 [(时间, 分组, 节点, 切换前节点或 None)]。"""
    out = []
    for x in _load(path):
        try:
            t = datetime.datetime.strptime(x['time'], '%Y-%m-%dT%H:%M:%SZ').replace(tzinfo=datetime.timezone.utc)
        except ValueError:
            continue
        prev = x.get('prev') if isinstance(x.get('prev'), str) else None
        out.append((t, x['group'], str(x.get('node') or ''), prev))
    return out


def _norm_group(name):
    try:
        return sel_group_name(name)
    except PlanError:
        return str(name)


def group_node(group, before, plans, records):
    """“选-”分组 group 在 before 这个时刻之前最后选的节点：看换节点记录和备份里新建分组时定的节点。
    plans：[(时间, 改动清单)]；不知道返回 None。"""
    ev = [(t, n) for t, g, n, _ in records if g == group and n and t < before]
    ev += [(t, str(o['node'])) for t, ops in plans for o in ops
           if t < before and o.get('kind') == 'add_group' and o.get('node') and _norm_group(o.get('name')) == group]
    return max(ev, key=lambda x: x[0])[1] if ev else None


def _from_ops(text, t, ops):
    """规则文字 text 是 t 那次应用新出现的：按改动清单看它原来是什么样。"""
    for o in ops:
        if o.get('kind') == 'add' and o.get('rule') == text:
            return {'kind': 'added', 'time': t}
    for o in ops:
        if o.get('kind') != 'set_target' or not isinstance(o.get('rule'), str):
            continue
        try:
            if replace_target(o['rule'], str(o.get('target'))) == text:
                return {'kind': 'edit', 'time': t, 'before': o['rule'],
                        'before_target': parse_rule(o['rule'])['target']}
        except PlanError:
            continue
    return {'kind': 'unknown', 'time': t}


def mark_undo(rules, backup_dir, choices_path=None, now=None, days=DAYS):
    """给每条规则填 r['undo']：最近那次改动和改动前的样子（只看 r['recent'] 有值的规则，其余是 None）。

    {'kind': 'added', 'time'}                                  新加的，恢复 = 删除
    {'kind': 'edit', 'time', 'before', 'before_target', 'before_node'}  改过线路，恢复 = 改回 before_target
        （before_target 是“选-”分组时 before_node 是它当时的节点，不知道是 None）
    {'kind': 'select', 'time', 'group', 'node', 'prev'}        切过节点，恢复 = 切回 prev（不知道是 None）
    {'kind': 'unknown', 'time'}                                备份里看不出原来是什么样
    """
    now = now or _utc_now()
    since = now - datetime.timedelta(days=days)
    bks = _panel_backups(backup_dir)
    plans = [(t, _plan_ops(d)) for t, d in bks]
    ops_of = {id(d): ops for (_, d), (_, ops) in zip(bks, plans)}
    recs = _records(choices_path or FILE)
    want = {r['text'] for r in rules if r.get('recent')}
    text_ev = {}
    for t, d in bks:                     # 新的在前：每条规则取最近那次
        if t < since or not (want - set(text_ev)):
            break
        before, after = _rules_of(d / 'runtime-before.yaml'), _rules_of(d / 'runtime-candidate.yaml')
        if before is None or after is None:
            continue
        old = set(before)
        for text in after:
            if text in want and text not in old and text not in text_ev:
                text_ev[text] = _from_ops(text, t, ops_of[id(d)])
    for r in rules:
        r['undo'] = None
        if not r.get('recent'):
            continue
        cands = []
        if r['text'] in text_ev:
            cands.append(dict(text_ev[r['text']]))
        g = str(r.get('target') or '')
        if g.startswith(SEL_PREFIX):
            rs = [x for x in recs if x[1] == g and x[0] >= since]
            if rs:
                t, _, node, prev = max(rs, key=lambda x: x[0])
                cands.append({'kind': 'select', 'time': t, 'group': g, 'node': node,
                              'prev': prev or group_node(g, t, plans, recs)})
        if not cands:
            continue
        u = max(cands, key=lambda x: x['time'])
        if u['kind'] == 'edit':
            bt = str(u['before_target'])
            u['before_node'] = group_node(bt, u['time'], plans, recs) if bt.startswith(SEL_PREFIX) else None
        r['undo'] = u
    return rules
