#!/usr/bin/env node
/**
 * 改编自 Popost skills/popost/tools/build-template-catalog.mjs：
 * 把 viral-topic-distill 的内置模板目录（src/reference/templates.generated.ts）生成让 Agent 好读的
 * 单文件目录 references/template-catalog.md，按平台与分类分组、列出中英名称与「适用场景」。
 * 确定性输出；`--check` 在目录过期时退出 1。
 *
 *   node scripts/build-viral-template-catalog.mjs [--check]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..", "abilities", "plugins", "viral-topic-distill");
const sourcePath = join(root, "src", "reference", "templates.generated.ts");
const targetPath = join(root, "agent", "skills", "viral-topic-distill", "references", "template-catalog.md");

const PLATFORM_LABEL = { xiaohongshu: "小红书", tiktok: "TikTok", instagram: "Instagram", generic: "通用结构" };

export function readCatalog(sourceText) {
  const start = sourceText.indexOf("= [");
  const end = sourceText.lastIndexOf("];");
  if (start < 0 || end < 0) throw new Error("模板目录源文件格式不符合预期：找不到导出的数组");
  return JSON.parse(sourceText.slice(start + 2, end + 1));
}

export function renderCatalog(templates) {
  const lines = [
    "# 模板目录（Popost 社区模板 + 通用结构）",
    "",
    `共 ${templates.length} 套：${["xiaohongshu", "tiktok", "instagram", "generic"].map((p) => `${PLATFORM_LABEL[p]} ${templates.filter((t) => t.platform === p).length}`).join(" · ")}。`,
    "优先按主题与版式初选 1–3 套，再把 `id` 传给 `viral_remake_plan` 的 `templateId`；完整规范在工作台「模板库 → 查看完整模板规范」。",
    "（本文件由 `node scripts/build-viral-template-catalog.mjs` 生成，请勿手改。）",
  ];
  for (const platform of ["xiaohongshu", "tiktok", "instagram", "generic"]) {
    const items = templates.filter((t) => t.platform === platform);
    if (!items.length) continue;
    lines.push("", `## ${PLATFORM_LABEL[platform]} (${items.length})`, "");
    for (const t of items) {
      const zh = t.name ?? t.id;
      const en = t.nameEn ?? t.id;
      const when = (t.useWhen ?? t.summary ?? "").replace(/\s+/g, " ").trim();
      lines.push(`- \`${t.id}\` — ${zh}${en && en !== zh ? ` / ${en}` : ""}${when ? `：${when}` : ""}`);
    }
  }
  return `${lines.join("\n")}\n`;
}

const check = process.argv.includes("--check");
const templates = readCatalog(readFileSync(sourcePath, "utf8"));
const next = renderCatalog(templates);
if (check) {
  let current = "";
  try {
    current = readFileSync(targetPath, "utf8");
  } catch {
    /* missing => stale */
  }
  if (current !== next) {
    console.error("references/template-catalog.md 已过期，请运行 node scripts/build-viral-template-catalog.mjs");
    process.exit(1);
  }
  console.log(`template catalog up to date (${templates.length} templates)`);
} else {
  writeFileSync(targetPath, next, "utf8");
  console.log(`wrote ${targetPath} (${templates.length} templates)`);
}
