"""把规则改动安全地应用到 Clash。

固定流程：
0. 基线：如有锁定项探测配置，先在正式端口确认锁定流量现在走得对（不对就不动手）。
1. 生成候选（rules_write.build，含静态锁定项保护核对）。
2. 备份：活动配置本体、规则覆盖、分组覆盖、运行配置复制到 split-backups\\netpanel-<时间>\\。
3. 隔离验证：用独立端口起一个临时内核加载候选配置，探测锁定流量和新规则的去向。
4. 写入并热加载正式配置，恢复重载前的分组选择。
5. 抽查：规则数和去向、锁定流量探测、可选的固定线路出口检查（True/False）、新规则去向。
6. 第 4、5 步任何一项不通过：恢复备份、重新加载、再恢复分组选择。
"""
import copy
import datetime
import hashlib
import http.client
import json
import pathlib
import shutil
import socket
import subprocess
import time

import yaml

from . import bjtime, choices, config, config_read, diagnose, rules_write, safe
from .clash_api import ClashError

CURL = pathlib.Path(r'C:\Windows\System32\curl.exe')
LH = '127.0.0.1'
ISO_CTRL, ISO_MIXED, ISO_OFFSET = 17999, 17898, 10000
NOWIN = getattr(subprocess, 'CREATE_NO_WINDOW', 0)


class ApplyError(Exception):
    """流程中止（文字已脱敏，给用户看）。"""


# ---------- 探测 ----------
def locked_probes(mixed, fixed_port, extra_hosts=()):
    """锁定项流量必须走的去向。按配置 locked.probes 生成；未显式写 probes 时按 processes/domains 自动生成。"""
    cfg = config.current()
    items = []
    if cfg.locked_probes:
        for p in cfg.locked_probes:
            proc = str(p.get('process') or 'probe.exe')
            host = str(p.get('host') or '')
            grp = str(p.get('group') or cfg.locked_group)
            pt = p.get('port', 'mixed')
            if pt == 'mixed':
                port = mixed
            elif pt == 'fixed':
                port = fixed_port
            else:
                port = int(pt)
            if host and grp:
                items.append((proc, host, port, grp))
    else:
        grp = cfg.locked_group
        for proc in cfg.locked_processes:
            items.append((proc, 'www.cloudflare.com', mixed, grp))
        for dom in cfg.locked_domains:
            items.append(('probe.exe', dom, mixed, grp))
            if fixed_port:
                items.append(('probe.exe', dom, fixed_port, grp))
    if cfg.locked_processes and cfg.locked_group:
        first_proc = cfg.locked_processes[0]
        for h in extra_hosts:
            items.append((first_proc, h, mixed, cfg.locked_group))
            if fixed_port:
                items.append(('probe.exe', h, fixed_port, cfg.locked_group))
    return [dict(proc=p, host=h, port=pt, want=w, strict=True) for p, h, pt, w in items]


def op_probes(checks, mixed):
    """新规则 / 改过的规则应该走的去向。找不到连接只算“未能确认”，走错才算失败。"""
    out = []
    for kind, val, target in checks:
        if kind == 'domain':
            for h in (val, 'www.' + val):
                out.append(dict(proc='probe.exe', host=h, port=mixed, want=target, strict=False, group=val))
        elif kind == 'host':
            out.append(dict(proc='probe.exe', host=val, port=mixed, want=target, strict=False, group=val))
        elif kind == 'process':
            out.append(dict(proc=val, host='www.cloudflare.com', port=mixed, want=target, strict=False, group=val))
    return out


def extra_hosts(checks):
    return sorted({v for k, v, _ in checks if k in ('domain', 'host')})


def _helpers(work, names):
    out = {}
    for name in names:
        d = work / 'helpers' / name.lower().replace('.exe', '')
        d.mkdir(parents=True, exist_ok=True)
        h = d / name
        if not h.exists():
            shutil.copy2(CURL, h)
        out[name] = h
    return out


def _route_ok(want, chains):
    cfg = config.current()
    if want == cfg.fixed_group:
        sub_groups = set(cfg.sub_groups)
        return want in chains and not any(c in sub_groups for c in chains)
    return want in chains


