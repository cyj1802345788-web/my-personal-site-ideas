// 把一个值写进一个填写单元，返回结果和撤销方法。
import { mapValueToOptions } from "../core/value-mapper.js";
import { normalizeText } from "../core/normalize.js";
import { dispatchInputEvents, setNativeValue } from "./event-trigger.js";
import { selectPicker } from "./picker.js";
import { hasValue } from "./controls.js";

const PLACEHOLDER_OPTION = /^(请选择.*|选择|--.*--|全部|不限)?$/;

function optionNumber(text) {
  const match = String(text).trim().match(/^(\d{1,4})\s*[年月日]?$/);
  return match ? Number(match[1]) : null;
}

// 在选项里找和资料值对应的那一项：先精确，再同义词，最后“包含关系”且唯一。
export function chooseOption(value, options, key = "", datePart = "") {
  const usable = options.filter((option) => !option.disabled && !PLACEHOLDER_OPTION.test(String(option.text).trim()));
  if (datePart) {
    const target = Number(value);
    const hit = usable.filter((option) => optionNumber(option.text) === target || optionNumber(option.value) === target);
    return hit.length >= 1 ? hit[0] : null;
  }
  const mapped = mapValueToOptions(value, usable, key);
  if (mapped.matched) return usable.find((option) => String(option.value) === mapped.optionValue && String(option.text ?? "") === mapped.optionText) || null;
  const wanted = normalizeText(value);
  if (!wanted) return null;
  const contains = usable.filter((option) => {
    const text = normalizeText(option.text);
    return text.length >= 2 && (wanted.includes(text) || text.includes(wanted));
  });
  if (contains.length === 1) return contains[0];
  return null;
}

function radioText(radio) {
  const label = radio.labels?.[0]?.textContent?.trim();
  if (label) return label;
  const next = radio.nextSibling;
  if (next?.textContent?.trim()) return next.textContent.trim();
  return radio.value;
}

function ok(message = "", undo = null) {
  return { status: "filled", message, undo };
}
function fail(message) {
  return { status: "failed", message, undo: null };
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fillTextLike(unit, value) {
  const element = unit.element;
  const old = element.value;
  element.focus?.();
  setNativeValue(element, value);
  dispatchInputEvents(element);
  if (unit.type === "date-text") {
    const KeyboardEvent = element.ownerDocument.defaultView.KeyboardEvent;
    element.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", code: "Enter", bubbles: true }));
    await wait(60);
  }
  const accepted = element.value === value || (unit.type === "date" || unit.type === "month" ? element.value !== "" : false);
  if (!accepted) return fail("网页没有接受这个值");
  const maxLength = Number(element.getAttribute("maxlength") || 0);
  const note = maxLength > 0 && value.length > maxLength ? `内容 ${value.length} 字，超过网页限制 ${maxLength} 字，请手动删减` : "";
  return ok(note, () => {
    setNativeValue(element, old);
    dispatchInputEvents(element);
  });
}

function fillContentEditable(unit, value) {
  const element = unit.element;
  const old = element.textContent;
  element.focus?.();
  element.textContent = value;
  const InputEvent = element.ownerDocument.defaultView.InputEvent || element.ownerDocument.defaultView.Event;
  element.dispatchEvent(new InputEvent("input", { bubbles: true }));
  return ok("", () => {
    element.textContent = old;
    element.dispatchEvent(new InputEvent("input", { bubbles: true }));
  });
}

function fillSelect(unit, value, key, datePart) {
  const element = unit.element;
  const options = [...element.options].map((option) => ({ value: option.value, text: option.textContent.trim(), disabled: option.disabled }));
  const choice = chooseOption(value, options, key, datePart);
  if (!choice) return fail(`下拉选项里没有“${value}”`);
  const old = element.value;
  setNativeValue(element, choice.value);
  dispatchInputEvents(element);
  if (element.value !== choice.value) return fail("下拉选项未能选中");
  return ok(choice.text !== value ? `已选“${choice.text}”` : "", () => {
    setNativeValue(element, old);
    dispatchInputEvents(element);
  });
}

function fillRadio(unit, value, key) {
  const options = unit.elements.map((radio, index) => ({ value: `radio:${index}`, text: radioText(radio), disabled: radio.disabled }));
  const choice = chooseOption(value, options, key);
  if (!choice) return fail(`单选项里没有“${value}”`);
  const radio = unit.elements[Number(choice.value.slice(6))];
  const previous = unit.elements.find((item) => item.checked);
  radio.click();
  if (!radio.checked) return fail("单选项未能选中");
  return ok("", previous ? () => previous.click() : null);
}

async function fillPicker(unit, value, key, datePart) {
  try {
    await selectPicker(unit.element, { datePart, runtimeId: "" }, value, key);
    return ok("下拉类选择无法撤销");
  } catch (error) {
    const KeyboardEvent = unit.element.ownerDocument.defaultView.KeyboardEvent;
    unit.element.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", code: "Escape", bubbles: true }));
    unit.element.ownerDocument.body?.click?.();
    return fail(error.message || "下拉选择失败，请手动选择");
  }
}

export async function fillUnit(unit, value, { key = "", datePart = "", overwrite = false } = {}) {
  const text = String(value ?? "");
  if (!text.trim()) return { status: "empty", message: "资料里没有这一项", undo: null };
  if (!unit?.element?.isConnected) return fail("这个输入框已经不在页面上");
  if (!overwrite && hasValue(unit)) return { status: "skipped", message: "网页已有内容，已跳过", undo: null };
  if (text === "至今" && ["custom-picker", "select", "radio-group"].includes(unit.type)) {
    return fail("“至今”请手动勾选或选择");
  }
  switch (unit.type) {
    case "text":
    case "textarea":
    case "date":
    case "month":
    case "date-text":
      return fillTextLike(unit, text);
    case "contenteditable":
      return fillContentEditable(unit, text);
    case "select":
      return fillSelect(unit, text, key, datePart);
    case "radio-group":
      return fillRadio(unit, text, key);
    case "custom-picker":
      return fillPicker(unit, text, key, datePart);
    default:
      return fail("暂不支持这种输入框");
  }
}
