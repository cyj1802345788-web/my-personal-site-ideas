// 资料管理页：编辑共用信息和各版本经历；新建/复制/删除版本；导入替换、导出备份。
import { FIELDS, RECORD_TYPES, SECTION_TYPES, VERSION_BASIC_KEYS } from "../core/fields.js";
import { classifyImport, emptyRecord, emptyVersion, normalizeProfile, recordTitle } from "../core/profile.js";
import { loadBackup, loadBundledProfile, loadProfile, onProfileChanged, restoreBackup, saveProfile } from "../core/storage.js";

const $ = (selector) => document.querySelector(selector);
const clone = (value) => JSON.parse(JSON.stringify(value));
let draft = null;
let editingId = null;
let dirty = false;
let pendingImport = null;
let toastTimer = null;

function toast(text, isError = false) {
  const box = $("#toast");
  box.textContent = text;
  box.className = isError ? "error" : "";
  box.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { box.hidden = true; }, 3000);
}

function setDirty(value) {
  dirty = value;
  $("#dirty").textContent = dirty ? "有未保存的修改" : "";
}

function editing() {
  return draft.versions.find((version) => version.id === editingId) || draft.versions[0];
}

function h(tag, props = {}, children = []) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === "class") node.className = value;
    else if (key === "text") node.textContent = value;
    else if (key.startsWith("on")) node.addEventListener(key.slice(2), value);
    else if (key === "dataset") Object.assign(node.dataset, value);
    else if (value !== undefined && value !== null && value !== false) node.setAttribute(key, value === true ? "" : value);
  }
  for (const child of [].concat(children)) if (child) node.append(child);
  return node;
}

function fieldInput(def, value, dataset) {
  const long = def.kind === "longtext";
  const control = long ? h("textarea", { dataset }) : h("input", { type: "text", dataset, placeholder: def.kind === "date" ? "YYYY-MM-DD 或 YYYY-MM，结束可写“至今”" : "" });
  control.value = value ?? "";
  return h("label", { class: `field${long ? " wide" : ""}` }, [h("span", { text: def.label + (def.sensitive ? "（敏感）" : "") }), control]);
}

function renderVersions() {
  const box = $("#versions");
  box.replaceChildren(...draft.versions.map((version) => {
    const active = version.id === draft.activeVersionId;
    return h("div", { class: `version${version.id === editingId ? " editing" : ""}`, onclick: () => { editingId = version.id; render(); } }, [
      h("div", {}, [h("span", { class: "name", text: version.name }), active ? h("span", { class: "badge", text: "当前使用" }) : null]),
      version.note ? h("div", { class: "note", text: version.note }) : null,
      h("div", { class: "row" }, [
        active ? null : h("button", { class: "small", text: "设为当前使用", onclick: (event) => { event.stopPropagation(); draft.activeVersionId = version.id; setDirty(true); render(); } }),
        draft.versions.length > 1 ? h("button", { class: "small danger", text: "删除", onclick: (event) => { event.stopPropagation(); removeVersion(version.id); } }) : null
      ])
    ]);
  }));
}

