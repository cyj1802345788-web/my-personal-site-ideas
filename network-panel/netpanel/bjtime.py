"""面板上显示的时间统一使用北京时间（UTC+8），不依赖系统时区设置。"""
import datetime
import re

BJ = datetime.timezone(datetime.timedelta(hours=8), '北京时间')
_ISO = re.compile(r'^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.\d+)?(Z|[+-]\d\d:\d\d)$')


def now(fmt='%H:%M:%S'):
    """现在的北京时间。"""
    return datetime.datetime.now(BJ).strftime(fmt)


def from_iso(text, fmt='%H:%M:%S'):
    """内核给的时间（如 2026-12-15T03:24:17.4242528-05:00）换成北京时间；认不出或是空时间返回空串。"""
    m = _ISO.match((text or '').strip())
    if not m:
        return ''
    tz = '+00:00' if m.group(2) == 'Z' else m.group(2)
    try:
        t = datetime.datetime.fromisoformat(m.group(1) + tz)
    except ValueError:
        return ''
    if t.year < 2000:       # 内核没测过时给 0001-01-01
        return ''
    return t.astimezone(BJ).strftime(fmt)


def uptime_text(start, end):
    """面板已运行多久：start / end 是 time.time() 的秒数。
    不到 1 小时写分钟；否则写小时和天，如“已运行 26.5 小时（1.1 天）”。后面带启动时刻（北京时间）。"""
    sec = max(0.0, end - start)
    started = datetime.datetime.fromtimestamp(start, BJ).strftime('%m-%d %H:%M')
    if sec < 3600:
        span = f'{int(sec // 60)} 分钟'
    else:
        span = f'{sec / 3600:.1f} 小时（{sec / 86400:.1f} 天）'
    return f'已运行 {span}\n启动于 {started}（北京时间）'
