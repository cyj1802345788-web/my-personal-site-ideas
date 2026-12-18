"""只读：找活动配置、读规则和分组、把规则翻译成人话。

文件关系（Clash Verge Rev）：
- profiles.yaml：配置清单。current 指向活动配置；活动配置的 option 里写着
  它的“规则覆盖 / 分组覆盖 / 节点覆盖 / 合并 / 脚本”各对应哪个文件。
- 活动配置本体（profiles\\<file>）：主规则、分组、节点。
- 规则覆盖文件：prepend（插到最前）/ append（加到最后）/ delete（删掉）。
- clash-verge.yaml：Verge 把上面这些合起来生成的运行配置，内核实际用它。
"""
import pathlib
import re

import yaml

from . import config, safe

TYPE_CN = {
    'DOMAIN': '网站（单个主机）',
    'DOMAIN-SUFFIX': '网站（含子域名）',
    'DOMAIN-KEYWORD': '网站（含关键词）',
    'DOMAIN-REGEX': '网站（名字匹配）',
    'PROCESS-NAME': '程序',
    'PROCESS-NAME-REGEX': '程序（名字匹配）',
    'PROCESS-PATH': '程序（路径）',
    'PROCESS-PATH-REGEX': '程序（路径匹配）',
    'IP-CIDR': 'IP 段',
    'IP-CIDR6': 'IP 段',
    'SRC-IP-CIDR': '来源 IP 段',
    'GEOIP': '地区 IP',
    'IP-ASN': 'IP 归属',
    'NETWORK': '协议',
    'DST-PORT': '端口',
    'SRC-PORT': '来源端口',
    'RULE-SET': '规则集',
    'GEOSITE': '网站分类',
    'MATCH': '兜底（其余全部）',
    'AND': '同时满足',
    'OR': '满足其一',
    'NOT': '不满足',
}

IP_TYPES = {'IP-CIDR', 'IP-CIDR6', 'SRC-IP-CIDR'}
PROC_TYPES = ('PROCESS-NAME', 'PROCESS-NAME-REGEX', 'PROCESS-PATH', 'PROCESS-PATH-REGEX')


def lock_words():
    """命中即视为锁定规则的关键词集合（含配置的 keywords、processes、domains）。"""
    cfg = config.current()
    seen = []
    for x in (*cfg.locked_keywords, *cfg.locked_processes, *cfg.locked_domains):
        xl = str(x).strip().lower()
        if xl and xl not in seen:
            seen.append(xl)
    return tuple(seen)


def line_of_target(target):
    return config.current().group_labels.get(target, target)


def load_yaml(path):
    return yaml.safe_load(pathlib.Path(path).read_text(encoding='utf-8')) or {}


def active_profile(cdir=None):
    """返回活动配置的信息：名字、本体文件、各覆盖文件的路径。"""
    cfg = config.current()
    cdir = pathlib.Path(cdir) if cdir is not None else cfg.clash_dir
    pr = load_yaml(cdir / 'profiles.yaml')
    items = pr.get('items') or []
    by_uid = {i.get('uid'): i for i in items}
    act = by_uid.get(pr.get('current'))
    if act is None:
        raise ValueError('profiles.yaml 里找不到活动配置')
    files = {'main': cdir / 'profiles' / act['file']}
    for k, uid in (act.get('option') or {}).items():
        it = by_uid.get(uid)
        if it and it.get('file'):
            files[k] = cdir / 'profiles' / it['file']
    want = cfg.active_profile
    is_expected = (not want) or (act.get('name') == want)
    return {'name': act.get('name'), 'is_expected': is_expected,
            'files': files, 'selected': act.get('selected') or []}


def runtime_config(cdir=None):
    cdir = pathlib.Path(cdir) if cdir is not None else config.current().clash_dir
    rt = load_yaml(cdir / 'clash-verge.yaml')
    safe.register_secret(rt.get('secret'))
    for p in rt.get('proxies') or []:
        safe.register_secret(str(p.get('server') or ''))
    return rt


def split_top(s):
    """按最外层逗号切开（括号里的逗号不切）。"""
    out, depth, cur = [], 0, []
    for ch in s:
        if ch == '(':
            depth += 1
        elif ch == ')':
            depth -= 1
        if ch == ',' and depth == 0:
            out.append(''.join(cur))
            cur = []
        else:
            cur.append(ch)
    out.append(''.join(cur))
    return out


def parse_rule(text):
    """'DOMAIN-SUFFIX,x.com,DIRECT' → {'type','payload','target','options'}。"""
    parts = split_top(text.strip())
    t = parts[0].strip().upper()
    if t == 'MATCH':
        return {'type': t, 'payload': '', 'target': parts[1].strip() if len(parts) > 1 else '', 'options': []}
    payload = parts[1].strip() if len(parts) > 1 else ''
    target = parts[2].strip() if len(parts) > 2 else ''
    return {'type': t, 'payload': payload, 'target': target, 'options': [p.strip() for p in parts[3:]]}


