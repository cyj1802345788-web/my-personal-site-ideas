"""规则的简短说法（short_desc）和程序显示名（procnames）。"""
import json
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import config_read, procnames  # noqa: E402

NAMES = {'msedge.exe': 'Microsoft Edge', 'AppA.exe': 'AppA'}


def fake_label(t, payload):
    return NAMES.get(payload) or procnames.fallback(t, payload)


def sd(text, **k):
    return config_read.short_desc(text, prog_label=fake_label, **k)


class TestShortDesc(unittest.TestCase):
    def test_program_and_site(self):
        self.assertEqual(sd('AND,((PROCESS-NAME,msedge.exe),(DOMAIN-SUFFIX,Example.Org),(DST-PORT,443),'
                            '(NETWORK,TCP)),X'), 'Microsoft Edge · example.org')

    def test_or_many_sites(self):
        s = sd('AND,((PROCESS-NAME,AppA.exe),(OR,((DOMAIN-SUFFIX,a.com),(DOMAIN-KEYWORD,login),'
               '(DOMAIN,b.com)))),X')
        self.assertEqual(s, 'AppA · a.com、含“login”的网站 等 3 个')

    def test_plain_domain(self):
        self.assertEqual(sd('DOMAIN-SUFFIX,PayPal.com,X'), 'paypal.com')

    def test_program_only(self):
        self.assertEqual(sd('PROCESS-NAME,AppA.exe,X'), 'AppA')
        self.assertEqual(sd('PROCESS-NAME,unknown.exe,X'), 'unknown')

    def test_ip_hidden(self):
        s = sd('AND,((PROCESS-NAME,msedge.exe),(IP-CIDR,192.0.2.0/24)),X')
        self.assertEqual(s, 'Microsoft Edge · 部分 IP 地址')
        self.assertNotRegex(sd('IP-CIDR,192.0.2.0/24,X,no-resolve'), r'\d+\.\d+')

    def test_specials(self):
        self.assertEqual(sd('NETWORK,udp,REJECT'), 'UDP 流量')
        self.assertEqual(sd('MATCH,X'), '其余全部流量')
        self.assertEqual(sd('RULE-SET,cn-domain,X'), '规则集 cn-domain')

    def test_negated_skipped(self):
        s = sd('AND,((PROCESS-NAME,msedge.exe),(NOT,((DOMAIN,bad.com)))),X')
        self.assertEqual(s, 'Microsoft Edge')

    def test_proc_conds(self):
        c = config_read.proc_conds('AND,((PROCESS-NAME,msedge.exe),(OR,((PROCESS-PATH-REGEX,(?i)^D:\\\\QQ\\\\.*),'
                                   '(DOMAIN,a.com)))),X')
        self.assertEqual(c, [('PROCESS-NAME', 'msedge.exe'), ('PROCESS-PATH-REGEX', '(?i)^D:\\\\QQ\\\\.*')])


class TestProcNames(unittest.TestCase):
    PROCS = [
        {'name': 'msedge.exe', 'path': 'C:\\Edge\\msedge.exe', 'desc': 'Microsoft Edge'},
        {'name': 'QQEX.exe', 'path': 'D:\\QQ\\a\\QQEX.exe', 'desc': 'QQEX'},
        {'name': 'QQEX.exe', 'path': 'D:\\QQ\\b\\QQEX.exe', 'desc': 'QQEX'},
        {'name': 'QQ.exe', 'path': 'D:\\QQ\\QQ.exe', 'desc': 'QQ'},
    ]

    def test_fallback(self):
        f = procnames.fallback
        self.assertEqual(f('PROCESS-NAME', 'Weixin.exe'), 'Weixin')
        self.assertEqual(f('PROCESS-PATH', 'C:\\x\\MyApp.exe'), 'MyApp')
        self.assertEqual(f('PROCESS-NAME-REGEX', '(?i)^tool.*\\.exe$'), 'tool')
        self.assertEqual(f('PROCESS-PATH-REGEX', '(?i)^D:\\\\QQ\\\\.*'), 'QQ')
        self.assertEqual(f('PROCESS-PATH-REGEX', '(?i).*\\\\Programs\\\\Editor\\\\.*'), 'Editor')
        self.assertEqual(f('PROCESS-PATH-REGEX', '(?i).*\\\\bin\\\\.*'), '某些程序')

    def test_pick_name(self):
        p = procnames.pick_name
        self.assertEqual(p('PROCESS-NAME', 'MSEDGE.EXE', self.PROCS), 'Microsoft Edge')
        self.assertEqual(p('PROCESS-PATH-REGEX', '(?i)^D:\\\\QQ\\\\.*', self.PROCS), 'QQ')
        self.assertIsNone(p('PROCESS-NAME', 'none.exe', self.PROCS))
        self.assertIsNone(p('PROCESS-NAME-REGEX', '(bad', self.PROCS))

    def test_update_writes_file(self):
        with tempfile.TemporaryDirectory() as d:
            f = pathlib.Path(d) / 'names.json'
            conds = [('PROCESS-NAME', 'msedge.exe'), ('PROCESS-NAME', 'none.exe')]
            self.assertEqual(procnames.update(conds, self.PROCS, path=f), 1)
            self.assertEqual(json.loads(f.read_text(encoding='utf-8')),
                             {'PROCESS-NAME|msedge.exe': 'Microsoft Edge'})


if __name__ == '__main__':
    unittest.main()
