"""规则写入计划生成（只处理文本，不读写正式文件、不连 Clash）。

改动类型（字典）：
- {'kind': 'set_target', 'rule': 原规则文字, 'target': 新去向}   改线路
- {'kind': 'delete', 'rule': 原规则文字}                       删除
- {'kind': 'add', 'rule': 新规则文字}                          新增（写进活动配置本体的“面板规则块”）
- {'kind': 'add_group', 'name': 组名, 'node': 节点}            新建“选-”分组
- {'kind': 'delete_group', 'name': 组名}                       删除“选-”分组

锁定项保护（由配置 locked 定义）：
1. guard_static()：改动前后，所有锁定规则的文字和先后顺序完全不变；
   - 程序类锁定规则之前、锁定程序可能命中的规则完全不变；
   - 网站类锁定规则之前、可能命中锁定域名的规则（限定了别的程序的除外）完全不变。
2. editable()：把改线路 / 删除先模拟一遍，再用 guard_static() 判断，和应用时用同一套标准。
新规则默认放在本体里最后一条锁定规则之后（没有锁定规则时放在规则集 / 兜底之前）。
"""
import json
import re

import yaml

from . import config
from .config_read import classify, lock_words, parse_rule, split_top, _unwrap

BLOCK_START = '# >>> 网络面板添加的规则（由网络分流面板维护，请勿删除本行）'
BLOCK_END = '# <<< 网络面板添加的规则结束'

PROC_TYPES = {'PROCESS-NAME', 'PROCESS-NAME-REGEX', 'PROCESS-PATH', 'PROCESS-PATH-REGEX'}

_DOMAIN_RE = re.compile(r'^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9][a-z0-9-]{0,61}[a-z0-9]$')
_BAD_PROC_CHARS = re.compile(r'[,()\r\n#:"\'\\/]')

SEL_PREFIX = '选-'
_BAD_GROUP_CHARS = re.compile(r'[,()\r\n#:"\'\\/\[\]{}&*!|>%@`]')

L_CUSTOM, L_SYSTEM = '自建规则', '系统'


class PlanError(Exception):
    """改动不安全或做不了（文字给用户看）。"""


# ---------- 配置辅助 ----------
def line_fixed():
    return config.current().fixed_name


def line_sub():
    return config.current().sub_name


def line_direct():
    return config.current().direct_name


def kind_order():
    return (line_fixed(), line_sub(), line_direct(), L_CUSTOM, L_SYSTEM)


def proxy_choices():
    return (line_fixed(), line_sub(), line_direct())


def node_auto_choices():
    return config.current().sub_auto_choices


def line_choices():
    return config.current().line_choices


def sel_members():
    return config.current().sel_members()


def sel_provider():
    return config.current().sub_provider


def _lock_label():
    return config.current().locked_label


def _lock_proc_names():
    return config.current().locked_processes


def _lock_proc_samples():
    return config.current().locked_process_samples


# ---------- 判断 ----------
def is_locked(text):
    return classify(text, parse_rule(text))[0] == '锁定'


def process_conds(text):
    """规则里“所有条件都要满足”的那一层里的程序条件，返回 [(类型, 内容)]。"""
    p = parse_rule(text)
    if p['type'] in PROC_TYPES:
        return [(p['type'], p['payload'])]
    if p['type'] != 'AND':
        return []
    out = []
    for sub in split_top(_unwrap(p['payload'])):
        parts = split_top(_unwrap(sub))
        t = parts[0].strip().upper()
        if t in PROC_TYPES and len(parts) > 1:
            out.append((t, ','.join(parts[1:]).strip()))
    return out


def _cond_may_match_lock(t, payload):
    """这个程序条件有没有可能命中锁定程序。拿不准时算“可能”。"""
    low = payload.lower()
    words = lock_words()
    procs = _lock_proc_names()
    if words and any(w in low for w in words):
        return True
    if t == 'PROCESS-NAME':
        return low in procs
    if t == 'PROCESS-PATH':
        return low.replace('/', '\\').rsplit('\\', 1)[-1] in procs
    try:
        rx = re.compile(payload)
    except re.error:
        return True
    return any(rx.search(s) for s in _lock_proc_samples())


