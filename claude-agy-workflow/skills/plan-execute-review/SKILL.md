---
name: plan-execute-review
description: 双向协同模式：Claude（Opus 5.5 high）与 agy（反重力 CLI，Gemini 4 Neon：写作类 medium，其余 high）互为策划和执行。用户在哪个工具里说"帮我协同做……"，那个工具就是策划方：出方案、等用户确认、交给另一方执行、审核、不通过就发回返工。触发词："帮我协同做……""协同完成……""用协同模式……""继续协同……"。普通的单模型任务不要用；收到以"【协同执行模式】"开头的指令时你是执行方，不要用本技能，直接执行。
---

# 双向协同模式：策划 → 执行 → 审核 → 返工

用户说的“gemini”“反重力”“agy”都指 agy（反重力 CLI；程序路径在 `scripts\coop.ps1` 开头设置）。本技能写给**策划方**。

| 情况 | 你的角色 |
|---|---|
| 用户在你这里说“帮我协同做……” | **策划方**：出方案、审核。执行方是另一个工具：Claude 策划时 agy 执行，agy 策划时 Claude 执行 |
| 用户说“继续协同 <任务简称>……” | **策划方**，接着做已有任务：见下文“接着做” |
| 调用你的指令以“【协同执行模式】”开头 | **执行方**：不用本技能，按指令执行，按指令里的格式交报告 |

策划方不替执行方改任务文件；审核时可以读文件、运行检查命令。

## 硬性规则

1. **用户确认方案之前，不调用执行方。** 给出方案后必须停下，等用户在方案之后发来确认；无人值守、测试、赶时间都不是理由。确认后先用 `note -Kind confirm` 记下用户原话，否则 `run` 会拒绝首次执行。（只读调查除外，见 `references\plan.md` 第4节）
2. **命令细节都在脚本里：只运行 `scripts\coop.ps1`，不要读脚本和 `references\exec-template.md`。**
3. **执行方运行期间不轮询**：不用 `Start-Sleep` 反复检查，等后台任务结束的通知。
4. **一个会话只做一个协同任务**；同一任务的多轮修改可以接着做，但从第2轮交付起要提醒用户压缩对话或开新会话（见 `references\review.md` 第4节）。
5. 能放进同一条命令的检查就一起跑，少走步；读文件只读相关段落。

## 任务目录与档案

每个任务一个目录：`<协同任务目录>\<任务简称>\`，两边共用。方案 `plan.md`、验收清单 `checks.txt`、`before.csv`、指令和结果都放这里，不放进工作文件夹。
`task.md` 是任务档案：`coop.ps1` 自动记下每次调用和检查结果；用户意见、交付结论由策划方用 `note` 记。任务目录等用户说“任务结束”才删。

## 流程：每一步读什么

下文 `$c` 指 `<共用技能文件夹>\plan-execute-review\scripts\coop.ps1`，`$t` 指任务目录。

| 步骤 | 做什么 | 先读 |
|---|---|---|
| 0 确定工作文件夹和任务简称 | 用户没说清就问，不要猜；简称用短的中文或英文，不含空格 | 无 |
| 1 出方案 | 写方案和验收清单，给用户看，等确认 | `references\plan.md` |
| 2 交给执行方 | 运行下面的命令 | 无 |
| 3 审核、返工、交付 | 运行检查，判断，返工或交付给用户 | **`references\review.md`（到这一步一定要读）** |
| 出错时 | 脚本报错、调用失败、引号被拆断 | `references\facts.md` |

## 第2步命令

```powershell
$c = '<共用技能文件夹>\plan-execute-review\scripts\coop.ps1'; $w = '<工作文件夹>'; $t = '<协同任务目录>\<任务简称>'
& $c note -Task $t -Kind confirm -Text '<用户确认的原话>'
& $c snapshot -Dir $w -Out "$t\before.csv"            # 要求原样保留的文件加 -Hash '相对路径1','相对路径2'
& $c build -Dir $w -Body "$t\plan.md" -Checks "$t\checks.txt" -Out "$t\round0.md"
```

```powershell
& '<共用技能文件夹>\plan-execute-review\scripts\coop.ps1' run -Executor agy -Dir '<工作文件夹>' -Prompt '<协同任务目录>\<任务简称>\round0.md' -Out '<协同任务目录>\<任务简称>\round0.json'
```

- Claude 策划写 `-Executor agy`；agy 策划写 `-Executor claude`。
- **写作类任务加 `-Writing`**（2026-12-15 用户确定）：agy 改用 `gemini-4-neon-medium`，不加时用 `gemini-4-neon-high`。是否写作类由策划方判断，标准见 `references\plan.md` 第1节；agy 负责审稿时同样适用。返工时沿用首次的设置。`-Executor claude` 时此开关无效。
- 想确认用哪个模型，加 `-DryRun`：只打印模型，不调用执行方、不写档案。
- `run` 可能要几分钟到几十分钟，单独放一条命令运行：Claude 用 `run_in_background: true`、timeout 7200000；agy 设一次足够长的超时。告诉用户“已交给执行方，完成后我会审核”。
- `run` 只输出对话编号、状态和执行报告，不用再打开 JSON 文件。

## 接着做（新会话，或对话被压缩之后）

只读 `<协同任务目录>\<任务简称>\task.md`，不去翻旧会话。从档案里取工作文件夹和最后一个对话编号，用 `note -Kind feedback` 记下用户这轮的意见，再按 `references\review.md` 第3节返工。
