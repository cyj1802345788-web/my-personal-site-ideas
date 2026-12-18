// 内容脚本入口：记住你最后点过的输入框，接收侧边栏/右键菜单/快捷键的指令。
import { getFieldDef, legacyKey } from "../core/fields.js";
import { normalizeProfile, resolveVersion } from "../core/profile.js";
import { HOST_ID, controlType, unitFor } from "./controls.js";
import { describeUnits, valueFor } from "./matcher.js";
import { ownBlock } from "./labels.js";
import { fillUnit } from "./fill.js";
import { closePanel, openPagePanel, openRegionPanel, toast } from "./panel.js";
import { startPicking, stopPicking } from "./pick.js";
import { buildPageSegments } from "./page.js";

if (!window.__resumeHelperLoaded) {
  window.__resumeHelperLoaded = true;

  let lastFocused = null;
  let lastContext = null;
  let lastPointer = null;
  let lastNotify = 0;

  const ownUi = (node) => node?.id === HOST_ID || Boolean(node?.closest?.(`#${HOST_ID}`));
  const target = (event) => {
    const node = event.composedPath?.()[0] || event.target;
    return node?.nodeType === 1 ? node : node?.parentElement;
  };

  const remember = (node) => {
    lastFocused = node;
    const now = Date.now();
    if (now - lastNotify > 400) {
      lastNotify = now;
      chrome.runtime.sendMessage({ type: "RH_FOCUS" }).catch(() => {});
    }
  };

  // 点到的位置对应哪个输入框：点在框上、下拉/日期组件外壳上（如日历图标），或只包着一个框的小容器上
  const CONTROL = 'input:not([type="hidden"]),textarea,select,[contenteditable="true"],[role="combobox"]';
  function controlFromPointer(node) {
    if (controlType(node)) return node;
    let element = node;
    for (let depth = 0; element && depth < 3; depth++, element = element.parentElement) {
      const controls = [...element.querySelectorAll(CONTROL)].filter((control) => controlType(control));
      if (controls.length === 1) return controls[0];
      if (controls.length > 1) {
        const block = ownBlock(controls[0]);
        return controls.every((control) => block.contains(control)) ? controls[0] : null;
      }
    }
    return null;
  }

  document.addEventListener("focusin", (event) => {
    const node = target(event);
    if (!node || ownUi(event.target) || !controlType(node)) return;
    remember(node);
  }, true);
  document.addEventListener("contextmenu", (event) => { if (!ownUi(event.target)) lastContext = target(event); }, true);
  document.addEventListener("pointerdown", (event) => {
    if (ownUi(event.target)) return;
    const node = target(event);
    lastPointer = node;
    const control = node ? controlFromPointer(node) : null;
    // 点了别处就忘掉之前的框，避免把内容填进旧的框
    if (control) remember(control);
    else lastFocused = null;
  }, true);

  async function loadResolved() {
    const data = await chrome.storage.local.get("profile");
    if (!data.profile) throw new Error("还没有资料，请先在“资料管理”里导入");
    return resolveVersion(normalizeProfile(data.profile));
  }

  function focusTarget() {
    return lastFocused?.isConnected ? lastFocused : null;
  }

  async function fillFocused({ sectionType, key, recordIndex }) {
    const element = focusTarget();
    if (!element) return { ok: false, reason: "no-target", message: "没有找到网页上的输入框" };
    const unit = unitFor(element);
    if (!unit) return { ok: false, reason: "no-target", message: "当前位置不是可填写的输入框" };
    const resolved = await loadResolved();
    const record = sectionType === "basic" ? null : resolved[sectionType]?.[recordIndex ?? 0];
    const [info] = describeUnits([unit]);
    const def = getFieldDef(sectionType, key);
    const row = { unit, info, key, datePart: def?.kind === "date" ? info.datePart : "" };
    const { value, note } = valueFor(row, sectionType, record, resolved.basic);
    const result = await fillUnit(unit, value, { key: legacyKey(sectionType, def), datePart: row.datePart, overwrite: true });
    if (result.status !== "filled") return { ok: false, reason: "fill-failed", message: result.message, value };
    element.focus?.();
    return { ok: true, message: [note, result.message].filter(Boolean).join("；"), value };
  }

  async function openRegion({ source, sectionType, recordIndex }, pickedAnchor = null) {
    closePanel();
    const anchor = pickedAnchor || (source === "context" ? (lastContext || lastPointer) : (focusTarget() || lastPointer));
    if (!anchor?.isConnected) {
      toast("请先点一下要填写的表单里的任意输入框，再试一次");
      return { ok: false, message: "没有找到要填写的区域：请先点一下网页表单里的输入框" };
    }
    const resolved = await loadResolved();
    openRegionPanel(anchor, resolved, { type: sectionType, recordIndex });
    return { ok: true };
  }

  async function openPage() {
    const resolved = await loadResolved();
    const segments = buildPageSegments(document, resolved);
    if (!segments.length) {
      toast("这个页面上没有找到可填写的输入框");
      return { ok: false, message: "这个页面上没有找到可填写的输入框（表单需要先点“编辑”才出现的，请先点开）" };
    }
    openPagePanel(segments, resolved);
    return { ok: true, segments: segments.length };
  }

  chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
    const handlers = {
      RH_PING: async () => ({ ok: true, hasFocus: Boolean(focusTarget()) }),
      RH_FILL_FOCUSED: () => fillFocused(message),
      RH_OPEN_REGION: () => openRegion(message),
      RH_OPEN_PAGE: () => openPage(),
      // 点选模式：所有框架都进入，哪个框架里点了就在哪里打开面板，其余由后台通知退出
      RH_START_PICK: async () => {
        closePanel();
        startPicking({
          hint: message.hint || "",
          onPick: (anchor) => {
            chrome.runtime.sendMessage({ type: "RH_PICK_DONE" }).catch(() => {});
            openRegion(message, anchor).catch((error) => toast(error.message || String(error)));
          }
        });
        return { ok: true };
      },
      RH_STOP_PICK: async () => {
        stopPicking();
        return { ok: true };
      }
    };
    const handler = handlers[message?.type];
    if (!handler) return false;
    handler()
      .then(sendResponse)
      .catch((error) => sendResponse({ ok: false, message: error.message || String(error) }));
    return true;
  });
}
