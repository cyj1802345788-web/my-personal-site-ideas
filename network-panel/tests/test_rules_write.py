"""离线测试：规则改动与锁定项保护（只处理文本，不连 Clash、不读正式配置）。"""
import pathlib
import sys
import tempfile
import unittest

import yaml

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from netpanel import config, rules_write as w  # noqa: E402
from netpanel.clash_api import ClashAPI, ClashError  # noqa: E402

TEST_CFG = {
    'lines': [
        {'id': 'direct', 'name': '直连', 'display_name': '国内直连', 'role': 'direct',
         'groups': ['DIRECT', 'CN-Smart'], 'default_group': 'DIRECT'},
        {'id': 'default', 'name': '默认线路', 'display_name': '默认线路', 'role': 'subscription',
         'groups': ['Default', 'Store-JP'], 'default_group': 'Default', 'provider': 'Sub',
         'selectable': True, 'auto_choices': [{'group': 'Store-JP', 'label': '日本（自动）'},
                                              {'group': 'Default', 'label': '自动（不指定）'}]},
        {'id': 'fixed', 'name': '固定线路', 'display_name': '固定线路', 'role': 'fixed',
         'groups': ['Fixed'], 'default_group': 'Fixed'},
    ],
    'locked': {
        'label': '重点应用',
        'keywords': ['locked-app', 'locked-cli', 'locked-site.org', 'locked-api.io'],
        'processes': ['locked-app.exe', 'locked-cli.exe'],
        'process_samples': ['locked-app.exe', 'locked-cli.exe', r'C:\Tools\locked-app.exe'],
        'domains': ['locked-site.org', 'locked-api.io'],
        'required_group': 'Fixed',
    },
}

PREPEND = [
    'AND,((PROCESS-NAME,msedge.exe),(DOMAIN,docs.example.com)),Fixed',
    'AND,((PROCESS-NAME,locked-cli.exe),(NETWORK,tcp)),Fixed',
    'AND,((NETWORK,tcp),(DOMAIN-SUFFIX,googleapis.com)),Default',
    'AND,((PROCESS-NAME,WinStore.App.exe),(NETWORK,tcp)),Store-JP',
]
MAIN_RULES = [
    'PROCESS-NAME,QQ.exe,DIRECT',
    'NETWORK,udp,REJECT',
    'PROCESS-NAME,locked-app.exe,Fixed',
    'DOMAIN-SUFFIX,bilibili.com,DIRECT',
    'DOMAIN-SUFFIX,oracle.com,DIRECT',
    'DOMAIN-SUFFIX,io,DIRECT',
    'DOMAIN-KEYWORD,video,DIRECT',
    'DOMAIN-SUFFIX,locked-site.org,Fixed',
    'DOMAIN-SUFFIX,locked-api.io,Fixed',
    'DOMAIN-SUFFIX,wikipedia.org,Default',
    'MATCH,Default',
]


def make_main(eol='\n', indent=''):
    lines = ['mixed-port: 7897', 'proxies:', '- {name: A, type: direct}', 'rules:']
    lines += [indent + '- ' + r for r in MAIN_RULES]
    lines += ['proxy-groups:', '- {name: Store-JP, type: select, proxies: [A]}', '']
    return eol.join(lines)


def make_over():
    return 'prepend:\n' + ''.join('- ' + r + '\n' for r in PREPEND) + 'append: []\ndelete: []\n'


RT = PREPEND + MAIN_RULES


def idx(rule):
    return RT.index(rule)


class TestEditable(unittest.TestCase):
    def setUp(self):
        self._ctx = config.use(TEST_CFG)
        self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)

    def test_locked_and_system(self):
        for r in ('PROCESS-NAME,locked-app.exe,Fixed', 'DOMAIN-SUFFIX,locked-api.io,Fixed',
                  'AND,((PROCESS-NAME,locked-cli.exe),(NETWORK,tcp)),Fixed',
                  'NETWORK,udp,REJECT', 'MATCH,Default'):
            ed = w.editable(RT, idx(r))
            self.assertFalse(ed['target'], r)
            self.assertFalse(ed['delete'], r)

    def test_unscoped_before_process_lock(self):
        ed = w.editable(RT, idx('AND,((NETWORK,tcp),(DOMAIN-SUFFIX,googleapis.com)),Default'))
        self.assertFalse(ed['target'])

    def test_scoped_program_ok(self):
        for r in ('PROCESS-NAME,QQ.exe,DIRECT', 'AND,((PROCESS-NAME,WinStore.App.exe),(NETWORK,tcp)),Store-JP',
                  'AND,((PROCESS-NAME,msedge.exe),(DOMAIN,docs.example.com)),Fixed'):
            ed = w.editable(RT, idx(r))
            self.assertTrue(ed['target'] and ed['delete'], r)

    def test_unrelated_domain_before_domain_lock_ok(self):
        for r in ('DOMAIN-SUFFIX,oracle.com,DIRECT', 'DOMAIN-SUFFIX,bilibili.com,DIRECT'):
            ed = w.editable(RT, idx(r))
            self.assertTrue(ed['target'] and ed['delete'], r)

    def test_overlapping_domain_before_domain_lock_blocked(self):
        for r in ('DOMAIN-SUFFIX,io,DIRECT', 'DOMAIN-KEYWORD,video,DIRECT'):
            ed = w.editable(RT, idx(r))
            self.assertFalse(ed['target'], r)

    def test_after_all_locks_ok(self):
        ed = w.editable(RT, idx('DOMAIN-SUFFIX,wikipedia.org,Default'))
        self.assertTrue(ed['target'] and ed['delete'])


