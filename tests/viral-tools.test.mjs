import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { execFileSync, spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");
const toolsDir = join(root, "scripts", "viral-tools");
const catalogDir = join(toolsDir, "effect-catalog");
const mapPath = join(
  root,
  "abilities",
  "plugins",
  "viral-topic-distill",
  "agent",
  "skills",
  "viral-topic-distill",
  "references",
  "tools-map.md",
);

const TOOL_FILES = [
  "tools/build-template-catalog.mjs",
  "tools/update_font_library.py",
  "tools/video/asr-faster-whisper/README.md",
  "tools/video/asr-faster-whisper/asr.py",
  "tools/video/capture-hyperframes-shaders.mjs",
  "tools/video/check-cues.ts",
  "tools/video/cue-curve.ts",
  "tools/video/hyperframes-cues.json",
  "tools/video/hyperframes-excluded.json",
  "tools/video/hyperframes-page-scripts.mjs",
  "tools/video/hyperframes-patches.mjs",
  "tools/video/hyperframes-rules.mjs",
  "tools/video/hyperframes-scripts.mjs",
  "tools/video/hyperframes-shaders.json",
  "tools/video/hyperframes-unverified.json",
  "tools/video/hyperframes-vendor/clipper-lib-6.4.2.min.js",
  "tools/video/hyperframes-vendor/d3-delaunay-6.0.4.min.js",
  "tools/video/hyperframes-vendor/d3-maps.entry.js",
  "tools/video/hyperframes-vendor/d3-maps.min.js",
  "tools/video/hyperframes-vendor/es-atlas-0.6.0-autonomous_regions.json",
  "tools/video/hyperframes-vendor/us-atlas-3.0.1-states-10m.json",
  "tools/video/hyperframes-vendor/world-atlas-2.0.2-countries-110m.json",
  "tools/video/ocr-rapidocr/README.md",
  "tools/video/ocr-rapidocr/ocr.py",
  "tools/video/port-fonts.d.mts",
  "tools/video/port-fonts.mjs",
  "tools/video/port-hyperframes.mjs",
  "tools/video/render-effects.ts",
  "tools/video/threads.py",
  "tools/video/tts-sherpa-kokoro/README.md",
  "tools/video/tts-sherpa-kokoro/tts.py",
  "tools/video/verify-examples.ts",
];

function runNode(script, args = [], options = {}) {
  return spawnSync(process.execPath, [script, ...args], { cwd: root, encoding: "utf8", ...options });
}

function importModule(relativePath) {
  return import(pathToFileURL(join(root, relativePath)).href);
}

test("tools-map.md lists all 32 tool files with one mapping row each", () => {
  const md = readFileSync(mapPath, "utf8");
  assert.equal(TOOL_FILES.length, 32);
  const rows = md
    .split("\n")
    .filter((line) => /^\|\s*`tools\//.test(line));
  assert.equal(rows.length, 32, "mapping table should have exactly 32 tool rows");
  for (const file of TOOL_FILES) {
    assert.ok(md.includes(`| \`${file}\` |`), `mapping row missing for ${file}`);
  }
});

test("every mapped target exists on disk; vendor rows are marked excluded-vendor", () => {
  const md = readFileSync(mapPath, "utf8");
  const rows = md
    .split("\n")
    .filter((line) => /^\|\s*`tools\//.test(line));
  let vendorRows = 0;
  for (const row of rows) {
    const cells = row.split("|").map((cell) => cell.trim());
    const source = cells[1];
    const target = cells[2];
    if (row.includes("excluded-vendor")) {
      vendorRows += 1;
      assert.ok(target.includes("excluded-vendor"), `vendor row should be marked excluded-vendor: ${source}`);
      continue;
    }
    const paths = [...target.matchAll(/`([^`]+)`/g)].map((match) => match[1]);
    assert.ok(paths.length > 0, `mapped row lacks a backticked target path: ${source}`);
    for (const path of paths) {
      assert.ok(existsSync(join(root, path)), `mapped target does not exist: ${path} (from ${source})`);
    }
  }
  assert.equal(vendorRows, 7, "the 7 vendor assets should be excluded");
});

