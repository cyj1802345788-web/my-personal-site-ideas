// 在网页上标出某个输入框：悬停时显示橙色框，点击时闪烁并标注“这个框”。
// 另外提供“无名称”输入框的描述和诊断信息。
import { HOST_ID, readValue } from "./controls.js";
import { classOf, ownBlock, textWithoutControls } from "./labels.js";

const LOCATE_ID = `${HOST_ID}-locate`;
let state = null;

const CSS = `
:host { all: initial; }
.box { position: fixed; pointer-events: none; border: 3px solid #fb8500; border-radius: 4px; box-sizing: border-box;
  z-index: 2147483646; box-shadow: 0 0 0 4px rgba(251,133,0,.25); }
.box.flash { animation: blink .45s ease-in-out 4; }
.tag { position: fixed; pointer-events: none; z-index: 2147483647; background: #fb8500; color: #fff; padding: 2px 8px;
  border-radius: 4px; font: 12px/1.4 "Microsoft YaHei", system-ui, sans-serif; white-space: nowrap; }
@keyframes blink { 0%,100% { opacity: 1; } 50% { opacity: .15; } }
`;

function targetOf(unit) {
  return unit.type === "radio-group" ? ownBlock(unit.element) : ownBlock(unit.element) || unit.element;
}

function place() {
  if (!state) return;
  const rect = state.target.getBoundingClientRect();
  Object.assign(state.box.style, { left: `${rect.left - 4}px`, top: `${rect.top - 4}px`, width: `${rect.width + 8}px`, height: `${rect.height + 8}px` });
  Object.assign(state.tag.style, { left: `${Math.max(4, rect.left)}px`, top: `${rect.top > 26 ? rect.top - 24 : rect.bottom + 6}px` });
}

// hoverOnly：鼠标离开行时调用，不打断正在闪烁的提示
export function hideLocator({ hoverOnly = false } = {}) {
  if (!state || (hoverOnly && state.flash)) return;
  clearTimeout(state.timer);
  window.removeEventListener("scroll", place, true);
  state.host.remove();
  state = null;
}

export function showLocator(unit, { flash = false, text = "这个框" } = {}) {
  hideLocator();
  const host = document.createElement("div");
  host.id = LOCATE_ID;
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = CSS;
  const box = Object.assign(document.createElement("div"), { className: `box${flash ? " flash" : ""}` });
  const tag = Object.assign(document.createElement("div"), { className: "tag", textContent: text });
  shadow.append(style, box, tag);
  document.documentElement.append(host);
  state = { host, box, tag, target: targetOf(unit), timer: 0, flash };
  place();
  window.addEventListener("scroll", place, true);
  if (flash) state.timer = setTimeout(hideLocator, 2400);
}

const TYPE_NAMES = {
  text: "文本框", textarea: "多行文本框", select: "下拉框", "custom-picker": "下拉/日期选择框", "radio-group": "单选",
  date: "日期框", month: "月份框", "date-text": "日期框", contenteditable: "编辑框"
};

function short(text, length = 12) {
  const value = String(text ?? "").replace(/\s+/g, " ").trim();
  return value.length > length ? `${value.slice(0, length)}…` : value;
}

// 没找到字段名时给出能认出来的描述，例如“无名称·下拉/日期选择框，显示“请选择””
export function describeUnnamed(unit, info = {}) {
  const type = TYPE_NAMES[unit.type] || "输入框";
  if (unit.type === "radio-group") {
    const options = unit.elements.map((radio) => short(radio.labels?.[0]?.textContent || radio.value, 6)).join("/");
    return `（无名称·单选：${options}）`;
  }
  const shown = readValue(unit) || info.rawPlaceholder || "";
  return `（无名称·${type}${shown ? `，显示“${short(shown)}”` : ""}）`;
}

// 诊断信息：只含页面结构和字段名，不含你填写的内容（输入框的值不会被复制）
export function diagnose(rows) {
  const lines = rows.map(({ row, segment }) => {
    const chain = [];
    let node = ownBlock(row.unit.element);
    for (let depth = 0; node && depth < 5 && node.tagName !== "BODY"; depth++, node = node.parentElement) {
      const previous = [];
      let sibling = node.previousElementSibling;
      for (let step = 0; sibling && step < 2; step++, sibling = sibling.previousElementSibling) {
        previous.push(`${sibling.tagName.toLowerCase()}.${short(classOf(sibling), 40)}「${short(textWithoutControls(sibling), 20)}」`);
      }
      chain.push(`${node.tagName.toLowerCase()}.${short(classOf(node), 50)}${previous.length ? ` ← ${previous.join(" | ")}` : ""}`);
    }
    const element = row.unit.element;
    return [
      `[${segment.type}] 字段名=${row.info.label || "-"} 占位=${row.info.rawPlaceholder || "-"} 类型=${row.unit.type} 识别为=${row.key || "-"}`,
      `  控件: ${element.tagName.toLowerCase()} type=${element.getAttribute("type") || "-"} readonly=${element.readOnly ? 1 : 0} class=${short(classOf(element), 50)}`,
      ...chain.map((line) => `  ${line}`)
    ].join("\n");
  });
  const host = rows[0]?.row.unit.element.ownerDocument.location?.hostname || "";
  return `简历助手诊断 ${host} ${new Date().toISOString().slice(0, 10)}\n${lines.join("\n")}`;
}

export async function copyText(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    const area = document.createElement("textarea");
    area.value = text;
    area.style.cssText = "position:fixed;left:-9999px;top:0";
    document.body.append(area);
    area.select();
    const ok = document.execCommand("copy");
    area.remove();
    return ok;
  }
}
