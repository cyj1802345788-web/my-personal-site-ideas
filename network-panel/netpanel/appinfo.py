"""实时流向里程序的显示名：和任务管理器一样（如 msedge.exe → Microsoft Edge，WeChatAppEx.exe → Weixin）。

- 普通程序：读程序文件里的“文件说明”（任务管理器显示的就是它），没有就用“产品名称”，再没有用程序名去掉 .exe。
- 内嵌组件 / 辅助程序（HELPERS，如微信的 WeChatAppEx、内嵌网页组件 msedgewebview2）：
  它自己的名字看不出是哪个软件，就顺着“谁启动的它”往上找，显示启动它的软件。
  只对名单里的程序往上找，避免把终端或工具里启动的独立程序误显示成父进程。
  往上碰到 PowerShell、bash、资源管理器这类“壳”就停，显示它自己的名字。
- 连接数据里只有程序路径、没有进程编号：同一个辅助程序被几个软件同时启动时分不清，显示它自己的名字。

读进程列表、文件说明都用 Windows 自带的接口（几毫秒），不调 PowerShell。只在内存里，不写文件。
"""
import ctypes
import re
import sys
import threading
import time
from ctypes import wintypes

# 辅助程序（小写）：显示启动它的软件
HELPERS = {'msedgewebview2.exe', 'wechatappex.exe', 'qtwebengineprocess.exe', 'cefsharp.browsersubprocess.exe'}
# 壳和系统进程（小写）：往上找到这些就停
STOPS = {'explorer.exe', 'svchost.exe', 'services.exe', 'wininit.exe', 'winlogon.exe', 'smss.exe', 'csrss.exe',
         'system', 'sihost.exe', 'taskhostw.exe', 'runtimebroker.exe', 'dllhost.exe', 'userinit.exe',
         'cmd.exe', 'powershell.exe', 'pwsh.exe', 'conhost.exe', 'openconsole.exe', 'windowsterminal.exe',
         'bash.exe', 'sh.exe', 'wsl.exe', 'wslhost.exe'}
SNAP_S = 10          # 进程列表最多 10 秒重读一次
MAX_DEPTH = 8

_IS_WIN = sys.platform == 'win32'


def strip_exe(name):
    return re.sub(r'(?i)\.exe$', '', name or '')


def exe_of(path):
    return (path or '').replace('/', '\\').rsplit('\\', 1)[-1]


# ---------- 纯逻辑（测试用假进程表） ----------
def find_host(path, procs, info_of):
    """path 是某个辅助程序的完整路径；procs：{pid: (父 pid, 程序名)}；info_of(pid) → (路径, 启动时刻) 或 None。

    找出所有这个路径的进程，各自往上找第一个不是辅助程序的祖先；祖先是壳 / 系统进程、
    或者找不到就不算。所有进程找到的是同一个软件（按路径）才返回它的路径，否则返回 ''。
    """
    exe = exe_of(path).lower()
    hosts = set()
    for pid, (_, name) in procs.items():
        if name.lower() != exe:
            continue
        me = info_of(pid)
        if not me or me[0].lower() != path.lower():
            continue
        h = _walk_up(pid, procs, info_of)
        if h:
            hosts.add(h)
    if len(hosts) == 1:
        return hosts.pop()
    return ''


def _walk_up(pid, procs, info_of):
    cur, cur_t = pid, (info_of(pid) or ('', 0))[1]
    for _ in range(MAX_DEPTH):
        ppid = procs.get(cur, (0, ''))[0]
        if not ppid or ppid == cur or ppid not in procs:
            return ''
        name = procs[ppid][1].lower()
        info = info_of(ppid)
        # 父进程比自己晚启动：原来的父进程已经退出、编号被别的进程占了
        if not info or (cur_t and info[1] and info[1] > cur_t):
            return ''
        if name in STOPS:
            return ''
        if name not in HELPERS:
            return info[0]
        cur, cur_t = ppid, info[1]
    return ''


