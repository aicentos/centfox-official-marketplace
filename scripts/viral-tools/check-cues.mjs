#!/usr/bin/env node
/**
 * 字幕 / 音效 cue 时序校验工具。
 * 提供两组纯函数：
 * - checkCueTiming(segments, options)：字幕/镜头时间轴（重叠、过短、过长、语速过快、空文本、过大空档）；
 * - checkSoundCues(cues, options)：点状/短音效 cue（重叠、过短、过长、间隔过密、空档、越界、增益非法）。
 * CLI：node scripts/viral-tools/check-cues.mjs <file.json> [--self-test]
 */
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const SUBTITLE_DEFAULTS = Object.freeze({
  minDuration: 1,
  maxDuration: 12,
  maxCharsPerSecond: 9,
  maxGap: 0,
});

export const SOUND_CUE_DEFAULTS = Object.freeze({
  minDuration: 0.05,
  maxDuration: 3,
  defaultCueDuration: 0.12,
  minGap: 0.04,
  maxGap: 0,
});

export function spokenLength(text) {
  const cjk = (String(text ?? "").match(/[\u4e00-\u9fff]/g) ?? []).length;
  const latin = (String(text ?? "").replace(/[\u4e00-\u9fff]/g, " ").match(/[A-Za-z0-9']+/g) ?? []).length;
  return cjk + latin * 2;
}

/** 校验字幕/台词时间轴。返回 issue 数组，空数组表示通过。 */
export function checkCueTiming(segments, options = {}) {
  const limits = { ...SUBTITLE_DEFAULTS, ...options };
  const issues = [];
  let previousEnd = null;
  (Array.isArray(segments) ? segments : []).forEach((cue, index) => {
    const start = Number(cue?.start);
    const end = Number(cue?.end);
    const label = index + 1;
    if (!Number.isFinite(start) || !Number.isFinite(end)) {
      issues.push({ cue: label, kind: "invalid", message: `第 ${label} 条缺少合法的起止时间` });
      previousEnd = previousEnd ?? 0;
      return;
    }
    const duration = end - start;
    if (duration <= 0) issues.push({ cue: label, kind: "too-short", message: `第 ${label} 条时长为 ${duration.toFixed(2)}s` });
    else if (duration < limits.minDuration) issues.push({ cue: label, kind: "too-short", message: `第 ${label} 条仅 ${duration.toFixed(2)}s（建议 ≥ ${limits.minDuration}s）` });
    if (duration > limits.maxDuration) issues.push({ cue: label, kind: "too-long", message: `第 ${label} 条停留 ${duration.toFixed(2)}s（建议 ≤ ${limits.maxDuration}s）` });
    const text = String(cue?.text ?? "");
    if (!text.trim()) {
      issues.push({ cue: label, kind: "empty", message: `第 ${label} 条没有文字` });
    } else if (duration > 0) {
      const cps = spokenLength(text) / duration;
      if (cps > limits.maxCharsPerSecond) {
        issues.push({
          cue: label,
          kind: "fast-reading",
          message: `第 ${label} 条语速约 ${cps.toFixed(1)} 字/秒（建议 ≤ ${limits.maxCharsPerSecond}）`,
        });
      }
    }
    if (previousEnd !== null) {
      if (start < previousEnd - 0.001) {
        issues.push({ cue: label, kind: "overlap", message: `第 ${label} 条与上一条重叠 ${(previousEnd - start).toFixed(2)}s` });
      } else if (limits.maxGap > 0 && start - previousEnd > limits.maxGap) {
        issues.push({ cue: label, kind: "large-gap", message: `第 ${label} 条前有 ${(start - previousEnd).toFixed(2)}s 空档` });
      }
    }
    previousEnd = Math.max(previousEnd ?? end, end);
  });
  return issues;
}

/** 校验音效 cue 列表（at/cue/gain 可选 duration）。 */
export function checkSoundCues(cues, options = {}) {
  const limits = { ...SOUND_CUE_DEFAULTS, ...options };
  const totalDuration = Number.isFinite(options.totalDuration) ? options.totalDuration : Infinity;
  const issues = [];
  const list = Array.isArray(cues) ? cues : [];
  let previousEnd = null;
  let previousAt = null;
  list.forEach((cue, index) => {
    const label = index + 1;
    const at = Number(cue?.at);
    const cueName = String(cue?.cue ?? "").trim();
    const gain = cue?.gain === undefined ? 1 : Number(cue?.gain);
    const duration = cue?.duration === undefined ? limits.defaultCueDuration : Number(cue?.duration);
    if (!Number.isFinite(at) || at < 0) {
      issues.push({ cue: label, kind: "invalid", message: `第 ${label} 个 cue 的时间非法` });
      return;
    }
    if (!cueName) issues.push({ cue: label, kind: "empty", message: `第 ${label} 个 cue 缺少名称` });
    if (!Number.isFinite(gain) || gain < 0 || gain > 1) {
      issues.push({ cue: label, kind: "invalid", message: `第 ${label} 个 cue 的增益应在 0–1 之间` });
    }
    if (at > totalDuration + 1e-6) {
      issues.push({ cue: label, kind: "out-of-range", message: `第 ${label} 个 cue 超出总时长 ${totalDuration}s` });
    }
    if (!Number.isFinite(duration) || duration <= 0) issues.push({ cue: label, kind: "too-short", message: `第 ${label} 个 cue 时长非法` });
    else if (duration < limits.minDuration) issues.push({ cue: label, kind: "too-short", message: `第 ${label} 个 cue 仅 ${duration.toFixed(2)}s（建议 ≥ ${limits.minDuration}s）` });
    if (duration > limits.maxDuration) issues.push({ cue: label, kind: "too-long", message: `第 ${label} 个 cue 长 ${duration.toFixed(2)}s（建议 ≤ ${limits.maxDuration}s）` });
    if (previousAt !== null && at - previousAt < limits.minGap) {
      issues.push({ cue: label, kind: "too-fast", message: `第 ${label} 个 cue 与上一个仅隔 ${(at - previousAt).toFixed(2)}s（建议 ≥ ${limits.minGap}s）` });
    }
    if (previousEnd !== null) {
      if (at < previousEnd - 1e-6) {
        issues.push({ cue: label, kind: "overlap", message: `第 ${label} 个 cue 与上一个重叠 ${(previousEnd - at).toFixed(2)}s` });
      } else if (limits.maxGap > 0 && at - previousEnd > limits.maxGap) {
        issues.push({ cue: label, kind: "large-gap", message: `第 ${label} 个 cue 前有 ${(at - previousEnd).toFixed(2)}s 空档` });
      }
    }
    previousEnd = Math.max(previousEnd ?? at + duration, at + duration);
    previousAt = Math.max(previousAt ?? at, at);
  });
  return issues;
}

export function summarizeIssues(issues) {
  const byKind = {};
  for (const issue of issues) byKind[issue.kind] = (byKind[issue.kind] ?? 0) + 1;
  return { count: issues.length, byKind };
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`check-cues self-test failed: ${message}`);
  };
  const ok = checkCueTiming([
    { start: 0, end: 2, text: "第一句字幕" },
    { start: 2, end: 4, text: "第二句字幕" },
  ]);
  assert(ok.length === 0, "valid timeline should pass");
  const overlap = checkCueTiming([
    { start: 0, end: 2.5, text: "第一句" },
    { start: 2, end: 4, text: "第二句" },
  ]);
  assert(overlap.some((i) => i.kind === "overlap"), "overlap detected");
  const shortFastEmpty = checkCueTiming([
    { start: 0, end: 0.2, text: "很长很长很长很长很长很长很长很长很长的字幕" },
    { start: 1, end: 30, text: "" },
  ], { maxGap: 0.3 });
  assert(shortFastEmpty.some((i) => i.kind === "too-short"), "short detected");
  assert(shortFastEmpty.some((i) => i.kind === "fast-reading"), "fast reading detected");
  assert(shortFastEmpty.some((i) => i.kind === "empty"), "empty text detected");
  assert(shortFastEmpty.some((i) => i.kind === "too-long"), "too long detected");
  assert(shortFastEmpty.some((i) => i.kind === "large-gap"), "large gap detected");
  const soundErrors = checkSoundCues([
    { at: 0.5, cue: "whoosh", gain: 0.4, duration: 0.3 },
    { at: 0.55, cue: "tick", gain: 0.4, duration: 0.3 },
    { at: 3.4, cue: "pop", gain: 2 },
  ], { totalDuration: 3, maxGap: 1 });
  assert(soundErrors.some((i) => i.kind === "overlap"), "cue overlap detected");
  assert(soundErrors.some((i) => i.kind === "out-of-range"), "out of range detected");
  assert(soundErrors.some((i) => i.kind === "invalid"), "invalid gain detected");
  assert(checkSoundCues([{ at: 0.1, cue: "tick", gain: 0.3, duration: 0.2 }]).length === 0, "valid sound cue passes");
  return true;
}

function readCueGroups(file) {
  const parsed = JSON.parse(readFileSync(file, "utf8"));
  if (Array.isArray(parsed)) return [{ name: "cues", cues: parsed }];
  if (Array.isArray(parsed?.cues)) return [{ name: "cues", cues: parsed.cues }];
  if (Array.isArray(parsed?.segments)) return [{ name: "segments", cues: parsed.segments }];
  if (Array.isArray(parsed?.entries)) return parsed.entries.map((entry) => ({ name: entry.name ?? "entry", cues: entry.cues ?? [] }));
  if (parsed && typeof parsed === "object") {
    const pairs = Object.entries(parsed);
    if (pairs.length && pairs.every(([, value]) => value && typeof value === "object" && Array.isArray(value.cues))) {
      return pairs.map(([name, value]) => ({ name, cues: value.cues }));
    }
  }
  throw new Error("输入应为 cue 数组，或包含 cues / segments / entries 的 JSON 对象");
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  if (args.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else {
    const file = args.find((arg) => !arg.startsWith("--"));
    if (!file) {
      console.error("usage: node scripts/viral-tools/check-cues.mjs <file.json> | --self-test");
      process.exit(2);
    }
    try {
      const groups = readCueGroups(file);
      const issues = [];
      for (const group of groups) {
        const isSound = group.cues.some((item) => item && typeof item === "object" && "at" in item);
        const found = isSound ? checkSoundCues(group.cues) : checkCueTiming(group.cues);
        for (const issue of found) issues.push({ ...issue, scope: group.name });
      }
      console.log(JSON.stringify({ ok: issues.length === 0, issues, summary: summarizeIssues(issues) }, null, 2));
      process.exit(issues.length === 0 ? 0 : 1);
    } catch (error) {
      console.error(String(error instanceof Error ? error.message : error));
      process.exit(2);
    }
  }
}
