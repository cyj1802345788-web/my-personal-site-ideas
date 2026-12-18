import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom, resolvedFixture } from "./helpers.js";
import { buildPageSegments } from "../src/content/page.js";
import { openPagePanel } from "../src/content/panel.js";

const item = (label, control) => `<div class="el-form-item"><label class="el-form-item__label">${label}</label><div class="el-form-item__content">${control}</div></div>`;

const PAGE = `
<nav><a>基本信息</a><a>教育经历</a><a>实习经历</a></nav>
<form>
  <div class="block"><div class="block-title">基本信息</div>
    ${item("姓名", '<input id="name" value="林小舟">')}
    ${item("手机号码", '<input id="phone">')}
    ${item("健康状况", '<select id="health"><option value="">请选择</option><option value="1">良好</option><option value="2">一般</option></select>')}
    ${item("婚姻状况", '<label><input type="radio" name="m" value="a">已婚</label><label><input type="radio" name="m" value="b">未婚</label>')}
    ${item("证件号码", '<input id="idcard">')}
    ${item("紧急联系人", '<input id="contact">')}
    ${item("在锡定居状态", '<input id="wx">')}
  </div>
  <div class="block"><div class="block-title">教育经历</div>
    <div class="saved-card">滨江交通大学　交通运输　硕士　2024.09-2027.06</div>
    <div class="card">
      ${item("学校名称", '<input id="e-school">')}
      ${item("专业", '<input id="e-major">')}
      ${item("开始时间", '<input id="e-start" type="date">')}
      ${item("结束时间", '<input id="e-end" type="date">')}
    </div>
  </div>
  <div class="block"><div class="block-title">实习经历</div>
    <div class="card">
      ${item("公司名称", '<input id="i1-company" value="远航物流集团有限公司">')}
      ${item("职位", '<input id="i1-position">')}
    </div>
    <div class="card">
      ${item("公司名称", '<input id="i2-company">')}
      ${item("职位", '<input id="i2-position">')}
      ${item("工作内容", '<textarea id="i2-desc"></textarea>')}
    </div>
    <div class="card">
      ${item("公司名称", '<input id="i3-company">')}
      ${item("职位", '<input id="i3-position">')}
    </div>
  </div>
</form>`;

test("整页拆分：栏目按标题划分，导航菜单里的标题不算", () => {
  const doc = setupDom(PAGE);
  const segments = buildPageSegments(doc, resolvedFixture());
  assert.deepEqual(segments.map((segment) => segment.type), ["basic", "education", "internships", "internships", "internships"]);
  assert.equal(segments[0].units.length, 7);
});

test("整页拆分：已出现的经历跳过，已写名称的对上原资料，多出来的段提示资料用完", () => {
  const doc = setupDom(PAGE);
  const segments = buildPageSegments(doc, resolvedFixture());
  // 教育：滨江交通大学已保存成文字卡片 → 新的一段用南湖理工学院
  assert.equal(segments[1].recordIndex, 1);
  // 实习：第一段已写远航物流 → 对应第 2 条；第二段用星河供应链；第三段没有资料了
  assert.equal(segments[2].recordIndex, 1);
  assert.equal(segments[3].recordIndex, 0);
  assert.equal(segments[4].recordIndex, null);
});

test("单独勾选一个已有内容的框：只覆盖这一项，不影响其他已有内容；全不选后只填勾选的", async () => {
  const doc = setupDom(`<div class="block"><h3>基本信息</h3>${item("姓名", '<input id="name" value="旧名字">')}${item("手机号码", '<input id="phone" value="123">')}${item("邮箱", '<input id="email">')}${item("民族", '<input id="eth">')}</div>`);
  const resolved = resolvedFixture();
  const panel = openPagePanel(buildPageSegments(doc, resolved), resolved);
  const row = (id) => panel.allRows().find(({ row: item }) => item.unit.element.id === id).row;
  assert.equal(panel.isChecked(row("phone")), false);
  panel.toggleRow(row("phone"), true);
  assert.equal(panel.overwrite, false);
  assert.equal(panel.isChecked(row("phone")), true);
  assert.equal(panel.isChecked(row("name")), false);
  // 全不选，再只勾手机号码
  panel.toggleNone();
  assert.equal(panel.allRows().filter(({ row: item }) => panel.isChecked(item)).length, 0);
  panel.toggleRow(row("phone"), true);
  await panel.fill();
  assert.equal(doc.getElementById("phone").value, "13800001234");
  assert.equal(doc.getElementById("name").value, "旧名字");
  assert.equal(doc.getElementById("email").value, "");
  assert.equal(doc.getElementById("eth").value, "");
  panel.close();
});

