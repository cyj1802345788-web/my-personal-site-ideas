"""记住“选-”分组里选了哪个节点（状态文件），Clash 重新加载或重启后按记录恢复。

内核开了 store-selected，一般自己就会记住；这里是保底。只管“选-”开头的分组，
不碰其他业务分组。文件里只有分组名和节点名，没有地址和凭据。
"""
import json
import pathlib
import threading

from .rules_write import SEL_PREFIX

FILE = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'node_choices.json'
_lock = threading.Lock()


def load(path=None):
    path = path or FILE
    try:
        d = json.loads(pathlib.Path(path).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return {}
    return {k: v for k, v in d.items() if isinstance(k, str) and k.startswith(SEL_PREFIX) and isinstance(v, str)}


def _save_all(d, path=None):
    path = pathlib.Path(path or FILE)
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1, sort_keys=True), encoding='utf-8')
    tmp.replace(path)


def save(group, node, path=None):
    if not group.startswith(SEL_PREFIX):
        raise ValueError('只记录“选-”分组')
    with _lock:
        d = load(path)
        d[group] = node
        _save_all(d, path)


def forget(group, path=None):
    with _lock:
        d = load(path)
        if d.pop(group, None) is not None:
            _save_all(d, path)


def choose(api, group, node, path=None):
    """在“选-”分组里选一个节点并记下来。只动“选-”分组，别的分组一律拒绝。"""
    if not str(group).startswith(SEL_PREFIX):
        raise ValueError('面板只能切换“选-”分组的节点')
    g = (api.proxies() or {}).get(group) or {}
    if g.get('type') != 'Selector':
        raise ValueError('找不到这个分组：' + str(group)[:40])
    if node not in (g.get('all') or []):
        raise ValueError('这个分组里没有这个节点')
    status, _ = api.select(group, node)
    if status not in (200, 204):
        raise ValueError(f'切换没成功（返回 {status}）')
    save(group, node, path)
    return node


def restore(api, path=None):
    """把记录里的选择补回去（只补“选-”分组、节点还在的）。返回补了哪些 [(组, 节点)]。"""
    px = api.proxies() or {}
    done = []
    for g, n in load(path).items():
        cur = px.get(g) or {}
        if cur.get('type') == 'Selector' and cur.get('now') != n and n in (cur.get('all') or []):
            api.select(g, n)
            done.append((g, n))
    return done
