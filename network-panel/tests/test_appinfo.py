"""实时流向的程序显示名（appinfo）：和任务管理器一样的叫法，辅助程序显示启动它的软件。

用假的进程表，不依赖这台电脑上正在运行什么。
"""
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import appinfo, flows  # noqa: E402
from netpanel.nodes import NodeIndex  # noqa: E402

CHAT = r'F:\Chat\Chat.exe'
HELPER = r'C:\Users\u\AppData\Roaming\Chat\runtime\WeChatAppEx.exe'
WV = r'C:\Program Files (x86)\Microsoft\EdgeWebView\Application\1.0\msedgewebview2.exe'
GAME = r'D:\Game\GameViewer.exe'
STORE = r'C:\Program Files\WindowsApps\Store\WinStore.App.exe'
PY = r'D:\Python\python.exe'
DESCS = {CHAT: 'Weixin', GAME: 'GameViewer', WV: 'Microsoft Edge WebView2', PY: 'Python'}

# pid: (父 pid, 程序名, 路径, 启动时刻)
PROCS = {
    4: (0, 'explorer.exe', r'C:\Windows\explorer.exe', 1),
    10: (4, 'Chat.exe', CHAT, 10),
    11: (10, 'WeChatAppEx.exe', HELPER, 11),
    12: (11, 'WeChatAppEx.exe', HELPER, 12),          # 辅助程序再启动辅助程序：一直往上找
    20: (4, 'bash.exe', r'C:\Git\bash.exe', 20),
    21: (20, 'GameViewer.exe', GAME, 21),
    22: (21, 'msedgewebview2.exe', WV, 22),
    30: (20, 'python.exe', PY, 30),
}


def table(procs):
    return {pid: (pp, name) for pid, (pp, name, _, _) in procs.items()}


def info_of(procs):
    return lambda pid: (procs[pid][2], procs[pid][3]) if pid in procs else None


def host(path, procs=PROCS):
    return appinfo.find_host(path, table(procs), info_of(procs))


class TestFindHost(unittest.TestCase):
    def test_helper_shows_launcher(self):
        self.assertEqual(host(HELPER), CHAT)
        self.assertEqual(host(WV), GAME)

    def test_stop_at_shell(self):
        # 辅助程序直接由壳启动：不往上算
        procs = dict(PROCS)
        procs[22] = (20, 'msedgewebview2.exe', WV, 22)
        self.assertEqual(host(WV, procs), '')

    def test_ambiguous(self):
        # 同一个辅助程序被两个软件启动：分不清，不给
        procs = dict(PROCS)
        procs[40] = (4, 'WinStore.App.exe', STORE, 40)
        procs[41] = (40, 'msedgewebview2.exe', WV, 41)
        self.assertEqual(host(WV, procs), '')

    def test_same_launcher_many_instances(self):
        procs = dict(PROCS)
        procs[23] = (21, 'msedgewebview2.exe', WV, 23)
        self.assertEqual(host(WV, procs), GAME)

    def test_parent_pid_reused(self):
        # 原来的父进程退出了，编号被一个更晚启动的程序占了：不能认它
        procs = dict(PROCS)
        procs[10] = (4, 'Chat.exe', CHAT, 50)
        procs[11] = (10, 'WeChatAppEx.exe', HELPER, 11)
        procs.pop(12)
        self.assertEqual(host(HELPER, procs), '')

    def test_other_path_not_counted(self):
        # 同名但路径不同的程序不算
        self.assertEqual(host(HELPER.replace('runtime', 'other')), '')


class TestLabel(unittest.TestCase):
    def label(self, process, path):
        return appinfo.label_for(process, path, lambda p: DESCS.get(p, ''), lambda p: host(p))

    def test_file_description(self):
        self.assertEqual(self.label('python.exe', PY), ('Python', PY, ''))

    def test_no_description(self):
        self.assertEqual(self.label('Tool.exe', r'D:\x\Tool.exe'), ('Tool', r'D:\x\Tool.exe', ''))

    def test_helper(self):
        self.assertEqual(self.label('WeChatAppEx.exe', HELPER), ('Weixin', CHAT, 'WeChatAppEx.exe'))

    def test_helper_unknown_launcher(self):
        procs = dict(PROCS)
        procs[40] = (4, 'WinStore.App.exe', STORE, 40)
        procs[41] = (40, 'msedgewebview2.exe', WV, 41)
        got = appinfo.label_for('msedgewebview2.exe', WV, lambda p: DESCS.get(p, ''), lambda p: host(p, procs))
        self.assertEqual(got, ('Microsoft Edge WebView2', WV, ''))

    def test_not_helper_not_walked(self):
        # python.exe 不在辅助程序名单里：即使由别的软件启动，也显示它自己
        procs = dict(PROCS)
        procs[30] = (21, 'python.exe', PY, 30)
        got = appinfo.label_for('python.exe', PY, lambda p: DESCS.get(p, ''), lambda p: host(p, procs))
        self.assertEqual(got[0], 'Python')

    def test_no_path(self):
        self.assertEqual(self.label('Doubao.exe', ''), ('Doubao', '', ''))
        self.assertEqual(self.label('（专用端口 7890）', ''), ('（专用端口 7890）', '', ''))


