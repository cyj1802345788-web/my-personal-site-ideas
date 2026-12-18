import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom } from "./helpers.js";
import { collectUnits } from "../src/content/controls.js";
import { assignKeys, describeUnits } from "../src/content/matcher.js";
import { describeUnnamed, diagnose } from "../src/content/locate.js";

// 仿照截图里的网申页：自定义组件，没有 Element/Ant 的类名；必填 * 号单独一个 span；
// 手机号前有“+86”区号选择，证件号码前有“身份证”类型选择，下拉框里藏着隐藏输入框。
const field = (label, control, extra = "") =>
  `<div class="field"><div class="field-label"><span class="required">*</span>${label}${extra}</div><div class="field-control">${control}</div></div>`;
const select = (id, shown = "") =>
  `<div class="ui-select"><span class="ui-select-text">${shown}</span><input id="${id}" readonly placeholder="${shown ? "" : "请选择"}"><input type="hidden" value=""><i class="arrow"></i></div>`;

const PAGE = `
<div class="form-grid">
  <div class="row">${field("姓名", '<input id="name" value="林小舟">')}${field("手机号码", `<div class="phone"><div class="area-code"><span>+86</span><input type="hidden" value="86"></div><input id="phone"></div>`)}</div>
  <div class="row">${field("英文名", '<input id="en" placeholder="请输入">')}${field("性别", '<label><input type="radio" name="sex" value="1">男</label><label><input type="radio" name="sex" value="2">女</label><label><input type="radio" name="sex" value="0">保密</label>')}</div>
  <div class="row">${field("出生日期", '<div class="ui-date"><input id="birth" readonly placeholder="请选择"><i class="calendar"></i></div>')}${field("证件号码", `${select("idtype", "身份证")}<input id="idno" placeholder="请输入">`)}</div>
  <div class="row">${field("籍贯", select("native"), '<i class="help">?</i>')}${field("国籍 Nationality/Region", select("nation"))}</div>
  <div class="row">${field("英语等级", select("eng"))}${field("英语等级成绩", '<input id="engscore">')}</div>
  <div class="row">${field("第二国籍 The Second Nationality", select("second"))}${field("最高学历", select("edu"))}</div>
</div>`;

function rowsById() {
  const doc = setupDom(PAGE);
  const units = collectUnits(doc.body);
  const rows = assignKeys(describeUnits(units), "basic");
  return { doc, rows, map: Object.fromEntries(rows.map((row) => [row.unit.element.id || row.unit.element.name, row])) };
}

test("自定义表单：字段名取外层标签，不取旁边下拉框显示的“+86”“身份证”", () => {
  const { map } = rowsById();
  assert.equal(map.phone.info.label, "手机号码");
  assert.equal(map.phone.key, "phone");
  assert.equal(map.idno.info.label, "证件号码");
  assert.equal(map.idno.key, "idCard");
  assert.equal(map.name.key, "name");
});

test("自定义表单：藏有隐藏输入框的下拉、3 个选项的单选、只读日期框都能找到字段名", () => {
  const { map } = rowsById();
  assert.equal(map.native.info.label, "籍贯");
  assert.equal(map.native.key, "nativePlace");
  assert.equal(map.native.unit.type, "custom-picker");
  assert.equal(map.sex.key, "gender");
  assert.equal(map.birth.unit.type, "custom-picker");
  assert.equal(map.birth.key, "birthDate");
  assert.equal(map.eng.key, "englishLevel");
  assert.equal(map.engscore.key, "englishScore");
  assert.equal(map.edu.key, "highestEducation");
  assert.equal(map.nation.key, "nationality");
});

test("“第二国籍”不当成本人国籍；英文名没有对应资料", () => {
  const { map } = rowsById();
  assert.equal(map.second.key, "");
  assert.equal(map.en.key, "");
});

test("可搜索的下拉框（能打字、提示“请选择”、组件里还有一个搜索框）：按下拉处理并找到外层标签", () => {
  const doc = setupDom(`
    <div class="row">
      <div class="col"><div class="lab"><span class="star">*</span>国籍<br>Nationality/Region</div></div>
      <div class="col"><div class="ctl"><div class="x-select"><div class="x-select-inner">
        <input id="nation" placeholder="请选择"><input class="x-search" placeholder="搜索">
      </div></div></div></div>
    </div>
    <div class="row"><div class="col"><div class="lab">姓名</div></div><div class="col"><input id="n"></div></div>`);
  const units = collectUnits(doc.body);
  const unit = units.find((item) => item.element.id === "nation");
  assert.equal(unit.type, "custom-picker");
  const rows = assignKeys(describeUnits(units), "basic");
  const row = rows.find((item) => item.unit.element.id === "nation");
  assert.equal(row.info.label, "国籍");
  assert.equal(row.key, "nationality");
});