function renderEditor() {
  const version = editing();
  const editor = $("#editor");
  editor.replaceChildren();
  const versionDefs = FIELDS.basic.filter((def) => VERSION_BASIC_KEYS.includes(def.key));
  editor.append(h("section", { class: "card" }, [
    h("div", { class: "card-head" }, [h("h3", { text: `正在编辑：${version.name}` }), h("span", { class: "desc", text: "下面的内容只属于这个版本" })]),
    h("div", { class: "grid" }, [
      fieldInput({ label: "版本名称" }, version.name, { scope: "meta", key: "name" }),
      fieldInput({ label: "说明（用于哪类岗位）" }, version.note, { scope: "meta", key: "note" }),
      ...versionDefs.map((def) => fieldInput(
        def.key === "awardsSummary" ? { ...def, label: "获奖情况汇总（留空则自动用获奖列表生成）" } : def,
        version.basic[def.key],
        { scope: "vbasic", key: def.key }
      ))
    ])
  ]));
  const commonDefs = FIELDS.basic.filter((def) => !VERSION_BASIC_KEYS.includes(def.key));
  editor.append(h("section", { class: "card" }, [
    h("div", { class: "card-head" }, [h("h3", { text: "共用基本信息" }), h("span", { class: "desc", text: "所有版本共用，改一次全部生效" })]),
    h("div", { class: "grid" }, commonDefs.map((def) => fieldInput(def, draft.common[def.key], { scope: "common", key: def.key })))
  ]));
  for (const type of RECORD_TYPES) {
    const defs = FIELDS[type].filter((def) => def.kind !== "range");
    const records = version[type];
    editor.append(h("section", { class: "card" }, [
      h("div", { class: "card-head" }, [
        h("h3", { text: `${SECTION_TYPES[type].label}（${records.length} 段）` }),
        h("button", { text: "添加一段", onclick: () => { records.push(emptyRecord(type)); setDirty(true); renderEditor(); } })
      ]),
      ...records.map((record, index) => h("div", { class: "record" }, [
        h("div", { class: "record-head" }, [
          h("span", { class: "t", text: `第${index + 1}段 ${recordTitle(type, record)}` }),
          h("button", { class: "small", text: "上移", disabled: index === 0, onclick: () => moveRecord(records, index, -1) }),
          h("button", { class: "small", text: "下移", disabled: index === records.length - 1, onclick: () => moveRecord(records, index, 1) }),
          h("button", { class: "small danger", text: "删除", onclick: () => { if (confirm(`删除“${recordTitle(type, record)}”？`)) { records.splice(index, 1); setDirty(true); renderEditor(); } } })
        ]),
        h("div", { class: "grid" }, defs.map((def) => fieldInput(def, record[def.key], { scope: "record", type, index: String(index), key: def.key })))
      ]))
    ]));
  }
}

function moveRecord(records, index, delta) {
  const [item] = records.splice(index, 1);
  records.splice(index + delta, 0, item);
  setDirty(true);
  renderEditor();
}

function render() {
  renderVersions();
  renderEditor();
}

function removeVersion(id) {
  const version = draft.versions.find((item) => item.id === id);
  if (!confirm(`删除版本“${version.name}”？保存后无法恢复（建议先导出备份）。`)) return;
  draft.versions = draft.versions.filter((item) => item.id !== id);
  if (draft.activeVersionId === id) draft.activeVersionId = draft.versions[0].id;
  if (editingId === id) editingId = draft.versions[0].id;
  setDirty(true);
  render();
}

$("#editor").addEventListener("input", (event) => {
  const { scope, key, type, index } = event.target.dataset;
  if (!scope) return;
  const version = editing();
  const value = event.target.value;
  if (scope === "meta") version[key] = value;
  else if (scope === "vbasic") version.basic[key] = value;
  else if (scope === "common") draft.common[key] = value;
  else if (scope === "record") version[type][Number(index)][key] = value;
  setDirty(true);
  if (scope === "meta") renderVersions();
});

$("#save").addEventListener("click", async () => {
  try {
    draft = clone(await saveProfile(draft));
    setDirty(false);
    render();
    toast("已保存");
  } catch (error) {
    toast(`保存失败：${error.message}`, true);
  }
});

$("#newVersion").addEventListener("click", () => {
  const version = emptyVersion("新版本");
  draft.versions.push(version);
  editingId = version.id;
  setDirty(true);
  render();
});

$("#dupVersion").addEventListener("click", () => {
  const source = editing();
  const copy = { ...clone(source), id: emptyVersion().id, name: `${source.name}（副本）` };
  draft.versions.push(copy);
  editingId = copy.id;
  setDirty(true);
  render();
  toast("已复制，修改后记得保存");
});

