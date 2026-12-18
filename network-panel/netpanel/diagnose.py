"""线路诊断。所有结果只含 通/不通、毫秒、True/False 和节点名，不含任何地址。

- 国内直连：不经代理，直接连配置的国内测试网站，看延迟。
- 默认线路（订阅线路）：通过控制接口测在用节点延迟。
- 固定线路：
  - 基础模式：测本机到节点的 TCP 握手 + 经内核测全程延迟 + 可选的出口比对（只报 True / False）。
  - 可选中转两段模式（relay_check.enabled=true）：第 1 段测本机到中转节点；第 2 段在填写了
    SSH 主机别名时通过 SSH 上中转节点测上游代理，未填时根据全程结果推断或跳过。
"""
import concurrent.futures
import http.client
import json
import socket
import ssl
import statistics
import subprocess
import time
import urllib.parse

from . import bjtime, config, config_read, safe
from .nodes import node_label, parse_node

# 在中转节点上运行的检测脚本（仅在启用 relay_check 且配置了 SSH 时使用）：
# 只读 /proc 看代理服务在不在、入口端口在不在监听，并测试到上游 SOCKS5 的连通。
# 运行前会在最前面补上 PORT 与 CFG_PATH。
REMOTE_SCRIPT = r'''
import json, os, socket, struct, time
res = {}
def _comm(pid):
    try:
        return open("/proc/%s/comm" % pid).read().strip()
    except Exception:
        return ""
try:
    res["svc_run"] = any(_comm(x).startswith(("xray", "sing-box", "v2ray")) for x in os.listdir("/proc") if x.isdigit())
except Exception:
    res["svc_run"] = None
def _listening(port):
    hx = "%04X" % port
    for f in ("/proc/net/tcp", "/proc/net/tcp6"):
        try:
            for l in open(f).readlines()[1:]:
                a = l.split()
                if a[1].rsplit(":", 1)[1] == hx and a[3] == "0A":
                    return True
        except Exception:
            pass
    return False
res["listen"] = _listening(PORT) if PORT else None
try:
    c = json.load(open(CFG_PATH))
    o = next(x for x in c.get("outbounds", []) if x.get("protocol") == "socks")
    s = o["settings"]["servers"][0]
    h, p = s["address"], int(s["port"])
    u = (s.get("users") or [{}])[0]
    res["found"] = True
except Exception as e:
    res["found"] = False
    res["err"] = type(e).__name__
    print(json.dumps(res)); raise SystemExit
t = []
for i in range(3):
    a = time.time()
    try:
        k = socket.create_connection((h, p), 5); t.append((time.time() - a) * 1000); k.close()
    except Exception as e:
        res["tcp_err"] = type(e).__name__
res["tcp_ok"] = bool(t)
res["tcp_ms"] = round(sorted(t)[len(t) // 2]) if t else None
try:
    a = time.time()
    k = socket.create_connection((h, p), 6); k.settimeout(8)
    k.sendall(b"\x05\x01\x02"); r = k.recv(2); res["greet_ok"] = (r == b"\x05\x02")
    us, pw = str(u.get("user", "")).encode(), str(u.get("pass", "")).encode()
    k.sendall(b"\x01" + bytes([len(us)]) + us + bytes([len(pw)]) + pw)
    r = k.recv(2); res["auth_ok"] = (r[1:2] == b"\x00")
    d = b"www.cloudflare.com"
    k.sendall(b"\x05\x01\x00\x03" + bytes([len(d)]) + d + struct.pack(">H", 443))
    r = k.recv(10); res["connect_ok"] = (r[1:2] == b"\x00")
    res["connect_ms"] = round((time.time() - a) * 1000)
    k.close()
except Exception as e:
    res["socks_err"] = type(e).__name__
print(json.dumps(res))
'''


