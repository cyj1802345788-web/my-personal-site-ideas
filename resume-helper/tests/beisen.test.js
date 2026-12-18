import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom } from "./helpers.js";
import { collectUnits } from "../src/content/controls.js";
import { assignKeys, describeUnits } from "../src/content/matcher.js";
import { fillUnit } from "../src/content/fill.js";

// 按用户发来的诊断信息还原的北森（leadchina.zhiye.com）表单结构
const input = (id, placeholder = "请输入") => `<div class="phoenix-input"><input id="${id}" type="text" class="phoenix-input__input phoenix-input__input--sizeLarge" placeholder="${placeholder}"></div>`;
const prefixed = (id, prefix) => `<div class="sc-dvQaRk idXehy"><div class="sc-TBWPX jQpvbc">${prefix}</div>${input(id)}</div>`;
const select = (id) => `<div class="phoenix-select phoenix-select--editable"><input id="${id}" class="phoenix-select__input phoenix-select__input--large"></div>`;
const item = (title, control) => `<div class="fields-col"><div class="form-item form-item--phoenix"><div class="form-item__title form-item__title--right">${title}</div><div class="form-item__control">${control}</div></div></div>`;

const PAGE = [
  item("姓名", input("name")),
  item("手机号码", prefixed("phone", "中国大陆")),
  item("证件号码", prefixed("idno", "身份证")),
  item("政治面貌", select("ps")),
  item("籍贯", select("native")),
  item("通讯地址", input("addr")),
  item("邮政编码", input("zip")),
  item("在锡定居状态", select("wx")),
  item("现居住地", select("city")),
  item("紧急联系人", input("ec")),
  item("紧急联系电话", input("ep")),
  item("专业技术职称", select("title")),
  item("身高(厘米)", input("h")),
  item("体重(公斤)", input("w")),
  item("爱好与特长", input("hobby"))
].join("");

test("北森表单：各字段识别正确", () => {
  const doc = setupDom(PAGE);
  const rows = assignKeys(describeUnits(collectUnits(doc.body)), "basic");
  const keys = Object.fromEntries(rows.map((row) => [row.unit.element.id, row.key]));
  assert.deepEqual(keys, {
    name: "name", phone: "phone", idno: "idCard", ps: "politicalStatus", native: "nativePlace",
    addr: "address", zip: "postalCode", wx: "", city: "currentCity",
    ec: "emergencyContact", ep: "emergencyPhone", title: "professionalTitle",
    h: "heightCm", w: "weightKg", hobby: "hobbies"
  });
});

test("“紧急联系电话”不会填成本人手机号，“联系电话”仍是本人", () => {
  const doc = setupDom(item("紧急联系电话", input("ep")) + item("联系电话", input("p")) + item("父亲姓名", input("f")));
  const rows = assignKeys(describeUnits(collectUnits(doc.body)), "basic");
  const keys = Object.fromEntries(rows.map((row) => [row.unit.element.id, row.key]));
  assert.equal(keys.ep, "emergencyPhone");
  assert.equal(keys.p, "phone");
  assert.equal(keys.f, "");
});

test("地区搜索结果里“诸暨市 浙江省/绍兴市”排在前面时，仍选“绍兴市”", async () => {
  const doc = setupDom(item("籍贯", select("native")));
  const target = doc.getElementById("native");
  target.addEventListener("click", () => {
    const pop = doc.createElement("div");
    pop.className = "phoenix-unmodeled-layer";
    pop.innerHTML = `<input class="kw" placeholder="搜索"><div class="res"></div><div class="ft"><div class="btn">取消</div><div class="btn primary">确定</div></div>`;
    const res = pop.querySelector(".res");
    let picked = "";
    pop.querySelector(".kw").addEventListener("input", (event) => {
      const kw = event.target.value;
      // 结果行是普通 div，搜索词高亮在 <em> 里
      res.innerHTML = [["诸暨市", `浙江省/<em>${kw}</em>市`], ["绍兴市", "浙江省"]]
        .map(([name, parent]) => `<div class="res-row"><div class="nm">${name.replace(kw, `<em>${kw}</em>`)}</div><div class="pt">${parent}</div></div>`).join("");
      res.querySelectorAll(".res-row").forEach((row) => row.addEventListener("click", () => { picked = row.querySelector(".nm").textContent; }));
    });
    pop.querySelector(".primary").addEventListener("click", () => { target.value = picked; pop.remove(); });
    doc.body.append(pop);
  });
  const unit = collectUnits(doc.body).find((item) => item.element.id === "native");
  const result = await fillUnit(unit, "浙江绍兴", { key: "location.nativePlace" });
  assert.equal(result.status, "filled", result.message);
  assert.equal(target.value, "绍兴市");
});
