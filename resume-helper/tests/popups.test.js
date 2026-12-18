import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom } from "./helpers.js";
import { collectUnits } from "../src/content/controls.js";
import { fillUnit } from "../src/content/fill.js";

// 模拟截图里的三种下拉：类名都是网站自定义的（不在常见组件库清单里），点开后弹层直接加到 <body> 末尾。
const FIELD = (id, label) => `<div class="fm-row"><div class="fm-label">${label}</div><div class="fm-ctl"><div class="sd-sel"><input id="${id}" readonly placeholder="请选择"></div></div></div>`;

function close(doc) {
  doc.querySelectorAll(".sd-pop").forEach((node) => node.remove());
}

// 图二：带搜索框的长列表（选项是普通 div，没有 option 类名）
function listPicker(doc, input, options) {
  input.addEventListener("click", () => {
    close(doc);
    const pop = doc.createElement("div");
    pop.className = "sd-pop";
    const search = doc.createElement("input");
    search.placeholder = "搜索";
    const list = doc.createElement("div");
    const draw = (keyword = "") => {
      list.replaceChildren(...options.filter((text) => text.includes(keyword)).slice(0, 5).map((text) => {
        const item = doc.createElement("div");
        item.className = "sd-item";
        item.textContent = text;
        item.addEventListener("click", () => { input.value = text; close(doc); });
        return item;
      }));
    };
    search.addEventListener("input", () => draw(search.value));
    draw();
    pop.append(search, list);
    doc.body.append(pop);
  });
}

// 图三：单选格子 + “确定”按钮（divButton：“确定”是 div 做的，不是 <button>）
function radioDialog(doc, input, options, { divButton = false } = {}) {
  input.addEventListener("click", () => {
    close(doc);
    const pop = doc.createElement("div");
    pop.className = "sd-pop";
    const ok = divButton ? '<div class="sd-btn primary ok"><span>确 定</span></div>' : '<button class="ok">确定</button>';
    pop.innerHTML = `<input placeholder="搜索"><div class="grid">${options.map((text) => `<label class="rd"><input type="radio" name="eth" value="${text}"><span>${text}</span></label>`).join("")}</div><div class="ft"><div class="sd-btn cancel">取消</div>${ok}</div>`;
    pop.querySelector(".ok").addEventListener("click", () => {
      const checked = pop.querySelector("input[type=radio]:checked");
      if (checked) input.value = checked.value;
      close(doc);
    });
    doc.body.append(pop);
  });
}

// 图四：日历，标题“2004年 1月”，« ‹ › » 翻页，前后月份的日期是灰色
function calendarPicker(doc, input, { typable = false } = {}) {
  input.addEventListener("click", () => {
    close(doc);
    let year = 2004;
    let month = 1;
    const pop = doc.createElement("div");
    pop.className = "sd-pop";
    const box = doc.createElement("input");
    box.value = "2004-01-01";
    if (typable) {
      box.addEventListener("keydown", (event) => {
        if (event.key === "Enter" && /^\d{4}-\d{2}-\d{2}$/.test(box.value)) { input.value = box.value; close(doc); }
      });
    }
    const head = doc.createElement("div");
    const grid = doc.createElement("div");
    const draw = () => {
      head.innerHTML = `<span class="b py">«</span><span class="b pm">‹</span><span class="t">${year}年 ${month}月</span><span class="b nm">›</span><span class="b ny">»</span>`;
      head.querySelector(".py").onclick = () => { year--; draw(); };
      head.querySelector(".pm").onclick = () => { month--; if (!month) { month = 12; year--; } draw(); };
      head.querySelector(".nm").onclick = () => { month++; if (month > 12) { month = 1; year++; } draw(); };
      head.querySelector(".ny").onclick = () => { year++; draw(); };
      const first = new Date(year, month - 1, 1).getDay();
      const lead = (first + 6) % 7;
      const prevDays = new Date(year, month - 1, 0).getDate();
      const days = new Date(year, month, 0).getDate();
      const cells = [];
      for (let i = lead; i > 0; i--) cells.push(`<span class="c is-other">${prevDays - i + 1}</span>`);
      for (let d = 1; d <= days; d++) cells.push(`<span class="c" data-d="${d}">${d}</span>`);
      for (let d = 1; cells.length % 7; d++) cells.push(`<span class="c is-other">${d}</span>`);
      grid.innerHTML = cells.join("");
      grid.querySelectorAll("[data-d]").forEach((cell) => {
        cell.onclick = () => { input.value = `${year}-${String(month).padStart(2, "0")}-${cell.dataset.d.padStart(2, "0")}`; close(doc); };
      });
    };
    draw();
    pop.append(box, head, grid);
    doc.body.append(pop);
  });
}

