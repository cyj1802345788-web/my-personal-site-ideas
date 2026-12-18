"""演示模式（--demo）：不连接 Clash、不读取真实配置、不写入本机文件。

提供一套完整的虚构分流方案（直连 / 默认线路 / 固定线路），用于体验界面交互、
无界面自检（--demo --selftest）及文档截图。所有地址均使用 RFC 5737 文档保留段。
"""
import copy
import datetime

import yaml

from . import bjtime, config

DEMO_CONFIG = {
    'app_name': '网络分流面板',
    'instance_name': 'netpanel',
    'clash_dir': '',
    'active_profile': 'Split-Demo',
    'ports': {'mixed': 7897, 'fixed': 7890},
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
            'expected_node': 'Relay-US',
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
        'label': '重点应用',
        'keywords': ['locked-app', 'example-locked.com'],
        'processes': ['locked-app.exe'],
        'process_samples': [
            'locked-app.exe',
            r'C:\Program Files\LockedApp\locked-app.exe',
        ],
        'domains': ['example-locked.com'],
        'required_group': 'Fixed',
        'ports': [7890],
        'probes': [
            {'process': 'locked-app.exe', 'host': 'example-locked.com', 'port': 'mixed', 'group': 'Fixed'},
            {'process': 'probe.exe', 'host': 'example-locked.com', 'port': 'fixed', 'group': 'Fixed'},
        ],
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
            'enabled': True,
            'label': '中转节点',
            'upstream_label': '固定出口',
            'ssh_host': 'relay-us',
            'ssh_config': '',
        },
    },
    'log_file': '',
}

DEMO_MAIN_YAML = """mode: rule
ipv6: false
allow-lan: false
proxies:
  - name: Relay-US
    type: vless
    server: 198.51.100.10
    port: 443
    tls: true
    reality-opts:
      public-key: demo-public-key
proxy-providers:
  Sub:
    type: http
    path: ./proxy_providers/sub.yaml
proxy-groups:
  - name: Fixed
    type: select
    proxies: [Relay-US]
  - name: Default
    type: fallback
    use: [Sub]
  - name: CN-Smart
    type: url-test
    proxies: [DIRECT, Default]
  - name: Store-JP
    type: fallback
    use: [Sub]
rules:
- PROCESS-NAME,Weixin.exe,DIRECT
- PROCESS-NAME,QQ.exe,DIRECT
- NETWORK,udp,REJECT
- PROCESS-NAME,locked-app.exe,Fixed
- DOMAIN-SUFFIX,example-locked.com,Fixed
# >>> 网络面板添加的规则（由网络分流面板维护，请勿删除本行）
- DOMAIN-SUFFIX,github.com,选-github.com
- DOMAIN-SUFFIX,wikipedia.org,Default
- DOMAIN-SUFFIX,stackoverflow.com,Default
- DOMAIN-SUFFIX,zhihu.com,DIRECT
# <<< 网络面板添加的规则结束
- AND,((PROCESS-NAME,msedge.exe),(DOMAIN-SUFFIX,example-portal.org)),Fixed
- PROCESS-NAME,WinStore.App.exe,Store-JP
- DOMAIN-SUFFIX,google.com,Default
- DOMAIN-SUFFIX,openai.com,Default
- DOMAIN-SUFFIX,bilibili.com,DIRECT
- DOMAIN-SUFFIX,baidu.com,DIRECT
- RULE-SET,cn-domain,CN-Smart
- RULE-SET,cn-ip,CN-Smart
- MATCH,Default
"""

DEMO_OVER_YAML = """prepend: []
append: []
delete: []
"""

DEMO_GROUPS_YAML = """prepend: []
append:
- {"name": "选-github.com", "type": "select", "proxies": ["Default", "Store-JP"], "use": ["Sub"]}
delete: []
"""

DEMO_SUB_NODES = [
    {'name': '日本 01 | 1x', 'type': 'Shadowsocks', 'alive': True,
     'history': [{'delay': 68, 'time': '2026-12-18T14:20:00+08:00'}]},
    {'name': '日本 02 | 1x', 'type': 'Shadowsocks', 'alive': True,
     'history': [{'delay': 74, 'time': '2026-12-18T14:20:00+08:00'}]},
    {'name': '新加坡 02 | 2x', 'type': 'Trojan', 'alive': True,
     'history': [{'delay': 92, 'time': '2026-12-18T14:20:00+08:00'}]},
    {'name': '台湾 03 | 1x', 'type': 'VLESS', 'alive': True,
     'history': [{'delay': 54, 'time': '2026-12-18T14:20:00+08:00'}]},
    {'name': '韩国 01 | 1x', 'type': 'Shadowsocks', 'alive': True,
     'history': [{'delay': 86, 'time': '2026-12-18T14:20:00+08:00'}]},
    {'name': '美国 04 | 2x', 'type': 'Trojan', 'alive': False,
     'history': [{'delay': 0, 'time': '2026-12-18T14:20:00+08:00'}]},
]