test("获奖情况每段只有一个“获奖项”框：拆成三段，分别填三个奖的全称", async () => {
  const card = (id) => `<div class="card">${item("获奖项", `<input id="${id}">`)}</div>`;
  const doc = setupDom(`<div class="block"><h3>获奖情况</h3>${card("a1")}${card("a2")}${card("a3")}</div>`);
  const resolved = resolvedFixture();
  const segments = buildPageSegments(doc, resolved);
  assert.equal(segments.length, 3);
  assert.deepEqual(segments.map((segment) => segment.recordIndex), [0, 1, 2]);
  const panel = openPagePanel(segments, resolved);
  await panel.fill();
  assert.equal(doc.getElementById("a1").value, "第三届示例杯全国大学生数据分析竞赛全国二等奖");
  assert.equal(doc.getElementById("a2").value, "第五届示例杯数学建模挑战赛研究生组二等奖");
  assert.equal(doc.getElementById("a3").value, "示例省研究生创新大赛一等奖");
  panel.close();
});

test("获奖名称和等级分开两个框时分别填写", () => {
  const doc = setupDom(`<div class="block"><h3>获奖经历</h3><div class="card">${item("奖项名称", '<input id="n">')}${item("获奖等级", '<input id="r">')}</div></div>`);
  const resolved = resolvedFixture();
  const [segment] = buildPageSegments(doc, resolved);
  const panel = openPagePanel([segment], resolved);
  const values = Object.fromEntries(panel.allRows().map(({ row }) => [row.unit.element.id, row.value]));
  assert.equal(values.n, "第三届示例杯全国大学生数据分析竞赛");
  assert.equal(values.r, "二等奖");
  panel.close();
});

test("整页填写：只填空白；没认出、无资料的项列为未完成；身份证默认不填", async () => {
  const doc = setupDom(PAGE);
  const resolved = resolvedFixture();
  const panel = openPagePanel(buildPageSegments(doc, resolved), resolved);
  await panel.fill();
  const value = (id) => doc.getElementById(id).value;
  assert.equal(value("name"), "林小舟");
  assert.equal(value("phone"), "13800001234");
  assert.equal(doc.getElementById("health").selectedOptions[0].textContent, "良好"); // 健康 → 良好
  assert.equal(doc.querySelector('input[name="m"][value="b"]').checked, true); // 未婚
  assert.equal(value("idcard"), "");
  assert.equal(value("e-school"), "南湖理工学院");
  assert.equal(value("e-start"), "2022-09-01");
  assert.equal(value("e-end"), "2024-06-30");
  assert.equal(value("i1-company"), "远航物流集团有限公司");
  assert.equal(value("i1-position"), "仓储物流助理");
  assert.equal(value("i2-company"), "星河供应链管理有限公司");
  assert.match(value("i2-desc"), /^需求计划与库存管理/);
  assert.equal(value("i3-company"), "");
  const pending = panel.allRows().filter(({ row }) => panel.isPending(row)).map(({ row }) => row.unit.element.id);
  assert.equal(value("contact"), "林大海");
  assert.ok(pending.includes("wx"), "在锡定居状态：未识别");
  assert.ok(!pending.includes("contact"));
  assert.ok(pending.includes("i3-company"), "第三段实习：没有资料");
  assert.ok(!pending.includes("phone"));
  assert.equal(panel.onlyPending, true);
  assert.equal(doc.getElementById("wx").style.outline, "2px dashed #cf222e");
  panel.close();
  assert.equal(doc.getElementById("wx").style.outline, "");
});

test("视力：标签带空格也能认出，下拉按开头数字选中“5.1（正常）”", async () => {
  const opts = ["5.2（正常）", "5.1（正常）", "5.0（正常）", "4.2（500度）"]
    .map((text, index) => `<option value="${index + 1}">${text}</option>`).join("");
  const select = (id) => `<select id="${id}"><option value="">请选择</option>${opts}</select>`;
  const doc = setupDom(`<div class="block"><div class="block-title">基本信息</div>
    ${item("* 左 眼 裸 视:", select("vl"))}${item("* 右 眼 裸 视:", select("vr"))}
    ${item("* 左 眼 矫 正:", select("vlc"))}${item("* 右 眼 矫 正:", select("vrc"))}</div>`);
  const resolved = resolvedFixture();
  Object.assign(resolved.basic, { visionLeft: "5.1", visionRight: "4.2", visionLeftCorrected: "5.0（正常）", visionRightCorrected: "5.1" });
  const panel = openPagePanel(buildPageSegments(doc, resolved), resolved);
  await panel.fill();
  const picked = (id) => doc.getElementById(id).selectedOptions[0].textContent;
  assert.equal(picked("vl"), "5.1（正常）");
  assert.equal(picked("vr"), "4.2（500度）");
  assert.equal(picked("vlc"), "5.0（正常）");
  assert.equal(picked("vrc"), "5.1（正常）");
  panel.close();
});
