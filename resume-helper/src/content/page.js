// 整页填写：把页面拆成“栏目 → 第几段经历”，每段对应一条资料。
import { SECTION_TYPES } from "../core/fields.js";
import { awardFullName } from "../core/profile.js";
import { HOST_ID, collectUnits } from "./controls.js";
import { describeUnits, inferType, matchText } from "./matcher.js";

// 栏目标题（比字段名更严格，避免把“公司名称”这类字段名当成标题）
const SECTION_HEADINGS = {
  basic: /^(基本信息|个人信息|基础信息|联系方式|联系信息|个人资料|个人基本信息|基本资料)$/,
  education: /^(教育(经历|背景|信息|情况)|学历(信息|经历)|学习经历|教育及培训经历)$/,
  internships: /^(实习(经历|经验|信息)|工作(经历|经验|信息)|职业经历|实践经历|实习\/?工作经历|工作\/?实习经历|社会实践)$/,
  projects: /^(项目(经历|经验|信息)|科研(经历|项目)|项目\/?科研经历)$/,
  campus: /^(校园(经历|经验|活动)|社团(经历|活动)?|学生(工作|干部)(经历)?|在校(经历|实践)|校内(经历|职务))$/,
  awards: /^(获奖(经历|情况|信息)|奖项|荣誉(奖励|经历|奖项)?|奖励(情况)?|获奖及荣誉|荣誉奖励|奖惩情况)$/,
  certificates: /^(证书|技能证书|资格证书|证书信息|语言能力|外语(能力|水平)|语言及证书|技能及证书)$/
};
const SKIP = `nav,aside,[role="navigation"],#${HOST_ID},label,.el-form-item__label,.ant-form-item-label,option,select,button,textarea`;

export function headingType(element) {
  if (element.childElementCount > 4 || element.closest(SKIP)) return null;
  const raw = element.textContent.trim();
  if (!raw || raw.length > 20) return null;
  if (element.querySelector("input,textarea,select,[role=combobox]")) return null;
  // 只认最里层的那个元素，不认包着它的外壳
  if ([...element.children].some((child) => child.textContent.trim() === raw)) return null;
  const text = raw.replace(/[\s*＊:：+＋]|添加|新增|编辑|\(\d+\)|（\d+）/g, "");
  for (const [type, pattern] of Object.entries(SECTION_HEADINGS)) if (pattern.test(text)) return type;
  return null;
}

function commonAncestor(elements) {
  const list = elements.filter(Boolean);
  if (!list.length) return null;
  let node = list[0].parentElement;
  while (node && !list.every((element) => node.contains(element))) node = node.parentElement;
  return node;
}

// 按文档顺序：每个输入框归到它前面最近的栏目标题下。
function splitByHeadings(doc, units) {
  const unitByElement = new Map(units.map((unit) => [unit.element, unit]));
  const runs = [];
  const headings = [];
  let current = null;
  for (const element of doc.body.querySelectorAll("*")) {
    const type = headingType(element);
    if (type) {
      current = { type, heading: element, units: [] };
      headings.push(element);
      runs.push(current);
      continue;
    }
    const unit = unitByElement.get(element);
    if (!unit) continue;
    if (!current) {
      current = { type: "", heading: null, units: [] };
      runs.push(current);
    }
    current.units.push(unit);
  }
  for (const run of runs) {
    const index = headings.indexOf(run.heading);
    run.nextHeading = index >= 0 ? headings[index + 1] || null : headings[0] || null;
  }
  return runs.filter((run) => run.units.length);
}

// 栏目标题到下一个栏目标题之间的文字（包括已保存、只显示文字的经历卡片）
function sectionText(doc, run) {
  const range = doc.createRange();
  if (run.heading) range.setStartAfter(run.heading);
  else range.setStartBefore(run.units[0].element);
  if (run.nextHeading && run.nextHeading.compareDocumentPosition(run.units[0].element) & 2) range.setEndBefore(run.nextHeading);
  else range.setEndAfter(doc.body.lastChild || doc.body);
  return range.toString();
}

