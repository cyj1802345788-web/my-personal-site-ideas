"""命令行只读自检（输出已脱敏）。

运行：python -m netpanel.cli
"""
import collections
import sys

from . import config, config_read, safe
from .clash_api import ClashAPI
from .nodes import NodeIndex


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    cfg = config.current()
    prof = config_read.active_profile()
    rt = config_read.runtime_config()
    want = cfg.active_profile or '（不限）'
    print('活动配置:', prof['name'], '| 预期配置:', want, '| 匹配:', prof['is_expected'])
    print('覆盖文件:', ', '.join(f'{k}={v.name}' for k, v in prof['files'].items()))
    print('运行配置: mode', rt.get('mode'), '| tun', (rt.get('tun') or {}).get('enable'),
          '| allow-lan', rt.get('allow-lan'), '| secret 已设置', bool(rt.get('secret')))
    api = ClashAPI()
    px = api.proxies()
    idx = NodeIndex(px, api.providers())
    print(f'节点: {cfg.sub_display} {len(idx.sub_nodes)} 个, {cfg.fixed_display} {len(idx.fixed_nodes)} 个, 分组 {len(idx.groups)} 个')
    print('分组当前选择:')
    for g in config_read.group_summary(px, idx):
        fixed = f' (钉住 {g["fixed"]})' if g['fixed'] else ''
        print(f'  {g["name"]:18} {g["kind"]:4} 当前 {g["now"]}{fixed} → 最终 {g["final"]}')
    rules = config_read.rules_with_source(prof, rt)
    api_rules = api.rules()
    print('规则:', len(rules), '条（控制接口报告', len(api_rules), '条）')
    print('  按来源:', dict(collections.Counter(r['source'] for r in rules)))
    print('  按线路:', dict(collections.Counter(r['line'] for r in rules)))
    print('  按状态:', dict(collections.Counter(r['state'] for r in rules)))
    c = api.connections()
    conns = c.get('connections') or []
    print('连接:', len(conns), '条 | 内核累计 上行', c.get('uploadTotal'), '下行', c.get('downloadTotal'))


if __name__ == '__main__':
    try:
        main()
    except Exception as e:
        print('出错:', safe.redact(f'{type(e).__name__}: {e}'))
        sys.exit(1)
