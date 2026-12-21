#!/usr/bin/env node
/**
 * 从特效目录生成 CSS 动画参数片段（shaders 描述 JSON），供预览页与外部导出复用。
 * 不依赖 GPU / 浏览器：每个预设按其类别与关键帧生成一段确定性的描述与着色器风格伪代码片段。
 * CLI：node scripts/viral-tools/effect-catalog/capture-shaders.mjs [--out path] [--check] [--self-test]
 */
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));

function numberLiteral(value) {
  return Number(value).toFixed(3);
}

function fragmentFor(entry) {
  const duration = numberLiteral(entry.duration);
  const last = entry.keyframes[entry.keyframes.length - 1];
  const first = entry.keyframes[0];
  if (entry.category === "image") {
    return [
      "vec4 vt_fx_image(vec2 uv, float t) {",
      `  float push = clamp(t / ${duration}, 0.0, 1.0);`,
      "  vec2 drifted = (uv - 0.5) / mix(1.0, 1.12, push) + 0.5;",
      "  return texture(u_image, drifted);",
      "}",
    ].join("\n");
  }
  if (entry.category === "layout") {
    return [
      "vec4 vt_fx_layout(vec2 uv, float t) {",
      `  float reveal = clamp(t / ${duration}, 0.0, 1.0);`,
      "  vec4 color = texture(u_image, uv);",
      "  color.a *= smoothstep(0.0, reveal, uv.x);",
      "  return color;",
      "}",
    ].join("\n");
  }
  const startOpacity = numberLiteral(first.opacity ?? 0);
  const endOpacity = numberLiteral(last.opacity ?? 1);
  return [
    "vec4 vt_fx_overlay(vec2 uv, float t) {",
    `  float progress = clamp(t / ${duration}, 0.0, 1.0);`,
    `  float alpha = mix(${startOpacity}, ${endOpacity}, progress);`,
    "  float sweep = mix(uv.y * 0.05, 0.0, progress);",
    "  return vec4(u_tint.rgb, alpha * (1.0 - sweep));",
    "}",
  ].join("\n");
}

/** 根据目录生成 shaders 片段集合。 */
export function buildShaderFragments(catalogue) {
  const entries = Array.isArray(catalogue?.entries) ? catalogue.entries : [];
  return {
    schemaVersion: 1,
    source: "catalogue.json",
    effects: entries.map((entry) => ({
      name: entry.name,
      category: entry.category,
      duration: entry.duration,
      easing: entry.easing ?? "ease-out",
      keyframes: entry.keyframes.length,
      fragment: fragmentFor(entry),
    })),
  };
}

export function serializeShaderFragments(catalogue) {
  return `${JSON.stringify(buildShaderFragments(catalogue), null, 2)}\n`;
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`capture-shaders self-test failed: ${message}`);
  };
  const sample = {
    entries: [
      { name: "alpha", category: "text", duration: 1.5, keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }] },
      { name: "beta", category: "image", duration: 2, keyframes: [{ offset: 0, scale: 1 }, { offset: 1, scale: 1.1 }] },
    ],
  };
  const out = buildShaderFragments(sample);
  assert(out.effects.length === 2, "one fragment per entry");
  assert(out.effects[0].fragment.includes("vt_fx_overlay"), "text uses overlay fragment");
  assert(out.effects[1].fragment.includes("vt_fx_image"), "image uses image fragment");
  assert(serializeShaderFragments(sample) === serializeShaderFragments(sample), "deterministic");
  return true;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const catalogue = JSON.parse(readFileSync(join(here, "catalogue.json"), "utf8"));
  const outIndex = args.indexOf("--out");
  const outPath = outIndex >= 0 && args[outIndex + 1] ? args[outIndex + 1] : join(here, "shaders.json");
  const rendered = serializeShaderFragments(catalogue);
  if (args.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else if (args.includes("--check")) {
    if (!existsSync(outPath)) {
      console.error(`missing shader fragment file: ${outPath}`);
      process.exit(1);
    }
    const current = readFileSync(outPath, "utf8");
    if (current !== rendered) {
      console.error("shaders.json is out of date; run capture-shaders.mjs to regenerate");
      process.exit(1);
    }
    console.log(`shader fragments up to date (${buildShaderFragments(catalogue).effects.length} effects)`);
  } else {
    writeFileSync(outPath, rendered);
    console.log(`shader fragments written -> ${outPath}`);
  }
}