test("thread-budget respects default limit, env override, cgroup quota and floor of 1", async () => {
  const budget = await importModule("scripts/viral-tools/thread-budget.mjs");
  assert.equal(budget.DEFAULT_THREAD_LIMIT, 4);
  assert.equal(budget.parseCgroupCpuMax("150000 100000"), 2);
  assert.equal(budget.parseCgroupCpuMax("max 100000"), null);
  assert.equal(budget.resolveThreadBudget({ env: {}, cpus: 16 }), 4);
  assert.equal(budget.resolveThreadBudget({ env: {}, cpus: 2 }), 2);
  assert.equal(budget.resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "10" }, cpus: 6 }), 6);
  assert.equal(budget.resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "2" }, cpus: 16 }), 2);
  assert.equal(budget.resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "-3" }, cpus: 16 }), 4);
  assert.equal(budget.resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "abc" }, cpus: 16 }), 4);
  assert.equal(budget.resolveThreadBudget({ env: {}, cpus: 8, cgroupText: "100000 100000" }), 1);
  assert.equal(budget.resolveThreadBudget({ env: { VIRAL_ASR_THREADS: "3" }, tool: "asr", cpus: 8 }), 3);
  assert.equal(budget.resolveThreadBudget({ env: {}, cpus: 0 }), 1);
  assert.equal(budget.resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "0" }, cpus: 16 }), 4);
  const run = runNode(join(toolsDir, "thread-budget.mjs"), ["--self-test"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /SELF-TEST OK/);
});

test("check-cues detects subtitle and sound cue timing problems and exposes a CLI", async () => {
  const cues = await importModule("scripts/viral-tools/check-cues.mjs");
  assert.deepEqual(
    cues.checkCueTiming([
      { start: 0, end: 2, text: "第一句" },
      { start: 2, end: 4, text: "第二句" },
    ]),
    [],
  );
  const issues = cues.checkCueTiming(
    [
      { start: 0, end: 0.2, text: "这是一句很长很长很长很长很长很长的字幕" },
      { start: 1, end: 30, text: "" },
    ],
    { maxGap: 0.3 },
  );
  const kinds = new Set(issues.map((issue) => issue.kind));
  for (const kind of ["too-short", "too-long", "fast-reading", "empty", "large-gap"]) {
    assert.ok(kinds.has(kind), `expected ${kind} issue`);
  }
  const overlap = cues.checkCueTiming([
    { start: 0, end: 2.5, text: "第一句" },
    { start: 2, end: 4, text: "第二句" },
  ]);
  assert.ok(overlap.some((issue) => issue.kind === "overlap"));
  const soundIssues = cues.checkSoundCues(
    [
      { at: 0.2, cue: "tick", gain: 0.3 },
      { at: 0.22, cue: "tick", gain: 0.3 },
      { at: 4, cue: "", gain: 2 },
    ],
    { totalDuration: 3 },
  );
  const soundKinds = new Set(soundIssues.map((issue) => issue.kind));
  assert.ok(soundKinds.has("overlap") || soundKinds.has("too-fast"), "dense cues flagged");
  assert.ok(soundKinds.has("out-of-range"));
  assert.ok(soundKinds.has("invalid"));
  assert.ok(soundKinds.has("empty"));
  const run = runNode(join(toolsDir, "check-cues.mjs"), ["--self-test"]);
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /SELF-TEST OK/);
  const cli = runNode(join(toolsDir, "check-cues.mjs"), [join(catalogDir, "cues.json")]);
  assert.equal(cli.status, 0, cli.stdout + cli.stderr);
  const parsed = JSON.parse(cli.stdout);
  assert.equal(parsed.ok, true);
});

test("update-font-library validates all four font roles against the editor source", () => {
  const check = runNode(join(toolsDir, "update-font-library.mjs"), ["--check"]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /font library roles up to date \(4 roles\)/);
  const printed = runNode(join(toolsDir, "update-font-library.mjs"), ["--print"]);
  assert.equal(printed.status, 0, printed.stderr);
  for (const role of ["system", "serif", "hand", "mono"]) {
    assert.ok(printed.stdout.includes(`\`${role}\``), `role ${role} missing from printout`);
  }
});

