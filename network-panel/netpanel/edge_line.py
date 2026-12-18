"""特定节点：单独开一个 Edge 窗口，这个窗口的全部流量只走所选线路（直连 / 固定线路 / 订阅线路某个节点）。

做法：
- Edge 用单独的资料文件夹（--user-data-dir）启动，和平时的 Edge 互不相通；带 --proxy-server 指向一个本机入口。
- 固定线路：直接用正式内核现有的专用入口端口（不改配置）。
- 直连 / 订阅节点：面板自己起一个私有小内核（verge-mihomo 复制一份改名 netpanel-mihomo.exe），
  只听 127.0.0.1 的一个空闲端口，规则只有一条 MATCH。完全不碰正式内核的配置。
- 打开前先经这个入口查一次出口 IP，查不通就不开浏览器。
- 关掉 Edge 窗口后，sweep() 发现窗口没了，停掉私有内核；无痕窗口的资料文件夹一并删掉。
- 窗口记录存在 data\\edge-lines\\sessions.json：面板关了窗口照样能用，重开面板会接着管。
"""
import ctypes
import json
import os
import pathlib
import re
import shutil
import socket
import subprocess
import threading
import time
import urllib.parse
from ctypes import wintypes

import yaml

from . import bjtime, config, diagnose

PORTS = range(17920, 17990)          # 私有内核用的端口（避开隔离验证端口）
LH = '127.0.0.1'
GRACE_S = 20                         # 刚打开的窗口：这么久内没找到 Edge 进程也先不算关闭

ROOT = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'edge-lines'
PROFILES = ROOT / 'profiles'
KERNELS = ROOT / 'kernels'
SESSIONS = ROOT / 'sessions.json'
LAST = ROOT / 'last.json'
KERNEL_EXE = ROOT / 'netpanel-mihomo.exe'
NOWIN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)
_LOCK = threading.RLock()

LOC_NAMES = {'TW': '台湾', 'JP': '日本', 'HK': '香港', 'US': '美国', 'SG': '新加坡', 'KR': '韩国',
             'CN': '中国大陆', 'GB': '英国', 'DE': '德国', 'FR': '法国', 'CA': '加拿大', 'AU': '澳大利亚',
             'NL': '荷兰', 'MO': '澳门', 'MY': '马来西亚', 'TH': '泰国', 'VN': '越南', 'IN': '印度'}


def line_direct():
    return config.current().direct_name


def line_fixed():
    return config.current().fixed_name


def line_sub():
    return config.current().sub_name


def lines_tuple():
    return (line_direct(), line_fixed(), line_sub())


def line_key(line):
    cfg = config.current()
    if line == cfg.direct_name:
        return 'direct'
    if line == cfg.fixed_name:
        return 'fixed'
    if line == cfg.sub_name:
        return 'sub'
    return 'other'


class LineError(Exception):
    """打开失败的原因（给用户看的中文）。"""


# ---------- 纯逻辑 ----------
def normalize_url(text):
    """整理用户粘贴的网址：去空白、补 https://；只接受 http / https。不合格抛 ValueError。"""
    s = (text or '').strip().strip('"\'<>')
    if not s:
        raise ValueError('先粘贴一个网址')
    if '://' not in s:
        if re.match(r'^[A-Za-z][A-Za-z0-9+.-]*:(?!\d)', s):
            raise ValueError('只支持 http / https 网址')
        s = 'https://' + s
    u = urllib.parse.urlsplit(s)
    if u.scheme.lower() not in ('http', 'https'):
        raise ValueError('只支持 http / https 网址')
    host = u.hostname or ''
    if not host or ' ' in host or ('.' not in host and host != 'localhost' and ':' not in host):
        raise ValueError('网址看起来不对：' + s[:80])
    return s


def short_url(url, n=60):
    """表格里显示的网址：去掉 https:// 和末尾斜杠，太长截断。"""
    s = url.split('://', 1)[-1].rstrip('/')
    return s if len(s) <= n else s[:n - 1] + '…'


def loc_name(code):
    code = (code or '').upper()
    return LOC_NAMES.get(code, code)


