// 找出一块区域里所有“可填写的框”，并判断每个框是什么类型。
import { readPickerValue } from "./picker.js";

export const HOST_ID = "resume-helper-host";
const CANDIDATES = 'input,textarea,select,[contenteditable="true"],[contenteditable=""],[role="combobox"]:not(input)';
// 常见组件库的“假下拉框/日期框”外壳。
const SELECT_WRAP = '.ant-select,.ant-cascader,.el-select,.el-cascader,.ivu-select,.arco-select,.arco-cascader,.semi-select,[class*="Select-control"],[class*="select-container"]';
const DATE_WRAP = '.ant-picker,.el-date-editor,.ivu-date-picker,.arco-picker,.semi-datepicker';
const SKIP_TYPES = new Set(["hidden", "submit", "button", "reset", "image", "file", "password", "range", "color"]);

export function isVisible(element) {
  for (let node = element; node && node.nodeType === 1; node = node.parentElement) {
    const style = node.ownerDocument.defaultView.getComputedStyle(node);
    if (node.hidden || style.display === "none" || style.visibility === "hidden") return false;
  }
  return true;
}

export function controlType(element) {
  if (!element || element.nodeType !== 1) return null;
  const tag = element.tagName.toLowerCase();
  if (tag === "textarea") return "textarea";
  if (tag === "select") return "select";
  if (tag === "input") {
    const type = (element.getAttribute("type") || "text").toLowerCase();
    if (SKIP_TYPES.has(type)) return null;
    if (type === "radio") return "radio";
    if (type === "checkbox") return "checkbox";
    if (element.closest(SELECT_WRAP)) return "custom-picker";
    if (element.closest(DATE_WRAP)) return element.readOnly ? "custom-picker" : "date-text";
    if (type === "date" || type === "month") return type;
    // 可搜索的下拉框：能打字，但提示是“请选择”（写在输入框上，或盖在输入框上面的另一段文字）
    if (/^\s*(请选择|选择)/.test(element.getAttribute("placeholder") || "")) return "custom-picker";
    if (looksLikeDropdown(element)) return "custom-picker";
    if (element.readOnly) {
      // 只读输入框通常是点开后选择的下拉/日期框（占位提示“请选择”）
      const popupHint = element.getAttribute("role") === "combobox" || element.hasAttribute("aria-haspopup") ||
        /select|picker|cascader|dropdown|date|time/i.test(`${element.className} ${element.parentElement?.className || ""} ${element.parentElement?.parentElement?.className || ""}`) ||
        /选择|请选/.test(element.getAttribute("placeholder") || "");
      return popupHint ? "custom-picker" : null;
    }
    return "text";
  }
  if (element.getAttribute("role") === "combobox") return "custom-picker";
  if (element.isContentEditable || element.getAttribute("contenteditable") === "true" || element.getAttribute("contenteditable") === "") return "contenteditable";
  return null;
}

// 往上 3 层内（且这一块里只有这一个可见输入框）：外壳类名像下拉框，或旁边有一段“请选择”文字
function looksLikeDropdown(element) {
  let node = element.parentElement;
  for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
    // 可搜索下拉里可能另有一个搜索框，所以允许 2 个
    if (node.querySelectorAll('input:not([type="hidden"]),textarea,select').length > 2) return false;
    const classes = typeof node.className === "string" ? node.className : "";
    if (/select|cascader|dropdown|combo/i.test(classes)) return true;
    const overlay = [...node.children].some((child) => !child.contains(element) && !child.querySelector("input,textarea,select") && /^\s*请选择/.test(child.textContent || ""));
    if (overlay) return true;
  }
  return false;
}

function inOwnUi(element) {
  return Boolean(element.closest(`#${HOST_ID}`));
}

function inPopup(element) {
  return Boolean(element.closest('.ant-select-dropdown,.ant-picker-dropdown,.el-select-dropdown,.el-picker-panel,.el-cascader__dropdown,.el-popper,[role="listbox"]'));
}

// 把一个元素转换成“填写单元”：单选按钮按 name 合成一组，组件库外壳里的输入框当成一个下拉。
export function unitFor(element) {
  const type = controlType(element);
  if (!type) return null;
  if (type === "radio") {
    const name = element.getAttribute("name");
    const scope = element.closest("form") || element.ownerDocument;
    const radios = name
      ? [...scope.querySelectorAll(`input[type="radio"]`)].filter((radio) => radio.getAttribute("name") === name)
      : [element];
    return { type: "radio-group", element: radios[0], elements: radios };
  }
  return { type, element, elements: [element] };
}

export function collectUnits(root) {
  if (!root?.querySelectorAll) return [];
  const units = [];
  const seen = new Set();
  const nodes = [...root.querySelectorAll(CANDIDATES)];
  for (const node of nodes) {
    if (seen.has(node) || inOwnUi(node) || inPopup(node) || node.disabled || !isVisible(node)) continue;
    // [role=combobox] 外壳里已有输入框时，只保留输入框。
    if (!node.matches("input,textarea,select") && node.querySelector("input,textarea,select")) continue;
    if (node.matches("input") && node.closest('[role="combobox"]:not(input)') && controlType(node) !== "custom-picker") continue;
    const unit = unitFor(node);
    if (!unit) continue;
    if (unit.type === "checkbox") continue;
    // 范围日期框（开始/结束）是两个 input，各自算一个单元。
    for (const element of unit.elements) seen.add(element);
    units.push(unit);
  }
  return units;
}

export function readValue(unit) {
  const element = unit.element;
  switch (unit.type) {
    case "radio-group":
      return unit.elements.find((radio) => radio.checked)?.value || "";
    case "select": {
      const option = element.selectedOptions?.[0];
      if (!option || (element.selectedIndex === 0 && !option.value)) return "";
      return option.textContent.trim();
    }
    case "contenteditable":
      return element.textContent.trim();
    case "custom-picker": {
      const value = readPickerValue(element);
      return /^(请选择.*|选择|未选择|请输入.*)$/.test(value) ? "" : value;
    }
    default:
      return String(element.value ?? "").trim();
  }
}

export function hasValue(unit) {
  return readValue(unit) !== "";
}
