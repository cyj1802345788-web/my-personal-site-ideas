// 判断区域里每个框该填什么。
import { FIELDS, RECORD_TYPES, SECTION_TYPES, TYPE_HINTS, getFieldDef } from "../core/fields.js";
import { datePartValue, formatDateForInput, isPresent, pickerDateValue, precisionFromHint } from "../core/dates.js";
import { cleanLabel, labelInfo } from "./labels.js";
import { awardFullName } from "../core/profile.js";

const STRONG = 60;

function aliasScore(text, alias) {
  if (!text || !alias) return 0;
  if (text === alias) return 100;
  if (text.includes(alias)) return 45 + Math.min(alias.length, 8) * 5;
  if (alias.length >= 3 && text.length >= 2 && alias.includes(text)) return 30 + text.length * 3;
  return 0;
}

// 这些字段问的不是你本人的信息（如“第二国籍”“紧急联系人电话”“父亲姓名”），基本信息里不匹配
const NOT_SELF = /第二|其他国籍|绿卡|永久居留|紧急|联系人|父亲|母亲|父母|配偶|家庭成员|亲属|推荐人|内推人|证明人|担保人|second|emergency|greencard/i;

export function matchText(texts, type) {
  const notSelf = type === "basic" && NOT_SELF.test(texts.label || "");
  let best = null;
  for (const def of FIELDS[type] || []) {
    // 问的不是本人信息时，只允许匹配专门的字段（如紧急联系人）
    if (notSelf && !def.other) continue;
    if (!notSelf && def.other && !NOT_SELF.test(texts.placeholder || "")) {
      // 专门字段只在字段名本身带“紧急联系人”等字样时才匹配
      continue;
    }
    for (const alias of def.aliases) {
      const target = cleanLabel(alias);
      // 只看网页上显示的字段名和占位提示，不看代码里的英文属性名（容易误判）
      const score = Math.max(aliasScore(texts.label, target), aliasScore(texts.placeholder, target) * 0.85);
      if (score > (best?.score || 0)) best = { def, score };
    }
  }
  return best && best.score >= 40 ? best : null;
}

function detectDatePart(info, unit) {
  // 完整的日期/月份选择器（如占位提示“选择月份”的 Element 月份框）不是拆开的“年/月”框。
  if (["date", "month", "date-text"].includes(unit.type)) return "";
  if (unit.element.closest('.el-date-editor,.ant-picker,.ivu-date-picker,.arco-picker,.semi-datepicker')) return "";
  const text = `${info.label}|${info.placeholder}`;
  if (/(^|\|)(年|年份)($|\|)|year/.test(text) || /选择年|请选择年/.test(info.rawPlaceholder)) return "year";
  if (/(^|\|)(月|月份)($|\|)|month/.test(text) || /选择月|请选择月/.test(info.rawPlaceholder)) return "month";
  if (/(^|\|)(日|日期中的日)($|\|)/.test(text)) return "day";
  if (unit.type === "select") {
    const texts = [...unit.element.options].map((option) => option.textContent.trim()).filter(Boolean);
    const years = texts.filter((text) => /^\d{4}年?$/.test(text)).length;
    const months = texts.filter((text) => /^\d{1,2}月?$/.test(text) && Number(text.replace("月", "")) <= 12).length;
    if (years >= 3 && years >= texts.length / 2) return "year";
    if (months >= 6 && months >= texts.length / 2) return "month";
  }
  return "";
}

export function describeUnits(units) {
  return units.map((unit) => {
    const info = labelInfo(unit.element);
    if (unit.type === "radio-group") {
      // 单选的字段名在选项外面，例如“性别：○男 ○女”，不能用选项文字“男”。
      const optionLabels = new Set(unit.elements.map((radio) => cleanLabel(radio.labels?.[0]?.textContent || "")));
      if (optionLabels.has(info.label)) info.label = "";
      if (!info.label) {
        const container = unit.elements.length > 1 ? commonAncestor(unit.elements) : unit.element.parentElement;
        const outer = container ? labelInfo(container) : null;
        if (outer?.label && !optionLabels.has(outer.label)) info.label = outer.label;
        if (container) info.group = container.parentElement || container;
      }
    }
    return { unit, ...info, datePart: detectDatePart(info, unit) };
  });
}

