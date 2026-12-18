// 资料结构：common（各版本共用的基本信息）+ versions（每个简历版本各自的经历和专属信息）。
import { FIELDS, RECORD_TYPES, SECTION_TYPES, VERSION_BASIC_KEYS } from "./fields.js";
import { displayRange } from "./dates.js";

export const SCHEMA_VERSION = 2;

export function emptyRecord(type) {
  const record = {};
  for (const def of FIELDS[type] || []) if (def.kind !== "range") record[def.key] = "";
  return record;
}

export function emptyVersion(name = "新版本") {
  const version = { id: `v_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name, note: "", basic: {} };
  for (const type of RECORD_TYPES) version[type] = [];
  return version;
}

export function emptyProfile() {
  const version = emptyVersion("默认版本");
  return { schemaVersion: SCHEMA_VERSION, activeVersionId: version.id, common: {}, versions: [version] };
}

function cleanRecord(type, record) {
  const out = emptyRecord(type);
  for (const [key, value] of Object.entries(record || {})) out[key] = value == null ? "" : String(value);
  return out;
}

export function normalizeVersion(raw, fallbackName = "导入的版本") {
  const version = { ...emptyVersion(fallbackName), ...(raw?.id ? { id: String(raw.id) } : {}) };
  version.name = String(raw?.name || fallbackName);
  version.note = String(raw?.note || "");
  version.basic = {};
  for (const [key, value] of Object.entries(raw?.basic || {})) version.basic[key] = value == null ? "" : String(value);
  for (const type of RECORD_TYPES) {
    version[type] = Array.isArray(raw?.[type]) ? raw[type].map((record) => cleanRecord(type, record)) : [];
  }
  return version;
}

export function normalizeProfile(raw) {
  if (!raw || typeof raw !== "object" || !Array.isArray(raw.versions)) {
    throw new Error("资料格式不正确：缺少 versions 列表");
  }
  const common = {};
  for (const [key, value] of Object.entries(raw.common || {})) common[key] = value == null ? "" : String(value);
  const versions = raw.versions.map((version, index) => normalizeVersion(version, `版本${index + 1}`));
  if (!versions.length) versions.push(emptyVersion("默认版本"));
  const ids = new Set();
  for (const version of versions) {
    while (ids.has(version.id)) version.id = `${version.id}_2`;
    ids.add(version.id);
  }
  const activeVersionId = ids.has(raw.activeVersionId) ? raw.activeVersionId : versions[0].id;
  return { schemaVersion: SCHEMA_VERSION, dataVersion: Number(raw.dataVersion || 0), activeVersionId, common, versions, updatedAt: raw.updatedAt || "" };
}

// 插件内置资料更新后（dataVersion 变大）合并进浏览器里已存的资料：
// 共用信息以内置资料为准，但内置资料里为空、你自己填过的（如性别）保留；
// 同 id 的版本用内置资料替换；你自己新建的版本保留。
export function mergeBundled(stored, bundled) {
  const common = { ...stored.common };
  for (const [key, value] of Object.entries(bundled.common)) if (String(value ?? "").trim()) common[key] = value;
  const bundledIds = new Set(bundled.versions.map((version) => version.id));
  const versions = [...bundled.versions, ...stored.versions.filter((version) => !bundledIds.has(version.id))];
  const activeVersionId = versions.some((version) => version.id === stored.activeVersionId) ? stored.activeVersionId : bundled.activeVersionId;
  return normalizeProfile({ ...bundled, common, versions, activeVersionId, dataVersion: bundled.dataVersion });
}

// 判断导入的 JSON 是“完整资料”还是“单个版本”。
export function classifyImport(raw) {
  if (raw && Array.isArray(raw.versions)) return { kind: "profile", data: normalizeProfile(raw) };
  if (raw && (raw.kind === "resume-version" || RECORD_TYPES.some((type) => Array.isArray(raw[type])))) {
    return { kind: "version", data: normalizeVersion(raw, raw.name || "导入的版本") };
  }
  throw new Error("无法识别的文件：既不是完整资料（含 versions），也不是单个简历版本（含 education/internships 等）");
}

export function getVersion(profile, versionId) {
  return profile.versions.find((version) => version.id === versionId) || profile.versions[0];
}

export function getActiveVersion(profile) {
  return getVersion(profile, profile.activeVersionId);
}

// 获奖汇总里只写年份，例如“2025年第三届示例杯…二等奖”
export function awardLine(award) {
  const year = String(award.date || "").match(/^\d{4}/)?.[0];
  const title = awardFullName(award);
  // 全称里已经有年份（如“2022-2023年度三好学生”）就不再加
  return [year && !/\d{4}/.test(title) ? `${year}年` : "", title].filter(Boolean).join("");
}

// 获奖全称：资料里写了就用资料的，否则用“名称+等级”拼
export function awardFullName(award) {
  return String(award.fullName || "").trim() || [award.name, award.result].filter(Boolean).join("");
}

// 把共用信息和版本信息合并成填写时直接用的数据。
export function resolveVersion(profile, versionId) {
  const version = getVersion(profile, versionId ?? profile.activeVersionId);
  const basic = { ...profile.common };
  for (const [key, value] of Object.entries(version.basic || {})) if (String(value ?? "").trim()) basic[key] = value;
  if (!String(basic.awardsSummary ?? "").trim() && version.awards?.length) {
    basic.awardsSummary = version.awards.map(awardLine).filter(Boolean).join("；");
  }
  const resolved = { id: version.id, name: version.name, basic };
  for (const type of RECORD_TYPES) resolved[type] = version[type] || [];
  return resolved;
}

export function recordTitle(type, record) {
  if (!record) return "";
  const identity = record[SECTION_TYPES[type]?.identity] || "";
  const extra = {
    education: [record.level, record.major].filter(Boolean).join(" "),
    internships: record.position,
    projects: record.role,
    campus: record.position,
    awards: [record.level, record.result].filter(Boolean).join(" "),
    certificates: record.score
  }[type] || "";
  const range = record.startDate || record.endDate ? displayRange(record.startDate, record.endDate) : record.date || "";
  return [identity || "（未命名）", extra, range].filter(Boolean).join(" · ");
}

export function maskValue(value) {
  const text = String(value ?? "");
  if (text.length <= 8) return text.replace(/./g, "*");
  return `${text.slice(0, 4)}${"*".repeat(text.length - 8)}${text.slice(-4)}`;
}

export function isVersionBasicKey(key) {
  return VERSION_BASIC_KEYS.includes(key);
}