def row(item, ok, ms=None, detail='', seg=None):
    """seg 标记这一行属于线路图的哪一段：direct / fixed1 / fixed2 / fixed_full / fixed_exit 等。"""
    return {'item': item, 'ok': ok, 'ms': ms, 'detail': safe.redact(detail), 'seg': seg}


def _err(e):
    return safe.redact(type(e).__name__ + (': ' + str(e) if str(e) else ''))[:120]


# ---------- 国内直连 ----------
def check_direct_site(label, host):
    direct = config.current().direct_display
    a = time.perf_counter()
    try:
        c = http.client.HTTPSConnection(host, 443, timeout=8, context=ssl.create_default_context())
        c.request('HEAD', '/', headers={'User-Agent': 'Mozilla/5.0'})
        st = c.getresponse().status
        c.close()
        ms = round((time.perf_counter() - a) * 1000)
        return row(f'{direct} · {label}', st < 500, ms, f'HTTP {st}', seg='direct')
    except Exception as e:
        return row(f'{direct} · {label}', False, None, _err(e), seg='direct')


# ---------- 订阅线路 ----------
def check_sub_nodes(api, names, provider_of=None):
    """并行测一批订阅节点，返回 [{name, short, region, mult, delay}]。"""
    provider_of = provider_of or {}
    delay_url = config.current().delay_url

    def one(n):
        try:
            d = api.delay(n, delay_url, 5000, provider=provider_of.get(n))
        except Exception:
            d = None
        info = parse_node(n)
        info['delay'] = d
        return info
    with concurrent.futures.ThreadPoolExecutor(max_workers=6) as ex:
        return list(ex.map(one, names))


def current_sub_nodes(nodeidx):
    """各订阅线路分组当前实际用的节点：{节点名: [分组…]}。"""
    used = {}
    for g in config.current().sub_groups:
        if g in nodeidx.groups:
            n = nodeidx.resolve(g)
            if n in nodeidx.sub_nodes:
                used.setdefault(n, []).append(g)
    return used


# ---------- 固定线路 ----------
def tcp_ms(host, port, tries=3, timeout=5):
    t, err = [], ''
    for _ in range(tries):
        a = time.perf_counter()
        try:
            s = socket.create_connection((host, port), timeout)
            t.append((time.perf_counter() - a) * 1000)
            s.close()
        except Exception as e:
            err = _err(e)
    return (round(statistics.median(t)) if t else None), err


def check_fixed_seg1(runtime, node):
    fixed_name = config.current().fixed_display
    host, port = config_read.node_endpoint(runtime, node)
    if not host:
        return row(f'{fixed_name} 第 1 段 · 本机 → {node}', None, None, '运行配置里找不到这个节点')
    ms, err = tcp_ms(host, port)
    return row(f'{fixed_name} 第 1 段 · 本机 → {node}', ms is not None, ms,
               'TCP 握手（取 3 次中间值）' if ms is not None else err)


def relay_label(node):
    """线路图里中转节点的简称：去掉常见前缀（如 VPS- / Relay-）。"""
    if not node:
        return config.current().relay_label
    for prefix in ('VPS-', 'Relay-', 'RELAY-'):
        if node.startswith(prefix) and len(node) > len(prefix):
            return node[len(prefix):]
    return node


def ssh_node(nodeidx):
    """SSH 登录的是哪台节点：按名字对上，对不上返回 None。"""
    host = config.current().ssh_host
    if not host:
        return None
    return next((n for n in sorted(nodeidx.fixed_nodes) if relay_label(n).lower() == host.lower()
                 or n.lower() == host.lower()), None)


def _keyed(key, r):
    r['key'] = key
    return r