class TestGuard(unittest.TestCase):
    def setUp(self):
        self._ctx = config.use(TEST_CFG)
        self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)

    def test_same_ok(self):
        self.assertEqual(w.guard_static(RT, list(RT)), [])

    def test_lock_moved(self):
        new = list(RT)
        i = idx('PROCESS-NAME,locked-app.exe,Fixed')
        new.insert(0, new.pop(i))
        self.assertTrue(w.guard_static(RT, new))

    def test_insert_unscoped_before_lock(self):
        new = list(RT)
        new.insert(idx('PROCESS-NAME,locked-app.exe,Fixed'), 'DOMAIN-SUFFIX,github.com,DIRECT')
        self.assertTrue(w.guard_static(RT, new))

    def test_insert_overlap_before_domain_lock(self):
        new = list(RT)
        new.insert(idx('DOMAIN-SUFFIX,locked-site.org,Fixed'), 'DOMAIN,api.locked-site.org,DIRECT')
        self.assertTrue(w.guard_static(RT, new))


class TestNormalize(unittest.TestCase):
    def setUp(self):
        self._ctx = config.use(TEST_CFG)
        self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)

    def test_domain(self):
        self.assertEqual(w.normalize_domain('https://www.Example.com:8443/x?y=1'), 'example.com')
        self.assertEqual(w.normalize_domain(' sub.example.org '), 'sub.example.org')

    def test_domain_bad(self):
        for s in ('com', '203.0.113.7', 'api.locked-api.io', 'locked-site.org', '', 'a b.com'):
            with self.assertRaises(w.PlanError, msg=s):
                w.normalize_domain(s)

    def test_process(self):
        self.assertEqual(w.process_rule('Steam.exe', 'Store-JP'), 'PROCESS-NAME,Steam.exe,Store-JP')
        for s in ('locked-app.exe', 'locked-cli.exe', 'a,b.exe', 'x(1).exe'):
            with self.assertRaises(w.PlanError, msg=s):
                w.process_rule(s, 'DIRECT')

    def test_target(self):
        with self.assertRaises(w.PlanError):
            w.domain_rule('example.com', 'REJECT')

    def test_replace_target(self):
        self.assertEqual(w.replace_target('MATCH,Default', 'DIRECT'), 'MATCH,DIRECT')
        self.assertEqual(w.replace_target('AND,((PROCESS-NAME,a.exe),(NETWORK,tcp)),X', 'Y'),
                         'AND,((PROCESS-NAME,a.exe),(NETWORK,tcp)),Y')
        self.assertEqual(w.replace_target('IP-CIDR,203.0.113.0/24,X,no-resolve', 'Y'),
                         'IP-CIDR,203.0.113.0/24,Y,no-resolve')

    def test_shadowing(self):
        hits = w.shadowing(RT, len(RT), 'DOMAIN-SUFFIX,www.bilibili.com,Store-JP')
        self.assertEqual([t for _, t in hits], ['DOMAIN-SUFFIX,bilibili.com,DIRECT'])


