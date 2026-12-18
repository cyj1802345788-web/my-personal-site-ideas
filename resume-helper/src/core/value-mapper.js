import { normalizeText } from "./normalize.js";

const CANONICAL_GROUPS = Object.freeze({
  "profile.gender": Object.freeze({
    MALE: ["男", "男性", "male", "m"],
    FEMALE: ["女", "女性", "female", "f"]
  }),
  "profile.politicalStatus": Object.freeze({
    LEAGUE_MEMBER: ["共青团员", "团员", "中国共产主义青年团团员"],
    PARTY_MEMBER: ["中共党员", "共产党员", "中国共产党党员"],
    PROBATIONARY_PARTY_MEMBER: ["中共预备党员", "预备党员"],
    MASSES: ["群众", "普通群众"],
    OTHER: ["其他"]
  }),
  "profile.ethnicity": Object.freeze({
    HAN: ["汉", "汉族"],
    OTHER: ["其他", "其他民族"]
  }),
  "basic.health": Object.freeze({
    HEALTHY: ["健康", "良好", "身体健康", "健康良好", "优良", "良"]
  }),
  "basic.maritalStatus": Object.freeze({
    SINGLE: ["未婚", "单身", "未婚未育"],
    MARRIED: ["已婚", "已婚未育", "已婚已育"],
    OTHER: ["离异", "丧偶", "其他"]
  }),
  "education.level": Object.freeze({
    HIGH_SCHOOL: ["高中", "高中生", "high school"],
    ASSOCIATE: ["大专", "专科", "专科生", "associate", "associate degree"],
    BACHELOR: ["本科", "本科生", "大学本科", "bachelor", "bachelor's degree", "undergraduate"],
    MASTER: ["硕士", "硕士研究生", "研究生", "master", "master's degree", "postgraduate"],
    DOCTOR: ["博士", "博士研究生", "doctor", "doctoral", "phd", "ph.d"]
  }),
  "education.degree": Object.freeze({
    BACHELOR: ["学士", "学士学位", "bachelor", "bachelor's degree"],
    MASTER: ["硕士", "硕士学位", "工学硕士", "master", "master's degree"],
    DOCTOR: ["博士", "博士学位", "doctor", "doctoral degree", "phd"]
  }),
  "education.educationMode": Object.freeze({
    FULL_TIME: ["全日制", "全国普通高等院校全日制", "普通高等院校全日制", "普通高校全日制", "普通全日制", "全脱产", "full time", "full-time", "fulltime"],
    PART_TIME: ["非全日制", "在职", "part time", "part-time", "parttime"]
  }),
  "language.englishLevel": Object.freeze({
    CET4: ["cet4", "cet-4", "英语四级", "大学英语四级", "四级"],
    CET6: ["cet6", "cet-6", "英语六级", "大学英语六级", "六级"],
    TEM4: ["tem4", "tem-4", "专业英语四级", "专四"],
    TEM8: ["tem8", "tem-8", "专业英语八级", "专八"]
  }),
  "identity.documentType": Object.freeze({
    ID_CARD: ["居民身份证", "中华人民共和国居民身份证", "身份证", "大陆身份证", "id card", "identity card"]
  }),
  "education.majorCategory": Object.freeze({
    TRANSPORT: ["交通类", "交通运输类", "交通工程类", "道路交通类"],
    CIVIL: ["土木类", "土木工程类", "建筑土木类"],
    ENGINEERING: ["工学", "工学类", "工程类"],
    OTHER: ["其他类", "其他"]
  })
});

const FALLBACK_GROUPS = Object.freeze({
  "education.majorCategory": Object.freeze(["TRANSPORT", "OTHER", "CIVIL", "ENGINEERING"])
});

function normalizedAliases(groups) {
  return Object.entries(groups || {}).map(([canonical, aliases]) => ({
    canonical,
    aliases: [canonical, ...aliases].map(normalizeText)
  }));
}