def check_fixed_seg2(port=0):
    """可选：SSH 到中转节点实测第 2 段。未配置 SSH 时直接跳过返回空列表。"""
    cfg = config.current()
    if not cfg.relay_enabled or not cfg.ssh_host:
        return []
    fixed_name = cfg.fixed_display
    upstream = cfg.relay_upstream_label

    def ssh_fail(ok, msg):
        return [_keyed('ssh', row('SSH 登录中转节点', ok, None, msg, seg='ssh_err'))]

    cmd = [cfg.ssh_exe]
    if cfg.ssh_config:
        cmd += ['-F', cfg.ssh_config]
    cmd += ['-o', 'BatchMode=yes', '-o', 'ConnectTimeout=10', cfg.ssh_host, 'python3', '-']
    script = f'PORT = {int(port or 0)}\nCFG_PATH = {json.dumps(cfg.remote_config_path)}\n' + REMOTE_SCRIPT
    try:
        r = subprocess.run(cmd, input=script.encode(), capture_output=True,
                           timeout=45, creationflags=getattr(subprocess, 'CREATE_NO_WINDOW', 0))
    except subprocess.TimeoutExpired:
        return ssh_fail(False, 'SSH 超时（45 秒没有结果）')
    except Exception as e:
        return ssh_fail(False, 'SSH 启动失败 ' + _err(e))
    line = (r.stdout.decode('utf-8', 'replace').strip().splitlines() or [''])[-1]
    try:
        d = json.loads(line)
    except ValueError:
        return ssh_fail(False, f'SSH 未取得结果（退出码 {r.returncode}）')
    out = [
        _keyed('svc', row('中转节点 · 代理服务在运行', d.get('svc_run'), None,
                          '' if d.get('svc_run') is not None else '没能读取进程列表', seg='relay_svc')),
        _keyed('listen', row('中转节点 · 入口端口在监听', d.get('listen'), None,
                             '' if d.get('listen') is not None else '不知道入口端口，没查', seg='relay_svc')),
    ]
    if not d.get('found'):
        return out + [_keyed('nocfg', row(f'{fixed_name} 第 2 段 · 中转 → {upstream}', False, None,
                                          '中转节点上找不到上游 SOCKS5 出站配置', seg='fixed2'))]
    return out + [
        _keyed('tcp', row(f'{fixed_name} 第 2 段 · TCP 握手', d.get('tcp_ok'), d.get('tcp_ms'),
                          d.get('tcp_err', ''), seg='fixed2')),
        _keyed('auth', row(f'{fixed_name} 第 2 段 · 代理登录', d.get('auth_ok'), None,
                           '认证通过' if d.get('auth_ok') else d.get('socks_err', '登录未通过'), seg='fixed2')),
        _keyed('connect', row(f'{fixed_name} 第 2 段 · 经上游连目标', d.get('connect_ok'), d.get('connect_ms'),
                              '握手 + 登录 + 连接测试目标的总耗时' if d.get('connect_ok')
                              else d.get('socks_err', ''), seg='fixed2')),
    ]


def _trace_via(port):
    """经本机代理端口访问出口检测网址，返回 (出口IP, 地区, 毫秒)。IP 只在内存里比对。"""
    url = config.current().exit_check_url or 'https://www.cloudflare.com/cdn-cgi/trace'
    u = urllib.parse.urlsplit(url)
    host = u.hostname or 'www.cloudflare.com'
    hport = u.port or (443 if u.scheme != 'http' else 80)
    path = (u.path or '/') + (('?' + u.query) if u.query else '')
    a = time.perf_counter()
    if u.scheme == 'http':
        c = http.client.HTTPConnection('127.0.0.1', port, timeout=20)
        c.request('GET', url, headers={'User-Agent': 'netpanel'})
    else:
        c = http.client.HTTPSConnection('127.0.0.1', port, timeout=20, context=ssl.create_default_context())
        c.set_tunnel(host, hport)
        c.request('GET', path, headers={'User-Agent': 'netpanel'})
    body = c.getresponse().read().decode('utf-8', 'replace')
    c.close()
    ms = round((time.perf_counter() - a) * 1000)
    ip = next((l[3:].strip() for l in body.splitlines() if l.startswith('ip=')), None)
    loc = next((l[4:].strip() for l in body.splitlines() if l.startswith('loc=')), '')
    if not ip:
        first = (body.strip().splitlines() or [''])[0].strip()
        if safe.is_ip(first):
            ip = first
    return ip, loc, ms