def label_for(process, path, desc_of, host_of):
    """一行连接的程序显示名。返回 (显示名, 取图标用的路径, 实际程序名或 '')。
    实际程序名只在显示的是启动它的软件时给出（提示里写“实际程序：…（由 … 启动）”）。"""
    if not path:
        if not process or process.startswith('（'):
            return process, '', ''
        return strip_exe(process), '', ''
    exe = exe_of(path)
    if exe.lower() in HELPERS:
        host = host_of(path)
        if host:
            return desc_of(host) or strip_exe(exe_of(host)), host, exe
    return desc_of(path) or strip_exe(exe), path, ''


# ---------- Windows 接口 ----------
if _IS_WIN:
    _k32 = ctypes.WinDLL('kernel32', use_last_error=True)
    _ver = ctypes.WinDLL('version', use_last_error=True)

    class _PE32(ctypes.Structure):
        _fields_ = [('dwSize', wintypes.DWORD), ('cntUsage', wintypes.DWORD), ('th32ProcessID', wintypes.DWORD),
                    ('th32DefaultHeapID', ctypes.c_size_t), ('th32ModuleID', wintypes.DWORD),
                    ('cntThreads', wintypes.DWORD), ('th32ParentProcessID', wintypes.DWORD),
                    ('pcPriClassBase', ctypes.c_long), ('dwFlags', wintypes.DWORD),
                    ('szExeFile', ctypes.c_wchar * 260)]

    _k32.CreateToolhelp32Snapshot.restype = wintypes.HANDLE
    _k32.CreateToolhelp32Snapshot.argtypes = [wintypes.DWORD, wintypes.DWORD]
    _k32.Process32FirstW.argtypes = [wintypes.HANDLE, ctypes.POINTER(_PE32)]
    _k32.Process32NextW.argtypes = [wintypes.HANDLE, ctypes.POINTER(_PE32)]
    _k32.OpenProcess.restype = wintypes.HANDLE
    _k32.OpenProcess.argtypes = [wintypes.DWORD, wintypes.BOOL, wintypes.DWORD]
    _k32.CloseHandle.argtypes = [wintypes.HANDLE]
    _k32.QueryFullProcessImageNameW.argtypes = [wintypes.HANDLE, wintypes.DWORD, wintypes.LPWSTR,
                                                ctypes.POINTER(wintypes.DWORD)]
    _k32.GetProcessTimes.argtypes = [wintypes.HANDLE] + [ctypes.POINTER(wintypes.FILETIME)] * 4
    _ver.GetFileVersionInfoSizeW.argtypes = [wintypes.LPCWSTR, ctypes.POINTER(wintypes.DWORD)]
    _ver.GetFileVersionInfoW.argtypes = [wintypes.LPCWSTR, wintypes.DWORD, wintypes.DWORD, ctypes.c_void_p]
    _ver.VerQueryValueW.argtypes = [ctypes.c_void_p, wintypes.LPCWSTR, ctypes.POINTER(ctypes.c_void_p),
                                    ctypes.POINTER(wintypes.UINT)]


def _snapshot():
    """{pid: (父 pid, 程序名)}；读不到返回 {}。"""
    if not _IS_WIN:
        return {}
    h = _k32.CreateToolhelp32Snapshot(0x2, 0)   # TH32CS_SNAPPROCESS
    if not h or h == wintypes.HANDLE(-1).value:
        return {}
    out = {}
    try:
        e = _PE32()
        e.dwSize = ctypes.sizeof(_PE32)
        ok = _k32.Process32FirstW(h, ctypes.byref(e))
        while ok:
            out[e.th32ProcessID] = (e.th32ParentProcessID, e.szExeFile)
            ok = _k32.Process32NextW(h, ctypes.byref(e))
    finally:
        _k32.CloseHandle(h)
    return out


