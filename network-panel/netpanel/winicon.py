"""直接从 exe / dll 文件里读图标，不经过资源管理器。

不用 QFileIconProvider 的原因：它走资源管理器的取图标流程，可能把第三方外壳扩展加载进面板，
长期运行容易引起句柄和内存增长。ExtractIconExW 只读取文件里的图标资源，不加载外壳扩展。
"""
import ctypes
import os
import sys

from PySide6.QtGui import QIcon, QImage, QPixmap

# 读不到图标时用的通用程序图标（imageres.dll 里的“应用程序”图标）
FALLBACK = (os.path.join(os.environ.get('SystemRoot', r'C:\Windows'), 'System32', 'imageres.dll'), 11)

if sys.platform == 'win32':
    from ctypes import wintypes as _W
    _shell32 = ctypes.WinDLL('shell32')
    _user32 = ctypes.WinDLL('user32')
    _shell32.ExtractIconExW.restype = ctypes.c_uint
    _shell32.ExtractIconExW.argtypes = [_W.LPCWSTR, ctypes.c_int, ctypes.POINTER(_W.HICON),
                                        ctypes.POINTER(_W.HICON), ctypes.c_uint]
    _user32.DestroyIcon.argtypes = [_W.HICON]


def _extract(path, index=0):
    """文件里第 index 个图标的 (大, 小) 两种尺寸，转成 QPixmap；没有就是 None。图标句柄用完即释放。"""
    if sys.platform != 'win32' or not path or not os.path.isfile(path):
        return None, None
    big, small = _W.HICON(), _W.HICON()
    try:
        n = _shell32.ExtractIconExW(path, index, ctypes.byref(big), ctypes.byref(small), 1)
    except OSError:
        return None, None
    out = []
    for h in (big, small):
        pm = None
        if n and h.value:
            img = QImage.fromHICON(h.value)
            if not img.isNull():
                pm = QPixmap.fromImage(img)
            _user32.DestroyIcon(h)
        out.append(pm)
    return tuple(out)


def file_icon(path):
    """程序文件的图标；文件没有图标或读不到时用通用程序图标，路径为空时返回空图标。"""
    if not path:
        return QIcon()
    pms = [p for p in _extract(path) if p is not None]
    if not pms:
        pms = [p for p in _extract(*FALLBACK) if p is not None]
    icon = QIcon()
    for p in pms:
        icon.addPixmap(p)
    return icon