test("effect catalogue verifies, compiles deterministically and includes all presets", async () => {
  const verify = runNode(join(catalogDir, "verify-examples.mjs"), ["--check"]);
  assert.equal(verify.status, 0, verify.stdout + verify.stderr);
  assert.match(verify.stdout, /effect catalogue verified \(12 presets/);

  const { compileCatalogue, serializeCompiled } = await importModule("scripts/viral-tools/effect-catalog/port-catalog.mjs");
  const compiled = compileCatalogue();
  assert.equal(compiled.entries.length, 12);
  for (const entry of compiled.entries) {
    assert.ok(compiled.css.includes(`@keyframes vt-fx-${entry.name}`), `missing keyframes for ${entry.name}`);
    assert.ok(entry.fontStack.length > 0, `missing font stack for ${entry.name}`);
  }
  assert.equal(serializeCompiled(compiled), serializeCompiled(compileCatalogue()), "compilation should be deterministic");

  const catalogue = JSON.parse(readFileSync(join(catalogDir, "catalogue.json"), "utf8"));
  const names = catalogue.entries.map((entry) => entry.name);
  assert.equal(new Set(names).size, names.length, "preset names should be unique");
});

test("render-effect-sheet output is up to date and contains every preset", async () => {
  const check = runNode(join(catalogDir, "render-effect-sheet.mjs"), ["--check"]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /effect sheet up to date \(12 presets\)/);
  const html = readFileSync(join(catalogDir, "effect-sheet.html"), "utf8");
  const { renderEffectSheet } = await importModule("scripts/viral-tools/effect-catalog/render-effect-sheet.mjs");
  assert.equal(html, renderEffectSheet(), "generated sheet should match renderer output");
  const catalogue = JSON.parse(readFileSync(join(catalogDir, "catalogue.json"), "utf8"));
  for (const entry of catalogue.entries) {
    assert.ok(html.includes(`data-preset="${entry.name}"`), `sheet missing preset ${entry.name}`);
    assert.ok(html.includes(`vt-fx-${entry.name}`), `sheet missing animation class for ${entry.name}`);
  }
  assert.ok(html.includes("data-vt-fx-action=\"play\""), "sheet exposes playback controls");
});

test("capture-shaders fragments are up to date and cover all presets", () => {
  const check = runNode(join(catalogDir, "capture-shaders.mjs"), ["--check"]);
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.stdout, /shader fragments up to date \(12 effects\)/);
  const catalogue = JSON.parse(readFileSync(join(catalogDir, "catalogue.json"), "utf8"));
  const shaders = JSON.parse(readFileSync(join(catalogDir, "shaders.json"), "utf8"));
  assert.equal(shaders.effects.length, catalogue.entries.length);
  const names = new Set(shaders.effects.map((effect) => effect.name));
  for (const entry of catalogue.entries) {
    assert.ok(names.has(entry.name), `shader fragments missing ${entry.name}`);
    assert.ok(shaders.effects.find((effect) => effect.name === entry.name).fragment.includes("vec4"));
  }
});