def run_probes(get_conns, items, work, listener_ports=(), timeout=20):
    """同时发出全部探测，轮询 /connections 直到都找到或超时。返回逐项结果。"""
    if not items:
        return []
    hs = _helpers(work, sorted({i['proc'] for i in items}))
    procs = []
    for it in items:
        pr = subprocess.Popen([str(hs[it['proc']]), '--proxy', f'http://{LH}:{it["port"]}', '--connect-timeout', '15',
                               '--max-time', str(timeout + 5), '--limit-rate', '1', '--silent', '--output', 'NUL',
                               'https://' + it['host'] + '/'],
                              stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, creationflags=NOWIN)
        procs.append(pr)
    found = [None] * len(items)
    until = time.monotonic() + timeout
    try:
        while time.monotonic() < until and any(f is None for f in found):
            for c in get_conns():
                m = c.get('metadata') or {}
                for k, it in enumerate(items):
                    if found[k] is not None or m.get('host') != it['host']:
                        continue
                    if str(m.get('inboundPort') or '') not in ('', str(it['port'])):
                        continue
                    if it['port'] not in listener_ports and \
                            (m.get('processPath') or '').lower() != str(hs[it['proc']]).lower():
                        continue
                    found[k] = {'rule': c.get('rule') or '', 'payload': safe.redact(c.get('rulePayload') or '')[-60:],
                                'chains': list(c.get('chains') or [])}
            time.sleep(0.3)
    finally:
        for pr in procs:
            if pr.poll() is None:
                pr.terminate()
        for pr in procs:
            try:
                pr.wait(timeout=5)
            except subprocess.TimeoutExpired:
                pr.kill()
    res = []
    for it, f in zip(items, found):
        ok = None if f is None else _route_ok(it['want'], f['chains'])
        res.append(dict(it, got=f, ok=ok))
    return res


def judge(results):
    """返回 (锁定项与新规则是否全过?, 问题列表, 提醒列表)。"""
    label_lock = config.current().locked_label
    probs, warns = [], []
    groups = {}
    for r in results:
        label = f'{r["proc"]} → {r["host"]}（端口 {r["port"]}）'
        if r['strict']:
            if r['ok'] is not True:
                got = '没有捕捉到连接' if r['got'] is None else '实际进了 ' + ' / '.join(r['got']['chains'][::-1])
                probs.append(f'{label_lock}保护：{label} 应走 {r["want"]}，{got}')
        else:
            groups.setdefault(r['group'], []).append(r)
    for g, rs in groups.items():
        if any(r['ok'] is False for r in rs):
            bad = next(r for r in rs if r['ok'] is False)
            probs.append(f'新规则 {g} 应走 {bad["want"]}，实际进了 ' + ' / '.join(bad['got']['chains'][::-1]))
        elif not any(r['ok'] for r in rs):
            warns.append(f'{g}：没能用探测确认去向（可能这个网站本身连不上），规则已核对在位')
    return not probs, probs, warns


# ---------- 隔离内核 ----------
class LocalAPI:
    """隔离内核的控制接口（只听 127.0.0.1 的临时端口）。"""

    def __init__(self, port):
        self.port = port

    def call(self, method, path, data=None):
        c = http.client.HTTPConnection(LH, self.port, timeout=30)
        try:
            c.request(method, path, json.dumps(data).encode() if data is not None else None,
                      {'Content-Type': 'application/json'})
            r = c.getresponse()
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
        finally:
            c.close()

    def conns(self):
        return (self.call('GET', '/connections')[1] or {}).get('connections') or []


def _port_free(port):
    with socket.socket() as s:
        try:
            s.bind((LH, port))
            return True
        except OSError:
            return False


def isolated_config(runtime):
    iso = copy.deepcopy(runtime)
    iso.pop('external-controller-pipe', None)
    iso.pop('external-controller-cors', None)
    iso['listeners'] = [dict(l, port=int(l['port']) + ISO_OFFSET) for l in iso.get('listeners') or []]
    iso.update({'external-controller': f'{LH}:{ISO_CTRL}', 'secret': '', 'mixed-port': ISO_MIXED,
                'allow-lan': False, 'profile': {'store-selected': False}, 'tun': {'enable': False},
                'find-process-mode': 'always'})
    for k in ('port', 'socks-port', 'redir-port', 'tproxy-port'):
        iso.pop(k, None)
    return iso


