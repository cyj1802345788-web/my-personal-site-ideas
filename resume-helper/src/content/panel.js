// 填写预览面板。两种模式：
// region：点选/光标所在的一块区域；page：整页按栏目和经历段拆开。
// 都是先显示“哪个框 → 填什么”，确认后才写入，可撤销。
import { FIELDS, SECTION_TYPES, getFieldDef, legacyKey } from "../core/fields.js";
import { maskValue, recordTitle } from "../core/profile.js";
import { HOST_ID, hasValue } from "./controls.js";
import { assignKeys, describeUnits, inferType, pickDefaultRecord, valueFor } from "./matcher.js";
import { initialLevelIndex, regionLevels } from "./region.js";
import { fillUnit } from "./fill.js";
import { copyText, describeUnnamed, diagnose, hideLocator, showLocator } from "./locate.js";

const CSS = `
:host { all: initial; }
.panel { position: fixed; bottom: 16px; right: 16px; width: 460px; max-height: 76vh; display: flex; flex-direction: column;
  background: #fff; color: #1f2328; border: 1px solid #d0d7de; border-radius: 10px; box-shadow: 0 8px 28px rgba(0,0,0,.18);
  font: 13px/1.45 "Microsoft YaHei", "PingFang SC", system-ui, sans-serif; z-index: 2147483647; }
.panel.left { right: auto; left: 16px; }
.panel.folded .body, .panel.folded footer, .panel.folded .msg { display: none; }
header { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; padding: 10px 12px; border-bottom: 1px solid #eaeef2; font-weight: 600; cursor: move; user-select: none; }
header button { cursor: pointer; }
header .ver { font-weight: 400; color: #57606a; font-size: 12px; background: #f6f8fa; border-radius: 4px; padding: 1px 6px; }
header .sp { flex: 1; }
.body { overflow: auto; flex: 1; }
.bar { display: flex; align-items: center; gap: 6px; padding: 6px 12px; flex-wrap: wrap; border-bottom: 1px solid #f0f2f4; }
.muted { color: #57606a; }
select, button { font: inherit; }
select { max-width: 230px; padding: 2px 4px; border: 1px solid #d0d7de; border-radius: 5px; background: #fff; }
button { padding: 3px 10px; border: 1px solid #d0d7de; border-radius: 6px; background: #f6f8fa; cursor: pointer; color: #1f2328; }
button:hover { background: #eef1f4; }
button.primary { background: #1f6feb; border-color: #1f6feb; color: #fff; }
button.primary:hover { background: #1a5fd0; }
button:disabled { opacity: .5; cursor: default; }
.seg { border-bottom: 1px solid #d0d7de; }
.seg-head { display: flex; align-items: center; gap: 6px; padding: 6px 12px; background: #f6f8fa; flex-wrap: wrap; }
.seg-head .t { font-weight: 600; }
.row { display: grid; grid-template-columns: 20px 1fr 124px; gap: 2px 6px; padding: 5px 12px; border-bottom: 1px dashed #eef1f4; align-items: center; }
.row:hover { background: #f6f8fa; }
.row .lbl { cursor: pointer; color: #0969da; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row .val { grid-column: 2 / 4; color: #57606a; font-size: 12px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row .st { grid-column: 2 / 4; font-size: 12px; }
.row select { width: 124px; }
.st.filled { color: #1a7f37; } .st.failed { color: #cf222e; } .st.skipped { color: #57606a; } .st.empty, .st.info { color: #9a6700; }
footer { display: flex; gap: 6px; padding: 8px 12px; border-top: 1px solid #eaeef2; align-items: center; }
footer .sp { flex: 1; }
.msg { padding: 0 12px 8px; color: #57606a; font-size: 12px; }
.empty-tip { padding: 16px 12px; color: #57606a; }
`;

let current = null;
// 拖动后的位置；下次打开面板沿用。点“换边”恢复默认位置。
let savedPosition = null;
const NO_RECORD = -1;

