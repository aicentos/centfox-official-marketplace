#!/usr/bin/env node
/**
 * 线程预算：按 CPU 可用核数、容器 CPU 配额与环境变量计算可用线程数。
 * - 默认上限 4；
 * - 环境变量 VIRAL_<TOOL>_THREADS 或 VIRAL_TOOL_THREADS 可指定正整数，
 *   但结果不会超过当前进程被允许使用的处理器数；
 * - 不依赖第三方库，纯函数导出便于测试。
 */
import { readFileSync } from "node:fs";
import os from "node:os";
import { fileURLToPath } from "node:url";

export const DEFAULT_THREAD_LIMIT = 4;
export const ENV_KEYS = Object.freeze(["VIRAL_TOOL_THREADS"]);

/** 解析 cgroup v2 cpu.max 文本：`<quota> <period>` 或 `max <period>`，返回向上取整的核数上限。 */
export function parseCgroupCpuMax(text) {
  if (typeof text !== "string") return null;
  const [quota, period] = text.trim().split(/\s+/);
  if (!quota || quota === "max") return null;
  const q = Number(quota);
  const p = Number(period);
  if (!Number.isFinite(q) || !Number.isFinite(p) || q <= 0 || p <= 0) return null;
  return Math.max(1, Math.ceil(q / p));
}

function hostCpuCount() {
  if (typeof os.availableParallelism === "function") return os.availableParallelism();
  return typeof os.cpus === "function" ? os.cpus().length : 1;
}

/** 当前进程被允许使用的处理器数量（核数与容器配额取较小值，至少为 1）。 */
export function allowedProcessors({ cpus = hostCpuCount(), cgroupText = null } = {}) {
  let count = Math.max(1, Math.floor(Number(cpus) || 1));
  const quota = parseCgroupCpuMax(cgroupText);
  if (quota !== null) count = Math.min(count, quota);
  return Math.max(1, count);
}

/**
 * 计算线程预算。
 * @param {{ env?: Record<string, string | undefined>, tool?: string | null, cpus?: number, cgroupText?: string | null, defaultLimit?: number }} [options]
 */
export function resolveThreadBudget({
  env = process.env,
  tool = null,
  cpus = hostCpuCount(),
  cgroupText = null,
  defaultLimit = DEFAULT_THREAD_LIMIT,
} = {}) {
  const limit = Math.max(1, Math.floor(Number(defaultLimit) || DEFAULT_THREAD_LIMIT));
  const allowed = allowedProcessors({ cpus, cgroupText });
  const keys = [];
  if (tool) keys.push(`VIRAL_${String(tool).toUpperCase().replace(/[^A-Z0-9]+/g, "_")}_THREADS`);
  keys.push(...ENV_KEYS);
  for (const key of keys) {
    const raw = String(env?.[key] ?? "").trim();
    if (!/^\d+$/.test(raw)) continue;
    const wanted = Number(raw);
    if (wanted > 0) return Math.max(1, Math.min(wanted, allowed));
  }
  return Math.max(1, Math.min(limit, allowed));
}

export function selfTest() {
  const assert = (condition, message) => {
    if (!condition) throw new Error(`thread-budget self-test failed: ${message}`);
  };
  assert(DEFAULT_THREAD_LIMIT === 4, "default limit should be 4");
  assert(parseCgroupCpuMax("150000 100000") === 2, "quota 1.5 cores rounds up to 2");
  assert(parseCgroupCpuMax("max 100000") === null, "unlimited cgroup is ignored");
  assert(parseCgroupCpuMax("bad") === null, "malformed cgroup is ignored");
  assert(resolveThreadBudget({ env: {}, cpus: 16 }) === 4, "no env uses default limit 4");
  assert(resolveThreadBudget({ env: {}, cpus: 2 }) === 2, "cannot exceed allowed processors");
  assert(resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "10" }, cpus: 6 }) === 6, "env is capped by quota");
  assert(resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "3" }, cpus: 16 }) === 3, "env can lower the budget");
  assert(resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "0" }, cpus: 16 }) === 4, "zero env is ignored");
  assert(resolveThreadBudget({ env: { VIRAL_TOOL_THREADS: "abc" }, cpus: 16 }) === 4, "invalid env is ignored");
  assert(resolveThreadBudget({ env: {}, cpus: 8, cgroupText: "100000 100000" }) === 1, "cgroup limit of 1 core wins");
  assert(resolveThreadBudget({ env: { VIRAL_ASR_THREADS: "2" }, tool: "asr", cpus: 8 }) === 2, "tool-specific env wins");
  assert(resolveThreadBudget({ env: {}, cpus: 0 }) === 1, "never returns less than 1");
  return true;
}

function readCgroupQuota() {
  try {
    return readFileSync("/sys/fs/cgroup/cpu.max", "utf8");
  } catch {
    return null;
  }
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  if (process.argv.includes("--self-test")) {
    selfTest();
    console.log("SELF-TEST OK");
  } else {
    console.log(resolveThreadBudget({ cgroupText: readCgroupQuota() }));
  }
}
