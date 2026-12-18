"""批改后的问题分析：脚本算事实，agent 据此写分析文字。

1) 输出某套卷子的分析事实（grade.py 保存后会自动调用）：
    python scripts/analyze.py facts <记录.json>
2) 把 agent 写好的分析文字存进记录，并更新页面：
    python scripts/analyze.py save <记录.json> <分析.md>

分析文字格式：普通段落；"## " 开头为小标题；"- " 开头为列表项。
"""
import argparse
import json
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config" / "papers.json"
RECORDS = ROOT / "records"

BIG_CHANGE = 0.10   # 正确率变化超过 10 个百分点算明显
RUN_MIN = 4         # 连续错 4 题及以上算扎堆
GROUP = 5           # 按每 5 题一组看错题分布
GROUP_BAD = 4       # 一组 5 题错 4 题及以上要提示


def load(p):
    return json.loads(Path(p).read_text(encoding="utf-8-sig"))


def pp(x):
    return f"{x * 100:+.1f} 个百分点"


def pct(x):
    return f"{x * 100:.1f}%"


def history(rec):
    """同卷型的全部记录（按日期排序）及当前记录的位置。"""
    same = [load(f) for f in RECORDS.glob("*.json")]
    same = [r for r in same if r["paper_id"] == rec["paper_id"]]
    same.sort(key=lambda r: (r["date"], r["name"]))
    idx = next(i for i, r in enumerate(same) if r["date"] == rec["date"] and r["name"] == rec["name"])
    return same[: idx + 1]


def default_tier(paper):
    tiers = paper.get("baselines", [])
    return tiers[min(1, len(tiers) - 1)] if tiers else None


def wrong_runs(rec):
    """连续错题段（跨模块也算），返回 [(起, 止)]。"""
    wrong = {n for s in rec["sections"] for n in s["wrong"]}
    runs, start = [], None
    for n in range(1, rec["total"] + 2):
        if n in wrong and start is None:
            start = n
        elif n not in wrong and start is not None:
            if n - start >= RUN_MIN:
                runs.append((start, n - 1))
            start = None
    return runs


def section_of(rec, n):
    return next(s["name"] for s in rec["sections"] if s["range"][0] <= n <= s["range"][1])