def expected_exit_ip():
    f = config.current().expected_exit_file
    if f is None:
        return None
    try:
        v = f.read_text(encoding='utf-8').splitlines()[0].strip()
        safe.register_secret(v)
        return v
    except Exception:
        return None


def check_exit(port, label, want_fixed=True):
    """核对出口是否符合预期，结果只输出 True / False，不输出 IP。"""
    fixed_name = config.current().fixed_display
    exp = expected_exit_ip()
    if not exp:
        return row(label, None, None, '未配置预期出口文件（netpanel_config.json）')
    try:
        ip, loc, ms = _trace_via(port)
    except Exception as e:
        return row(label, False, None, _err(e))
    if not ip:
        return row(label, False, ms, '没取到出口')
    same = (ip == exp)
    ok = same if want_fixed else (not same)
    what = f'出口 = {fixed_name}预期出口' if want_fixed else f'出口 ≠ {fixed_name}预期出口'
    loc_txt = f'（地区 {loc}）' if loc else ''
    return row(label, ok, ms, f'{what}：{ok}{loc_txt}')


# ---------- 汇总 ----------
def run(api, runtime, nodeidx, detailed=False, progress=None):
    """跑一轮诊断，返回 {'rows': [...], 'nodes': [...], ...}。"""
    cfg = config.current()
    say = progress or (lambda s: None)
    rows = []

    say(f'{cfg.direct_display}…')
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as ex:
        rows += list(ex.map(lambda x: check_direct_site(*x), cfg.direct_sites))

    say(f'{cfg.sub_display}…')
    used = current_sub_nodes(nodeidx)
    names = sorted(nodeidx.sub_nodes) if detailed else list(used)
    nodes = check_sub_nodes(api, names, nodeidx.provider_of)
    for n in nodes:
        n['used_by'] = used.get(n['name'], [])
    for n in nodes:
        for g in n['used_by']:
            rows.append(row(f'{cfg.sub_display} · {g} 当前节点', n['delay'] is not None, n['delay'],
                            f'{n["short"]}（{n["region"] or "?"}，{n["mult"]:g} 倍）'))

    say(f'{cfg.fixed_display}…')
    fixed_now = nodeidx.resolve(cfg.fixed_group)
    seg1 = check_fixed_seg1(runtime, fixed_now)
    seg1['seg'] = 'fixed1'
    rows.append(seg1)
    sshn = ssh_node(nodeidx) if cfg.relay_enabled else None
    if detailed:
        for other in sorted(nodeidx.fixed_nodes - {fixed_now}):
            r = check_fixed_seg1(runtime, other)
            r['seg'] = 'fixed1_alt'
            rows.append(r)
            try:
                d = api.delay(other, cfg.delay_url, 8000)
            except Exception:
                d = None
            rows.append(row(f'对照 · 经 {other} 走全程（内核测）', d is not None, d,
                            f'本机 → 另一台节点 → 目标测试网址', seg='fixed_alt'))
        if cfg.relay_enabled and cfg.ssh_host:
            say('SSH 到中转节点测第 2 段…')
            rows += check_fixed_seg2(config_read.node_endpoint(runtime, sshn)[1] if sshn else 0)
    try:
        d = api.delay(fixed_now, cfg.delay_url, 8000)
    except Exception:
        d = None
    rows.append(row(f'{cfg.fixed_display}全程延迟（内核测 {fixed_now}）', d is not None, d,
                    '本机 → 固定线路节点 → 测试网址', seg='fixed_full'))

    if cfg.exit_check_enabled:
        fp = cfg.exit_fixed_port
        ex = check_exit(fp, f'{cfg.fixed_display}全程出口（{fp} 端口）', True)
        if ex['ok'] is False and ex['ms'] is None:
            time.sleep(2)
            ex = check_exit(fp, f'{cfg.fixed_display}全程出口（{fp} 端口）', True)
            if ex['ok'] is False:
                ex['detail'] += '（隔 2 秒重试 1 次，仍失败）'
        ex['seg'] = 'fixed_exit'
        rows.append(ex)
        if detailed:
            dp = cfg.exit_default_port
            ex2 = check_exit(dp, f'{cfg.sub_display}未占用{cfg.fixed_display}出口（{dp} 端口）', False)
            ex2['seg'] = 'default_exit'
            rows.append(ex2)

    say('完成')
    return {
        'rows': rows,
        'nodes': nodes,
        'detailed': detailed,
        'time': bjtime.now(),
        'fixed_node': fixed_now,
        'ssh_node': sshn,
        'fixed_kind': config_read.node_kind(runtime, fixed_now),
        'relay_enabled': cfg.relay_enabled,
    }


