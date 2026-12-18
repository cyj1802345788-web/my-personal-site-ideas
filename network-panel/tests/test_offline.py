"""离线测试：不连 Clash、不读正式配置。

运行：python -m unittest discover -s tests -v
"""
import io
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from netpanel import config, config_read, demo, safe  # noqa: E402
from netpanel.clash_api import ClashAPI, ClashError, build_request, parse_response  # noqa: E402
from netpanel.flows import FlowTracker, MODE_BOTH, MODE_HOST, MODE_PROCESS, fmt_bytes, fmt_speed  # noqa: E402
from netpanel.nodes import NodeIndex, node_label, parse_node  # noqa: E402

# 测试用地址都是文档保留段（203.0.113.0/24、2001:db8::/32），不是真实地址
FAKE_V4 = '203.0.113.7'
FAKE_V6 = '2001:db8::1'


class TestSafe(unittest.TestCase):
    def test_ip_and_url(self):
        s = safe.redact(f'connect {FAKE_V4}:443 failed, see https://example.com/sub?token=abc and [{FAKE_V6}]')
        self.assertNotIn(FAKE_V4, s)
        self.assertNotIn(FAKE_V6, s)
        self.assertNotIn('token=abc', s)

    def test_time_not_masked(self):
        self.assertIn('12:30:45', safe.redact('上次 12:30:45'))

    def test_registered_secret(self):
        safe.register_secret('s3cr3t-value-xyz')
        self.assertNotIn('s3cr3t-value-xyz', safe.redact('Bearer s3cr3t-value-xyz'))

    def test_show_host(self):
        self.assertEqual(safe.show_host(FAKE_V4), '（IP 地址，已隐藏）')
        self.assertEqual(safe.show_host('www.baidu.com'), 'www.baidu.com')


class TestNodes(unittest.TestCase):
    def test_mult(self):
        self.assertEqual(parse_node('🇯🇵 日本 05 | 2x')['mult'], 2.0)
        self.assertEqual(parse_node('🇨🇳 台湾 [A] | 0.5x')['mult'], 0.5)
        self.assertEqual(parse_node('🇨🇳 台湾 04 [Home] | 2x [A]')['mult'], 2.0)
        self.assertEqual(parse_node('🇯🇵 日本 01 [A]')['mult'], 1.0)
        self.assertEqual(parse_node('🇸🇬 新加坡 [IEPL] | 5x')['mult'], 5.0)

    def test_region_and_short(self):
        n = parse_node('🇸🇬 新加坡 05  | 2x')
        self.assertEqual(n['region'], '新加坡')
        self.assertEqual(n['short'], '新加坡 05 | 2x')

    def _idx(self):
        proxies = {
            'Fixed': {'type': 'Selector', 'now': 'Relay-A', 'all': ['Relay-A', 'Relay-B']},
            'Default': {'type': 'Fallback', 'now': 'Default-Multi', 'all': ['Default-1x', 'Default-Multi']},
            'Default-Multi': {'type': 'Fallback', 'now': '🇯🇵 日本 05 | 2x', 'all': []},
            'Relay-A': {'type': 'Vless'}, 'Relay-B': {'type': 'Vless'},
            'DIRECT': {'type': 'Direct'}, 'REJECT': {'type': 'Reject'},
        }
        providers = {'Sub': {'vehicleType': 'HTTP', 'proxies': [{'name': '🇯🇵 日本 05 | 2x'}]},
                     'default': {'vehicleType': 'Compatible', 'proxies': [{'name': 'Relay-A'}]}}
        return NodeIndex(proxies, providers)

    def test_resolve_and_chain(self):
        with config.use(demo.DEMO_CONFIG):
            idx = self._idx()
            self.assertEqual(idx.resolve('Default'), '🇯🇵 日本 05 | 2x')
            self.assertEqual(idx.provider_of['🇯🇵 日本 05 | 2x'], 'Sub')
            line, node, mult, path = idx.describe_chain(['🇯🇵 日本 05 | 2x', 'Default-Multi', 'Default'])
            self.assertEqual((line, node, mult), ('默认线路', '日本 05 2x', 2.0))
            self.assertTrue(path.startswith('Default'))
            self.assertEqual(idx.describe_chain(['Relay-A', 'Fixed'])[0], '固定线路')
            self.assertEqual(idx.describe_chain(['DIRECT'])[0], '国内直连')
            self.assertEqual(idx.describe_chain(['REJECT'])[0], '拒绝')


