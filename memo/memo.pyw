# -*- coding: utf-8 -*-
"""桌面备忘录启动入口。双击即可运行；会自动使用本目录下 .venv 里的 Python。
加上 --demo 参数是演示模式：用虚构数据，不碰正式的 tasks.json。"""
import subprocess
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
VENV_PYTHONW = HERE / ".venv" / "Scripts" / "pythonw.exe"

try:
    import PySide6  # noqa: F401
except ImportError:
    # 用系统 Python 双击打开时，转交给项目自带的运行环境
    if VENV_PYTHONW.exists() and Path(sys.executable).resolve() != VENV_PYTHONW.resolve():
        subprocess.Popen([str(VENV_PYTHONW), str(Path(__file__).resolve()), *sys.argv[1:]],
                         cwd=str(HERE))
        sys.exit(0)
    raise

sys.path.insert(0, str(HERE))
from deskmemo.app import main  # noqa: E402

main()
