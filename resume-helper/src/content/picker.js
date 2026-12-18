import { mapValueToOptions } from "../core/value-mapper.js";
import { clickWithoutSubmit } from '../utils/dom.js';

// 末尾几项是通用写法，适配不认识的组件库；只取点击后新出现的弹层，不会误选页面上原有的菜单。
const POPUPS = '[role="listbox"],[role="dialog"],[role="tree"],.ant-select-dropdown,.ant-picker-dropdown,.ant-calendar-picker-container,.el-select-dropdown,.el-picker-panel,.el-cascader__dropdown,[class*="dropdown-menu"],[class*="Select-menu"],[class*="select-menu"],[class*="picker-panel"],.modal,.dialog,.ui-dialog,.layui-layer,.popup,.popper,[class*="dropdown"],[class*="Dropdown"],[class*="popover"],[class*="Popover"],[class*="popup"],[class*="Popup"],[class*="option-list"],[class*="options"],[class*="select-list"]';
const OPTIONS = '[role="option"],[role="treeitem"],[role="radio"],[role="button"],li,label,button,a,input[type="radio"],input[type="checkbox"],input[type="button"],[class*="option"],[class*="menu-item"],td';
const clean = (value) => String(value ?? "").normalize('NFKC').replace(/[\s:*：]/g, "");
const stem = (value) => clean(value).replace(/(特别行政区|自治区|自治州|地区|省|市|区|县|旗)$/, "");
export function readPickerValue(target,datePart = '') {
  if (!target) return '';
  const container = target.closest('.ant-select,.el-select,[class*="select-container"],[class*="Select-control"]');
  // Element Plus 2.x 把选中的文字放在 .el-select__placeholder（未选时带 is-transparent），输入框外壳也叫 el-select__selected-item。
  const selected = container?.querySelector('.ant-select-selection-item,.ant-select-selection-selected-value,.el-select__selected-item:not(.el-select__input-wrapper),.el-select__placeholder:not(.is-transparent),[class*="singleValue"],[class*="SingleValue"]');
  if (selected?.textContent?.trim() || target.value || target.getAttribute('aria-valuetext')) return String(selected?.textContent?.trim() || target.value || target.getAttribute('aria-valuetext')).trim();
  // Search inputs often stay empty; the selected value is rendered next to them.
  for (let parent = target.parentElement, depth = 0; parent && depth < 3; parent = parent.parentElement, depth++) {
    const controls = [...parent.querySelectorAll('input,[role="combobox"]')].filter(node => !node.querySelector('input,[role="combobox"]'));
    if (controls.length > 1) break;
    const value = parent.querySelector('[class*="singleValue"],[class*="SingleValue"],[class*="selected-value"],[class*="selectedValue"],[class*="Select-value-label"],[class*="select-value-label"],[data-selected-value]');
    if (value?.textContent?.trim()) return value.textContent.trim();
    if (datePart) {
      const values = [...parent.querySelectorAll('span,div')].filter(node => visible(node) && !node.closest(POPUPS) && !node.children.length)
        .map(node => dateNumber(node.textContent,datePart)).filter(number => number !== null);
      if (new Set(values).size === 1) return String(values[0]);
    }
  }
  // 不认识的组件库：在类名像下拉框的外壳里找显示出来的文字（去掉弹层、选项、占位提示）
  for (let parent = target.parentElement, depth = 0; parent && depth < 3; parent = parent.parentElement, depth++) {
    if (!/select|picker|cascader|dropdown|combo/i.test(typeof parent.className === 'string' ? parent.className : '')) continue;
    if (parent.querySelectorAll('input:not([type="hidden"]),textarea,select').length > 2) break;
    const shown = parent.cloneNode(true);
    shown.querySelectorAll(`${POPUPS},[role="option"],[aria-hidden="true"],input,svg,[class*="placeholder"],[class*="arrow"],[class*="icon"]`).forEach(node => node.remove());
    const text = String(shown.textContent || '').trim();
    if (text && !/^(请选择.*|选择|请输入.*)$/.test(text) && text.length <= 40) return text;
  }
  if (target.tagName === 'INPUT') return '';
  const display = target.cloneNode(true);
  display.querySelectorAll(`${POPUPS},[role="option"],[aria-hidden="true"]`).forEach(node => node.remove());
  return String(display.textContent || '').trim();
}
const read = readPickerValue;

