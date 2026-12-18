"""“更新节点”：分组测速顺序、谁换了、哪些旧连接要断开；控制接口只许断单条连接。"""
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import config, demo, refresh_nodes  # noqa: E402
from netpanel.clash_api import ClashAPI, ClashError  # noqa: E402
from netpanel.nodes import NodeIndex, node_label  # noqa: E402

A, B, C = '🇯🇵 日本 01', '🇸🇬 新加坡 05 | 2x', '🇰🇷 韩国 01 [A]'


def idx_with(sub_1x_now, sub_now, delays):
    providers = {'Sub': {'vehicleType': 'HTTP', 'proxies': [
        {'name': n, 'alive': d > 0, 'history': [{'time': '2026-12-15T03:00:00-05:00', 'delay': d}]}
        for n, d in delays.items()]}}
    proxies = {
        'DIRECT': {'type': 'Direct'},
        'Relay-1': {'type': 'Vless'},
        'Fixed': {'type': 'Selector', 'now': 'Relay-1', 'all': ['Relay-1']},
        'Sub-1x': {'type': 'Fallback', 'now': sub_1x_now, 'all': [A]},
        'Sub-Multi': {'type': 'Fallback', 'now': B, 'all': [B]},
        'Default': {'type': 'Fallback', 'now': sub_now, 'all': ['Sub-1x', 'Sub-Multi']},
        'Outer-Line': {'type': 'Fallback', 'now': 'Default', 'all': ['Default', 'Fixed']},
        'CN-Smart': {'type': 'URLTest', 'now': 'DIRECT', 'all': ['DIRECT']},
        'Store-JP': {'type': 'Fallback', 'now': C, 'all': [C]},
    }
    return NodeIndex(proxies, providers)


class TestRefreshNodes(unittest.TestCase):
    def test_levels_inner_first_and_skip_urltest(self):
        idx = idx_with(A, 'Sub-1x', {A: 100, B: 200, C: 150})
        levels = refresh_nodes.auto_levels(idx)
        self.assertEqual(levels, [['Store-JP', 'Sub-1x', 'Sub-Multi'], ['Default'], ['Outer-Line']])
        flat = [g for lv in levels for g in lv]
        self.assertNotIn('CN-Smart', flat)
        self.assertNotIn('Fixed', flat)

    def test_changes(self):
        before = idx_with(A, 'Sub-1x', {A: 0, B: 200, C: 150})
        after = idx_with(A, 'Sub-Multi', {A: 0, B: 200, C: 150})
        self.assertEqual(refresh_nodes.changes(before, after), [('Default', node_label(A), node_label(B))])
        self.assertEqual(refresh_nodes.changes(after, after), [])

    def test_stale_connections(self):
        with config.use(demo.DEMO_CONFIG):
            after = idx_with(A, 'Sub-Multi', {A: 0, B: 200, C: 0})
            conns = [
                {'id': 'old', 'chains': [A, 'Sub-1x', 'Default'], 'metadata': {'process': 'chrome.exe'}},
                {'id': 'new', 'chains': [B, 'Sub-Multi', 'Default'], 'metadata': {'process': 'chrome.exe'}},
                {'id': 'jp', 'chains': [C, 'Store-JP'], 'metadata': {'process': 'chrome.exe'}},
                {'id': 'lk', 'chains': [A, 'Sub-1x', 'Default'], 'metadata': {'process': 'locked-app.exe'}},
                {'id': 'fx', 'chains': ['Relay-1', 'Fixed'], 'metadata': {'process': 'chrome.exe'}},
                {'id': 'dir', 'chains': ['DIRECT'], 'metadata': {}},
            ]
            self.assertEqual(refresh_nodes.stale_connections(conns, after), ['old'])

    def test_summary(self):
        res = {'changes': [('Default', '日本 01', '新加坡 05 | 2x')], 'closed': 2, 'tested': 5, 'failed': []}
        s = refresh_nodes.summary(res)
        self.assertIn('Default：日本 01 → 新加坡 05 | 2x', s)
        self.assertIn('断开 2 条', s)
        self.assertIn('没有更换', refresh_nodes.summary({'changes': [], 'closed': 0, 'tested': 5, 'failed': []}))


class TestDeleteWhitelist(unittest.TestCase):
    def test_only_single_connection(self):
        api = ClashAPI(cdir=tempfile.gettempdir())
        for path in ('/connections', '/connections/', '/connections/a/b', '/proxies/x', '/configs'):
            with self.assertRaises(ClashError, msg=path):
                api._request('DELETE', path)


if __name__ == '__main__':
    unittest.main()