DEMO_PROC_LABELS = {
    'msedge.exe': ('Microsoft Edge', 'demo://edge'),
    'weixin.exe': ('Weixin', 'demo://weixin'),
    'qq.exe': ('QQ', 'demo://qq'),
    'git.exe': ('Git', 'demo://git'),
    'code.exe': ('Visual Studio Code', 'demo://vscode'),
    'locked-app.exe': ('LockedApp', 'demo://locked'),
    'winstore.app.exe': ('Microsoft Store', 'demo://store'),
}


def activate_demo_config():
    return config.load(data=DEMO_CONFIG)


def demo_app_lookup(process, path=''):
    """演示模式程序显示名与虚拟图标键。"""
    key = (process or '').lower()
    if key in DEMO_PROC_LABELS:
        name, icon_key = DEMO_PROC_LABELS[key]
        return name, icon_key, ''
    return (process or '').removesuffix('.exe') or process, 'demo://app', ''


def demo_prog_label(cond_type, payload):
    low = (payload or '').lower()
    if low in DEMO_PROC_LABELS:
        return DEMO_PROC_LABELS[low][0]
    from . import procnames
    return procnames.fallback(cond_type, payload)


def demo_icon(key):
    """为演示模式绘制清晰简洁的矢量程序图标（不依赖本机软件安装路径）。"""
    from PySide6.QtCore import QRectF, Qt
    from PySide6.QtGui import QColor, QFont, QIcon, QPainter, QPixmap

    palette = {
        'demo://edge': ('#0EA5E9', 'E'),
        'demo://weixin': ('#22C55E', 'W'),
        'demo://qq': ('#3B82F6', 'Q'),
        'demo://git': ('#F97316', 'G'),
        'demo://vscode': ('#2563EB', 'C'),
        'demo://locked': ('#7C3AED', 'L'),
        'demo://store': ('#0284C7', 'S'),
        'demo://app': ('#64748B', 'A'),
    }
    bg_hex, letter = palette.get(key, ('#64748B', 'A'))
    pm = QPixmap(32, 32)
    pm.fill(Qt.transparent)
    p = QPainter(pm)
    p.setRenderHint(QPainter.Antialiasing)
    p.setPen(Qt.NoPen)
    p.setBrush(QColor(bg_hex))
    p.drawRoundedRect(QRectF(2, 2, 28, 28), 7, 7)
    f = QFont('Segoe UI', 14, QFont.Bold)
    p.setFont(f)
    p.setPen(QColor('#FFFFFF'))
    p.drawText(QRectF(2, 1, 28, 29), Qt.AlignCenter, letter)
    p.end()
    return QIcon(pm)


def build_demo_runtime():
    main_y = yaml.safe_load(DEMO_MAIN_YAML)
    grp_y = yaml.safe_load(DEMO_GROUPS_YAML)
    rt = copy.deepcopy(main_y)
    rt['proxy-groups'] = list(main_y['proxy-groups']) + list(grp_y['append'])
    return rt