function visible(element) {
  for (let node = element; node; node = node.parentElement) {
    const style = node.ownerDocument.defaultView.getComputedStyle(node);
    if (node.hidden || node.getAttribute("aria-hidden") === "true" || style.display === "none" || style.visibility === "hidden") return false;
  }
  return true;
}

async function until(document, predicate, timeout = 1400) {
  const immediate = predicate();
  if (immediate) return immediate;
  return new Promise((resolve) => {
    let timer, poll;
    const finish = (value) => { observer.disconnect(); clearTimeout(timer); clearInterval(poll); resolve(value); };
    const check = () => { const value = predicate(); if (value) finish(value); };
    const observer = new document.defaultView.MutationObserver(check);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, characterData: true });
    poll = setInterval(check, 40); // Property-only controlled input updates do not mutate attributes.
    timer = setTimeout(() => finish(null), timeout);
  });
}

function optionText(element, datePart = '') {
  if (element.matches('input')) return element.labels?.[0]?.textContent || element.value;
  // Date cells sometimes carry a full-date title while displaying only a year/month.
  if (datePart && clean(element.textContent)) return element.textContent;
  return element.getAttribute("title") || element.getAttribute("aria-label") || element.textContent;
}

function dateNumber(text, part) {
  const value = clean(text);
  const monthNames = ['一月','二月','三月','四月','五月','六月','七月','八月','九月','十月','十一月','十二月'];
  if (part === 'month' && monthNames.includes(value)) return monthNames.indexOf(value) + 1;
  const pattern = part === 'year' ? /^\d{4}年?$/ : part === 'month' ? /^\d{1,2}月?$/ : /^\d{1,2}日?$/;
  if (!pattern.test(value)) return null;
  const number = Number(value.replace(/[年月日]/g, ''));
  return part === 'year' || (number > 0 && number <= (part === 'month' ? 12 : 31)) ? number : null;
}

function candidates(roots, datePart = '') {
  // Some custom date menus use plain div/span cells without option roles or classes.
  const selector = datePart ? `${OPTIONS},div,span` : OPTIONS;
  return [...new Set(roots.flatMap((root) => [...root.querySelectorAll(selector)]))]
    .filter((item) => visible(item) && !item.closest('[disabled],[aria-disabled="true"],[class*="disabled"]'))
    .filter((item) => item.matches(OPTIONS) || dateNumber(optionText(item,datePart),datePart) !== null)
    .filter((item) => ![...item.querySelectorAll(selector)].some((child) => clean(optionText(child,datePart)) === clean(optionText(item,datePart))));
}

function choose(roots, value, key, datePart = "") {
  const items = candidates(roots,datePart);
  if (key?.startsWith("location.")) {
    const matching = items.filter((item) => stem(optionText(item)) === stem(value));
    return matching.length === 1 ? matching[0] : null;
  }
  if (datePart) {
    const matches = items.filter(item => dateNumber(optionText(item,datePart),datePart) === Number(value));
    return matches.length === 1 ? matches[0] : null;
  }
  // Synthetic IDs must not masquerade as numeric option values (e.g. month 9).
  const mapped = mapValueToOptions(value, items.map((item, index) => ({ value: `option:${index}`, text: optionText(item) })), key);
  if (mapped.matched) return items[Number(mapped.optionValue.slice(7))];
  // 选项没有可识别的标记时：在弹层里找文字和目标一致的最里层文字块（如 <div class="xx-item">共青团员</div>）
  const leaves = [...new Set(roots.flatMap((root) => [...root.querySelectorAll('div,span,p,dd,em,strong,i')]))]
    .filter((node) => visible(node) && !node.querySelector('div,span,p,li,label') && clean(node.textContent) && clean(node.textContent).length <= 20 &&
      !node.closest('[disabled],[aria-disabled="true"],[class*="disabled"]'));
  const leafMapped = mapValueToOptions(value, leaves.map((node, index) => ({ value: `leaf:${index}`, text: node.textContent.trim() })), key);
  if (leafMapped.matched) return leaves[Number(leafMapped.optionValue.slice(5))];
  return null;
}

