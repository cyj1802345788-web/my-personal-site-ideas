"""实时流向的“延迟”列：每行节点最近一次测速；北京时间换算。"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import bjtime, flows  # noqa: E402
from netpanel.nodes import NodeIndex, node_latency  # noqa: E402

JP = '🇯🇵 日本 01 [A]'
JP_DEAD = '🇯🇵 日本 02'
JP_NEW = '🇯🇵 日本 09'


def make_idx():
    providers = {'Sub': {'vehicleType': 'HTTP', 'proxies': [
        {'name': JP, 'alive': True, 'history': [{'time': '2026-12-15T03:24:17.4242528-05:00', 'delay': 0},
                                                {'time': '2026-12-15T03:26:17.1-05:00', 'delay': 182}]},
        {'name': JP_DEAD, 'alive': False, 'history': [{'time': '2026-12-15T03:26:18-05:00', 'delay': 0}]},
        {'name': JP_NEW, 'alive': True, 'history': []},
    ]}}
    proxies = {
        'DIRECT': {'type': 'Direct', 'history': []},
        'REJECT': {'type': 'Reject', 'history': []},
        'Fixed-Node': {'type': 'Vless', 'alive': True, 'history': []},
        'Store-JP': {'type': 'Fallback', 'now': JP, 'all': [JP, JP_DEAD]},
    }
    return NodeIndex(proxies, providers)


class TestBjTime(unittest.TestCase):
    def test_from_iso(self):
        self.assertEqual(bjtime.from_iso('2026-12-15T03:24:17.4242528-05:00'), '16:24:17')
        self.assertEqual(bjtime.from_iso('2026-12-15T03:24:17Z', '%m-%d %H:%M'), '12-15 11:24')
        self.assertEqual(bjtime.from_iso('0001-01-01T00:00:00Z'), '')
        self.assertEqual(bjtime.from_iso(''), '')
        self.assertEqual(bjtime.from_iso('不是时间'), '')

    def test_now_format(self):
        self.assertRegex(bjtime.now(), r'^\d\d:\d\d:\d\d$')


class TestNodeLatency(unittest.TestCase):
    def setUp(self):
        self.idx = make_idx()

    def test_sub_last_history(self):
        self.assertEqual(node_latency(JP, self.idx), {'ms': 182, 'ok': True, 'when': '16:26:17'})

    def test_last_test_failed_is_no_network(self):
        got = node_latency(JP_DEAD, self.idx)
        self.assertIs(got['ok'], False)
        self.assertIsNone(got['ms'])

    def test_not_tested(self):
        self.assertEqual(node_latency(JP_NEW, self.idx), {'ms': None, 'ok': None, 'when': ''})
        self.assertEqual(node_latency('REJECT', self.idx)['ok'], None)
        self.assertEqual(node_latency('', self.idx)['ok'], None)

    def test_direct_from_diag(self):
        diag = {'time': '16:30:00', 'rows': [
            {'seg': 'direct', 'ok': True, 'ms': 40}, {'seg': 'direct', 'ok': True, 'ms': 60},
            {'seg': 'direct', 'ok': False, 'ms': None}]}
        self.assertEqual(node_latency('DIRECT', self.idx, diag), {'ms': 50, 'ok': True, 'when': '16:30:00'})
        bad = {'time': '16:31:00', 'rows': [{'seg': 'direct', 'ok': False, 'ms': None}]}
        self.assertIs(node_latency('DIRECT', self.idx, bad)['ok'], False)
        self.assertIsNone(node_latency('DIRECT', self.idx)['ok'])

    def test_fixed_falls_back_to_diag(self):
        diag = {'time': '16:30:00', 'fixed_node': 'Fixed-Node',
                'rows': [{'seg': 'fixed_full', 'ok': False, 'ms': None}]}
        self.assertIs(node_latency('Fixed-Node', self.idx, diag)['ok'], False)
        self.assertIsNone(node_latency('Fixed-Node', self.idx)['ok'])

    def test_flow_row_carries_raw_node(self):
        t = flows.FlowTracker()
        conns = [{'id': 'a', 'rule': 'Match', 'rulePayload': '', 'chains': [JP, 'Store-JP'],
                  'metadata': {'process': 'AppA.exe', 'host': 'a.example.com'}}]
        t.update(conns, self.idx, now=1)
        r = t.rows(flows.MODE_BOTH)[0]
        self.assertEqual(r['node_raw'], JP)
        self.assertNotEqual(r['node'], JP)
        self.assertEqual(node_latency(r['node_raw'], self.idx)['ms'], 182)


if __name__ == '__main__':
    unittest.main()
