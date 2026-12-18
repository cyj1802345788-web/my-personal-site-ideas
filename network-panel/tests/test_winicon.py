"""程序图标：直接读文件里的图标，不加载资源管理器插件。"""
import os
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from PySide6.QtWidgets import QApplication  # noqa: E402

from netpanel import winicon  # noqa: E402

app = QApplication.instance() or QApplication([])
WIN = os.environ.get('SystemRoot', r'C:\Windows')


@unittest.skipUnless(sys.platform == 'win32', '只在 Windows 上有意义')
class TestFileIcon(unittest.TestCase):
    def test_empty_path(self):
        self.assertTrue(winicon.file_icon('').isNull())
        self.assertTrue(winicon.file_icon(None).isNull())

    def test_exe_has_icon(self):
        ic = winicon.file_icon(os.path.join(WIN, 'explorer.exe'))
        self.assertFalse(ic.isNull())
        self.assertFalse(ic.pixmap(16).isNull())

    def test_missing_or_no_icon_uses_fallback(self):
        for p in (os.path.join(WIN, 'no-such-program-xyz.exe'), os.path.join(WIN, 'win.ini')):
            self.assertFalse(winicon.file_icon(p).isNull(), p)

    def test_extract_bad_index(self):
        self.assertEqual(winicon._extract(os.path.join(WIN, 'explorer.exe'), 9999), (None, None))


if __name__ == '__main__':
    unittest.main()
