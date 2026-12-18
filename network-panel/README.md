# 网络分流面板

> 状态：已整理　·　介绍页：https://cyjnet.top/ideas/network-panel/

给 Windows 上的 Clash Verge Rev 配一个独立管理小窗口：随时看各条线路通不通、每个软件和网站此刻走哪条线和哪个节点、自己在界面里增删改分流规则（改动前自动走备份、隔离验证、抽查与失败回滚），也可以指定一条线路或节点单独开一个 Edge 窗口。

页面截图与图文介绍见上方介绍页链接；本地也可以直接用 `--demo` 演示模式预览完整界面。

**这份说明也是写给 AI 看的。** 如果你已经在 Clash Verge Rev 里搭好了自己的分流方案（例如配套的 `network-split` 方案），可以把本文件夹和你的代理组名清单交给 AI 编程助手，让它照第五节帮你生成本机专属的 `netpanel_config.json`。本仓库不含任何真实节点、订阅链接、服务器地址或密钥。

---

## 一、能做什么

| 模块 | 解决什么问题 |
| --- | --- |
| 线路连通图与诊断报告 | 一眼看出国内直连、默认线路、固定线路各段通不通；固定线路不通时“诊断报告”按钮变红，点一下自动排查并生成脱敏报告，可直接复制给 AI 定位 |
| 实时流向表 | 按“程序 + 网站 / 按程序 / 按网站”实时查看每个软件和网站走的线路、节点与倍率、最近一次测速延迟；带任务管理器同款程序名和图标，支持鼠标悬停自动暂停刷新与右键直接改规则 |
| 分流列表管理 | 按线路分组展示全部规则，支持搜索、“只看正在用的”、“最近修改”筛选和一键恢复；改线路、删规则、加网站、加程序（支持 `.lnk` 快捷方式）先放进“待应用”列表，点“应用”时按安全流程一次生效 |
| 特定节点窗口 | 选一条线路（直连 / 固定线路 / 订阅里的具体节点），单独开一个与日常浏览器隔离的 Edge 窗口，该窗口所有流量只走所选线路，关窗口后自动清理临时内核 |
| 托盘与单实例 | 左下角齿轮可设关闭窗口时直接退出或缩到右下角托盘；正式模式下只允许开一个窗口，重复启动会把已有窗口叫到前面 |

---

## 二、需要准备