# ---------- 线路图 ----------
def _seg(ok, note=''):
    return {'ok': ok, 'note': note}


def line_status(res):
    """把一轮诊断结果整理成线路图：[{line, role, points:[点…], segs:[{ok, note}…]}]。"""
    cfg = config.current()
    rows = res.get('rows') or []

    def pick(seg):
        return [r for r in rows if r.get('seg') == seg]

    out = []
    # 国内直连
    d = pick('direct')
    ok = any(r['ok'] for r in d) if d else None
    out.append({'line': cfg.direct_display, 'role': 'direct', 'points': ['本机', '国内网站'],
                'segs': [_seg(ok, '' if ok else '测试的国内网站都打不开')]})

    # 默认线路（订阅）
    used = [n for n in (res.get('nodes') or []) if n.get('used_by')]
    if not used:
        out.append({'line': cfg.sub_display, 'role': 'subscription', 'points': ['本机', f'{cfg.sub_display}节点'],
                    'segs': [_seg(None, '没有找到正在使用的节点')]})
    for n in used:
        ok = n.get('delay') is not None
        note = '使用者：' + '、'.join(n['used_by']) + (f'；延迟 {n["delay"]} ms' if ok else '；内核测延迟失败')
        out.append({'line': cfg.sub_display, 'role': 'subscription', 'points': ['本机', node_label(n['name'])],
                    'segs': [_seg(ok, note)]})

    # 固定线路：按是否开启中转两段检测决定画 1 段还是 2 段
    s1 = pick('fixed1')
    ok1 = s1[0]['ok'] if s1 else None
    s2 = pick('fixed2')
    full = pick('fixed_full')
    full_ok = full[0]['ok'] if full else None
    relay_mode = bool(res.get('relay_enabled', cfg.relay_enabled)) or bool(s2)
    cur_node = res.get('fixed_node') or ''

    if relay_mode:
        seg1 = _seg(ok1, (s1[0]['detail'] if s1 else '没有测第 1 段') + f'（{cur_node or cfg.relay_label}）')
        if s2:
            bad = [r['item'] for r in s2 if not r['ok']]
            seg2 = _seg(not bad, 'SSH 实测：' + ('全部通过' if not bad else '、'.join(bad) + ' 不通'))
        elif full_ok:
            seg2 = _seg(True, '由全程结果推断：全程通，这一段一定通')
        elif full_ok is False and ok1:
            seg2 = _seg(False, '推断：第 1 段通、全程不通，问题多半在这一段；可点“详细检测”进一步确认')
        else:
            seg2 = _seg(None, '第 1 段不通，这一段无法判断')
        out.append({'line': cfg.fixed_display, 'role': 'fixed',
                    'points': ['本机', relay_label(cur_node), cfg.relay_upstream_label],
                    'segs': [seg1, seg2]})
    else:
        ok_all = full_ok if full_ok is not None else ok1
        note = ''
        if full:
            note = f'全程延迟 {full[0]["ms"]} ms' if full[0].get('ok') and full[0].get('ms') is not None else \
                   ('内核测全程不通' if full[0].get('ok') is False else full[0].get('detail', ''))
        elif s1:
            note = s1[0].get('detail', '')
        out.append({'line': cfg.fixed_display, 'role': 'fixed',
                    'points': ['本机', cur_node or cfg.fixed_display],
                    'segs': [_seg(ok_all, note)]})
    return out


