"""行测批改：对答案、按模板计分、保存记录，并重新生成统计页面。

用法：
    python scripts/grade.py <输入.json> [--paper <模板id>] [--dry-run] [--overwrite]

输入 JSON 字段：
    name        卷子名称，如 "国考第三十五季模考"
    date        做题日期，YYYY-MM-DD
    card_type   答题卡版式，"竖版" / "横版"（只做记录）
    answer_key  标准答案，字符串 "ACBD..." 或列表 ["A","C",...]
    responses   作答，同上；未涂写 "-"，多涂写成 "AB"（列表形式）
    uncertain   可选，识别时拿不准的题号列表
    erased      可选，擦痕记录 {"题号": "擦掉的选项"}，用于分析改涂改对/改错
    paper_id    可选，指定模板 id（同题量有多个模板时必须指定）
    times       可选，各部分实际用时（分钟）{"部分名": 分钟}，部分名见模板的 time_targets
    subtimes    可选，细分题型用时（分钟）{"细分名": 分钟}，细分名见模板的 subsections，
                如 {"图形推理": 16, "第一篇": 7}；所属部分必须在 times 里
    work_minutes 可选，整卷做题用时（分钟，含不计时模块，不含涂卡）
    card_minutes 可选，涂卡用时（分钟）；两项都填时页面"用时"显示做题+涂卡，
                目标为模板的 exam_minutes（考试时长）
    clock       可选，做题时段（北京时间）{"start": "14:04", "end": "16:13"}，
                start 为开始做第一题，end 为最后涂完卡；页面"用时"后面显示
"""
import argparse
import json
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CONFIG = ROOT / "config" / "papers.json"
RECORDS = ROOT / "records"
VALID = set("ABCD")


def parse_answers(raw, label):
    """把字符串或列表统一成列表；未作答为 ""，多涂保留多个字母。"""
    if isinstance(raw, str):
        items = list(re.sub(r"\s+", "", raw.upper()))
    elif isinstance(raw, list):
        items = [str(x).strip().upper() for x in raw]
    else:
        sys.exit(f"[错误] {label} 必须是字符串或列表")
    out = []
    for i, a in enumerate(items, 1):
        if a in ("", "-", "_", "."):
            out.append("")
        elif set(a) <= VALID:
            out.append("".join(sorted(set(a))))
        else:
            sys.exit(f"[错误] {label} 第 {i} 题的值 '{a}' 无法识别（只允许 A-D、-）")
    return out


def parse_erased(raw, count):
    out = {}
    for n, v in raw.items():
        v = str(v).strip().upper()
        if not n.isdigit() or not 1 <= int(n) <= count or not v or not set(v) <= VALID:
            sys.exit(f"[错误] erased 中的 {n}: {v} 无法识别")
        out[str(int(n))] = v
    return out


def pick_paper(papers, count, paper_id):
    if paper_id:
        for p in papers:
            if p["id"] == paper_id:
                if p["count"] != count:
                    sys.exit(f"[错误] 模板 {p['name']} 应为 {p['count']} 题，答案有 {count} 题")
                return p
        sys.exit(f"[错误] 找不到模板 id: {paper_id}")
    matches = [p for p in papers if p["count"] == count]
    if not matches:
        known = "、".join(f"{p['count']}题={p['name']}" for p in papers)
        sys.exit(f"[错误] 答案共 {count} 题，没有对应模板（已有：{known}）")
    if len(matches) > 1:
        ids = "、".join(f"{p['id']}({p['name']})" for p in matches)
        sys.exit(f"[错误] {count} 题对应多个模板，请用 --paper 指定：{ids}")
    return matches[0]


def tally(rng_list, key, resp):
    """统计若干题号区间的正确数，返回 dict 列表。"""
    result = []
    for s in rng_list:
        nums = range(s["start"], s["end"] + 1)
        wrong = [n for n in nums if resp[n - 1] != key[n - 1]]
        blank = [n for n in nums if resp[n - 1] == ""]
        total = len(nums)
        correct = total - len(wrong)
        item = {
            "name": s["name"],
            "range": [s["start"], s["end"]],
            "correct": correct,
            "total": total,
            "rate": round(correct / total, 4),
            "wrong": wrong,
            "blank": blank,
        }
        if "parent" in s:
            item["parent"] = s["parent"]
        if s.get("score") is not None:
            item["unit_score"] = s["score"]
            item["score"] = round(correct * s["score"], 2)
            item["full"] = round(total * s["score"], 2)
        result.append(item)
    return result