class TestBuild(unittest.TestCase):
    def setUp(self):
        self._ctx = config.use(TEST_CFG)
        self._ctx.__enter__()

    def tearDown(self):
        self._ctx.__exit__(None, None, None)

    def run_build(self, ops, eol='\n'):
        return w.build(make_main(eol), make_over(), RT, ops)

    def test_full(self):
        res = self.run_build([
            {'kind': 'add', 'rule': 'DOMAIN-SUFFIX,https://www.Example.com/x,DIRECT'},
            {'kind': 'add', 'rule': 'PROCESS-NAME,Steam.exe,Store-JP'},
            {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,oracle.com,DIRECT', 'target': 'Default'},
            {'kind': 'set_target', 'rule': PREPEND[3], 'target': 'Default'},
            {'kind': 'delete', 'rule': 'PROCESS-NAME,QQ.exe,DIRECT'},
        ])
        rules = res['rules']
        self.assertNotIn('PROCESS-NAME,QQ.exe,DIRECT', rules)
        self.assertIn('DOMAIN-SUFFIX,oracle.com,Default', rules)
        self.assertIn('AND,((PROCESS-NAME,WinStore.App.exe),(NETWORK,tcp)),Default', rules)
        last_lock = rules.index('DOMAIN-SUFFIX,locked-api.io,Fixed')
        self.assertEqual(rules[last_lock + 1:last_lock + 3],
                         ['DOMAIN-SUFFIX,example.com,DIRECT', 'PROCESS-NAME,Steam.exe,Store-JP'])
        self.assertIn(w.BLOCK_START, res['main'])
        self.assertEqual(w.block_rules(res['main']),
                         ['DOMAIN-SUFFIX,example.com,DIRECT', 'PROCESS-NAME,Steam.exe,Store-JP'])
        nm = yaml.safe_load(res['main'])
        om = yaml.safe_load(make_main())
        self.assertEqual({k: v for k, v in nm.items() if k != 'rules'}, {k: v for k, v in om.items() if k != 'rules'})
        self.assertTrue(res['main_changed'] and res['over_changed'])

    def test_crlf_kept(self):
        res = self.run_build([{'kind': 'add', 'rule': 'DOMAIN-SUFFIX,example.com,DIRECT'}], eol='\r\n')
        self.assertNotIn('\n', res['main'].replace('\r\n', ''))
        self.assertFalse(res['over_changed'])

    def test_second_add_reuses_block(self):
        res = self.run_build([{'kind': 'add', 'rule': 'DOMAIN-SUFFIX,example.com,DIRECT'}])
        rt2 = res['rules']
        res2 = w.build(res['main'], make_over(), rt2, [{'kind': 'add', 'rule': 'DOMAIN-SUFFIX,example.org,DIRECT'}])
        self.assertEqual(res2['main'].count(w.BLOCK_START), 1)
        self.assertEqual(w.block_rules(res2['main']), ['DOMAIN-SUFFIX,example.com,DIRECT',
                                                       'DOMAIN-SUFFIX,example.org,DIRECT'])
        res3 = w.build(res2['main'], make_over(), res2['rules'],
                       [{'kind': 'delete', 'rule': 'DOMAIN-SUFFIX,example.com,DIRECT'}])
        self.assertEqual(w.block_rules(res3['main']), ['DOMAIN-SUFFIX,example.org,DIRECT'])

    def test_blocked(self):
        bad = [
            {'kind': 'set_target', 'rule': 'PROCESS-NAME,locked-app.exe,Fixed', 'target': 'DIRECT'},
            {'kind': 'delete', 'rule': 'DOMAIN-SUFFIX,locked-api.io,Fixed'},
            {'kind': 'set_target', 'rule': PREPEND[2], 'target': 'DIRECT'},
            {'kind': 'delete', 'rule': PREPEND[2]},
            {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,io,DIRECT', 'target': 'Default'},
            {'kind': 'delete', 'rule': 'NETWORK,udp,REJECT'},
            {'kind': 'add', 'rule': 'DOMAIN-SUFFIX,api.locked-api.io,DIRECT'},
            {'kind': 'add', 'rule': 'PROCESS-NAME,locked-app.exe,DIRECT'},
            {'kind': 'add', 'rule': 'DOMAIN-SUFFIX,bilibili.com,DIRECT'},
            {'kind': 'add', 'rule': 'DOMAIN,example.com,DIRECT'},
            {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,oracle.com,DIRECT', 'target': 'REJECT'},
            {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,oracle.com,DIRECT', 'target': 'DIRECT'},
            {'kind': 'delete', 'rule': 'DOMAIN-SUFFIX,nothere.com,DIRECT'},
        ]
        for op in bad:
            with self.assertRaises(w.PlanError, msg=str(op)):
                self.run_build([op])

    def test_indented_refused(self):
        with self.assertRaises(w.PlanError):
            w.build(make_main(indent='  '), make_over(), RT,
                    [{'kind': 'add', 'rule': 'DOMAIN-SUFFIX,example.com,DIRECT'}])

    def test_runtime_mismatch(self):
        with self.assertRaises(w.PlanError):
            w.build(make_main(), make_over(), RT + ['DOMAIN,x.com,DIRECT'],
                    [{'kind': 'add', 'rule': 'DOMAIN-SUFFIX,example.com,DIRECT'}])


class TestPutWhitelist(unittest.TestCase):
    def test_put(self):
        api = ClashAPI(cdir=tempfile.gettempdir())
        for path in ('/configs', '/configs?force=false', '/proxies/a/b', '/rules', '/restart'):
            with self.assertRaises(ClashError, msg=path):
                api.put(path, {})
        with self.assertRaises(ClashError):
            api._request('DELETE', '/connections')


if __name__ == '__main__':
    unittest.main()
