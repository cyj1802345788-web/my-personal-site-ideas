"""面板自己的设置（左下角齿轮）。存在 data\\settings.json，只有界面偏好，没有地址和凭据。

close_action：点窗口右上角关闭时
  'exit' 直接退出（默认，和以前一样）
  'tray' 缩到右下角托盘继续运行，右击托盘图标选“退出”才真正退出
tray_tip_shown：第一次缩到托盘时提示过一次就不再提示
"""
import json
import pathlib
import threading

FILE = pathlib.Path(__file__).resolve().parents[1] / 'data' / 'settings.json'
CLOSE_EXIT, CLOSE_TRAY = 'exit', 'tray'
DEFAULTS = {'close_action': CLOSE_EXIT, 'tray_tip_shown': False}
_CHECK = {'close_action': lambda v: v in (CLOSE_EXIT, CLOSE_TRAY),
          'tray_tip_shown': lambda v: isinstance(v, bool)}
_lock = threading.Lock()


def load(path=None):
    """读设置；文件不存在、坏了或某一项不合法时，那一项用默认值。"""
    out = dict(DEFAULTS)
    try:
        d = json.loads(pathlib.Path(path or FILE).read_text(encoding='utf-8'))
    except (OSError, ValueError):
        return out
    if isinstance(d, dict):
        for k, ok in _CHECK.items():
            if k in d and ok(d[k]):
                out[k] = d[k]
    return out


def update(path=None, **changes):
    """改几项并写回（先写临时文件再替换）；返回改后的完整设置。不认识或不合法的值直接报错。"""
    for k, v in changes.items():
        if k not in _CHECK or not _CHECK[k](v):
            raise ValueError(f'设置项不合法：{k}={v!r}')
    path = pathlib.Path(path or FILE)
    with _lock:
        d = load(path)
        d.update(changes)
        path.parent.mkdir(parents=True, exist_ok=True)
        tmp = path.with_suffix('.tmp')
        tmp.write_text(json.dumps(d, ensure_ascii=False, indent=1, sort_keys=True), encoding='utf-8')
        tmp.replace(path)
    return d