def tally_times(raw, paper, sections):
    """各部分实际用时与目标对比；目标写进记录，之后改模板不影响旧记录。"""
    if not raw:
        return []
    targets = {t["name"]: t for t in paper.get("time_targets", [])}
    if not targets:
        sys.exit(f"[错误] 模板 {paper['name']} 没有配置 time_targets，请先确认目标时间")
    for name, m in raw.items():
        if name not in targets:
            sys.exit(f"[错误] times 中的部分名 '{name}' 不在模板中（可用：{'、'.join(targets)}）")
        if isinstance(m, bool) or not isinstance(m, (int, float)) or m <= 0:
            sys.exit(f"[错误] times 中 {name} 的用时 '{m}' 无法识别（应为分钟数）")
    out = []
    for name, t in targets.items():
        if name not in raw:
            continue
        secs = [s for s in sections if s["name"] in t["sections"]]
        total = sum(s["total"] for s in secs)
        correct = sum(s["correct"] for s in secs)
        out.append({
            "name": name,
            "sections": t["sections"],
            "minutes": raw[name],
            "target": t["target"],
            "correct": correct,
            "total": total,
            "rate": round(correct / total, 4),
            "sec_per_q": round(raw[name] * 60 / total),
            "target_sec_per_q": round(t["target"] * 60 / total),
            "subs": [],
        })
    return out


def attach_subtimes(raw, times, subs):
    """把细分题型用时挂到所属部分下面（times[i]["subs"]）。
    细分没有单独目标，ref_sec_per_q 借用所属部分的平均目标每题秒数，只作参考。"""
    if not raw:
        return
    if not times:
        sys.exit("[错误] 填了 subtimes 但没有 times，请先填各部分总用时")
    by_name = {x["name"]: x for x in subs}
    for name, m in raw.items():
        if name not in by_name:
            sys.exit(f"[错误] subtimes 中的 '{name}' 不是模板里的细分题型（可用：{'、'.join(by_name)}）")
        if isinstance(m, bool) or not isinstance(m, (int, float)) or m <= 0:
            sys.exit(f"[错误] subtimes 中 {name} 的用时 '{m}' 无法识别（应为分钟数）")
        if not any(by_name[name]["parent"] in t["sections"] for t in times):
            sys.exit(f"[错误] subtimes 中 {name} 所属的 {by_name[name]['parent']} 没有填总用时（times）")
    for t in times:
        for x in subs:
            if x["parent"] in t["sections"] and x["name"] in raw:
                m = raw[x["name"]]
                t["subs"].append({
                    "name": x["name"],
                    "minutes": m,
                    "correct": x["correct"],
                    "total": x["total"],
                    "rate": x["rate"],
                    "sec_per_q": round(m * 60 / x["total"]),
                    "ref_sec_per_q": t["target_sec_per_q"],
                })
        if t["subs"]:
            s = round(sum(x["minutes"] for x in t["subs"]), 1)
            if abs(s - t["minutes"]) > 0.5:
                print(f"[注意] {t['name']} 细分用时合计 {s} 分钟，和总用时 {t['minutes']} 分钟不一致，请核对")


def tally_total_time(data, paper):
    """整卷用时 = 做题 + 涂卡；两项必须同时填。考试时长写进记录，之后改模板不影响旧记录。"""
    work, card = data.get("work_minutes"), data.get("card_minutes")
    if work is None and card is None:
        return None
    if work is None or card is None:
        sys.exit("[错误] work_minutes（做题用时）和 card_minutes（涂卡用时）要同时填")
    for label, m in (("work_minutes", work), ("card_minutes", card)):
        if isinstance(m, bool) or not isinstance(m, (int, float)) or m < 0:
            sys.exit(f"[错误] {label} 的值 '{m}' 无法识别（应为分钟数）")
    return {"work": work, "card": card, "total": round(work + card, 1),
            "limit": paper.get("exam_minutes")}


