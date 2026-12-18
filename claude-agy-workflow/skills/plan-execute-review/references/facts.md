# 出错时查看：已验证的事实与手动命令

## 1. 已验证的事实

- 两边的全局规则（`CLAUDE.md`、`GEMINI.md`）都要求“先方案后执行”，并且都写有“【协同执行模式】开头时直接执行”的例外（2026-11-25 加入）。这个标记只认调用指令本身的开头。
- agy：`--output-format json` 返回 `conversation_id`、`status`（成功为 `SUCCESS`）、`response`；`--conversation <id>` 能接上同一段对话。
- Claude：`--output-format json` 返回 `session_id`、`is_error`（成功为 `false`）、`result`，另有 `usage`、`total_cost_usd` 等字段；`--resume <id>` 接上对话。
- Claude 命令行如果用了单独的配置文件夹（不是默认的 `%USERPROFILE%\.claude`），**必须设置 `CLAUDE_CONFIG_DIR=<Claude 配置文件夹>`**，否则会用默认那套配置，读不到协同规则，登录状态也可能不同。`coop.ps1` 开头的 `$ClaudeConfigDir` 填好后，`run` 会自动设置。
- 英文双引号会拆断指令（2026-11-26 验证）：Windows PowerShell 5.1 把文字交给外部程序时，不给英文双引号加转义。不转义时 agy 报 `unexpected argument` 并退出（退出码2），Claude 只收到半截指令。`coop.ps1 run` 里的转义行会在每个英文双引号前补反斜杠，引号前原有的反斜杠和结尾的反斜杠加倍。
- 记录文件修改时间必须用 `ToString('s')` 固定格式（2026-11-28 实测），否则前后日期格式不一致，每个文件都会被误报为“已修改”。`coop.ps1` 已经这样做。
- 2026-11-29 改版：命令细节收进 `scripts\coop.ps1`，审核改为先跑检查脚本。改版前的 `SKILL.md` 全文没有另存（技能文件按规则直接修改）。
- 2026-11-29 第二次改版：任务目录固定为 `<协同任务目录>\<任务简称>\`，`task.md` 档案由 `run`、`check` 自动追加，`note` 记用户意见和交付；第2轮交付起 `note -Kind deliver` 输出压缩 / 新会话提醒。执行方自检用 `check -NoLog`，不写档案（档案在工作文件夹以外）。
- 策划方自己不能执行 `/compact` 这类斜杠命令，只能提醒用户输入。
- 2026-11-30 实测：测试提示里写“无人值守”时，Claude 策划方曾跳过确认直接调用 agy。因此 `run` 加了闸门：首次执行前档案里必须有 `note -Kind confirm` 的记录，否则退出码2。闸门防的是“忘了等”，防不了“自己替用户记确认”，规则文字仍然要守。
- 统计花费时注意：`claude -p --resume` 的 JSON 里 `total_cost_usd` 是整段会话的累计值，不是这一次的。按 token 反推的单价约为：缓存读取 $0.20/百万、缓存写入 $8/百万、输出 $20/百万（API 等价价格）。
- 2026-11-30 实测：对话每步约9万 token 时，开新会话接着改比原会话贵约六成（主要是重建缓存）。粗略的分界线是每步约15万 token，超过后压缩或开新会话才划算。

## 2. 脚本无法运行时

- 报“禁止运行脚本”：改用 `powershell -NoProfile -ExecutionPolicy Bypass -File '<coop.ps1 路径>' <子命令> ...`。用 `-File` 时 `-Hash` 只能传一个文件。
- 中文乱码：`coop.ps1` 必须保存为带 BOM 的 UTF-8，Windows PowerShell 5.1 才能正确读取里面的中文。改完脚本后检查文件开头是否是 `EF BB BF`。

## 3. 手动调用命令（脚本坏了时的退路）

Claude 调用 agy：
```powershell
Set-Location '<工作文件夹>'; $p = Get-Content -Raw -Encoding UTF8 '<指令文件>'
$p = $p -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1'
& '<agy.exe 路径>' -p $p --model gemini-4-neon-high --dangerously-skip-permissions --output-format json --print-timeout 0s | Out-File -Encoding utf8 '<结果.json>'
```
写作类任务把 `gemini-4-neon-high` 换成 `gemini-4-neon-medium`。返工时在 `-p` 前加 `--conversation <id>`。

agy 调用 Claude：
```powershell
$env:CLAUDE_CONFIG_DIR = '<Claude 配置文件夹>'; Set-Location '<工作文件夹>'; $p = Get-Content -Raw -Encoding UTF8 '<指令文件>'
$p = $p -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1'
& '<claude.exe 路径>' -p $p --model claude-opus-5-5 --effort high --dangerously-skip-permissions --output-format json | Out-File -Encoding utf8 '<结果.json>'
```
返工时在 `-p` 前加 `--resume <id>`。

手动文件清单：
```powershell
Get-ChildItem '<工作文件夹>' -Recurse -File | Select-Object FullName, Length, @{n='T';e={$_.LastWriteTime.ToString('s')}} | Export-Csv -Encoding UTF8 -NoTypeInformation '<临时目录>\before.csv'
```
