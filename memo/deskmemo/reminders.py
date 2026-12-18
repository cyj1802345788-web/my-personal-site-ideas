# -*- coding: utf-8 -*-
"""
日期提醒的公共小工具（不依赖界面）。
提醒数据：{"id", "date": "YYYY-MM-DD", "time": "HH:MM" 或 "", "text", "done", "done_at", "notified"}
所有日期、时间都按北京时间理解。
"""
from datetime import date

WEEKDAYS = "一二三四五六日"
NO_TIME = "不设时间"


def parse_date(text):
    try:
        return date.fromisoformat(str(text))
    except (TypeError, ValueError):
        return None


def parse_time(text):
    """把用户输入的时间整理成 HH:MM。
    空白或"不设时间"返回 ""；看不懂的返回 None。
    支持 16:00、9:5、16：00（中文冒号）、1600、930、16。"""
    t = str(text or "").strip().replace("：", ":").replace(" ", "")
    if t in ("", NO_TIME):
        return ""
    if ":" in t:
        h, _, m = t.partition(":")
    elif t.isdigit() and len(t) in (3, 4):
        h, m = t[:-2], t[-2:]
    elif t.isdigit() and len(t) <= 2:
        h, m = t, "0"
    else:
        return None
    if not (h.isdigit() and m.isdigit()):
        return None
    h, m = int(h), int(m)
    if 0 <= h <= 23 and 0 <= m <= 59:
        return f"{h:02d}:{m:02d}"
    return None


def sort_key(r):
    # 同一天里：有时间的按时间先后，没设时间的排在后面
    return (r["date"], r["time"] or "24:00", r["id"])


def weekday_text(d):
    return f"周{WEEKDAYS[d.weekday()]}"


def short_date(d, today):
    """今年的只写月-日；不是今年的加两位年份，如 27-03-10。"""
    return f"{d:%m-%d}" if d.year == today.year else f"{d:%y-%m-%d}"


def remaining_text(d, today):
    n = (d - today).days
    if n == 0:
        return "今天"
    return f"{n}天后" if n > 0 else f"已过{-n}天"


def due_label(r, today):
    """到期提醒在待办列表里的前缀：[16:00]、[今天]、[已过2天]。"""
    d = parse_date(r["date"])
    if d is None:
        return ""
    if d < today:
        return f"[已过{(today - d).days}天]"
    return f"[{r['time']}]" if r["time"] else "[今天]"


def is_due(r, today):
    d = parse_date(r["date"])
    return d is not None and not r["done"] and d <= today
