"""最近修改：从面板备份比出改过的规则、换节点记录。只用临时目录里的假数据。"""
import datetime
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import bjtime, recent, rules_write as W  # noqa: E402

UTC = datetime.timezone.utc
NOW = datetime.datetime(2026, 12, 15, 12, 0, tzinfo=UTC)


def rt(rules):
    return 'mode: rule\nrules:\n' + ''.join(f"  - '{r}'\n" for r in rules)


class TestRecent(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = pathlib.Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def backup(self, stamp, before, after, ops=None):
        d = self.dir / ('netpanel-' + stamp)
        d.mkdir()
        (d / 'runtime-before.yaml').write_text(rt(before), encoding='utf-8')
        (d / 'runtime-candidate.yaml').write_text(rt(after), encoding='utf-8')
        if ops is not None:
            (d / 'plan.json').write_text(json.dumps({'ops': ops}, ensure_ascii=False), encoding='utf-8')

    def test_from_backups(self):
        base = ['DOMAIN-SUFFIX,a.com,DIRECT', 'MATCH,DIRECT']
        self.backup('20261205T000000Z', base, ['DOMAIN-SUFFIX,old.com,DIRECT'] + base)
        self.backup('20261212T000000Z', base, ['DOMAIN-SUFFIX,new.com,Default'] + base)
        self.backup('20261215T010000Z', base, ['DOMAIN-SUFFIX,a.com,Store-JP', 'MATCH,DIRECT'])
        self.backup('20261215T020000Z', base, ['DOMAIN-SUFFIX,a.com,Store-JP', 'MATCH,DIRECT'])
        (self.dir / 'other-backup-20261214T000000Z').mkdir()
        (self.dir / 'netpanel-20261215T030000Z').mkdir()
        got = recent.from_backups(self.dir, now=NOW)
        self.assertEqual(set(got), {'DOMAIN-SUFFIX,new.com,Default', 'DOMAIN-SUFFIX,a.com,Store-JP'})
        self.assertEqual(got['DOMAIN-SUFFIX,a.com,Store-JP'], datetime.datetime(2026, 12, 15, 2, 0, tzinfo=UTC))
        self.assertEqual(recent.from_backups(self.dir / 'none', now=NOW), {})

    def test_choices_and_mark(self):
        f = self.dir / 'data' / 'recent_choices.json'
        recent.record_choice('选-x', 'TW-1', path=f, now=NOW - datetime.timedelta(days=9))
        recent.record_choice('选-y', 'JP-1', path=f, now=NOW - datetime.timedelta(days=1))
        recent.record_choice('选-y', 'JP-2', path=f, now=NOW - datetime.timedelta(hours=1))
        by_group = recent.from_choices(path=f, now=NOW)
        self.assertEqual(by_group, {'选-y': NOW - datetime.timedelta(hours=1)})
        rules = [{'text': 'DOMAIN-SUFFIX,a.com,Store-JP', 'target': 'Store-JP'},
                 {'text': 'DOMAIN-SUFFIX,b.com,选-y', 'target': '选-y'},
                 {'text': 'DOMAIN-SUFFIX,c.com,选-x', 'target': '选-x'},
                 {'text': 'MATCH,DIRECT', 'target': 'DIRECT'}]
        t = NOW - datetime.timedelta(days=2)
        recent.mark(rules, {'DOMAIN-SUFFIX,a.com,Store-JP': t}, by_group)
        self.assertEqual([r['recent'] for r in rules], [t, NOW - datetime.timedelta(hours=1), None, None])

    def test_choices_file_broken(self):
        f = self.dir / 'recent_choices.json'
        f.write_text('not json', encoding='utf-8')
        self.assertEqual(recent.from_choices(path=f, now=NOW), {})
        recent.record_choice('选-z', 'N', path=f, now=NOW)
        self.assertEqual(list(recent.from_choices(path=f, now=NOW)), ['选-z'])

    def test_mark_undo(self):
        f = self.dir / 'recent_choices.json'
        base = ['DOMAIN-SUFFIX,a.com,选-a', 'DOMAIN-SUFFIX,b.com,DIRECT', 'MATCH,DIRECT']
        self.backup('20261125T000000Z', base[1:], base,
                    [{'kind': 'add_group', 'name': '选-a', 'node': 'TW-1'},
                     {'kind': 'add', 'rule': 'DOMAIN-SUFFIX,a.com,选-a'}])
        recent.record_choice('选-a', 'TW-2', path=f, now=NOW - datetime.timedelta(days=5))
        now_rules = ['DOMAIN-SUFFIX,a.com,Fixed', 'DOMAIN-SUFFIX,b.com,Store-JP',
                     'DOMAIN-SUFFIX,c.com,DIRECT', 'MATCH,DIRECT']
        self.backup('20261213T000000Z', base, now_rules,
                    [{'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,a.com,选-a', 'target': 'Fixed'},
                     {'kind': 'delete_group', 'name': '选-a'},
                     {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,b.com,DIRECT', 'target': 'Store-JP'},
                     {'kind': 'add', 'rule': 'DOMAIN-SUFFIX,c.com,DIRECT'}])
        self.backup('20261214T000000Z', now_rules, ['DOMAIN-SUFFIX,d.com,DIRECT'] + now_rules)
        recent.record_choice('选-e', 'JP-2', path=f, now=NOW - datetime.timedelta(hours=2), prev='JP-1')
        recent.record_choice('选-f', 'US-1', path=f, now=NOW - datetime.timedelta(days=3))
        recent.record_choice('选-f', 'US-2', path=f, now=NOW - datetime.timedelta(hours=1))
        texts = ['DOMAIN-SUFFIX,a.com,Fixed', 'DOMAIN-SUFFIX,b.com,Store-JP', 'DOMAIN-SUFFIX,c.com,DIRECT',
                 'DOMAIN-SUFFIX,d.com,DIRECT', 'DOMAIN-SUFFIX,e.com,选-e', 'DOMAIN-SUFFIX,f.com,选-f', 'MATCH,DIRECT']
        rules = [{'text': t, 'target': t.rsplit(',', 1)[-1]} for t in texts]
        recent.mark(rules, recent.from_backups(self.dir, now=NOW), recent.from_choices(path=f, now=NOW))
        recent.mark_undo(rules, self.dir, choices_path=f, now=NOW)
        u = {r['text'].split(',')[1] if ',' in r['text'] else r['text']: r['undo'] for r in rules}
        self.assertEqual((u['a.com']['kind'], u['a.com']['before_target'], u['a.com']['before_node']),
                         ('edit', '选-a', 'TW-2'))
        self.assertEqual((u['b.com']['kind'], u['b.com']['before_target'], u['b.com']['before_node']),
                         ('edit', 'DIRECT', None))
        self.assertEqual(u['c.com']['kind'], 'added')
        self.assertEqual(u['d.com']['kind'], 'unknown')
        self.assertEqual((u['e.com']['kind'], u['e.com']['prev']), ('select', 'JP-1'))
        self.assertEqual((u['f.com']['kind'], u['f.com']['node'], u['f.com']['prev']), ('select', 'US-2', 'US-1'))
        self.assertIsNone(u['DIRECT'])

    def test_select_after_edit_wins(self):
        f = self.dir / 'recent_choices.json'
        before = ['DOMAIN-SUFFIX,a.com,DIRECT', 'MATCH,DIRECT']
        after = ['DOMAIN-SUFFIX,a.com,选-a', 'MATCH,DIRECT']
        self.backup('20261214T000000Z', before, after,
                    [{'kind': 'add_group', 'name': '选-a', 'node': 'TW-1'},
                     {'kind': 'set_target', 'rule': 'DOMAIN-SUFFIX,a.com,DIRECT', 'target': '选-a'}])
        recent.record_choice('选-a', 'TW-3', path=f, now=NOW - datetime.timedelta(hours=1))
        rules = [{'text': after[0], 'target': '选-a'}]
        recent.mark(rules, recent.from_backups(self.dir, now=NOW), recent.from_choices(path=f, now=NOW))
        recent.mark_undo(rules, self.dir, choices_path=f, now=NOW)
        self.assertEqual((rules[0]['undo']['kind'], rules[0]['undo']['prev']), ('select', 'TW-1'))


class TestPlanRestore(unittest.TestCase):
    RULES = ['DOMAIN-SUFFIX,a.com,选-new', 'DOMAIN-SUFFIX,b.com,Fixed', 'MATCH,DIRECT']

    def test_back_to_plain(self):
        ops = W.plan_restore(self.RULES[0], 'CN-Smart', None, self.RULES, {'选-new'}, {'选-new'})
        self.assertEqual(ops, [{'kind': 'set_target', 'rule': self.RULES[0], 'target': 'CN-Smart'},
                               {'kind': 'delete_group', 'name': '选-new'}])

    def test_back_to_deleted_group(self):
        ops = W.plan_restore(self.RULES[1], '选-b', 'TW-1', self.RULES, {'选-new'}, {'选-new'})
        self.assertEqual(ops, [{'kind': 'add_group', 'name': '选-b', 'node': 'TW-1'},
                               {'kind': 'set_target', 'rule': self.RULES[1], 'target': '选-b'}])
        self.assertIsNone(W.plan_restore(self.RULES[1], '选-b', None, self.RULES, {'选-new'}, {'选-new'}))

    def test_back_to_live_group(self):
        ops = W.plan_restore(self.RULES[1], '选-new', None, self.RULES, {'选-new'}, {'选-new'})
        self.assertEqual(ops, [{'kind': 'set_target', 'rule': self.RULES[1], 'target': '选-new'}])

    def test_same(self):
        with self.assertRaises(W.PlanError):
            W.plan_restore(self.RULES[1], 'Fixed', None, self.RULES, set(), set())


class TestUptime(unittest.TestCase):
    T0 = datetime.datetime(2026, 12, 15, 1, 30, tzinfo=UTC).timestamp()   # 北京时间 12-15 09:30

    def test_minutes(self):
        self.assertEqual(bjtime.uptime_text(self.T0, self.T0 + 35 * 60 + 20),
                         '已运行 35 分钟\n启动于 12-15 09:30（北京时间）')

    def test_hours_days(self):
        self.assertEqual(bjtime.uptime_text(self.T0, self.T0 + 26.5 * 3600).split('\n')[0],
                         '已运行 26.5 小时（1.1 天）')
        self.assertTrue(bjtime.uptime_text(self.T0, self.T0 - 5).startswith('已运行 0 分钟'))


if __name__ == '__main__':
    unittest.main()