def scoped_to_other_program(text):
    """规则限定了某个非锁定程序（所以锁定程序的流量不可能命中它）。"""
    return any(not _cond_may_match_lock(t, pl) for t, pl in process_conds(text))


def lock_positions(rules):
    return [i for i, r in enumerate(rules) if is_locked(r)]


def _is_process_lock(text):
    """锁定规则是按程序锁的，还是只按网站锁的。"""
    return any(_cond_may_match_lock(t, pl) for t, pl in process_conds(text))


def lock_domains(rules):
    """网站类锁定规则里的域名。"""
    out = set(config.current().locked_domains)
    for r in rules:
        if is_locked(r) and not _is_process_lock(r):
            p = parse_rule(r)
            if p['type'] in ('DOMAIN', 'DOMAIN-SUFFIX'):
                out.add(p['payload'].lower())
    return out


def _cond_may_hit_domains(t, payload, doms):
    """条件 (t, payload) 有没有可能命中访问 doms 这些网站（含子域名）的流量。拿不准算“可能”。"""
    t = t.upper()
    if t == 'DOMAIN-SUFFIX':
        s = payload.lower()
        return any(d == s or d.endswith('.' + s) or s.endswith('.' + d) for d in doms)
    if t == 'DOMAIN':
        h = payload.lower()
        return any(h == d or h.endswith('.' + d) for d in doms)
    if t in ('AND', 'OR'):
        subs = []
        for sub in split_top(_unwrap(payload)):
            parts = split_top(_unwrap(sub))
            subs.append((parts[0].strip(), ','.join(parts[1:]).strip()))
        hits = [_cond_may_hit_domains(st, sp, doms) for st, sp in subs]
        return all(hits) if t == 'AND' else any(hits)
    return True   # 关键词、正则、程序、IP、端口、规则集等：保守地算“可能”


def may_hit_lock_domains(text, doms):
    p = parse_rule(text)
    return _cond_may_hit_domains(p['type'], p['payload'], doms)


def guard_static(old_rules, new_rules):
    """静态核对：改动前后锁定项流量的去向不变。返回问题列表（空 = 通过）。"""
    probs = []
    old_l = [r for r in old_rules if is_locked(r)]
    new_l = [r for r in new_rules if is_locked(r)]
    if old_l != new_l:
        return ['锁定规则的文字或顺序变了']
    if not old_l:
        return []
    doms = lock_domains(old_rules)
    for a, b in zip(lock_positions(old_rules), lock_positions(new_rules)):
        lock = old_rules[a]
        if _is_process_lock(lock):
            bo = [r for r in old_rules[:a] if not scoped_to_other_program(r)]
            bn = [r for r in new_rules[:b] if not scoped_to_other_program(r)]
        else:
            bo = [r for r in old_rules[:a] if not scoped_to_other_program(r) and may_hit_lock_domains(r, doms)]
            bn = [r for r in new_rules[:b] if not scoped_to_other_program(r) and may_hit_lock_domains(r, doms)]
        if bo != bn:
            probs.append(f'会改变命中锁定规则「{lock[:50]}」之前的{_lock_label()}流量')
    return list(dict.fromkeys(probs))


def editable(rules, i):
    """第 i 条（从 0 数）运行规则能不能改线路 / 删除。

    返回 {'target': bool, 'delete': bool, 'why': 原因}。
    """
    text = rules[i]
    state, note = classify(text, parse_rule(text))
    if state == '锁定':
        return {'target': False, 'delete': False, 'why': f'锁定：{_lock_label()}相关，不能改'}
    if state == '系统':
        return {'target': False, 'delete': False, 'why': '系统规则：' + note}
    sim_t = rules[:i] + [replace_target(text, '__netpanel_test__')] + rules[i + 1:]
    sim_d = rules[:i] + rules[i + 1:]
    can_t, can_d = not guard_static(rules, sim_t), not guard_static(rules, sim_d)
    why = ''
    if not can_t:
        why = f'排在锁定规则之前、{_lock_label()}可能命中它，改了会影响锁定流量'
    elif not can_d:
        why = '只能改线路，不能删：删掉后，这条规则拦下的流量会改走后面的锁定规则'
    return {'target': can_t, 'delete': can_d, 'why': why}


