import type { PluginNotifyOptions } from "@astravia-org/plugin-sdk";
import { pickActiveProfile, parseConfigureList, type AliyunProfileInfo } from "../domain/connection";
import { ALIYUN_BIN } from "../domain/constants";

export type PluginNotify = (options: PluginNotifyOptions) => void;

export interface AliyunCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

export type AliyunCommandRunner = (
  file: string,
  args: string[],
  options?: { timeoutMs?: number },
) => Promise<AliyunCommandResult>;

export interface AliyunRuntimeContext {
  command: {
    run: AliyunCommandRunner;
  };
}

export type AliyunErrorKind =
  | "not-installed"
  | "permission-denied"
  | "command-disabled"
  | "timeout"
  | "invalid-json"
  | "api-error"
  | "nonzero";

export interface AliyunCommandError {
  kind: AliyunErrorKind;
  /** Sanitized, truncated human-readable cause. Never contains credential material. */
  message: string;
  /** Locale catalog key with an actionable next step. */
  hintKey: string;
  /** Sanitized command line for diagnostics. */
  command: string;
  exitCode?: number | null;
}

export type AliyunRunResult =
  | { ok: true; stdout: string; stderr: string; exitCode: number | null }
  | { ok: false; stdout: string; stderr: string; exitCode: number | null; error: AliyunCommandError };

export type AliyunJsonResult<T> =
  | { ok: true; data: T; stdout: string }
  | { ok: false; error: AliyunCommandError };

export interface AliyunConnection {
  installed: boolean;
  configured: boolean;
  version: string | null;
  profile: string | null;
  region: string | null;
  profiles: AliyunProfileInfo[];
  checkedAt: number;
  error?: AliyunCommandError;
}

export interface AliyunRunOptions {
  timeoutMs?: number;
}

export interface AliyunRuntime {
  run(args: string[], options?: AliyunRunOptions): Promise<AliyunRunResult>;
  runJson<T = unknown>(args: string[], options?: AliyunRunOptions): Promise<AliyunJsonResult<T>>;
  getConnection(force?: boolean): Promise<AliyunConnection>;
  invalidateConnection(): void;
}

export const DEFAULT_COMMAND_TIMEOUT_MS = 20_000;

const SECRET_KEY_PATTERN =
  "(?:access[_-]?key(?:[_-]?(?:id|secret))?|accessKey(?:Id|Secret)?|secret[_-]?key|secretKey|security[_-]?token|securityToken|sts[_-]?token|stsToken|session[_-]?token|sessionToken|access[_-]?token|accessToken|refresh[_-]?token|refreshToken|authorization|password|passwd|token)";

/** Redacts Alibaba Cloud credentials and generic token-shaped values. */
export function sanitizeText(input: string): string {
  if (!input) return "";
  let output = input;
  output = output.replace(/LTAI[0-9A-Za-z]{4,}/gu, "LTAI***");
  output = output.replace(/\bSTS\.[A-Za-z0-9._-]{6,}/gu, "STS.***");
  output = output.replace(/\b(Bearer)\s+[A-Za-z0-9._~+/=-]{8,}/giu, "$1 ***");
  output = output.replace(/\b(ExponentialBackoff|Signature)\s*[:=]\s*[^\s,;]+/giu, "$1=***");
  output = output.replace(
    new RegExp(`("${SECRET_KEY_PATTERN}"\\s*:\\s*)"[^"]*"`, "giu"),
    '$1"***"',
  );
  output = output.replace(
    new RegExp(`\\b(${SECRET_KEY_PATTERN})(\\s*[:=]\\s*)["']?[^\\s"',;}\\]]+`, "giu"),
    (_match, key: string, separator: string) => `${key}${separator}***`,
  );
  return output;
}

export function truncateText(input: string, maxLength = 1200): string {
  if (input.length <= maxLength) return input;
  return `${input.slice(0, Math.max(0, maxLength - 1))}…`;
}