def exit_warnings(res):
    """出口检查异常时的红字提醒（正常时返回空列表）。只含 True/False 和原因，不含 IP。"""
    cfg = config.current()
    out = []
    for r in res.get('rows') or []:
        if r.get('seg') == 'fixed_exit' and r['ok'] is False:
            out.append(f'{cfg.fixed_display}出口异常：' + (r['detail'] or '未取得结果'))
        elif r.get('seg') == 'default_exit' and r['ok'] is False:
            out.append(f'{cfg.sub_display}出口异常：' + (r['detail'] or '未取得结果'))
    return out


# ---------- 固定线路诊断报告 ----------
ERROR_HINTS = [
    ('UNEXPECTED_EOF', '建立加密连接时被对方中途断开（上游什么都没回就关了连接）'),
    ('SSLEOFError', '建立加密连接时被对方中途断开（上游什么都没回就关了连接）'),
    ('Tunnel connection failed', 'Clash 收下了请求，但连不上上游节点（Clash 返回了错误）'),
    ('RemoteDisconnected', '对方没有任何回应就断开了连接'),
    ('ConnectionResetError', '连接被对方强行重置'),
    ('ConnectionRefusedError', '对方拒绝连接（端口没有程序在监听，或被防火墙拒绝）'),
    ('TimeoutError', '等待超时，对方一直没有回应'),
    ('timed out', '等待超时，对方一直没有回应'),
    ('gaierror', '域名解析失败'),
    ('SSLCertVerificationError', '证书校验失败（可能被中间人劫持，或系统时间不对）'),
]


def explain_error(detail):
    """错误原文对应的大白话解释；认不出时返回空字符串。"""
    for key, hint in ERROR_HINTS:
        if key in (detail or ''):
            return hint
    return ''


FIXED_SEGS = ('fixed1', 'fixed1_alt', 'fixed_full', 'fixed_alt', 'fixed_exit', 'ssh_err', 'relay_svc', 'fixed2')


def _fixed_rows(res):
    return [r for r in res.get('rows') or [] if r.get('seg') in FIXED_SEGS]


def _exit_mismatch(r):
    return r is not None and r['ok'] is False and r['detail'].startswith('出口 =')


def fixed_problem(res):
    """固定线路有没有哪一段不通（线路图上变红，或全程出口检查失败）。"""
    if not res:
        return False
    fx = [ln for ln in line_status(res) if ln.get('role') == 'fixed']
    if fx and any(s['ok'] is False for s in fx[0]['segs']):
        return True
    return any(r['ok'] is False for r in res.get('rows') or [] if r.get('seg') == 'fixed_exit')


