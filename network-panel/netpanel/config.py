"""方案配置读取（唯一配置入口）。

读取项目根目录的 netpanel_config.json（或环境变量 NETPANEL_CONFIG 指定的路径）。
文件不存在时使用内置默认方案（对应直连 / 默认线路 / 固定线路），查看与演示均可运行；
涉及写入核对、出口比对或可选中转 SSH 检测时，按配置项是否填写决定是否执行。
"""
import contextlib
import copy
import json
import os
import pathlib

ROOT_DIR = pathlib.Path(__file__).resolve().parents[1]
CONFIG_FILE = ROOT_DIR / 'netpanel_config.json'

DEFAULT_DATA = {
    'app_name': '网络分流面板',
    'instance_name': 'netpanel',
    'clash_dir': '',
    'active_profile': '',
    'mihomo_exe': '',
    'edge_exe': '',
    'ports': {
        'mixed': 7897,
        'fixed': 7890,
    },
    'lines': [
        {
            'id': 'direct',
            'name': '直连',
            'display_name': '国内直连',
            'role': 'direct',
            'color': '#ECFDF3',
            'badge_text': '#15803D',
            'groups': ['DIRECT', 'CN-Smart'],
            'default_group': 'DIRECT',
            'selectable': False,
        },
        {
            'id': 'default',
            'name': '默认线路',
            'display_name': '默认线路',
            'role': 'subscription',
            'color': '#EFF6FF',
            'badge_text': '#1D4ED8',
            'groups': ['Default', 'Store-JP'],
            'default_group': 'Default',
            'provider': 'Sub',
            'selectable': True,
            'auto_choices': [
                {'group': 'Store-JP', 'label': '日本（自动）'},
                {'group': 'Default', 'label': '自动（不指定）'},
            ],
        },
        {
            'id': 'fixed',
            'name': '固定线路',
            'display_name': '固定线路',
            'role': 'fixed',
            'color': '#FFF7ED',
            'badge_text': '#C2410C',
            'groups': ['Fixed'],
            'default_group': 'Fixed',
            'expected_node': '',
            'selectable': False,
        },
    ],
    'group_labels': {
        'DIRECT': '国内直连（固定）',
        'CN-Smart': '国内直连（自动）',
        'Default': '默认线路（自动）',
        'Store-JP': '默认线路·日本',
        'Fixed': '固定线路',
        'REJECT': '拒绝',
    },
    'locked': {
        'label': '锁定项',
        'keywords': [],
        'processes': [],
        'process_samples': [],
        'domains': [],
        'required_group': 'Fixed',
        'ports': [7890],
        'probes': [],
    },
    'diagnose': {
        'direct_sites': [
            {'label': '百度', 'host': 'www.baidu.com'},
            {'label': '腾讯', 'host': 'www.qq.com'},
            {'label': 'B 站', 'host': 'www.bilibili.com'},
        ],
        'delay_url': 'https://www.gstatic.com/generate_204',
        'exit_check': {
            'enabled': True,
            'url': 'https://www.cloudflare.com/cdn-cgi/trace',
            'fixed_port': 7890,
            'default_port': 7897,
            'expected_exit_file': '',
        },
        'relay_check': {
            'enabled': False,
            'label': '中转节点',
            'upstream_label': '固定出口',
            'ssh_exe': r'C:\Windows\System32\OpenSSH\ssh.exe',
            'ssh_config': '',
            'ssh_host': '',
            'remote_config_path': '/usr/local/x-ui/bin/config.json',
        },
    },
    'log_file': '',
}


def _merge(base, override):
    """递归合并字典；列表和标量由 override 直接覆盖。"""
    out = copy.deepcopy(base)
    if not isinstance(override, dict):
        return out
    for k, v in override.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = _merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def _auto_clash_dir():
    appdata = os.environ.get('APPDATA', '')
    return pathlib.Path(appdata) / 'io.github.clash-verge-rev.clash-verge-rev'


def _auto_mihomo():
    cands = [
        pathlib.Path(r'C:\Program Files\Clash Verge\verge-mihomo.exe'),
        pathlib.Path(os.environ.get('LOCALAPPDATA', '')) / 'Programs' / 'Clash Verge' / 'verge-mihomo.exe',
        pathlib.Path(r'C:\Program Files (x86)\Clash Verge\verge-mihomo.exe'),
    ]
    for p in cands:
        if p.exists():
            return p
    return cands[0]