function el(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

function select(options, value, onChange) {
  const node = el("select", { onchange: (event) => onChange(event.target.value) });
  for (const option of options) {
    const item = el("option", { value: option.value, text: option.label });
    if (String(option.value) === String(value)) item.selected = true;
    node.append(item);
  }
  return node;
}

const typeOptions = Object.entries(SECTION_TYPES).map(([value, { label }]) => ({ value, label }));

class FillPanel {
  constructor({ mode, resolved, anchor = null, segments = [], type = "", recordIndex = null }) {
    this.mode = mode;
    this.resolved = resolved;
    this.overwrite = false;
    this.onlyPending = false;
    this.unchecked = new Set();
    this.checkedSensitive = new Set();
    this.forced = new Set(); // 单独勾选、要覆盖已有内容的行
    this.noneMode = false;
    this.results = new Map();
    this.undos = [];
    this.outlines = new Map();
    this.left = false;
    this.folded = false;
    if (mode === "region") {
      this.levels = regionLevels(anchor);
      this.levelIndex = initialLevelIndex(this.levels);
      this.regionOptions = { type, recordIndex };
      this.segments = this.regionSegments();
    } else {
      this.segments = segments.map((segment) => this.newSegment(segment.element, segment.units, {
        forcedType: segment.type,
        forcedRecord: segment.recordIndex === null ? NO_RECORD : segment.recordIndex ?? null,
        exhausted: segment.recordIndex === null
      }));
    }
    this.mount();
    this.compute();
    this.render();
  }

  newSegment(element, units, { forcedType = "", forcedRecord = null, exhausted = false } = {}) {
    return { element, units, forcedType, forcedRecord, exhausted, keyOverrides: new Map(), rows: [] };
  }

  regionSegments() {
    const level = this.levels[this.levelIndex];
    if (!level) return [];
    const { type, recordIndex } = this.regionOptions;
    return [this.newSegment(level.element, level.units, { forcedType: type || "", forcedRecord: Number.isInteger(recordIndex) ? recordIndex : null })];
  }

  mount() {
    document.getElementById(HOST_ID)?.remove();
    this.host = el("div", { id: HOST_ID });
    this.shadow = this.host.attachShadow({ mode: "open" });
    this.shadow.append(el("style", { text: CSS }));
    this.root = el("div", { class: "panel" });
    this.root.addEventListener("keydown", (event) => {
      if (event.key === "Escape") this.close();
      event.stopPropagation();
    });
    this.shadow.append(this.root);
    document.documentElement.append(this.host);
  }

  computeSegment(segment) {
    const infos = describeUnits(segment.units);
    segment.type = segment.forcedType || inferType(segment.element, infos).type;
    segment.records = segment.type === "basic" ? [] : this.resolved[segment.type] || [];
    let index = segment.forcedRecord;
    if (index === null) index = this.mode === "region" ? pickDefaultRecord(segment.type, segment.records, segment.element, segment.units) : 0;
    if (index !== NO_RECORD && index >= segment.records.length) index = segment.records.length ? 0 : NO_RECORD;
    segment.recordIndex = index;
    const record = index === NO_RECORD ? null : segment.records[index];
    const rows = assignKeys(infos, segment.type);
    for (const row of rows) {
      if (segment.keyOverrides.has(row.unit.element)) {
        row.key = segment.keyOverrides.get(row.unit.element);
        if (getFieldDef(segment.type, row.key)?.kind !== "date") row.datePart = "";
      }
      row.def = getFieldDef(segment.type, row.key);
      const noRecord = segment.type !== "basic" && !record;
      const { value, note } = noRecord ? { value: "", note: "" } : valueFor(row, segment.type, record, this.resolved.basic);
      row.value = value;
      row.note = note;
      row.noRecord = noRecord;
      row.hasValue = hasValue(row.unit);
    }
    segment.rows = rows;
  }

  compute() {
    for (const segment of this.segments) this.computeSegment(segment);
    this.refreshOutlines();
  }

  allRows() {
    return this.segments.flatMap((segment) => segment.rows.map((row) => ({ row, segment })));
  }

  isChecked(row) {
    if (!row.key || !row.value) return false;
    const element = row.unit.element;
    if (row.def?.sensitive) return this.checkedSensitive.has(element);
    if (this.unchecked.has(element)) return false;
    if (this.forced.has(element)) return true;
    return this.overwrite || !row.hasValue;
  }

  // 这一行是否允许改写网页已有内容：全局“覆盖已有内容”，或你单独勾选了这一行
  overwriteFor(row) {
    const element = row.unit.element;
    return this.overwrite || this.forced.has(element) || this.checkedSensitive.has(element);
  }

  // 未完成：没认出、没资料、填写失败（已有内容被跳过的不算）
  isPending(row) {
    const result = this.results.get(row.unit.element);
    if (result) return result.status === "failed" || result.status === "empty";
    if (row.hasValue && !this.overwriteFor(row)) return false;
    return !row.key || !row.value;
  }

  setOutline(element, style) {
    if (!this.outlines.has(element)) this.outlines.set(element, { outline: element.style.outline, offset: element.style.outlineOffset });
    element.style.outline = style;
    element.style.outlineOffset = "1px";
  }

  refreshOutlines() {
    this.clearOutlines();
    if (this.mode === "region" && this.segments[0]) this.setOutline(this.segments[0].element, "2px dashed #1f6feb");
    for (const { row } of this.allRows()) {
      const result = this.results.get(row.unit.element);
      let style = this.isChecked(row) ? "2px solid #2da44e" : "1px dashed #afb8c1";
      if (result?.status === "filled") style = "2px solid #2da44e";
      if (this.isPending(row) && (result || this.mode === "page")) style = "2px dashed #cf222e";
      for (const element of row.unit.elements) this.setOutline(element, style);
    }
  }

  clearOutlines() {
    for (const [element, { outline, offset }] of this.outlines) {
      element.style.outline = outline;
      element.style.outlineOffset = offset;
    }
    this.outlines.clear();
  }

  statusText(row) {
    const result = this.results.get(row.unit.element);
    if (result) return { cls: result.status, text: { filled: "已填写", failed: "失败", skipped: "跳过", empty: "无资料" }[result.status] + (result.message ? `：${result.message}` : "") };
    if (!row.key) return { cls: "info", text: "未识别，可在右侧选择字段，或用侧边栏单独填写" };
    if (row.noRecord) return { cls: "empty", text: "这一段没有对应的资料" };
    if (!row.value) return { cls: "empty", text: row.note || "资料里没有这一项" };
    if (row.def?.sensitive && !this.checkedSensitive.has(row.unit.element)) return { cls: "info", text: "敏感信息，勾选后才会填写" };
    if (row.hasValue && !this.overwriteFor(row)) return { cls: "skipped", text: "网页已有内容，将跳过（勾选这一行可单独覆盖）" };
    if (row.hasValue && this.isChecked(row)) return { cls: "info", text: "将覆盖网页已有内容" };
    return { cls: "", text: row.note || "" };
  }

  render() {
    this.root.replaceChildren();
    this.root.classList.toggle("left", this.left);
    this.root.classList.toggle("folded", this.folded);
    this.applyPosition();
    const title = this.mode === "page" ? "简历助手 · 整页填写" : "简历助手 · 区域填写";
    this.root.append(el("header", { title: "按住这里拖动面板", onpointerdown: (event) => this.startDrag(event) }, [
      el("span", { text: title }),
      el("span", { class: "ver", text: this.resolved.name || "" }),
      el("span", { class: "sp" }),
      el("button", { text: "复制诊断", title: "复制字段名和页面结构（不含填写内容），发给开发者用来适配这个网站", onclick: async () => {
        const ok = await copyText(diagnose(this.allRows()));
        this.message = ok ? "诊断信息已复制，可以粘贴发给我。" : "复制失败，请重试。";
        this.render();
      } }),
      el("button", { text: this.folded ? "展开" : "收起", title: "收起后可以继续在网页上操作", onclick: () => { this.folded = !this.folded; this.render(); } }),
      el("button", { text: "换边", title: "移到另一侧（拖动过的会回到默认位置）", onclick: () => { savedPosition = null; this.left = !this.left; this.render(); } }),
      el("button", { text: "关闭", onclick: () => this.close() })
    ]));
    const body = el("div", { class: "body" });
    this.root.append(body);
    if (!this.segments.length) {
      body.append(el("div", { class: "empty-tip", text: this.mode === "page"
        ? "这个页面上没有找到可填写的输入框。如果表单需要先点“编辑”才出现，请先点开。"
        : "这里附近没有找到可以填写的输入框。请先点开网页上的“编辑”，再在表单里右键或按快捷键。" }));
      return;
    }
    const total = this.allRows().length;
    body.append(el("div", { class: "bar" }, [
      el("span", { class: "muted", text: this.mode === "page" ? `${this.segments.length} 段、${total} 个输入框` : `范围内 ${total} 个输入框` }),
      el("button", { text: this.noneMode ? "恢复默认" : "全不选", title: "先全不选，再只勾你要填的项", onclick: () => this.toggleNone() }),
      el("label", { title: "勾上后，所有已有内容的框都会被改写；只想改一项时，直接勾选那一行即可" }, [
        el("input", { type: "checkbox", checked: this.overwrite, onchange: (event) => { this.overwrite = event.target.checked; this.refresh(false); } }),
        document.createTextNode("覆盖全部已有内容")
      ]),
      el("label", {}, [
        el("input", { type: "checkbox", checked: this.onlyPending, onchange: (event) => { this.onlyPending = event.target.checked; this.render(); } }),
        document.createTextNode("只看未完成")
      ])
    ]));
    for (const segment of this.segments) {
      const node = this.renderSegment(segment);
      if (node) body.append(node); // “只看未完成”时没有未完成项的段返回 null，不能直接 append（会显示成文字 null）
    }
    const count = this.allRows().filter(({ row }) => this.isChecked(row)).length;
    this.root.append(el("footer", {}, [
      el("button", { class: "primary", text: `填写选中的 ${count} 项`, disabled: count === 0 || this.busy, onclick: () => this.fill() }),
      el("button", { text: "撤销", disabled: !this.undos.length || this.busy, onclick: () => this.undo() }),
      el("span", { class: "sp" }),
      el("button", { text: "关闭", onclick: () => this.close() })
    ]));
    if (this.message) this.root.append(el("div", { class: "msg", text: this.message }));
  }

  applyPosition() {
    const style = this.root.style;
    if (savedPosition) Object.assign(style, { left: `${savedPosition.left}px`, top: `${savedPosition.top}px`, right: "auto", bottom: "auto" });
    else Object.assign(style, { left: "", top: "", right: "", bottom: "" });
  }

  // 按住标题栏拖动（点按钮不算）
  startDrag(event) {
    if (event.button !== 0 || event.target.closest?.("button,select,input,label")) return;
    event.preventDefault();
    const rect = this.root.getBoundingClientRect();
    const offsetX = event.clientX - rect.left;
    const offsetY = event.clientY - rect.top;
    const move = (moveEvent) => {
      const maxLeft = Math.max(0, window.innerWidth - rect.width);
      const maxTop = Math.max(0, window.innerHeight - 40);
      savedPosition = {
        left: Math.min(maxLeft, Math.max(0, moveEvent.clientX - offsetX)),
        top: Math.min(maxTop, Math.max(0, moveEvent.clientY - offsetY))
      };
      this.applyPosition();
    };
    const up = () => {
      window.removeEventListener("pointermove", move, true);
      window.removeEventListener("pointerup", up, true);
    };
    window.addEventListener("pointermove", move, true);
    window.addEventListener("pointerup", up, true);
  }

  renderSegment(segment) {
    const wrap = el("div", { class: "seg" });
    const rows = this.onlyPending ? segment.rows.filter((row) => this.isPending(row)) : segment.rows;
    if (this.onlyPending && !rows.length) return null;
    const recordOptions = [
      ...segment.records.map((record, index) => ({ value: index, label: `第${index + 1}段：${recordTitle(segment.type, record)}` })),
      { value: NO_RECORD, label: "（这一段不填）" }
    ];
    wrap.append(el("div", { class: "seg-head" }, [
      select(typeOptions, segment.type, (value) => { segment.forcedType = value; segment.forcedRecord = null; segment.keyOverrides.clear(); this.clearResults(segment); this.refresh(); }),
      segment.type !== "basic"
        ? (segment.records.length
          ? select(recordOptions, segment.recordIndex, (value) => { segment.forcedRecord = Number(value); this.clearResults(segment); this.refresh(); })
          : el("span", { class: "muted", text: "当前版本没有这类经历" }))
        : null,
      segment.exhausted && segment.forcedRecord === NO_RECORD ? el("span", { class: "muted", text: "资料已用完" }) : null
    ]));
    const keyOptions = [{ value: "", label: "（不填）" }, ...FIELDS[segment.type].map((def) => ({ value: def.key, label: def.label }))];
    for (const row of rows) {
      const status = this.statusText(row);
      const display = row.def?.sensitive ? maskValue(row.value) : row.value;
      const part = row.datePart ? { year: "（年）", month: "（月）", day: "（日）" }[row.datePart] : "";
      const name = row.info.label || row.info.placeholder || describeUnnamed(row.unit, row.info);
      wrap.append(el("div", {
        class: "row",
        // 鼠标移到这一行，网页上对应的框显示橙色框
        onmouseenter: () => showLocator(row.unit, { text: name }),
        onmouseleave: () => hideLocator({ hoverOnly: true })
      }, [
        el("input", { type: "checkbox", checked: this.isChecked(row), disabled: !row.key || !row.value, onchange: (event) => this.toggleRow(row, event.target.checked) }),
        el("span", {
          class: "lbl",
          title: "点击跳到网页上的这个框（之后可用侧边栏单独填写）",
          text: name + part,
          onclick: () => {
            row.unit.element.scrollIntoView({ block: "center" });
            row.unit.element.focus?.({ preventScroll: true });
            showLocator(row.unit, { flash: true, text: `这个框：${name}` });
          }
        }),
        select(keyOptions, row.key, (value) => { segment.keyOverrides.set(row.unit.element, value); this.results.delete(row.unit.element); this.refresh(); }),
        el("span", { class: "val", title: display, text: display ? `→ ${display}` : "" }),
        status.text ? el("span", { class: `st ${status.cls}`, text: status.text }) : null
      ]));
    }
    return wrap;
  }

  clearResults(segment) {
    for (const row of segment.rows) this.results.delete(row.unit.element);
  }

  toggleRow(row, checked) {
    const element = row.unit.element;
    if (row.def?.sensitive) {
      if (checked) this.checkedSensitive.add(element);
      else this.checkedSensitive.delete(element);
    } else if (checked) {
      // 只对这一行生效，不打开全局“覆盖已有内容”
      this.unchecked.delete(element);
      if (row.hasValue && !this.overwrite) this.forced.add(element);
    } else {
      this.unchecked.add(element);
      this.forced.delete(element);
    }
    this.refresh(false);
  }

  // “全不选”：清空所有勾选，方便只挑一两项填写；再点一次恢复插件默认的勾选
  toggleNone() {
    if (this.noneMode) {
      this.unchecked.clear();
      this.noneMode = false;
    } else {
      for (const { row } of this.allRows()) this.unchecked.add(row.unit.element);
      this.noneMode = true;
    }
    this.forced.clear();
    this.checkedSensitive.clear();
    this.refresh(false);
  }

  refresh(recompute = true) {
    if (recompute) this.compute();
    else this.refreshOutlines();
    this.render();
  }

  async fill() {
    this.busy = true;
    this.message = "正在填写…";
    this.render();
    this.undos = [];
    const counts = { filled: 0, failed: 0, skipped: 0 };
    for (const segment of this.segments) {
      for (const row of segment.rows) {
        if (!this.isChecked(row)) continue;
        const result = await fillUnit(row.unit, row.value, { key: legacyKey(segment.type, row.def), datePart: row.datePart, overwrite: this.overwriteFor(row) });
        this.results.set(row.unit.element, result);
        if (result.undo) this.undos.push(result.undo);
        if (counts[result.status] !== undefined) counts[result.status]++;
      }
    }
    this.busy = false;
    for (const { row } of this.allRows()) row.hasValue = hasValue(row.unit);
    const pending = this.allRows().filter(({ row }) => this.isPending(row)).length;
    this.message = `已填写 ${counts.filled} 项${counts.failed ? `，失败 ${counts.failed} 项` : ""}。` +
      (pending ? `还有 ${pending} 项未完成（网页上标红）：点字段名跳过去，再用侧边栏单独填写。` : "") + "提交前请自己检查一遍。";
    if (pending && this.mode === "page") this.onlyPending = true;
    this.refresh(false);
  }

  undo() {
    for (const undo of this.undos.reverse()) {
      try { undo(); } catch { /* 单项撤销失败不影响其他项 */ }
    }
    this.undos = [];
    this.results.clear();
    this.onlyPending = false;
    this.message = "已撤销文字类输入框的修改（下拉选择需手动改回）。";
    this.refresh();
  }

  close() {
    hideLocator();
    this.clearOutlines();
    this.host.remove();
    if (current === this) current = null;
  }
}

export function openRegionPanel(anchor, resolved, options = {}) {
  current?.close();
  current = new FillPanel({ mode: "region", resolved, anchor, ...options });
  return current;
}

export function openPagePanel(segments, resolved) {
  current?.close();
  current = new FillPanel({ mode: "page", resolved, segments });
  return current;
}

export function closePanel() {
  current?.close();
}

// 页面底部的小提示
export function toast(text, ms = 2600) {
  const id = `${HOST_ID}-toast`;
  document.getElementById(id)?.remove();
  const host = el("div", { id });
  const shadow = host.attachShadow({ mode: "open" });
  shadow.append(
    el("style", { text: ":host{all:initial}.t{position:fixed;bottom:20px;left:50%;transform:translateX(-50%);background:#1f2328;color:#fff;padding:8px 14px;border-radius:6px;font:13px 'Microsoft YaHei',system-ui,sans-serif;z-index:2147483647;max-width:80vw}" }),
    el("div", { class: "t", text })
  );
  document.documentElement.append(host);
  setTimeout(() => host.remove(), ms);
}
