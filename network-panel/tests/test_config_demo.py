"""配置读取与演示模式的离线测试。"""
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from netpanel import config, config_read, demo, diagnose, rules_write  # noqa: E402
from netpanel.nodes import NodeIndex  # noqa: E402


class TestConfigLoading(unittest.TestCase):
    def test_example_json_is_valid_and_loadable(self):
        example = pathlib.Path(__file__).resolve().parents[1] / 'netpanel_config.example.json'
        self.assertTrue(example.exists())
        raw = json.loads(example.read_text(encoding='utf-8'))
        cfg = config.Config(raw, loaded_from=example)
        self.assertEqual(cfg.instance_name, 'netpanel')
        self.assertEqual(cfg.mixed_port, 7897)
        self.assertEqual(cfg.fixed_port, 7890)
        self.assertEqual(cfg.direct_display, '国内直连')
        self.assertEqual(cfg.sub_display, '默认线路')
        self.assertEqual(cfg.fixed_display, '固定线路')
        self.assertIn('locked-app.exe', cfg.locked_processes)
        self.assertFalse(cfg.relay_enabled)

    def test_custom_config_file(self):
        with tempfile.TemporaryDirectory() as d:
            p = pathlib.Path(d) / 'custom.json'
            p.write_text(json.dumps({
                'app_name': '我的分流面板',
                'instance_name': 'my-netpanel',
                'active_profile': 'MyProfile',
                'ports': {'mixed': 8897, 'fixed': 8890},
                'lines': [
                    {'id': 'direct', 'name': '直连', 'display_name': '直连', 'role': 'direct',
                     'groups': ['DIRECT'], 'default_group': 'DIRECT'},
                    {'id': 'sub', 'name': '日常代理', 'display_name': '日常代理', 'role': 'subscription',
                     'groups': ['Daily', 'JP-Auto'], 'default_group': 'Daily', 'provider': 'MySub',
                     'selectable': True, 'auto_choices': [{'group': 'JP-Auto', 'label': '日本自动'},
                                                          {'group': 'Daily', 'label': '自动'}]},
                    {'id': 'fixed', 'name': '专线', 'display_name': '专线', 'role': 'fixed',
                     'groups': ['Dedicated'], 'default_group': 'Dedicated'},
                ],
                'locked': {
                    'label': '办公软件',
                    'keywords': ['workapp'],
                    'processes': ['workapp.exe'],
                    'domains': ['work.example.com'],
                    'required_group': 'Dedicated',
                },
            }, ensure_ascii=False), encoding='utf-8')
            cfg = config.Config(json.loads(p.read_text(encoding='utf-8')), loaded_from=p)
            with config.use(cfg):
                self.assertEqual(config.current().app_name, '我的分流面板')
                self.assertEqual(rules_write.proxy_choices(), ('专线', '日常代理', '直连'))
                self.assertEqual(rules_write.line_kind('Dedicated'), '专线')
                self.assertEqual(rules_write.line_kind('Daily'), '日常代理')
                self.assertEqual(rules_write.line_kind('JP-Auto'), '自建规则')
                self.assertTrue(rules_write.is_locked('PROCESS-NAME,workapp.exe,Dedicated'))
                self.assertFalse(rules_write.is_locked('DOMAIN-SUFFIX,github.com,Daily'))

    def test_no_locked_rules_allows_adding_rule(self):
        no_lock_cfg = {'locked': {'keywords': [], 'processes': [], 'domains': []}}
        main_yaml = 'rules:\n- DOMAIN-SUFFIX,bilibili.com,DIRECT\n- RULE-SET,cn-domain,CN-Smart\n- MATCH,Default\n'
        over_yaml = 'prepend: []\nappend: []\ndelete: []\n'
        rt = ['DOMAIN-SUFFIX,bilibili.com,DIRECT', 'RULE-SET,cn-domain,CN-Smart', 'MATCH,Default']
        with config.use(no_lock_cfg):
            res = rules_write.build(main_yaml, over_yaml, rt,
                                    [{'kind': 'add', 'rule': 'DOMAIN-SUFFIX,example.org,Default'}])
            self.assertIn('DOMAIN-SUFFIX,example.org,Default', res['rules'])
            self.assertLess(res['rules'].index('DOMAIN-SUFFIX,example.org,Default'),
                            res['rules'].index('RULE-SET,cn-domain,CN-Smart'))


class TestDemoMode(unittest.TestCase):
    def test_demo_api_and_rules_valid(self):
        with config.use(demo.DEMO_CONFIG):
            api = demo.DemoClashAPI()
            idx = NodeIndex(api.proxies(), api.providers())
            self.assertGreaterEqual(len(idx.sub_nodes), 5)
            self.assertIn('Relay-US', idx.fixed_nodes)
            rt = demo.build_demo_runtime()
            prof = {'name': 'Split-Demo', 'is_expected': True, 'files': {}}
            rules = config_read.rules_with_source(prof, rt, main_text=demo.DEMO_MAIN_YAML, over={})
            self.assertGreaterEqual(len(rules), 10)
            states = {r['state'] for r in rules}
            self.assertIn('锁定', states)
            self.assertIn('系统', states)
            self.assertIn('普通', states)

            # 演示数据里的 YAML 可以直接走 rules_write.build 离线试算
            res = rules_write.build(
                demo.DEMO_MAIN_YAML, demo.DEMO_OVER_YAML, rt['rules'],
                [{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,wikipedia.org,Default', 'target': 'Store-JP'}],
                demo.DEMO_GROUPS_YAML, rt['proxy-groups'],
            )
            self.assertIn('DOMAIN-SUFFIX,wikipedia.org,Store-JP', res['rules'])

    def test_demo_diag_and_report(self):
        with config.use(demo.DEMO_CONFIG):
            d = demo.demo_diag(detailed=True, fixed_broken=True)
            self.assertTrue(diagnose.fixed_problem(d))
            lines = diagnose.line_status(d)
            self.assertGreaterEqual(len(lines), 3)
            rep = diagnose.fixed_report(d)
            self.assertIn('问题位置：', rep)
            self.assertNotIn('198.51.100.', rep)

    def test_demo_sessions_use_doc_ips(self):
        for s in demo.demo_sessions():
            ip = s['ip']
            self.assertTrue(ip.startswith(('192.0.2.', '198.51.100.', '203.0.113.')), ip)


if __name__ == '__main__':
    unittest.main()