# ---------- 生成新规则 ----------
def normalize_domain(text):
    """'https://www.Example.com:8443/a?b' → 'example.com'。去掉开头的 www.。不合格抛 PlanError。"""
    s = (text or '').strip().lower()
    s = re.sub(r'^[a-z][a-z0-9+.-]*://', '', s)
    s = re.split(r'[/?#]', s, 1)[0]
    s = s.rsplit('@', 1)[-1]
    s = re.sub(r':\d+$', '', s).strip('.')
    if s.startswith('www.'):
        s = s[4:]
    if not _DOMAIN_RE.match(s):
        raise PlanError('不是有效的网站域名：' + (text or '')[:60])
    if re.match(r'^[\d.]+$', s):
        raise PlanError('请填域名，不要填 IP 地址')
    words = lock_words()
    if words and any(w in s for w in words):
        raise PlanError(f'{_lock_label()}相关网站是锁定项，不能改')
    return s


def domain_rule(domain, target, sel=()):
    return f'DOMAIN-SUFFIX,{normalize_domain(domain)},{_check_target(target, sel)}'


def process_rule(exe_name, target, sel=()):
    name = (exe_name or '').strip().replace('/', '\\').rsplit('\\', 1)[-1]
    if not name.lower().endswith('.exe') or _BAD_PROC_CHARS.search(name) or len(name) > 100:
        raise PlanError('不是有效的程序名：' + name[:60])
    words = lock_words()
    if name.lower() in _lock_proc_names() or (words and any(w in name.lower() for w in words)):
        raise PlanError(f'{_lock_label()}程序是锁定项，不能改')
    return f'PROCESS-NAME,{name},{_check_target(target, sel)}'


def _check_target(target, sel=()):
    """去向只能是配置里的组，或已有 / 将新建的“选-”组（sel）。"""
    if target not in {g for g, _ in line_choices()} and target not in sel:
        raise PlanError('不支持的去向：' + str(target))
    return target


# ---------- 订阅线路选节点的分组 ----------
def sel_group_name(text):
    """规范“选-”分组名：自动补前缀；不合格抛 PlanError。"""
    s = (text or '').strip()
    if not s.startswith(SEL_PREFIX):
        s = SEL_PREFIX + s
    if len(s) <= len(SEL_PREFIX) or len(s) > 40 or _BAD_GROUP_CHARS.search(s) or s != s.strip():
        raise PlanError('分组名不合适（不能为空、不超过 40 个字，不能有逗号、括号、引号等符号）：' + s[:40])
    words = lock_words()
    if words and any(w in s.lower() for w in words):
        raise PlanError(f'分组名里不能含{_lock_label()}相关字样')
    return s


def sel_group_default(rule_text):
    """按规则给新分组起个默认名：网站取域名，程序取去掉 .exe 的名字。"""
    p = parse_rule(rule_text)
    pl = p['payload']
    if p['type'] == 'AND':
        pc = process_conds(rule_text)
        pl = pc[0][1] if pc else 'x'
    name = re.sub(r'(?i)\.exe$', '', pl.rsplit('\\', 1)[-1])
    name = _BAD_GROUP_CHARS.sub('', name)[:30] or 'x'
    return SEL_PREFIX + name


def sel_group(name):
    g = {'name': name, 'type': 'select', 'proxies': list(sel_members())}
    pv = sel_provider()
    if pv:
        g['use'] = [pv]
    return g


# ---------- 线路归类 + 修改列的两个框（代理 / 节点） ----------
def line_kind(target, state=''):
    """规则归哪一类线路：固定线路 / 默认线路 / 直连 / 自建规则 / 系统。"""
    cfg = config.current()
    if state == '系统' or target in ('REJECT', 'REJECT-DROP'):
        return L_SYSTEM
    if target in cfg.direct_groups:
        return cfg.direct_name
    if target in cfg.fixed_groups:
        return cfg.fixed_name
    if target == cfg.sub_default_group:
        return cfg.sub_name
    return L_CUSTOM


