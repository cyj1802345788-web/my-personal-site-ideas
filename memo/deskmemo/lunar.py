# -*- coding: utf-8 -*-
"""
农历相关：给日历的悬停小框和假日角标用。
依赖 lunar_python（.venv 里安装）；没装或算不出时返回 None，日历照常能用。
以后换算法只需改这个文件。
"""
from functools import lru_cache

_solar = None        # lunar_python.Solar，第一次用到时再导入，不拖慢备忘录启动
_import_failed = False

# 法定节假日的节日当天（只标当天，不管放几天、怎么调休）
SOLAR_HOLIDAYS = {(1, 1): "元", (5, 1): "劳", (10, 1): "国"}       # 公历固定日期
SOLAR_HOLIDAY_NAMES = {(1, 1): "元旦", (5, 1): "劳动节", (10, 1): "国庆节"}  # 农历小框里显示
LUNAR_HOLIDAYS = {"春节": "春", "端午节": "端", "中秋节": "中"}     # 农历节日
JIEQI_HOLIDAYS = {"清明": "清"}                                     # 节气


def _get_solar():
    global _solar, _import_failed
    if _solar is None and not _import_failed:
        try:
            from lunar_python import Solar
            _solar = Solar
        except Exception:
            _import_failed = True
    return _solar


@lru_cache(maxsize=1024)
def _lunar(d):
    solar = _get_solar()
    if solar is None:
        return None
    try:
        return solar.fromYmd(d.year, d.month, d.day).getLunar()
    except Exception:
        return None


def lunar_info(d):
    """返回 (农历日期, 干支年·生肖, [节气和传统节日])，算不出时返回 None。"""
    lunar = _lunar(d)
    if lunar is None:
        return None
    try:
        day_text = f"农历{lunar.getMonthInChinese()}月{lunar.getDayInChinese()}"
        year_text = f"{lunar.getYearInGanZhi()}年 · {lunar.getYearShengXiao()}"
        solar_name = SOLAR_HOLIDAY_NAMES.get((d.month, d.day), "")
        extras = [x for x in [solar_name, lunar.getJieQi(), *lunar.getFestivals()] if x]
        return day_text, year_text, extras
    except Exception:
        return None


@lru_cache(maxsize=1024)
def holiday_mark(d):
    """法定节假日的节日当天返回一个字（如中秋节返回"中"），其他日子返回 None。"""
    mark = SOLAR_HOLIDAYS.get((d.month, d.day))
    if mark:
        return mark
    lunar = _lunar(d)
    if lunar is None:
        return None
    try:
        mark = JIEQI_HOLIDAYS.get(lunar.getJieQi())
        if mark:
            return mark
        for name in lunar.getFestivals():
            if name in LUNAR_HOLIDAYS:
                return LUNAR_HOLIDAYS[name]
    except Exception:
        pass
    return None