// 居住地：搜索城市名，结果是“杭州市 / 浙江省”这样的单选行，选完点“确定”（div）
function cityDialog(doc, input) {
  const all = [["杭州市", "浙江省"], ["杭州县", "浙江省/杭州市"], ["杭州综合保税区", "浙江省/杭州市"], ["绍兴市", "浙江省"], ["诸暨市", "浙江省/绍兴市"]];
  input.addEventListener("click", () => {
    close(doc);
    const pop = doc.createElement("div");
    pop.className = "sd-pop";
    pop.innerHTML = `<input class="kw" placeholder="搜索"><div class="tabs"><span>全国</span></div><div class="res"></div><div class="picked"></div><div class="ft"><div class="sd-btn">取消</div><div class="sd-btn primary ok">确定</div></div>`;
    const res = pop.querySelector(".res");
    pop.querySelector(".kw").addEventListener("input", (event) => {
      const kw = event.target.value;
      res.innerHTML = all.filter(([name]) => kw && name.startsWith(kw)).map(([name, parent]) => `<label class="r"><input type="radio" name="city" value="${name}"><span class="n">${name}</span><div class="p">${parent}</div></label>`).join("");
    });
    pop.querySelector(".ok").addEventListener("click", () => {
      const checked = pop.querySelector("input[name=city]:checked");
      if (checked) input.value = checked.value;
      close(doc);
    });
    doc.body.append(pop);
  });
}

// 只选到月份的日历：标题“2024”，« » 翻年，1月~12月
function monthPicker(doc, input) {
  input.addEventListener("click", () => {
    close(doc);
    let year = 2024;
    const pop = doc.createElement("div");
    pop.className = "sd-pop";
    const draw = () => {
      pop.innerHTML = `<div class="hd"><span class="b py">«</span><span class="y">${year}</span><span class="b ny">»</span></div><div class="ms">${Array.from({ length: 12 }, (_, i) => `<span class="m" data-m="${i + 1}">${i + 1}月</span>`).join("")}</div><div class="ft"><span>本月</span></div>`;
      pop.querySelector(".py").onclick = () => { year--; draw(); };
      pop.querySelector(".ny").onclick = () => { year++; draw(); };
      pop.querySelectorAll("[data-m]").forEach((cell) => { cell.onclick = () => { input.value = `${year}-${cell.dataset.m.padStart(2, "0")}`; close(doc); }; });
    };
    draw();
    doc.body.append(pop);
  });
}

const unitOf = (doc, id) => collectUnits(doc.body).find((unit) => unit.element.id === id);