function commonAncestor(elements) {
  let node = elements[0].parentElement;
  while (node && !elements.every((element) => node.contains(element))) node = node.parentElement;
  return node;
}

function headingTexts(region) {
  const texts = [];
  const pick = (root, limit) => {
    for (const node of root.querySelectorAll('h1,h2,h3,h4,h5,legend,[class*="title"],[class*="Title"],[class*="header"],[class*="head"]')) {
      if (node.closest("#resume-helper-host")) continue;
      const text = node.textContent.trim();
      if (text && text.length <= 16) texts.push(text);
      if (texts.length >= limit) break;
    }
  };
  pick(region, 3);
  // 区域前面的兄弟元素和上层元素里的标题
  let node = region;
  for (let depth = 0; depth < 4 && node; depth++) {
    let sibling = node.previousElementSibling;
    for (let step = 0; sibling && step < 3; step++, sibling = sibling.previousElementSibling) {
      const text = sibling.textContent.trim();
      if (text && text.length <= 16) texts.push(text);
      else if (sibling.querySelector) pick(sibling, texts.length + 1);
    }
    node = node.parentElement;
  }
  return texts;
}

// 推断区域类型：基本信息 / 教育 / 实习 / 项目 / 校园 / 获奖 / 证书。
export function inferType(region, infos) {
  const scores = {};
  const headings = headingTexts(region);
  for (const type of ["basic", ...RECORD_TYPES]) {
    let score = 0;
    for (const info of infos) {
      const match = matchText(info, type);
      if (match && match.score >= STRONG && match.def.kind !== "range") score += match.score >= 100 ? 1.2 : 1;
    }
    // 最近的标题权重最高
    const headingIndex = headings.findIndex((text) => TYPE_HINTS[type].test(text));
    if (headingIndex >= 0) score += Math.max(1.5, 4 - headingIndex * 0.5);
    scores[type] = score;
  }
  const ranked = Object.entries(scores).sort((a, b) => b[1] - a[1]);
  return { type: ranked[0][1] > 0 ? ranked[0][0] : "basic", scores, headings };
}

// 为每个框分配字段。处理“起止时间”这种一个标题下有 2 个或 4 个框的情况。
export function assignKeys(infos, type) {
  const rows = infos.map((info) => {
    const match = matchText(info, type);
    return { unit: info.unit, info, key: match?.def.key || "", score: match?.score || 0, datePart: info.datePart || "", role: "" };
  });
  const groups = new Map();
  for (const row of rows) {
    const def = getFieldDef(type, row.key);
    if (!def || !["date", "range"].includes(def.kind) || !row.info.group) continue;
    if (!groups.has(row.info.group)) groups.set(row.info.group, []);
    groups.get(row.info.group).push(row);
  }
  for (const members of groups.values()) {
    const keys = new Set(members.map((row) => row.key));
    const isRange = keys.has("range") || (members.length >= 2 && keys.size === 1 && !members.some((row) => row.datePart));
    if (isRange && type !== "basic" && getFieldDef(type, "startDate")) {
      if (members.length === 1) {
        members[0].key = "range";
      } else if (members.length === 4) {
        [["startDate", "year"], ["startDate", "month"], ["endDate", "year"], ["endDate", "month"]].forEach(([key, part], index) => {
          members[index].key = key;
          members[index].datePart = part;
        });
      } else {
        members[0].key = "startDate";
        members[members.length - 1].key = "endDate";
        for (const row of members.slice(1, -1)) row.key = "";
      }
    }
  }
  return rows;
}