function download(filename, data) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: "application/json" }));
  const link = h("a", { href: url, download: filename });
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const today = () => new Date().toISOString().slice(0, 10);
$("#exportVersion").addEventListener("click", () => {
  const version = editing();
  download(`简历版本_${version.name}_${today()}.json`, { kind: "resume-version", ...version });
});
$("#exportAll").addEventListener("click", () => download(`简历助手资料备份_${today()}.json`, draft));

$("#restore").addEventListener("click", async () => {
  if (!confirm("用插件内置资料（打包时的 data/profile.json）替换全部资料？当前资料会被覆盖，建议先导出备份。")) return;
  try {
    draft = clone(await saveProfile(await loadBundledProfile()));
    editingId = draft.activeVersionId;
    setDirty(false);
    render();
    toast("已恢复为内置资料");
  } catch (error) {
    toast(`恢复失败：${error.message}`, true);
  }
});

loadBackup().then((backup) => {
  if (!backup) return;
  const button = $("#restoreBackup");
  button.hidden = false;
  button.title = `备份时间：${backup.savedAt.slice(0, 16).replace("T", " ")}`;
  button.addEventListener("click", async () => {
    if (!confirm(`恢复到插件自动更新前的资料（${button.title}）？当前资料会被覆盖。`)) return;
    draft = clone(await restoreBackup());
    editingId = draft.activeVersionId;
    setDirty(false);
    render();
    toast("已恢复");
  });
});

$("#importBtn").addEventListener("click", () => $("#importFile").click());
$("#importFile").addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  event.target.value = "";
  if (!file) return;
  try {
    pendingImport = classifyImport(JSON.parse(await file.text()));
    showImportBox(file.name);
  } catch (error) {
    toast(`导入失败：${error.message}`, true);
  }
});

function showImportBox(fileName) {
  const box = $("#importBox");
  box.hidden = false;
  const cancel = h("button", { text: "取消", onclick: () => { pendingImport = null; box.hidden = true; } });
  if (pendingImport.kind === "profile") {
    box.replaceChildren(
      h("div", { text: `“${fileName}”是完整资料，包含 ${pendingImport.data.versions.length} 个版本。导入会替换现有全部资料。` }),
      h("div", { class: "row" }, [h("button", { class: "primary", text: "替换全部资料", onclick: () => applyImport("all") }), cancel])
    );
    return;
  }
  const choice = h("select", {}, [
    h("option", { value: "__new__", text: `新增为新版本“${pendingImport.data.name}”` }),
    ...draft.versions.map((version) => h("option", { value: version.id, text: `替换版本：${version.name}` }))
  ]);
  box.replaceChildren(
    h("div", { text: `“${fileName}”是单个简历版本：${pendingImport.data.name}` }),
    choice,
    h("div", { class: "row" }, [h("button", { class: "primary", text: "确认导入", onclick: () => applyImport(choice.value) }), cancel])
  );
}

async function applyImport(target) {
  const next = target === "all" ? pendingImport.data : clone(draft);
  if (target === "__new__") {
    const version = { ...pendingImport.data, id: emptyVersion().id };
    next.versions.push(version);
    editingId = version.id;
  } else if (target !== "all") {
    const index = next.versions.findIndex((version) => version.id === target);
    next.versions[index] = { ...pendingImport.data, id: target };
    editingId = target;
  } else editingId = next.activeVersionId;
  try {
    draft = clone(await saveProfile(normalizeProfile(next)));
    pendingImport = null;
    $("#importBox").hidden = true;
    setDirty(false);
    render();
    toast("导入完成并已保存");
  } catch (error) {
    toast(`导入失败：${error.message}`, true);
  }
}

window.addEventListener("beforeunload", (event) => {
  if (dirty) event.preventDefault();
});

onProfileChanged((next) => {
  if (dirty) return;
  draft = clone(next);
  if (!draft.versions.some((version) => version.id === editingId)) editingId = draft.activeVersionId;
  render();
});

draft = clone(await loadProfile());
editingId = draft.activeVersionId;
render();
