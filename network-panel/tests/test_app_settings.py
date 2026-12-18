"""面板设置的读写：默认值、坏文件、不合法的值。"""
import pathlib
import sys
import tempfile
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from netpanel import app_settings as S  # noqa: E402


class TestSettings(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.f = pathlib.Path(self.tmp.name) / 'sub' / 'settings.json'

    def tearDown(self):
        self.tmp.cleanup()

    def test_defaults(self):
        self.assertEqual(S.load(self.f), S.DEFAULTS)
        self.assertEqual(S.load(self.f)['close_action'], S.CLOSE_EXIT)

    def test_roundtrip(self):
        S.update(self.f, close_action=S.CLOSE_TRAY)
        S.update(self.f, tray_tip_shown=True)
        self.assertEqual(S.load(self.f), {'close_action': S.CLOSE_TRAY, 'tray_tip_shown': True})

    def test_bad_file_and_values(self):
        self.f.parent.mkdir(parents=True)
        self.f.write_text('坏的', encoding='utf-8')
        self.assertEqual(S.load(self.f), S.DEFAULTS)
        self.f.write_text('{"close_action": "explode", "tray_tip_shown": "yes", "x": 1}', encoding='utf-8')
        self.assertEqual(S.load(self.f), S.DEFAULTS)
        self.f.write_text('[1, 2]', encoding='utf-8')
        self.assertEqual(S.load(self.f), S.DEFAULTS)

    def test_reject_bad_update(self):
        with self.assertRaises(ValueError):
            S.update(self.f, close_action='minimize')
        with self.assertRaises(ValueError):
            S.update(self.f, unknown=1)
        self.assertFalse(self.f.exists())


if __name__ == '__main__':
    unittest.main()
