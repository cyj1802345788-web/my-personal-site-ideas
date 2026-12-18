// 点选模式：鼠标移到网页上时用框标出会识别到的区域，点击确认，Esc 取消。
import { SECTION_TYPES } from "../core/fields.js";
import { HOST_ID, collectUnits } from "./controls.js";
import { describeUnits, inferType } from "./matcher.js";
import { initialLevelIndex, regionLevels } from "./region.js";

export const PICK_HOST_ID = `${HOST_ID}-pick`;
let active = null;

const CSS = `
:host { all: initial; }
.box { position: fixed; pointer-events: none; border: 2px solid #1f6feb; background: rgba(31,111,235,.08); border-radius: 4px;
  z-index: 2147483646; display: none; box-sizing: border-box; transition: all .06s ease-out; }
.tag { position: fixed; pointer-events: none; z-index: 2147483647; display: none; background: #1f6feb; color: #fff;
  font: 12px/1.4 "Microsoft YaHei", system-ui, sans-serif; padding: 3px 8px; border-radius: 4px; white-space: nowrap; }
.tip { position: fixed; top: 12px; left: 50%; transform: translateX(-50%); pointer-events: none; z-index: 2147483647;
  background: #1f2328; color: #fff; font: 13px/1.4 "Microsoft YaHei", system-ui, sans-serif; padding: 6px 14px; border-radius: 6px; }
`;

// 根据鼠标所在元素算出区域（和区域填写面板默认选的范围一致）
export function regionAt(target, allUnits) {
  const levels = regionLevels(target, allUnits);
  if (!levels.length) return null;
  const level = levels[initialLevelIndex(levels)];
  return { element: level.element, units: level.units };
}

export function isPicking() {
  return Boolean(active);
}

export function stopPicking() {
  if (!active) return;
  const state = active;
  active = null;
  for (const [type, handler] of state.listeners) window.removeEventListener(type, handler, true);
  document.documentElement.style.cursor = state.cursor;
  state.host.remove();
}

// onPick(anchorElement) 在用户点击确认时调用
export function startPicking({ onPick, hint = "" } = {}) {
  stopPicking();
  const host = document.createElement("div");
  host.id = PICK_HOST_ID;
  const shadow = host.attachShadow({ mode: "open" });
  const style = document.createElement("style");
  style.textContent = CSS;
  const box = Object.assign(document.createElement("div"), { className: "box" });
  const tag = Object.assign(document.createElement("div"), { className: "tag" });
  const tip = Object.assign(document.createElement("div"), { className: "tip", textContent: `${hint ? `${hint}：` : ""}移动鼠标到要填写的表单上，点击确认；按 Esc 取消` });
  shadow.append(style, box, tag);
  if (window === window.top) shadow.append(tip);
  document.documentElement.append(host);

  const state = {
    host,
    cursor: document.documentElement.style.cursor,
    units: collectUnits(document.body),
    cache: new Map(),
    region: null,
    listeners: [],
    frame: 0
  };
  active = state;
  document.documentElement.style.cursor = "crosshair";

  const describe = (region) => {
    if (!state.cache.has(region.element)) {
      const { type } = inferType(region.element, describeUnits(region.units));
      state.cache.set(region.element, `${SECTION_TYPES[type]?.label || ""} · ${region.units.length} 个输入框 · 点击选择`);
    }
    return state.cache.get(region.element);
  };

  const draw = () => {
    const region = state.region;
    if (!region?.element.isConnected) {
      box.style.display = tag.style.display = "none";
      return;
    }
    const rect = region.element.getBoundingClientRect();
    Object.assign(box.style, { display: "block", left: `${rect.left - 3}px`, top: `${rect.top - 3}px`, width: `${rect.width + 6}px`, height: `${rect.height + 6}px` });
    tag.textContent = describe(region);
    Object.assign(tag.style, { display: "block", left: `${Math.max(4, rect.left - 3)}px`, top: `${rect.top > 30 ? rect.top - 28 : rect.bottom + 6}px` });
  };

  const fromEvent = (event) => {
    const node = event.composedPath?.()[0] || event.target;
    return node?.nodeType === 1 ? node : node?.parentElement;
  };

  const on = (type, handler) => {
    window.addEventListener(type, handler, true);
    state.listeners.push([type, handler]);
  };

  on("mousemove", (event) => {
    const target = fromEvent(event);
    window.cancelAnimationFrame(state.frame);
    state.frame = window.requestAnimationFrame(() => {
      if (!active) return;
      state.region = target ? regionAt(target, state.units) : null;
      draw();
    });
  });
  on("scroll", () => draw());
  // 拦下点击，避免点到网页上的按钮、下拉框
  const swallow = (event) => {
    event.preventDefault();
    event.stopPropagation();
    event.stopImmediatePropagation();
  };
  for (const type of ["pointerdown", "mousedown", "pointerup", "mouseup", "dblclick", "contextmenu"]) on(type, swallow);
  on("click", (event) => {
    swallow(event);
    const target = fromEvent(event);
    stopPicking();
    if (target) onPick?.(target);
  });
  on("keydown", (event) => {
    if (event.key !== "Escape") return;
    swallow(event);
    stopPicking();
  });
  return state;
}