def kernel_config(port, node=None, ipv6=False):
    """私有内核配置：只听本机 port，全部流量走 node（None 表示直连）。不开控制接口、不开 TUN。"""
    cfg = {
        'mixed-port': port,
        'bind-address': LH,
        'allow-lan': False,
        'mode': 'rule',
        'log-level': 'warning',
        'ipv6': bool(ipv6),
        'find-process-mode': 'off',
        'profile': {'store-selected': False, 'store-fake-ip': False},
        'tun': {'enable': False},
        'proxies': [],
        'rules': ['MATCH,DIRECT'],
    }
    if node is not None:
        cfg['proxies'] = [node]
        cfg['rules'] = ['MATCH,' + node['name']]
    return cfg


def find_node(name, provider_data):
    """在订阅文件内容里按名字找节点定义（含地址和密码，只写进私有内核的配置文件）。"""
    for p in (provider_data or {}).get('proxies') or []:
        if isinstance(p, dict) and p.get('name') == name:
            return dict(p)
    return None


def edge_args(edge, profile, port, url):
    """Edge 启动参数。所有请求经 port 这个本机入口；WebRTC 不许绕开代理走 UDP；关 QUIC。"""
    return [str(edge),
            f'--user-data-dir={profile}',
            f'--proxy-server=http://{LH}:{port}',
            '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
            '--disable-quic',
            '--disable-sync',
            '--no-first-run',
            '--no-default-browser-check',
            '--disable-background-mode',
            '--new-window',
            url]


def profile_dir(line, private, stamp=None, root=None):
    """资料文件夹：保留登录的每条线路一个；无痕的每次新建一个 tmp-时间。"""
    root = root or PROFILES
    if private:
        return root / f'tmp-{stamp or time.strftime("%Y%m%d%H%M%S")}-{os.getpid() % 1000}'
    return root / line_key(line)


def pick_port(taken, free=None, ports=PORTS):
    """从私有内核端口里挑一个：不在 taken 里，且本机没被占用。"""
    free = free or port_free
    for p in ports:
        if p not in taken and free(p):
            return p
    raise LineError('私有入口的端口（17920～17989）都被占用了')


def proxy_port_of(cmdline):
    """从 Edge 命令行里读出 --proxy-server 的端口。"""
    for a in cmdline or []:
        if a.startswith('--proxy-server='):
            try:
                return urllib.parse.urlsplit(a.split('=', 1)[1]).port
            except ValueError:
                return None
    return None


def profile_of(cmdline):
    for a in cmdline or []:
        if a.startswith('--user-data-dir='):
            return a.split('=', 1)[1]
    return None


def same_path(a, b):
    return os.path.normcase(os.path.normpath(str(a))) == os.path.normcase(os.path.normpath(str(b)))


def under(path, root):
    p = os.path.normcase(os.path.normpath(str(path)))
    r = os.path.normcase(os.path.normpath(str(root)))
    return p.startswith(r + os.sep)


def line_text(s):
    """表格“节点”列。"""
    cfg = config.current()
    if s['line'] == cfg.sub_name:
        from .nodes import node_label
        return node_label(s.get('node') or '')
    if s['line'] == cfg.fixed_name:
        return f'{cfg.fixed_group} 当前节点'
    return '--'


# ---------- 记录 ----------
def load_sessions(path=None):
    try:
        d = json.loads((path or SESSIONS).read_text(encoding='utf-8'))
        return [s for s in d if isinstance(s, dict) and s.get('id')]
    except Exception:
        return []


def save_sessions(sessions, path=None):
    path = path or SESSIONS
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix('.tmp')
    tmp.write_text(json.dumps(sessions, ensure_ascii=False, indent=1), encoding='utf-8')
    os.replace(tmp, path)


def load_last():
    try:
        return json.loads(LAST.read_text(encoding='utf-8'))
    except Exception:
        return {}


def save_last(d):
    try:
        LAST.parent.mkdir(parents=True, exist_ok=True)
        LAST.write_text(json.dumps(d, ensure_ascii=False), encoding='utf-8')
    except OSError:
        pass


# ---------- 系统：端口、进程 ----------
def port_free(port):
    with socket.socket() as s:
        try:
            s.bind((LH, port))
            return True
        except OSError:
            return False


