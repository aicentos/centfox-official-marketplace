#!/usr/bin/env node
/**
 * 离线预览页生成器：把特效目录渲染为单文件 HTML（内联 CSS/JS，无外部依赖），
 * 输出确定性内容；`--check` 校验已生成的 effect-sheet.html 是否最新。
 * CLI：node scripts/viral-tools/effect-catalog/render-effect-sheet.mjs [--out path] [--check] [--self-test]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { compileCatalogue, readJsonFile } from "./port-catalog.mjs";
import { buildPreviewRuntime, buildSheetHeadScript, escapeHtml } from "./scripts.mjs";
import { INLINE_FOOTER_SCRIPT, INLINE_NOSCRIPT_NOTE } from "./page-scripts.mjs";

const here = dirname(fileURLToPath(import.meta.url));

const BASE_CSS = `
:root { color-scheme: dark; --vt-bg: #14161e; --vt-panel: #1e2029; --vt-line: #2f3340; --vt-ink: #dde1ec; --vt-muted: #9aa1b2; --vt-accent: #7c8cff; }
* { box-sizing: border-box; }
body { margin: 0; background: var(--vt-bg); color: var(--vt-ink); font: 14px/1.5 system-ui, -apple-system, "PingFang SC", "Microsoft YaHei", sans-serif; }
.vt-fx-sheet { max-width: 1120px; margin: 0 auto; padding: 24px; }
.vt-fx-header { display: flex; flex-wrap: wrap; align-items: center; gap: 12px; margin-bottom: 20px; }
.vt-fx-header h1 { margin: 0; font-size: 20px; }
.vt-fx-header p { margin: 0; color: var(--vt-muted); flex: 1 1 260px; }
.vt-fx-actions { display: flex; gap: 8px; }
.vt-fx-actions button { border: 0; border-radius: 8px; padding: 7px 12px; background: var(--vt-panel); color: var(--vt-ink); cursor: pointer; font: inherit; }
.vt-fx-actions button:hover { background: #2a2e3d; }
.vt-fx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 16px; }
.vt-fx-card { border-radius: 12px; background: var(--vt-panel); padding: 14px; display: flex; flex-direction: column; gap: 10px; }
.vt-fx-card h2 { margin: 0; font-size: 14px; }
.vt-fx-card p { margin: 0; font-size: 12px; color: var(--vt-muted); }
.vt-fx-stage { height: 120px; border-radius: 10px; background: #161821; overflow: hidden; display: grid; place-items: center; }
.vt-fx-chip { padding: 10px 14px; border-radius: 10px; background: #2a2f44; color: #fff; font-weight: 700; font-size: 16px; max-width: 86%; text-align: center; }
.vt-fx-meta { display: flex; justify-content: space-between; gap: 8px; font-size: 11px; color: var(--vt-muted); }
.vt-fx-tag { border-radius: 999px; padding: 1px 8px; background: #262a38; }
`;

function renderCard(entry) {
  const cues = entry.cues.map((cue) => `${cue.at}s ${cue.cue}`).join(" · ");
  return [
    `      <article class="vt-fx-card" data-preset="${escapeHtml(entry.name)}" data-category="${escapeHtml(entry.category)}">`,
    `        <div class="vt-fx-stage"><div class="vt-fx-chip vt-fx-${escapeHtml(entry.name)}" data-vt-fx-anim style="font-family: ${escapeHtml(entry.fontStack)}">${escapeHtml(entry.label)}</div></div>`,
    `        <h2>${escapeHtml(entry.label)} <span class="vt-fx-tag">${escapeHtml(entry.name)}</span></h2>`,
    `        <p>${escapeHtml(entry.description ?? "")}</p>`,
    `        <div class="vt-fx-meta"><span>${escapeHtml(entry.category)}</span><span>${entry.duration}s</span></div>`,
    `        <div class="vt-fx-meta"><span>${escapeHtml(cues)}</span><span>${escapeHtml(entry.fontRole)}</span></div>`,
    "      </article>",
  ].join("\n");
}

/** 渲染完整预览页 HTML（确定性，无时间戳）。 */
export function renderEffectSheet({ baseDir = here } = {}) {
  const catalogue = readJsonFile("catalogue.json", baseDir);
  const compiled = compileCatalogue({ baseDir });
  const cards = compiled.entries.map(renderCard).join("\n");
  return [
    "<!doctype html>",
    '<html lang="zh-CN">',
    "<head>",
    '  <meta charset="utf-8">',
    '  <meta name="viewport" content="width=device-width, initial-scale=1">',
    `  <title>${escapeHtml(catalogue.name)} · 特效预览</title>`,
    `  <script>${buildSheetHeadScript()}</script>`,
    "  <style>",
    BASE_CSS,
    compiled.css,
    "  </style>",
    "</head>",
    '<body data-vt-fx-sheet="true">',
    '  <div class="vt-fx-sheet">',
    '    <header class="vt-fx-header">',
    "      <h1>特效预设预览</h1>",
    `      <p>共 ${compiled.entries.length} 个预设：纯 CSS 关键帧驱动，可离线打开；支持播放、暂停与重播。</p>`,
    '      <div class="vt-fx-actions">',
    '        <button type="button" data-vt-fx-action="play">播放</button>',
    '        <button type="button" data-vt-fx-action="pause">暂停</button>',
    '        <button type="button" data-vt-fx-action="restart">重播</button>',
    "      </div>",
    "    </header>",
    '    <main class="vt-fx-grid">',
    cards,
    "    </main>",
    "  </div>",
    `  ${INLINE_NOSCRIPT_NOTE}`,
    `  <script>${INLINE_FOOTER_SCRIPT}</script>`,
    `  <script>${buildPreviewRuntime()}</script>`,
    "</body>",
    "</html>",
    "",
  ].join("\n");
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`render-effect-sheet self-test failed: ${message}`);
  };
  const html = renderEffectSheet();
  assert(html.startsWith("<!doctype html>"), "html document start");
  assert(html === renderEffectSheet(), "rendering is deterministic");
  return true;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const outIndex = args.indexOf("--out");
  const outPath = outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : join(here, "effect-sheet.html");
  if (args.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else {
    const html = renderEffectSheet();
    if (args.includes("--check")) {
      if (!existsSync(outPath)) {
        console.error(`missing effect sheet: ${outPath}`);
        process.exit(1);
      }
      if (readFileSync(outPath, "utf8") !== html) {
        console.error("effect-sheet.html is out of date; run render-effect-sheet.mjs to regenerate");
        process.exit(1);
      }
      const count = (html.match(/data-preset="/g) ?? []).length;
      console.log(`effect sheet up to date (${count} presets)`);
    } else {
      writeFileSync(outPath, html);
      const count = (html.match(/data-preset="/g) ?? []).length;
      console.log(`effect sheet written -> ${outPath} (${count} presets)`);
    }
  }
}