class TestAppNamesCache(unittest.TestCase):
    def test_snapshot_reused_then_refreshed(self):
        calls, now = [], [0.0]

        def snap():
            calls.append(now[0])
            return table(PROCS)
        a = appinfo.AppNames(snapshot=snap, proc_info=info_of(PROCS), desc=lambda p: DESCS.get(p, ''),
                             clock=lambda: now[0])
        self.assertEqual(a.lookup('WeChatAppEx.exe', HELPER)[0], 'Weixin')
        now[0] = 5
        self.assertEqual(a.lookup('msedgewebview2.exe', WV)[0], 'GameViewer')
        self.assertEqual(len(calls), 1)
        now[0] = 5 + appinfo.SNAP_S + 1
        a.lookup('WeChatAppEx.exe', HELPER)
        self.assertEqual(len(calls), 2)

    def test_errors_fall_back(self):
        def boom(_):
            raise OSError('x')
        a = appinfo.AppNames(snapshot=dict, proc_info=boom, desc=boom)
        self.assertEqual(a.lookup('Tool.exe', r'D:\x\Tool.exe'), ('Tool', '', ''))


class TestTrackerNames(unittest.TestCase):
    """流向的行：程序部分显示软件名，复制 / 加规则用的仍是真实程序名。"""

    def rows(self, mode):
        def app_of(proc, path):
            return {HELPER: ('Weixin', CHAT, 'WeChatAppEx.exe'), CHAT: ('Weixin', CHAT, '')}.get(
                path, (appinfo.strip_exe(proc), path, ''))
        t = flows.FlowTracker(app_of=app_of)
        conns = [
            {'id': 'a', 'rule': 'Match', 'rulePayload': '', 'chains': [],
             'metadata': {'process': 'WeChatAppEx.exe', 'processPath': HELPER, 'host': 'badjs.example.com'}},
            {'id': 'b', 'rule': 'Match', 'rulePayload': '', 'chains': [],
             'metadata': {'process': 'Chat.exe', 'processPath': CHAT, 'host': 'badjs.example.com'}},
            {'id': 'c', 'rule': 'Match', 'rulePayload': '', 'chains': [],
             'metadata': {'process': '', 'inboundName': 'DEFAULT-MIXED', 'destinationIP': '192.0.2.7'}},
        ]
        t.update(conns, NodeIndex(), now=1)
        return {r['name']: r for r in t.rows(mode)}

    def test_both(self):
        rows = self.rows(flows.MODE_BOTH)
        r = rows['Weixin  ·  badjs.example.com']
        self.assertEqual(r['procs'], ['WeChatAppEx.exe', 'Chat.exe'])
        self.assertEqual(r['vias'], ['WeChatAppEx.exe'])
        self.assertEqual(r['icon'], CHAT)
        self.assertIn('（未知程序）  ·  （IP 地址，已隐藏）', rows)

    def test_host_mode_no_icon(self):
        rows = self.rows(flows.MODE_HOST)
        self.assertEqual(rows['badjs.example.com']['icon'], '')

    def test_app_of_error_falls_back(self):
        def bad(proc, path):
            raise RuntimeError('x')
        t = flows.FlowTracker(app_of=bad)
        t.update([{'id': 'a', 'rule': '', 'chains': [], 'metadata': {'process': 'Tool.exe', 'host': 'a.com'}}],
                 NodeIndex(), now=1)
        self.assertEqual(t.rows(flows.MODE_PROCESS)[0]['name'], 'Tool.exe')


if __name__ == '__main__':
    unittest.main()
