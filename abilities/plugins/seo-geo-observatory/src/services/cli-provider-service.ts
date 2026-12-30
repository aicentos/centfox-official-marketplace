import type { PluginContext } from "@astravia-org/plugin-sdk";
import type { CliToolStatus, PerformanceObservatorySlice } from "../domain/observatory-types";

/**
 * Executables this plugin runs directly through `ctx.command.run`.
 * Every command here must also be declared in `plugin.json#commands`.
 * CLIs are installed by the user; this plugin only probes and runs them.
 */
const CLI_PROBES: ReadonlyArray<{ command: CliToolStatus["command"]; args: string[] }> = [
  { command: "lighthouse", args: ["--version"] },
  { command: "gcloud", args: ["--version"] },
  { command: "curl", args: ["--version"] },
];

function firstLine(text: string | undefined): string | undefined {
  const line = (text ?? "").trim().split(/\r?\n/)[0]?.trim();
  return line ? line.slice(0, 120) : undefined;
}

async function probeCli(
  ctx: PluginContext,
  command: CliToolStatus["command"],
  args: string[],
  checkedAt: string,
): Promise<CliToolStatus> {
  if (!ctx.permissions.has("agent.command.run")) {
    return {
      command,
      available: false,
      reason: "disabled",
      detail: "agent.command.run permission not granted",
      checkedAt,
    };
  }
  try {
    const res = await ctx.command.run(command, args, { timeoutMs: 8_000 });
    if (res.exitCode === 0) {
      return { command, available: true, version: firstLine(res.stdout || res.stderr) ?? "available", checkedAt };
    }
    return {
      command,
      available: false,
      reason: "error",
      detail: (res.stderr || res.stdout || `exit ${res.exitCode}`).trim().slice(0, 160),
      checkedAt,
    };
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    const isNotFound = /ENOENT|not found|spawn/i.test(msg);
    const isDisabled = /disabled|denied|permission|not allowed/i.test(msg);
    return {
      command,
      available: false,
      reason: isDisabled ? "disabled" : isNotFound ? "not-installed" : "error",
      detail: msg.slice(0, 160),
      checkedAt,
    };
  }
}

/** Probe installed CLI tools via `ctx.command.run`; nothing is installed automatically. */
export async function listCliStatuses(ctx: PluginContext): Promise<CliToolStatus[]> {
  const checkedAt = new Date().toISOString();
  return Promise.all(CLI_PROBES.map(({ command, args }) => probeCli(ctx, command, args, checkedAt)));
}

export async function runLocalLighthouseAudit(
  ctx: PluginContext,
  targetUrl: string,
  strategy: "mobile" | "desktop" = "mobile",
): Promise<PerformanceObservatorySlice> {
  const fetchedAt = new Date().toISOString();
  const args = [
    targetUrl,
    "--output=json",
    "--quiet",
    "--chrome-flags=--headless=new --no-sandbox",
    "--only-categories=performance,seo,accessibility,best-practices",
    ...(strategy === "desktop" ? ["--preset=desktop"] : []),
  ];

  if (!ctx.permissions.has("agent.command.run")) {
    return { fetchedAt, targetUrl, strategy, error: "Missing agent.command.run permission" };
  }

  let res: { exitCode: number | null; stdout: string; stderr: string };
  try {
    res = await ctx.command.run("lighthouse", args, { timeoutMs: 90_000 });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    return { fetchedAt, targetUrl, strategy, error: `Local lighthouse could not start: ${msg.slice(0, 200)}` };
  }

  if (res.exitCode !== 0 || !res.stdout.trim()) {
    return {
      fetchedAt,
      targetUrl,
      strategy,
      error: `Local lighthouse failed (exit ${res.exitCode}): ${res.stderr.trim().slice(0, 200)}`,
    };
  }

  try {
    const json = JSON.parse(res.stdout) as {
      categories?: Record<string, { score?: number }>;
      audits?: Record<string, { numericValue?: number }>;
    };
    return {
      fetchedAt,
      targetUrl,
      strategy,
      lighthouse: {
        performance: Math.round((json.categories?.performance?.score ?? 0) * 100),
        seo: Math.round((json.categories?.seo?.score ?? 0) * 100),
        accessibility: Math.round((json.categories?.accessibility?.score ?? 0) * 100),
        bestPractices: Math.round((json.categories?.["best-practices"]?.score ?? 0) * 100),
        lcpMs: json.audits?.["largest-contentful-paint"]?.numericValue,
        cls: json.audits?.["cumulative-layout-shift"]?.numericValue,
        tbtMs: json.audits?.["total-blocking-time"]?.numericValue,
        fcpMs: json.audits?.["first-contentful-paint"]?.numericValue,
        source: "lighthouse-cli",
      },
    };
  } catch (error) {
    return {
      fetchedAt,
      targetUrl,
      strategy,
      error: `Failed to parse Lighthouse JSON: ${error instanceof Error ? error.message : String(error)}`,
    };
  }
}