def port_open(port, timeout=0.3):
    try:
        with socket.create_connection((LH, port), timeout=timeout):
            return True
    except OSError:
        return False


def find_edge():
    return config.current().find_edge()


def edge_procs():
    """所有用了我们资料文件夹的 Edge 进程：[(pid, 资料文件夹, 代理端口, 是不是主进程)]。"""
    import psutil
    out = []
    for p in psutil.process_iter(['name']):
        if (p.info.get('name') or '').lower() != 'msedge.exe':
            continue
        try:
            cl = p.cmdline()
        except (psutil.Error, OSError):
            continue
        prof = profile_of(cl)
        if prof and under(prof, PROFILES):
            out.append((p.pid, prof, proxy_port_of(cl), not any(a.startswith('--type=') for a in cl)))
    return out


def kernel_procs():
    """我们自己的私有内核进程：{pid: 配置文件路径}。只认 netpanel-mihomo.exe，不会碰到正式内核。"""
    import psutil
    out = {}
    for p in psutil.process_iter(['name']):
        if (p.info.get('name') or '').lower() != KERNEL_EXE.name.lower():
            continue
        try:
            cl = p.cmdline()
        except (psutil.Error, OSError):
            continue
        cfg = cl[cl.index('-f') + 1] if '-f' in cl[:-1] else ''
        out[p.pid] = cfg
    return out


def _kill(pid, graceful=False, tree=False):
    args = ['taskkill', '/PID', str(pid)] + (['/T'] if tree else []) + ([] if graceful else ['/F'])
    subprocess.run(args, capture_output=True, creationflags=NOWIN, timeout=15)


def _ensure_kernel_exe():
    """把 Clash Verge 自带的内核复制一份改名。正在用旧副本时不覆盖。"""
    mihomo = config.current().mihomo_exe
    if not mihomo.exists():
        raise LineError('找不到 Clash Verge 自带的内核：' + str(mihomo))
    st = mihomo.stat()
    if KERNEL_EXE.exists():
        k = KERNEL_EXE.stat()
        if k.st_size == st.st_size and int(k.st_mtime) == int(st.st_mtime):
            return
        if kernel_procs():
            return
    KERNEL_EXE.parent.mkdir(parents=True, exist_ok=True)
    shutil.copy2(mihomo, KERNEL_EXE)


def start_kernel(kdir, port):
    """按 kdir\\config.yaml 起私有内核，等端口能连上。返回进程编号。"""
    _ensure_kernel_exe()
    cfg = kdir / 'config.yaml'
    log = open(kdir / 'kernel.log', 'ab')
    try:
        proc = subprocess.Popen([str(KERNEL_EXE), '-d', str(kdir), '-f', str(cfg)], stdout=log, stderr=log,
                                stdin=subprocess.DEVNULL, creationflags=NOWIN)
    finally:
        log.close()
    for _ in range(60):
        if port_open(port):
            return proc.pid
        if proc.poll() is not None:
            break
        time.sleep(0.15)
    try:
        proc.kill()
    except OSError:
        pass
    tail = ''
    try:
        tail = (kdir / 'kernel.log').read_text(encoding='utf-8', errors='replace')[-200:]
    except OSError:
        pass
    from . import safe
    raise LineError('私有入口没有启动起来' + ('：' + safe.redact(tail.strip()) if tail.strip() else ''))


def stop_kernel(pid):
    if not pid:
        return
    if pid in kernel_procs():
        _kill(pid)


def check_exit(port):
    """经入口查出口：(IP, 地区代码, 毫秒)。查一次不通隔 1 秒再试一次。"""
    last = None
    for i in range(2):
        try:
            ip, loc, ms = diagnose._trace_via(port)
            if ip:
                return ip, loc, ms
            last = '没取到出口 IP'
        except Exception as e:
            last = diagnose._err(e)
        if i == 0:
            time.sleep(1)
    raise LineError('经这条线路访问不通：' + str(last))