def current_choice(target, sel_now=None):
    """打开修改框时两个框的初始值 (代理, 节点)。sel_now：“选-”组 → 当前选的节点。"""
    cfg = config.current()
    if target in cfg.direct_groups:
        return cfg.direct_name, None
    if target in cfg.fixed_groups:
        return cfg.fixed_name, None
    if str(target).startswith(SEL_PREFIX):
        return cfg.sub_name, (sel_now or {}).get(target) or cfg.sub_default_group
    if target in dict(cfg.sub_auto_choices) or target == cfg.sub_default_group:
        return cfg.sub_name, target
    return None, None


def unique_group_name(base, taken):
    """在 base 基础上找一个没被占用的“选-”组名。"""
    low = {str(t).lower() for t in taken}
    for k in range(1, 100):
        name = base if k == 1 else f'{base[:36]}-{k}'
        try:
            name = sel_group_name(name)
        except PlanError:
            name = sel_group_name(f'{SEL_PREFIX}x-{k}')
        if name.lower() not in low and name[len(SEL_PREFIX):].lower() not in low:
            return name
    raise PlanError('找不到可用的分组名')


def plan_edit(rule_text, proxy, node, rules, sel_now, taken, live_sel=()):
    """修改一条已有规则的代理 / 节点，算出要做什么。

    返回 ('none',) 没变化；('select', 组, 节点) 直接切换节点（不用重载）；('ops', [改动…]) 进待应用列表。
    """
    cfg = config.current()
    cur = parse_rule(rule_text)['target']
    users = sum(1 for r in rules if parse_rule(r)['target'] == cur)
    drop = [{'kind': 'delete_group', 'name': cur}] if cur.startswith(SEL_PREFIX) and users <= 1 else []
    auto_map = dict(cfg.sub_auto_choices)
    if proxy == cfg.direct_name:
        target = cur if cur in cfg.direct_groups else cfg.direct_line['default_group']
    elif proxy == cfg.fixed_name:
        target = cfg.fixed_group
    elif proxy == cfg.sub_name and (node in auto_map or node == cfg.sub_default_group):
        target = node
    elif proxy == cfg.sub_name and node:
        if cur.startswith(SEL_PREFIX):
            if (sel_now or {}).get(cur) == node:
                return ('none',)
            if users <= 1 and cur in live_sel:
                return ('select', cur, node)
        g = unique_group_name(sel_group_default(rule_text), taken)
        return ('ops', [{'kind': 'add_group', 'name': g, 'node': node},
                        {'kind': 'set_target', 'rule': rule_text, 'target': g}] + drop)
    else:
        raise PlanError('请选择代理和节点')
    if target == cur:
        return ('none',)
    return ('ops', [{'kind': 'set_target', 'rule': rule_text, 'target': target}] + drop)


def plan_restore(rule_text, before_target, before_node, rules, taken, live_sel=()):
    """把一条规则的去向改回修改前的 before_target（分流列表的“恢复”）。"""
    cur = parse_rule(rule_text)['target']
    before_target = str(before_target)
    if before_target == cur:
        raise PlanError('这条规则已经是修改前的去向了')
    users = sum(1 for r in rules if parse_rule(r)['target'] == cur)
    drop = [{'kind': 'delete_group', 'name': cur}] if cur.startswith(SEL_PREFIX) and users <= 1 else []
    if before_target.startswith(SEL_PREFIX) and before_target not in set(live_sel):
        if not before_node:
            return None
        g = unique_group_name(before_target, taken)
        return [{'kind': 'add_group', 'name': g, 'node': before_node},
                {'kind': 'set_target', 'rule': rule_text, 'target': g}] + drop
    return [{'kind': 'set_target', 'rule': rule_text, 'target': before_target}] + drop


def plan_delete(rule_text, rules):
    """删除一条规则；它用的“选-”组没有别的规则用了，就一起删。"""
    cur = parse_rule(rule_text)['target']
    users = sum(1 for r in rules if parse_rule(r)['target'] == cur)
    ops = [{'kind': 'delete', 'rule': rule_text}]
    if cur.startswith(SEL_PREFIX) and users <= 1:
        ops.append({'kind': 'delete_group', 'name': cur})
    return ops