class DemoClashAPI:
    """演示模式的假 Clash 控制接口：完全在内存中返回数据。"""

    def __init__(self):
        self._runtime = build_demo_runtime()
        self._sel_now = {
            'Fixed': 'Relay-US',
            'Default': '日本 01 | 1x',
            'CN-Smart': 'DIRECT',
            'Store-JP': '日本 02 | 1x',
            '选-github.com': '新加坡 02 | 2x',
        }

    def proxies(self):
        sub_names = [n['name'] for n in DEMO_SUB_NODES]
        px = {
            'DIRECT': {'name': 'DIRECT', 'type': 'Direct', 'alive': True},
            'REJECT': {'name': 'REJECT', 'type': 'Reject', 'alive': True},
            'Relay-US': {
                'name': 'Relay-US',
                'type': 'Vless',
                'alive': False,
                'history': [{'delay': 0, 'time': '2026-12-18T14:20:00+08:00'}],
            },
            'Fixed': {
                'name': 'Fixed', 'type': 'Selector',
                'now': self._sel_now['Fixed'], 'all': ['Relay-US'],
            },
            'Default': {
                'name': 'Default', 'type': 'Fallback',
                'now': self._sel_now['Default'], 'all': sub_names,
            },
            'CN-Smart': {
                'name': 'CN-Smart', 'type': 'URLTest',
                'now': self._sel_now['CN-Smart'], 'all': ['DIRECT', 'Default'],
            },
            'Store-JP': {
                'name': 'Store-JP', 'type': 'Fallback',
                'now': self._sel_now['Store-JP'], 'all': ['日本 01 | 1x', '日本 02 | 1x'],
            },
            '选-github.com': {
                'name': '选-github.com', 'type': 'Selector',
                'now': self._sel_now['选-github.com'],
                'all': ['Default', 'Store-JP'] + sub_names,
            },
        }
        return px

    def providers(self):
        return {
            'Sub': {
                'name': 'Sub',
                'vehicleType': 'HTTP',
                'proxies': copy.deepcopy(DEMO_SUB_NODES),
            }
        }

    def rules(self):
        from . import config_read
        out = []
        for r in self._runtime['rules']:
            p = config_read.parse_rule(r)
            out.append({'type': p['type'], 'payload': p['payload'], 'proxy': p['target']})
        return out

    def connections(self):
        conns = [
            {
                'id': 'demo-1', 'upload': 12400, 'download': 186000,
                'metadata': {'process': 'msedge.exe', 'host': 'github.com', 'inboundPort': '7897'},
                'chains': ['新加坡 02 | 2x', '选-github.com'],
                'rule': 'DomainSuffix', 'rulePayload': 'github.com',
            },
            {
                'id': 'demo-2', 'upload': 8200, 'download': 94200,
                'metadata': {'process': 'msedge.exe', 'host': 'google.com', 'inboundPort': '7897'},
                'chains': ['日本 01 | 1x', 'Default'],
                'rule': 'DomainSuffix', 'rulePayload': 'google.com',
            },
            {
                'id': 'demo-3', 'upload': 5100, 'download': 61500,
                'metadata': {'process': 'msedge.exe', 'host': 'wikipedia.org', 'inboundPort': '7897'},
                'chains': ['日本 01 | 1x', 'Default'],
                'rule': 'DomainSuffix', 'rulePayload': 'wikipedia.org',
            },
            {
                'id': 'demo-4', 'upload': 21000, 'download': 420000,
                'metadata': {'process': 'msedge.exe', 'host': 'bilibili.com', 'inboundPort': '7897'},
                'chains': ['DIRECT'],
                'rule': 'DomainSuffix', 'rulePayload': 'bilibili.com',
            },
            {
                'id': 'demo-5', 'upload': 9600, 'download': 52400,
                'metadata': {'process': 'Weixin.exe', 'host': 'weixin.qq.com', 'inboundPort': '7897'},
                'chains': ['DIRECT'],
                'rule': 'ProcessName', 'rulePayload': 'Weixin.exe',
            },
            {
                'id': 'demo-6', 'upload': 18400, 'download': 73100,
                'metadata': {'process': 'git.exe', 'host': 'github.com', 'inboundPort': '7897'},
                'chains': ['新加坡 02 | 2x', '选-github.com'],
                'rule': 'DomainSuffix', 'rulePayload': 'github.com',
            },
            {
                'id': 'demo-7', 'upload': 6400, 'download': 44800,
                'metadata': {'process': 'Code.exe', 'host': 'stackoverflow.com', 'inboundPort': '7897'},
                'chains': ['日本 01 | 1x', 'Default'],
                'rule': 'DomainSuffix', 'rulePayload': 'stackoverflow.com',
            },
            {
                'id': 'demo-8', 'upload': 3200, 'download': 0,
                'metadata': {'process': 'locked-app.exe', 'host': 'example-locked.com', 'inboundPort': '7897'},
                'chains': ['Relay-US', 'Fixed'],
                'rule': 'ProcessName', 'rulePayload': 'locked-app.exe',
            },
            {
                'id': 'demo-9', 'upload': 1800, 'download': 0,
                'metadata': {'process': 'msedge.exe', 'host': 'openai.com', 'inboundPort': '7897'},
                'chains': ['美国 04 | 2x', 'Default'],
                'rule': 'DomainSuffix', 'rulePayload': 'openai.com',
            },
            {
                'id': 'demo-10', 'upload': 4200, 'download': 31200,
                'metadata': {'process': 'WinStore.App.exe', 'host': 'storeedgefd.dsx.mp.microsoft.com',
                             'inboundPort': '7897'},
                'chains': ['日本 02 | 1x', 'Store-JP'],
                'rule': 'ProcessName', 'rulePayload': 'WinStore.App.exe',
            },
        ]
        return {'connections': conns, 'uploadTotal': 90300, 'downloadTotal': 963200}

    def delay(self, name, url='', timeout_ms=5000, provider=None):
        for n in DEMO_SUB_NODES:
            if n['name'] == name:
                d = n['history'][-1]['delay']
                return d if d > 0 else None
        return None