class TestRules(unittest.TestCase):
    def test_parse_simple(self):
        p = config_read.parse_rule('DOMAIN-SUFFIX,bilibili.com,DIRECT')
        self.assertEqual((p['type'], p['payload'], p['target']), ('DOMAIN-SUFFIX', 'bilibili.com', 'DIRECT'))
        self.assertEqual(config_read.parse_rule('MATCH,Default')['target'], 'Default')

    def test_parse_and_describe(self):
        t = ('AND,((PROCESS-NAME,chrome.exe),(NETWORK,tcp),(DST-PORT,443),'
             '(OR,((DOMAIN-SUFFIX,example.org),(DOMAIN,auth.example.com)))),Fixed')
        p = config_read.parse_rule(t)
        self.assertEqual(p['target'], 'Fixed')
        d = config_read.describe_cond(p['type'], p['payload'])
        self.assertIn('程序 chrome.exe', d)
        self.assertIn('端口 443', d)
        self.assertIn('网站（含子域名） example.org 或 网站（单个主机） auth.example.com', d)

    def test_ip_hidden(self):
        t = f'AND,((IP-CIDR,{FAKE_V4}/32,no-resolve),(DST-PORT,2053),(NETWORK,tcp)),DIRECT'
        p = config_read.parse_rule(t)
        d = config_read.describe_cond(p['type'], p['payload'])
        self.assertNotIn(FAKE_V4, d)
        self.assertEqual(config_read.classify(t, p)[0], '系统')

    def test_regex_payload_with_parens(self):
        t = r'PROCESS-NAME-REGEX,(?i)^tool(-[a-z-]+)?\.exe$,Default'
        p = config_read.parse_rule(t)
        self.assertEqual(p['target'], 'Default')

    def test_locked(self):
        with config.use(demo.DEMO_CONFIG):
            for t in ('PROCESS-NAME,locked-app.exe,Fixed', 'DOMAIN-SUFFIX,example-locked.com,Fixed'):
                self.assertEqual(config_read.classify(t, config_read.parse_rule(t))[0], '锁定')
            t = 'DOMAIN-SUFFIX,bilibili.com,DIRECT'
            self.assertEqual(config_read.classify(t, config_read.parse_rule(t))[0], '普通')

    def test_source(self):
        with tempfile.TemporaryDirectory() as d:
            d = pathlib.Path(d)
            (d / 'main.yaml').write_text('rules:\n  - DOMAIN,a.com,DIRECT\n  - MATCH,Default\n', encoding='utf-8')
            (d / 'rules.yaml').write_text('prepend:\n  - DOMAIN,p.com,Fixed\nappend: []\ndelete: []\n',
                                          encoding='utf-8')
            prof = {'files': {'main': d / 'main.yaml', 'rules': d / 'rules.yaml'}}
            rt = {'rules': ['DOMAIN,p.com,Fixed', 'DOMAIN,a.com,DIRECT', 'DOMAIN,x.com,DIRECT',
                            'MATCH,Default']}
            out = config_read.rules_with_source(prof, rt)
            self.assertEqual([r['source'] for r in out],
                             ['规则覆盖·前置', '主配置', '其他（脚本或合并生成）', '主配置'])


