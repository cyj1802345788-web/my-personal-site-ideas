# 画笔插件

> 状态：已整理　·　介绍页：[Cyj's World · 想法 · 画笔插件](https://cyjnet.top/ideas/brush-plugin/)

在网页上做题、看资料时，想直接在页面上圈重点、打草稿，用这个插件。

它是在开源插件 **Drawly 1.0.4** 的基础上改的：改了打开方式和默认画笔，精简了工具栏，加了一张半透明画布。画笔本身的功能都是 Drawly 原有的。

---

## 一、和原版有什么不同

| | 原版 Drawly 1.0.4 | 这个版本 |
| --- | --- | --- |
| 打开画笔 | 点工具栏图标 → 弹出窗口 → 再按开关 | 点工具栏图标直接打开，再点一下关闭 |
| 默认画笔 | 用原版自己的默认值，想要红色细笔得自己选 | 每次打开都恢复成：鲜红色 `#FF3B30`、平滑画笔、2px 细线、工具栏竖着停靠 |
| 中途换颜色、粗细 | 可以 | 可以（下次打开又回到默认的红笔） |
| 工具栏 | 画笔、荧光笔、橡皮、图形、文字、激光笔、聚光灯、撤销、截图、保存等 | 只留颜色、画笔、画布、清空、关闭五个按钮 |
| 画布 | 没有 | 点画布按钮，网页上盖一层半透明草稿纸：写在纸上不会点到网页，滚轮照样翻动下面的网页；底部滑块调透明度（会记住）；关掉画布时纸上的笔迹一起清掉 |
| 插件名称 | Drawly | Drawly - 固定画笔版 |
| 图标 | 红色圆底白铅笔 | 白底红圈红铅笔，方便和原版区分 |
| 权限 | storage、activeTab、scripting、tabs，所有网址 | 和原版一样，没有加新权限 |

快捷键沿用原版：

| 快捷键 | 作用 |
| --- | --- |
| `Alt+Shift+D`（Mac 是 `Command+Shift+D`） | 打开 / 收起画笔工具栏 |
| `Alt+Shift+V`（Mac 是 `Command+Shift+V`） | 在“画画”和“点网页”之间切换 |

快捷键可以在浏览器的扩展快捷键设置里改（Edge：`edge://extensions/shortcuts`，Chrome：`chrome://extensions/shortcuts`）。

---

## 二、怎么装

插件没有上架商店，需要手动加载一次。以 Edge 为例，Chrome 的步骤一样。

1. 在仓库首页点绿色的 **Code → Download ZIP** 下载整个仓库，解压后找到 `brush-plugin/extension` 文件夹，把它放到一个以后不会移动、不会删除的位置。
2. 在地址栏输入 `edge://extensions` 打开扩展管理页（Chrome 是 `chrome://extensions`）。
3. 打开左下角（Chrome 在右上角）的 **开发人员模式**。
4. 点 **加载解压缩的扩展**，选中上面的 `extension` 文件夹。
5. 把工具栏里的画笔图标固定出来，在要画的网页上刷新一次，再点图标就能画。

注意：

- 如果装过原版 Drawly，先在扩展管理页把原版的开关关掉（不用删）。两个同时开着会抢同一个快捷键。
- 想换回原版：关掉“Drawly - 固定画笔版”，打开原版，刷新网页即可。两个版本的数据分开保存，互不影响；原版里存过的画板不会搬到这个版本里。
- 浏览器自己的页面（如 `edge://extensions`、新标签页）和浏览器内置的 PDF 阅读器里不能画，这是浏览器的限制。
- 这个版本不会跟着商店自动更新。

---

## 三、文件说明

```text
brush-plugin/
└─ extension/              # 插件本体，加载这个文件夹
   ├─ manifest.json        # 插件信息：名称、权限、快捷键；去掉了点图标弹出的窗口
   ├─ background.js        # 后台脚本：点工具栏图标时直接打开 / 关闭画笔
   ├─ content.js           # 画笔本体：在网页上画画的全部功能；改了默认画笔、精简了工具栏、加了画布
   ├─ content.css          # 画笔工具栏的样式
   ├─ popup/               # 原版的弹出窗口（这个版本已不再弹出，文件保留未删）
   ├─ icons/               # 插件图标（在原版图标基础上改的红圈版；icon-*.png 已替换，variants/ 是原版留下的备用图，没有用到）
   └─ _locales/            # 多语言文字
```

### 改了哪里

想自己改默认值，或者把同样的改动合进 Drawly 的新版本，看这几处：

1. **点图标直接开关**：`manifest.json` 的 `action` 里去掉了 `default_popup`；`background.js` 里加了 `chrome.action.onClicked` 监听（搜索 `Local customization`），点图标时给当前网页发 `TOGGLE_TOOLBAR` 消息。
2. **默认画笔**：`content.js` 里搜索 `Local preferred`，有两处：
   - 第一处是初始状态里的 `color: '#FF3B30'`；
   - 第二处是每次打开工具栏时重新套用的默认值（颜色、画笔类型、`width: 2`、`isVertical: true`）。改这里的数值就能换成你想要的默认颜色和粗细。

3. **精简工具栏**：`content.js` 里搜索 `Local customization: keep only`，用一段样式把其余按钮隐藏了（按钮本身还在代码里）。想恢复某个按钮，把它的 id 从这段样式里删掉即可。因为大部分按钮藏起来了，第一次使用时的功能导览也关掉了（搜索 `tour disabled`）。
4. **画布**：`content.js` 里搜索 `LOCAL CUSTOMIZATION: SKETCH BOARD`，是画布的全部代码；工具栏上的画布按钮搜索 `df-board-btn`。

改完以后，在扩展管理页点这个插件的 **重新加载**，再刷新网页即可生效。

---

## 四、来源

- 本项目在 [Drawly](https://microsoftedge.microsoft.com/addons/detail/aaoifahchcnhbamanahpagjoeadjpcni) 1.0.4 的基础上修改。画画的功能和界面都来自原插件，版权归原作者所有；插件图标在原版图标的基础上重新画过。
- 原版的问题反馈和支持方式保留在 `popup/popup.html` 里，未作改动。
