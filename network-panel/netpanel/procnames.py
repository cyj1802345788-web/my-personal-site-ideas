"""规则里的程序 → 任务管理器里显示的名字（如 msedge.exe → Microsoft Edge）。

任务管理器“进程”页显示的是程序文件里写的“文件说明”。这里读正在运行的程序的文件说明，
按规则里的程序条件（程序名 / 程序名匹配 / 路径 / 路径匹配）对上，记进 data\\proc_names.json，
下次程序没在运行也能显示。对不上的用程序名（去掉 .exe）代替。文件里只有规则条件和显示名。
"""
import json
import pathlib
import re
import subprocess
import threading
import time
from collections import Counter

FILE = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'proc_names.json'
PROC_TYPES = ('PROCESS-NAME', 'PROCESS-NAME-REGEX', 'PROCESS-PATH', 'PROCESS-PATH-REGEX')
# 路径里这些文件夹名太笼统，不拿来当程序名
_GENERIC_DIRS = {'programs', 'program files', 'program files (x86)', 'resources', 'bin', 'plugins', 'xplugin',
                 'appdata', 'appdatamoved', 'local', 'roaming', 'users', 'tencent', 'app', 'apps'}
RESCAN_S = 600          # 最多 10 分钟重新读一次运行中的程序（读一次约 5 秒，在后台线程里）
_lock = threading.Lock()
_cache = None
_last_scan = 0.0
_tried = set()


def _key(t, payload):
    return f'{t.upper()}|{payload}'


def _strip_exe(name):
    return re.sub(r'(?i)\.exe$', '', name)


def _regex_text(rx):
    """把正则粗略还原成文字：去掉 (?i)、^、$、.*，\\\\ → \\，\\. → .。"""
    s = re.sub(r'^\(\?[a-z]+\)', '', rx)
    s = s.replace('.*', '').replace('\\\\', '\\').replace('\\.', '.')
    return s.strip('^$')


def fallback(t, payload):
    """没有对上运行中的程序时的显示名。"""
    t = t.upper()
    if t == 'PROCESS-NAME':
        return _strip_exe(payload)
    if t == 'PROCESS-PATH':
        return _strip_exe(payload.replace('/', '\\').rsplit('\\', 1)[-1])
    s = _regex_text(payload)
    if t == 'PROCESS-NAME-REGEX':
        m = re.match(r'[\w一-鿿]+', s)
        return m.group(0) if m else '某些程序'
    parts = [p for p in re.split(r'[\\/]+', s) if p and not p.endswith(':')]
    if parts and parts[-1].lower().endswith('.exe'):
        return _strip_exe(parts[-1])
    named = [p for p in parts if p.lower() not in _GENERIC_DIRS and re.match(r'^[\w一-鿿 .-]+$', p)]
    return named[-1] if named else '某些程序'


def _load():
    global _cache
    if _cache is None:
        try:
            d = json.loads(FILE.read_text(encoding='utf-8'))
            _cache = {k: v for k, v in d.items() if isinstance(k, str) and isinstance(v, str)}
        except (OSError, ValueError):
            _cache = {}
    return _cache


def label(t, payload):
    """规则里一个程序条件的显示名（任务管理器里的名字；不知道时用程序名）。"""
    with _lock:
        return _load().get(_key(t, payload)) or fallback(t, payload)


def running():
    """正在运行的程序：[{'name': 'msedge.exe', 'path': 完整路径, 'desc': 文件说明}]。读不到路径的跳过。"""
    cmd = ['powershell', '-NoProfile', '-NonInteractive', '-Command',
           '[Console]::OutputEncoding=[Text.Encoding]::UTF8;'
           'Get-Process | Where-Object { $_.Path } | ForEach-Object { '
           '[pscustomobject]@{n=$_.ProcessName; p=$_.Path; d=$_.Description; r=$_.Product} } | ConvertTo-Json -Compress']
    try:
        r = subprocess.run(cmd, capture_output=True, timeout=30,
                           creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
        data = json.loads(r.stdout.decode('utf-8', 'replace') or '[]')
    except (OSError, subprocess.SubprocessError, ValueError):
        return []
    if isinstance(data, dict):
        data = [data]
    out = []
    for x in data:
        p = str(x.get('p') or '')
        desc = str(x.get('d') or '').strip() or str(x.get('r') or '').strip()
        if p:
            out.append({'name': p.replace('/', '\\').rsplit('\\', 1)[-1], 'path': p, 'desc': desc})
    return out


def _matches(t, payload, proc):
    t = t.upper()
    try:
        if t == 'PROCESS-NAME':
            return proc['name'].lower() == payload.lower()
        if t == 'PROCESS-PATH':
            return proc['path'].lower() == payload.lower()
        if t == 'PROCESS-NAME-REGEX':
            return re.search(payload, proc['name']) is not None
        if t == 'PROCESS-PATH-REGEX':
            return re.search(payload, proc['path']) is not None
    except re.error:
        return False
    return False


def pick_name(t, payload, procs):
    """在运行中的程序里找规则条件对应的程序，返回它的文件说明（几个都对上时取最多的那个）；对不上返回 None。"""
    hit = [p for p in procs if p['desc'] and _matches(t, payload, p)]
    if not hit:
        return None
    # 路径匹配常常对上一个文件夹里的好几个程序：优先取和文件夹同名的那个（D:\QQ\ → QQ.exe）
    want = fallback(t, payload).lower()
    same = [p['desc'] for p in hit if _strip_exe(p['name']).lower() == want]
    return Counter(same or [p['desc'] for p in hit]).most_common(1)[0][0]


def update(conds, procs=None, path=None):
    """conds：规则里的程序条件 [(类型, 内容)]。对上运行中的程序就记下名字。返回新记下的个数。"""
    global _cache
    procs = running() if procs is None else procs
    found = {}
    for t, pl in conds:
        name = pick_name(t, pl, procs)
        if name:
            found[_key(t, pl)] = name[:60]
    with _lock:
        d = dict(_load()) if path is None else {}
        changed = {k: v for k, v in found.items() if d.get(k) != v}
        if not changed:
            return 0
        d.update(changed)
        f = pathlib.Path(path or FILE)
        f.parent.mkdir(parents=True, exist_ok=True)
        tmp = f.with_suffix('.tmp')
        tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1, sort_keys=True), encoding='utf-8')
        tmp.replace(f)
        if path is None:
            _cache = d
    return len(changed)


def update_if_needed(conds):
    """有新的程序条件还没试过，或者离上次读超过 10 分钟，才读一次运行中的程序。"""
    global _last_scan
    keys = {_key(t, pl) for t, pl in conds}
    if not (keys - _tried) and time.time() - _last_scan < RESCAN_S:
        return 0
    _last_scan = time.time()
    _tried.update(keys)
    return update(conds)