async function waitChoice(document, roots, value, key, datePart) {
  let choice = await until(document, () => choose(roots(), value, key, datePart), 200);
  if (choice) return choice;
  // Search both sides of the initial position, including viewports with generated classes.
  const viewports = [...new Set(roots().flatMap(root => [root,...root.querySelectorAll('*')]))]
    .filter(item => visible(item) && item.clientHeight > 0 && item.scrollHeight > item.clientHeight);
  let steps = 0;
  for (const viewport of viewports) {
    const origin = viewport.scrollTop;
    for (const direction of [-1,1]) {
      if (direction === 1 && viewport.scrollTop !== origin) {
        viewport.scrollTop = origin;
        viewport.dispatchEvent(new document.defaultView.Event('scroll',{bubbles:true}));
        choice = await until(document,() => choose(roots(),value,key,datePart),80);
        if (choice) return choice;
      }
      while (viewport.isConnected && visible(viewport) && steps++ < 80) {
        const previous = viewport.scrollTop;
        const next = Math.max(0,Math.min(viewport.scrollHeight - viewport.clientHeight,viewport.scrollTop + direction * viewport.clientHeight * 0.8));
        if (next === viewport.scrollTop) break;
        viewport.scrollTop = next;
        // Overflow-visible ancestors can have larger scrollHeight without being scrollable.
        if (viewport.scrollTop === previous) break;
        viewport.dispatchEvent(new document.defaultView.Event('scroll',{bubbles:true}));
        choice = await until(document,() => choose(roots(),value,key,datePart),80);
        if (choice) return choice;
      }
    }
  }
  return until(document, () => choose(roots(), value, key, datePart), 1000);
}

function click(item) {
  const target = item.querySelector('input[type="radio"],input[type="checkbox"]') || item;
  const view = target.ownerDocument.defaultView;
  // React select widgets may commit on mousedown instead of click.
  for (const type of ['pointerdown','mousedown','pointerup','mouseup']) {
    if (!target.isConnected) break;
    const Event = type.startsWith('pointer') && view.PointerEvent ? view.PointerEvent : view.MouseEvent;
    target.dispatchEvent(new Event(type,{bubbles:true,cancelable:true,button:0,buttons:type.endsWith('down') ? 1 : 0}));
  }
  if (target.isConnected) clickWithoutSubmit(target);
}

function targetResolver(target) {
  const anchors = [];
  let child = target, path = [];
  for (let parent = child.parentElement; parent; child = parent,parent = parent.parentElement) {
    path = [Array.prototype.indexOf.call(parent.children,child),...path];
    anchors.push({parent,path});
  }
  const attributes = ['role','type','aria-label','placeholder','name'];
  return () => {
    if (target.isConnected) return target;
    for (const {parent,path} of anchors) {
      if (!parent.isConnected) continue;
      const next = path.reduce((node,index) => node?.children[index],parent);
      if (next?.tagName === target.tagName && attributes.every(name => next.getAttribute(name) === target.getAttribute(name))) return next;
      return null;
    }
    return null;
  };
}

// 记录点击之后页面上“新出现/刚显示出来”的元素：不管弹层用什么类名，都能找到它。
function watchChanges(document, target) {
  const nodes = new Set();
  const observer = new document.defaultView.MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'childList') record.addedNodes.forEach((node) => { if (node.nodeType === 1) nodes.add(node); });
      else if (record.target.nodeType === 1) nodes.add(record.target);
    }
  });
  observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'class', 'hidden', 'aria-hidden'] });
  const field = target.closest('.el-form-item,.ant-form-item,[class*="form-item"],[class*="formItem"],[class*="field"]') || target.parentElement;
  return {
    roots() {
      const list = [...nodes].filter((node) => node.isConnected && visible(node) && !node.contains(target) && !field?.contains(node) &&
        !node.closest('[id^="resume-helper-host"]') && clean(node.textContent).length > 0 && node.querySelectorAll('*').length >= 2);
      return list.filter((node) => !list.some((other) => other !== node && other.contains(node)));
    },
    stop() { observer.disconnect(); }
  };
}

