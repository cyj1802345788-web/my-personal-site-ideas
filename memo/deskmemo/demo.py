# -*- coding: utf-8 -*-
"""
演示模式（memo.pyw --demo）：每次启动都在 demo 文件夹里重新生成一份虚构数据，
日期都相对“今天”计算，任何时候打开都能看到到期提醒、提醒总览和日历上的圆点。
正式的 tasks.json、done.log 不会被读取或改动。
"""
import json
from datetime import timedelta

TASKS = [
    "整理本周读书笔记",
    "给打印机换墨盒",
    "预约周六上午理发",
    "备份手机照片到硬盘",
]

# (相对今天的天数, 时间, 事项)；时间留空表示只按日期提醒
REMINDERS = [
    (-1, "", "交水电费"),
    (0, "09:30", "线上组会"),
    (0, "", "取快递"),
    (3, "19:00", "英语听力练习"),
    (9, "", "驾照体检截止"),
    (16, "10:00", "图书馆还书"),
    (40, "", "护照续签预约"),
]

DONE = [
    ("买牛奶和面包", -1, "20:15:08"),
    ("回复邮件", 0, "08:42:31"),
]


def prepare(folder, today):
    """生成演示数据；today 是北京时间的今天。"""
    folder.mkdir(parents=True, exist_ok=True)
    reminders = []
    for offset, tm, text in REMINDERS:
        day = today + timedelta(days=offset)
        reminders.append({"date": day.isoformat(), "time": tm, "text": text,
                          "done": False, "done_at": "",
                          # 今天早于此刻的定时提醒先当作已经弹过，演示时不会一打开就连弹几个窗
                          "notified": offset <= 0})
    done = [{"text": text, "time": f"{today + timedelta(days=d):%Y-%m-%d} {t}"} for text, d, t in DONE]
    data = {"tasks": [{"text": t} for t in TASKS], "done": done, "reminders": reminders,
            "x": None, "bottom": None, "folded": False, "fold_y": None, "alpha": 0.88}
    (folder / "tasks.json").write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
    (folder / "done.log").write_text(
        "".join(f"{d['time']}\t完成\t{d['text']}\n" for d in done), encoding="utf-8")
