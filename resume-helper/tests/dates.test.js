import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom, resolvedFixture } from "./helpers.js";
import { completeDay, formatDateForInput, pickerDateValue, precisionFromHint } from "../src/core/dates.js";
import { assignKeys, describeUnits, inferType, valueFor } from "../src/content/matcher.js";
import { initialLevelIndex, regionLevels } from "../src/content/region.js";

test("教育资料精确到日：硕士 2024-09-01 至 2027-06-30", () => {
  const resolved = resolvedFixture();
  assert.equal(resolved.education[0].startDate, "2024-09-01");
  assert.equal(resolved.education[0].endDate, "2027-06-30");
  assert.equal(resolved.education[1].startDate, "2022-09-01");
  assert.equal(resolved.education[1].endDate, "2024-06-30");
  assert.equal(resolvedFixture("tech").education[0].endDate, "2027-06-30");
});

test("只到月份的资料：开始和结束都补当月 1 号", () => {
  assert.equal(completeDay({ year: "2026", month: "04", day: "" }, "end").day, "01");
  assert.equal(formatDateForInput("2025-04", { inputType: "date", role: "start" }).value, "2025-04-01");
  assert.equal(formatDateForInput("2026-04", { inputType: "date", role: "end" }).value, "2026-04-01");
  assert.equal(formatDateForInput("2026-04", { placeholder: "YYYY-MM-DD", role: "end" }).value, "2026-04-01");
  assert.equal(pickerDateValue("2025", {}), ""); // 只有年份不猜
});

test("网页只要年月时去掉日；看不出时按资料原样", () => {
  assert.equal(precisionFromHint("选择月份"), "month");
  assert.equal(precisionFromHint("YYYY-MM"), "month");
  assert.equal(precisionFromHint("选择日期"), "day");
  assert.equal(formatDateForInput("2024-09-01", { placeholder: "YYYY-MM" }).value, "2024-09");
  assert.equal(formatDateForInput("2024-09-01", { inputType: "month" }).value, "2024-09");
  assert.equal(formatDateForInput("2024-09-01").value, "2024-09-01");
  assert.equal(formatDateForInput("2027-06-30", { placeholder: "如 2024.09.01" }).value, "2027.06.30");
  assert.equal(pickerDateValue("2027-06-30", { monthOnly: true }), "2027-06");
  assert.equal(pickerDateValue("2026-04", { role: "end" }), "2026-04-01");
});

test("教育经历里“开始时间/结束时间”对应入学/毕业时间，并按网页精度填写", () => {
  const doc = setupDom(`
    <h3>教育经历</h3>
    <div id="card">
      <div class="el-form-item"><label class="el-form-item__label">学校名称</label><input id="s"></div>
      <div class="el-form-item"><label class="el-form-item__label">专业</label><input id="m"></div>
      <div class="el-form-item"><label class="el-form-item__label">开始时间</label><div class="el-date-editor el-date-editor--date"><input id="a" placeholder="选择日期"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">结束时间</label><div class="el-date-editor el-date-editor--month"><input id="b" placeholder="选择月份"></div></div>
    </div>`);
  const levels = regionLevels(doc.getElementById("s"));
  const level = levels[initialLevelIndex(levels)];
  const infos = describeUnits(level.units);
  const { type } = inferType(level.element, infos);
  assert.equal(type, "education");
  const rows = assignKeys(infos, type);
  const resolved = resolvedFixture();
  const byId = Object.fromEntries(rows.map((row) => [row.unit.element.id, { key: row.key, value: valueFor(row, type, resolved.education[0], resolved.basic).value }]));
  assert.deepEqual(byId.a, { key: "startDate", value: "2024-09-01" });
  assert.deepEqual(byId.b, { key: "endDate", value: "2027-06" });
});

test("实习只到月份，日期框要求到日：开始和结束都补 1 号", () => {
  const doc = setupDom(`
    <h3>实习经历</h3>
    <div id="card">
      <div class="form-item"><label>公司名称</label><input id="c"></div>
      <div class="form-item"><label>开始时间</label><input id="a" type="date"></div>
      <div class="form-item"><label>结束时间</label><input id="b" type="date"></div>
    </div>`);
  const levels = regionLevels(doc.getElementById("c"));
  const level = levels[initialLevelIndex(levels)];
  const infos = describeUnits(level.units);
  const rows = assignKeys(infos, "internships");
  const resolved = resolvedFixture();
  const values = Object.fromEntries(rows.map((row) => [row.unit.element.id, valueFor(row, "internships", resolved.internships[0], resolved.basic).value]));
  assert.equal(values.a, "2025-04-01");
  assert.equal(values.b, "2026-04-01");
});

test("基本信息里的入学时间和毕业时间", () => {
  const doc = setupDom(`
    <h3>基本信息</h3>
    <div id="card">
      <div class="form-item"><label>姓名</label><input id="n"></div>
      <div class="form-item"><label>入学时间</label><input id="a" type="date"></div>
      <div class="form-item"><label>毕业时间</label><input id="b" type="date"></div>
    </div>`);
  const levels = regionLevels(doc.getElementById("n"));
  const level = levels[initialLevelIndex(levels)];
  const rows = assignKeys(describeUnits(level.units), "basic");
  const resolved = resolvedFixture();
  const values = Object.fromEntries(rows.map((row) => [row.unit.element.id, `${row.key}=${valueFor(row, "basic", null, resolved.basic).value}`]));
  assert.equal(values.a, "enrollmentDate=2024-09-01");
  assert.equal(values.b, "graduationDate=2027-06-30");
});
