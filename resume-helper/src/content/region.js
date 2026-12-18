// 从鼠标/光标所在的元素往外一层层找“表单区域”，每一层包含的输入框数量递增。
import { collectUnits } from "./controls.js";

// allUnits 可传入事先算好的全页输入框（点选模式下鼠标移动时避免重复扫描）
export function regionLevels(anchor, allUnits = null) {
  let node = anchor?.nodeType === 1 ? anchor : anchor?.parentElement;
  if (!node) return [];
  const doc = node.ownerDocument;
  const all = allUnits || collectUnits(doc.body || doc.documentElement);
  const levels = [];
  let last = 0;
  for (; node && node !== doc.documentElement; node = node.parentElement) {
    const inside = all.filter((unit) => node.contains(unit.element));
    if (inside.length > last) {
      levels.push({ element: node, units: inside });
      last = inside.length;
    }
  }
  return levels;
}

// 默认选最小的、至少包含 3 个框的那一层。
export function initialLevelIndex(levels) {
  const index = levels.findIndex((level) => level.units.length >= 3);
  return index >= 0 ? index : Math.max(0, levels.length - 1);
}
