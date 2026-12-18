# 公考背诵日历

> 状态：已上线　·　在线使用：[打开背诵日历](https://cyjnet.top/ideas/gongkao-calendar/app/公考背诵日历.html)　·　介绍页：[Cyj's World · 想法 · 公考背诵日历](https://cyjnet.top/ideas/gongkao-calendar/)

一个可以离线打开的行测背诵日历。日历已经排好每天要背的模块，点一下就进入自测：答案先遮住，自己写完再点开核对，就像写作业一样自己考自己。

整个日历是一个网页文件，不用安装软件、不用联网、不用登录。

---

## 一、怎么用

### 1. 在线用或下载

不想下载的话，直接打开 [在线版](https://cyjnet.top/ideas/gongkao-calendar/app/公考背诵日历.html) 就能用，错题记录同样保存在当前浏览器里。

想离线用就下载：在仓库首页点绿色的 **Code → Download ZIP** 下载整个仓库，解压后找到 `gongkao-calendar` 文件夹。只想用的话，保留下面两样就够了：

```text
公考背诵日历.html     ← 日历本体
content/              ← 数量关系、逻辑推理两个自测页
```

注意：`content` 文件夹必须和 `公考背诵日历.html` 放在同一个目录里，不然点“数量关系”“逻辑推理”会打不开。

### 2. 打开

双击 `公考背诵日历.html`，用 Chrome、Edge 等浏览器打开即可。

### 3. 日历怎么排

- 计划范围：2026 年 7 月 23 日到 2027 年 7 月 20 日。范围外的日子不显示任务。
- 两天一循环：

  | 第几天 | 背什么 |
  | --- | --- |
  | 第 1 天 | 数量关系 + 计算技巧 |
  | 第 2 天 | 逻辑推理 + 资料公式 |

- 今天的格子带蓝框，过去的日子显示为灰色。
- “今天”按北京时间计算，零点换到第二天，和电脑设置的时区无关（日期仍以电脑时钟为准）。

### 4. 各模块怎么背

| 模块 | 用法 |
| --- | --- |
| 数量关系 | 只给“利润率”“流水问题”这样的提示，自己先写公式，再点“显示答案”。可以一题一题看，也可以整行或全部一起看。每次打开题目顺序都会打乱。 |
| 计算技巧 | 百分数换成分数，点空白处看答案。没答上来就点“标记错题”，“错题统计”里能看到每道题一共错了几次。 |
| 逻辑推理 | 把“只有A才B”“除非A否则B”这类说法换成推理符号。题目每次重新排序，题里两个条件的位置也会随机交换。 |
| 资料公式 | 还在整理中，目前只有占位页面。 |

错题记录保存在当前浏览器里。换一个浏览器、换电脑，或者清除浏览数据后，记录就没了。

---

## 二、文件说明

```text
gongkao-calendar/
├─ 公考背诵日历.html        # 打包好的日历，双击就能用（由 src 自动生成，不要直接改）
├─ content/
│  ├─ 数量公式.html          # 数量关系自测页（可以直接改）
│  ├─ 数量公式.md            # 数量关系笔记原稿（只给人看，页面不读它）
│  ├─ 逻辑判断.html          # 逻辑推理自测页（可以直接改）
│  └─ 逻辑判断.md            # 逻辑推理笔记原稿（只给人看，页面不读它）
├─ src/                     # 日历和计算技巧的源代码（React + TypeScript）
├─ scripts/copy-build.mjs   # 打包后把结果复制成“公考背诵日历.html”
├─ index.html               # 打包入口
├─ package.json             # 依赖和命令
└─ vite.config.ts 等        # 打包工具的配置
```

---

## 三、怎么修改

修改分两种：**改完直接刷新就能看到**的，和**改完要重新打包**的。

### 1. 不用重新打包：数量关系、逻辑推理的题目

这两个自测页是独立的网页，用记事本或 VS Code 打开就能改，保存后刷新浏览器即可。

**数量关系**：打开 `content/数量公式.html`，搜索 `formulaQuestions`，每一行是一道题：

```js
{ prompt: "利润率", answerParts: [{ text: "利润率 =" }, { numerator: "利润", denominator: "成本" }] },
```

- `prompt`：题目提示，也就是遮住答案时显示的文字。
- `answerParts`：答案，可以由几段拼起来：
  - `{ text: "..." }`：普通文字；
  - `{ numerator: "分子", denominator: "分母" }`：显示成上下结构的分数。
- 新增一道题：复制一行，改好内容，注意每行末尾的英文逗号（最后一行可以不加）。

**逻辑推理**：打开 `content/逻辑判断.html`，搜索下面这几个名字：

| 名字 | 对应的题型 |
| --- | --- |
| `equivalentRules` | 等价推出：`formula` 是推理符号，`expressions` 是对应的各种说法 |
| `dilemmaRules` | 二难推理：`premises` 是两个前提，`answer` 是结论 |
| `firstTwoContradictionPairs` | 第一、二类矛盾关系 |
| `thirdContradictionPairs` | 第三类矛盾关系（每组两句话互相矛盾） |
| `truthCases` | 真值表 |

照着已有的格式增删即可。

`.md` 文件是笔记原稿，页面不会读取它。如果你改了 `.md`，记得把对应内容也改进 `.html`。

### 2. 要重新打包：日历本身和计算技巧

下面这些在 `src` 里，改完要按下一节的方法重新打包，`公考背诵日历.html` 才会更新。

| 想改什么 | 改哪个文件 | 怎么改 |
| --- | --- | --- |
| 计算技巧的题目 | `src/features/calculation-techniques/data/questions.ts` | 每行一道：`{ percent: '12.5%', answer: '1/8' },` |
| 计划开始、结束日期 | `src/utils/scheduleUtils.ts` | 改 `PLAN_START`、`PLAN_END`。注意月份从 0 开始数：`createLocalDate(2026, 6, 23)` 表示 2026 年 **7** 月 23 日 |
| 每天背哪些模块、几天一循环 | `src/utils/scheduleUtils.ts` | 改 `DAILY_SESSIONS`：每个方括号是一天，里面写当天的模块；有几个方括号就是几天一循环 |
| 模块的名称和颜色 | `src/config/categoryConfig.ts` | `shortName` 是日历上显示的名字，`miniName` 是手机窄屏上显示的两字简称，`color`、`paleColor` 是文字色和底色 |
| 页面样式 | `src/styles.css`、`src/features/calculation-techniques/calculationTechniques.css` | 普通 CSS |

`DAILY_SESSIONS` 里能用的模块名：

| 写法 | 显示为 |
| --- | --- |
| `'quantitative-reasoning'` | 数量关系 |
| `'data-calculation-techniques'` | 计算技巧 |
| `'logical-reasoning'` | 逻辑推理 |
| `'data-analysis-formulas'` | 资料公式 |

### 3. 重新打包

先装好 [Node.js](https://nodejs.org/)（18 或更新的版本），然后在 `gongkao-calendar` 文件夹里打开终端：

```bash
npm install        # 第一次打包前运行一次，下载依赖（会生成 node_modules 文件夹）
npm run dev        # 可选：边改边预览，按终端里给出的网址在浏览器打开
npm run typecheck  # 可选：检查代码有没有写错
npm run build      # 打包，生成新的“公考背诵日历.html”
```

`npm run build` 会用 `src` 里的代码重新生成 `公考背诵日历.html`，并覆盖旧文件。所以不要直接改 `公考背诵日历.html`，改了也会在下次打包时被覆盖。

改完建议检查三件事：

1. 日历上每天的模块顺序对不对；
2. 点“数量关系”“逻辑推理”能打开 `content` 里的对应页面；
3. 在自测页里点“返回背诵日历”能回到日历。