function canonicalValue(value, profileKey) {
  const normalized = normalizeText(value);
  if (!normalized) return null;
  const group = normalizedAliases(CANONICAL_GROUPS[profileKey]);
  return group.find((entry) => entry.aliases.includes(normalized))?.canonical || null;
}

function unmatched() {
  return { matched: false, optionValue: null, optionText: null, confidence: 0 };
}

function locationOptionMatch(value, options, profileKey) {
  if (!profileKey?.startsWith("location.")) return null;
  const normalizedValue = normalizeText(value).replace(/\s+/g, "");
  const candidates = options
    .filter((option) => !option.disabled)
    .map((option) => {
      const text = normalizeText(option.text || option.value).replace(/\s+/g, "");
      const stem = text.replace(/(特别行政区|自治区|自治州|地区|省|市|区|县|旗)$/g, "");
      return { option, text, stem };
    })
    .filter(({ text, stem }) =>
      text &&
      !/^(请选择|选择|全部|全国|不限)$/.test(text) &&
      (normalizedValue.includes(text) || (stem.length >= 2 && normalizedValue.includes(stem)))
    )
    .sort((first, second) => second.text.length - first.text.length);
  const matched = candidates[0]?.option;
  if (!matched) return null;
  return {
    matched: true,
    optionValue: String(matched.value),
    optionText: String(matched.text ?? ""),
    confidence: 90
  };
}

// 视力：取开头的数字比较，“5.1”能选中“5.1（正常）”，“4.2（500度）”能选中“4.2”。
function visionNumber(text) {
  const match = normalizeText(text).match(/^(\d+(?:\.\d+)?)/);
  return match ? Number(match[1]) : null;
}

function visionOptionMatch(value, options, profileKey) {
  if (profileKey !== "basic.vision") return null;
  const target = visionNumber(value);
  if (target === null) return null;
  // 先比显示文字；选项值常是序号（1、2…），只在文字对不上时才比值，避免“5.0”误选值为“5”的项
  const matched =
    options.find((option) => visionNumber(option.text) === target) ||
    options.find((option) => !String(option.text ?? "").trim() && visionNumber(option.value) === target);
  if (!matched) return null;
  return { matched: true, optionValue: String(matched.value), optionText: String(matched.text ?? ""), confidence: 95 };
}

export function mapValueToOptions(value, options, profileKey) {
  const normalizedValue = normalizeText(value);
  if (!normalizedValue || !Array.isArray(options) || options.length === 0) return unmatched();
  const enabledOptions = options.filter((option) => !option.disabled);

  const exact = enabledOptions.find(
    (option) =>
      normalizeText(option.value) === normalizedValue || normalizeText(option.text) === normalizedValue
  );
  if (exact) {
    return {
      matched: true,
      optionValue: String(exact.value),
      optionText: String(exact.text ?? ""),
      confidence: 100
    };
  }

  const locationMatch = locationOptionMatch(value, enabledOptions, profileKey);
  if (locationMatch) return locationMatch;

  const visionMatch = visionOptionMatch(value, enabledOptions, profileKey);
  if (visionMatch) return visionMatch;

  const canonical = canonicalValue(value, profileKey);
  if (!canonical) return unmatched();
  let equivalent = enabledOptions.find(
    (option) =>
      canonicalValue(option.value, profileKey) === canonical ||
      canonicalValue(option.text, profileKey) === canonical
  );
  if (!equivalent && FALLBACK_GROUPS[profileKey]) {
    for (const fallback of FALLBACK_GROUPS[profileKey]) {
      equivalent = enabledOptions.find(
        (option) =>
          canonicalValue(option.value, profileKey) === fallback ||
          canonicalValue(option.text, profileKey) === fallback
      );
      if (equivalent) break;
    }
  }
  if (!equivalent) return unmatched();

  return {
    matched: true,
    optionValue: String(equivalent.value),
    optionText: String(equivalent.text ?? ""),
    confidence: 95
  };
}

export { CANONICAL_GROUPS, canonicalValue };
