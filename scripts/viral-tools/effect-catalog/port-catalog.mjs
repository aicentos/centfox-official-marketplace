#!/usr/bin/env node
/**
 * 特效目录编译工具：读取 catalogue.json / cues.json / excluded.json / unverified.json，
 * 合并 cue、解析字体栈与关键帧 CSS，输出确定性的编译结果。
 * CLI：node scripts/viral-tools/effect-catalog/port-catalog.mjs [--print] [--check] [--self-test]
 */
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { lintCatalogue, renderCatalogueCss } from "./rules.mjs";
import { applyPatchesToCss, collectEntryPatches, patchSheetCss } from "./patches.mjs";
import { cssStackFor } from "./port-fonts.mjs";

const here = dirname(fileURLToPath(import.meta.url));

export function readJsonFile(name, baseDir = here) {
  return JSON.parse(readFileSync(join(baseDir, name), "utf8"));
}

/** 编译目录：返回可直接供预览页与校验脚本使用的对象。 */
export function compileCatalogue({ baseDir = here } = {}) {
  const catalogue = readJsonFile("catalogue.json", baseDir);
  const cues = readJsonFile("cues.json", baseDir);
  const excluded = readJsonFile("excluded.json", baseDir);
  const unverified = readJsonFile("unverified.json", baseDir);
  const errors = lintCatalogue(catalogue);
  if (errors.length) throw new Error(`catalogue invalid:\n${errors.join("\n")}`);
  const entries = catalogue.entries.map((entry) => {
    const cueRecord = cues[entry.name];
    if (!cueRecord) throw new Error(`cues.json 缺少预设：${entry.name}`);
    return {
      name: entry.name,
      label: entry.label,
      category: entry.category,
      duration: entry.duration,
      easing: entry.easing ?? "ease-out",
      fontRole: entry.fontRole ?? "system",
      fontStack: cssStackFor(entry.fontRole ?? "system"),
      description: entry.description ?? "",
      keyframes: entry.keyframes,
      cues: cueRecord.cues,
      css: renderCatalogueCss({ entries: [entry] }).trim(),
      patches: collectEntryPatches({ entries: [entry] })[entry.name] ?? "",
    };
  });
  const baseCss = applyPatchesToCss(renderCatalogueCss(catalogue), catalogue);
  return {
    schemaVersion: 1,
    name: catalogue.name,
    description: catalogue.description ?? "",
    entries,
    excluded,
    unverified,
    css: `${baseCss}\n${patchSheetCss()}\n`,
  };
}

export function serializeCompiled(compiled) {
  return `${JSON.stringify(compiled, null, 2)}\n`;
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`port-catalog self-test failed: ${message}`);
  };
  const compiled = compileCatalogue();
  assert(compiled.entries.length >= 12, "catalogue has at least 12 presets");
  assert(compiled.entries.every((entry) => entry.fontStack && entry.css.includes("@keyframes")), "entries carry css and font stack");
  assert(serializeCompiled(compiled) === serializeCompiled(compileCatalogue()), "compilation is deterministic");
  assert(compiled.css.includes("prefers-reduced-motion"), "sheet css includes reduced-motion patch");
  return true;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else if (args.includes("--check")) {
    const compiled = compileCatalogue();
    const serialized = serializeCompiled(compiled);
    if (serializeCompiled(compileCatalogue()) !== serialized) {
      console.error("catalogue compilation is not deterministic");
      process.exit(1);
    }
    const outIndex = args.indexOf("--out");
    if (outIndex >= 0 && args[outIndex + 1]) {
      const target = args[outIndex + 1];
      let current = "";
      try {
        current = readFileSync(target, "utf8");
      } catch {
        console.error(`catalogue output missing: ${target} (run port-catalog.mjs --out ${target})`);
        process.exit(1);
      }
      if (current !== serialized) {
        console.error(`catalogue output is outdated: ${target}`);
        process.exit(1);
      }
      console.log(`catalogue up to date (${compiled.entries.length} presets, ${compiled.css.length} css bytes) -> ${target}`);
    } else {
      console.log(`catalogue up to date (${compiled.entries.length} presets, ${compiled.css.length} css bytes)`);
    }
  } else {
    const compiled = compileCatalogue();
    const outIndex = args.indexOf("--out");
    if (outIndex >= 0 && args[outIndex + 1]) {
      writeFileSync(args[outIndex + 1], serializeCompiled(compiled));
      console.log(`compiled ${compiled.entries.length} presets -> ${args[outIndex + 1]}`);
    } else if (args.includes("--print")) {
      process.stdout.write(serializeCompiled(compiled));
    } else {
      console.log(`catalogue compiled ok (${compiled.entries.length} presets, ${compiled.css.length} css bytes)`);
    }
  }
}
