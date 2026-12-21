#!/usr/bin/env node
/**
 * 字库角色清单维护与校验工具。
 * 角色表与图文画布编辑器的字体映射保持一致；--check 校验编辑器源码是否覆盖全部角色与字体栈，
 * --print 输出可复现的 Markdown 清单，--self-test 运行内置断言。
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
export const repoRoot = join(here, "..", "..");
export const EDITOR_SOURCE = join(
  repoRoot,
  "abilities",
  "plugins",
  "viral-topic-distill",
  "src",
  "features",
  "workbench",
  "components",
  "carousel-editor.tsx",
);

export const FONT_ROLES = Object.freeze([
  Object.freeze({
    id: "system",
    label: "黑体 / 系统",
    stack: "'PingFang SC','Microsoft YaHei',system-ui,sans-serif",
    fallback: "sans-serif",
    scripts: Object.freeze(["Hans", "Latn"]),
    usage: "标题、正文与统计数字的默认字体",
  }),
  Object.freeze({
    id: "serif",
    label: "宋体 / 衬线",
    stack: "Georgia,'Songti SC','Noto Serif SC',serif",
    fallback: "serif",
    scripts: Object.freeze(["Hans", "Latn"]),
    usage: "观点、杂志与故事类版式的标题",
  }),
  Object.freeze({
    id: "hand",
    label: "楷体 / 手写",
    stack: "'Kaiti SC','STKaiti',cursive",
    fallback: "cursive",
    scripts: Object.freeze(["Hans", "Latn"]),
    usage: "手账、笔记与对话摘录",
  }),
  Object.freeze({
    id: "mono",
    label: "等宽",
    stack: "ui-monospace,Menlo,monospace",
    fallback: "monospace",
    scripts: Object.freeze(["Latn"]),
    usage: "编号、数据与代码风格文案",
  }),
]);

function normalize(value) {
  return String(value).replace(/\s+/g, "").replace(/["']/g, '"');
}

/** 校验编辑器源码中每个字体角色的下拉选项与 CSS 栈都已存在。 */
export function checkRoleCoverage(sourceText, roles = FONT_ROLES) {
  const normalized = normalize(sourceText);
  const issues = [];
  for (const role of roles) {
    if (!normalized.includes(`value="${role.id}"`) && !normalized.includes(`value=='${role.id}'`)) {
      issues.push(`role option missing: ${role.id}`);
    }
    if (!normalized.includes(normalize(role.stack))) {
      issues.push(`font stack missing: ${role.id}`);
    }
  }
  return issues;
}

export function renderFontLibraryMarkdown(roles = FONT_ROLES) {
  const lines = [
    "# 字库角色清单",
    "",
    `共 ${roles.length} 个角色；角色值与图文画布编辑器中的字体下拉一一对应。`,
    "本文件内容由 `node scripts/viral-tools/update-font-library.mjs --print` 生成，可复现。",
    "",
    "| 角色 | 显示名 | CSS 字体栈 | 回退 | 字符集 | 适用场景 |",
    "| --- | --- | --- | --- | --- | --- |",
  ];
  for (const role of roles) {
    lines.push(
      `| \`${role.id}\` | ${role.label} | \`${role.stack}\` | \`${role.fallback}\` | ${role.scripts.join(" / ")} | ${role.usage} |`,
    );
  }
  lines.push("");
  return lines.join("\n");
}

export function verifyFontLibrary({ sourcePath = EDITOR_SOURCE, roles = FONT_ROLES } = {}) {
  const source = readFileSync(sourcePath, "utf8");
  const issues = checkRoleCoverage(source, roles);
  const ids = new Set();
  for (const role of roles) {
    if (ids.has(role.id)) issues.push(`duplicate role: ${role.id}`);
    ids.add(role.id);
    if (!role.stack || !role.fallback) issues.push(`incomplete role: ${role.id}`);
  }
  return { ok: issues.length === 0, issues, roles: roles.length };
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`update-font-library self-test failed: ${message}`);
  };
  const issues = checkRoleCoverage(
    'if (value === "serif") return "Georgia,\'Songti SC\',\'Noto Serif SC\',serif"; <option value="serif">',
    [FONT_ROLES[1]],
  );
  assert(issues.length === 0, "matching role should pass");
  const missing = checkRoleCoverage("<div></div>", [FONT_ROLES[0]]);
  assert(missing.length === 2, "missing option and stack should both be reported");
  const md = renderFontLibraryMarkdown();
  assert(md.includes("| `system` |") && md.includes("`mono`"), "markdown lists roles");
  return true;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else if (args.includes("--print")) {
    process.stdout.write(renderFontLibraryMarkdown());
  } else {
    const result = verifyFontLibrary();
    if (result.ok) {
      console.log(`font library roles up to date (${result.roles} roles)`);
    } else {
      console.error(result.issues.join("\n"));
      process.exit(1);
    }
  }
}
