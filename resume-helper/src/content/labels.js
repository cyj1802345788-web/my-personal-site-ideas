// 找一个输入框的“字段名”。顺序：
// 1. <label for> / aria-label；2. 组件库表单项标题（.el-form-item__label 等）；
// 3. 往外一层层找前面的文字——优先“像标签”的元素（带 * 号、类名含 label/title），
//    不把旁边下拉框显示的值（如“+86”“身份证”）当成字段名；4. 表格左侧单元格；5. 占位提示。

const FORM_ITEM = '.ant-form-item,.el-form-item,.ivu-form-item,.arco-form-item,.semi-form-field,.form-item,.form-group,[class*="form-item"],[class*="formItem"],[class*="FormItem"],[class*="form-field"],[class*="formField"],[class*="field-item"]';
const ITEM_LABEL = '.ant-form-item-label,.el-form-item__label,.ivu-form-item-label,.arco-form-item-label,.semi-form-field-label,label,[class*="label"],[class*="Label"],[class*="title"],[class*="name"]';
const CONTROLS = 'input:not([type="hidden"]),textarea,select,[contenteditable="true"],[role="combobox"]';
// 一个下拉/日期组件的外壳：里面的多个 input 算同一个框
const WIDGET = '.ant-select,.ant-cascader,.ant-picker,.el-select,.el-cascader,.el-date-editor,.ivu-select,.ivu-date-picker,.ivu-cascader,.arco-select,.arco-picker,.arco-cascader,.semi-select,.semi-datepicker,[role="combobox"],[class*="select-wrap"],[class*="picker-wrap"]';
const VALUE_CLASS = /value|selected|placeholder|option|input|content|prefix|suffix|icon/i;

export function cleanLabel(text) {
  return String(text ?? "")
    .normalize("NFKC")
    .replace(/[（(](必填|选填|可选|必选|非必填)[)）]/g, "")
    .replace(/[\s*＊:：?？]/g, "")
    .replace(/^(请输入|请选择|请填写|输入|选择|填写)/, "")
    .toLowerCase()
    .trim();
}

export function textWithoutControls(node) {
  const clone = node.cloneNode(true);
  clone.querySelectorAll(`input,textarea,select,option,[role="listbox"],[aria-hidden="true"],svg,style,script`).forEach((child) => child.remove());
  return clone.textContent || "";
}