def facts(rec, paper):
    out = []
    hist = history(rec)
    prev = hist[-2] if len(hist) > 1 else None
    past = hist[:-1]
    out.append(f"# 分析事实：{rec['date']} {rec['name']}（{rec['paper_name']}）")
    out.append(f"同卷型共 {len(hist)} 套（含本套）。总体 {rec['correct']}/{rec['total']}，{pct(rec['rate'])}，"
               f"估分 {rec['score']}/{rec['full']}（折算 {rec['scaled_score']}）")

    # 1. 与上一套、历史平均比较
    out.append("\n## 1. 与之前比较")
    if not prev:
        out.append("- 同卷型只有这一套，暂无可比较的历史数据")
    else:
        out.append(f"- 总体：上一套 {pct(prev['rate'])} → 本套 {pct(rec['rate'])}（{pp(rec['rate'] - prev['rate'])}）")
        for s in rec["sections"]:
            ps = next((x for x in prev["sections"] if x["name"] == s["name"]), None)
            avg = sum(next(x for x in r["sections"] if x["name"] == s["name"])["rate"] for r in past) / len(past)
            d = s["rate"] - ps["rate"]
            mark = "  [明显变化]" if abs(d) >= BIG_CHANGE else ""
            out.append(f"- {s['name']}：上一套 {pct(ps['rate'])}，历史平均 {pct(avg)}，本套 {pct(s['rate'])}"
                       f"（比上一套 {pp(d)}，比平均 {pp(s['rate'] - avg)}）{mark}")

    # 2. 分数档与持续薄弱
    tier = default_tier(paper)
    out.append("\n## 2. 分数档对照")
    if not tier:
        out.append("- 该卷型没有配置分数档基线")
    else:
        for b in paper["baselines"]:
            need = sum(b["sections"].values())
            gaps = [(n, v - next(s["correct"] for s in rec["sections"] if s["name"] == n))
                    for n, v in b["sections"].items()]
            miss = [f"{n} 差{g}" for n, g in gaps if g > 0]
            out.append(f"- {b['name']}（需 {need} 题，本套 {rec['correct']} 题）："
                       f"{'未达标模块：' + '、'.join(miss) if miss else '各模块全部达标'}")
        out.append(f"- 连续未达到{tier['name']}的模块（从本套往前数）：")
        any_streak = False
        for n, need in tier["sections"].items():
            k = 0
            for r in reversed(hist):
                c = next(s["correct"] for s in r["sections"] if s["name"] == n)
                if c >= need:
                    break
                k += 1
            if k:
                any_streak = True
                out.append(f"  - {n}：连续 {k} 套未达标")
        if not any_streak:
            out.append("  - 无")

        # 突破口：补哪个模块最划算
        out.append(f"- 冲{tier['name']}的突破口（差几题 × 单题分值，差得越少越容易补）：")
        rows = []
        for s in rec["sections"]:
            g = tier["sections"].get(s["name"], 0) - s["correct"]
            if g > 0:
                unit = s["full"] / s["total"]
                rows.append((g, -unit, s["name"], unit))
        for g, _, n, unit in sorted(rows):
            out.append(f"  - {n}：差 {g} 题，补齐约 +{g * unit:.1f} 分（单题约 {unit:.2f}）")
        if not rows:
            out.append("  - 已全部达标")

    # 3. 错题分布
    out.append("\n## 3. 错题分布")
    runs = wrong_runs(rec)
    if runs:
        for a, b in runs:
            secs = sorted({section_of(rec, n) for n in range(a, b + 1)})
            out.append(f"- 连续错题：{a}–{b}（{b - a + 1} 题，{'、'.join(secs)}）")
    else:
        out.append(f"- 没有连续错 {RUN_MIN} 题以上的段落")
    for s in rec["sections"]:
        lo, hi = s["range"]
        groups = []
        for g0 in range(lo, hi + 1, GROUP):
            g1 = min(g0 + GROUP - 1, hi)
            w = sum(1 for n in s["wrong"] if g0 <= n <= g1)
            groups.append((g0, g1, w))
        dist = " ".join(f"{a}-{b}:{w}" for a, b, w in groups)
        bad = [f"{a}–{b}" for a, b, w in groups if w >= GROUP_BAD]
        tail = groups[-1][2]
        note = []
        if bad:
            note.append(f"重灾区 {'、'.join(bad)}")
        if len(groups) > 1 and tail >= GROUP_BAD and all(w < tail for _, _, w in groups[:-1]):
            note.append("末尾一组错得最多，留意是否时间不够")
        out.append(f"- {s['name']} 每 {GROUP} 题错题数：{dist}{'  [' + '；'.join(note) + ']' if note else ''}")
    blanks = [n for s in rec["sections"] for n in s["blank"]]
    out.append(f"- 未作答：{'、'.join(map(str, blanks)) if blanks else '无'}")

    # 4. 改涂
    out.append("\n## 4. 改涂情况")
    erased = rec.get("erased", {})
    if not erased:
        out.append("- 没有记录擦痕")
    else:
        key, resp = rec["answer_key"], rec["responses"]
        for n_str, e in sorted(erased.items(), key=lambda x: int(x[0])):
            n = int(n_str)
            k, r = key[n - 1], resp[n - 1]
            if e == k and r != k:
                verdict = "改错了（原来的选项是对的）"
            elif r == k and e != k:
                verdict = "改对了"
            else:
                verdict = "改前改后都不对" if r != k else "—"
            out.append(f"- 第 {n} 题：擦掉 {e}，最终 {r or '未涂'}，答案 {k} → {verdict}")

    # 5. 模块细分（每个模块内部各自比较）
    out.append("\n## 5. 模块细分")
    for s in rec["sections"]:
        children = [x for x in rec["subsections"] if x["parent"] == s["name"]]
        if not children:
            continue
        out.append(f"- {s['name']}：")
        for x in children:
            avg = None
            if past:
                vals = [next((y["rate"] for y in r["subsections"] if y["name"] == x["name"]), None) for r in past]
                vals = [v for v in vals if v is not None]
                avg = sum(vals) / len(vals) if vals else None
            out.append(f"  - {x['name']}：{x['correct']}/{x['total']}（{pct(x['rate'])}）"
                       f"{'，历史平均 ' + pct(avg) if avg is not None else ''}")
        w = min(children, key=lambda x: x["rate"])
        out.append(f"  - 本模块最弱：{w['name']}")

    # 6. 用时
    out.append("\n## 6. 用时对比")
    times = rec.get("times", [])
    if not times:
        out.append("- 本套没有记录用时")
    else:
        prev_t = next((r["times"] for r in reversed(past) if r.get("times")), None)
        for t in times:
            d = t["minutes"] - t["target"]
            line = (f"- {t['name']}：用时 {t['minutes']} 分钟，目标 {t['target']} 分钟（{'超' if d > 0 else '省'} {abs(d)} 分钟）；"
                    f"每题 {t['sec_per_q']} 秒（目标 {t['target_sec_per_q']} 秒）；正确 {t['correct']}/{t['total']}（{pct(t['rate'])}）")
            pt = next((x for x in prev_t if x["name"] == t["name"]), None) if prev_t else None
            if pt:
                line += f"；上一次计时 {pt['minutes']} 分钟，{pct(pt['rate'])}"
            out.append(line)
            # 细分用时：和历史上同一细分的每题秒数比较；用时最多的和"慢且错得多"的单独标出
            subs = t.get("subs", [])
            for x in subs:
                hist = [y["sec_per_q"] for r in past for pt2 in r.get("times", [])
                        for y in pt2.get("subs", []) if y["name"] == x["name"]]
                h = f"，历史平均每题 {round(sum(hist) / len(hist))} 秒（{len(hist)} 套）" if hist else ""
                out.append(f"  - {x['name']}：{x['minutes']} 分钟，每题 {x['sec_per_q']} 秒"
                           f"（参考 {x['ref_sec_per_q']} 秒）{h}；正确 {x['correct']}/{x['total']}（{pct(x['rate'])}）")
            if subs:
                slow = [x for x in subs if x["sec_per_q"] > x["ref_sec_per_q"] and x["rate"] < t["rate"]]
                if slow:
                    out.append(f"  - 每题用时超过参考、且正确率低于本部分平均：{'、'.join(x['name'] for x in slow)}")
        used, target = sum(t["minutes"] for t in times), sum(t["target"] for t in times)
        out.append(f"- 合计：用时 {used} 分钟，目标 {target} 分钟（{'超' if used > target else '省'} {abs(used - target)} 分钟）")
        timed = {n for t in times for n in t["sections"]}
        untimed = [s["name"] for s in rec["sections"] if s["name"] not in timed]
        if untimed:
            out.append(f"- 未计时模块：{'、'.join(untimed)}（不在合计内）")
        if not prev_t:
            out.append("- 这是第一套有用时记录的卷子，暂无用时变化可比较")
        if not any(t.get("subs") for t in times):
            out.append("- 本套没有记录细分题型用时")

    if rec.get("uncertain"):
        out.append(f"\n识别存疑题号（结论涉及这些题时要说明）：{rec['uncertain']}")
    return "\n".join(out)


def find_paper(rec):
    papers = load(CONFIG)["papers"]
    return next(p for p in papers if p["id"] == rec["paper_id"])


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="批改后问题分析")
    sub = ap.add_subparsers(dest="cmd", required=True)
    f = sub.add_parser("facts")
    f.add_argument("record")
    s = sub.add_parser("save")
    s.add_argument("record")
    s.add_argument("text_file")
    args = ap.parse_args()

    rec = load(args.record)
    if args.cmd == "facts":
        print(facts(rec, find_paper(rec)))
    else:
        rec["analysis"] = Path(args.text_file).read_text(encoding="utf-8-sig").strip()
        Path(args.record).write_text(json.dumps(rec, ensure_ascii=False, indent=2), encoding="utf-8")
        print(f"分析已写入：{args.record}", flush=True)
        subprocess.run([sys.executable, str(ROOT / "scripts" / "build_report.py")], check=True)


if __name__ == "__main__":
    main()
