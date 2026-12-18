"""固定线路诊断报告：问题位置判断、报告内容不含 IP。只用假数据，不联网。"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from netpanel import config, demo  # noqa: E402
from netpanel.diagnose import fixed_problem, fixed_report, fixed_verdict, row  # noqa: E402


def keyed(key, r):
    r['key'] = key
    return r


def res(s1=True, full=True, exit_ok=True, exit_detail='', alt_tcp=None, alt_full=None, ssh=None,
        ssh_node='Relay-EXAMPLE', detailed=True):
    """ssh：{'svc': ok, 'listen': ok, 'tcp': ok, 'auth': ok, 'connect': ok, 'ssh': ok}，没给的项不生成。"""
    rows = [row('固定线路 第 1 段 · 本机 → Relay-EXAMPLE', s1, 180 if s1 else None,
                'TCP 握手' if s1 else 'TimeoutError: timed out', seg='fixed1')]
    if alt_tcp is not None:
        rows.append(row('固定线路 第 1 段 · 本机 → Relay-ALT', alt_tcp, None, '', seg='fixed1_alt'))
    if alt_full is not None:
        rows.append(row('对照 · 经 Relay-ALT 走全程（内核测）', alt_full, None, '', seg='fixed_alt'))
    for k, ok in (ssh or {}).items():
        seg = {'ssh': 'ssh_err', 'svc': 'relay_svc', 'listen': 'relay_svc'}.get(k, 'fixed2')
        rows.append(keyed(k, row(f'SSH 项 {k}', ok, None, 'socks 失败' if ok is False else '', seg=seg)))
    rows.append(row('固定线路全程延迟', full, 300 if full else None, '', seg='fixed_full'))
    rows.append(row('固定线路全程出口（7890 端口）', exit_ok, None,
                    exit_detail or ('出口 = 固定线路预期出口：True' if exit_ok else
                                    'SSLEOFError: [SSL: UNEXPECTED_EOF_WHILE_READING] 203.0.113.9'),
                    seg='fixed_exit'))
    return {'rows': rows, 'nodes': [], 'detailed': detailed, 'time': '2026-12-15 17:30:00',
            'fixed_node': 'Relay-EXAMPLE', 'ssh_node': ssh_node, 'fixed_kind': 'vless + Reality',
            'relay_enabled': True}


ALL_OK = {'svc': True, 'listen': True, 'tcp': True, 'auth': True, 'connect': True}


class TestVerdict(unittest.TestCase):
    def setUp(self):
        self._ctx = config.use(demo.DEMO_CONFIG)
        self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)

    def where(self, **kw):
        return fixed_verdict(res(**kw))[0] or ''

    def test_ok(self):
        self.assertFalse(fixed_problem(res()))
        self.assertEqual(self.where(), '')

    def test_seg1(self):
        self.assertTrue(fixed_problem(res(s1=False, full=False, exit_ok=False)))
        kw = dict(s1=False, full=False, exit_ok=False)
        self.assertIn('推断', self.where(detailed=False, **kw))
        self.assertIn('EXAMPLE 节点本身', self.where(alt_tcp=True, alt_full=True, **kw))
        self.assertIn('本机网络', self.where(alt_tcp=False, alt_full=False, **kw))
        self.assertIn('代理服务没在运行', self.where(ssh={'svc': False, 'listen': False}, **kw))
        self.assertIn('之间的网络', self.where(ssh=ALL_OK, **kw))

    def test_after_relay(self):
        kw = dict(full=False, exit_ok=False)
        self.assertTrue(fixed_problem(res(**kw)))
        self.assertIn('推断', self.where(detailed=False, **kw))
        self.assertIn('账号', self.where(ssh=dict(ALL_OK, auth=False, connect=False), **kw))
        self.assertIn('连不上上游代理', self.where(ssh=dict(ALL_OK, tcp=False), **kw))
        self.assertIn('连到目标网站', self.where(ssh=dict(ALL_OK, connect=False), **kw))
        self.assertIn('上游本身正常', self.where(alt_full=True, ssh={'ssh': False}, **kw))
        self.assertIn('上游，或节点本身', self.where(alt_full=False, ssh={'ssh': False}, **kw))
        self.assertIn('EXAMPLE 上的代理转发', self.where(alt_full=False, ssh=ALL_OK, **kw))
        self.assertIn('EXAMPLE 上的代理转发', self.where(alt_full=True, ssh=ALL_OK, **kw))
        self.assertIn('上游直连正常', self.where(alt_full=False, ssh=ALL_OK, ssh_node='Relay-ALT', **kw))

    def test_exit(self):
        self.assertIn('7890', self.where(exit_ok=False))
        w = self.where(exit_ok=False, exit_detail='出口 = 固定线路预期出口：False（地区 US）')
        self.assertIn('出口 IP 不对', w)
        self.assertTrue(fixed_problem(res(exit_ok=False)))

    def test_report_text(self):
        t = fixed_report(res(full=False, exit_ok=False, alt_full=True, ssh=ALL_OK))
        self.assertIn('问题位置：EXAMPLE 上的代理转发', t)
        self.assertIn('对照：经另一台 Relay-ALT 走全程是通的', t)
        self.assertIn('解释：建立加密连接时被对方中途断开', t)
        self.assertIn('[备用节点对照]', t)
        self.assertIn('vless + Reality', t)
        self.assertNotIn('203.0.113.9', t)
        t = fixed_report(res(full=False, exit_ok=False, detailed=False))
        self.assertIn('普通检测', t)
        self.assertNotIn('[备用节点对照]', t)


if __name__ == '__main__':
    unittest.main()
