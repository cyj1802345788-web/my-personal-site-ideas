"""特定节点：网址整理、私有内核配置、Edge 参数、选端口、记录读写。不碰网络、不起进程。"""
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import edge_line as E  # noqa: E402


class TestUrl(unittest.TestCase):
    def test_add_scheme(self):
        self.assertEqual(E.normalize_url('  example.com/a?b=1 '), 'https://example.com/a?b=1')
        self.assertEqual(E.normalize_url('example.com:8080/x'), 'https://example.com:8080/x')
        self.assertEqual(E.normalize_url('localhost:3000'), 'https://localhost:3000')

    def test_keep_http(self):
        self.assertEqual(E.normalize_url('http://example.com'), 'http://example.com')
        self.assertEqual(E.normalize_url('"https://example.com/"'), 'https://example.com/')

    def test_reject(self):
        for bad in ('', '   ', 'javascript:alert(1)', 'file:///C:/x', 'mailto:a@b.c', 'ftp://example.com',
                    'hello', 'https://'):
            with self.assertRaises(ValueError, msg=bad):
                E.normalize_url(bad)

    def test_short(self):
        self.assertEqual(E.short_url('https://www.example.com/'), 'www.example.com')
        self.assertEqual(len(E.short_url('https://example.com/' + 'a' * 100, 30)), 30)


class TestKernelConfig(unittest.TestCase):
    def test_direct(self):
        c = E.kernel_config(17920)
        self.assertEqual(c['mixed-port'], 17920)
        self.assertEqual(c['bind-address'], '127.0.0.1')
        self.assertFalse(c['allow-lan'])
        self.assertFalse(c['tun']['enable'])
        self.assertEqual(c['proxies'], [])
        self.assertEqual(c['rules'], ['MATCH,DIRECT'])
        self.assertNotIn('external-controller', c)

    def test_node(self):
        nd = {'name': '日本 05 | 2x', 'type': 'trojan', 'server': 'example.invalid', 'port': 443}
        c = E.kernel_config(17921, nd)
        self.assertEqual(c['proxies'], [nd])
        self.assertEqual(c['rules'], ['MATCH,日本 05 | 2x'])

    def test_find_node(self):
        data = {'proxies': [{'name': 'A', 'type': 'trojan'}, {'name': 'B', 'type': 'anytls'}]}
        self.assertEqual(E.find_node('B', data)['type'], 'anytls')
        self.assertIsNone(E.find_node('C', data))
        self.assertIsNone(E.find_node('A', None))


class TestEdge(unittest.TestCase):
    def test_args(self):
        a = E.edge_args('msedge.exe', r'D:\p\sub', 17920, 'https://example.com')
        self.assertIn(r'--user-data-dir=D:\p\sub', a)
        self.assertIn('--proxy-server=http://127.0.0.1:17920', a)
        self.assertIn('--force-webrtc-ip-handling-policy=disable_non_proxied_udp', a)
        self.assertIn('--disable-quic', a)
        self.assertEqual(a[-1], 'https://example.com')

    def test_parse_cmdline(self):
        cl = ['msedge.exe', r'--user-data-dir=D:\p\tmp-1', '--proxy-server=http://127.0.0.1:17925', '--type=renderer']
        self.assertEqual(E.proxy_port_of(cl), 17925)
        self.assertEqual(E.profile_of(cl), r'D:\p\tmp-1')
        self.assertIsNone(E.proxy_port_of(['msedge.exe']))

    def test_paths(self):
        root = pathlib.Path(r'D:\x\profiles')
        self.assertEqual(E.profile_dir(E.line_sub(), False, root=root), root / 'sub')
        self.assertTrue(E.profile_dir(E.line_fixed(), True, '20261216', root=root).name.startswith('tmp-20261216'))
        self.assertTrue(E.under(r'd:\X\profiles\tmp-1', root))
        self.assertFalse(E.under(r'D:\x\profiles-other\a', root))
        self.assertFalse(E.under(root, root))
        self.assertTrue(E.same_path(r'D:\x\profiles\sub', 'd:/x/profiles/sub'))


class TestPort(unittest.TestCase):
    def test_pick(self):
        self.assertEqual(E.pick_port({17920}, free=lambda p: True), 17921)
        self.assertEqual(E.pick_port(set(), free=lambda p: p != 17920), 17921)
        with self.assertRaises(E.LineError):
            E.pick_port(set(), free=lambda p: False)

    def test_range_avoids_isolated(self):
        for p in (17898, 17999, 17890, 17891, 17892, 17893, 7890, 7897):
            self.assertNotIn(p, E.PORTS)


class TestMisc(unittest.TestCase):
    def test_loc(self):
        self.assertEqual(E.loc_name('tw'), '台湾')
        self.assertEqual(E.loc_name('ZZ'), 'ZZ')
        self.assertEqual(E.loc_name(None), '')

    def test_line_text(self):
        self.assertEqual(E.line_text({'line': E.line_direct()}), '--')
        self.assertIn('Fixed', E.line_text({'line': E.line_fixed()}))
        self.assertEqual(E.line_text({'line': E.line_sub(), 'node': '🇯🇵 日本 05 | 2x'}), '日本 05 2x')

    def test_sessions_roundtrip(self):
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / 'sub' / 'sessions.json'
            self.assertEqual(E.load_sessions(f), [])
            E.save_sessions([{'id': '1', 'line': E.line_fixed()}, {'x': 1}], f)
            self.assertEqual(E.load_sessions(f), [{'id': '1', 'line': E.line_fixed()}])
            f.write_text('坏的', encoding='utf-8')
            self.assertEqual(E.load_sessions(f), [])


if __name__ == '__main__':
    unittest.main()