def _auto_edge():
    cands = [
        pathlib.Path(r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe'),
        pathlib.Path(r'C:\Program Files\Microsoft\Edge\Application\msedge.exe'),
    ]
    for p in cands:
        if p.exists():
            return p
    return None


def _clean_str(val, default=''):
    return val.strip() if isinstance(val, str) and val.strip() else default


def _clean_path(val):
    s = _clean_str(val)
    return pathlib.Path(os.path.expandvars(s)) if s else None


class Config:
    """解析后的面板方案配置（只读视图）。"""

    def __init__(self, raw=None, loaded_from=None):
        merged = _merge(DEFAULT_DATA, raw or {})
        self.raw = merged
        self.loaded_from = loaded_from
        self.has_user_config = loaded_from is not None

        self.app_name = _clean_str(merged.get('app_name'), '网络分流面板')
        self.instance_name = _clean_str(merged.get('instance_name'), 'netpanel')
        self.app_id = self.instance_name.replace('-', '.') + '.app'

        self.clash_dir = _clean_path(merged.get('clash_dir')) or _auto_clash_dir()
        self.active_profile = _clean_str(merged.get('active_profile'))
        self.mihomo_exe = _clean_path(merged.get('mihomo_exe')) or _auto_mihomo()
        self._edge_cfg = _clean_path(merged.get('edge_exe'))

        ports = merged.get('ports') or {}
        self.mixed_port = int(ports.get('mixed') or 7897)
        self.fixed_port = int(ports.get('fixed') or 7890)

        # 线路定义
        self.lines = []
        for item in merged.get('lines') or []:
            if not isinstance(item, dict) or not item.get('id'):
                continue
            groups = [str(g) for g in (item.get('groups') or []) if g]
            default_group = _clean_str(item.get('default_group'), groups[0] if groups else '')
            auto_choices = []
            for ac in item.get('auto_choices') or []:
                if isinstance(ac, dict) and ac.get('group'):
                    auto_choices.append((str(ac['group']), str(ac.get('label') or ac['group'])))
            self.lines.append({
                'id': str(item['id']),
                'name': _clean_str(item.get('name'), str(item['id'])),
                'display_name': _clean_str(item.get('display_name') or item.get('name'), str(item['id'])),
                'role': _clean_str(item.get('role'), 'other'),
                'color': _clean_str(item.get('color'), '#F3F4F6'),
                'badge_text': _clean_str(item.get('badge_text'), '#374151'),
                'groups': tuple(groups),
                'default_group': default_group,
                'provider': _clean_str(item.get('provider')),
                'selectable': bool(item.get('selectable', False)),
                'auto_choices': tuple(auto_choices),
                'expected_node': _clean_str(item.get('expected_node')),
            })

        self.direct_line = self._by_role('direct') or {
            'id': 'direct', 'name': '直连', 'display_name': '国内直连', 'role': 'direct',
            'color': '#ECFDF3', 'badge_text': '#15803D', 'groups': ('DIRECT',), 'default_group': 'DIRECT',
            'provider': '', 'selectable': False, 'auto_choices': (), 'expected_node': '',
        }
        self.sub_line = self._by_role('subscription') or {
            'id': 'default', 'name': '默认线路', 'display_name': '默认线路', 'role': 'subscription',
            'color': '#EFF6FF', 'badge_text': '#1D4ED8', 'groups': ('Default',), 'default_group': 'Default',
            'provider': 'Sub', 'selectable': True, 'auto_choices': (('Default', '自动（不指定）'),),
            'expected_node': '',
        }
        self.fixed_line = self._by_role('fixed') or {
            'id': 'fixed', 'name': '固定线路', 'display_name': '固定线路', 'role': 'fixed',
            'color': '#FFF7ED', 'badge_text': '#C2410C', 'groups': ('Fixed',), 'default_group': 'Fixed',
            'provider': '', 'selectable': False, 'auto_choices': (), 'expected_node': '',
        }

        self.direct_name = self.direct_line['name']
        self.direct_display = self.direct_line['display_name']
        self.sub_name = self.sub_line['name']
        self.sub_display = self.sub_line['display_name']
        self.fixed_name = self.fixed_line['name']
        self.fixed_display = self.fixed_line['display_name']

        self.direct_groups = self.direct_line['groups'] or ('DIRECT',)
        self.sub_groups = self.sub_line['groups'] or (self.sub_line['default_group'] or 'Default',)
        self.sub_default_group = self.sub_line['default_group'] or self.sub_groups[0]
        self.sub_provider = self.sub_line['provider']
        self.sub_auto_choices = self.sub_line['auto_choices'] or ((self.sub_default_group, '自动（不指定）'),)
        self.fixed_groups = self.fixed_line['groups'] or ('Fixed',)
        self.fixed_group = self.fixed_line['default_group'] or self.fixed_groups[0]
        self.fixed_expected_node = self.fixed_line['expected_node']

        # 组名 → 中文标签
        labels = dict(merged.get('group_labels') or {})
        labels.setdefault('DIRECT', f'{self.direct_display}（固定）')
        labels.setdefault('REJECT', '拒绝')
        for ln in self.lines:
            for g in ln['groups']:
                labels.setdefault(g, ln['display_name'])
        self.group_labels = labels

        # 可选去向列表
        seen_g = set()
        choices = []
        for ln in self.lines:
            for g in ln['groups']:
                if g not in seen_g:
                    seen_g.add(g)
                    choices.append((g, labels.get(g, g)))
        if 'DIRECT' not in seen_g:
            choices.insert(0, ('DIRECT', labels.get('DIRECT', '直连')))
        self.line_choices = choices

        # 配色映射（按显示名与短名都登记）
        self.line_colors = {'拒绝': '#FEF2F2'}
        self.badge_colors = {'拒绝': ('#FEF2F2', '#B91C1C'), '拦截': ('#FEF2F2', '#B91C1C')}
        for ln in self.lines:
            for key in (ln['display_name'], ln['name']):
                self.line_colors[key] = ln['color']
                self.badge_colors[key] = (ln['color'], ln['badge_text'])

        # 锁定项
        lk = merged.get('locked') or {}
        self.locked_label = _clean_str(lk.get('label'), '锁定项')
        self.locked_keywords = tuple(str(x).strip().lower() for x in (lk.get('keywords') or []) if str(x).strip())
        self.locked_processes = tuple(str(x).strip().lower() for x in (lk.get('processes') or []) if str(x).strip())
        samples = [str(x) for x in (lk.get('process_samples') or []) if isinstance(x, str) and x.strip()]
        for p in self.locked_processes:
            if p not in [s.lower() for s in samples]:
                samples.append(p)
        self.locked_process_samples = tuple(samples)
        self.locked_domains = tuple(str(x).strip().lower() for x in (lk.get('domains') or []) if str(x).strip())
        self.locked_group = _clean_str(lk.get('required_group'), self.fixed_group)
        self.locked_ports = tuple(int(p) for p in (lk.get('ports') or []) if p)
        self.locked_probes = [dict(p) for p in (lk.get('probes') or []) if isinstance(p, dict)]

        # 诊断配置
        dg = merged.get('diagnose') or {}
        sites = []
        for s in dg.get('direct_sites') or []:
            if isinstance(s, dict) and s.get('host'):
                sites.append((str(s.get('label') or s['host']), str(s['host'])))
            elif isinstance(s, (list, tuple)) and len(s) >= 2:
                sites.append((str(s[0]), str(s[1])))
        self.direct_sites = sites or [('百度', 'www.baidu.com'), ('B 站', 'www.bilibili.com')]
        self.delay_url = _clean_str(dg.get('delay_url'), 'https://www.gstatic.com/generate_204')

        ex = dg.get('exit_check') or {}
        self.exit_check_enabled = bool(ex.get('enabled', True))
        self.exit_check_url = _clean_str(ex.get('url'), 'https://www.cloudflare.com/cdn-cgi/trace')
        self.exit_fixed_port = int(ex.get('fixed_port') or self.fixed_port)
        self.exit_default_port = int(ex.get('default_port') or self.mixed_port)
        self.expected_exit_file = _clean_path(ex.get('expected_exit_file'))

        rl = dg.get('relay_check') or {}
        self.relay_enabled = bool(rl.get('enabled', False))
        self.relay_label = _clean_str(rl.get('label'), '中转节点')
        self.relay_upstream_label = _clean_str(rl.get('upstream_label'), self.fixed_display)
        self.ssh_exe = _clean_str(rl.get('ssh_exe'), r'C:\Windows\System32\OpenSSH\ssh.exe')
        self.ssh_config = _clean_str(rl.get('ssh_config'))
        self.ssh_host = _clean_str(rl.get('ssh_host'))
        self.remote_config_path = _clean_str(rl.get('remote_config_path'), '/usr/local/x-ui/bin/config.json')

        self.log_file = _clean_path(merged.get('log_file'))

    def _by_role(self, role):
        return next((ln for ln in self.lines if ln['role'] == role), None)

    def find_edge(self):
        if self._edge_cfg and self._edge_cfg.exists():
            return self._edge_cfg
        return _auto_edge()

    def line_display(self, role):
        return {'direct': self.direct_display, 'subscription': self.sub_display,
                'fixed': self.fixed_display}.get(role, '其他')

    def sel_members(self):
        """“选-”分组的自动成员列表（去重保序，先含 auto_choices 里的组和默认组）。"""
        out = []
        for g in [self.sub_default_group] + [g for g, _ in self.sub_auto_choices]:
            if g and g not in out:
                out.append(g)
        return tuple(out)


_current = None


def _default_path():
    env = os.environ.get('NETPANEL_CONFIG', '').strip()
    return pathlib.Path(env) if env else CONFIG_FILE


def load(path=None, data=None):
    """读取配置并设为当前配置。传 data 时直接用内存字典（测试和演示模式用）。"""
    global _current
    if data is not None:
        _current = Config(data, loaded_from='<memory>')
        return _current
    p = pathlib.Path(path) if path is not None else _default_path()
    try:
        raw = json.loads(p.read_text(encoding='utf-8'))
        if isinstance(raw, dict):
            _current = Config(raw, loaded_from=p)
            return _current
    except (OSError, ValueError):
        pass
    _current = Config(None, loaded_from=None)
    return _current


def current():
    global _current
    if _current is None:
        load()
    return _current


def reset():
    global _current
    _current = None
    return current()


@contextlib.contextmanager
def use(data_or_cfg):
    """临时切换当前配置（退出上下文后还原），便于测试。"""
    global _current
    prev = _current
    _current = data_or_cfg if isinstance(data_or_cfg, Config) else Config(data_or_cfg, loaded_from='<temp>')
    try:
        yield _current
    finally:
        _current = prev