test("“请选择”是盖在输入框上的文字、字段名是很长的中英对照：按下拉处理，取中文字段名；绿卡国家不填国籍", () => {
  const doc = setupDom(`
    <div class="row">
      <div class="col"><div class="lab"><span class="star">*</span>绿卡国家<br>Country Of The Green Card</div></div>
      <div class="col"><div class="ctl"><div class="wrap"><div class="ph">请选择</div><input id="green" autocomplete="off"></div></div></div>
    </div>
    <div class="row">
      <div class="col"><div class="lab"><span class="star">*</span>国籍<br>Nationality/Region</div></div>
      <div class="col"><div class="ctl"><div class="wrap"><div class="ph">请选择</div><input id="nation"></div></div></div>
    </div>
    <div class="row"><div class="col"><div class="lab">手机号码</div></div><div class="col"><div class="phone"><div class="code">+86</div><input id="phone"></div></div></div>`);
  const units = collectUnits(doc.body);
  const rows = assignKeys(describeUnits(units), "basic");
  const map = Object.fromEntries(rows.map((row) => [row.unit.element.id, row]));
  assert.equal(map.green.unit.type, "custom-picker");
  assert.equal(map.green.info.label, "绿卡国家");
  assert.equal(map.green.key, "");
  assert.equal(map.nation.unit.type, "custom-picker");
  assert.equal(map.nation.key, "nationality");
  assert.equal(map.phone.unit.type, "text"); // 旁边是“+86”不是“请选择”，仍是文本框
  assert.equal(map.phone.key, "phone");
});

test("字段名只取中文部分", async () => {
  const { chineseOnly, cleanLabel } = await import("../src/content/labels.js");
  const pick = (text) => chineseOnly(cleanLabel(text));
  assert.equal(pick("国籍 Nationality/Region"), "国籍");
  assert.equal(pick("绿卡国家 Country Of The Green Card"), "绿卡国家");
  assert.equal(pick("第二国籍 The Second Nationality"), "第二国籍");
  assert.equal(pick("身高(cm)"), "身高");
  assert.equal(pick("* 手机号码"), "手机号码");
  assert.equal(pick("Email"), "email"); // 纯英文时保留
});

test("按屏幕位置找标签：左边同一行的文字；中间隔着别的输入框时不取", async () => {
  const { fromGeometry } = await import("../src/content/labels.js");
  const doc = setupDom('<div id="row"><span id="lab">国籍</span><input id="other"><div id="box"><input id="x"></div></div>');
  const box = doc.getElementById("box");
  const label = doc.getElementById("lab");
  const row = doc.getElementById("row");
  const other = doc.getElementById("other");
  box.getBoundingClientRect = () => ({ left: 300, top: 100, width: 200, height: 32 });
  doc.defaultView.innerWidth = 1200;
  doc.defaultView.innerHeight = 800;
  doc.elementsFromPoint = (x) => (x > 200 ? [label, row, doc.body] : [row, doc.body]);
  assert.equal(fromGeometry(box), "国籍");
  // 左边先碰到另一个输入框，再往左才是标签 → 不取
  doc.elementsFromPoint = (x) => (x > 260 ? [other, row, doc.body] : [label, row, doc.body]);
  assert.equal(fromGeometry(box), "");
});

test("无名称描述和诊断信息（诊断不包含输入框里的值）", () => {
  const doc = setupDom('<div><input id="x" readonly placeholder="请选择" class="pick"></div><div><input id="y" value="13800001234"></div>');
  const units = collectUnits(doc.body);
  const [infoX, infoY] = describeUnits(units);
  assert.equal(describeUnnamed(units[0], infoX), "（无名称·下拉/日期选择框，显示“请选择”）");
  const rows = assignKeys([infoX, infoY], "basic").map((row) => ({ row, segment: { type: "basic" } }));
  const text = diagnose(rows);
  assert.match(text, /类型=custom-picker/);
  assert.doesNotMatch(text, /13800001234/);
});