def run_isolated(work, runtime_candidate, items, say):
    cfg = config.current()
    cdir = cfg.clash_dir
    mihomo = cfg.mihomo_exe
    iso = isolated_config(runtime_candidate)
    ports = [ISO_CTRL, ISO_MIXED] + [l['port'] for l in iso['listeners']]
    busy = [p for p in ports if not _port_free(p)]
    if busy:
        raise ApplyError('隔离验证用的临时端口被占用：' + ', '.join(map(str, busy)))
    for sub in ('rules', 'proxy_providers'):
        if (cdir / sub).exists():
            shutil.copytree(cdir / sub, work / sub, dirs_exist_ok=True)
    for f in ('Country.mmdb', 'ASN.mmdb', 'geoip.dat', 'geosite.dat', 'geoip.metadb'):
        if (cdir / f).exists():
            shutil.copy2(cdir / f, work / f)
    isofile = work / 'isolated-candidate.yaml'
    isofile.write_text(yaml.safe_dump(iso, allow_unicode=True, sort_keys=False), encoding='utf-8')
    say('隔离验证：检查配置语法…')
    chk = subprocess.run([str(mihomo), '-t', '-d', str(work), '-f', str(isofile)], capture_output=True,
                         creationflags=NOWIN, timeout=120)
    if chk.returncode != 0:
        tail = (chk.stdout + chk.stderr).decode('utf-8', 'replace')[-300:]
        raise ApplyError('候选配置语法检查不通过：' + safe.redact(tail))
    say('隔离验证：启动临时内核…')
    log = open(work / 'isolated-candidate.log', 'wb')
    proc = subprocess.Popen([str(mihomo), '-d', str(work), '-f', str(isofile)], stdout=log, stderr=log,
                            creationflags=NOWIN)
    api = LocalAPI(ISO_CTRL)
    try:
        for _ in range(150):
            try:
                if api.call('GET', '/version')[0] == 200:
                    break
            except OSError:
                pass
            time.sleep(0.2)
        else:
            raise ApplyError('临时内核没有启动起来')
        if cfg.fixed_group and cfg.fixed_expected_node:
            api.call('PUT', '/proxies/' + cfg.fixed_group, {'name': cfg.fixed_expected_node})
        for _ in range(50):
            pv = (api.call('GET', '/providers/proxies')[1] or {}).get('providers') or {}
            if any(v.get('vehicleType') != 'Compatible' and v.get('proxies') for v in pv.values()):
                break
            time.sleep(0.2)
        time.sleep(1)
        rules = (api.call('GET', '/rules')[1] or {}).get('rules') or []
        if len(rules) != len(runtime_candidate['rules']):
            raise ApplyError(f'临时内核加载的规则数 {len(rules)} 和候选 {len(runtime_candidate["rules"])} 不一致')
        say('隔离验证：探测锁定流量和新规则去向…')
        lp = tuple(l['port'] for l in iso['listeners'])
        return run_probes(api.conns, items, work, listener_ports=lp)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
        log.close()


# ---------- 正式内核 ----------
def group_snapshot(api):
    """重载前各分组的选择：手选组记当前项，故障转移 / 测速组记钉住项。"""
    snap = {}
    for name, g in (api.proxies() or {}).items():
        if name == 'GLOBAL':
            continue
        if g.get('type') == 'Selector' and g.get('now'):
            snap[name] = g['now']
        elif g.get('type') in ('Fallback', 'URLTest') and g.get('fixed'):
            snap[name] = g['fixed']
    return snap


def restore_groups(api, snap):
    px = api.proxies() or {}
    for name, want in snap.items():
        g = px.get(name) or {}
        cur = g.get('now') if g.get('type') == 'Selector' else g.get('fixed')
        if cur != want and want in (g.get('all') or []):
            api.select(name, want)
    fg = config.current().fixed_group
    return (api.proxies() or {}).get(fg, {}).get('now') if fg else None