test("图二：带搜索的列表，选项是普通文字块；列表里没有时先搜索再选", async () => {
  const doc = setupDom(FIELD("ps", "政治面貌") + FIELD("nation", "民族"));
  listPicker(doc, doc.getElementById("ps"), ["群众", "中共党员", "中共预备党员", "入党积极分子", "共青团员"]);
  const unit = unitOf(doc, "ps");
  assert.equal(unit.type, "custom-picker");
  const result = await fillUnit(unit, "共青团员", { key: "profile.politicalStatus" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("ps").value, "共青团员");
  // 长列表只显示前 5 项，“汉族”要靠搜索
  listPicker(doc, doc.getElementById("nation"), ["蒙古族", "回族", "藏族", "维吾尔族", "苗族", "彝族", "汉族"]);
  const second = await fillUnit(unitOf(doc, "nation"), "汉族", { key: "profile.ethnicity" });
  assert.equal(second.status, "filled", second.message);
  assert.equal(doc.getElementById("nation").value, "汉族");
});

test("图三：单选格子 + 确定按钮", async () => {
  const doc = setupDom(FIELD("eth", "民族"));
  radioDialog(doc, doc.getElementById("eth"), ["汉族", "回族", "畲族", "藏族"]);
  const result = await fillUnit(unitOf(doc, "eth"), "汉族", { key: "profile.ethnicity" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("eth").value, "汉族");
});

test("民族弹窗：“确定”是 div 做的按钮，也会点", async () => {
  const doc = setupDom(FIELD("eth", "民族"));
  radioDialog(doc, doc.getElementById("eth"), ["汉族", "回族", "畲族"], { divButton: true });
  const result = await fillUnit(unitOf(doc, "eth"), "汉族", { key: "profile.ethnicity" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("eth").value, "汉族");
});

test("居住地弹窗：只搜“杭州”（不带省份），选第一个结果再点确定", async () => {
  const doc = setupDom(FIELD("city", "现居住地") + FIELD("native", "籍贯"));
  cityDialog(doc, doc.getElementById("city"));
  const result = await fillUnit(unitOf(doc, "city"), "浙江杭州", { key: "location.currentCity" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("city").value, "杭州市");
  cityDialog(doc, doc.getElementById("native"));
  const second = await fillUnit(unitOf(doc, "native"), "浙江省绍兴市诸暨市", { key: "location.nativePlace" });
  assert.equal(second.status, "filled", second.message);
  assert.equal(doc.getElementById("native").value, "诸暨市");
});

test("地区搜索词只留最后一级地名", async () => {
  const { locationTerm } = await import("../src/content/picker.js");
  assert.equal(locationTerm("浙江杭州"), "杭州");
  assert.equal(locationTerm("浙江绍兴"), "绍兴");
  assert.equal(locationTerm("浙江省绍兴市诸暨市"), "诸暨");
  assert.equal(locationTerm("北京"), "北京");
  assert.equal(locationTerm("广西壮族自治区南宁市"), "南宁");
});

test("只选到月份的日历：« 翻到 2022 年，点 9月", async () => {
  const doc = setupDom(FIELD("m", "入学时间"));
  monthPicker(doc, doc.getElementById("m"));
  const result = await fillUnit(unitOf(doc, "m"), "2022-09-01", { key: "education.startDate" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("m").value, "2022-09");
});

test("图四：日历——顶部日期框可输入时直接输入回车", async () => {
  const doc = setupDom(FIELD("birth", "出生日期"));
  calendarPicker(doc, doc.getElementById("birth"), { typable: true });
  const result = await fillUnit(unitOf(doc, "birth"), "2001-03-15", { key: "basic.birthDate" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("birth").value, "2001-03-15");
});

test("图四：日历——不能输入时用 « ‹ 翻到 2000年7月，再点 28 日（跳过灰色日期）", async () => {
  const doc = setupDom(FIELD("birth", "出生日期"));
  calendarPicker(doc, doc.getElementById("birth"));
  const result = await fillUnit(unitOf(doc, "birth"), "2001-03-15", { key: "basic.birthDate" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("birth").value, "2001-03-15");
});

test("日历选月初日期时不会点到上个月的灰色同号日期", async () => {
  const doc = setupDom(FIELD("d", "入学时间"));
  calendarPicker(doc, doc.getElementById("d"));
  const result = await fillUnit(unitOf(doc, "d"), "2004-03-01", { key: "education.startDate" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(doc.getElementById("d").value, "2004-03-01");
});
