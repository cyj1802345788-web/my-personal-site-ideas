# 协同模式工具脚本（Windows PowerShell 5.1）。策划方只运行，不必读本文件。
# 用法见 ..\SKILL.md；出错时见 ..\references\facts.md。
param(
  [Parameter(Mandatory = $true, Position = 0)]
  [ValidateSet('snapshot', 'build', 'run', 'check', 'note')]
  [string]$Cmd,
  [string]$Task,                # note：任务目录（其余子命令从 -Out / -Checks 所在文件夹推出）
  [ValidateSet('confirm', 'deliver', 'feedback', 'other')]
  [string]$Kind = 'other',      # note：confirm 用户确认方案 / deliver 交付给用户 / feedback 用户意见 / other 备注
  [string]$Text,                # note：要记下的内容
  [string]$Dir,                 # 工作文件夹
  [string]$Out,                 # 输出文件
  [string[]]$Hash,              # snapshot：需原样保留、要算指纹的文件（相对工作文件夹或绝对路径）
  [string]$Body,                # build：方案全文 / 返工清单 / 调查要求所在的文件
  [string]$Checks,              # build / check：验收清单 checks.txt
  [int]$Round = 0,              # build：0 为首次，N 为返工第 N 轮
  [switch]$Survey,              # build：生成只读调查指令
  [ValidateSet('agy', 'claude')]
  [string]$Executor,            # run：执行方
  [string]$Prompt,              # run：指令文件
  [string]$Resume,              # run：返工时接上的对话编号
  [switch]$Writing,             # run：写作类任务，agy 改用 gemini-4-neon-medium（2026-12-15 用户确定）
  [switch]$DryRun,              # run：只打印将使用的模型和参数，不调用执行方、不写档案（自检用）
  [string]$Before,              # check：执行前的文件清单
  [switch]$NoLog                # check：不写入任务档案（执行方自检时用）
)

# ===== 按自己电脑修改这三行 =====
$AgyExe = 'agy'                 # agy 命令行程序；不在 PATH 里就写完整路径，如 'C:\tools\agy\agy.exe'
$ClaudeExe = 'claude'           # Claude Code 命令行程序；同上
$ClaudeConfigDir = ''           # Claude 用单独的配置文件夹时写在这里，留空就用默认的 %USERPROFILE%\.claude
# =================================

$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding $false
$OutputEncoding = [Console]::OutputEncoding
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$utf8 = New-Object System.Text.UTF8Encoding $false