def _unwrap(s):
    s = s.strip()
    while s.startswith('(') and s.endswith(')') and _balanced(s[1:-1]):
        s = s[1:-1].strip()
    return s


def _balanced(s):
    d = 0
    for ch in s:
        d += ch == '('
        d -= ch == ')'
        if d < 0:
            return False
    return d == 0


def describe_cond(t, payload):
    """把一个条件翻成人话。IP 一律隐藏。"""
    t = t.upper()
    if t in ('AND', 'OR', 'NOT'):
        subs = [describe_sub(x) for x in split_top(_unwrap(payload))]
        if t == 'AND':
            return ' + '.join(subs)
        if t == 'OR':
            return '（' + ' 或 '.join(subs) + '）'
        return '不是（' + ' + '.join(subs) + '）'
    name = TYPE_CN.get(t, t)
    if t in IP_TYPES:
        return name + '（已隐藏）'
    if t == 'NETWORK':
        return payload.upper()
    if t == 'DST-PORT':
        return '端口 ' + payload
    if t == 'MATCH':
        return name
    return name + ' ' + safe.redact(payload)


def describe_sub(s):
    s = _unwrap(s)
    parts = split_top(s)
    t = parts[0].strip()
    rest = ','.join(parts[1:]).strip()
    if t.upper() in IP_TYPES:
        return describe_cond(t, '')
    return describe_cond(t, rest if t.upper() in ('AND', 'OR', 'NOT') else (parts[1].strip() if len(parts) > 1 else ''))


def leaves(t, payload, neg=False):
    """把条件拆成最底层的 (类型, 内容, 是否在“不满足”里)。"""
    t = t.upper()
    if t in ('AND', 'OR', 'NOT'):
        for sub in split_top(_unwrap(payload)):
            parts = split_top(_unwrap(sub))
            st = parts[0].strip()
            rest = ','.join(parts[1:]).strip() if st.upper() in ('AND', 'OR', 'NOT') else \
                (parts[1].strip() if len(parts) > 1 else '')
            yield from leaves(st, rest, neg or t == 'NOT')
    else:
        yield t, payload, neg


def proc_conds(text):
    """规则里所有程序条件 [(类型, 内容)]（给 procnames 对名字用）。"""
    p = parse_rule(text)
    return [(t, pl) for t, pl, _ in leaves(p['type'], p['payload']) if t in PROC_TYPES]


def short_desc(text, prog_label=None, max_sites=2):
    """规则的简短说法：只写哪个程序、哪个网站，如“Microsoft Edge · github.com”。

    prog_label(类型, 内容) → 程序显示名（默认 procnames.label：任务管理器里的名字）。
    端口、TCP 等不写；IP 一律写“部分 IP 地址”；完整内容用 describe_cond()。
    """
    if prog_label is None:
        from .procnames import label as prog_label
    p = parse_rule(text)
    progs, sites, other = [], [], []
    for t, pl, neg in leaves(p['type'], p['payload']):
        if neg:
            continue
        if t in PROC_TYPES:
            progs.append(prog_label(t, pl))
        elif t in ('DOMAIN', 'DOMAIN-SUFFIX'):
            sites.append(pl.lower())
        elif t == 'DOMAIN-KEYWORD':
            sites.append(f'含“{pl}”的网站')
        elif t == 'DOMAIN-REGEX':
            sites.append('部分网站')
        elif t == 'GEOSITE':
            sites.append(f'{pl} 类网站')
        elif t in IP_TYPES or t in ('GEOIP', 'IP-ASN'):
            other.append('部分 IP 地址')
        elif t == 'RULE-SET':
            other.append(f'规则集 {pl}')
        elif t == 'MATCH':
            other.append('其余全部流量')
        elif t == 'NETWORK':
            continue
    progs, sites, other = (list(dict.fromkeys(x)) for x in (progs, sites, other))
    if not progs and not sites and not other and p['type'] == 'NETWORK':
        other = [p['payload'].upper() + ' 流量']
    where = sites + other
    site_txt = '、'.join(where[:max_sites]) + (f' 等 {len(where)} 个' if len(where) > max_sites else '')
    prog_txt = '、'.join(progs)
    if prog_txt and site_txt:
        return safe.redact(f'{prog_txt} · {site_txt}')
    return safe.redact(prog_txt or site_txt or describe_cond(p['type'], p['payload']))


_URL_HINT = re.compile(r'^[a-z][a-z0-9+.-]*://|[/?#]')
_HOST_RE = re.compile(r'^[a-z0-9-]+(\.[a-z0-9-]+)+$')