def demo_diag(detailed=False, fixed_broken=True):
    """生成一份完整的虚构诊断结果（默认固定线路第 2 段不通，方便展示红叉与诊断报告按钮）。"""
    rows = [
        {'item': '国内直连 · 百度', 'ok': True, 'ms': 16, 'detail': 'HTTP 200', 'seg': 'direct'},
        {'item': '国内直连 · 腾讯', 'ok': True, 'ms': 19, 'detail': 'HTTP 200', 'seg': 'direct'},
        {'item': '国内直连 · B 站', 'ok': True, 'ms': 21, 'detail': 'HTTP 200', 'seg': 'direct'},
        {'item': '默认线路 · Default 当前节点', 'ok': True, 'ms': 68, 'detail': '日本 01 | 1x（日本，1 倍）', 'seg': None},
        {'item': '默认线路 · Store-JP 当前节点', 'ok': True, 'ms': 74, 'detail': '日本 02 | 1x（日本，1 倍）', 'seg': None},
        {'item': '固定线路 第 1 段 · 本机 → Relay-US', 'ok': True, 'ms': 142,
         'detail': 'TCP 握手（取 3 次中间值）', 'seg': 'fixed1'},
    ]
    if fixed_broken:
        rows.append({'item': '固定线路全程延迟（内核测 Relay-US）', 'ok': False, 'ms': None,
                     'detail': '本机 → 固定线路节点 → 测试网址', 'seg': 'fixed_full'})
        rows.append({'item': '固定线路全程出口（7890 端口）', 'ok': False, 'ms': None,
                     'detail': 'SSLEOFError（重试 1 次仍失败）', 'seg': 'fixed_exit'})
        if detailed:
            rows += [
                {'item': '中转节点 · 代理服务在运行', 'ok': True, 'ms': None, 'detail': '', 'seg': 'relay_svc', 'key': 'svc'},
                {'item': '中转节点 · 入口端口在监听', 'ok': True, 'ms': None, 'detail': '', 'seg': 'relay_svc', 'key': 'listen'},
                {'item': '固定线路 第 2 段 · TCP 握手', 'ok': True, 'ms': 38, 'detail': '', 'seg': 'fixed2', 'key': 'tcp'},
                {'item': '固定线路 第 2 段 · 代理登录', 'ok': False, 'ms': None,
                 'detail': '认证未通过（演示数据）', 'seg': 'fixed2', 'key': 'auth'},
                {'item': '固定线路 第 2 段 · 经上游连目标', 'ok': False, 'ms': None,
                 'detail': '认证失败，未建立上游连接', 'seg': 'fixed2', 'key': 'connect'},
            ]
    else:
        rows.append({'item': '固定线路全程延迟（内核测 Relay-US）', 'ok': True, 'ms': 185,
                     'detail': '本机 → 固定线路节点 → 测试网址', 'seg': 'fixed_full'})
        rows.append({'item': '固定线路全程出口（7890 端口）', 'ok': True, 'ms': 220,
                     'detail': '出口 = 固定线路预期出口：True（地区 US）', 'seg': 'fixed_exit'})

    nodes = [
        {'name': '日本 01 | 1x', 'short': '日本 01 | 1x', 'region': '日本', 'mult': 1.0, 'tags': [],
         'delay': 68, 'used_by': ['Default']},
        {'name': '日本 02 | 1x', 'short': '日本 02 | 1x', 'region': '日本', 'mult': 1.0, 'tags': [],
         'delay': 74, 'used_by': ['Store-JP']},
    ]
    return {
        'rows': rows,
        'nodes': nodes,
        'detailed': detailed,
        'time': bjtime.now(),
        'fixed_node': 'Relay-US',
        'ssh_node': 'Relay-US',
        'fixed_kind': 'vless + Reality',
        'relay_enabled': True,
    }


def demo_recent_undo(rules):
    """给演示规则里的一条加上“最近修改”标记，方便展示恢复入口。"""
    t = datetime.datetime.now(datetime.timezone.utc) - datetime.timedelta(hours=3)
    for r in rules:
        if r['text'] == 'DOMAIN-SUFFIX,zhihu.com,DIRECT':
            r['recent'] = t
            r['undo'] = {'kind': 'edit', 'time': t,
                         'before': 'DOMAIN-SUFFIX,zhihu.com,Default',
                         'before_target': 'Default', 'before_node': None}
        else:
            r['recent'] = None
            r['undo'] = None
    return rules


def demo_sessions():
    """特定节点页的虚构已打开窗口（使用 RFC 5737 文档保留段 IP）。"""
    return [
        {
            'id': 'demo-win-1',
            'line': '默认线路',
            'node': '日本 01 | 1x',
            'port': 17921,
            'private': False,
            'url': 'https://wikipedia.org',
            'ip': '198.51.100.23',
            'loc': 'JP',
            'ms': 420,
            'opened': '14:05',
        },
        {
            'id': 'demo-win-2',
            'line': '固定线路',
            'node': None,
            'port': 7890,
            'private': True,
            'url': 'https://example-locked.com',
            'ip': '203.0.113.45',
            'loc': 'US',
            'ms': 610,
            'opened': '14:12',
        },
    ]