def fixed_verdict(res):
    """按排除法判断固定线路问题出在哪。返回 (位置, [依据…])；各段都正常时位置为 None。"""
    cfg = config.current()
    fixed_name = cfg.fixed_display
    upstream = cfg.relay_upstream_label
    fp = cfg.exit_fixed_port
    rows = res.get('rows') or []

    def one(seg):
        return next((r for r in rows if r.get('seg') == seg), None)

    def ok(r):
        return r['ok'] if r else None

    cur = relay_label(res.get('fixed_node'))
    s1, full, ex = one('fixed1'), one('fixed_full'), one('fixed_exit')
    alt_tcp = [r for r in rows if r.get('seg') == 'fixed1_alt']
    alt_full = [r for r in rows if r.get('seg') == 'fixed_alt']
    alt_names = '、'.join(r['item'].split('经 ')[-1].split(' 走')[0] for r in alt_full) or '另一台备用节点'
    ssh = {r['key']: r for r in rows if r.get('key')}
    sl = relay_label(res.get('ssh_node')) if res.get('ssh_node') else 'SSH 登录的中转节点'
    on_cur = bool(res.get('ssh_node')) and res.get('ssh_node') == res.get('fixed_node')
    sok = lambda k: ok(ssh.get(k))          # noqa: E731
    ssh_up_ok = all(sok(k) is True for k in ('tcp', 'auth', 'connect'))
    why = []

    # 1. 第 1 段：本机连不上当前节点
    if ok(s1) is False:
        why.append(f'本机连不上 {cur} 的入口端口（TCP 握手失败：{s1["detail"] or "无详情"}）')
        if on_cur and sok('svc') is False:
            return f'{cur} 上的代理服务没在运行', why + ['SSH 登录查看：未检测到代理服务进程']
        if on_cur and sok('listen') is False:
            return f'{cur} 上的入口端口没在监听', why + ['SSH 登录查看：入口端口没有程序在监听']
        if on_cur and sok('svc') and sok('listen'):
            return (f'本机 → {cur} 之间的网络（服务在线，但本机连不上入口端口）',
                    why + ['SSH 能登录、服务在运行、入口端口在监听；多半是入口端口被拦或网络中断'])
        if alt_tcp:
            if any(r['ok'] for r in alt_tcp):
                return (f'{cur} 节点本身（宕机、网络故障或入口不可达）',
                        why + [f'本机能连上另一台 {alt_names}，说明本机网络正常'])
            return '本机网络（备用节点也连不上）', why + [f'另一台 {alt_names} 也连不上，多半是本机断网或网络拦截']
        return (f'本机 → {cur} 这一段（推断）',
                why + ['普通检测无法区分是节点故障还是本机网络问题；详细检测会做进一步对照'])

    exit_bad = ok(ex) is False and not _exit_mismatch(ex)
    # 2. 第 1 段通，但经该节点走全程不通
    if ok(full) is False or (exit_bad and ok(full) is not True):
        why.append(f'本机能连上 {cur}（第 1 段通），但经它走全程不通')
        if on_cur and sok('svc') is False:
            return f'{cur} 上的代理服务没在运行', why + ['SSH 登录查看：未检测到代理服务进程']
        if sok('nocfg') is False:
            return f'{sl} 上的代理出站配置', why + [ssh['nocfg']['detail']]
        if sok('tcp') is False:
            return (f'{sl} → {upstream}：中转节点连不上上游代理',
                    why + [f'在 {sl} 上实测连上游代理：TCP 握手失败（{ssh["tcp"]["detail"] or "无详情"}）'])
        if sok('auth') is False:
            return (f'{upstream}账号：代理认证被拒（密码变更、流量用完或套餐过期）',
                    why + [f'在 {sl} 上实测：能连上上游代理，但认证未通过（{ssh["auth"]["detail"]}）'])
        if sok('connect') is False:
            return (f'{upstream}上游：能登录代理，但无法连到目标网站',
                    why + [f'在 {sl} 上实测：登录成功，但经上游连测试目标失败（{ssh["connect"]["detail"]}）'])
        alt_ok = any(r['ok'] for r in alt_full) if alt_full else None
        alt_note = ([] if alt_ok is None else
                    [f'对照：经另一台 {alt_names} 走全程' + ('是通的' if alt_ok else '也不通（仅作参考）')])
        if on_cur and ssh_up_ok:
            return (f'{cur} 上的代理转发（服务器直连上游正常）',
                    why + [f'在 {cur} 上直连上游正常，但经节点转发走不通；请核对服务端入站/出站或本机 Clash 节点参数'] + alt_note)
        if alt_ok:
            return (f'{cur} 节点的转发（上游本身正常）',
                    why + [f'经另一台 {alt_names} 走全程是通的，说明上游出口正常'])
        if alt_ok is False:
            if ssh_up_ok:
                return ('节点转发或本机 Clash 配置（上游直连正常）',
                        why + [f'另一台 {alt_names} 走全程也不通，但在 {sl} 上直连上游正常'])
            return (f'{upstream}上游，或节点本身出现故障',
                    why + [f'另一台 {alt_names} 走全程也不通；未取得完整 SSH 实测，无法再细分'])
        return (f'{cur} → {upstream} 之间（推断）',
                why + ['普通检测不登录服务器，无法区分是节点转发异常还是上游故障；可开启中转检测并运行详细检测'])

    # 3. 内核测全程通，但经专用端口访问失败
    if exit_bad:
        return (f'本机 {fp} 端口这一步（Clash 内核测全程是通的）',
                [f'经 {fp} 端口访问测试页失败：{ex["detail"]}',
                 f'内核直接测该节点是通的，可能是偶发中断，或 {fp} 端口未正确指向 {cfg.fixed_group}'])
    # 4. 能连通，但出口不对
    if _exit_mismatch(ex):
        return (f'出口 IP 不对（能连通，但不是{fixed_name}的预期出口）',
                [f'出口可能已变化（需要更新预期出口文件），或 {fp} 端口未走 {cfg.fixed_group}'])
    # 5. 全程通，但 SSH 实测有异常
    bad = [r['item'] for r in rows if r.get('seg') in ('fixed2', 'relay_svc') and r['ok'] is False]
    if bad:
        return 'SSH 实测有异常，但全程是通的', ['异常项：' + '、'.join(bad)]
    return None, [f'这次检测{fixed_name}各段都正常（问题可能已经恢复）']


