# 网络分流

> 状态：已整理　·　介绍页：[Cyj's World · 想法 · 网络分流](https://cyjnet.top/ideas/network-split/)

在一台 Windows 电脑上，让不同的软件和网站各走各的线路：国内应用直连，普通海外网站走默认线路，要求固定地区的重点应用始终走同一个出口；再用 Windows 防火墙兜底，代理没生效时宁可断网，也不悄悄换线路。

**这份说明也是写给 AI 看的。** 把整份文件交给能在本机运行命令的 AI 编程助手（如 Claude Code），说“照这份说明帮我在这台电脑上部署网络分流”，它可以按第四节一步步做。文中的配置和脚本都是模板，`<尖括号>` 里的内容要换成你自己的。

本文件夹只有思路和模板，不含任何真实的节点、订阅链接、服务器地址或密钥。

---

## 一、做完以后是什么样

| 效果 | 怎么做到的 |
| --- | --- |
| 国内国外各走各的路，不用来回开关全局代理 | Clash Verge Rev 按“程序 + 网站”写规则分流 |
| 重点应用直接进固定线路，规则写错也影响不到 | 单独开一个“专用入口”端口，不看规则，进来就走固定线路 |
| 宁可断网，也不走错线 | Windows 防火墙禁止重点应用直接连外网，只能经过本机 Clash |
| 打开前先自检 | 启动脚本先查端口、出口、防火墙，通过才打开；网站可一键打开检测页人工核对 |

## 二、需要准备

- Windows 10 / 11，有管理员权限（加防火墙规则要用）。
- [Clash Verge Rev](https://github.com/clash-verge-rev/clash-verge-rev)（内核是 Mihomo，安装目录里的 `verge-mihomo.exe`）。
- 一个代理订阅：作为“默认海外线路”。
- （可选）一个**出口固定**的节点：作为“固定线路”，给要求固定地区的应用用，例如自建 VPS、静态住宅代理。没有的话，可以先从订阅里挑一个固定节点代替。
- 记下每个线路的用途：哪些程序、哪些网站走哪条线（见第四节第 0 步）。

## 三、整体思路

可以把它想成“分拣中心 + 门卫”：

- **分拣中心（Clash）**：程序把请求交给本机 Clash 的某个端口，Clash 再按“端口”或“规则”决定走哪条线路。
- **门卫（Windows 防火墙）**：对必须走固定线路的程序，禁止它们绕开 Clash 直接上网。万一程序没读到代理设置，结果是“断网”，而不是“悄悄走了别的线路”。防火墙的出站阻止规则不拦本机回环（连 `127.0.0.1`），所以这些程序仍能把请求交给 Clash。

### 线路（Clash 代理组）

| 代理组 | 类型 | 用途 |
| --- | --- | --- |
| `Fixed` | 手动选择，只放出口固定的节点 | 重点应用、要求固定地区的网站。**不加 DIRECT、不加别的节点：不通就断** |
| `Default` | 自动回退（订阅里的节点） | 没写规则的海外网站，也是兜底 |
| `CN-Smart` | 测速择优：直连 或 `Default` | 国内网站和国内 IP |
| `Store-JP`（可选） | 自动回退（订阅里的日本节点） | 例：微软商店想看日区应用 |

### 本机端口（只监听 127.0.0.1）

| 端口 | 怎么分 | 给谁用 |
| --- | --- | --- |
| `7897` 主入口 | 按规则分流 | 系统代理、浏览器日常、大多数软件 |
| `7890` 专用入口 | 不看规则，全部进 `Fixed` | 重点应用的命令行版、登录账号专用的浏览器 |

### 规则顺序（从上往下，命中第一条就停）

1. “程序 + 网站”的精确规则（如：只有 Edge 打开某网站时才走 `Fixed`）。
2. 必须直连的国内软件（微信、QQ 等，它们的语音视频要用 UDP，所以排在下一条前面）。
3. 其余 UDP 一律拒绝：挡住 QUIC、WebRTC 这类绕开代理的流量。
4. 重点应用按程序名固定到 `Fixed`，它们的网站域名也固定到 `Fixed`。
5. 指定直连的国内网站；国内域名库、国内 IP 库走 `CN-Smart`。
6. 其余全部走 `Default`。

---

## 四、部署步骤（给 AI 的执行顺序）

**执行前的约定（AI 必须遵守）：**

- 订阅链接、节点密钥、服务器地址由用户自己粘贴进配置文件；AI 不读取、不在对话里输出这些内容。核对时只输出代理组名、规则和“通 / 不通”。
- 每次修改前先备份；修改后先在隔离端口验证，再正式生效；失败就恢复备份。
- 不打开 TUN、不改服务器、不改 Windows 网卡设置，除非用户明确要求。
- 加防火墙规则前，向用户确认程序清单，并提醒要用管理员身份运行。

### 第 0 步：向用户确认

逐项问清楚，整理成一张表再动手：

1. 订阅已经在 Clash Verge Rev 里能用了吗？固定线路用哪个节点（节点参数由用户自己填）？
2. 固定线路的预期出口 IP 是多少（用来自检）？
3. 哪些**程序**要走固定线路？给出 exe 的完整路径（如 `C:\Users\…\AppData\Local\AppA\AppA.exe`）。
4. 哪些**网站**要走固定线路？是所有程序访问都走，还是只限某个浏览器？
5. 哪些国内软件、网站要固定直连？
6. 哪些程序要通过专用入口（7890）启动？

### 第 1 步：Clash Verge Rev 基础设置

在 Clash Verge Rev 界面里：

- 模式：**规则**；开启**系统代理**；**关闭 TUN**。
- 设置 → Clash 设置：混合代理端口 `7897`；**关闭“局域网连接”**；**关闭 IPv6**（这个开关会覆盖配置文件里的 `ipv6`，两边都要是关）。

### 第 2 步：备份

Clash Verge Rev 的数据目录是 `%APPDATA%\io.github.clash-verge-rev.clash-verge-rev`：

- `profiles.yaml`：记录有哪些配置、当前选中哪一个；
- `profiles\` 里是各个配置的源文件；
- `clash-verge.yaml` 是运行时自动生成的，**不要直接改它**，改了也会被覆盖。

```powershell
$d = "$env:APPDATA\io.github.clash-verge-rev.clash-verge-rev"
$b = "$d\split-backups\$(Get-Date -Format yyyyMMdd-HHmmss)"
New-Item -ItemType Directory -Force $b | Out-Null
Copy-Item "$d\profiles.yaml", "$d\profiles" -Destination $b -Recurse
"已备份到 $b"
```

### 第 3 步：写配置

在 Clash Verge Rev 的“订阅”页**新建一个本地配置**（类型选 Local），用下面的模板作为它的内容。订阅通过 `proxy-providers` 引入，这样订阅更新不会冲掉自己写的规则。

```yaml
mode: rule
log-level: info
ipv6: false
allow-lan: false

# 专用入口：不看规则，全部送进 Fixed
listeners:
  - name: fixed-entry
    type: mixed
    listen: 127.0.0.1
    port: 7890
    udp: false
    proxy: Fixed

# 出口固定的节点（例子是 VLESS + REALITY，按自己的节点类型改写）
proxies:
  - name: Fixed-Node
    type: vless
    server: <服务器地址>
    port: 443
    uuid: <UUID>
    network: tcp
    tls: true
    udp: false
    flow: xtls-rprx-vision
    servername: <REALITY 伪装域名>
    client-fingerprint: chrome
    reality-opts:
      public-key: <公钥>
      short-id: <short-id>

# 订阅（链接由用户自己粘贴）
proxy-providers:
  Sub:
    type: http
    url: <订阅链接>
    path: ./proxy_providers/sub.yaml
    interval: 21600
    health-check:
      enable: true
      url: https://www.gstatic.com/generate_204
      interval: 300

proxy-groups:
  - name: Fixed            # 只放出口固定的节点，不通就断
    type: select
    proxies: [Fixed-Node]
  - name: Default
    type: fallback
    use: [Sub]
    url: https://www.gstatic.com/generate_204
    interval: 120
  - name: CN-Smart
    type: url-test
    proxies: [DIRECT, Default]
    url: https://www.gstatic.cn/generate_204
    interval: 300
    tolerance: 30
  - name: Store-JP         # 可选：不需要就删掉这一组和对应规则
    type: fallback
    use: [Sub]
    filter: (?i)(日本|Japan|\bJP\b)
    url: https://www.gstatic.com/generate_204
    interval: 120

# 国内域名库、国内 IP 库（MetaCubeX 维护），经 Default 下载
rule-providers:
  cn-domain:
    type: http
    behavior: domain
    format: mrs
    path: ./rules/cn-domain.mrs
    url: https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geosite/cn.mrs
    interval: 86400
    proxy: Default
  cn-ip:
    type: http
    behavior: ipcidr
    format: mrs
    path: ./rules/cn-ip.mrs
    url: https://raw.githubusercontent.com/MetaCubeX/meta-rules-dat/meta/geo/geoip/cn.mrs
    interval: 86400
    proxy: Default

rules:
  # 1. 程序 + 网站：只有 Edge 打开这个网站时走 Fixed
  - AND,((PROCESS-NAME,msedge.exe),(NETWORK,tcp),(DST-PORT,443),(DOMAIN-SUFFIX,<要求固定地区的网站>)),Fixed
  - PROCESS-NAME,WinStore.App.exe,Store-JP
  # 2. 必须直连的国内软件，放在 UDP 拒绝之前
  - PROCESS-NAME,Weixin.exe,DIRECT
  - PROCESS-NAME,WeChat.exe,DIRECT
  - PROCESS-NAME,QQ.exe,DIRECT
  # 3. 其余 UDP 一律拒绝（挡 QUIC / WebRTC 绕路）
  - NETWORK,udp,REJECT
  # 4. 重点应用：程序名和它的网站都固定到 Fixed
  - PROCESS-NAME,<重点应用A.exe>,Fixed
  - DOMAIN-SUFFIX,<重点应用A的网站域名>,Fixed
  # 5. 国内网站
  - DOMAIN-SUFFIX,bilibili.com,DIRECT
  - RULE-SET,cn-domain,CN-Smart
  - RULE-SET,cn-ip,CN-Smart
  # 6. 兜底
  - MATCH,Default
```

说明：

- `PROCESS-NAME` 按 exe 文件名匹配；同名程序要区分时改用 `PROCESS-PATH-REGEX`，如 `PROCESS-PATH-REGEX,(?i)^C:\\Program Files\\Tencent\\.*,DIRECT`。
- “所有 UDP 拒绝”会影响网页里的语音视频通话（如 Google Meet）。需要时把对应程序的规则加到第 3 条之前。
- 如果主力配置必须是订阅本身（不能用本地配置），就把规则写进该订阅的“编辑规则”（加在最前面），代理组写进“编辑代理组”。

### 第 4 步：先检查、再隔离验证

1. **检查配置能否加载**（`-t` 只检查，不启动）：

   ```powershell
   & "C:\Program Files\Clash Verge\verge-mihomo.exe" -t -d "$env:TEMP\split-test" -f "<配置文件路径>"
   ```

   看到 `test is successful` 才继续。

2. **隔离验证**：复制一份配置，把端口改成不冲突的测试端口（`mixed-port: 17898`，专用入口改 `17890`，加 `external-controller: 127.0.0.1:17999`），单独启动一个测试内核，正式的 Clash 不受影响：

   ```powershell
   $t = "$env:TEMP\split-test"; New-Item -ItemType Directory -Force $t | Out-Null
   $p = Start-Process "C:\Program Files\Clash Verge\verge-mihomo.exe" -ArgumentList "-d `"$t`" -f `"$t\test.yaml`"" `
        -RedirectStandardOutput "$t\out.log" -RedirectStandardError "$t\err.log" -PassThru -WindowStyle Hidden
   Start-Sleep 5
   curl.exe -s -o NUL -w "%{http_code}`n" -x http://127.0.0.1:17898 https://www.bilibili.com
   curl.exe -s -x http://127.0.0.1:17890 https://api.ipify.org     # 应为固定线路的出口 IP
   Select-String -Path "$t\out.log" -Pattern "match" | Select-Object -Last 10   # 看每个请求命中了哪条规则、用了哪个组
   Stop-Process -Id $p.Id
   ```

   日志里每个请求会有一行 `match 规则 using 代理组`，逐条核对和第 0 步的表一致。按程序名的规则用 `curl` 测不到，留到第 5 步用真实程序测。

### 第 5 步：正式生效并抽查

1. 在 Clash Verge Rev 的“订阅”页选中这个本地配置，让它生效。
2. 抽查（只输出通不通、出口地区，不输出订阅和密钥）：

   ```powershell
   curl.exe -s -x http://127.0.0.1:7890 https://api.ipify.org                       # 专用入口：固定出口 IP
   curl.exe -s -x http://127.0.0.1:7897 https://www.cloudflare.com/cdn-cgi/trace    # 主入口：看 ip= 和 loc=
   curl.exe -s -o NUL -w "%{http_code}`n" -x http://127.0.0.1:7897 https://www.baidu.com
   ```

3. 让用户打开重点应用和常用网站，在 Clash Verge Rev 的“连接”页核对每条连接的规则和线路。
4. 有任何一项不对：把第 2 步的备份复制回去，在“订阅”页重新选中原来的配置。

### 第 6 步：让程序走专用入口

不看规则、直接进固定线路的启动方式（把下面的路径换成实际的）：

```powershell
# 命令行程序：用环境变量指定代理
$env:HTTP_PROXY  = 'http://127.0.0.1:7890'
$env:HTTPS_PROXY = 'http://127.0.0.1:7890'
$env:ALL_PROXY   = 'http://127.0.0.1:7890'
$env:NO_PROXY    = 'localhost,127.0.0.1'
& '<重点应用B.exe>'

# 登录账号专用的浏览器：单独的用户目录，和日常浏览互不串号
& 'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe' --proxy-server="http://127.0.0.1:7890" --user-data-dir="$env:LOCALAPPDATA\EdgeLogin"
```

Electron 做的桌面程序一般也认 `--proxy-server=` 参数。

### 第 7 步：防火墙兜底（管理员）

保存为 `firewall-block.ps1`（本节和第 8 节的脚本都要存成 **带 BOM 的 UTF-8**，否则 Windows PowerShell 5.1 读中文会乱码；脚本字符串里也不要用中文弯引号，5.1 会把它当成英文引号），把 `$Apps` 换成第 0 步确认的程序清单，用**管理员 PowerShell** 运行：

```powershell
# 用法：.\firewall-block.ps1          添加 / 重建规则
#       .\firewall-block.ps1 -Check   只检查（不需要管理员）
#       .\firewall-block.ps1 -Remove  撤销
param([switch]$Check, [switch]$Remove)
$Prefix = 'Split-Block-'
$Apps = @(
    @{ Name = 'AppA'; Path = '<重点应用A.exe 的完整路径>' }
    @{ Name = 'AppB'; Path = '<重点应用B.exe 的完整路径>' }
)
$bad = 0
if ($Check -and (Get-NetFirewallProfile | Where-Object { -not $_.Enabled })) { 'BAD Windows 防火墙没有全部开启'; $bad++ }
foreach ($a in $Apps) {
    $name = $Prefix + $a.Name
    $rule = Get-NetFirewallRule -Name $name -ErrorAction SilentlyContinue
    if ($Remove) { if ($rule) { $rule | Remove-NetFirewallRule; "已移除 $name" }; continue }
    if ($Check) {
        $prog = if ($rule) { ($rule | Get-NetFirewallApplicationFilter).Program }
        $ok = $rule -and "$($rule.Enabled)" -eq 'True' -and "$($rule.Action)" -eq 'Block' -and
              "$($rule.Direction)" -eq 'Outbound' -and $prog -eq $a.Path -and (Test-Path $a.Path)
        if ($ok) { "OK  $name" } else { "BAD $name"; $bad++ }
        continue
    }
    if (-not (Test-Path $a.Path)) { "找不到程序，跳过：$($a.Path)"; $bad++; continue }
    if ($rule) { $rule | Remove-NetFirewallRule }
    New-NetFirewallRule -Name $name -DisplayName $name -Description '禁止绕过本机 Clash 直接联网' `
        -Direction Outbound -Action Block -Program $a.Path -Profile Any -Enabled True | Out-Null
    "已添加 $name -> $($a.Path)"
}
exit $bad
```

加好以后验证：重点应用在 Clash 开着时能正常用；临时关掉系统代理再打开它，应当连不上（而不是能连上）。验证完记得把系统代理开回来。

**程序更新后要复查**：不少程序更新后安装路径会带新版本号，旧规则就对不上了。运行 `.\firewall-block.ps1 -Check`，有 `BAD` 就以管理员重新运行一次。也可以用“任务计划程序”在每次登录时以最高权限运行它，自动重建。

### 第 8 步：启动前自检

保存为 `start-checked.ps1`，和 `firewall-block.ps1` 放在同一个文件夹；同目录新建 `expected-ip.txt`，里面只写固定线路的预期出口 IP。

```powershell
# 启动前自检：全部通过才打开程序；不通过就弹窗说明，并可打开检测网页
# 用法：powershell -ExecutionPolicy Bypass -WindowStyle Hidden -File start-checked.ps1 -App "<程序路径>"
#       加 -NoUi 只在命令行输出结果（给 AI 验证用，不打开程序）
param(
    [Parameter(Mandatory = $true)][string]$App,
    [string]$AppArgs,
    [int[]]$Ports = @(7897, 7890),
    [int]$FixedPort = 7890,
    [string]$TestPage = 'https://browserleaks.com/ip',
    [switch]$NoUi
)
$lines = New-Object System.Collections.Generic.List[string]
$ok = $true
function Add-Result([bool]$pass, [string]$text) {
    $lines.Add($(if ($pass) { '√ ' } else { '× ' }) + $text)
    if (-not $pass) { $script:ok = $false }
}

# 1. 端口由 Clash 内核监听
foreach ($p in $Ports) {
    $c = Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue | Select-Object -First 1
    $n = if ($c) { (Get-Process -Id $c.OwningProcess -ErrorAction SilentlyContinue).ProcessName }
    Add-Result ($n -like '*mihomo*') ("端口 ${p}：" + $(if ($n) { "由 $n 监听" } else { '没有程序监听' }))
}
# 2. 固定线路出口
$f = Join-Path $PSScriptRoot 'expected-ip.txt'
$expected = if (Test-Path $f) { (Get-Content $f -Raw).Trim() } else { '' }
$ip = "$(curl.exe -s --max-time 8 -x "http://127.0.0.1:$FixedPort" https://api.ipify.org)".Trim()
if (-not $expected) { Add-Result $false '没有填写 expected-ip.txt' }
elseif ($ip -eq $expected) { Add-Result $true "固定线路出口正确：$ip" }
else { Add-Result $false "固定线路出口不对：得到 '$ip'，应为 $expected" }
# 3. 防火墙
$fw = & (Join-Path $PSScriptRoot 'firewall-block.ps1') -Check
Add-Result ($LASTEXITCODE -eq 0) ('防火墙：' + (($fw | ForEach-Object { "$_" }) -join '；'))

if ($NoUi) { $lines; if ($ok) { 'PASS' } else { 'FAIL' }; exit [int](-not $ok) }
if ($ok) {
    if ($AppArgs) { Start-Process -FilePath $App -ArgumentList $AppArgs } else { Start-Process -FilePath $App }
    exit 0
}
Add-Type -AssemblyName System.Windows.Forms
$msg = ($lines -join "`n") + "`n`n有 × 时不打开程序。`n点「是」打开检测网页核对出口、DNS、WebRTC；点「否」关闭。"
$r = [System.Windows.Forms.MessageBox]::Show($msg, '启动前检查没有通过', 'YesNo', 'Warning')
if ($r -eq 'Yes') { Start-Process $TestPage }
exit 1
```

给每个重点应用建一个“提醒版”桌面快捷方式，以后从它打开：

```powershell
$dir = '<两个脚本所在的文件夹>'
$app = '<重点应用A.exe 的完整路径>'
$s = (New-Object -ComObject WScript.Shell).CreateShortcut("$([Environment]::GetFolderPath('Desktop'))\重点应用A（提醒版）.lnk")
$s.TargetPath = 'powershell.exe'
$s.Arguments = "-ExecutionPolicy Bypass -WindowStyle Hidden -File `"$dir\start-checked.ps1`" -App `"$app`""
$s.IconLocation = $app
$s.Save()
```

验证：先运行 `.\start-checked.ps1 -App notepad.exe -NoUi`，应输出几行 `√` 和 `PASS`；再临时关掉 Clash Verge Rev 运行一次，应出现 `×` 和 `FAIL`。

**网站怎么查**：浏览器里的网站没法在打开前自动检查，可以打开检测网页（如 `https://browserleaks.com/ip`）人工核对三项：显示的 IP 是否为预期线路的出口，DNS 查询方是否在国外，WebRTC 是否暴露了本地真实 IP。

---

## 五、以后怎么维护

- **加网站、改线路**：每次都走“备份 → 隔离验证 → 正式生效 → 抽查 → 不对就恢复”，即第 2、4、5 步。
- **换了固定线路的节点**：更新 `expected-ip.txt`，否则自检不通过。
- **重点应用更新后**：运行 `firewall-block.ps1 -Check`，有 `BAD` 就重建。
- **Clash Verge Rev 更新或重启后**：确认 IPv6、局域网连接仍是关，专用入口 7890 仍在监听（运行一次自检即可）。
