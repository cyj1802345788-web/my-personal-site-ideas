// 日期工具。资料里存 "YYYY-MM-DD"、"YYYY-MM" 或 "YYYY"，结束时间可以写 "至今"。
// 网页要求精确到日而资料只到月份时，补当月 1 号。

export function isPresent(value) {
  return /^(至今|今|现在|present|now)$/i.test(String(value ?? "").trim());
}

export function parseDate(value) {
  const text = String(value ?? "").trim();
  const match = text.match(/^(\d{4})(?:[-/.年](\d{1,2}))?(?:[-/.月](\d{1,2}))?日?$/);
  if (!match) return null;
  return {
    year: match[1],
    month: match[2] ? match[2].padStart(2, "0") : "",
    day: match[3] ? match[3].padStart(2, "0") : ""
  };
}

export function lastDayOfMonth(year, month) {
  return String(new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()).padStart(2, "0");
}

// 补全到日：资料只到月份时，开始和结束都补当月 1 号（按用户要求；需要具体日的请在资料里写全，
// 例如教育经历的毕业时间写 2027-06-30）。没有月份时不猜。
export function completeDay(date, _role = "start") {
  if (!date?.month) return date;
  if (date.day) return date;
  return { ...date, day: "01" };
}

// 根据输入框提示判断精度：month 只要年月，day 要年月日，"" 表示看不出来。
export function precisionFromHint(hint = "") {
  const text = String(hint);
  if (/dd|日期|年月日|\d{4}\D\d{1,2}\D\d{1,2}/i.test(text) || /日/.test(text)) return "day";
  if (/yyyy\W?mm|年月|月份|选择月|\d{4}\D\d{1,2}(?!\D?\d)/i.test(text)) return "month";
  return "";
}

export function formatDateForInput(value, { inputType = "text", placeholder = "", role = "start", precision = "" } = {}) {
  if (isPresent(value)) return { value: "至今", note: "" };
  const parsed = parseDate(value);
  if (!parsed) return { value: String(value ?? ""), note: "" };
  if (inputType === "month") {
    return parsed.month ? { value: `${parsed.year}-${parsed.month}`, note: "" } : { value: "", note: "资料只有年份" };
  }
  if (inputType === "date") {
    if (!parsed.month) return { value: "", note: "资料只有年份" };
    const full = completeDay(parsed, role);
    return { value: `${full.year}-${full.month}-${full.day}`, note: "" };
  }
  const hint = String(placeholder);
  const want = precision || precisionFromHint(hint);
  // 看不出精度时按资料原样（资料里已经写到日就带上日）
  let date = parsed;
  if (want === "day") date = completeDay(parsed, role);
  if (want === "month") date = { ...parsed, day: "" };
  const { year, month, day } = date;
  if (/年/.test(hint)) {
    if (!month) return { value: `${year}年`, note: "" };
    return { value: `${year}年${month}月${day ? `${day}日` : ""}`, note: "" };
  }
  const sep = /\//.test(hint) ? "/" : /\./.test(hint) ? "." : "-";
  return { value: [year, month, day].filter(Boolean).join(sep), note: "" };
}

// 给日历类下拉用：只选年月的日历给 YYYY-MM，其余给完整日期。
export function pickerDateValue(value, { role = "start", monthOnly = false } = {}) {
  if (isPresent(value)) return "至今";
  const parsed = parseDate(value);
  if (!parsed) return String(value ?? "");
  if (!parsed.month) return ""; // 只有年份，日历选不了，不猜月份
  if (monthOnly) return `${parsed.year}-${parsed.month}`;
  const full = completeDay(parsed, role);
  return `${full.year}-${full.month}-${full.day}`;
}

export function datePartValue(value, part, role = "start") {
  const date = parseDate(value);
  if (!date) return "";
  if (part === "year") return date.year;
  if (part === "month") return date.month ? String(Number(date.month)) : "";
  if (part === "day") {
    const full = completeDay(date, role);
    return full.day ? String(Number(full.day)) : "";
  }
  return "";
}

export function displayDate(value) {
  if (isPresent(value)) return "至今";
  const date = parseDate(value);
  if (!date) return String(value ?? "");
  return [date.year, date.month, date.day].filter(Boolean).join(".");
}

export function displayRange(start, end) {
  if (!start && !end) return "";
  return `${displayDate(start)}-${displayDate(end)}`;
}
