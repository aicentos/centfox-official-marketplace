/**
 * 预设补丁层：在不改动目录源数据的前提下，为编译后的预览 CSS 追加性能与可访问性补丁。
 * 所有补丁都是纯函数，输出顺序确定。
 */

const WILL_CHANGE_CATEGORIES = new Set(["text", "image", "layout"]);

/** 针对单个预设追加的 CSS 声明（会合入该预设的舞台规则）。 */
export function patchForEntry(entry) {
  const lines = [];
  if (WILL_CHANGE_CATEGORIES.has(entry.category)) {
    lines.push("will-change: transform, opacity;");
  }
  if (entry.category === "image") {
    lines.push("transform-origin: center center;");
  }
  if (entry.category === "layout") {
    lines.push("overflow: hidden;");
  }
  if (entry.name === "ticker-scroll") {
    lines.push("white-space: nowrap;");
  }
  return lines.join("\n");
}

/** 汇总所有预设的补丁声明：{ [name]: cssText }。 */
export function collectEntryPatches(catalogue) {
  const result = {};
  for (const entry of catalogue?.entries ?? []) {
    result[entry.name] = patchForEntry(entry);
  }
  return result;
}

/** 追加到整页样式的全局补丁：减少动态效果偏好与基础舞台尺寸。 */
export function patchSheetCss() {
  return [
    ".vt-fx-stage { position: relative; display: grid; place-items: center; overflow: hidden; }",
    "@media (prefers-reduced-motion: reduce) {",
    "  .vt-fx-stage [class^=\"vt-fx-\"] { animation-duration: 0.001s !important; animation-iteration-count: 1 !important; }",
    "}",
  ].join("\n");
}

/** 把预设补丁应用到已渲染的 CSS 文本（按 `.vt-fx-<name> {` 规则追加声明）。 */
export function applyPatchesToCss(cssText, catalogue) {
  let output = String(cssText ?? "");
  const patches = collectEntryPatches(catalogue);
  for (const [name, extra] of Object.entries(patches)) {
    if (!extra) continue;
    const marker = `.vt-fx-${name} {`;
    const at = output.indexOf(marker);
    if (at < 0) continue;
    const end = output.indexOf("}", at);
    if (end < 0) continue;
    const block = output.slice(at, end);
    const indented = extra.split("\n").map((line) => `  ${line}`).join("\n");
    output = `${output.slice(0, end)}${indented}\n${output.slice(end)}`;
    void block;
  }
  return output;
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`patches self-test failed: ${message}`);
  };
  const sample = {
    entries: [
      { name: "alpha", category: "text" },
      { name: "ticker-scroll", category: "motion" },
    ],
  };
  const patches = collectEntryPatches(sample);
  assert(patches.alpha.includes("will-change"), "text preset gets will-change");
  assert(patches["ticker-scroll"].includes("white-space"), "ticker gets nowrap");
  const patched = applyPatchesToCss(".vt-fx-alpha {\n}\n", sample);
  assert(patched.includes("will-change: transform, opacity;"), "patch applied to css");
  assert(patchSheetCss().includes("prefers-reduced-motion"), "reduced motion patch present");
  return true;
}