def _fmt_row(r):
    st = {True: '通过', False: '失败', None: '没测 / 无法判断'}[r['ok']]
    parts = [st]
    if r.get('ms') is not None:
        parts.append(f'{r["ms"]} ms')
    if r.get('detail'):
        parts.append(r['detail'])
    hint = explain_error(r.get('detail')) if r['ok'] is False else ''
    if hint:
        parts.append('解释：' + hint)
    return f'- {r["item"]}：' + '，'.join(parts)


def fixed_report(res):
    """生成固定线路诊断报告（纯文字，可直接复制给 AI）。不含 IP、服务器地址和密钥。"""
    cfg = config.current()
    fixed_name = cfg.fixed_display
    cur = res.get('fixed_node') or '?'
    where, why = fixed_verdict(res)
    rows = _fixed_rows(res)
    kind_txt = f'，协议 {res["fixed_kind"]}' if res.get('fixed_kind') else ''
    detail_tag = '详细检测' if res.get('detailed') else '普通检测'
    out = [
        f'【{cfg.app_name} · {fixed_name}诊断报告】',
        f'时间：北京时间 {res.get("time", "?")}（{detail_tag}）',
        f'线路：本机程序 → Clash Verge Rev（{cfg.exit_fixed_port} 端口，分组 {cfg.fixed_group} 当前节点 {cur}{kind_txt}）→ 目标网站',
        '',
        '问题位置：' + (where or '没有发现问题'),
        '依据：',
    ]
    out += [f'- {w}' for w in why]
    groups = [
        ('当前线路', ('fixed1', 'fixed_full', 'fixed_exit')),
        ('备用节点对照', ('fixed1_alt', 'fixed_alt')),
        (f'SSH 登录 {relay_label(res.get("ssh_node")) if res.get("ssh_node") else "中转节点"} 实测',
         ('ssh_err', 'relay_svc', 'fixed2')),
    ]
    out += ['', '各项检测结果：']
    for title, segs in groups:
        rs = [r for r in rows if r.get('seg') in segs]
        if rs:
            out.append(f'[{title}]')
            out += [_fmt_row(r) for r in rs]
    if not res.get('detailed'):
        out += ['', '说明：这是普通检测，“问题位置”为推断结果。']
    out += ['', '注：报告不含 IP、服务器地址和密钥。']
    return safe.redact('\n'.join(out))