function popupInput(roots) {
  return roots.flatMap((root) => [...root.querySelectorAll('input')])
    .find((input) => visible(input) && !['radio', 'checkbox', 'hidden', 'button', 'submit'].includes((input.getAttribute('type') || 'text').toLowerCase()));
}

function typeInto(input, text) {
  const view = input.ownerDocument.defaultView;
  const setter = Object.getOwnPropertyDescriptor(view.HTMLInputElement.prototype, 'value')?.set;
  input.focus?.();
  if (setter) setter.call(input, text); else input.value = text;
  input.dispatchEvent(new view.Event('input', { bubbles: true }));
  input.dispatchEvent(new view.Event('change', { bubbles: true }));
}

function pressEnter(input) {
  const view = input.ownerDocument.defaultView;
  for (const type of ['keydown', 'keypress', 'keyup']) input.dispatchEvent(new view.KeyboardEvent(type, { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true }));
}

const wait = (document, ms) => new Promise((resolve) => document.defaultView.setTimeout(resolve, ms));

// Only operate on the popup owned by this field or opened by this click.
export async function selectPicker(target, field, value, key) {
  const document = target.ownerDocument;
  const before = new Set([...document.querySelectorAll(POPUPS)].filter(visible));
  const initial = read(target,field.datePart);
  const currentTarget = targetResolver(target);
  const changes = watchChanges(document, target);
  try {
    return await selectInPopup();
  } finally {
    changes.stop();
  }

  async function selectInPopup() {
  target.focus?.();
  click(target);
  const rootsNow = () => {
    const current = currentTarget() || target;
    const ids = [current.getAttribute("aria-controls"), current.getAttribute("aria-owns"), current.closest('[aria-controls]')?.getAttribute("aria-controls")].filter(Boolean).join(" ").split(/\s+/);
    const owned = ids.map((id) => document.getElementById(id)).filter((item) => item && visible(item));
    if (owned.length) return owned;
    const known = [...document.querySelectorAll(POPUPS)].filter((item) => visible(item) && !before.has(item) && !item.contains(current));
    if (known.length) return known;
    return changes.roots();
  };
  let roots = await until(document, () => { const items = rootsNow(); return items.length ? items : null; });
  if (!roots) {
    // 有的组件点外壳才打开
    const shell = target.parentElement;
    if (shell) click(shell);
    roots = await until(document, () => { const items = rootsNow(); return items.length ? items : null; }, 1000);
  }
  if (!roots) throw new Error("点开后没有找到选项列表，请手动选择（可点“复制诊断”发给开发者）");
  const active = () => [...new Set([...roots, ...rootsNow()])].filter((item) => item.isConnected && visible(item));

  let lastChoice = null;
  const locationSearch = key?.startsWith("location.") ? popupInput(active()) : null;
  if (/Date$|\.date$/.test(key || "") && !field.datePart) {
    if (knownCalendar(active)) await calendar(document, active, value);
    else await calendarGeneric(document, active, value, () => equivalent(read(currentTarget(), ''), value, key, ''));
  } else if (locationSearch) {
    // 地区弹窗带搜索框：只搜城市名（如“杭州”，不带省份），选第一个以它开头的结果
    const term = locationTerm(value);
    typeInto(locationSearch, term);
    lastChoice = await until(document, () => locationChoice(active(), term), 2000);
    if (!lastChoice) throw new Error(`搜索“${term}”没有找到结果，请手动选择`);
    click(lastChoice);
  } else {
    const parts = key?.startsWith("location.")
      ? String(value).match(/.+?(?:省|自治区|特别行政区)|.+?(?:市|自治州|地区|盟)|.+?(?:区|县|旗)/g) || String(value).split(/[\s/>,，-]+/).filter(Boolean)
      : [String(value)];
    for (let index = 0; index < parts.length; index++) {
      let choice;
      if (key?.startsWith("location.") && !/[省市区县旗/>,，-]/.test(parts[index])) {
        const prefix = await until(document, () => {
          const items = candidates(active()).filter((item) => {
            const text = stem(optionText(item));
            return text.length >= 2 && clean(parts[index]).startsWith(text);
          });
          return items.length === 1 ? items[0] : null;
        }, 200);
        if (prefix) {
          const selected = stem(optionText(prefix));
          const remainder = clean(parts[index]).slice(selected.length);
          parts[index] = selected;
          if (remainder) parts.splice(index + 1, 0, remainder);
          choice = prefix;
        }
      }
      choice ||= await waitChoice(document, active, parts[index], key, field.datePart);
      if (!choice) {
        // 列表太长或需要搜索：在弹层的搜索框里输入后再找
        const search = popupInput(active());
        if (search) {
          typeInto(search, parts[index]);
          choice = await until(document, () => choose(active(), parts[index], key, field.datePart), 1200);
        }
      }
      if (!choice) throw new Error(`选项里没有找到“${parts[index]}”，请手动选择`);
      click(choice);
      lastChoice = choice;
      if (index < parts.length - 1) {
        // Some address pickers expose children on hover or an explicit expansion arrow.
        const row = choice.closest('li,label,[role="treeitem"],[role="option"]') || choice;
        for (const type of ["mouseover", "mouseenter"]) row.dispatchEvent(new document.defaultView.MouseEvent(type, { bubbles: type === "mouseover" }));
        if (!choose(active(), parts[index + 1], key)) {
          const arrow = row.querySelector('[aria-expanded="false"],[class*="arrow"],[class*="expand"],[class*="caret"]');
          if (arrow) clickWithoutSubmit(arrow);
        }
      }
    }
  }
  // 选完后点弹窗里的“确定”（民族、居住地这类弹窗不点不生效）
  await wait(document, 60);
  const confirm = findConfirm(active(), lastChoice, target);
  if (confirm) click(confirm);
  const accepted = await until(document, () => {
    const current = read(currentTarget(),field.datePart);
    return current && current !== initial && equivalent(current, value, key, field.datePart) ? current : null;
  });
  if (!accepted) throw new Error(field.datePart ? `选择后网页值与目标不一致（目标${value}，网页${dateNumber(read(currentTarget(),field.datePart),field.datePart) ?? '未显示有效年月'}），请检查该字段` : "选择后网页值与目标不一致，请检查该字段");
  // Verify again after React/Vue have processed the selection.
  await new Promise((resolve) => document.defaultView.setTimeout(resolve, 80));
  if (!equivalent(read(currentTarget(),field.datePart), value, key, field.datePart)) throw new Error("网页撤销了所选内容，请检查该字段");
  }
}

