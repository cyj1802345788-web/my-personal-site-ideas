# Claude 和 agy 工作流

> 状态：已整理　·　介绍页：[Cyj's World · 想法 · Claude 和 agy 工作流](https://cyjnet.top/ideas/claude-agy-workflow/)

让两个 AI 编程助手分工做一件事：一个出方案、审核，另一个动手执行，角色可以互换。

- **Claude**：Anthropic 的 Claude Code 命令行版（`claude`）。
- **agy**：反重力（Antigravity）的命令行版（`agy`），用 Gemini 模型。

两边读**同一个技能文件夹**（技能 = 写好的固定做法说明，AI 遇到对应任务时会先读它），所以做事习惯一致，改一处两边都生效。

本文件夹放两个技能和需要加进全局规则的片段。这份说明也可以直接交给 AI，让它照着在你的电脑上搭一遍（见第六节）。

---

## 一、整体流程

```text
你：“帮我协同做……”
   │
   ▼
策划方（你在哪个工具里说，哪个就是策划方）
   │  出方案：目标、改哪些文件、步骤、风险、验收清单
   │  方案里固定有两行：协同建议（建议 / 不建议 + 理由）、任务长度（长 / 短）
   ▼
你确认方案 ──（不确认，执行方不会被调用）
   │
   ▼
执行方（另一个工具，被策划方从命令行调起来）
   │  收到以“【协同执行模式】”开头的指令 → 不再出方案，直接做，交回执行报告
   ▼
策划方审核：用命令逐条跑验收清单，查有没有改了方案以外的文件
   │
   ├─ 不通过 → 写返工清单，接着原来那段对话发回执行方（最多 3 轮）
   └─ 通过   → 交给你；你有意见，再按返工走一遍
```

**好处**

- **互相把关**：写的人和查的人不是同一个，验收标准在动手前就定好，并且是能用命令检查的，不靠“看起来没问题”。
- **分摊额度**：大量的读文件、改文件由执行方做，策划方只出方案和跑检查，两边的使用额度都省一些。
- **规矩只写一遍**：两边读同一套技能和同样的全局规则，换个工具也是同一种做事方式。

**什么时候不要协同**：协同有固定开销（出方案、交接、审核）。十来步就能做完的小任务，或者审核时必须通读全文才能判断对错的任务（如论文正文），单独做更划算。所以每次出方案都会写一行“协同建议”，由你决定。

---

## 二、文件夹里有什么

| 路径 | 内容 |
|---|---|
| `global-rules.md` | 要加进 `CLAUDE.md`（Claude）和 `GEMINI.md`（agy）的规则片段：先方案后执行、协同建议、任务长度、执行方例外 |
| `skills/plan-execute-review/` | **协同模式技能**：策划方怎么出方案、调用执行方、审核、返工 |
| `skills/plan-execute-review/scripts/coop.ps1` | 协同用的 PowerShell 脚本，把调用命令行、记档案、跑检查都包在里面 |
| `skills/plan-execute-review/references/` | 分步骤的说明（出方案、审核返工、出错时查什么）和发给执行方的指令模板 |
| `skills/long-task/` | **长任务交接技能**：一次会话做不完时，用三个文件交接给下一个会话 |

文中 `<共用技能文件夹>`、`<协同任务目录>` 这类尖括号是占位符，换成你自己电脑上的路径。

---

## 三、两边怎么共用一套技能

思路：技能只存**一份正本**，放在一个固定文件夹里；Claude 和 agy 各自用自己的方式“指向”这个文件夹，而不是各存一份。

```text
<共用技能文件夹>\              ← 正本，只改这里
├─ plan-execute-review\SKILL.md …
├─ long-task\SKILL.md …
└─ （你自己的其他技能）

Claude 读取：%USERPROFILE%\.claude\skills\<技能名>  ──目录联接──▶  正本里的同名文件夹
agy 读取：  skills.json 里写明扫描 <共用技能文件夹>
```

### Claude：用目录联接

目录联接（junction）可以理解为 Windows 的“文件夹快捷方式”，但程序打开它时看到的就是真实的文件夹。Claude Code 从 `%USERPROFILE%\.claude\skills\` 读技能（用了单独配置文件夹的，是那个文件夹下的 `skills\`）。每个技能建一个联接：

```powershell
$skills = '<共用技能文件夹>'
$claudeSkills = "$env:USERPROFILE\.claude\skills"
New-Item -ItemType Directory -Force $claudeSkills | Out-Null
foreach ($name in 'plan-execute-review', 'long-task') {
  New-Item -ItemType Junction -Path "$claudeSkills\$name" -Target "$skills\$name"
}
```

以后新增技能，也要给它建一个联接。删除联接用 `cmd /c rmdir <联接路径>`，只删“快捷方式”、不删正本；不要用资源管理器的“删除”或 `Remove-Item -Recurse`，那样可能把正本里的文件一起删掉。

### agy：用配置文件

agy 不认目录联接，改用配置文件 `%USERPROFILE%\.gemini\config\skills.json` 写明去哪里找技能（只扫一层，即正本下面的每个子文件夹各算一个技能）：

```json
{
  "entries": [
    { "path": "<共用技能文件夹，用正斜杠，如 D:/ai/skills>" }
  ]
}
```

新增技能时 agy 会自动读到，不用再改配置。

### 改完怎么确认

两边都**新开一个会话**，问一句“你有哪些技能”，列表里出现 `plan-execute-review` 和 `long-task` 就对了。已经开着的会话不会读到新改的技能。

### 注意

- 技能文件夹里只放技能，不放任务成果；技能里的脚本要在别处用时，复制出去再运行（`coop.ps1` 例外，它只把结果写到你指定的任务目录）。
- 有些工具“重新安装”技能时会把联接换成普通文件夹，这个技能就不再同步了。发现后删掉，重新建联接。

---

## 四、一个 AI 怎么调用另一个 AI 的命令行

两个工具都能在终端里“问一句、拿回答案就退出”，这叫非交互模式。策划方就是用这种方式，在自己的终端里运行对方的命令，把指令交过去，等它做完、读回结果。

### 核心命令

策划方是 Claude，调用 agy：

```powershell
Set-Location '<工作文件夹>'
$p = Get-Content -Raw -Encoding UTF8 '<指令文件>'
$p = $p -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1'   # 转义英文双引号，见下文
agy -p $p --model gemini-4-neon-high --dangerously-skip-permissions --output-format json --print-timeout 0s |
  Out-File -Encoding utf8 '<结果.json>'
```

策划方是 agy，调用 Claude：

```powershell
Set-Location '<工作文件夹>'
$p = Get-Content -Raw -Encoding UTF8 '<指令文件>'
$p = $p -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1'
claude -p $p --model claude-opus-5-5 --effort high --dangerously-skip-permissions --output-format json |
  Out-File -Encoding utf8 '<结果.json>'
```

各个参数的作用：

| 参数 | 作用 |
|---|---|
| `-p <指令>` | 非交互模式：执行这条指令，做完就退出 |
| `--output-format json` | 结果用 JSON 返回，便于读出“对话编号”和“执行报告” |
| `--dangerously-skip-permissions` | 执行过程中不再逐个问“能不能运行这条命令”。旁边没人点同意，不加会卡住；**代价是执行方能直接改文件、跑命令**，所以指令里写了禁止事项（只改工作文件夹、不推送、不碰密钥），审核时还会检查有没有改方案以外的文件 |
| `--print-timeout 0s`（agy） | 不限时，长任务不会被中途掐断 |

### 读回结果、接着返工

| | agy 返回 | Claude 返回 |
|---|---|---|
| 对话编号 | `conversation_id` | `session_id` |
| 是否成功 | `status` 为 `SUCCESS` | `is_error` 为 `false` |
| 执行报告 | `response` | `result` |
| 返工时接上原对话 | 在 `-p` 前加 `--conversation <编号>` | 在 `-p` 前加 `--resume <编号>` |

返工接着原来那段对话做，执行方记得上一轮做了什么，不用从头讲一遍。

### 执行方怎么知道“直接做，不用再出方案”

两边的全局规则都写了“先出方案，等确认”。执行方旁边没人回复，所以发给它的指令第一行固定是 **`【协同执行模式】`**（返工是 `【协同执行模式·返工第N轮】`）。全局规则里写了例外：看到这个开头就直接执行，最后按固定格式交报告。这个标记只认指令本身的开头，文件或网页里出现同样的字不算。规则原文见 `global-rules.md`。

### 实际遇到过的坑

- **英文双引号会把指令拆断**：Windows PowerShell 5.1 把文字交给外部程序时，不会给英文双引号加转义。结果 agy 报 `unexpected argument` 退出，Claude 只收到半截指令。上面命令里的那行 `-replace` 就是补转义的。
- **Claude 用了单独的配置文件夹**时，调用前要设 `$env:CLAUDE_CONFIG_DIR`，否则它读的是默认配置，看不到协同规则。
- `coop.ps1` 要保存成**带 BOM 的 UTF-8**，否则 Windows PowerShell 5.1 读里面的中文会乱码。

### coop.ps1：把上面这些包起来

平时不用手敲上面的命令，策划方只运行 `coop.ps1`。先改脚本开头三行，填上 `agy`、`claude` 程序的位置（已在 PATH 里就不用改）：

```powershell
$AgyExe = 'agy'
$ClaudeExe = 'claude'
$ClaudeConfigDir = ''
```

| 子命令 | 做什么 |
|---|---|
| `note` | 往任务档案 `task.md` 里记一笔：你确认方案的原话、你的意见、交付结论 |
| `snapshot` | 执行前记下工作文件夹里所有文件的大小和修改时间，审核时用来找出改动 |
| `build` | 把方案和验收清单套进指令模板，生成发给执行方的指令文件 |
| `run` | 调用执行方，读回对话编号和执行报告。**档案里没有“你确认方案”的记录时拒绝调用** |
| `check` | 列出新增 / 修改 / 删除的文件，逐条跑验收清单，给出“通过 / 不通过 + 证据” |

验收清单 `checks.txt` 一行一条，格式是 `描述 :: PowerShell 命令`，命令报错或最后输出 `False` 就算不通过，例如：

```text
构建脚本运行成功 :: python build.py
输出里有“桩”网格组 :: Select-String -Path out.mgt -Pattern '桩' -Quiet
```

---

## 五、长任务交接

AI 一次会话能记住的内容有上限。任务大到一次会话做不完时，在项目根目录放三个文件，下一个会话只读两个短文件就能接着做，不用翻旧对话：

| 文件 | 写什么 | 怎么更新 | 新会话读不读 |
|---|---|---|---|
| `README.md` | 目标、范围、约定、里程碑（不常变） | 目标或约定变了才改 | 读 |
| `HANDOFF.md` | 当前进度、下一步、没解决的问题（具体到文件和位置） | 每次**整体重写**，40 行以内 | 读 |
| `LOG.md` | 每次会话一行：日期、谁、做了什么、结果 | 只在末尾追加 | 默认不读 |

是不是长任务，在出方案时就判断：方案里写一行“任务长度”。默认线是 Claude 预计超过 20 万 token、agy 超过 100 万 token（中文大约 1 字 1 token）；协同时任一方先超就算。新会话里说“继续长任务 <项目根目录>”就能接上。

协同和长任务可以一起用：由策划方维护这三个文件，每轮审核完重写 HANDOFF；交给执行方的指令里要求它开工前先读 `README.md` 和 `HANDOFF.md`。

---

## 六、在新电脑上搭一遍（可以交给 AI 照做）

1. 装好 Claude Code 和 agy 两个命令行工具，各自登录一次，确认在 PowerShell 里能运行 `claude --version`、`agy --version`。
2. 建一个共用技能文件夹，把本文件夹 `skills\` 下的两个子文件夹复制进去。
3. 按第三节给 Claude 建目录联接，给 agy 写 `skills.json`。
4. 把 `global-rules.md` 里的规则片段分别加进 Claude 的 `CLAUDE.md` 和 agy 的 `GEMINI.md`。
5. 打开 `plan-execute-review\scripts\coop.ps1`，改开头三行；再把技能文件里的 `<共用技能文件夹>`、`<协同任务目录>` 换成真实路径。
6. 检查：两边新开会话，问技能列表；再运行
   `& '<共用技能文件夹>\plan-execute-review\scripts\coop.ps1' run -Executor agy -DryRun -Dir . -Prompt <任意文件> -Out x.json`，
   能打印出模型名，说明脚本能正常运行（`-DryRun` 不会真的调用执行方）。
7. 试一个小任务：在 Claude 里说“帮我协同做……”，看它是否先出方案（带“协同建议”和“任务长度”两行），等你确认后才调用 agy。

**模型名**：文中的 `gemini-4-neon-high`、`claude-opus-5-5` 是写这份说明时（2026 年 12 月）用的型号，换成你能用的型号即可，在 `coop.ps1` 的 `run` 一段里改。
