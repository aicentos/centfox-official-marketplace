/**
 * 特效目录规则层：把预设的关键帧定义编译为 CSS，并做结构与命名校验。
 * 纯函数、无外部依赖，便于测试与复用。
 */

export const PRESET_NAME_PATTERN = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;

const PROPERTY_ALIASES = Object.freeze({
  transform: "transform",
  opacity: "opacity",
  filter: "filter",
  clipPath: "clip-path",
  background: "background",
  color: "color",
});

export function kebabCase(property) {
  return PROPERTY_ALIASES[property] ?? String(property).replace(/[A-Z]/g, (char) => `-${char.toLowerCase()}`);
}

/** 把一条 keyframes 数组渲染成 `@keyframes vt-fx-<name>` 规则。 */
export function renderKeyframes(entry, prefix = "vt-fx") {
  const name = typeof entry === "string" ? entry : entry?.name;
  const frames = typeof entry === "string" ? [] : entry?.keyframes ?? [];
  const lines = [`@keyframes ${prefix}-${name} {`];
  for (const frame of frames) {
    const offset = Math.max(0, Math.min(1, Number(frame.offset) || 0));
    const declarations = [];
    for (const [key, value] of Object.entries(frame)) {
      if (key === "offset" || value === undefined || value === null) continue;
      declarations.push(`${kebabCase(key)}: ${value};`);
    }
    lines.push(`  ${Math.round(offset * 10000) / 100}% { ${declarations.join(" ")} }`);
  }
  lines.push("}");
  return lines.join("\n");
}

/** 渲染单个预设的舞台样式（动画引用 + 基础展示规则）。 */
export function renderPresetCss(entry, prefix = "vt-fx") {
  const easing = entry.easing ?? "ease-out";
  const duration = Number(entry.duration) || 1;
  return [
    renderKeyframes(entry, prefix),
    `.${prefix}-${entry.name} {`,
    `  animation-name: ${prefix}-${entry.name};`,
    `  animation-duration: ${duration}s;`,
    `  animation-timing-function: ${easing};`,
    "  animation-iteration-count: infinite;",
    "  animation-fill-mode: both;",
    "}",
  ].join("\n");
}

/** 渲染整份目录的 CSS（按 entries 顺序，确定性输出）。 */
export function renderCatalogueCss(catalogue, prefix = "vt-fx") {
  const entries = Array.isArray(catalogue?.entries) ? catalogue.entries : [];
  return entries.map((entry) => renderPresetCss(entry, prefix)).join("\n\n") + "\n";
}

/** 校验单条预设：名称、时长、关键帧进度单调性与可动画属性。 */
export function lintEntry(entry) {
  const errors = [];
  if (!entry || typeof entry !== "object") return ["入口不是对象"];
  if (!PRESET_NAME_PATTERN.test(String(entry.name ?? ""))) errors.push(`名称不合规：${entry.name}`);
  if (!(Number(entry.duration) > 0)) errors.push(`${entry.name}: duration 必须为正数`);
  if (!entry.label) errors.push(`${entry.name}: 缺少 label`);
  if (!entry.category) errors.push(`${entry.name}: 缺少 category`);
  const frames = entry.keyframes;
  if (!Array.isArray(frames) || frames.length < 2) {
    errors.push(`${entry.name}: keyframes 至少需要 2 帧`);
  } else {
    let previous = -Infinity;
    for (const frame of frames) {
      const offset = Number(frame?.offset);
      if (!Number.isFinite(offset) || offset < 0 || offset > 1) errors.push(`${entry.name}: keyframe offset 超出 0–1`);
      if (offset < previous) errors.push(`${entry.name}: keyframe offset 必须单调递增`);
      previous = offset;
      const keys = Object.keys(frame ?? {}).filter((key) => key !== "offset" && frame[key] !== undefined);
      if (!keys.length) errors.push(`${entry.name}: keyframe 没有可动画属性`);
    }
    if (Number(frames[0]?.offset) !== 0) errors.push(`${entry.name}: keyframes 必须从 0% 开始`);
    if (Number(frames[frames.length - 1]?.offset) !== 1) errors.push(`${entry.name}: keyframes 必须到 100% 结束`);
  }
  if (!Array.isArray(entry.cues) || entry.cues.length === 0) errors.push(`${entry.name}: 缺少 cues`);
  return errors;
}

/** 校验整份目录结构（不含 cue 时序，时序在 check-cues / verify-examples 中检查）。 */
export function lintCatalogue(catalogue) {
  const errors = [];
  if (!catalogue || catalogue.schemaVersion !== 1) errors.push("catalogue.schemaVersion 必须为 1");
  if (!Array.isArray(catalogue?.entries) || catalogue.entries.length === 0) {
    errors.push("catalogue.entries 必须是非空数组");
    return errors;
  }
  const seen = new Set();
  for (const entry of catalogue.entries) {
    for (const error of lintEntry(entry)) errors.push(error);
    if (seen.has(entry.name)) errors.push(`重复的预设名称：${entry.name}`);
    seen.add(entry.name);
  }
  return errors;
}