// 找弹窗里的“确定/确认/完成”按钮。不一定是 <button>，也可能是 div/span 做的按钮。
// 先在弹层里找；找不到就从选中的选项往外找（不超过 6 层，且不越过要填的字段所在区域，避免点到网页表单的提交按钮）。
const CONFIRM_TEXT = /^(确定|确认|完成|好的|ok)$/i;
function findConfirm(roots, choice, target) {
  const inScope = (scope) => {
    const nodes = [...scope.querySelectorAll('button,[role="button"],a,div,span,input[type="button"]')].filter((node) => {
      if (!visible(node) || node.closest('[disabled],[class*="disabled"]')) return false;
      const text = node.matches('input') ? node.value : node.textContent;
      if (!CONFIRM_TEXT.test(clean(text))) return false;
      return ![...node.children].some((child) => CONFIRM_TEXT.test(clean(child.textContent))); // 只取最里层
    });
    const leaf = nodes.find((node) => node.closest('button,[role="button"]')) || nodes[0];
    return leaf ? leaf.closest('button,[role="button"]') || leaf : null;
  };
  for (const root of roots) {
    const found = inScope(root);
    if (found) return found;
  }
  for (let node = choice?.parentElement, depth = 0; node && depth < 6 && node.tagName !== 'BODY'; node = node.parentElement, depth++) {
    if (node.contains(target)) break;
    const found = inScope(node);
    if (found) return found;
  }
  return null;
}