class TestPipeHttp(unittest.TestCase):
    def test_chunked(self):
        raw = (b'HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nTransfer-Encoding: chunked\r\n\r\n'
               b'7\r\n{"a": 1\r\n1\r\n}\r\n0\r\n\r\n')
        self.assertEqual(parse_response(io.BytesIO(raw)), (200, {'a': 1}))

    def test_request_format(self):
        r = build_request('GET', '/proxies', 'k')
        self.assertTrue(r.startswith(b'GET /proxies HTTP/1.1\r\n'))
        self.assertIn(b'Authorization: Bearer k', r)

    def test_readonly(self):
        api = ClashAPI(cdir=tempfile.gettempdir())
        with self.assertRaises(ClashError):
            api._request('PUT', '/configs')


class TestFlows(unittest.TestCase):
    def _conn(self, cid, up, down, proc='chrome.exe', host='www.example.com', chains=('DIRECT',)):
        return {'id': cid, 'upload': up, 'download': down, 'chains': list(chains), 'rule': 'Match',
                'metadata': {'process': proc, 'host': host, 'inboundName': 'DEFAULT-MIXED', 'inboundPort': '7897'}}

    def test_speed(self):
        idx = NodeIndex({'DIRECT': {'type': 'Direct'}}, {})
        tr = FlowTracker()
        tr.update([self._conn('a', 100, 1000)], idx, 0)
        self.assertEqual(tr.total_speed(), 0)
        self.assertEqual(tr.rows(MODE_PROCESS)[0]['speed'], 0)
        tr.update([self._conn('a', 100, 5000), self._conn('b', 10, 2000)], idx, 2)
        self.assertEqual(tr.total_speed(), 3000)
        r = tr.rows(MODE_PROCESS)[0]
        self.assertEqual((r['speed'], r['up_speed']), (3000, 5))
        tr.update([self._conn('b', 10, 2000)], idx, 4)
        rows = tr.rows(MODE_BOTH)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]['speed'], 0)

    def test_node_label(self):
        self.assertEqual(node_label('🇨🇳 台湾 05  | 2x'), '台湾 05 2x')
        self.assertEqual(node_label('🇨🇳 台湾 04 [Home] | 2x [A]'), '台湾 04 [Home] [A] 2x')
        self.assertEqual(node_label('🇯🇵 日本 01 [A]'), '日本 01 [A] 1x')

    def test_ip_host_and_listener(self):
        idx = NodeIndex({'DIRECT': {'type': 'Direct'}}, {})
        tr = FlowTracker()
        tr.update([], idx, 0)
        c = self._conn('c', 1, 1, proc='', host='')
        c['metadata'].update({'destinationIP': FAKE_V4, 'inboundName': 'fixed-entry', 'inboundPort': '7890'})
        tr.update([c], idx, 1)
        r = tr.rows(MODE_BOTH)[0]
        self.assertNotIn(FAKE_V4, r['name'])
        self.assertIn('专用端口 7890', r['name'])
        self.assertEqual(tr.rows(MODE_HOST)[0]['name'], '（IP 地址，已隐藏）')

    def test_fmt(self):
        self.assertEqual(fmt_bytes(512), '512 B')
        self.assertEqual(fmt_bytes(2048), '2.0 KB')
        self.assertIsNone(fmt_speed(0))
        self.assertEqual(fmt_speed(1536), '1.5 KB/s')


