import { test } from "node:test";
import assert from "node:assert/strict";
import { setupDom } from "./helpers.js";
import { PICK_HOST_ID, isPicking, regionAt, startPicking } from "../src/content/pick.js";
import { collectUnits } from "../src/content/controls.js";

const PAGE = `
<div class="block"><h3>教育经历</h3>
  <div class="card" id="card">
    <div class="el-form-item"><label class="el-form-item__label">学校名称</label><input id="school"></div>
    <div class="el-form-item"><label class="el-form-item__label">专业</label><input id="major"></div>
    <div class="el-form-item"><label class="el-form-item__label">学历</label><input id="level"></div>
  </div>
  <button id="save">保存</button>
</div>`;

const frame = () => new Promise((resolve) => window.requestAnimationFrame(() => resolve()));

test("鼠标所在位置对应的区域：鼠标在卡片里任意位置都框出整张卡片", () => {
  const doc = setupDom(PAGE);
  const units = collectUnits(doc.body);
  assert.equal(regionAt(doc.getElementById("major"), units).element.id, "card");
  assert.equal(regionAt(doc.querySelector("#card label"), units).element.id, "card");
});

test("点选模式：移动鼠标显示框和区域说明，点击后选定并拦下网页自己的点击", async () => {
  const doc = setupDom(PAGE);
  let picked = null;
  let pageClicked = false;
  doc.getElementById("save").addEventListener("click", () => { pageClicked = true; });
  startPicking({ onPick: (anchor) => { picked = anchor; } });
  assert.equal(isPicking(), true);
  assert.equal(doc.documentElement.style.cursor, "crosshair");
  doc.getElementById("major").dispatchEvent(new window.MouseEvent("mousemove", { bubbles: true }));
  await frame();
  const shadow = doc.getElementById(PICK_HOST_ID).shadowRoot;
  assert.equal(shadow.querySelector(".box").style.display, "block");
  assert.match(shadow.querySelector(".tag").textContent, /教育经历 · 3 个输入框/);
  doc.getElementById("save").dispatchEvent(new window.MouseEvent("click", { bubbles: true, cancelable: true }));
  assert.equal(pageClicked, false);
  assert.equal(picked.id, "save");
  assert.equal(isPicking(), false);
  assert.equal(doc.getElementById(PICK_HOST_ID), null);
  assert.equal(doc.documentElement.style.cursor, "");
});

test("点选模式：按 Esc 取消，不打开面板", () => {
  const doc = setupDom(PAGE);
  let picked = false;
  startPicking({ onPick: () => { picked = true; } });
  doc.body.dispatchEvent(new window.KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
  assert.equal(isPicking(), false);
  doc.getElementById("school").dispatchEvent(new window.MouseEvent("click", { bubbles: true }));
  assert.equal(picked, false);
});