// 地区搜索词：去掉省份，只留最后一级的地名，例如 “浙江杭州”→“杭州”，“浙江省绍兴市诸暨市”→“诸暨”
const PROVINCES = ['北京', '天津', '上海', '重庆', '河北', '山西', '辽宁', '吉林', '黑龙江', '江苏', '浙江', '安徽', '福建', '江西', '山东', '河南', '湖北', '湖南', '广东', '海南', '四川', '贵州', '云南', '陕西', '甘肃', '青海', '台湾', '内蒙古', '广西', '西藏', '宁夏', '新疆', '香港', '澳门'];
export function locationTerm(value) {
  const text = clean(value);
  const province = PROVINCES.find((name) => text.startsWith(name)) || '';
  const rest = text.slice(province.length).replace(/^(省|市|自治区|壮族自治区|回族自治区|维吾尔自治区|特别行政区)/, '');
  if (!rest) return province || text;
  const parts = rest.match(/.+?(?:自治州|地区|市|盟|县|区|旗)/g);
  const last = parts ? parts[parts.length - 1] : rest;
  return last.replace(/(自治州|地区|市|盟|县|区|旗)$/, '') || last;
}

// 搜索结果里以搜索词开头的第一项（如搜“杭州”选“杭州市 浙江省”）
function locationChoice(roots, term) {
  const items = candidates(roots).filter((item) => !item.matches('input:not([type="radio"]):not([type="checkbox"])'));
  const hits = items.filter((item) => clean(optionText(item)).startsWith(term));
  if (hits.length) return hits.find((item) => clean(optionText(item)).startsWith(`${term}市`)) || hits[0];
  // 结果行不是常见选项元素时：只认“整行文字以搜索词开头”的行，
  // 避免点到“诸暨市 浙江省/绍兴市”这种只在上级地区里含“绍兴”的行
  const rowOf = (node) => node.closest('label,li,[role="option"],[class*="item"],[class*="row"],[class*="option"],[class*="result"]') || node.parentElement || node;
  const leaves = roots.flatMap((root) => [...root.querySelectorAll('div,span,p,em,b,mark')])
    .filter((node) => visible(node) && !node.querySelector('div,span,p') && clean(node.textContent).startsWith(term) && clean(rowOf(node).textContent).startsWith(term) && !node.closest('input'));
  const best = leaves.find((node) => clean(rowOf(node).textContent).startsWith(`${term}市`)) || leaves[0];
  return best ? rowOf(best) : null;
}

function knownCalendar(roots) {
  return roots().some((root) => root.querySelector('.ant-picker-year-btn,.ant-calendar-year-select,.el-date-picker__header-label,[data-picker-year],[aria-label="选择年份"]'));
}