def provider_data(runtime):
    cfg = config.current()
    pvs = (runtime or {}).get('proxy-providers') or {}
    pv = pvs.get(cfg.sub_provider) or (next(iter(pvs.values()), {}) if pvs else {})
    path = pv.get('path')
    if not path:
        raise LineError(f'配置里没有{cfg.sub_display}订阅提供者')
    return yaml.safe_load((cfg.clash_dir / path).read_text(encoding='utf-8'))


# ---------- 打开 / 查出口 / 关闭 / 巡查 ----------
def prepare(line, node, runtime, sessions):
    """准备入口：固定线路直接用专用端口；直连 / 订阅节点起私有内核。返回 (端口, 内核进程编号, 内核目录)。"""
    cfg = config.current()
    if line == cfg.fixed_name:
        fp = cfg.fixed_port
        if not port_open(fp):
            raise LineError(f'{cfg.fixed_display}入口（{fp}）没在监听：Clash 可能没开')
        return fp, None, None
    nd = None
    if line == cfg.sub_name:
        if not node:
            raise LineError(f'先选一个{cfg.sub_display}节点')
        nd = find_node(node, provider_data(runtime))
        if nd is None:
            raise LineError('订阅里找不到这个节点（可能刚更新过订阅），换一个试试')
    taken = {s['port'] for s in sessions}
    try:
        taken |= {p for _, _, p, _ in edge_procs() if p}
    except Exception:
        pass
    port = pick_port(taken)
    kdir = KERNELS / str(port)
    if kdir.exists():
        shutil.rmtree(kdir, ignore_errors=True)
    kdir.mkdir(parents=True, exist_ok=True)
    kcfg = kernel_config(port, nd, (runtime or {}).get('ipv6', False))
    (kdir / 'config.yaml').write_text(yaml.safe_dump(kcfg, allow_unicode=True, sort_keys=False), encoding='utf-8')
    return port, start_kernel(kdir, port), kdir


def _drop_kernel(pid, kdir):
    stop_kernel(pid)
    if kdir:
        for _ in range(10):
            shutil.rmtree(kdir, ignore_errors=True)
            if not pathlib.Path(kdir).exists():
                break
            time.sleep(0.2)


def _probe(line, node, runtime, sessions):
    """只查出口 IP：起入口 → 查 → 收掉入口。返回 (IP, 地区代码, 毫秒)。"""
    port, pid, kdir = prepare(line, node, runtime, sessions)
    try:
        return check_exit(port)
    finally:
        if pid:
            _drop_kernel(pid, kdir)


def _open_window(line, node, url, private, runtime, sessions):
    """打开一个特定节点窗口。成功返回新记录（已存盘）和一句提示。"""
    url = normalize_url(url)
    edge = find_edge()
    if not edge:
        raise LineError('找不到 Edge（msedge.exe）')
    note = ''
    prof = profile_dir(line, private)
    if not private:
        try:
            busy = any(same_path(p, prof) for _, p, _, _ in edge_procs())
        except Exception:
            busy = False
        if busy:
            private, prof = True, profile_dir(line, True)
            note = '这条线路保留登录的窗口已经开着，这个窗口改为无痕'
    port, pid, kdir = prepare(line, node, runtime, sessions)
    try:
        ip, loc, ms = check_exit(port)
        prof.mkdir(parents=True, exist_ok=True)
        subprocess.Popen(edge_args(edge, prof, port, url), stdin=subprocess.DEVNULL, stdout=subprocess.DEVNULL,
                         stderr=subprocess.DEVNULL, creationflags=NOWIN)
    except Exception:
        if pid:
            _drop_kernel(pid, kdir)
        raise
    s = {'id': f'{int(time.time() * 1000)}-{port}', 'line': line,
         'node': node if line == line_sub() else None,
         'port': port, 'kernel_pid': pid, 'kernel_dir': str(kdir) if kdir else None, 'profile': str(prof),
         'private': private, 'url': url, 'ip': ip, 'loc': loc, 'ms': ms,
         'opened': bjtime.now('%m-%d %H:%M'), 'opened_ts': time.time()}
    save_sessions(sessions + [s])
    return s, note