// 字段名里有中文时只用中文（如“绿卡国家 Country Of The Green Card”→“绿卡国家”，“身高(cm)”→“身高”）
export function chineseOnly(cleaned) {
  if (!/[一-龥]/.test(cleaned)) return cleaned;
  return cleaned
    .replace(/[a-z]+/g, "")
    .replace(/\(\)|（）/g, "")
    .replace(/^[/、·\-.&'_]+|[/、·\-.&'_]+$/g, "")
    .replace(/[/、·\-.&'_]{2,}/g, "/");
}

function usable(text) {
  const cleaned = chineseOnly(cleanLabel(text));
  return cleaned && cleaned.length <= 24 ? cleaned : "";
}

// 像下拉框里显示的值，而不是字段名
function looksLikeValue(text) {
  return /^\+?\d[\d\s-]*$/.test(text) || /^(请选择|请输入|选择|输入)/.test(text) || text.length === 1;
}

export function classOf(node) {
  return typeof node.className === "string" ? node.className : node.getAttribute?.("class") || "";
}

// 像标签：类名含 label/title，或带必填 * 号
function looksLikeLabel(node) {
  const classes = [node, ...node.querySelectorAll("*")].slice(0, 6).map(classOf).join(" ");
  if (/label|title|tit\b|name|key/i.test(classes) && !VALUE_CLASS.test(classOf(node))) return true;
  if (node.querySelector('[class*="required"],[class*="require"],[class*="star"],[class*="must"]')) return true;
  return /^\s*[*＊]/.test(node.textContent || "");
}

// 这个输入框“自己”的范围：单选按钮组 → 所有同名单选的公共祖先；下拉/日期组件 → 组件外壳
export function ownBlock(element) {
  if (element.matches?.('input[type="radio"],input[type="checkbox"]')) {
    const name = element.getAttribute("name");
    const scope = element.closest("form") || element.ownerDocument;
    const group = name ? [...scope.querySelectorAll(`input[type="${element.type}"]`)].filter((item) => item.getAttribute("name") === name) : [element];
    if (group.length > 1) {
      let node = group[0].parentElement;
      while (node && !group.every((item) => node.contains(item))) node = node.parentElement;
      if (node) return node;
    }
    return element.closest("label")?.parentElement || element.parentElement || element;
  }
  const known = element.closest(WIDGET);
  if (known) return known;
  // 不认识的组件库：往上 3 层内，类名像下拉/日期组件、且里面最多 2 个可见输入框的，算同一个组件
  let block = element;
  let node = element.parentElement;
  for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
    if (!/select|picker|cascader|dropdown|combo|date/i.test(classOf(node))) continue;
    if (node.querySelectorAll(CONTROLS).length > 2) break;
    block = node;
  }
  return block;
}

function otherControls(root, block) {
  return [...root.querySelectorAll(CONTROLS)].filter((control) => !block.contains(control) && !control.contains(block));
}

function fromLabels(element) {
  if (element.matches('input[type="radio"],input[type="checkbox"]')) return "";
  const label = element.labels?.[0];
  return label ? usable(textWithoutControls(label)) : "";
}

function fromAria(element) {
  const ids = element.getAttribute("aria-labelledby");
  if (ids) {
    const text = ids.split(/\s+/).map((id) => element.ownerDocument.getElementById(id)?.textContent || "").join("");
    if (usable(text)) return usable(text);
  }
  return usable(element.getAttribute("aria-label"));
}

function fromFormItem(element, block) {
  const item = element.closest(FORM_ITEM);
  // 同一个表单项里最多再有几个框（如起止时间的年/月下拉）；更多说明匹配到的是包着多个字段的大容器
  if (!item || otherControls(item, block).length > 4) return { label: "", item: null };
  for (const candidate of item.querySelectorAll(ITEM_LABEL)) {
    if (candidate.contains(element) || block.contains(candidate) || candidate.querySelector(CONTROLS)) continue;
    if (VALUE_CLASS.test(classOf(candidate)) && !/label|title/i.test(classOf(candidate))) continue;
    const text = usable(textWithoutControls(candidate));
    if (text && !looksLikeValue(text)) return { label: text, item };
  }
  return { label: "", item };
}

// 往外一层层看“前面的兄弟元素”。先找像标签的；都没有再用普通短文字。
function fromNearby(block) {
  let node = block;
  let fallback = null;
  for (let depth = 0; depth < 6 && node?.parentElement; depth++) {
    const parent = node.parentElement;
    let sibling = node.previousElementSibling;
    for (let step = 0; sibling && step < 3; step++, sibling = sibling.previousElementSibling) {
      if (otherControls(sibling, block).length) break; // 前面是别的字段了
      const text = usable(textWithoutControls(sibling));
      if (!text) continue;
      if (looksLikeLabel(sibling) && !looksLikeValue(text)) return { label: text, group: parent, strong: true };
      if (!fallback && !looksLikeValue(text)) fallback = { label: text, group: parent, strong: false };
    }
    // 文字直接写在父元素里，例如 <div>姓名 <input></div>
    const own = [...parent.childNodes].filter((child) => child.nodeType === 3).map((child) => child.textContent).join("");
    const ownText = usable(own);
    if (ownText && !looksLikeValue(ownText)) return { label: ownText, group: parent, strong: true };
    node = parent;
    if (otherControls(node, block).length > 1) break; // 再往外就包含别的字段了
  }
  return fallback || { label: "", group: null, strong: false };
}

// 按屏幕位置找：看框的左边（同一行）和上面显示的文字，和人眼找标签的方式一样。
// 只在网页真实显示时有效（框需要在可见区域内）；中间隔着别的输入框就停止，避免拿到隔壁字段的标签。
export function fromGeometry(block) {
  const doc = block.ownerDocument;
  const view = doc.defaultView;
  if (!doc.elementsFromPoint || !block.getBoundingClientRect) return "";
  const rect = block.getBoundingClientRect();
  if (!rect.width || !rect.height) return "";
  const read = (x, y) => {
    if (x < 0 || y < 0 || x > view.innerWidth || y > view.innerHeight) return { stop: false, text: "" };
    for (const hit of doc.elementsFromPoint(x, y)) {
      if (block.contains(hit)) return { stop: false, text: "" };
      if (hit.closest('[id^="resume-helper-host"]')) continue;
      if (hit === doc.body || hit === doc.documentElement) break;
      if (hit.matches(CONTROLS) || ownBlock(hit) !== hit && hit.closest(WIDGET)) return { stop: true, text: "" };
      if (hit.querySelector(CONTROLS)) break; // 撞到包着输入框的大容器，这个点没有标签
      const text = usable(textWithoutControls(hit));
      if (text && !looksLikeValue(text)) return { stop: false, text };
    }
    return { stop: false, text: "" };
  };
  const y = rect.top + Math.min(rect.height / 2, 18);
  for (let dx = 6; dx <= 280; dx += 14) {
    const { stop, text } = read(rect.left - dx, y);
    if (text) return text;
    if (stop) break;
  }
  for (let dy = 6; dy <= 44; dy += 10) {
    const { stop, text } = read(rect.left + 6, rect.top - dy);
    if (text) return text;
    if (stop) break;
  }
  return "";
}

function fromTable(element) {
  const cell = element.closest("td");
  if (!cell) return "";
  const previous = cell.previousElementSibling;
  return previous && !previous.querySelector(CONTROLS) ? usable(previous.textContent) : "";
}

export function labelInfo(element) {
  const placeholder = cleanLabel(element.getAttribute("placeholder") || element.getAttribute("data-placeholder") || "");
  const rawPlaceholder = element.getAttribute("placeholder") || "";
  const name = cleanLabel(element.getAttribute("name") || element.id || "");
  const block = ownBlock(element);
  let label = fromLabels(element) || fromAria(element);
  const formItem = fromFormItem(element, block);
  let group = formItem.item;
  if (!label) label = formItem.label;
  if (!label) label = fromTable(element);
  if (!label) {
    const nearby = fromNearby(block);
    // 只找到普通短文字（不像标签）或什么都没找到时，再按屏幕位置找一次
    label = nearby.strong ? nearby.label : fromGeometry(block) || nearby.label;
    group ||= nearby.group;
  }
  return { label, placeholder, rawPlaceholder, name, group: group || block.parentElement || element.parentElement };
}