// 通用日历：① 日历里有日期输入框就直接输入并回车；② 否则读“2004年 1月”这样的标题，点 « ‹ › » 翻到目标年月，再点日期。
async function calendarGeneric(document, roots, value, accepted) {
  const match = String(value).match(/^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?)?$/);
  if (!match) throw new Error("日期格式无效");
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = match[3] ? Number(match[3]) : null;
  const full = `${match[1]}-${String(month).padStart(2, '0')}${day ? `-${String(day).padStart(2, '0')}` : ''}`;

  const input = popupInput(roots());
  if (input) {
    typeInto(input, full);
    pressEnter(input);
    input.blur?.();
    await wait(document, 150);
    if (accepted()) return;
  }

  const leavesAll = () => roots().flatMap((root) => [...root.querySelectorAll('*')]).filter((node) => visible(node) && node.children.length === 0);
  const monthCells = () => leavesAll().filter((node) => /^\d{1,2}\s*月$/.test(node.textContent.trim()));
  const shown = () => {
    // 只选到月份的日历：标题只有年份，下面是 1月~12月
    if (monthCells().length >= 12) {
      const yearLeaf = leavesAll().find((node) => /^\d{4}\s*年?$/.test(node.textContent.trim()));
      return yearLeaf ? { year: Number(yearLeaf.textContent.trim().slice(0, 4)), month: 0, monthMode: true } : null;
    }
    const text = roots().map((root) => root.textContent).join(' ');
    const both = text.match(/(\d{4})\s*年\s*(\d{1,2})\s*月/);
    if (both) return { year: Number(both[1]), month: Number(both[2]) };
    const dashed = text.match(/(\d{4})\s*[-/.]\s*(\d{1,2})(?!\s*[-/.]\s*\d)/);
    return dashed ? { year: Number(dashed[1]), month: Number(dashed[2]) } : null;
  };
  const leaves = () => roots().flatMap((root) => [...root.querySelectorAll('*')]).filter((node) => visible(node) && !node.closest('input'));
  const button = (kind) => {
    const glyphs = { prevYear: /^(«|<<|‹‹|⟪)$/, prevMonth: /^(‹|<|⟨)$/, nextMonth: /^(›|>|⟩)$/, nextYear: /^(»|>>|››|⟫)$/ };
    const words = { prevYear: /上一年|前一年|prev-year|super-prev|double-left|d-arrow-left/i, prevMonth: /上个?月|上一月|prev-month|arrow-left|\bprev\b/i, nextMonth: /下个?月|下一月|next-month|arrow-right|\bnext\b/i, nextYear: /下一年|后一年|next-year|super-next|double-right|d-arrow-right/i };
    return leaves().find((node) => glyphs[kind].test(node.textContent.trim()) && node.children.length === 0) ||
      leaves().find((node) => words[kind].test(`${node.getAttribute('aria-label') || ''} ${node.getAttribute('title') || ''} ${typeof node.className === 'string' ? node.className : ''}`) &&
        !(kind.endsWith('Month') && words[kind.replace('Month', 'Year')].test(typeof node.className === 'string' ? node.className : '')));
  };
  let current = shown();
  if (!current) throw new Error("日历里没找到年月标题，请手动选择");
  if (current.monthMode) {
    for (let steps = 0; steps < 120 && current.year !== year; steps++) {
      const previousYear = current.year < year ? 'nextYear' : 'prevYear';
      const target = button(previousYear) || button(previousYear === 'prevYear' ? 'prevMonth' : 'nextMonth');
      if (!target) throw new Error("日历里没找到翻年按钮，请手动选择");
      const before = current.year;
      click(target);
      const next = await until(document, () => { const now = shown(); return now && now.year !== before ? now : null; }, 400);
      if (!next) throw new Error("日历翻年没有反应，请手动选择");
      current = next;
    }
    const cell = monthCells().find((node) => Number(node.textContent.trim().replace(/\s*月$/, '')) === month);
    if (!cell) throw new Error(`日历里没找到 ${month} 月，请手动选择`);
    click(cell.closest('td,[role="gridcell"],button') || cell);
    return;
  }
  for (let steps = 0; steps < 200; steps++) {
    const diff = (year - current.year) * 12 + (month - current.month);
    if (diff === 0) break;
    const kind = Math.abs(diff) >= 12 ? (diff < 0 ? 'prevYear' : 'nextYear') : (diff < 0 ? 'prevMonth' : 'nextMonth');
    const target = button(kind) || (kind.endsWith('Year') ? button(diff < 0 ? 'prevMonth' : 'nextMonth') : null);
    if (!target) throw new Error("日历里没找到翻页按钮，请手动选择");
    const previous = `${current.year}-${current.month}`;
    click(target);
    const next = await until(document, () => { const now = shown(); return now && `${now.year}-${now.month}` !== previous ? now : null; }, 400);
    if (!next) throw new Error("日历翻页没有反应，请手动选择");
    current = next;
  }
  if (!day) return;
  // 日期格子：跳过上个月/下个月的灰色日期（类名带 prev/next/other 等，或在第一个“1”之前）
  const cells = leaves().filter((node) => node.children.length === 0 && /^\d{1,2}$/.test(node.textContent.trim()));
  const muted = (node) => {
    for (let item = node, depth = 0; item && depth < 3; item = item.parentElement, depth++) {
      const classes = typeof item.className === 'string' ? item.className : '';
      if (/prev|next|other|outside|disabled|muted|gr[ae]y|old|new|last-month|next-month/i.test(classes)) return true;
    }
    return false;
  };
  const firstOne = cells.findIndex((node) => node.textContent.trim() === '1' && !muted(node));
  const pick = cells.slice(Math.max(firstOne, 0)).find((node) => Number(node.textContent.trim()) === day && !muted(node));
  if (!pick) throw new Error(`日历里没找到 ${day} 日，请手动选择`);
  click(pick.closest('td,[role="gridcell"],button') || pick);
}