// 一个栏目里按“学校/公司/项目名”这些身份字段拆成多段经历。
function splitRecords(run, infosByUnit, allElements) {
  const identity = SECTION_TYPES[run.type]?.identity;
  if (!identity) return [{ units: run.units, identityUnit: null }];
  const keyOf = (unit) => matchText(infosByUnit.get(unit), run.type)?.def.key || "";
  let identityUnits = run.units.filter((unit) => keyOf(unit) === identity || (run.type === "awards" && keyOf(unit) === "fullName"));
  if (identityUnits.length <= 1) {
    // 每段只有一两个框（例如每段只有一个“获奖项”）：重复出现最多的字段，出现几次就是几段
    const counts = new Map();
    for (const unit of run.units) {
      const key = keyOf(unit);
      if (key) counts.set(key, (counts.get(key) || 0) + 1);
    }
    const [repeated, times] = [...counts].sort((a, b) => b[1] - a[1])[0] || ["", 0];
    if (times >= 2) identityUnits = run.units.filter((unit) => keyOf(unit) === repeated);
  }
  if (identityUnits.length <= 1) return [{ units: run.units, identityUnit: identityUnits[0] || null }];
  const runElements = new Set(run.units.map((unit) => unit.element));
  const foreign = allElements.filter((element) => !runElements.has(element));
  const records = identityUnits.map((unit) => {
    let container = unit.element;
    while (container.parentElement) {
      const parent = container.parentElement;
      if (identityUnits.some((other) => other !== unit && parent.contains(other.element))) break;
      if (foreign.some((element) => parent.contains(element))) break;
      container = parent;
    }
    return { container, identityUnit: unit, units: [] };
  });
  for (const unit of run.units) {
    const owner = records.find((record) => record.container.contains(unit.element));
    if (owner) owner.units.push(unit);
    else {
      // 不在任何容器里的框，归到文档顺序上前一段
      const before = records.filter((record) => record.identityUnit.element.compareDocumentPosition(unit.element) & 4);
      (before.pop() || records[0]).units.push(unit);
    }
  }
  return records.filter((record) => record.units.length);
}

// 给同一类经历的各段分配资料：已写了名称的对上原资料；空白段按顺序用还没出现过的资料。
function assignRecords(doc, runs, resolved) {
  const byType = new Map();
  for (const run of runs) {
    if (run.type === "basic") continue;
    if (!byType.has(run.type)) byType.set(run.type, { segments: [], text: "" });
    const entry = byType.get(run.type);
    entry.segments.push(...run.segments);
    entry.text += `|${sectionText(doc, run)}`;
  }
  for (const [type, { segments, text }] of byType) {
    const records = resolved[type] || [];
    const identity = SECTION_TYPES[type].identity;
    const used = new Set();
    records.forEach((record, index) => { if (record[identity] && text.includes(record[identity])) used.add(index); });
    for (const segment of segments) {
      const current = String(segment.identityUnit?.element.value || "").trim();
      const names = (record) => [record[identity], type === "awards" ? awardFullName(record) : ""].filter(Boolean);
      const hit = current ? records.findIndex((record) => names(record).some((name) => name === current || current.includes(name))) : -1;
      if (hit >= 0) {
        segment.recordIndex = hit;
        used.add(hit);
      }
    }
    for (const segment of segments) {
      if (segment.recordIndex !== undefined) continue;
      const next = records.findIndex((_, index) => !used.has(index));
      segment.recordIndex = next >= 0 ? next : null;
      if (next >= 0) used.add(next);
    }
  }
}

export function buildPageSegments(doc, resolved) {
  const units = collectUnits(doc.body);
  if (!units.length) return [];
  const infos = describeUnits(units);
  const infosByUnit = new Map(infos.map((info) => [info.unit, info]));
  const allElements = units.flatMap((unit) => unit.elements);
  const runs = splitByHeadings(doc, units);
  for (const run of runs) {
    if (!run.type) {
      // 标题前或页面没有栏目标题：整体推断类型
      const element = commonAncestor(run.units.map((unit) => unit.element)) || doc.body;
      run.type = inferType(element, run.units.map((unit) => infosByUnit.get(unit))).type;
    }
    run.segments = splitRecords(run, infosByUnit, allElements).map((record) => ({
      type: run.type,
      element: record.container || commonAncestor(record.units.map((unit) => unit.element)) || doc.body,
      units: record.units,
      identityUnit: record.identityUnit
    }));
  }
  assignRecords(doc, runs, resolved);
  return runs.flatMap((run) => run.segments);
}
