# 行测算分

> 状态：已整理　·　介绍页：[Cyj's World · 想法 · 行测算分](https://cyjnet.top/ideas/xingce-score/)

做完纸质行测套卷后，把答题卡和答案拍照交给 Claude（在 Claude Code 里用），它读出每道题涂的选项，先列出来让你核对；确认后由 Python 脚本按卷型计分，并生成一个统计网页，能看各模块正确率、用时、历次变化和错题。

分工：**看图识别交给 Claude，对答案和算分交给脚本**，不靠心算。

估分是市面通用的单题参考分口径，不是官方分值。

---

## 一、需要什么

- [Claude Code](https://claude.com/claude-code)：负责看照片、识别答题卡、和你核对、写问题分析
- Python 3.8 及以上，装好 Pillow：`pip install pillow`（切图用；只算分不需要）
- 浏览器：打开统计页

## 二、怎么用

1. 下载整个仓库（仓库首页 **Code → Download ZIP**），解压后找到 `xingce-score` 文件夹，在这个文件夹里打开 Claude Code。
2. 把答题卡照片、答案照片发给 Claude，说“批改这套卷子”，顺便告诉它卷子名称和各部分用时（没计时可以不说）。
3. Claude 会按 `.claude/skills/xingce-grading/SKILL.md` 的流程走：
   - 读答案、数题量，判断卷型；
   - 切图识别答题卡，每 20 题一组列出“作答 / 答案”给你核对，看不清的题单独列出来；
   - 你确认后，运行 `scripts/grade.py` 计分，保存记录，更新统计页；
   - 写一段问题分析（主要问题、和之前比、离分数档的距离、用时、建议），存进统计页。
4. 双击 `report/index.html` 打开统计页。

不想用 Claude、只想试试计分脚本，可以用自带的示例输入：

```bash
python scripts/grade.py examples/示例输入.json --paper guokao_dishi
```

130 题的卷子有两种模板（现行地市级 / 2020 年前的旧题型），所以要用 `--paper` 指定。运行后会生成 `records/` 里的一条记录和 `report/index.html`。

## 三、支持的卷型

在 `config/papers.json` 里，按答案题量自动匹配：

| 题量 | 卷型 |
| --- | --- |
| 135 | 国考副省级 |
| 130 | 国考地市级 / 行政执法（另有 2020 年前旧题型模板） |
| 120 | 省考联考 |
| 100 | 事业单位 A 类 |

每个模板写明各模块的题号范围、单题参考分、细分题型（如判断推理分图形、定义、类比、逻辑）、各部分目标用时和分数档基线。题量不在表里、或是江苏、广东等单独命题的卷子，Claude 会先停下来问你，确认题号和分值后再加模板。

## 四、统计页有什么

| 标签 | 内容 |
| --- | --- |
| 成绩 | 各模块做对题数、正确率、离所选分数档还差几题、历史平均 |
| 用时 | 各部分用时和目标的对比，每题平均用时，细分题型的用时和正确率 |
| 趋势 | 同一卷型历次正确率的折线，可叠加用时，或看变化表 |
| 错题 | 按模块列出错题题号、你的作答和正确答案 |
| 分析 | 最近一套的问题分析，之前的分析可以展开回看 |

统计页是一个网页文件，数据直接写在里面，不用联网。右上角可以切换深色 / 浅色。

## 五、文件说明

```text
xingce-score/
├─ CLAUDE.md                          # 给 Claude 的项目说明
├─ .claude/skills/xingce-grading/     # 批改流程（Claude 按这个一步步做）
├─ config/papers.json                 # 卷型模板
├─ scripts/
│  ├─ crop_card.py                    # 答题卡照片画网格、拉正、切块放大
│  ├─ grade.py                        # 对答案、计分、保存记录、更新统计页
│  ├─ analyze.py                      # 输出分析用的数据，保存问题分析
│  ├─ build_report.py                 # 读取全部记录，生成统计页
│  └─ report_template.html            # 统计页模板
└─ examples/示例输入.json              # 一份虚构的作答，用来试脚本
```

运行后还会生成这些文件夹（都是你自己的做题数据，不在仓库里）：

- `records/`：每套卷子一条批改记录
- `report/index.html`：统计页
- `work/`：切图、输入文件、分析文字等中间文件
- `inbox/`：可以把待批改的照片放这里

## 六、怎么修改

- **加卷型或改分值**：编辑 `config/papers.json`，照现有模板复制一份改题号和分值。
- **改目标用时**：模板里的 `time_targets`（各部分目标分钟数）和 `exam_minutes`（考试时长）。
- **改分数档**：模板里的 `baselines`，写的是各模块需要做对的题数。
- **改识别和核对的规则**（比如改涂怎么判）：编辑 `.claude/skills/xingce-grading/SKILL.md`。
- **改统计页样子**：编辑 `scripts/report_template.html`，再运行 `python scripts/build_report.py` 重新生成。
- **某题识别错了**：改 `work/inputs/` 里对应的输入文件，加 `--overwrite` 重跑 `grade.py`；不要直接改 `records/` 里的记录。