def plan_add(kind, value, proxy, node, taken):
    """加网站（kind='domain'）/ 加程序（kind='process'）。返回 (新规则文本, [改动…])。"""
    cfg = config.current()
    make = domain_rule if kind == 'domain' else process_rule
    auto_map = dict(cfg.sub_auto_choices)
    if proxy == cfg.direct_name:
        target = cfg.direct_line['default_group']
    elif proxy == cfg.fixed_name:
        target = cfg.fixed_group
    elif proxy == cfg.sub_name and (node in auto_map or node == cfg.sub_default_group):
        target = node
    elif proxy == cfg.sub_name and node:
        g = unique_group_name(sel_group_default(make(value, 'DIRECT')), taken)
        text = make(value, g, {g})
        return text, [{'kind': 'add_group', 'name': g, 'node': node}, {'kind': 'add', 'rule': text}]
    else:
        raise PlanError('请选择代理和节点')
    text = make(value, target)
    return text, [{'kind': 'add', 'rule': text}]


def replace_target(text, target):
    parts = split_top(text)
    k = 1 if parts[0].strip().upper() == 'MATCH' else 2
    if len(parts) <= k:
        raise PlanError('规则格式看不懂：' + text[:60])
    parts[k] = target
    return ','.join(parts)


def shadowing(rules, end, new_rule):
    """在前 end 条运行规则里，找会让新规则永远轮不到的规则（全部抢先命中），返回 [(下标, 文字)]。"""
    p = parse_rule(new_rule)
    out = []
    for i, r in enumerate(rules[:end]):
        q = parse_rule(r)
        if p['type'] == 'DOMAIN-SUFFIX':
            d = p['payload'].lower()
            if q['type'] == 'DOMAIN-SUFFIX' and (d == q['payload'].lower() or d.endswith('.' + q['payload'].lower())):
                out.append((i, r))
            elif q['type'] == 'DOMAIN-KEYWORD' and q['payload'].lower() in d:
                out.append((i, r))
        elif p['type'] == 'PROCESS-NAME':
            n = p['payload'].lower()
            if q['type'] == 'PROCESS-NAME' and q['payload'].lower() == n:
                out.append((i, r))
            elif q['type'] == 'PROCESS-NAME-REGEX':
                try:
                    if re.search(q['payload'], p['payload']):
                        out.append((i, r))
                except re.error:
                    pass
    return out


# ---------- 按行改 YAML 文本 ----------
_TOP_KEY = re.compile(r'^[A-Za-z_][\w-]*\s*:')


def _section(lines, key):
    """顶层键 key 下面那一段的行号范围 [start, end)（不含 key 那一行）。"""
    start = None
    for i, ln in enumerate(lines):
        if start is None:
            if re.match(r'^' + re.escape(key) + r'\s*:', ln):
                start = i + 1
        elif _TOP_KEY.match(ln):
            return start, i
    if start is None:
        raise PlanError(f'找不到 {key}: 段')
    return start, len(lines)


def _item_value(line):
    """'- xxx' 这一行列表项的值（按 YAML 解析，处理引号）；不是列表项返回 None。"""
    s = line.rstrip('\r\n')
    if not s.startswith('- '):
        return None
    try:
        v = yaml.safe_load(s)
    except yaml.YAMLError:
        return None
    if isinstance(v, list) and len(v) == 1 and isinstance(v[0], str):
        return v[0]
    return None


def _item_any(line):
    """'- {...}' 这一行列表项的值（任意类型）；不是单行列表项返回 None。"""
    s = line.rstrip('\r\n')
    if not s.startswith('- '):
        return None
    try:
        v = yaml.safe_load(s)
    except yaml.YAMLError:
        return None
    return v[0] if isinstance(v, list) and len(v) == 1 else None


def _group_line(group, eol):
    out = '- ' + json.dumps(group, ensure_ascii=False)
    if _item_any(out) != group:
        raise PlanError('分组写不成单行：' + str(group.get('name'))[:40])
    return out + eol


