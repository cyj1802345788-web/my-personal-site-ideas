"""离线测试：“选-”分组（分组覆盖文件改写）、选节点记录（choices）与两个框改动计划。

只处理文本和临时文件，不连 Clash、不读正式配置。
"""
import pathlib
import sys
import tempfile
import unittest

import yaml

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))

from netpanel import choices, config, demo, rules_write as w  # noqa: E402

RULES = [
    'PROCESS-NAME,locked-app.exe,Fixed',
    'DOMAIN-SUFFIX,example-locked.com,Fixed',
    'DOMAIN-SUFFIX,bilibili.com,DIRECT',
    'MATCH,Default',
]
MAIN_GROUPS = [
    {'name': 'Fixed', 'type': 'select', 'proxies': ['A']},
    {'name': 'Default', 'type': 'fallback', 'use': ['Sub']},
    {'name': 'Store-JP', 'type': 'fallback', 'use': ['Sub']},
]
GROUPS_TPL = '# Profile Enhancement Groups Template for Clash Verge\n\nprepend: []\n\nappend: []\n\ndelete: []\n'


def make_main(eol='\n'):
    lines = ['proxies:', '- {name: A, type: direct}', 'proxy-groups:']
    lines += ['- {name: %s, type: %s%s}' % (g['name'], g['type'],
              ', proxies: [A]' if 'proxies' in g else ', use: [Sub]') for g in MAIN_GROUPS]
    lines += ['rules:'] + ['- ' + r for r in RULES] + ['']
    return eol.join(lines)


OVER = 'prepend: []\nappend: []\ndelete: []\n'


def run(ops, gtext=GROUPS_TPL, rt_groups=None, main=None, rules=None):
    with config.use(demo.DEMO_CONFIG):
        return w.build(main or make_main(), OVER, rules or RULES, ops, gtext,
                       MAIN_GROUPS if rt_groups is None else rt_groups)


