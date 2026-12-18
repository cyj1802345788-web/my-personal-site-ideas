import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom } from "./helpers.js";
import { collectUnits, hasValue, readValue } from "../src/content/controls.js";

// Element Plus 2.x 下拉框的结构（简化）
const select = (selected) => `
  <div class="el-form-item"><label class="el-form-item__label">政治面貌</label>
    <div class="el-select"><div class="el-select__wrapper"><div class="el-select__selection">
      <div class="el-select__selected-item el-select__input-wrapper"><input class="el-select__input" readonly></div>
      <div class="el-select__selected-item el-select__placeholder${selected ? "" : " is-transparent"}"><span>${selected || "请选择"}</span></div>
    </div></div></div>
  </div>`;

test("Element Plus 下拉框：识别为下拉，未选时视为空，选中后能读到文字", () => {
  let doc = setupDom(select(""));
  let [unit] = collectUnits(doc.body);
  assert.equal(unit.type, "custom-picker");
  assert.equal(hasValue(unit), false);
  doc = setupDom(select("共青团员"));
  [unit] = collectUnits(doc.body);
  assert.equal(readValue(unit), "共青团员");
});