def _item_line(text, eol):
    out = yaml.safe_dump([text], allow_unicode=True, width=10 ** 6, default_flow_style=False).rstrip('\n')
    if _item_value(out) != text:
        raise PlanError('规则文字写不成单行：' + text[:60])
    return out + eol


def _eol(lines):
    return '\r\n' if lines and lines[0].endswith('\r\n') else '\n'


def _find_item(lines, rng, text):
    return [i for i in range(*rng) if _item_value(lines[i]) == text]


class Doc:
    """一份 YAML 文本，按行改其中一个列表段。"""

    def __init__(self, text, key):
        self.lines = text.splitlines(keepends=True)
        if self.lines and not self.lines[-1].endswith('\n'):
            self.lines[-1] += _eol(self.lines)
        self.key = key
        self.eol = _eol(self.lines)

    def rng(self):
        return _section(self.lines, self.key)

    def find(self, text):
        return _find_item(self.lines, self.rng(), text)

    def replace(self, i, text):
        self.lines[i] = _item_line(text, self.eol)

    def delete(self, i):
        del self.lines[i]

    def text(self):
        return ''.join(self.lines)


def _ensure_block(doc):
    """本体 rules 段里的面板规则块；有锁定规则时建在最后一条锁定规则之后，否则建在规则集/兜底之前。"""
    s, e = doc.rng()
    starts = [i for i in range(s, e) if doc.lines[i].strip() == BLOCK_START]
    ends = [i for i in range(s, e) if doc.lines[i].strip() == BLOCK_END]
    last_lock = None
    first_tail = None
    for i in range(s, e):
        v = _item_value(doc.lines[i])
        if v is None:
            continue
        if is_locked(v):
            last_lock = i
        p = parse_rule(v)
        if first_tail is None and p['type'] in ('RULE-SET', 'GEOIP', 'MATCH'):
            first_tail = i
    has_lock_cfg = bool(lock_words())
    if has_lock_cfg and last_lock is None:
        raise PlanError(f'活动配置本体里找不到{_lock_label()}锁定规则，不敢插入新规则')
    if len(starts) == 1 and len(ends) == 1 and starts[0] < ends[0]:
        if last_lock is not None and starts[0] < last_lock:
            raise PlanError('面板规则块排在锁定规则之前，请先人工检查活动配置本体')
        return ends[0]
    if starts or ends:
        raise PlanError('面板规则块的标记不完整，请先人工检查活动配置本体')
    pos = (last_lock + 1) if last_lock is not None else (first_tail if first_tail is not None else e)
    doc.lines[pos:pos] = [BLOCK_START + doc.eol, BLOCK_END + doc.eol]
    return pos + 1


def _block_items(doc):
    s, e = doc.rng()
    starts = [i for i in range(s, e) if doc.lines[i].strip() == BLOCK_START]
    ends = [i for i in range(s, e) if doc.lines[i].strip() == BLOCK_END]
    if len(starts) != 1 or len(ends) != 1:
        return []
    return [v for v in (_item_value(doc.lines[i]) for i in range(starts[0] + 1, ends[0])) if v is not None]


def block_rules(main_text):
    """本体里面板规则块中的规则（界面上标“面板添加”）。"""
    try:
        return _block_items(Doc(main_text, 'rules'))
    except PlanError:
        return []


# ---------- 汇总：生成候选 ----------
def _str_list(v):
    return [str(x) for x in (v or [])]


def _groups_doc(groups_text):
    """分组覆盖文件：把 `append: []` 展开成块写法，方便按行增删。"""
    lines = groups_text.splitlines(keepends=True)
    for i, ln in enumerate(lines):
        if re.match(r'^append\s*:\s*\[\s*\]\s*(#.*)?$', ln.rstrip('\r\n')):
            eol = ln[len(ln.rstrip('\r\n')):] or _eol(lines)
            lines[i] = 'append:' + eol
    return Doc(''.join(lines), 'append')


def _groups_text_out(doc):
    """块写法的 append 删空了，就写回 `append: []`。"""
    s, e = doc.rng()
    if not any(_item_any(doc.lines[i]) is not None for i in range(s, e)):
        i = s - 1
        doc.lines[i] = 'append: []' + doc.lines[i][len(doc.lines[i].rstrip('\r\n')):]
    return doc.text()


