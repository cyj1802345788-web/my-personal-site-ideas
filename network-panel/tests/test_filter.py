"""分流列表筛选：搜索词匹配、正在用的规则（连接命中的规则对回规则序号）。"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import config_read, flows  # noqa: E402
from netpanel.nodes import NodeIndex  # noqa: E402


class TestSearch(unittest.TestCase):
    def test_match_query(self):
        m = config_read.match_query
        hay = 'Microsoft Edge · github.com 固定线路'
        self.assertTrue(m(hay, ''))
        self.assertTrue(m(hay, 'EDGE'))
        self.assertTrue(m(hay, 'edge  github'))
        self.assertFalse(m(hay, 'edge bilibili'))

    def test_url_query(self):
        m = config_read.match_query
        hay = 'example.org DOMAIN-SUFFIX,example.org,Store-JP 自建'
        for q in ('https://example.org/', 'https://www.example.org/a/b?c=1#d', 'example.org/',
                  'http://example.org:8443', 'www.example.org', 'https://a.b.example.org/x', 'EXAMPLE.ORG'):
            self.assertTrue(m(hay, q), q)
        self.assertFalse(m(hay, 'https://other.org/'))
        self.assertFalse(m(hay, 'https://example.org/ bilibili'))
        self.assertTrue(m('msedge.exe  ·  www.example.org 默认线路', 'https://example.org/'))
        self.assertFalse(m('docs.example.com', 'mail.example.com'))
        self.assertEqual(config_read.query_alts('msedge.exe'), ['msedge.exe'])


class TestLiveRules(unittest.TestCase):
    RULES = [
        (1, 'AND,((PROCESS-NAME,msedge.exe),(DOMAIN,a.example.com)),Fixed'),
        (19, 'PROCESS-PATH-REGEX,(?i)^D:\\QQ\\.*,DIRECT'),
        (27, 'DOMAIN-SUFFIX,bilibili.com,DIRECT'),
        (28, 'DOMAIN-SUFFIX,bilibili.com,Default'),     # 和上一条一样，内核不会命中它
        (77, 'RULE-SET,cn-domain,CN-Smart'),
        (79, 'MATCH,DIRECT'),
    ]

    def test_rule_key_spelling(self):
        self.assertEqual(flows.rule_key('ProcessPathRegex', 'X'), flows.rule_key('PROCESS-PATH-REGEX', 'x'))
        self.assertEqual(flows.rule_key('Match', ''), flows.rule_key('MATCH', None))

    def test_live_indexes(self):
        p19 = config_read.parse_rule(self.RULES[1][1])['payload']
        keys = {flows.rule_key('ProcessPathRegex', p19), flows.rule_key('DomainSuffix', 'bilibili.com'),
                flows.rule_key('Match', ''),
                flows.rule_key('AND', '((ProcessName,msedge.exe) && (Domain,a.example.com))')}
        self.assertEqual(flows.live_rule_indexes(self.RULES, keys), {1, 19, 27, 79})
        self.assertEqual(flows.live_rule_indexes(self.RULES, set()), set())

    def test_logic_kernel_spelling(self):
        cfg = '((PROCESS-NAME,msedge.exe),(NETWORK,tcp),(DST-PORT,443),(DOMAIN,docs.example.com))'
        kern = '((ProcessName,msedge.exe) && (Network,tcp) && (DstPort,443) && (Domain,docs.example.com))'
        self.assertEqual(flows.rule_key('AND', cfg), flows.rule_key('AND', kern))
        other = '((ProcessName,msedge.exe) && (Network,tcp) && (DstPort,443) && (Domain,static.example.com))'
        self.assertNotEqual(flows.rule_key('AND', cfg), flows.rule_key('AND', other))
        cfg2 = '((PROCESS-NAME,AppA.exe),(OR,((DOMAIN-SUFFIX,a.com),(PROCESS-PATH-REGEX,(?i)^D:\\\\QQ\\\\.*))))'
        kern2 = '((ProcessName,AppA.exe) && ((DomainSuffix,a.com) || (ProcessPathRegex,(?i)^D:\\\\QQ\\\\.*)))'
        self.assertEqual(flows.rule_key('AND', cfg2), flows.rule_key('AND', kern2))
        self.assertNotEqual(flows.rule_key('AND', cfg), flows.rule_key('OR', cfg))

    def test_tracker_hit_keys(self):
        t = flows.FlowTracker()
        conns = [{'id': 'a', 'rule': 'DomainSuffix', 'rulePayload': 'bilibili.com', 'metadata': {}, 'chains': []},
                 {'id': 'b', 'rule': '', 'rulePayload': '', 'metadata': {}, 'chains': []}]
        t.update(conns, NodeIndex(), now=1)
        self.assertEqual(t.hit_keys(), {('domainsuffix', 'bilibili.com')})


class TestFlowRowToRule(unittest.TestCase):
    """实时流向一行 → 它命中的规则、网站名、程序名（“修改分流规则…”用）。"""
    RULES = TestLiveRules.RULES

    def _tracker(self):
        t = flows.FlowTracker()
        conns = [
            {'id': 'a', 'rule': 'DomainSuffix', 'rulePayload': 'bilibili.com', 'chains': [],
             'metadata': {'process': 'Browser.exe', 'host': 'www.bilibili.com'}},
            {'id': 'b', 'rule': 'Match', 'rulePayload': '', 'chains': [],
             'metadata': {'process': 'Browser.exe', 'host': 'api.example.org'}},
            {'id': 'c', 'rule': 'Match', 'rulePayload': '', 'chains': [],
             'metadata': {'process': '', 'inboundName': 'DEFAULT-MIXED', 'destinationIP': '192.0.2.7'}},
        ]
        t.update(conns, NodeIndex(), now=1)
        return t

    def test_rows_carry_rules_hosts_procs(self):
        t = self._tracker()
        both = {r['name']: r for r in t.rows(flows.MODE_BOTH)}
        r = both['Browser.exe  ·  www.bilibili.com']
        self.assertEqual(r['hosts'], ['www.bilibili.com'])
        self.assertEqual(r['procs'], ['Browser.exe'])
        self.assertEqual(flows.hit_rules(self.RULES, r['rule_keys']), [27])
        proc = {r['name']: r for r in t.rows(flows.MODE_PROCESS)}['Browser.exe']
        self.assertEqual(sorted(proc['hosts']), ['api.example.org', 'www.bilibili.com'])
        self.assertEqual(flows.hit_rules(self.RULES, proc['rule_keys']), [27, 79])

    def test_placeholders_not_copyable(self):
        t = self._tracker()
        r = [x for x in t.rows(flows.MODE_BOTH) if x['procs'] == ['（未知程序）']][0]
        self.assertEqual(flows.real_process(r['procs'][0]), '')
        self.assertEqual(flows.real_host(r['hosts'][0]), '')
        self.assertNotIn('192.0.2.7', r['name'])
        self.assertEqual(flows.real_host('a.example.com'), 'a.example.com')
        self.assertEqual(flows.real_process('AppA.exe'), 'AppA.exe')


if __name__ == '__main__':
    unittest.main()
