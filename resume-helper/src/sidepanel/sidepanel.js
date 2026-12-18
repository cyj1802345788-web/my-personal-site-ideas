// 侧边栏：切换简历版本、点条目填入网页当前输入框、一键打开区域填写。
import { FIELDS, RECORD_TYPES, SECTION_TYPES } from "../core/fields.js";
import { displayDate } from "../core/dates.js";
import { maskValue, recordTitle, resolveVersion } from "../core/profile.js";
import { loadProfile, onProfileChanged, setActiveVersion } from "../core/storage.js";

const $ = (selector) => document.querySelector(selector);
let profile = null;
let toastTimer = null;
const openSections = new Set(["basic"]);

function toast(text, isError = false) {
  const box = $("#toast");
  box.textContent = text;
  box.className = isError ? "error" : "";
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 2800);
}

function sendToPage(payload) {
  return chrome.runtime.sendMessage({ type: "RH_TO_PAGE", payload }).catch((error) => ({ ok: false, reason: "unreachable", message: error.message }));
}

async function copy(text) {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function displayValue(def, value) {
  if (def.sensitive) return maskValue(value);
  if (def.kind === "date") return displayDate(value);
  return value;
}

async function fillItem(item) {
  const response = await sendToPage({ type: "RH_FILL_FOCUSED", sectionType: item.type, key: item.key, recordIndex: item.recordIndex });
  if (response?.ok) {
    toast(`已填入：${item.label}${response.message ? `（${response.message}）` : ""}`);
    return;
  }
  const copied = await copy(item.value);
  if (response?.reason === "no-target" || response?.reason === "unreachable") {
    toast(copied ? `${response.message}，已复制“${item.label}”，可直接粘贴` : response.message, !copied);
  } else {
    toast(`${response?.message || "填写失败"}${copied ? "，已复制到剪贴板" : ""}`, true);
  }
}

function itemNode(item) {
  const node = document.createElement("div");
  node.className = "item";
  node.title = item.def.sensitive ? "敏感信息：点击后才会填入" : item.value;
  const key = Object.assign(document.createElement("span"), { className: "k", textContent: item.label });
  const value = Object.assign(document.createElement("span"), { className: `v${item.def.kind === "longtext" ? " long" : ""}`, textContent: displayValue(item.def, item.value) });
  const copyButton = Object.assign(document.createElement("button"), { className: "copy", textContent: "复制" });
  copyButton.addEventListener("click", async (event) => {
    event.stopPropagation();
    toast((await copy(item.value)) ? `已复制：${item.label}` : "复制失败", false);
  });
  node.append(key, value, copyButton);
  node.addEventListener("click", () => fillItem(item));
  return node;
}

function matches(query, ...texts) {
  if (!query) return true;
  return texts.some((text) => String(text ?? "").toLowerCase().includes(query));
}

function sectionNode(type, title, count, body) {
  const details = document.createElement("details");
  details.className = "section";
  details.open = openSections.has(type) || Boolean($("#search").value.trim());
  details.addEventListener("toggle", () => { if (details.open) openSections.add(type); else openSections.delete(type); });
  const summary = document.createElement("summary");
  summary.append(Object.assign(document.createElement("span"), { textContent: title }), Object.assign(document.createElement("span"), { className: "count", textContent: count }));
  details.append(summary, ...body);
  return details;
}

function render() {
  const select = $("#version");
  select.replaceChildren(...profile.versions.map((version) => {
    const option = new Option(version.name, version.id);
    option.selected = version.id === profile.activeVersionId;
    return option;
  }));
  const resolved = resolveVersion(profile);
  const query = $("#search").value.trim().toLowerCase();
  const list = $("#list");
  list.replaceChildren();

  const basicItems = FIELDS.basic
    .map((def) => ({ type: "basic", key: def.key, label: def.label, def, value: String(resolved.basic[def.key] ?? ""), recordIndex: null }))
    .filter((item) => item.value && matches(query, item.label, item.def.sensitive ? "" : item.value));
  if (basicItems.length) list.append(sectionNode("basic", "基本信息", `${basicItems.length} 项`, basicItems.map(itemNode)));

  for (const type of RECORD_TYPES) {
    const records = resolved[type] || [];
    if (!records.length) continue;
    const blocks = [];
    records.forEach((record, recordIndex) => {
      const items = FIELDS[type]
        .filter((def) => def.kind !== "range")
        .map((def) => ({ type, key: def.key, label: def.label, def, value: String(record[def.key] ?? ""), recordIndex }))
        .filter((item) => item.value);
      const title = recordTitle(type, record);
      const visible = items.filter((item) => matches(query, item.label, item.value, title));
      if (!visible.length) return;
      const block = document.createElement("div");
      block.className = "record";
      const head = document.createElement("div");
      head.className = "record-head";
      const fillButton = Object.assign(document.createElement("button"), { textContent: "填这一段", title: "点击后到网页上点选要填这段经历的表单区域" });
      fillButton.addEventListener("click", () => startPick({ sectionType: type, recordIndex, hint: `填写第${recordIndex + 1}段 ${record[SECTION_TYPES[type].identity] || ""}` }));
      head.append(Object.assign(document.createElement("span"), { className: "title", textContent: `第${recordIndex + 1}段 ${title}`, title }), fillButton);
      block.append(head, ...visible.map(itemNode));
      blocks.push(block);
    });
    if (blocks.length) list.append(sectionNode(type, SECTION_TYPES[type].label, `${records.length} 段`, blocks));
  }
  if (!list.children.length) list.append(Object.assign(document.createElement("p"), { className: "empty", textContent: query ? "没有匹配的条目" : "当前版本没有资料，请到“资料管理”里填写或导入" }));
}

$("#version").addEventListener("change", async (event) => {
  profile = await setActiveVersion(event.target.value);
  render();
  toast(`已切换到：${profile.versions.find((version) => version.id === profile.activeVersionId).name}`);
});
$("#manage").addEventListener("click", () => chrome.runtime.openOptionsPage());
$("#page").addEventListener("click", async () => {
  const response = await sendToPage({ type: "RH_OPEN_PAGE" });
  if (!response?.ok) toast(response?.message || "打开失败", true);
});
async function startPick(extra = {}) {
  const response = await sendToPage({ type: "RH_START_PICK", ...extra });
  if (response?.ok) toast("请到网页上移动鼠标，框出要填写的区域后点击；按 Esc 取消");
  else toast(response?.message || "无法在这个页面上点选", true);
}
$("#region").addEventListener("click", () => startPick());
$("#search").addEventListener("input", render);

onProfileChanged((next) => { profile = next; render(); });
profile = await loadProfile();
render();