test("port-fonts maps roles and CSS stacks consistently", async () => {
  const fonts = await importModule("scripts/viral-tools/effect-catalog/port-fonts.mjs");
  assert.equal(fonts.listFontRoles().length, 4);
  assert.ok(fonts.cssStackFor("serif").includes("Songti SC"));
  assert.ok(fonts.cssStackFor("hand").includes("Kaiti SC"));
  assert.equal(fonts.cssStackFor("mono"), "ui-monospace,Menlo,monospace");
  assert.ok(fonts.cssStackFor("missing"), "unknown role returns a safe stack");
  assert.equal(fonts.roleForFamily("Georgia, serif"), "serif");
  assert.equal(fonts.fallbackFor("hand"), "cursive");
  assert.ok(existsSync(join(catalogDir, "port-fonts.d.mts")));
  const compiled = runNode(join(catalogDir, "port-catalog.mjs"));
  assert.equal(compiled.status, 0, compiled.stderr);
  assert.match(compiled.stdout, /catalogue compiled ok \(12 presets/);
});

test("python media adapters expose JSONL self-tests (skipped when python3 is unavailable)", (t) => {
  const adapters = [
    ["scripts/viral-tools/media-adapters/asr/asr.py", "scripts/viral-tools/media-adapters/asr/README.md"],
    ["scripts/viral-tools/media-adapters/ocr/ocr.py", "scripts/viral-tools/media-adapters/ocr/README.md"],
    ["scripts/viral-tools/media-adapters/tts/tts.py", "scripts/viral-tools/media-adapters/tts/README.md"],
  ];
  for (const [script, readme] of adapters) {
    assert.ok(existsSync(join(root, script)), `missing adapter: ${script}`);
    assert.ok(existsSync(join(root, readme)), `missing adapter readme: ${readme}`);
    const run = spawnSync("python3", [script, "--self-test"], { cwd: root, encoding: "utf8" });
    if (run.error && run.error.code === "ENOENT") {
      t.skip("python3 is not available");
      return;
    }
    assert.equal(run.status, 0, `${script} self-test failed: ${run.stderr}`);
    assert.match(run.stdout, /SELF-TEST OK/);
  }
  const missingRequests = [
    ["scripts/viral-tools/media-adapters/asr/asr.py", '{"action":"transcribe","audio":"missing.wav"}\n'],
    ["scripts/viral-tools/media-adapters/ocr/ocr.py", '{"action":"read","image":"missing.png"}\n'],
    ["scripts/viral-tools/media-adapters/tts/tts.py", '{"action":"speak","text":"hello"}\n'],
  ];
  for (const [script, input] of missingRequests) {
    const missing = spawnSync("python3", [script], {
      cwd: root,
      encoding: "utf8",
      env: { ...process.env, VIRAL_FORCE_MISSING_DEPS: "1" },
      input,
    });
    if (!missing.error) {
      assert.equal(missing.status, 2, `${script}: missing dependency should exit with code 2 (stderr: ${missing.stderr})`);
      assert.ok(missing.stderr.trim().length > 0, `${script}: missing dependency should print a readable error`);
    }
  }
});

test("font library reference markdown matches the generator output", () => {
  const generated = execFileSync(process.execPath, [join(root, "scripts/viral-tools/update-font-library.mjs"), "--print"], { encoding: "utf8" });
  const doc = readFileSync(join(root, "abilities/plugins/viral-topic-distill/agent/skills/viral-topic-distill/references/font-library.md"), "utf8");
  assert.equal(doc, generated);
});

test("port-catalog --check validates determinism and saved output drift", () => {
  const script = join(catalogDir, "port-catalog.mjs");
  const ok = spawnSync(process.execPath, [script, "--check"], { cwd: root, encoding: "utf8" });
  assert.equal(ok.status, 0, ok.stderr);
  assert.match(ok.stdout, /catalogue up to date \(12 presets/);
  const dir = mkdtempSync(join(tmpdir(), "viral-catalog-"));
  try {
    const target = join(dir, "compiled.json");
    const missing = spawnSync(process.execPath, [script, "--check", "--out", target], { cwd: root, encoding: "utf8" });
    assert.equal(missing.status, 1, "missing output must fail --check");
    const built = spawnSync(process.execPath, [script, "--out", target], { cwd: root, encoding: "utf8" });
    assert.equal(built.status, 0, built.stderr);
    const matched = spawnSync(process.execPath, [script, "--check", "--out", target], { cwd: root, encoding: "utf8" });
    assert.equal(matched.status, 0, matched.stderr);
    writeFileSync(target, "{}\n");
    const drifted = spawnSync(process.execPath, [script, "--check", "--out", target], { cwd: root, encoding: "utf8" });
    assert.equal(drifted.status, 1, "stale output must fail --check");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test("verify-examples --check passes and rejects unknown options", () => {
  const script = join(catalogDir, "verify-examples.mjs");
  const checked = spawnSync(process.execPath, [script, "--check"], { cwd: root, encoding: "utf8" });
  assert.equal(checked.status, 0, checked.stderr);
  assert.match(checked.stdout, /effect catalogue verified/);
  const unknown = spawnSync(process.execPath, [script, "--bogus"], { cwd: root, encoding: "utf8" });
  assert.equal(unknown.status, 2, "unknown options must be rejected");
});