def live_rules_match(api, new_rules):
    live = api.rules() or []
    if len(live) != len(new_rules):
        return f'正式内核规则数 {len(live)}，应为 {len(new_rules)}'
    for k, (lv, text) in enumerate(zip(live, new_rules)):
        if lv.get('proxy') != config_read.parse_rule(text)['target']:
            return f'正式内核第 {k + 1} 条规则去向不一致'
    return ''


def reload_runtime(api):
    cdir = config.current().clash_dir
    st, d = api.put('/configs?force=true', {'path': str(cdir / 'clash-verge.yaml')})
    if st not in (200, 204):
        raise ApplyError('重新加载失败：' + safe.redact(str((d or {}).get('message', st))))


def _sha(b):
    return hashlib.sha256(b).hexdigest()


# ---------- 改动记录 ----------
LOG_HEAD = ('# 网络分流面板改动记录\n\n'
            '范围：在分流列表里对活动配置所做的改动。每次一行，已脱敏。'
            '备份在 Clash 数据目录 `split-backups\\netpanel-<时间>\\`。\n\n'
            '| 时间 | 改动 | 结果 | 备份目录 |\n|---|---|---|---|\n')


def write_log(summary, result, backup_name):
    log_file = config.current().log_file
    if log_file is None:
        return ''
    try:
        log_file.parent.mkdir(parents=True, exist_ok=True)
        if not log_file.exists():
            log_file.write_text(LOG_HEAD, encoding='utf-8')
        cell = lambda s: safe.redact(s).replace('|', '\\|').replace('\n', ' ')
        line = (f'| {bjtime.now("%Y-%m-%d %H:%M")} | {cell("；".join(summary))} | {cell(result)} '
                f'| `{backup_name}` |\n')
        with log_file.open('a', encoding='utf-8') as f:
            f.write(line)
        return ''
    except OSError as e:
        return '改动记录没写进去：' + safe.redact(type(e).__name__)