def build(main_text, over_text, runtime_rules, ops, groups_text=None, runtime_groups=None):
    """按 ops 生成候选。

    main_text / over_text：活动配置本体、规则覆盖文件的原文。
    runtime_rules：当前运行规则（必须正好等于 前置 + 本体 + 追加）。
    groups_text / runtime_groups：分组覆盖文件原文、当前运行分组（有分组改动时必须给）。
    """
    if not ops:
        raise PlanError('没有要应用的改动')
    main_y = yaml.safe_load(main_text) or {}
    over_y = yaml.safe_load(over_text) or {}
    pre, mrules, app = _str_list(over_y.get('prepend')), _str_list(main_y.get('rules')), _str_list(over_y.get('append'))
    old = _str_list(runtime_rules)
    if old != pre + mrules + app:
        raise PlanError('运行规则和源文件对不上（可能有脚本或合并在改规则），为安全起见不改')
    summary, checks = [], []

    # 1. 分组（选节点用的“选-”组，只加在分组覆盖文件的 append 里）
    group_ops = [o for o in ops if o.get('kind') in ('add_group', 'delete_group')]
    old_groups = list(runtime_groups or [])
    new_groups, new_gtext, g_y = old_groups, groups_text, None
    if groups_text is not None:
        g_y = yaml.safe_load(groups_text) or {}
        gpre, gapp = list(g_y.get('prepend') or []), list(g_y.get('append') or [])
        mgroups = list(main_y.get('proxy-groups') or [])
        if g_y.get('delete') or old_groups != gpre + mgroups + gapp:
            if group_ops:
                raise PlanError('运行分组和源文件对不上（可能有脚本或合并在改分组），为安全起见不改分组')
            g_y = None
    elif group_ops:
        raise PlanError('缺少分组覆盖文件，不能改分组')
    names = [g.get('name') for g in old_groups]
    sel = {n for n in names if str(n).startswith(SEL_PREFIX)}
    members = sel_members()
    if group_ops:
        gdoc = _groups_doc(groups_text)
        for op in group_ops:
            name = op.get('name')
            if op['kind'] == 'add_group':
                name = sel_group_name(name)
                if name in names or name in sel:
                    raise PlanError('已经有叫这个名字的分组：' + name)
                if name[len(SEL_PREFIX):].lower() in {str(n).lower() for n in names}:
                    raise PlanError('分组名和已有分组太像，容易看混，请换一个：' + name)
                miss = [m for m in members if m not in names]
                if miss:
                    raise PlanError(f'配置里缺少{line_sub()}分组：' + '、'.join(miss))
                s_, e_ = gdoc.rng()
                items = [i for i in range(s_, e_) if _item_any(gdoc.lines[i]) is not None]
                gdoc.lines.insert(items[-1] + 1 if items else s_, _group_line(sel_group(name), gdoc.eol))
                sel.add(name)
                summary.append('新建选节点分组：' + name)
            else:
                s_, e_ = gdoc.rng()
                hit = [i for i in range(s_, e_) if isinstance(_item_any(gdoc.lines[i]), dict)
                       and _item_any(gdoc.lines[i]).get('name') == name and str(name).startswith(SEL_PREFIX)]
                if len(hit) != 1:
                    raise PlanError('只能删除面板建的“选-”分组：' + str(name)[:40])
                del gdoc.lines[hit[0]]
                sel.discard(name)
                summary.append('删除选节点分组：' + name)
        new_gtext = _groups_text_out(gdoc)
        ng = yaml.safe_load(new_gtext) or {}
        if {k: v for k, v in ng.items() if k != 'append'} != {k: v for k, v in g_y.items() if k != 'append'}:
            raise PlanError('改动意外影响了分组覆盖文件的其他部分，已取消')
        new_groups = list(ng.get('prepend') or []) + list(main_y.get('proxy-groups') or []) + \
            list(ng.get('append') or [])
        # 锁定保护：“选-”以外的分组一个字都不能变
        if [g for g in new_groups if not str(g.get('name')).startswith(SEL_PREFIX)] != \
                [g for g in old_groups if not str(g.get('name')).startswith(SEL_PREFIX)]:
            raise PlanError('改动意外影响了已有分组，已取消')

    # 2. 规则
    mdoc, odoc = Doc(main_text, 'rules'), Doc(over_text, 'prepend')
    for op in ops:
        kind = op.get('kind')
        if kind in ('add_group', 'delete_group'):
            continue
        if kind in ('set_target', 'delete'):
            text = op['rule']
            if old.count(text) != 1:
                raise PlanError('这条规则不唯一或已不存在：' + text[:60])
            ed = editable(old, old.index(text))
            if not ed['delete' if kind == 'delete' else 'target']:
                raise PlanError((ed['why'] or '不能改') + '：' + text[:60])
            hm, ho = mdoc.find(text), odoc.find(text)
            if len(hm) + len(ho) != 1:
                raise PlanError('在源文件里找不到这条规则（或有重复）：' + text[:60])
            doc, i = (mdoc, hm[0]) if hm else (odoc, ho[0])
            if kind == 'delete':
                doc.delete(i)
                summary.append('删除：' + text)
            else:
                new = replace_target(text, _check_target(op['target'], sel))
                if new == text:
                    raise PlanError('去向没有变化：' + text[:60])
                doc.replace(i, new)
                summary.append(f'改线路：{text} → {op["target"]}')
                _add_check(checks, new)
        elif kind == 'add':
            text = op['rule']
            p = parse_rule(text)
            if p['type'] not in ('DOMAIN-SUFFIX', 'PROCESS-NAME'):
                raise PlanError('只能新增网站或程序规则')
            if p['type'] == 'DOMAIN-SUFFIX':
                text = domain_rule(p['payload'], p['target'], sel)
            else:
                text = process_rule(p['payload'], p['target'], sel)
            if text in old or any(r == text for r in _block_items(mdoc)):
                raise PlanError('已经有这条规则：' + text)
            end = _ensure_block(mdoc)
            mdoc.lines.insert(end, _item_line(text, mdoc.eol))
            summary.append('新增：' + text)
            _add_check(checks, text)
        else:
            raise PlanError('看不懂的改动：' + str(kind))
    new_main, new_over = mdoc.text(), odoc.text()
    nm, no = yaml.safe_load(new_main) or {}, yaml.safe_load(new_over) or {}
    if {k: v for k, v in nm.items() if k != 'rules'} != {k: v for k, v in main_y.items() if k != 'rules'}:
        raise PlanError('改动意外影响了本体里规则以外的内容，已取消')
    if {k: v for k, v in no.items() if k != 'prepend'} != {k: v for k, v in over_y.items() if k != 'prepend'}:
        raise PlanError('改动意外影响了规则覆盖文件的其他部分，已取消')
    new_rules = _str_list(no.get('prepend')) + _str_list(nm.get('rules')) + app
    probs = guard_static(old, new_rules)
    if probs:
        raise PlanError(f'{_lock_label()}保护不通过：' + '；'.join(probs))
    gnames = {g.get('name') for g in new_groups}
    for r in new_rules:
        t = parse_rule(r)['target']
        if t.startswith(SEL_PREFIX) and t not in gnames:
            raise PlanError(f'分组 {t} 不存在（或要被删除），但还有规则指向它：' + r[:60])
    return {'main': new_main, 'over': new_over, 'rules': new_rules, 'summary': summary, 'checks': checks,
            'groups_text': new_gtext, 'groups': new_groups,
            'main_changed': new_main != main_text, 'over_changed': new_over != over_text,
            'groups_changed': groups_text is not None and new_gtext != groups_text}


def _add_check(checks, rule_text):
    """能用探测核对的改动：单纯的网站后缀 / 程序名规则。"""
    p = parse_rule(rule_text)
    if p['type'] == 'DOMAIN-SUFFIX':
        checks.append(('domain', p['payload'], p['target']))
    elif p['type'] == 'DOMAIN':
        checks.append(('host', p['payload'], p['target']))
    elif p['type'] == 'PROCESS-NAME':
        checks.append(('process', p['payload'], p['target']))
