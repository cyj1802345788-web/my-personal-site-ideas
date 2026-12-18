"""把桌面界面（含 bridge）打包成项目根目录下的 飞书互传.exe。

运行：双击项目根目录的 打包exe.bat（首次会自动安装 PyInstaller）。
说明：exe 必须放在项目根目录使用，配置、inbox、outbox、日志仍在本项目文件夹里；电脑上仍需装好 agy。
"""
import shutil
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WORK = ROOT / "build"
ICON = ROOT / "desktop" / "app.ico"


def main() -> None:
    subprocess.check_call([sys.executable, "-m", "pip", "install", "-q", "pyinstaller", "pystray", "pillow", "lark-oapi"])
    cmd = [
        sys.executable, "-m", "PyInstaller", "--noconfirm", "--clean", "--onefile", "--windowed",
        "--name", "飞书互传", "--icon", str(ICON), "--add-data", f"{ICON};.",
        "--paths", str(ROOT / "bridge"),
        *[a for m in ("main", "tasks", "agy_runner", "feishu_api") for a in ("--hidden-import", m)],
        "--distpath", str(ROOT), "--workpath", str(WORK), "--specpath", str(WORK),
        str(ROOT / "desktop" / "app.py"),
    ]
    subprocess.check_call(cmd)
    shutil.rmtree(WORK, ignore_errors=True)
    print(f"\n完成：{ROOT / '飞书互传.exe'}")
    print("双击即可运行；要让桌面快捷方式指向 exe，运行：飞书互传.exe --make-shortcut")
    print("注意：exe 和 python 方式是同一个程序，同一时间只开一个。")


if __name__ == "__main__":
    main()