# ---------- 主流程 ----------
def apply(api, ops, say=print):
    """应用改动。返回 {'ok', 'rolled_back', 'summary', 'problems', 'warnings', 'backup'}。"""
    cfg = config.current()
    cdir = cfg.clash_dir
    res = {'ok': False, 'rolled_back': False, 'summary': [], 'problems': [], 'warnings': [], 'backup': ''}
    prof = config_read.active_profile()
    if not prof['is_expected']:
        raise ApplyError(f'活动配置不是 {cfg.active_profile}，不改')
    if 'rules' not in prof['files']:
        raise ApplyError('活动配置没有规则覆盖文件')
    if not cfg.mihomo_exe.exists() or not CURL.exists():
        raise ApplyError('找不到 Clash 内核或 curl，无法做隔离验证')
    f_main, f_over, f_rt = prof['files']['main'], prof['files']['rules'], cdir / 'clash-verge.yaml'
    f_grp = prof['files'].get('groups')
    b_main, b_over, b_rt = f_main.read_bytes(), f_over.read_bytes(), f_rt.read_bytes()
    b_grp = f_grp.read_bytes() if f_grp else None
    runtime = yaml.safe_load(b_rt.decode('utf-8'))

    say('生成候选并做静态核对…')
    try:
        cand = rules_write.build(b_main.decode('utf-8'), b_over.decode('utf-8'), runtime.get('rules') or [], ops,
                                 b_grp.decode('utf-8') if b_grp is not None else None,
                                 runtime.get('proxy-groups') or [])
    except rules_write.PlanError as e:
        raise ApplyError(str(e))
    res['summary'] = cand['summary']
    new_rt = copy.deepcopy(runtime)
    new_rt['rules'] = cand['rules']
    if cand['groups_changed']:
        new_rt['proxy-groups'] = cand['groups']
    hosts = extra_hosts(cand['checks'])

    stamp = datetime.datetime.now(datetime.timezone.utc).strftime('%Y%m%dT%H%M%SZ')
    work = cdir / 'split-backups' / ('netpanel-' + stamp)
    work.mkdir(parents=True)
    res['backup'] = work.name
    (work / 'main-before.yaml').write_bytes(b_main)
    (work / 'override-before.yaml').write_bytes(b_over)
    (work / 'runtime-before.yaml').write_bytes(b_rt)
    (work / 'main-candidate.yaml').write_text(cand['main'], encoding='utf-8')
    (work / 'override-candidate.yaml').write_text(cand['over'], encoding='utf-8')
    if b_grp is not None:
        (work / 'groups-before.yaml').write_bytes(b_grp)
        (work / 'groups-candidate.yaml').write_text(cand['groups_text'], encoding='utf-8')
    rt_text = yaml.safe_dump(new_rt, allow_unicode=True, sort_keys=False)
    (work / 'runtime-candidate.yaml').write_text(rt_text, encoding='utf-8')
    (work / 'plan.json').write_text(json.dumps({'ops': ops, 'summary': cand['summary'],
                                                'main': f_main.name, 'override': f_over.name,
                                                'groups': f_grp.name if f_grp else ''},
                                               ensure_ascii=False, indent=1), encoding='utf-8')

    def finish(result_text):
        err = write_log(cand['summary'], result_text, work.name)
        if err:
            res['warnings'].append(err)
        return res

    live_mixed, live_fixed = cfg.mixed_port, cfg.fixed_port
    lp_live = (live_fixed,) if live_fixed else ()

    # 0. 基线
    base_items = locked_probes(live_mixed, live_fixed)
    if base_items:
        say(f'基线：确认{cfg.locked_label}流量现在走得对…')
        base = run_probes(lambda: (api.connections() or {}).get('connections') or [],
                          base_items, work, listener_ports=lp_live)
        ok, probs, _ = judge(base)
        if not ok:
            res['problems'] = ['改动前的检查就不通过，说明网络本身有问题，没有做任何改动'] + probs
            return finish(f'未执行：改动前{cfg.locked_label}流量检查不通过')

    # 3. 隔离验证
    iso_fixed = (live_fixed + ISO_OFFSET) if live_fixed else 0
    items = locked_probes(ISO_MIXED, iso_fixed, hosts) + op_probes(cand['checks'], ISO_MIXED)
    iso_res = run_isolated(work, new_rt, items, say)
    ok, probs, warns = judge(iso_res)
    if not ok:
        res['problems'] = ['隔离验证不通过，正式配置没有改动'] + probs
        return finish('未执行：隔离验证不通过')

    # 4. 写入 + 热加载
    if (f_main.read_bytes(), f_over.read_bytes(), f_rt.read_bytes(),
            f_grp.read_bytes() if f_grp else None) != (b_main, b_over, b_rt, b_grp):
        res['problems'] = ['验证期间配置文件被别的程序改过，为安全起见没有写入']
        return finish('未执行：配置文件在验证期间变化')
    snap = group_snapshot(api)
    fg = cfg.fixed_group
    if fg and cfg.fixed_expected_node and snap.get(fg) != cfg.fixed_expected_node:
        res['warnings'].append(f'改动前 {fg} 选的不是 {cfg.fixed_expected_node}，重载后按改动前的选择恢复')
    say('写入并重新加载 Clash…')
    probs = []
    new_choices = [(rules_write.sel_group_name(o['name']), o['node']) for o in ops
                   if o.get('kind') == 'add_group' and o.get('node')]
    try:
        if cand['main_changed']:
            f_main.write_text(cand['main'], encoding='utf-8', newline='')
        if cand['over_changed']:
            f_over.write_text(cand['over'], encoding='utf-8', newline='')
        if cand['groups_changed']:
            f_grp.write_text(cand['groups_text'], encoding='utf-8', newline='')
        f_rt.write_text(rt_text, encoding='utf-8')
        reload_runtime(api)
        time.sleep(2)
        now = restore_groups(api, snap)
        try:
            for g, n in new_choices:
                choices.save(g, n)
            choices.restore(api)
            px = api.proxies() or {}
            for g, n in new_choices:
                if (px.get(g) or {}).get('now') != n:
                    res['warnings'].append(f'{g} 没能切到指定节点，现在走 {(px.get(g) or {}).get("now")}')
        except (ClashError, ValueError) as e:
            res['warnings'].append('选节点记录没能恢复：' + safe.redact(str(e)))
        if fg and snap.get(fg) and now != snap[fg]:
            probs.append(f'{fg} 重载后选的是 {now}，没能恢复成 {snap[fg]}')
        m = live_rules_match(api, cand['rules'])
        if m:
            probs.append(m)
        if cand['groups_changed']:
            have = set(api.proxies() or {})
            want = {g['name'] for g in cand['groups']}
            if not want <= have:
                probs.append('正式内核里缺少分组：' + '、'.join(sorted(want - have)))
        say(f'抽查：{cfg.locked_label}流量、新规则去向…')
        live_items = locked_probes(live_mixed, live_fixed, hosts) + op_probes(cand['checks'], live_mixed)
        live = run_probes(lambda: (api.connections() or {}).get('connections') or [],
                          live_items, work, listener_ports=lp_live)
        ok, p2, w2 = judge(live)
        probs += p2
        if cfg.exit_check_enabled and cfg.expected_exit_file:
            ex = diagnose.check_exit(cfg.exit_fixed_port, f'{cfg.fixed_display}出口')
            if ex['ok'] is not True:
                probs.append(f'{cfg.fixed_display}出口检查不通过：' + safe.redact(ex.get('detail') or ''))
        res['warnings'] += w2
    except (ClashError, OSError, ApplyError) as e:
        probs.append('写入或重载出错：' + safe.redact(f'{type(e).__name__}: {e}'))

    if not probs:
        res['ok'] = True
        for op in ops:
            if op.get('kind') == 'delete_group':
                choices.forget(op['name'])
        return finish('成功（隔离验证、正式抽查通过）' + ('；' + '；'.join(res['warnings']) if res['warnings'] else ''))

    # 6. 回滚
    say('抽查不通过，正在恢复原配置…')
    res['problems'] = probs
    try:
        for g, _ in new_choices:
            choices.forget(g)
    except (OSError, ValueError):
        pass
    try:
        f_main.write_bytes(b_main)
        f_over.write_bytes(b_over)
        if b_grp is not None:
            f_grp.write_bytes(b_grp)
        f_rt.write_bytes(b_rt)
        reload_runtime(api)
        time.sleep(2)
        restore_groups(api, snap)
        res['rolled_back'] = True
        if base_items:
            back = run_probes(lambda: (api.connections() or {}).get('connections') or [],
                              base_items, work, listener_ports=lp_live)
            ok, p3, _ = judge(back)
            if not ok:
                res['problems'] += [f'回滚后{cfg.locked_label}流量检查仍不通过，请人工检查'] + p3
    except Exception as e:
        res['problems'].append('回滚出错，请按备份目录手工恢复：' + safe.redact(f'{type(e).__name__}: {e}'))
    return finish('已回滚：' + '；'.join(probs)[:300])


def rollback_from(backup_name, api):
    """按某次备份手工恢复（命令行用）。"""
    cdir = config.current().clash_dir
    work = cdir / 'split-backups' / backup_name
    plan = json.loads((work / 'plan.json').read_text(encoding='utf-8'))
    prof = config_read.active_profile()
    if prof['files']['main'].name != plan['main'] or prof['files']['rules'].name != plan['override']:
        raise ApplyError('备份对应的不是当前活动配置')
    snap = group_snapshot(api)
    prof['files']['main'].write_bytes((work / 'main-before.yaml').read_bytes())
    prof['files']['rules'].write_bytes((work / 'override-before.yaml').read_bytes())
    if (work / 'groups-before.yaml').exists() and plan.get('groups') and \
            prof['files'].get('groups') and prof['files']['groups'].name == plan['groups']:
        prof['files']['groups'].write_bytes((work / 'groups-before.yaml').read_bytes())
    (cdir / 'clash-verge.yaml').write_bytes((work / 'runtime-before.yaml').read_bytes())
    reload_runtime(api)
    time.sleep(2)
    return restore_groups(api, snap)
