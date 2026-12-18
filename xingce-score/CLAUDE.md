# 行测模考批改项目

用途：根据机读答题卡照片和答案照片批改行测模考，统计总体和各模块正确率、估分，并生成可视化统计页面。

- 收到答题卡/答案照片，或用户要求批改、对答案、看成绩时，按 `.claude/skills/xingce-grading/SKILL.md` 的流程执行。
- 计分一律通过 `scripts/grade.py` 完成，不要自己心算分数。
- 识别结果必须先给用户核对，确认后再计分。

目录：
- `config/papers.json`：卷型模板（题号分段、单题参考分）
- `scripts/`：`crop_card.py` 切图、`grade.py` 计分、`build_report.py` 生成页面
- `records/`：每套卷子的批改记录
- `report/index.html`：统计页面
- `inbox/`：可以把待批改的照片放这里
- `work/`：中间文件（切图、输入 JSON）