function Need([string]$name, $value) {
  if (-not $value) { throw "缺少参数 -$name" }
}
function Rel([string]$full) {
  $root = (Resolve-Path -LiteralPath $Dir).Path.TrimEnd('\') + '\'
  if ($full.StartsWith($root, [StringComparison]::OrdinalIgnoreCase)) { return $full.Substring($root.Length) }
  return $full
}
function Full([string]$p) {
  if ([IO.Path]::IsPathRooted($p)) { return $p }
  return (Join-Path (Resolve-Path -LiteralPath $Dir).Path $p)
}
function Write-Utf8([string]$path, [string]$text) {
  [IO.File]::WriteAllText($path, $text, $utf8)
}
function Now { return (Get-Date).ToString('yyyy-MM-dd HH:mm') }
# 任务档案 task.md：不存在就建立文件头，返回档案路径
function Ensure-Task([string]$taskDir) {
  if (-not (Test-Path -LiteralPath $taskDir)) { New-Item -ItemType Directory -Force -Path $taskDir | Out-Null }
  $f = Join-Path $taskDir 'task.md'
  if (-not (Test-Path -LiteralPath $f)) {
    $name = Split-Path -Leaf $taskDir
    $wd = '（未记录）'; if ($Dir) { $wd = $Dir }
    $h = "# 协同任务档案：$name`n`n- 任务简称：$name`n- 工作文件夹：$wd`n- 任务目录：$taskDir（方案 plan.md、验收清单 checks.txt、执行前清单 before.csv 都在这里）`n- 建立时间：$(Now)`n- 说明：本档案由 coop.ps1 自动追加，策划方用 note 子命令补记用户意见和审核结论。新会话或压缩对话后接着做时，先读本档案。`n"
    Write-Utf8 $f $h
  }
  return $f
}
function Add-Task([string]$taskDir, [string]$text) {
  $f = Ensure-Task $taskDir
  [IO.File]::AppendAllText($f, "`n" + $text.TrimEnd() + "`n", $utf8)
}
function Count-Task([string]$taskDir, [string]$pattern) {
  $f = Join-Path $taskDir 'task.md'
  if (-not (Test-Path -LiteralPath $f)) { return 0 }
  return @([IO.File]::ReadAllLines($f, $utf8) | Where-Object { $_ -match $pattern }).Count
}

switch ($Cmd) {

  'snapshot' {
    Need 'Dir' $Dir; Need 'Out' $Out
    $want = @{}
    foreach ($h in $Hash) { if ($h) { $want[(Full $h)] = 1 } }
    $rows = Get-ChildItem -LiteralPath $Dir -Recurse -File | ForEach-Object {
      $hv = ''
      if ($want.ContainsKey($_.FullName)) { $hv = (Get-FileHash -LiteralPath $_.FullName -Algorithm SHA256).Hash; $want.Remove($_.FullName) }
      [pscustomobject]@{ FullName = $_.FullName; Length = $_.Length; T = $_.LastWriteTime.ToString('s'); Hash = $hv }
    }
    foreach ($m in $want.Keys) { Write-Output "警告：要算指纹的文件不存在：$m" }
    Ensure-Task (Split-Path -Parent $Out) | Out-Null
    $rows | Export-Csv -LiteralPath $Out -Encoding UTF8 -NoTypeInformation
    Write-Output ("已记录 {0} 个文件，其中 {1} 个算了指纹 -> {2}" -f @($rows).Count, @($rows | Where-Object { $_.Hash }).Count, $Out)
  }

  'build' {
    Need 'Dir' $Dir; Need 'Body' $Body; Need 'Out' $Out
    $tpl = [IO.File]::ReadAllText((Join-Path $here '..\references\exec-template.md'), $utf8)
    $parts = @{}
    foreach ($m in [regex]::Matches($tpl, '(?s)<!-- (\w+) -->\r?\n(.*?)(?=<!-- \w+ -->|\z)')) { $parts[$m.Groups[1].Value] = $m.Groups[2].Value.TrimEnd() }
    if ($Survey) { $text = $parts['SURVEY'] }
    else {
      Need 'Checks' $Checks
      if ($Round -gt 0) { $text = $parts['REWORK'] } else { $text = $parts['FIRST'] }
      $text = $text + "`n`n" + $parts['REPORT']
    }
    $bodyText = [IO.File]::ReadAllText($Body, $utf8).Trim()
    $self = "& '" + (Join-Path $here 'coop.ps1') + "' check -Dir '" + $Dir + "' -Checks '" + $Checks + "' -NoLog"
    $text = $text.Replace('{{WORKDIR}}', $Dir).Replace('{{ROUND}}', [string]$Round).Replace('{{SELFCHECK}}', $self).Replace('{{BODY}}', $bodyText)
    Write-Utf8 $Out ($text + "`n")
    $first = ($text -split "`n")[0].Trim()
    Write-Output "已生成 $Out（首行：$first）"
  }

  'run' {
    Need 'Executor' $Executor; Need 'Prompt' $Prompt; Need 'Dir' $Dir; Need 'Out' $Out
    $p = [IO.File]::ReadAllText($Prompt, $utf8)
    # 模型：agy 写作类用 neon-medium，其余用 neon-high；Claude 固定 opus-5-5 high
    if ($Executor -eq 'agy') { $model = if ($Writing) { 'gemini-4-neon-medium' } else { 'gemini-4-neon-high' } }
    else { $model = 'claude-opus-5-5 (effort high)' }
    if ($DryRun) {
      Write-Output ("[DryRun] 执行方：{0}；模型：{1}；返工接续：{2}；未调用执行方，未写档案" -f $Executor, $model, $(if ($Resume) { $Resume } else { '无' }))
      exit 0
    }
    # 闸门：首次执行（非调查、非返工）前，档案里必须有用户确认方案的记录
    if ($p.TrimStart().StartsWith('【协同执行模式】') -and $p -notmatch '这是一次只读调查') {
      if ((Count-Task (Split-Path -Parent $Out) '^### 用户确认方案') -lt 1) {
        Write-Output '已拒绝调用执行方：档案里没有“用户确认方案”的记录。'
        Write-Output '先把方案给用户看，停下来等用户回复。用户在方案之后明确回复确认，才运行：'
        Write-Output ("& '" + (Join-Path $here 'coop.ps1') + "' note -Task '" + (Split-Path -Parent $Out) + "' -Kind confirm -Text '<用户确认的原话>'")
        Write-Output '无人值守、测试、赶时间都不是跳过确认的理由。'
        exit 2
      }
    }
    # Windows PowerShell 5.1 传参给外部程序时不转义英文双引号，这里补上（见 facts.md）
    $p = $p -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1'
    Push-Location -LiteralPath $Dir
    try {
      if ($Executor -eq 'agy') {
        $a = @()
        if ($Resume) { $a += @('--conversation', $Resume) }
        $a += @('-p', $p, '--model', $model, '--dangerously-skip-permissions', '--output-format', 'json', '--print-timeout', '0s')
        $raw = & $AgyExe @a
      } else {
        if ($ClaudeConfigDir) { $env:CLAUDE_CONFIG_DIR = $ClaudeConfigDir }
        $a = @()
        if ($Resume) { $a += @('--resume', $Resume) }
        $a += @('-p', $p, '--model', 'claude-opus-5-5', '--effort', 'high', '--dangerously-skip-permissions', '--output-format', 'json')
        $raw = & $ClaudeExe @a
      }
      $code = $LASTEXITCODE
    } finally { Pop-Location }
    $rawText = ($raw | Out-String)
    Write-Utf8 $Out $rawText
    try { $j = $rawText | ConvertFrom-Json } catch {
      Write-Output "执行方返回的不是 JSON（退出码 $code），原文前 2000 字："
      Write-Output $rawText.Substring(0, [Math]::Min(2000, $rawText.Length))
      exit 1
    }
    if ($Executor -eq 'agy') {
      $cid = $j.conversation_id; $st = "状态：$($j.status)"; $resp = $j.response
    } else {
      $cid = $j.session_id; $st = "出错：$($j.is_error)"; $resp = $j.result
    }
    $taskDir = Split-Path -Parent $Out
    $n = 1 + (Count-Task $taskDir '^## 第\d+次调用')
    $kindText = ([IO.File]::ReadAllLines($Prompt, $utf8) | Select-Object -First 1).Trim()
    Add-Task $taskDir ("## 第{0}次调用 {1}（{2}）`n`n- 指令首行：{3}`n- 模型：{8}`n- 对话编号：{4}`n- {5}`n- 指令文件：{6}`n`n执行报告：`n`n{7}" -f $n, $Executor, (Now), $kindText, $cid, $st, $Prompt, "$resp".Trim(), $model)
    Write-Output ("对话编号：{0}`n{1}`n本任务第{2}次调用执行方，已记入 {3}" -f $cid, $st, $n, (Join-Path $taskDir 'task.md'))
    $extra = $j.PSObject.Properties | Where-Object { $_.Name -notin @('response', 'result', 'conversation_id', 'session_id', 'status', 'is_error') }
    if ($extra) { Write-Output ("其他字段：" + (($extra | ForEach-Object { $_.Name + '=' + ($_.Value | ConvertTo-Json -Compress -Depth 4) }) -join '; ')) }
    Write-Output '---'
    Write-Output $resp
  }

  'check' {
    Need 'Dir' $Dir
    $fail = 0; $pass = 0; $manual = 0
    if ($Before) {
      $a = @{}; $hashes = @{}
      Import-Csv -LiteralPath $Before | ForEach-Object { $a[$_.FullName] = "$($_.Length)|$($_.T)"; if ($_.Hash) { $hashes[$_.FullName] = $_.Hash } }
      $b = @{}
      Get-ChildItem -LiteralPath $Dir -Recurse -File | ForEach-Object { $b[$_.FullName] = "$($_.Length)|$($_.LastWriteTime.ToString('s'))" }
      $changes = @()
      foreach ($k in ($b.Keys | Sort-Object)) {
        if (-not $a.ContainsKey($k)) { $changes += "[新增] $(Rel $k)" } elseif ($a[$k] -ne $b[$k]) { $changes += "[修改] $(Rel $k)" }
      }
      foreach ($k in ($a.Keys | Sort-Object)) { if (-not $b.ContainsKey($k)) { $changes += "[删除] $(Rel $k)" } }
      Write-Output '== 改动清单'
      if ($changes) { $changes } else { Write-Output '[无改动]' }
      if ($hashes.Count) {
        Write-Output '== 指纹核对'
        foreach ($k in $hashes.Keys) {
          if (-not (Test-Path -LiteralPath $k)) { Write-Output "[不通过] $(Rel $k) | 文件不见了"; $fail++; continue }
          if ((Get-FileHash -LiteralPath $k -Algorithm SHA256).Hash -eq $hashes[$k]) { Write-Output "[通过] $(Rel $k) | 指纹一致"; $pass++ }
          else { Write-Output "[不通过] $(Rel $k) | 指纹变了"; $fail++ }
        }
      }
    }
    if ($Checks) {
      Write-Output '== 验收标准'
      $dirQ = (Resolve-Path -LiteralPath $Dir).Path.Replace("'", "''")
      foreach ($line in [IO.File]::ReadAllLines($Checks, $utf8)) {
        $t = $line.Trim()
        if (-not $t -or $t.StartsWith('#')) { continue }
        $i = $t.IndexOf(' :: ')
        if ($i -lt 0) { Write-Output "[格式错误] $t | 缺少分隔符 ' :: '"; $fail++; continue }
        $name = $t.Substring(0, $i).Trim(); $cmdText = $t.Substring($i + 4).Trim()
        if ($name -like '人工*') { Write-Output "[人工] $cmdText"; $manual++; continue }
        $wrap = @"
`$ErrorActionPreference = 'Stop'
[Console]::OutputEncoding = New-Object System.Text.UTF8Encoding `$false
Set-Location -LiteralPath '$dirQ'
`$global:LASTEXITCODE = 0
try { `$r = @(& { $cmdText }) } catch { Write-Output ('出错：' + `$_.Exception.Message); exit 1 }
`$r | ForEach-Object { "`$_" }
if (`$global:LASTEXITCODE -ne 0) { exit `$global:LASTEXITCODE }
if (`$r.Count -gt 0 -and `$r[-1] -is [bool] -and -not `$r[-1]) { exit 1 }
exit 0
"@
        $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($wrap))
        $ErrorActionPreference = 'Continue'
        $o = @(& powershell.exe -NoProfile -NonInteractive -ExecutionPolicy Bypass -EncodedCommand $enc 2>$null)
        $ok = ($LASTEXITCODE -eq 0)
        $ErrorActionPreference = 'Stop'
        $ev = ($o | Where-Object { "$_".Trim() } | Select-Object -Last 1)
        $ev = "$ev".Trim(); if ($ev.Length -gt 150) { $ev = $ev.Substring(0, 150) + '…' }
        if (-not $ev) { $ev = "退出码 $LASTEXITCODE" }
        if ($ok) { Write-Output "[通过] $name | $ev"; $pass++ } else { Write-Output "[不通过] $name | $ev"; $fail++ }
      }
    }
    $sum = "== 结果：{0} 项通过，{1} 项不通过，{2} 项需人工查看" -f $pass, $fail, $manual
    Write-Output $sum
    $src = $Checks; if (-not $src) { $src = $Before }
    if ($src -and -not $NoLog) { Add-Task (Split-Path -Parent $src) ("- 检查（{0}）：{1}" -f (Now), $sum.TrimStart('= ')) }
    if ($fail -gt 0) { exit 1 }
  }

  'note' {
    Need 'Task' $Task; Need 'Text' $Text
    if ($Kind -eq 'deliver') {
      $n = 1 + (Count-Task $Task '^### 第\d+轮交付')
      Add-Task $Task ("### 第{0}轮交付给用户（{1}）`n`n{2}" -f $n, (Now), $Text)
      Write-Output "已记录：第${n}轮交付。"
      if ($n -ge 2) {
        $f = Join-Path $Task 'task.md'
        $ids = @([IO.File]::ReadAllLines($f, $utf8) | Where-Object { $_ -match '^- 对话编号：' })
        $cid = '（见档案）'; if ($ids.Count) { $cid = $ids[-1].Substring(7).Trim() }
        $name = Split-Path -Leaf $Task
        Write-Output '请把下面这段原样附在汇报最后：'
        Write-Output '---'
        Write-Output '如果还需要下一轮修改：先在输入框输入 /context 看一下对话占用。超过约15万 token（或者论文这类每轮都要整章重读的任务）时，建议先减少对话长度，二选一；占用不大就直接在这里提意见，换会话反而多花一笔重建缓存的钱。'
        Write-Output "1. 在输入框输入：/compact 保留：任务简称 $name、档案 $f、执行方对话编号 $cid、用户提过的全部修改意见、尚未解决的问题；过程细节可以省略"
        Write-Output "2. 或者开一个新会话，粘贴：继续协同 $name，档案在 $f 。本轮意见：____"
      }
    } elseif ($Kind -eq 'confirm') {
      Add-Task $Task ("### 用户确认方案（{0}）`n`n{1}" -f (Now), $Text)
      Write-Output '已记录用户确认，可以调用执行方。'
    } elseif ($Kind -eq 'feedback') {
      Add-Task $Task ("### 用户意见（{0}）`n`n{1}" -f (Now), $Text)
      Write-Output '已记录用户意见。'
    } else {
      Add-Task $Task ("### 备注（{0}）`n`n{1}" -f (Now), $Text)
      Write-Output '已记录备注。'
    }
  }
}