def query_alts(word):
    """一个搜索词能对上的几种写法。像网址的（https://www.a.b.com/x）去掉协议、路径、端口、www.，
    再依次去掉最前面一段（b.com 的规则也管着 a.b.com），至少留两段。不像网址的原样返回。"""
    w = word.lower()
    if not (_URL_HINT.search(w) or w.startswith('www.')):
        return [w]
    host = re.sub(r'^[a-z][a-z0-9+.-]*://', '', w)
    host = re.split(r'[/?#]', host, 1)[0].rsplit('@', 1)[-1]
    host = re.sub(r':\d+$', '', host).strip('.')
    if host.startswith('www.'):
        host = host[4:]
    if not _HOST_RE.match(host):
        return [w]
    parts = host.split('.')
    return [w] + ['.'.join(parts[i:]) for i in range(len(parts) - 1)]


def match_query(hay, query):
    """搜索：query 按空格拆开，每个词都要出现在 hay 里（不分大小写）。空的 query 都算对上。"""
    hay = (hay or '').lower()
    return all(any(a in hay for a in query_alts(w)) for w in (query or '').lower().split())


def classify(rule_text, parsed):
    """返回 (状态, 说明)：锁定 / 系统 / 普通。"""
    cfg = config.current()
    low = rule_text.lower()
    words = lock_words()
    if words and any(w in low for w in words):
        return '锁定', f'已锁定（{cfg.locked_label}），必须走 {cfg.locked_group}'
    t = parsed['type']
    if t == 'MATCH':
        return '系统', '兜底：其余流量走这里'
    if t == 'NETWORK' or t == 'RULE-SET':
        return '系统', '结构规则，影响面大'
    if t in IP_TYPES or re.search(r'IP-CIDR6?,', rule_text, re.I):
        return '系统', '按 IP 的例外，不建议改'
    return '普通', ''


def rules_with_source(profile, runtime, main_text=None, over=None):
    """运行规则逐条标出来源（规则覆盖的前置 / 主配置 / 追加 / 其他）、线路和状态。

    main_text / over 可直接传入（演示模式或内存测试用）。
    """
    rules = [str(r) for r in (runtime.get('rules') or [])]
    if over is None:
        over = load_yaml(profile['files']['rules']) if 'rules' in profile['files'] else {}
    prepend = [str(r) for r in (over.get('prepend') or [])]
    append = [str(r) for r in (over.get('append') or [])]
    if main_text is None:
        main_text = pathlib.Path(profile['files']['main']).read_text(encoding='utf-8')
    main_rules = [str(r) for r in ((yaml.safe_load(main_text) or {}).get('rules') or [])]
    from . import rules_write   # 避免循环导入
    panel_set = set(rules_write.block_rules(main_text))
    pre_set, app_set, main_set = set(prepend), set(append), set(main_rules)
    out = []
    for i, text in enumerate(rules):
        p = parse_rule(text)
        if i < len(prepend) and text == prepend[i]:
            src = '规则覆盖·前置'
        elif text in panel_set:
            src = '面板添加'
        elif text in main_set:
            src = '主配置'
        elif text in app_set:
            src = '规则覆盖·追加'
        elif text in pre_set:
            src = '规则覆盖·前置'
        else:
            src = '其他（脚本或合并生成）'
        state, note = classify(text, p)
        ed = rules_write.editable(rules, i)
        if state == '普通' and not ed['target']:
            state, note = '保护', ed['why']
        elif state == '普通' and not ed['delete']:
            note = ed['why']
        out.append({
            'index': i + 1,
            'text': text,
            'can_target': ed['target'],
            'can_delete': ed['delete'],
            'type': p['type'],
            'target': p['target'],
            'line': line_of_target(p['target']),
            'desc': describe_cond(p['type'], p['payload']),
            'source': src,
            'state': state,
            'note': note,
        })
    return out


def group_summary(proxies_api, nodeidx):
    """分组概况：组名、类型、当前选择、最终节点、成员数。"""
    kind = {'Selector': '手选', 'Fallback': '故障转移', 'URLTest': '自动测速', 'LoadBalance': '负载均衡'}
    out = []
    for name, g in proxies_api.items():
        if g.get('type') not in kind or name == 'GLOBAL':
            continue
        final = nodeidx.resolve(name)
        out.append({
            'name': name,
            'kind': kind[g['type']],
            'now': g.get('now') or '',
            'fixed': g.get('fixed') or '',
            'final': final,
            'members': len(g.get('all') or []),
        })
    return out


def node_endpoint(runtime, node_name):
    """内部使用：取本地节点的地址和端口（只用于测连接，绝不显示）。"""
    for p in runtime.get('proxies') or []:
        if p.get('name') == node_name:
            return str(p.get('server')), int(p.get('port') or 443)
    return None, None


def node_kind(runtime, node_name):
    """本地节点的协议类型（如 vless + Reality），给诊断报告用；不含地址、端口和密钥。"""
    for p in runtime.get('proxies') or []:
        if p.get('name') == node_name:
            kind = str(p.get('type') or '?')
            if p.get('reality-opts'):
                kind += ' + Reality'
            elif p.get('tls'):
                kind += ' + TLS'
            if p.get('network') and p.get('network') != 'tcp':
                kind += f'（{p.get("network")} 传输）'
            return kind
    return ''