class TestLineStatus(unittest.TestCase):
    def _res(self, direct=(True, False), s1=True, s2=None, full=True, nodes=None, relay=True):
        from netpanel.diagnose import row
        rows = [row(f'国内直连 · {i}', ok, seg='direct') for i, ok in enumerate(direct)]
        rows.append(row('固定线路 第 1 段', s1, seg='fixed1'))
        for ok in (s2 or []):
            rows.append(row('固定线路 第 2 段 · 某项', ok, seg='fixed2'))
        rows.append(row('固定线路全程延迟', full, seg='fixed_full'))
        if nodes is None:
            nodes = [{'name': '🇯🇵 日本 05 | 2x', 'delay': 100, 'used_by': ['Default', 'Store-JP']},
                     {'name': '🇸🇬 新加坡 02 | 2x', 'delay': None, 'used_by': ['Default']},
                     {'name': '🇯🇵 日本 01', 'delay': 90, 'used_by': []}]
        return {'rows': rows, 'nodes': nodes, 'fixed_node': 'Relay-A', 'relay_enabled': relay}

    def _line(self, lines, name):
        return [x for x in lines if x['line'] == name]

    def test_all_ok_inferred(self):
        from netpanel.diagnose import line_status
        with config.use(demo.DEMO_CONFIG):
            lines = line_status(self._res())
            self.assertTrue(self._line(lines, '国内直连')[0]['segs'][0]['ok'])
            subs = self._line(lines, '默认线路')
            self.assertEqual([y['points'][1] for y in subs], ['日本 05 2x', '新加坡 02 2x'])
            self.assertEqual([y['segs'][0]['ok'] for y in subs], [True, False])
            fx = self._line(lines, '固定线路')[0]
            self.assertEqual(fx['points'], ['本机', 'A', '固定出口'])
            self.assertEqual([s['ok'] for s in fx['segs']], [True, True])
            self.assertIn('推断', fx['segs'][1]['note'])

    def test_single_hop_when_relay_disabled(self):
        from netpanel.diagnose import line_status
        with config.use({'diagnose': {'relay_check': {'enabled': False}}}):
            lines = line_status(self._res(relay=False))
            fx = self._line(lines, '固定线路')[0]
            self.assertEqual(fx['points'], ['本机', 'Relay-A'])
            self.assertEqual(len(fx['segs']), 1)
            self.assertTrue(fx['segs'][0]['ok'])

    def test_seg2_failures(self):
        from netpanel.diagnose import line_status
        with config.use(demo.DEMO_CONFIG):
            fx = self._line(line_status(self._res(full=False)), '固定线路')[0]
            self.assertEqual([s['ok'] for s in fx['segs']], [True, False])
            fx = self._line(line_status(self._res(s1=False, full=False)), '固定线路')[0]
            self.assertEqual([s['ok'] for s in fx['segs']], [False, None])
            fx = self._line(line_status(self._res(s2=[True, False, True], full=False)), '固定线路')[0]
            self.assertEqual(fx['segs'][1]['ok'], False)
            self.assertIn('SSH 实测', fx['segs'][1]['note'])

    def test_relay_label(self):
        from netpanel.diagnose import relay_label
        self.assertEqual(relay_label('VPS-EXAMPLE'), 'EXAMPLE')
        self.assertEqual(relay_label('Relay-US'), 'US')
        self.assertEqual(relay_label('Other'), 'Other')
        self.assertEqual(relay_label(None), '中转节点')

    def test_direct_all_bad_and_no_nodes(self):
        from netpanel.diagnose import line_status
        with config.use(demo.DEMO_CONFIG):
            lines = line_status(self._res(direct=(False, False), nodes=[]))
            self.assertFalse(self._line(lines, '国内直连')[0]['segs'][0]['ok'])
            self.assertIsNone(self._line(lines, '默认线路')[0]['segs'][0]['ok'])

    def test_exit_warnings(self):
        from netpanel.diagnose import exit_warnings, row
        with config.use(demo.DEMO_CONFIG):
            ok = {'rows': [row('固定线路出口', True, seg='fixed_exit'), row('默认出口', True, seg='default_exit')]}
            self.assertEqual(exit_warnings(ok), [])
            bad = {'rows': [row('固定线路出口', False, detail='不是预期出口', seg='fixed_exit'),
                            row('默认出口', None, seg='default_exit')]}
            w = exit_warnings(bad)
            self.assertEqual(len(w), 1)
            self.assertIn('固定线路出口异常', w[0])
            self.assertIn('不是预期出口', w[0])


if __name__ == '__main__':
    unittest.main()
