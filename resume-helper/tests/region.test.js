import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom, resolvedFixture } from "./helpers.js";
import { collectUnits } from "../src/content/controls.js";
import { assignKeys, describeUnits, inferType, pickDefaultRecord, valueFor } from "../src/content/matcher.js";
import { initialLevelIndex, regionLevels } from "../src/content/region.js";
import { fillUnit } from "../src/content/fill.js";
import { legacyKey, getFieldDef } from "../src/core/fields.js";

// 模拟一个常见网申页面：基本信息 + 教育经历（第一段已填好，第二段是新打开的编辑框）+ 实习经历
const PAGE = `
<form>
  <section id="basic">
    <h3>基本信息</h3>
    <div class="el-form-item"><label class="el-form-item__label">* 姓名</label><div><input id="name" value="林小舟"></div></div>
    <div class="el-form-item"><label class="el-form-item__label">性别</label>
      <div id="gender"><label><input type="radio" name="g" value="1">男</label><label><input type="radio" name="g" value="2">女</label></div></div>
    <div class="el-form-item"><label class="el-form-item__label">手机号码</label><div><input id="phone"></div></div>
    <div class="el-form-item"><label class="el-form-item__label">电子邮箱</label><div><input id="email" type="email"></div></div>
    <div class="el-form-item"><label class="el-form-item__label">政治面貌</label><div><select id="ps"><option value="">请选择</option><option value="a">中共党员</option><option value="b">团员</option><option value="c">群众</option></select></div></div>
    <div class="el-form-item"><label class="el-form-item__label">毕业院校</label><div><input id="school0" value="滨江交通大学"></div></div>
    <div class="el-form-item"><label class="el-form-item__label">毕业届别</label><div><select id="grad"><option value="">请选择</option><option>2026届</option><option>2027届</option></select></div></div>
  </section>
  <section id="edu">
    <h3>教育经历</h3>
    <div class="card">
      <div class="el-form-item"><label class="el-form-item__label">学校名称</label><div><input value="滨江交通大学"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">专业</label><div><input value="交通运输"></div></div>
    </div>
    <div class="card" id="edu2">
      <div class="el-form-item"><label class="el-form-item__label">学校名称</label><div><input id="e-school"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">专业</label><div><input id="e-major"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">学历</label><div><select id="e-level"><option value="">请选择</option><option value="1">大专</option><option value="2">本科</option><option value="3">硕士</option></select></div></div>
      <div class="el-form-item"><label class="el-form-item__label">就读时间</label><div><input id="e-start" placeholder="开始 YYYY-MM"> 至 <input id="e-end" placeholder="结束 YYYY-MM"></div></div>
    </div>
  </section>
  <section id="intern">
    <h3>实习经历</h3>
    <div class="card" id="int1">
      <div class="el-form-item"><label class="el-form-item__label">公司名称</label><div><input id="i-company" value="已有公司"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">职位名称</label><div><input id="i-position"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">开始时间</label><div><input id="i-start" type="month"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">结束时间</label><div><input id="i-end" type="month"></div></div>
      <div class="el-form-item"><label class="el-form-item__label">工作内容</label><div><textarea id="i-desc"></textarea></div></div>
    </div>
  </section>
</form>`;

function planFor(doc, anchorId) {
  const levels = regionLevels(doc.getElementById(anchorId));
  const level = levels[initialLevelIndex(levels)];
  const infos = describeUnits(level.units);
  const { type } = inferType(level.element, infos);
  return { level, infos, type, rows: assignKeys(infos, type) };
}

test("区域只包含光标所在的那一段经历", () => {
  const doc = setupDom(PAGE);
  const { level, type } = planFor(doc, "e-major");
  assert.equal(level.element.id, "edu2");
  assert.equal(level.units.length, 5);
  assert.equal(type, "education");
});

test("基本信息区域：识别字段名，单选按钮用外层字段名", () => {
  const doc = setupDom(PAGE);
  const { type, rows } = planFor(doc, "phone");
  assert.equal(type, "basic");
  const keys = Object.fromEntries(rows.map((row) => [row.unit.element.id || row.unit.element.name, row.key]));
  assert.equal(keys.name, "name");
  assert.equal(keys.g, "gender");
  assert.equal(keys.phone, "phone");
  assert.equal(keys.email, "email");
  assert.equal(keys.ps, "politicalStatus");
  assert.equal(keys.school0, "currentSchool");
  assert.equal(keys.grad, "graduationYear");
});

test("“就读时间”下的两个框分别对应开始和结束", () => {
  const doc = setupDom(PAGE);
  const { rows } = planFor(doc, "e-major");
  const byId = Object.fromEntries(rows.map((row) => [row.unit.element.id, row.key]));
  assert.equal(byId["e-start"], "startDate");
  assert.equal(byId["e-end"], "endDate");
});

test("默认经历：同一栏目已有滨江交通大学，新打开的一段默认用第 2 段（南湖理工学院）", () => {
  const doc = setupDom(PAGE);
  const resolved = resolvedFixture();
  const { level, type } = planFor(doc, "e-major");
  assert.equal(pickDefaultRecord(type, resolved.education, level.element, level.units), 1);
});

