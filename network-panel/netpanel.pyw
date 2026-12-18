"""网络分流面板启动入口。

运行：
- 正式模式：python netpanel.pyw（或 pythonw netpanel.pyw）
- 演示模式：python netpanel.pyw --demo
- 无界面自检：QT_QPA_PLATFORM=offscreen python netpanel.pyw --demo --selftest
- 指定配置：python netpanel.pyw --config path/to/netpanel_config.json

单实例：正式模式启动时登记本机命名管道（名由配置的 instance_name 决定，默认 netpanel）；
若已有实例在运行，则唤醒该窗口并退出。
"""
import argparse
import ctypes
import pathlib
import sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))

from PySide6.QtGui import QIcon  # noqa: E402
from PySide6.QtNetwork import QLocalServer, QLocalSocket  # noqa: E402
from PySide6.QtWidgets import QApplication  # noqa: E402

from netpanel import config, demo  # noqa: E402
from netpanel.ui import MainWindow, main  # noqa: E402

ICON = pathlib.Path(__file__).resolve().parent / 'assets' / 'flame.ico'


def _set_app_id(app_id):
    """让 Windows 任务栏把面板识别为独立应用，使用面板图标。"""
    try:
        ctypes.windll.shell32.SetCurrentProcessExplicitAppUserModelID(app_id)
    except Exception:
        pass


def _allow_foreground():
    try:
        ctypes.windll.user32.AllowSetForegroundWindow(-1)
    except Exception:
        pass


def _ask_running_to_show(instance_name):
    s = QLocalSocket()
    s.connectToServer(instance_name)
    if not s.waitForConnected(300):
        return False
    _allow_foreground()
    s.write(b'show')
    s.flush()
    s.waitForBytesWritten(300)
    s.disconnectFromServer()
    return True


def _bring_to_front():
    for w in QApplication.topLevelWidgets():
        if isinstance(w, MainWindow):
            w.show_from_tray()


def _serve(server):
    def check(sock):
        if b'show' in bytes(sock.readAll()):
            _bring_to_front()

    def on_new():
        while server.hasPendingConnections():
            sock = server.nextPendingConnection()
            sock.readyRead.connect(lambda s=sock: check(s))
            sock.disconnected.connect(lambda s=sock: (check(s), s.deleteLater()))
            check(sock)
    server.newConnection.connect(on_new)


def _parse_args(argv):
    p = argparse.ArgumentParser(description='网络分流面板')
    p.add_argument('--demo', action='store_true', help='演示模式（使用内置虚构数据，不连 Clash）')
    p.add_argument('--selftest', action='store_true', help='构建窗口并填充数据后立即退出（自检用）')
    p.add_argument('--config', default='', help='指定方案配置文件路径')
    return p.parse_known_args(argv)[0]


if __name__ == '__main__':
    args = _parse_args(sys.argv[1:])
    if args.demo:
        demo.activate_demo_config()
    elif args.config:
        config.load(args.config)
    else:
        config.load()

    cfg = config.current()
    _set_app_id(cfg.app_id)
    app = QApplication.instance() or QApplication(sys.argv)
    if ICON.exists():
        app.setWindowIcon(QIcon(str(ICON)))

    server = None
    if not args.demo and not args.selftest:
        if _ask_running_to_show(cfg.instance_name):
            sys.exit(0)
        server = QLocalServer()
        server.setSocketOptions(QLocalServer.SocketOption.UserAccessOption)
        if server.listen(cfg.instance_name):
            _serve(server)

    sys.exit(main(demo_mode=args.demo, selftest=args.selftest))