export function valueFor(row, type, record, basic) {
  const source = type === "basic" ? basic : record;
  if (!source || !row.key) return { value: "", note: "" };
  const def = getFieldDef(type, row.key);
  const precision = datePrecision(row.unit);
  if (row.key === "range") {
    const start = source.startDate || "";
    const end = source.endDate || "";
    if (!start && !end) return { value: "", note: "" };
    const format = (value, role) => formatDateForInput(value, { placeholder: row.info.rawPlaceholder, role, precision }).value;
    return { value: `${format(start, "start")} 至 ${format(end, "end")}`, note: "" };
  }
  const raw = type === "awards" && row.key === "fullName" ? awardFullName(source) : String(source[row.key] ?? "");
  if (!raw) return { value: "", note: "" };
  if (def?.kind === "date") {
    const role = dateRole(row.key);
    if (row.datePart) return { value: datePartValue(raw, row.datePart, role), note: "" };
    if (isPresent(raw)) return { value: "至今", note: "" };
    if (["text", "date", "month", "date-text", "textarea"].includes(row.unit.type)) {
      const inputType = row.unit.type === "date-text" ? "text" : row.unit.type;
      return formatDateForInput(raw, { inputType, placeholder: row.info.rawPlaceholder, role, precision });
    }
    if (row.unit.type === "custom-picker") {
      const value = pickerDateValue(raw, { role, monthOnly: precision === "month" });
      return { value, note: value ? "" : "资料只有年份，请在资料管理页补上月份" };
    }
  }
  return { value: raw, note: "" };
}

// 开始类（入学、开始）还是结束类（毕业、结束）时间
export function dateRole(key) {
  return /^(endDate|graduationDate)$/.test(key) ? "end" : "start"; // enrollmentDate、startDate 等为开始类
}

// 从组件库的类名和占位提示判断这个日期框要“年月”还是“年月日”。
export function datePrecision(unit) {
  const element = unit?.element;
  if (!element) return "";
  if (unit.type === "date") return "day";
  if (unit.type === "month") return "month";
  const wrapper = element.closest('.el-date-editor,.ant-picker,.ivu-date-picker,.arco-picker,.semi-datepicker');
  const classes = `${wrapper?.className || ""} ${element.className || ""}`;
  if (/el-date-editor--(month|monthrange)|ant-picker-month|picker-month|month-picker/i.test(classes)) return "month";
  if (/el-date-editor--(date|daterange|datetime)/i.test(classes)) return "day";
  return precisionFromHint(element.getAttribute("placeholder") || "");
}

function textAndValues(root, exclude) {
  const values = [...root.querySelectorAll("input,textarea")]
    .filter((element) => !exclude?.contains(element))
    .map((element) => element.value);
  let text = "";
  if (exclude && root.contains(exclude)) {
    const clone = root.cloneNode(true);
    // 去掉区域本身的文字，只看同一栏目里的其他经历
    const path = [];
    for (let node = exclude; node !== root; node = node.parentElement) path.unshift([...node.parentElement.children].indexOf(node));
    const target = path.reduce((node, index) => node?.children[index], clone);
    target?.remove();
    text = clone.textContent || "";
  } else text = root.textContent || "";
  return `${text}|${values.join("|")}`;
}

// 找到区域所在的栏目，例如“教育经历”整块。找不到就返回 null。
export function findSectionContainer(region, type) {
  let node = region.parentElement;
  for (let depth = 0; node && depth < 6 && node.tagName !== "BODY"; depth++, node = node.parentElement) {
    const titles = [...node.querySelectorAll('h1,h2,h3,h4,h5,legend,[class*="title"],[class*="Title"],[class*="header"],[class*="head"]')]
      .filter((title) => !region.contains(title))
      .map((title) => title.textContent.trim())
      .filter((text) => text && text.length <= 16);
    if (titles.some((text) => TYPE_HINTS[type].test(text))) return node;
  }
  return null;
}

// 选出默认要填的那一段经历：区域里已经写了学校/公司名就用那一段；否则跳过同一栏目里已出现过的经历。
export function pickDefaultRecord(type, records, region, units) {
  if (!records?.length || type === "basic") return 0;
  const identity = SECTION_TYPES[type]?.identity;
  const regionText = units.map((unit) => String(unit.element.value || "")).join("|") + "|" + (region.textContent || "");
  const inRegion = records.findIndex((record) => record[identity] && regionText.includes(record[identity]));
  if (inRegion >= 0) return inRegion;
  const section = findSectionContainer(region, type);
  if (!section) return 0;
  const sectionText = textAndValues(section, region);
  const unused = records.findIndex((record) => record[identity] && !sectionText.includes(record[identity]));
  return unused >= 0 ? unused : 0;
}