function equivalent(actual, expected, key, datePart) {
  if (clean(actual) === clean(expected)) return true;
  if (datePart) return dateNumber(actual,datePart) === Number(expected);
  if (/Date$|\.date$/.test(key || "")) {
    const numbers = (text) => String(text).replace(/[年/.月-]/g, " ").replace(/日/g, "").trim().split(/\s+/).filter(Boolean).map(Number);
    const a = numbers(clean(actual));
    const b = numbers(expected);
    // 只选到月份的日历显示“2024-06”，资料是“2024-06-01”，按网页显示的位数比较
    return a.length >= 2 && a.length <= b.length && a.every((number, index) => number === b[index]);
  }
  if (key?.startsWith("location.")) {
    const normalize = (text) => clean(text).replace(/特别行政区|自治区|自治州|地区|[省市区县旗/>,，-]/g, "");
    const a = normalize(actual);
    const b = normalize(expected);
    // 网页只显示“杭州市”、资料写“浙江杭州”也算一致
    return a === b || (a.length >= 2 && (b.endsWith(a) || a.endsWith(b)));
  }
  return mapValueToOptions(expected, [{ value: actual, text: actual }], key).matched;
}

async function calendar(document, roots, value) {
  const match = String(value).match(/^(\d{4})[-/.年](\d{1,2})(?:[-/.月](\d{1,2})日?)?$/);
  if (!match || +match[2] < 1 || +match[2] > 12 || (match[3] && (+match[3] < 1 || +match[3] > new Date(+match[1], +match[2], 0).getDate()))) throw new Error("日期格式无效或不完整");
  const [, year, month, day] = match;
  const full = `${year}-${month.padStart(2, "0")}${day ? `-${day.padStart(2, "0")}` : ""}`;
  const exactDay = () => candidates(roots()).find((item) => item.getAttribute("title") === full || item.getAttribute("data-value") === full);
  if (day && exactDay()) { click(exactDay()); return; }
  // Switch to a year grid, then select year/month/day; never step hundreds of months.
  const find = (selector) => roots().flatMap((root) => [...root.querySelectorAll(selector)]).find(visible);
  const yearSwitch = find('.ant-picker-year-btn,.ant-calendar-year-select,.el-date-picker__header-label,[data-picker-year],[aria-label="选择年份"]');
  if (!yearSwitch) throw new Error("该日历暂不支持年份跳转，请手动选择");
  clickWithoutSubmit(yearSwitch);
  let yearChoice = await until(document, () => choose(roots(), year, "", "year"), 250);
  for (let steps = 0; !yearChoice && steps < 30; steps++) {
    const shownYears = candidates(roots()).map((item) => clean(optionText(item))).filter((text) => /^\d{4}$/.test(text)).map(Number);
    if (!shownYears.length) break;
    const previous = +year < Math.min(...shownYears);
    const next = find(previous ? '.ant-picker-header-super-prev-btn,.ant-calendar-prev-decade-btn,.el-date-picker__prev-btn .d-arrow-left,[aria-label="上一年代"]' : '.ant-picker-header-super-next-btn,.ant-calendar-next-decade-btn,.el-date-picker__next-btn .d-arrow-right,[aria-label="下一年代"]');
    if (!next) break;
    const previousText = roots().map((root) => root.textContent).join();
    clickWithoutSubmit(next);
    await until(document, () => roots().map((root) => root.textContent).join() !== previousText, 300);
    yearChoice = choose(roots(), year, "", "year");
  }
  if (!yearChoice) throw new Error(`日历中未找到年份 ${year}`);
  click(yearChoice);
  const monthChoice = await until(document, () => choose(roots(), month, "", "month"));
  if (!monthChoice) throw new Error(`日历中未找到月份 ${month}`);
  click(monthChoice);
  if (day) {
    const cell = await until(document, () => exactDay() || candidates(roots()).find((item) => item.matches('td.available:not(.prev-month):not(.next-month)') && Number(clean(item.textContent)) === Number(day)));
    if (!cell) throw new Error(`日历中未找到日期 ${full}`);
    click(cell);
  }
}
