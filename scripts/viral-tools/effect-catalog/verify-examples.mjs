#!/usr/bin/env node
/**
 * 特效目录完整性校验：
 * - 目录结构（schemaVersion、入口唯一性、关键帧、类别、字体角色）；
 * - cues.json 与每个预设的 cues 完全一致，且通过时序校验（越界、重叠、过短、过密、增益非法）；
 * - excluded.json / unverified.json 的条目不在可用目录中且原因非空；
 * - 编译后的 CSS 为每个预设生成对应 @keyframes。
 * CLI：node scripts/viral-tools/effect-catalog/verify-examples.mjs [--self-test]
 */
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { checkSoundCues } from "../check-cues.mjs";
import { lintCatalogue, renderCatalogueCss } from "./rules.mjs";
import { FONT_ROLES } from "./port-fonts.mjs";
import { readJsonFile } from "./port-catalog.mjs";

const here = dirname(fileURLToPath(import.meta.url));

function sameCues(a, b) {
  return JSON.stringify(a ?? []) === JSON.stringify(b ?? []);
}

function validateReasons(label, record, entriesByName, errors) {
  if (!record || typeof record !== "object" || Array.isArray(record)) {
    errors.push(`${label} 应为对象`);
    return 0;
  }
  const keys = Object.keys(record);
  for (const key of keys) {
    if (entriesByName.has(key)) errors.push(`${label} 中的 ${key} 仍在可用目录中`);
    if (typeof record[key] !== "string" || !record[key].trim()) errors.push(`${label}.${key} 缺少原因`);
  }
  return keys.length;
}

/** 用内存中的数据执行全部校验，便于测试构造坏样例。 */
export function validateCatalogueData({ catalogue, cues, excluded, unverified }) {
  const errors = [];
  errors.push(...lintCatalogue(catalogue));
  const entries = Array.isArray(catalogue?.entries) ? catalogue.entries : [];
  const entriesByName = new Map(entries.map((entry) => [entry.name, entry]));
  const cueNames = cues && typeof cues === "object" ? Object.keys(cues) : [];
  for (const entry of entries) {
    const cueRecord = cues?.[entry.name];
    if (!cueRecord) {
      errors.push(`cues.json 缺少 ${entry.name}`);
      continue;
    }
    if (!sameCues(cueRecord.cues, entry.cues)) errors.push(`cues.json 与 catalogue 不一致：${entry.name}`);
    const timing = checkSoundCues(entry.cues, { totalDuration: entry.duration, maxGap: 1.5 });
    for (const issue of timing) errors.push(`${entry.name} cue#${issue.cue}: ${issue.kind} - ${issue.message}`);
    if (!FONT_ROLES[entry.fontRole ?? "system"]) errors.push(`${entry.name}: 未知字体角色 ${entry.fontRole}`);
  }
  for (const name of cueNames) {
    if (!entriesByName.has(name)) errors.push(`cues.json 含有目录外预设：${name}`);
  }
  const excludedCount = validateReasons("excluded.json", excluded, entriesByName, errors);
  const unverifiedCount = validateReasons("unverified.json", unverified, entriesByName, errors);
  for (const key of Object.keys(excluded ?? {})) {
    if (unverified && key in unverified) errors.push(`同一条目同时出现在 excluded 与 unverified：${key}`);
  }
  try {
    const css = renderCatalogueCss(catalogue);
    for (const entry of entries) {
      if (!css.includes(`@keyframes vt-fx-${entry.name}`)) errors.push(`CSS 缺少 ${entry.name} 的 @keyframes`);
    }
  } catch (error) {
    errors.push(`CSS 编译失败：${error instanceof Error ? error.message : String(error)}`);
  }
  const cueTotal = entries.reduce((sum, entry) => sum + (entry.cues?.length ?? 0), 0);
  return {
    ok: errors.length === 0,
    errors,
    stats: { entries: entries.length, cues: cueTotal, excluded: excludedCount, unverified: unverifiedCount },
  };
}

export function verifyCatalogue({ baseDir = here } = {}) {
  return validateCatalogueData({
    catalogue: readJsonFile("catalogue.json", baseDir),
    cues: readJsonFile("cues.json", baseDir),
    excluded: readJsonFile("excluded.json", baseDir),
    unverified: readJsonFile("unverified.json", baseDir),
  });
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`verify-examples self-test failed: ${message}`);
  };
  const real = verifyCatalogue();
  assert(real.ok, `real catalogue should verify: ${real.errors.join("; ")}`);
  const broken = validateCatalogueData({
    catalogue: {
      schemaVersion: 1,
      entries: [
        {
          name: "Bad Name",
          label: "坏样例",
          category: "text",
          duration: 1,
          fontRole: "missing-role",
          keyframes: [{ offset: 0.5, opacity: 0 }],
          cues: [{ at: 3, cue: "", gain: 4 }],
        },
      ],
    },
    cues: {},
    excluded: { "Bad Name": "" },
    unverified: {},
  });
  assert(!broken.ok && broken.errors.length > 0, "bad fixture should fail verification");
  assert(broken.errors.some((error) => error.includes("Bad Name")), "bad fixture reports offending entry");
  return true;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else if (!args.length || args.includes("--check")) {
    const result = verifyCatalogue();
    if (result.ok) {
      console.log(
        `effect catalogue verified (${result.stats.entries} presets, ${result.stats.cues} cues, ${result.stats.excluded} excluded, ${result.stats.unverified} unverified)`,
      );
    } else {
      console.error(result.errors.join("\n"));
      process.exit(1);
    }
  } else {
    console.error(`unknown option: ${args.join(" ")}`);
    process.exit(2);
  }
}