def _proc_info(pid):
    """(完整路径, 启动时刻)；没权限或已退出返回 None。"""
    if not _IS_WIN:
        return None
    h = _k32.OpenProcess(0x1000, False, pid)    # PROCESS_QUERY_LIMITED_INFORMATION
    if not h:
        return None
    try:
        buf = ctypes.create_unicode_buffer(1024)
        n = wintypes.DWORD(len(buf))
        if not _k32.QueryFullProcessImageNameW(h, 0, buf, ctypes.byref(n)):
            return None
        ft = [wintypes.FILETIME() for _ in range(4)]
        created = 0
        if _k32.GetProcessTimes(h, *[ctypes.byref(f) for f in ft]):
            created = (ft[0].dwHighDateTime << 32) | ft[0].dwLowDateTime
        return buf.value, created
    finally:
        _k32.CloseHandle(h)


def file_desc(path):
    """程序文件里的“文件说明”（没有就“产品名称”）；读不到返回 ''。"""
    if not _IS_WIN or not path:
        return ''
    try:
        size = _ver.GetFileVersionInfoSizeW(path, None)
        if not size:
            return ''
        buf = ctypes.create_string_buffer(size)
        if not _ver.GetFileVersionInfoW(path, 0, size, buf):
            return ''
        p, n = ctypes.c_void_p(), wintypes.UINT()
        langs = []
        if _ver.VerQueryValueW(buf, '\\VarFileInfo\\Translation', ctypes.byref(p), ctypes.byref(n)) and n.value:
            arr = ctypes.cast(p, ctypes.POINTER(wintypes.WORD))
            langs = [(arr[i], arr[i + 1]) for i in range(0, n.value // 2, 2)]
        cps = [f'{a:04x}{b:04x}' for a, b in langs] + ['040904b0', '080404b0', '040904e4']
        for field in ('FileDescription', 'ProductName'):
            for cp in cps:
                if _ver.VerQueryValueW(buf, f'\\StringFileInfo\\{cp}\\{field}', ctypes.byref(p),
                                       ctypes.byref(n)) and n.value:
                    s = ctypes.wstring_at(p, n.value).rstrip('\x00').strip()
                    if s:
                        return s[:60]
    except (OSError, ValueError):
        return ''
    return ''


# ---------- 对外：带缓存 ----------
class AppNames:
    def __init__(self, snapshot=_snapshot, proc_info=_proc_info, desc=file_desc, clock=time.monotonic):
        self._snapshot, self._proc_info, self._desc, self._clock = snapshot, proc_info, desc, clock
        self.lock = threading.Lock()
        self.descs = {}        # 路径（小写）→ 文件说明（长期缓存）
        self.procs = {}
        self.infos = {}        # pid → (路径, 启动时刻) 或 None（这一轮进程列表内有效）
        self.hosts = {}        # 辅助程序路径（小写）→ 启动它的软件路径（这一轮内有效）
        self.snap_t = None

    def _desc_of(self, path):
        k = path.lower()
        if k not in self.descs:
            self.descs[k] = self._desc(path)
        return self.descs[k]

    def _info_of(self, pid):
        if pid not in self.infos:
            self.infos[pid] = self._proc_info(pid)
        return self.infos[pid]

    def _host_of(self, path):
        now = self._clock()
        if self.snap_t is None or now - self.snap_t > SNAP_S:
            self.procs, self.infos, self.hosts, self.snap_t = self._snapshot(), {}, {}, now
        k = path.lower()
        if k not in self.hosts:
            self.hosts[k] = find_host(path, self.procs, self._info_of)
        return self.hosts[k]

    def lookup(self, process, path):
        """(显示名, 取图标用的路径, 实际程序名或 '')，见 label_for。"""
        with self.lock:
            try:
                return label_for(process, path, self._desc_of, self._host_of)
            except (OSError, ValueError):
                return label_for(process, '', None, None)


_default = None


def lookup(process, path):
    global _default
    if _default is None:
        _default = AppNames()
    return _default.lookup(process, path)