def parse_clock(clock):
    """做题时段：开始做题到最后涂完卡的北京时间，格式 HH:MM。"""
    if clock is None:
        return None
    if not isinstance(clock, dict) or set(clock) != {"start", "end"}:
        sys.exit('[错误] clock 应写成 {"start": "14:04", "end": "16:13"}')
    mins = {}
    for k in ("start", "end"):
        m = re.fullmatch(r"\s*(\d{1,2})[:：](\d{2})\s*", str(clock[k]))
        if not m or int(m.group(1)) > 23 or int(m.group(2)) > 59:
            sys.exit(f"[错误] clock 中 {k} 的值 '{clock[k]}' 无法识别（应为 时:分，如 14:04）")
        mins[k] = int(m.group(1)) * 60 + int(m.group(2))
    if mins["end"] <= mins["start"]:
        sys.exit("[错误] clock 的结束时间要晚于开始时间")
    fmt = lambda x: f"{x // 60:02d}:{x % 60:02d}"
    return {"start": fmt(mins["start"]), "end": fmt(mins["end"]),
            "minutes": mins["end"] - mins["start"]}


def grade(data, paper_override=None):
    papers = json.loads(CONFIG.read_text(encoding="utf-8-sig"))["papers"]
    key = parse_answers(data["answer_key"], "answer_key")
    resp = parse_answers(data["responses"], "responses")

    if any(len(k) != 1 for k in key):
        sys.exit("[错误] 标准答案中存在空白或多选，请检查答案识别结果")

    count = len(key)
    if len(resp) < count:
        sys.exit(f"[错误] 作答只有 {len(resp)} 题，少于答案的 {count} 题")
    extra = [i + 1 for i, a in enumerate(resp[count:], count) if a]
    resp = resp[:count]

    paper = pick_paper(papers, count, paper_override or data.get("paper_id"))
    sections = tally(paper["sections"], key, resp)
    subs = tally(paper.get("subsections", []), key, resp)

    # 模块没有统一单题分（如事业单位判断推理）时，用细分分值加总
    for sec in sections:
        if "score" not in sec:
            children = [x for x in subs if x.get("parent") == sec["name"]]
            sec["score"] = round(sum(x["score"] for x in children), 2)
            sec["full"] = round(sum(x["full"] for x in children), 2)

    times = tally_times(data.get("times"), paper, sections)
    attach_subtimes(data.get("subtimes"), times, subs)

    correct = sum(s["correct"] for s in sections)
    raw = round(sum(s["score"] for s in sections), 2)
    full = round(sum(s["full"] for s in sections), 2)

    return {
        "name": data["name"],
        "date": data["date"],
        "card_type": data.get("card_type", ""),
        "paper_id": paper["id"],
        "paper_name": paper["name"],
        "correct": correct,
        "total": count,
        "rate": round(correct / count, 4),
        "score": raw,
        "full": full,
        "nominal_full": paper["nominal_full"],
        "scaled_score": round(raw / full * paper["nominal_full"], 1),
        "sections": sections,
        "subsections": subs,
        "uncertain": sorted(data.get("uncertain", [])),
        "erased": parse_erased(data.get("erased", {}), count),
        "times": times,
        "time_total": tally_total_time(data, paper),
        "clock": parse_clock(data.get("clock")),
        "extra_marks": extra,
        "answer_key": key,
        "responses": resp,
    }


def pct(x):
    return f"{x * 100:.1f}%"


def baseline_status(r, paper):
    """各分数档：每个模块还差几题（<=0 表示达标）。"""
    got = {s["name"]: s["correct"] for s in r["sections"]}
    out = []
    for b in paper.get("baselines", []):
        need_total = sum(b["sections"].values())
        gaps = {n: need - got.get(n, 0) for n, need in b["sections"].items()}
        out.append({"name": b["name"], "need_total": need_total,
                    "gap_total": need_total - r["correct"], "gaps": gaps})
    return out


def print_baselines(r, paper):
    status = baseline_status(r, paper)
    if not status:
        return
    print("\n分数档对照（按各模块需做对题数）：")
    for b in status:
        total = "总量达标" if b["gap_total"] <= 0 else f"总量差 {b['gap_total']} 题"
        short = [f"{n} 差{g}" for n, g in b["gaps"].items() if g > 0]
        print(f"  {b['name']}（需 {b['need_total']} 题）：{total}；"
              f"{'各模块全部达标' if not short else '未达标：' + '、'.join(short)}")


