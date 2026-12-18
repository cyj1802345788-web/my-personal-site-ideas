"""Observe outside button presses while signs are visible; never consume input."""
import ctypes
from ctypes import wintypes

from PySide6.QtCore import QObject, Signal


BUTTON_DOWN = frozenset((0x0201, 0x0204, 0x0207, 0x020B))  # left/right/middle/X


class MouseData(ctypes.Structure):
    _fields_ = [('point', wintypes.POINT), ('mouseData', wintypes.DWORD),
                ('flags', wintypes.DWORD), ('time', wintypes.DWORD),
                ('extraInfo', ctypes.c_size_t)]


class WindowsMouseAPI:
    def __init__(self):
        self.user = ctypes.WinDLL('user32', use_last_error=True)
        self.kernel = ctypes.WinDLL('kernel32', use_last_error=True)
        self.callback_type = ctypes.WINFUNCTYPE(ctypes.c_ssize_t, ctypes.c_int,
                                               ctypes.c_size_t, ctypes.c_ssize_t)
        self.user.SetWindowsHookExW.argtypes = [ctypes.c_int, self.callback_type,
                                               wintypes.HINSTANCE, wintypes.DWORD]
        self.user.SetWindowsHookExW.restype = wintypes.HANDLE
        self.user.CallNextHookEx.argtypes = [wintypes.HANDLE, ctypes.c_int,
                                             ctypes.c_size_t, ctypes.c_ssize_t]
        self.user.CallNextHookEx.restype = ctypes.c_ssize_t
        self.user.UnhookWindowsHookEx.argtypes = [wintypes.HANDLE]
        self.user.UnhookWindowsHookEx.restype = wintypes.BOOL
        self.user.WindowFromPoint.argtypes = [wintypes.POINT]
        self.user.WindowFromPoint.restype = wintypes.HWND
        self.user.IsChild.argtypes = [wintypes.HWND, wintypes.HWND]
        self.user.IsChild.restype = wintypes.BOOL
        self.kernel.GetModuleHandleW.argtypes = [wintypes.LPCWSTR]
        self.kernel.GetModuleHandleW.restype = wintypes.HMODULE

    def install(self, callback):
        handle = self.user.SetWindowsHookExW(14, callback,
                                             self.kernel.GetModuleHandleW(None), 0)
        if not handle:
            raise ctypes.WinError(ctypes.get_last_error())
        return handle

    def remove(self, handle):
        if not self.user.UnhookWindowsHookEx(handle):
            raise ctypes.WinError(ctypes.get_last_error())

    def window_at(self, point): return self.user.WindowFromPoint(point)
    def is_child(self, parent, child): return self.user.IsChild(parent, child)
    def next_hook(self, code, message, payload):
        return self.user.CallNextHookEx(None, code, message, payload)


class OutsideClickObserver(QObject):
    outsidePressed = Signal()

    def __init__(self, parent=None, api=None):
        super().__init__(parent)
        self.api = api if api is not None else WindowsMouseAPI()
        self.handle = None
        self.window = None
        # Keep the native callback alive until after UnhookWindowsHookEx.
        self.callback = self.api.callback_type(self._dispatch)

    def start(self, window):
        self.stop()
        self.window = int(window)
        self.handle = self.api.install(self.callback)

    def stop(self):
        if self.handle is not None:
            self.api.remove(self.handle)
            self.handle = None
        self.window = None

    def _dispatch(self, code, message, payload):
        try:
            if self.handle is not None and code >= 0 and message in BUTTON_DOWN:
                point = ctypes.cast(payload, ctypes.POINTER(MouseData)).contents.point
                # Both values are native: no logical/physical pixel conversion,
                # so a second monitor or a different DPI cannot widen the hit area.
                target = self.api.window_at(point)
                if target != self.window and not self.api.is_child(self.window, target):
                    self.outsidePressed.emit()
        except Exception:
            # A lookup failure must cancel, never grant or block the mouse event.
            self.outsidePressed.emit()
        return self.api.next_hook(code, message, payload)