test("默认经历：区域里已写了公司名时用对应那段；基本信息里的学校不影响教育栏目", () => {
  const doc = setupDom(PAGE.replace('value="已有公司"', 'value="远航物流集团有限公司"'));
  const resolved = resolvedFixture();
  const { level, type } = planFor(doc, "i-position");
  assert.equal(type, "internships");
  assert.equal(pickDefaultRecord(type, resolved.internships, level.element, level.units), 1);
});

test("只填空白：已有内容的公司名不被覆盖，其他字段正常写入", async () => {
  const doc = setupDom(PAGE);
  const resolved = resolvedFixture();
  const { type, rows } = planFor(doc, "i-position");
  const record = resolved.internships[0];
  const results = {};
  for (const row of rows) {
    const { value } = valueFor(row, type, record, resolved.basic);
    results[row.unit.element.id] = await fillUnit(row.unit, value, { key: legacyKey(type, getFieldDef(type, row.key)), datePart: row.datePart });
  }
  assert.equal(results["i-company"].status, "skipped");
  assert.equal(doc.getElementById("i-company").value, "已有公司");
  assert.equal(doc.getElementById("i-position").value, "供应链运营实习生");
  assert.equal(doc.getElementById("i-start").value, "2025-04");
  assert.equal(doc.getElementById("i-end").value, "2026-04");
  assert.match(doc.getElementById("i-desc").value, /^需求计划与库存管理/);
});

test("下拉和单选：同义值映射、包含关系匹配", async () => {
  const doc = setupDom(PAGE);
  const resolved = resolvedFixture();
  const eduPlan = planFor(doc, "e-major");
  const level = eduPlan.rows.find((row) => row.unit.element.id === "e-level");
  const result = await fillUnit(level.unit, resolved.education[0].level, { key: "education.level" });
  assert.equal(result.status, "filled");
  assert.equal(doc.getElementById("e-level").value, "3"); // 硕士研究生 → 硕士

  const basic = planFor(doc, "phone");
  const ps = basic.rows.find((row) => row.unit.element.id === "ps");
  await fillUnit(ps.unit, "共青团员", { key: "profile.politicalStatus" });
  assert.equal(doc.getElementById("ps").value, "b"); // 共青团员 → 团员
  const grad = basic.rows.find((row) => row.unit.element.id === "grad");
  await fillUnit(grad.unit, "2027", { key: "basic.graduationYear" });
  assert.equal(doc.getElementById("grad").selectedOptions[0].textContent, "2027届");
  const gender = basic.rows.find((row) => row.key === "gender");
  await fillUnit(gender.unit, "男", { key: "profile.gender" });
  assert.equal(doc.querySelector('input[value="1"]').checked, true);
});

test("撤销：恢复原来的值", async () => {
  const doc = setupDom(PAGE);
  const unit = collectUnits(doc.body).find((item) => item.element.id === "name");
  const result = await fillUnit(unit, "测试", { overwrite: true });
  assert.equal(doc.getElementById("name").value, "测试");
  result.undo();
  assert.equal(doc.getElementById("name").value, "林小舟");
});

test("写入时触发 input/change 事件（React/Vue 页面依赖这些事件）", async () => {
  const doc = setupDom('<div><label for="x">邮箱</label><input id="x"></div>');
  const events = [];
  const input = doc.getElementById("x");
  input.addEventListener("input", () => events.push("input"));
  input.addEventListener("change", () => events.push("change"));
  const [unit] = collectUnits(doc.body);
  await fillUnit(unit, "a@b.com");
  assert.deepEqual(events, ["input", "change"]);
});

test("没有 label 的表单：用前面紧挨着的文字和占位提示识别", () => {
  const doc = setupDom(`
    <div id="r">
      <div class="row"><span>项目名称：</span><input id="p1"></div>
      <div class="row"><span>担任角色：</span><input id="p2"></div>
      <div class="row"><input id="p3" placeholder="请输入项目描述"></div>
    </div>`);
  const { type, rows } = planFor(doc, "p1");
  assert.equal(type, "projects");
  assert.deepEqual(rows.map((row) => row.key), ["name", "role", "description"]);
});

test("年月拆成 4 个下拉框的起止时间", () => {
  const years = '<option value="">年</option><option>2024</option><option>2025</option><option>2026</option><option>2027</option>';
  const months = '<option value="">月</option>' + Array.from({ length: 12 }, (_, i) => `<option>${i + 1}</option>`).join("");
  const doc = setupDom(`
    <h3>实习经历</h3>
    <div id="card">
      <div class="form-item"><label>公司名称</label><input id="c"></div>
      <div class="form-item"><label>实习时间</label><select id="y1">${years}</select><select id="m1">${months}</select> - <select id="y2">${years}</select><select id="m2">${months}</select></div>
    </div>`);
  const { rows } = planFor(doc, "c");
  const map = Object.fromEntries(rows.map((row) => [row.unit.element.id, `${row.key}:${row.datePart}`]));
  assert.equal(map.y1, "startDate:year");
  assert.equal(map.m1, "startDate:month");
  assert.equal(map.y2, "endDate:year");
  assert.equal(map.m2, "endDate:month");
});