def print_times(r):
    tt = r.get("time_total")
    if tt:
        lim = ""
        if tt["limit"]:
            d = round(tt["total"] - tt["limit"], 1)
            lim = f"，考试时长 {tt['limit']}，{'超' if d > 0 else '省'} {abs(d)}"
        print(f"\n整卷用时：{tt['total']} 分钟（做题 {tt['work']} + 涂卡 {tt['card']}{lim}）")
    ck = r.get("clock")
    if ck:
        note = ""
        if tt and abs(ck["minutes"] - tt["total"]) > 0.5:
            note = f"；[注意] 时段共 {ck['minutes']} 分钟，和整卷用时 {tt['total']} 分钟不一致，请核对"
        print(f"{'' if tt else chr(10)}做题时段：{ck['start']}–{ck['end']}（北京时间）{note}")
    if not r["times"]:
        return
    print("\n用时对比（分钟）：")
    for t in r["times"]:
        d = t["minutes"] - t["target"]
        print(f"  {t['name']}：{t['minutes']}（目标 {t['target']}，{'超' if d > 0 else '省'} {abs(d)}）  "
              f"每题 {t['sec_per_q']} 秒（目标 {t['target_sec_per_q']} 秒）")
        for x in t.get("subs", []):
            print(f"    - {x['name']}：{x['minutes']} 分钟  每题 {x['sec_per_q']} 秒  "
                  f"正确 {x['correct']}/{x['total']}（{pct(x['rate'])}）")
    used = sum(t["minutes"] for t in r["times"])
    target = sum(t["target"] for t in r["times"])
    print(f"  合计：{used}（目标 {target}）")


def print_summary(r):
    print(f"\n== {r['date']}  {r['name']}  [{r['paper_name']}，{r['total']} 题] ==")
    print(f"总体：{r['correct']}/{r['total']}  正确率 {pct(r['rate'])}")
    print(f"估分：{r['score']} / {r['full']}  （折算 {r['nominal_full']} 分制：{r['scaled_score']}）\n")
    print(f"{'模块':<10}{'正确/总数':>10}{'正确率':>10}{'得分':>12}   错题")
    for s in r["sections"]:
        print(f"{s['name']:<10}{s['correct']:>5}/{s['total']:<4}{pct(s['rate']):>10}"
              f"{s['score']:>7}/{s['full']:<5}   {s['wrong'] or '-'}")
        for x in r["subsections"]:
            if x["parent"] == s["name"]:
                print(f"  - {x['name']:<8}{x['correct']:>4}/{x['total']:<4}{pct(x['rate']):>10}")
    if r["uncertain"]:
        print(f"\n识别存疑题号：{r['uncertain']}")
    if r["extra_marks"]:
        print(f"[注意] 超出题量的题位有涂痕：{r['extra_marks']}")


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    ap = argparse.ArgumentParser(description="行测批改")
    ap.add_argument("input")
    ap.add_argument("--paper", help="指定模板 id")
    ap.add_argument("--dry-run", action="store_true", help="只计算，不保存")
    ap.add_argument("--overwrite", action="store_true", help="覆盖同名记录")
    args = ap.parse_args()

    # utf-8-sig：兼容 Windows 工具写出的带 BOM 文件
    data = json.loads(Path(args.input).read_text(encoding="utf-8-sig"))
    for f in ("name", "date", "answer_key", "responses"):
        if f not in data:
            sys.exit(f"[错误] 输入缺少字段 {f}")

    record = grade(data, args.paper)
    print_summary(record)
    papers = json.loads(CONFIG.read_text(encoding="utf-8-sig"))["papers"]
    print_baselines(record, next(p for p in papers if p["id"] == record["paper_id"]))
    print_times(record)
    if args.dry_run:
        return

    RECORDS.mkdir(exist_ok=True)
    safe = re.sub(r'[\\/:*?"<>|\s]+', "_", f"{record['date']}_{record['name']}")
    out = RECORDS / f"{safe}.json"
    if out.exists() and not args.overwrite:
        sys.exit(f"[错误] 记录已存在：{out}（确认要覆盖请加 --overwrite）")
    if out.exists():
        print("\n[注意] 覆盖后原有的分析文字已清空，需要重新分析并保存", flush=True)
    out.write_text(json.dumps(record, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"\n记录已保存：{out}\n", flush=True)

    scripts = ROOT / "scripts"
    subprocess.run([sys.executable, str(scripts / "analyze.py"), "facts", str(out)], check=True)
    print(flush=True)
    subprocess.run([sys.executable, str(scripts / "build_report.py")], check=True)


if __name__ == "__main__":
    main()