def _cleanup(s):
    if s.get('kernel_pid'):
        _drop_kernel(s['kernel_pid'], s.get('kernel_dir'))
    if s.get('private') and s.get('profile') and under(s['profile'], PROFILES):
        for _ in range(15):
            shutil.rmtree(s['profile'], ignore_errors=True)
            if not pathlib.Path(s['profile']).exists():
                break
            time.sleep(0.3)


def _close_window(sid):
    """关掉一个窗口：先正常关 Edge，几秒后还在就强制结束；再收掉入口和无痕资料。"""
    sessions = load_sessions()
    s = next((x for x in sessions if x['id'] == sid), None)
    if not s:
        return None
    pids = [pid for pid, p, _, main in edge_procs() if same_path(p, s['profile']) and main]
    for pid in pids:
        _kill(pid, graceful=True)
    for _ in range(25):
        if not any(same_path(p, s['profile']) for _, p, _, _ in edge_procs()):
            break
        time.sleep(0.2)
    else:
        for pid, p, _, main in edge_procs():
            if same_path(p, s['profile']) and main:
                _kill(pid, tree=True)
    _cleanup(s)
    save_sessions([x for x in load_sessions() if x['id'] != sid])
    return s


def _sweep(now=None):
    """巡查：窗口关掉了的收掉入口；Edge 还开着但私有内核没了的重新起；清掉无主内核和无痕资料。"""
    now = now or time.time()
    sessions = load_sessions()
    procs = edge_procs()
    kernels = kernel_procs()
    alive, gone, changed = [], [], False
    for s in sessions:
        mine = [x for x in procs if same_path(x[1], s['profile'])]
        if not mine and now - s.get('opened_ts', 0) > GRACE_S:
            _cleanup(s)
            gone.append(s)
            continue
        if s.get('kernel_dir') and s.get('kernel_pid') not in kernels:
            kdir = pathlib.Path(s['kernel_dir'])
            if (kdir / 'config.yaml').exists() and port_free(s['port']):
                try:
                    s['kernel_pid'] = start_kernel(kdir, s['port'])
                    changed = True
                except LineError:
                    pass
        alive.append(s)
    keep = {s.get('kernel_pid') for s in alive}
    for pid, cfg in kernels.items():
        if pid not in keep and (not cfg or under(cfg, KERNELS)):
            _kill(pid)
    if PROFILES.exists():
        used = {os.path.normcase(os.path.normpath(p)) for _, p, _, _ in procs}
        known = {os.path.normcase(os.path.normpath(s['profile'])) for s in alive}
        for d in PROFILES.glob('tmp-*'):
            n = os.path.normcase(os.path.normpath(str(d)))
            if n not in used and n not in known:
                shutil.rmtree(d, ignore_errors=True)
    if gone or changed:
        save_sessions(alive)
    return alive, gone


# ---------- 把窗口调到最前 ----------
def bring_to_front(sid):
    s = next((x for x in load_sessions() if x['id'] == sid), None)
    if not s:
        return False
    pids = {pid for pid, p, _, _ in edge_procs() if same_path(p, s['profile'])}
    if not pids:
        return False
    user32 = ctypes.windll.user32
    found = []

    @ctypes.WINFUNCTYPE(wintypes.BOOL, wintypes.HWND, wintypes.LPARAM)
    def each(hwnd, _):
        if user32.IsWindowVisible(hwnd) and user32.GetWindowTextLengthW(hwnd) > 0:
            pid = wintypes.DWORD()
            user32.GetWindowThreadProcessId(hwnd, ctypes.byref(pid))
            if pid.value in pids:
                found.append(hwnd)
        return True
    user32.EnumWindows(each, 0)
    for hwnd in found[:1]:
        if user32.IsIconic(hwnd):
            user32.ShowWindow(hwnd, 9)     # SW_RESTORE
        user32.SetForegroundWindow(hwnd)
    return bool(found)


def probe(line, node, runtime):
    with _LOCK:
        return _probe(line, node, runtime, load_sessions())


def open_window(line, node, url, private, runtime):
    with _LOCK:
        return _open_window(line, node, url, private, runtime, load_sessions())


def close_window(sid):
    with _LOCK:
        return _close_window(sid)


def sweep(now=None):
    with _LOCK:
        return _sweep(now)