class TestGroupBuild(unittest.TestCase):
    def test_add_group_and_rule(self):
        res = run([{'kind': 'add_group', 'name': 'bilibili'},
                   {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,bilibili.com,DIRECT', 'target': '选-bilibili'}])
        self.assertTrue(res['groups_changed'])
        y = yaml.safe_load(res['groups_text'])
        with config.use(demo.DEMO_CONFIG):
            self.assertEqual(y['append'], [w.sel_group('选-bilibili')])
            self.assertEqual(res['groups'], MAIN_GROUPS + [w.sel_group('选-bilibili')])
        self.assertEqual(y['prepend'], [])
        self.assertEqual(y['delete'], [])
        self.assertIn('DOMAIN-SUFFIX,bilibili.com,选-bilibili', res['rules'])
        self.assertTrue(res['groups_text'].startswith('# Profile Enhancement'))

    def test_add_then_delete_back_to_template(self):
        r1 = run([{'kind': 'add_group', 'name': '选-a'}, {'kind': 'add_group', 'name': '选-b'},
                  {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,bilibili.com,DIRECT', 'target': '选-a'}])
        y = yaml.safe_load(r1['groups_text'])
        self.assertEqual([g['name'] for g in y['append']], ['选-a', '选-b'])
        with config.use(demo.DEMO_CONFIG):
            r2 = w.build(r1['main'], r1['over'], r1['rules'],
                         [{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,bilibili.com,选-a', 'target': 'DIRECT'},
                          {'kind': 'delete_group', 'name': '选-a'}, {'kind': 'delete_group', 'name': '选-b'}],
                         r1['groups_text'], r1['groups'])
        self.assertEqual(r2['groups_text'], GROUPS_TPL)
        self.assertEqual(r2['main'], make_main())

    def test_crlf_groups_file(self):
        res = run([{'kind': 'add_group', 'name': 'x'}], gtext=GROUPS_TPL.replace('\n', '\r\n'))
        self.assertNotIn('\n', res['groups_text'].replace('\r\n', ''))
        self.assertEqual(yaml.safe_load(res['groups_text'])['append'][0]['name'], '选-x')

    def test_delete_in_use_blocked(self):
        r1 = run([{'kind': 'add_group', 'name': 'a'},
                  {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,bilibili.com,DIRECT', 'target': '选-a'}])
        with config.use(demo.DEMO_CONFIG):
            with self.assertRaises(w.PlanError):
                w.build(r1['main'], r1['over'], r1['rules'], [{'kind': 'delete_group', 'name': '选-a'}],
                        r1['groups_text'], r1['groups'])

    def test_blocked(self):
        bad = [
            [{'kind': 'delete_group', 'name': 'Store-JP'}],
            [{'kind': 'delete_group', 'name': '选-none'}],
            [{'kind': 'add_group', 'name': 'locked-app-x'}],
            [{'kind': 'add_group', 'name': 'a,b'}],
            [{'kind': 'add_group', 'name': 'Fixed'}],
            [{'kind': 'add_group', 'name': 'a'}, {'kind': 'add_group', 'name': '选-a'}],
            [{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,bilibili.com,DIRECT', 'target': '选-none'}],
            [{'kind': 'add_group', 'name': 'a'},
             {'kind': 'set_target', 'rule': 'PROCESS-NAME,locked-app.exe,Fixed', 'target': '选-a'}],
        ]
        for ops in bad:
            with self.assertRaises(w.PlanError, msg=str(ops)):
                run(ops)

    def test_missing_members_blocked(self):
        groups = [g for g in MAIN_GROUPS if g['name'] != 'Store-JP']
        main = make_main().replace('- {name: Store-JP, type: fallback, use: [Sub]}\n', '')
        with self.assertRaises(w.PlanError):
            run([{'kind': 'add_group', 'name': 'a'}], rt_groups=groups, main=main)

    def test_runtime_groups_mismatch(self):
        with self.assertRaises(w.PlanError):
            run([{'kind': 'add_group', 'name': 'a'}], rt_groups=MAIN_GROUPS[:2])
        res = run([{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,bilibili.com,DIRECT', 'target': 'Store-JP'}],
                  rt_groups=MAIN_GROUPS[:2])
        self.assertFalse(res['groups_changed'])

    def test_name_rules(self):
        with config.use(demo.DEMO_CONFIG):
            self.assertEqual(w.sel_group_name(' steam '), '选-steam')
            self.assertEqual(w.sel_group_name('选-steam'), '选-steam')
            self.assertEqual(w.sel_group_default('DOMAIN-SUFFIX,bilibili.com,DIRECT'), '选-bilibili.com')
            self.assertEqual(w.sel_group_default('PROCESS-NAME,steam.exe,DIRECT'), '选-steam')
            for bad in ('', '选-', 'a' * 50, 'a"b', 'x[1]'):
                with self.assertRaises(w.PlanError, msg=bad):
                    w.sel_group_name(bad)


class FakeAPI:
    def __init__(self, px):
        self.px, self.calls = px, []

    def proxies(self):
        return self.px

    def select(self, g, n):
        self.calls.append((g, n))
        return 204, None


class TestChoices(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.f = pathlib.Path(self.tmp.name) / 'sub' / 'c.json'

    def tearDown(self):
        self.tmp.cleanup()

    def test_save_load_forget(self):
        self.assertEqual(choices.load(self.f), {})
        choices.save('选-a', 'JP 01', self.f)
        choices.save('选-b', 'Store-JP', self.f)
        self.assertEqual(choices.load(self.f), {'选-a': 'JP 01', '选-b': 'Store-JP'})
        choices.forget('选-a', self.f)
        self.assertEqual(choices.load(self.f), {'选-b': 'Store-JP'})
        with self.assertRaises(ValueError):
            choices.save('Fixed', 'X', self.f)

    def test_load_ignores_others(self):
        self.f.parent.mkdir(parents=True)
        self.f.write_text('{"Fixed": "X", "选-a": "Y", "选-b": 3}', encoding='utf-8')
        self.assertEqual(choices.load(self.f), {'选-a': 'Y'})
        self.f.write_text('not json', encoding='utf-8')
        self.assertEqual(choices.load(self.f), {})

    def test_restore(self):
        choices.save('选-a', 'JP 01', self.f)
        choices.save('选-b', 'Store-JP', self.f)
        choices.save('选-c', 'gone', self.f)
        choices.save('选-d', 'JP 01', self.f)
        api = FakeAPI({
            '选-a': {'type': 'Selector', 'now': 'Default', 'all': ['Default', 'JP 01']},
            '选-b': {'type': 'Selector', 'now': 'Store-JP', 'all': ['Store-JP']},
            '选-c': {'type': 'Selector', 'now': 'Default', 'all': ['Default']},
            'Fixed': {'type': 'Selector', 'now': 'A', 'all': ['A', 'B']},
        })
        self.assertEqual(choices.restore(api, self.f), [('选-a', 'JP 01')])
        self.assertEqual(api.calls, [('选-a', 'JP 01')])

    def test_choose(self):
        api = FakeAPI({
            '选-a': {'type': 'Selector', 'now': 'Default', 'all': ['Default', 'JP 01']},
            'Fixed': {'type': 'Selector', 'now': 'A', 'all': ['A', 'B']},
        })
        choices.choose(api, '选-a', 'JP 01', self.f)
        self.assertEqual(choices.load(self.f), {'选-a': 'JP 01'})
        for g, n in (('Fixed', 'B'), ('选-a', 'nope'), ('选-zz', 'JP 01')):
            with self.assertRaises(ValueError, msg=g):
                choices.choose(api, g, n, self.f)
        self.assertEqual(api.calls, [('选-a', 'JP 01')])


class TestEditPlan(unittest.TestCase):
    """修改列两个框（代理 / 节点）→ 改动。"""
    R = ['PROCESS-NAME,locked-app.exe,Fixed', 'DOMAIN-SUFFIX,a.com,DIRECT', 'DOMAIN-SUFFIX,b.com,CN-Smart',
         'DOMAIN-SUFFIX,c.com,选-c.com', 'DOMAIN-SUFFIX,d.com,选-shared', 'DOMAIN-SUFFIX,e.com,选-shared',
         'DOMAIN-SUFFIX,f.com,Default']
    SEL = {'选-c.com': 'JP 01', '选-shared': 'Store-JP'}
    TAKEN = {'Fixed', 'Default', 'Store-JP', 'CN-Smart', '选-c.com', '选-shared'}

    def plan(self, rule, proxy, node=None):
        with config.use(demo.DEMO_CONFIG):
            return w.plan_edit(rule, proxy, node, self.R, self.SEL, self.TAKEN, set(self.SEL))

    def test_line_kind(self):
        with config.use(demo.DEMO_CONFIG):
            k = w.line_kind
            self.assertEqual([k('DIRECT'), k('CN-Smart'), k('Fixed'), k('Default'),
                              k('Store-JP'), k('Custom-Line'), k('选-x'), k('REJECT'), k('Default', '系统')],
                             ['直连', '直连', '固定线路', '默认线路', '自建规则', '自建规则', '自建规则',
                              '系统', '系统'])

    def test_current_choice(self):
        with config.use(demo.DEMO_CONFIG):
            c = lambda t: w.current_choice(t, self.SEL)
            self.assertEqual(c('CN-Smart'), ('直连', None))
            self.assertEqual(c('Fixed'), ('固定线路', None))
            self.assertEqual(c('Default'), ('默认线路', 'Default'))
            self.assertEqual(c('Store-JP'), ('默认线路', 'Store-JP'))
            self.assertEqual(c('选-c.com'), ('默认线路', 'JP 01'))
            self.assertEqual(c('Custom-Line'), (None, None))

    def test_no_change(self):
        self.assertEqual(self.plan('DOMAIN-SUFFIX,b.com,CN-Smart', '直连'), ('none',))
        self.assertEqual(self.plan('DOMAIN-SUFFIX,f.com,Default', '默认线路', 'Default'), ('none',))
        self.assertEqual(self.plan('DOMAIN-SUFFIX,c.com,选-c.com', '默认线路', 'JP 01'), ('none',))

    def test_simple_targets(self):
        self.assertEqual(self.plan('DOMAIN-SUFFIX,a.com,DIRECT', '固定线路'),
                         ('ops', [{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,a.com,DIRECT', 'target': 'Fixed'}]))
        self.assertEqual(self.plan('DOMAIN-SUFFIX,a.com,DIRECT', '默认线路', 'Store-JP')[1][0]['target'], 'Store-JP')
        with self.assertRaises(w.PlanError):
            self.plan('DOMAIN-SUFFIX,a.com,DIRECT', None)

    def test_specific_node_new_group(self):
        kind, ops = self.plan('DOMAIN-SUFFIX,a.com,DIRECT', '默认线路', 'SG 02')
        self.assertEqual(ops, [{'kind': 'add_group', 'name': '选-a.com', 'node': 'SG 02'},
                               {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,a.com,DIRECT', 'target': '选-a.com'}])

    def test_own_group_switches_now(self):
        self.assertEqual(self.plan('DOMAIN-SUFFIX,c.com,选-c.com', '默认线路', 'SG 02'), ('select', '选-c.com', 'SG 02'))

    def test_shared_group_gets_own(self):
        kind, ops = self.plan('DOMAIN-SUFFIX,d.com,选-shared', '默认线路', 'SG 02')
        self.assertEqual([o['kind'] for o in ops], ['add_group', 'set_target'])

    def test_leaving_own_group_deletes_it(self):
        kind, ops = self.plan('DOMAIN-SUFFIX,c.com,选-c.com', '直连')
        self.assertEqual(ops, [{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,c.com,选-c.com', 'target': 'DIRECT'},
                               {'kind': 'delete_group', 'name': '选-c.com'}])
        self.assertEqual(w.plan_delete('DOMAIN-SUFFIX,c.com,选-c.com', self.R)[-1],
                         {'kind': 'delete_group', 'name': '选-c.com'})
        self.assertEqual(len(w.plan_delete('DOMAIN-SUFFIX,d.com,选-shared', self.R)), 1)

    def test_unique_name(self):
        with config.use(demo.DEMO_CONFIG):
            self.assertEqual(w.unique_group_name('选-c.com', self.TAKEN), '选-c.com-2')
            self.assertEqual(w.unique_group_name('选-new', self.TAKEN), '选-new')
            self.assertEqual(w.unique_group_name('选-store-jp', self.TAKEN), '选-store-jp-2')

    def test_plan_add(self):
        with config.use(demo.DEMO_CONFIG):
            text, ops = w.plan_add('domain', 'https://www.x.com/a', '默认线路', 'SG 02', self.TAKEN)
            self.assertEqual(text, 'DOMAIN-SUFFIX,x.com,选-x.com')
            self.assertEqual(ops[0], {'kind': 'add_group', 'name': '选-x.com', 'node': 'SG 02'})
            text, ops = w.plan_add('process', 'game.exe', '直连', None, self.TAKEN)
            self.assertEqual(ops, [{'kind': 'add', 'rule': 'PROCESS-NAME,game.exe,DIRECT'}])
            for args in (('process', 'locked-app.exe', '直连', None), ('domain', 'x.com', None, None)):
                with self.assertRaises(w.PlanError):
                    w.plan_add(*args, self.TAKEN)

    def test_planned_ops_build(self):
        rule = 'DOMAIN-SUFFIX,bilibili.com,DIRECT'
        with config.use(demo.DEMO_CONFIG):
            _, ops = w.plan_edit(rule, '默认线路', 'SG 02', RULES, {}, {g['name'] for g in MAIN_GROUPS})
        ops = [dict(o, **{'for': rule}) for o in ops]
        res = run(ops)
        self.assertIn('DOMAIN-SUFFIX,bilibili.com,选-bilibili.com', res['rules'])


class TestHealth(unittest.TestCase):
    def test_target_health(self):
        from netpanel.nodes import NodeIndex, target_health
        px = {'DIRECT': {'type': 'Direct', 'alive': True},
              'Relay-A': {'type': 'Vless', 'alive': True},
              'Fixed': {'type': 'Selector', 'now': 'Relay-A'},
              'Default': {'type': 'Fallback', 'now': 'SG 01'},
              'Store-JP': {'type': 'Fallback', 'now': 'JP 01'},
              'CN-Smart': {'type': 'URLTest', 'now': 'DIRECT'}}
        pv = {'Sub': {'vehicleType': 'HTTP', 'proxies': [{'name': 'SG 01', 'alive': True},
                                                         {'name': 'JP 01', 'alive': False}]}}
        idx = NodeIndex(px, pv)
        self.assertEqual(idx.order, ['SG 01', 'JP 01'])
        self.assertTrue(target_health('Default', idx))
        self.assertFalse(target_health('Store-JP', idx))
        self.assertIsNone(target_health('CN-Smart', idx))
        self.assertIsNone(target_health('REJECT', idx))
        diag = {'rows': [{'seg': 'direct', 'ok': False}, {'seg': 'direct', 'ok': True},
                         {'seg': 'fixed_full', 'ok': False}]}
        self.assertTrue(target_health('CN-Smart', idx, diag))
        self.assertFalse(target_health('Fixed', idx, diag))
        self.assertTrue(target_health('Fixed', idx))


if __name__ == '__main__':
    unittest.main()