- Windows 10 / 11。
- 已安装并正在运行的 [Clash Verge Rev](https://github.com/clash-verge-rev/clash-verge-rev)（内核为 Mihomo，处于系统代理的规则模式）。
- Python 3.10 及以上版本。
- 安装依赖：

```powershell
pip install -r requirements.txt
```

依赖清单：`PySide6`（界面）、`PyYAML`（读写配置）、`psutil`（特定节点页追踪 Edge 和私有内核进程）。

---

## 三、先用演示模式看效果

不用配置 Clash、也不连网，直接用内置虚构数据启动三个标签页体验完整界面：

```powershell
python netpanel.pyw --demo
```

演示模式下所有数据（国内直连 / 默认线路 / 固定线路、常见网站与软件、一条故意标红的固定线路与可点击的诊断报告、虚构的特定节点窗口）都放在内存里；点击“应用”“更新节点”“用 Edge 打开”等按钮只会弹提示，不会改动任何本地文件或连接 Clash。

如果需要做无界面自检（例如 CI 或部署验证）：

```powershell
$env:QT_QPA_PLATFORM = 'offscreen'
python netpanel.pyw --demo --selftest
```

返回退出码 `0` 说明界面与演示数据初始化正常。

---

## 四、把你自己的分流方案套进来

把项目根目录的 `netpanel_config.example.json` 复制成 `netpanel_config.json`（该文件已被 `.gitignore` 忽略，不会进 Git），再按你的 Clash 分流方案逐项填写。

正式启动：

```powershell
pythonw netpanel.pyw
```

调试或看命令行报错时，用 `python netpanel.pyw`；也可以通过 `--config <路径>` 指定其他配置文件，或用 `python -m netpanel.cli` 做只读自检。

### 配置项逐项说明

| 字段 | 必填 | 说明 |
| --- | --- | --- |
| `app_name` | 否 | 窗口与侧边栏显示的程序名，默认 `网络分流面板` |
| `instance_name` | 否 | 单实例命名管道名，默认 `netpanel` |
| `clash_dir` | 否 | Clash Verge Rev 数据目录；留空自动找 `%APPDATA%\io.github.clash-verge-rev.clash-verge-rev` |
| `active_profile` | 否 | 期望的活动配置名；填写后仅当 Clash 当前选中该配置时才允许写入修改，留空则不限制 |
| `mihomo_exe` | 否 | `verge-mihomo.exe` 路径（用于隔离验证与特定节点私有内核）；留空自动查找常见安装目录 |
| `edge_exe` | 否 | `msedge.exe` 路径（用于“特定节点”页）；留空自动查找 |
| `ports` | 否 | `mixed` 主入口端口（默认 `7897`）、`fixed` 固定线路专用入口端口（默认 `7890`） |
| `lines` | 是 | 定义面板里的三条线路：角色 `role` 分别为 `direct`（直连）、`subscription`（订阅，可开启 `selectable: true` 选节点并指定 `provider` 和 `auto_choices`）、`fixed`（固定线路，可填 `expected_node` 用于重载后核对）；可自定义 `name`、`display_name`、`color`、`badge_text`、`groups` |
| `group_labels` | 否 | Clash 分组名到中文说明的映射 |
| `locked` | 否 | 锁定项保护配置：`label`（提示称呼）、`keywords` / `processes` / `domains`（命中即锁定，界面禁止修改与删除）、`process_samples`（用于检查正则是否可能误伤锁定程序）、`required_group`（锁定项必须走的分组）、`ports`（专用端口）、`probes`（应用写入前后探测用的程序/域名/端口/期望分组列表）。不需要锁定保护时全部留空列表即可 |
| `diagnose.direct_sites` | 否 | 国内直连测速用的网站列表（不走代理，直接 HTTPS HEAD 测速） |
| `diagnose.delay_url` | 否 | 节点测速 URL，默认 `https://www.gstatic.com/generate_204` |
| `diagnose.exit_check` | 否 | 出口一致性检查：`enabled`、`url`（默认 cloudflare trace）、`fixed_port`、`default_port`、`expected_exit_file`（本机文本文件，第一行写固定线路预期出口 IP；留空则跳过比对；输出只显示 `True / False`，不打印 IP） |
| `diagnose.relay_check` | 否 | 可选的“中转线路两段检测”：默认 `enabled: false`（不填直接跳过，连通图只画单段）。如果你的固定线路是“本机 → 中转节点 → 上游 SOCKS5 代理”，可设 `enabled: true` 并填 `ssh_config` 与 `ssh_host`，在“详细检测（SSH）”时登录中转机只读检查服务进程、监听端口和上游连通 |
| `log_file` | 否 | 每次应用改动后追加一行脱敏 Markdown 记录的文件路径；留空则不写 |

### 配套 `network-split` 方案的完整配置示例

如果你的 Clash 配置是照同仓库 `network-split` 模板搭的（分组为 `Fixed`、`Default`、`CN-Smart`、`Store-JP`，订阅提供者为 `Sub`，主端口 `7897`，专用端口 `7890`），可以直接使用以下配置（按实际情况替换 `<尖括号>` 内容）：

```json
{
  "app_name": "网络分流面板",
  "instance_name": "netpanel",
  "clash_dir": "",
  "active_profile": "<你在 Clash Verge Rev 里新建的本地配置名>",
  "mihomo_exe": "",
  "edge_exe": "",
  "ports": {
    "mixed": 7897,
    "fixed": 7890
  },
  "lines": [
    {
      "id": "direct",
      "name": "直连",
      "display_name": "国内直连",
      "role": "direct",
      "color": "#ECFDF3",
      "badge_text": "#15803D",
      "groups": ["DIRECT", "CN-Smart"],
      "default_group": "DIRECT",
      "selectable": false
    },
    {
      "id": "default",
      "name": "默认线路",
      "display_name": "默认线路",
      "role": "subscription",
      "color": "#EFF6FF",
      "badge_text": "#1D4ED8",
      "groups": ["Default", "Store-JP"],
      "default_group": "Default",
      "provider": "Sub",
      "selectable": true,
      "auto_choices": [
        {"group": "Store-JP", "label": "日本（自动）"},
        {"group": "Default", "label": "自动（不指定）"}
      ]
    },
    {
      "id": "fixed",
      "name": "固定线路",
      "display_name": "固定线路",
      "role": "fixed",
      "color": "#FFF7ED",
      "badge_text": "#C2410C",
      "groups": ["Fixed"],
      "default_group": "Fixed",
      "expected_node": "Fixed-Node",
      "selectable": false
    }
  ],
  "group_labels": {
    "DIRECT": "国内直连（固定）",
    "CN-Smart": "国内直连（自动）",
    "Default": "默认线路（自动）",
    "Store-JP": "默认线路·日本",
    "Fixed": "固定线路",
    "REJECT": "拒绝"
  },
  "locked": {
    "label": "重点应用",
    "keywords": ["<重点应用关键词>", "<重点应用域名>"],
    "processes": ["<重点应用A.exe>"],
    "process_samples": ["<重点应用A.exe>"],
    "domains": ["<重点应用域名>"],
    "required_group": "Fixed",
    "ports": [7890],
    "probes": [
      {"process": "<重点应用A.exe>", "host": "<重点应用域名>", "port": "mixed", "group": "Fixed"},
      {"process": "probe.exe", "host": "<重点应用域名>", "port": "fixed", "group": "Fixed"}
    ]
  },
  "diagnose": {
    "direct_sites": [
      {"label": "百度", "host": "www.baidu.com"},
      {"label": "腾讯", "host": "www.qq.com"},
      {"label": "B 站", "host": "www.bilibili.com"}
    ],
    "delay_url": "https://www.gstatic.com/generate_204",
    "exit_check": {
      "enabled": true,
      "url": "https://www.cloudflare.com/cdn-cgi/trace",
      "fixed_port": 7890,
      "default_port": 7897,
      "expected_exit_file": "<保存固定线路预期出口的文件路径，可选>"
    },
    "relay_check": {
      "enabled": false,
      "label": "中转节点",
      "upstream_label": "固定出口",
      "ssh_exe": "C:\\Windows\\System32\\OpenSSH\\ssh.exe",
      "ssh_config": "",
      "ssh_host": ""
    }
  },
  "log_file": ""
}
```

---

## 五、安全设计

1. **锁定项保护**：`locked` 中登记的程序、域名和关键词在界面里标为“锁定”，禁止修改线路和删除；排在锁定规则之前且可能抢先命中锁定流量的规则标为“受保护”，同样禁止改动。面板新增的规则一律插入到最后一条锁定规则之后的专用注释块内。
2. **固定写入流程（`apply.py`）**：
   - **静态核对**：`rules_write.build()` 逐行改写规则与分组，确认除目标段以外的配置内容一字未变，且锁定流量顺序未受影响。
   - **自动备份**：将改前与候选的活动配置本体、规则覆盖、分组覆盖和运行配置备份至 `<Clash 数据目录>\split-backups\netpanel-<UTC时间>\`。
   - **基线检查**：先在正式端口确认锁定项流量当前走对；不对则直接中止。
   - **隔离验证**：在独立临时端口（`17999` / `17898`，监听器端口 `+10000`）启动临时 `verge-mihomo.exe`，先 `-t` 语法校验，再实际探测锁定项和新规则的命中去向。
   - **热加载与抽查**：确认验证期间原文件未被其他程序改动后写入并 `PUT /configs?force=true` 热加载，恢复重载前的分组选择，再次抽查正式端口和固定线路出口（若配置了预期出口文件）。
   - **失败自动回滚**：写入、重载或抽查任一环节失败，立即写回备份文件并重新加载。
3. **脱敏处理（`safe.py`）**：界面文案、错误提示、命令行自检、诊断报告和改动记录在输出前都会经过 `safe.redact()`，自动替换 IPv4/IPv6 地址、URL 以及运行时登记过的控制接口 secret、节点服务器地址和预期出口 IP；出口比对只显示 `True / False`。
4. **最小权限控制接口（`clash_api.py`）**：只放行 `GET`、单条连接 `DELETE /connections/<id>` 以及两种 `PUT`（重载配置、切换分组），拒绝其他写操作。

---

## 六、运行测试

项目自带离线单元测试（不连接 Clash、不读本机配置，所有测试地址均使用文档保留段）：

```powershell
python -m unittest discover -s tests -v
```

---

## 七、文件说明

| 路径 | 说明 |
| --- | --- |
| `netpanel.pyw` | 启动入口：命令行参数（`--demo`、`--selftest`、`--config`）、Windows 任务栏图标与单实例保护 |
| `netpanel_config.example.json` | 方案配置模板（复制为 `netpanel_config.json` 后填写） |
| `requirements.txt` | Python 依赖清单 |
| `assets/flame.ico` | 窗口与托盘图标 |
| `netpanel/config.py` | 唯一配置入口：读取、合并、路径自动查找 |
| `netpanel/demo.py` | 演示模式内置配置、假控制接口、虚构诊断/流向/规则数据与演示图标 |
| `netpanel/clash_api.py` | Clash Verge Rev 命名管道 HTTP 客户端（白名单限制） |
| `netpanel/config_read.py` | 只读解析活动配置、规则来源、锁定/系统分类、人话描述与搜索匹配 |
| `netpanel/rules_write.py` | 纯文本规则与“选-”分组改动规划、锁定项静态核对与按行 YAML 修改 |
| `netpanel/apply.py` | 备份 → 隔离内核验证 → 热加载 → 正式抽查 → 失败回滚与改动记录 |
| `netpanel/diagnose.py` | 线路连通诊断、出口 True/False 核对、可选中转两段 SSH 检测与诊断报告生成 |
| `netpanel/nodes.py` | 节点地区/倍率解析、`NodeIndex` 链路归类、目标健康与延迟查询 |
| `netpanel/flows.py` | `/connections` 连接汇总、下载速率与命中规则映射 |
| `netpanel/refresh_nodes.py` | 自动分组分层测速换节点，并断开卡在失效订阅节点上的旧连接 |
| `netpanel/edge_line.py` | 特定节点功能：私有内核启停、Edge 隔离配置启动、出口探测与窗口巡查 |
| `netpanel/lines_tab.py` | “特定节点”标签页界面 |
| `netpanel/ui.py` | 主窗口、“诊断与流向”页、“分流列表”页、设置弹窗与系统托盘 |
| `netpanel/style.py` | 统一浅色卡片式界面主题与自定义委托绘制 |
| `netpanel/choices.py` | “选-”分组节点选择持久化与重载后恢复 |
| `netpanel/recent.py` | 从备份和切换记录识别最近修改的规则并支持一键恢复 |
| `netpanel/appinfo.py` | 读取实时流向程序的任务管理器名称与宿主进程追踪 |
| `netpanel/procnames.py` | 匹配规则中程序条件的任务管理器显示名 |
| `netpanel/winicon.py` | 直接从 exe/dll 提取程序图标（避免加载系统外壳扩展） |
| `netpanel/safe.py` | 文本脱敏与敏感串登记 |
| `netpanel/bjtime.py` | 统一北京时间格式化与运行时间计算 |
| `netpanel/app_settings.py` | 面板界面偏好（关闭时退出或缩到托盘）读写 |
| `netpanel/cli.py` | 命令行只读自检工具 |
| `tests/` | 离线单元测试（覆盖配置、演示模式、脱敏、规则保护、分组、诊断报告、特定节点等） |
