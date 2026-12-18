"""读取 records/ 下全部记录，生成 report/index.html（数据直接写进页面，双击即可打开，无需联网）。

用法：python scripts/build_report.py
"""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RECORDS = ROOT / "records"
TEMPLATE = ROOT / "scripts" / "report_template.html"
CONFIG = ROOT / "config" / "papers.json"
OUT = ROOT / "report" / "index.html"

# 页面用不到的字段不写进去（作答和答案用于错题卡片，需要保留）
DROP = ("erased",)


def main():
    sys.stdout.reconfigure(encoding="utf-8")
    recs = []
    for f in sorted(RECORDS.glob("*.json")):
        r = json.loads(f.read_text(encoding="utf-8"))
        recs.append({k: v for k, v in r.items() if k not in DROP})
    recs.sort(key=lambda r: (r["date"], r["name"]))

    papers = json.loads(CONFIG.read_text(encoding="utf-8-sig"))["papers"]
    # 基线从当前模板读取，模板更新后旧记录也按新基线对照
    base = {p["name"]: {"source": p.get("baselines_source", ""), "tiers": p.get("baselines", [])}
            for p in papers}

    def js(obj):
        return json.dumps(obj, ensure_ascii=False).replace("</", "<\\/")

    html = (TEMPLATE.read_text(encoding="utf-8")
            .replace("/*__DATA__*/[]", js(recs))
            .replace("/*__BASELINES__*/{}", js(base)))
    OUT.parent.mkdir(exist_ok=True)
    OUT.write_text(html, encoding="utf-8")
    print(f"统计页面已更新：{OUT}（共 {len(recs)} 套）")


if __name__ == "__main__":
    main()