function quoteArg(arg: string): string {
  return /[\s"'\\]/u.test(arg) ? `"${arg.replace(/"/gu, '\\"')}"` : arg;
}

/** Builds a display-only, sanitized command line. */
export function commandLine(args: readonly string[], maxLength = 260): string {
  const joined = `${ALIYUN_BIN} ${args.map(quoteArg).join(" ")}`;
  return truncateText(sanitizeText(joined).replace(/\s+/gu, " ").trim(), maxLength);
}

function errorMessage(thrown: unknown): string {
  if (thrown instanceof Error) return thrown.message;
  if (typeof thrown === "string") return thrown;
  try {
    return JSON.stringify(thrown);
  } catch {
    return String(thrown);
  }
}

function withCommand(base: Omit<AliyunCommandError, "command">, args: readonly string[]): AliyunCommandError {
  return { ...base, message: truncateText(sanitizeText(base.message), 1600), command: commandLine(args) };
}

const NOT_INSTALLED_PATTERN = /(ENOENT|not found|no such file|command[^.\n]{0,60}not (?:installed|found)|not installed|未安装|找不到)/iu;
const PERMISSION_PATTERN = /(permission|not authorized|unauthori[sz]ed|forbidden|access ?denied|NoPermission|Forbidden\.|InvalidAccessKeyId|没有权限|无权限|未授权)/iu;
const COMMAND_DISABLED_PATTERN =
  /((?:command|executable|命令)[^.\n]{0,80}(?:not allowed|not enabled|disabled|not declared|not permitted|blocked|未启用|未声明|不允许|未开放)|(?:not enabled|disabled|not allowed|not declared)[^.\n]{0,60}(?:command|executable|命令))/iu;
const TIMEOUT_PATTERN = /(timed?\s?out|timeout|ETIMEDOUT|killed after|超时)/iu;

/** Classifies a rejected `command.run` call. */
export function classifyThrownError(thrown: unknown, args: readonly string[]): AliyunCommandError {
  const raw = errorMessage(thrown);
  const message = raw || "Command failed";
  if (NOT_INSTALLED_PATTERN.test(message)) {
    return withCommand({ kind: "not-installed", message, hintKey: "error.notInstalled.hint", exitCode: null }, args);
  }
  if (COMMAND_DISABLED_PATTERN.test(message)) {
    return withCommand({ kind: "command-disabled", message, hintKey: "error.commandDisabled.hint", exitCode: null }, args);
  }
  if (PERMISSION_PATTERN.test(message)) {
    return withCommand({ kind: "permission-denied", message, hintKey: "error.permissionDenied.hint", exitCode: null }, args);
  }
  if (TIMEOUT_PATTERN.test(message)) {
    return withCommand({ kind: "timeout", message, hintKey: "error.timeout.hint", exitCode: null }, args);
  }
  return withCommand({ kind: "nonzero", message, hintKey: "error.nonzero.hint", exitCode: null }, args);
}

/** Classifies a non-zero CLI exit from its stderr/stdout text. */
export function classifyExit(
  input: { stdout: string; stderr: string; exitCode: number | null },
  args: readonly string[],
): AliyunCommandError {
  const text = [input.stderr, input.stdout].filter((part) => part.trim()).join("\n").trim();
  const message = text || `aliyun exited with code ${input.exitCode ?? "unknown"}`;
  if (PERMISSION_PATTERN.test(message)) {
    return withCommand({ kind: "permission-denied", message, hintKey: "error.permissionDenied.hint", exitCode: input.exitCode }, args);
  }
  if (NOT_INSTALLED_PATTERN.test(message)) {
    return withCommand({ kind: "not-installed", message, hintKey: "error.notInstalled.hint", exitCode: input.exitCode }, args);
  }
  if (TIMEOUT_PATTERN.test(message)) {
    return withCommand({ kind: "timeout", message, hintKey: "error.timeout.hint", exitCode: input.exitCode }, args);
  }
  return withCommand({ kind: "nonzero", message, hintKey: "error.nonzero.hint", exitCode: input.exitCode }, args);
}

/** Builds an error for an API payload that reports `Success: false`. */
export function apiError(message: string, args: readonly string[]): AliyunCommandError {
  return withCommand(
    { kind: "api-error", message: message || "The API reported a failure.", hintKey: "error.api.hint", exitCode: 0 },
    args,
  );
}

/** Parses JSON from CLI stdout, tolerating banner lines before the payload. */
export function parseJsonOutput<T = unknown>(stdout: string): T {
  const text = stdout.trim();
  if (!text) throw new Error("The command returned empty output.");
  try {
    return JSON.parse(text) as T;
  } catch {
    const objectStart = text.indexOf("{");
    const arrayStart = text.indexOf("[");
    const candidates = [objectStart, arrayStart].filter((index) => index >= 0);
    if (candidates.length === 0) throw new Error("The command output is not JSON.");
    const start = Math.min(...candidates);
    const end = Math.max(text.lastIndexOf("}"), text.lastIndexOf("]"));
    if (end <= start) throw new Error("The command output is not JSON.");
    return JSON.parse(text.slice(start, end + 1)) as T;
  }
}

function parseVersion(raw: string): string | null {
  const match = /(\d+\.\d+\.\d+(?:[-+.\w]*)?)/u.exec(raw);
  if (match) return match[1];
  const firstLine = raw.trim().split(/\r?\n/u)[0]?.trim();
  return firstLine ? firstLine.slice(0, 48) : null;
}

export function createAliyunRuntime(ctx: AliyunRuntimeContext): AliyunRuntime {
  let cachedConnection: AliyunConnection | null = null;
  let pendingConnection: Promise<AliyunConnection> | null = null;

  async function run(args: string[], options: AliyunRunOptions = {}): Promise<AliyunRunResult> {
    const timeoutMs = options.timeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
    let result: AliyunCommandResult;
    try {
      result = await ctx.command.run(ALIYUN_BIN, args, { timeoutMs });
    } catch (thrown) {
      const error = classifyThrownError(thrown, args);
      return { ok: false, stdout: "", stderr: error.message, exitCode: null, error };
    }
    const stdout = sanitizeText(result.stdout ?? "");
    const stderr = sanitizeText(result.stderr ?? "");
    if (result.exitCode === 0) {
      return { ok: true, stdout, stderr, exitCode: 0 };
    }
    const error = classifyExit({ stdout, stderr, exitCode: result.exitCode }, args);
    return { ok: false, stdout, stderr, exitCode: result.exitCode, error };
  }

  async function runJson<T = unknown>(args: string[], options: AliyunRunOptions = {}): Promise<AliyunJsonResult<T>> {
    const result = await run(args, options);
    if (!result.ok) return { ok: false, error: result.error };
    try {
      return { ok: true, data: parseJsonOutput<T>(result.stdout), stdout: result.stdout };
    } catch (error) {
      const detail = error instanceof Error ? error.message : "Could not parse JSON output.";
      return {
        ok: false,
        error: withCommand(
          {
            kind: "invalid-json",
            message: `${detail} Output: ${truncateText(result.stdout.trim(), 240)}`,
            hintKey: "error.invalidJson.hint",
            exitCode: result.exitCode,
          },
          args,
        ),
      };
    }
  }

  async function probeConnection(): Promise<AliyunConnection> {
    const checkedAt = Date.now();
    let versionResult = await run(["version"], { timeoutMs: 8000 });
    let version: string | null = null;
    if (versionResult.ok) {
      version = parseVersion(versionResult.stdout || versionResult.stderr);
    } else {
      // Some CLI builds only answer `--version`.
      const altResult = await run(["--version"], { timeoutMs: 8000 });
      if (!altResult.ok) {
        return {
          installed: false,
          configured: false,
          version: null,
          profile: null,
          region: null,
          profiles: [],
          checkedAt,
          error: altResult.error,
        };
      }
      version = parseVersion(altResult.stdout || altResult.stderr);
    }

    const configResult = await run(["configure", "list"], { timeoutMs: 10_000 });
    if (!configResult.ok) {
      // `configure list` prints a credential column on stdout; never surface that output
      // (even redacted) through connection.error. Keep only stderr / exit code.
      const stderr = configResult.stderr.trim();
      const message = stderr || `aliyun configure list failed with exit code ${configResult.exitCode ?? "unknown"}.`;
      return {
        installed: true,
        configured: false,
        version,
        profile: null,
        region: null,
        profiles: [],
        checkedAt,
        error: {
          kind: configResult.error.kind,
          message: truncateText(sanitizeText(message), 400),
          hintKey: configResult.error.hintKey,
          command: configResult.error.command,
          exitCode: configResult.exitCode,
        },
      };
    }
    const output = [configResult.stdout, configResult.stderr].filter((part) => part.trim()).join("\n");
    const { profiles } = parseConfigureList(output);
    const active = pickActiveProfile(profiles);
    return {
      installed: true,
      configured: Boolean(active?.valid),
      version,
      profile: active?.profile ?? null,
      region: active?.region ?? null,
      profiles,
      checkedAt,
    };
  }

  function getConnection(force = false): Promise<AliyunConnection> {
    if (force) {
      cachedConnection = null;
      pendingConnection = null;
    }
    if (cachedConnection) return Promise.resolve(cachedConnection);
    if (!pendingConnection) {
      pendingConnection = probeConnection()
        .then((connection) => {
          cachedConnection = connection;
          pendingConnection = null;
          return connection;
        })
        .catch((error: unknown) => {
          pendingConnection = null;
          const args = ["version"];
          const classified = classifyThrownError(error, args);
          const fallback: AliyunConnection = {
            installed: false,
            configured: false,
            version: null,
            profile: null,
            region: null,
            profiles: [],
            checkedAt: Date.now(),
            error: classified,
          };
          cachedConnection = fallback;
          return fallback;
        });
    }
    return pendingConnection;
  }

  function invalidateConnection(): void {
    cachedConnection = null;
    pendingConnection = null;
  }

  return { run, runJson, getConnection, invalidateConnection };
}
