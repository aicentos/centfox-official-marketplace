import type { PluginNotifyOptions } from "@astravia-org/plugin-sdk";
import { pickActiveProfile, parseConfigureList, type AliyunProfileInfo } from "../domain/connection";
import { ALIYUN_BIN, DEFAULT_REGION, USER_AGENT } from "../domain/constants";

export type PluginNotify = (options: PluginNotifyOptions) => void;

export interface AliyunCommandResult {
  stdout: string;
  stderr: string;
  exitCode: number | null;
}

export interface AliyunCommandRunOptions {
  timeoutMs?: number;
  env?: Record<string, string>;
}

export type AliyunCommandRunner = (
  file: string,
  args: string[],
  options?: AliyunCommandRunOptions,
) => Promise<AliyunCommandResult>;

export interface AliyunSpawnExit {
  exitCode: number | null;
  signal: string | null;
}

export interface AliyunSpawnStatus {
  running: boolean;
  pid: number;
  port?: number;
  exit?: AliyunSpawnExit;
  recentOutput: string;
}

export interface AliyunSpawnHandle {
  spawnId: string;
  pid: number;
  port?: number;
  stop(): Promise<void>;
  status(): Promise<AliyunSpawnStatus>;
  onExit(listener: (exit: AliyunSpawnExit) => void): { dispose(): void };
}

export interface AliyunSpawnOptions {
  cwd?: string;
  env?: Record<string, string>;
  allocatePort?: boolean;
}

export type AliyunStorageChange =
  | { type: "write"; path: string; data: string; encoding: "utf8" | "base64" }
  | { type: "remove"; path: string };

export interface AliyunStorageStore {
  readFile(path: string, encoding: "utf8" | "base64"): Promise<string | null>;
  writeFile(path: string, data: string, encoding: "utf8" | "base64"): Promise<unknown>;
  commit?(changes: readonly AliyunStorageChange[]): Promise<unknown>;
}

export interface AliyunUiBridge {
  openExternal(url: string): Promise<void>;
}

export interface AliyunPermissionApi {
  has(permission: string): boolean;
}

export interface AliyunRuntimeContext {
  command: {
    run: AliyunCommandRunner;
    spawn?: (
      file: string,
      args?: string[],
      options?: AliyunSpawnOptions,
    ) => Promise<AliyunSpawnHandle>;
  };
  storage?: AliyunStorageStore;
  ui?: AliyunUiBridge;
  permissions?: AliyunPermissionApi;
  /** Test-only timing overrides for the browser authorization flow. */
  oauthOptions?: {
    timeoutMs?: number;
    pollIntervalMs?: number;
    logoutDelayMs?: number;
  };
}

export type AliyunErrorKind =
  | "not-installed"
  | "permission-denied"
  | "command-disabled"
  | "timeout"
  | "invalid-json"
  | "api-error"
  | "nonzero"
  | "invalid-input"
  | "cli-version"
  | "oauth-timeout"
  | "oauth-unauthorized"
  | "oauth-port"
  | "oauth-cancelled"
  | "oauth-login-failed"
  | "storage-unavailable";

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

export type AliyunSessionMode = "oauth" | "cli-profile";
export type AliyunOAuthSiteType = "CN" | "INTL";

/** Non-sensitive session metadata safe to show in the UI or persist in plugin storage. */
export interface AliyunSessionInfo {
  mode: AliyunSessionMode;
  profile: string;
  region: string;
  accountId: string | null;
  identityType: string | null;
  siteType: AliyunOAuthSiteType | null;
  lastLoginAt: number | null;
}

export interface AliyunConnection {
  installed: boolean;
  configured: boolean;
  version: string | null;
  profile: string | null;
  region: string | null;
  profiles: AliyunProfileInfo[];
  checkedAt: number;
  session?: AliyunSessionInfo | null;
  error?: AliyunCommandError;
}

export interface AliyunRunOptions {
  timeoutMs?: number;
}

export interface AliyunCliLoginInput {
  profile: string;
  region?: string;
}

export interface AliyunOAuthLoginInput {
  profile: string;
  region: string;
  siteType: AliyunOAuthSiteType;
  locale: "en" | "zh";
  onAuthorizationUrl?: (url: string) => void;
}

export interface AliyunOAuthLoginSession {
  promise: Promise<AliyunLoginResult>;
  cancel(): Promise<void>;
  reopenAuthorizationUrl(): Promise<boolean>;
  /** Opens the Alibaba Cloud logout page, waits briefly, then reopens the same authorization URL. */
  reopenWithAccountSwitch(): Promise<boolean>;
  /** Alias for reopenWithAccountSwitch(). */
  switchAccount(): Promise<boolean>;
  getAuthorizationUrl(): string | null;
}

export type AliyunLoginResult =
  | { ok: true; session: AliyunSessionInfo }
  | { ok: false; error: AliyunCommandError };

export interface AliyunRuntime {
  run(args: string[], options?: AliyunRunOptions): Promise<AliyunRunResult>;
  runJson<T = unknown>(args: string[], options?: AliyunRunOptions): Promise<AliyunJsonResult<T>>;
  getConnection(force?: boolean): Promise<AliyunConnection>;
  invalidateConnection(): void;
  getSession(): AliyunSessionInfo | null;
  loginOAuth(input: AliyunOAuthLoginInput): AliyunOAuthLoginSession;
  loginCliProfile(input: AliyunCliLoginInput): Promise<AliyunLoginResult>;
  restoreSession(): Promise<AliyunSessionInfo | null>;
  logout(): Promise<void>;
  missingPermissions(): string[];
}

export const DEFAULT_COMMAND_TIMEOUT_MS = 20_000;
export const OAUTH_TIMEOUT_MS = 5 * 60_000;
export const OAUTH_POLL_INTERVAL_MS = 800;
export const OAUTH_MIN_CLI_VERSION = "3.3.0";
export const ALIYUN_LOGOUT_URL = "https://signin.aliyun.com/logout";
export const OAUTH_SWITCH_LOGOUT_DELAY_MS = 1200;
export const SESSION_STORAGE_PATH = "session.json";
export const REQUIRED_RUNTIME_PERMISSIONS = [
  "agent.command.run",
  "agent.command.spawn",
  "shell.openExternal",
  "storage.read",
  "storage.write",
] as const;

const PROFILE_NAME_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;

const SECRET_KEY_PATTERN =
  "(?:access[_-]?key(?:[_-]?(?:id|secret))?|accessKey(?:Id|Secret)?|secret[_-]?key|secretKey|security[_-]?token|securityToken|sts[_-]?token|stsToken|session[_-]?token|sessionToken|access[_-]?token|accessToken|refresh[_-]?token|refreshToken|authorization|password|passwd|token)";

/**
 * Removes ANSI colour/control escape sequences, including the literal bracket forms
 * some CLI builds emit after escape stripping (e.g. `[1;31m`, `[0m`).
 */
export function stripAnsi(input: string): string {
  if (!input) return "";
  return input
    .replace(/\u001B\][^\u0007\u001B]*(?:\u0007|\u001B\\)/gu, "")
    .replace(/\u001B\[[0-9;?]*[ -/]*[@-~]/gu, "")
    .replace(/\u001B[@-Z\\-_]/gu, "")
    .replace(/\[(?:\d{1,3}(?:;\d{1,3})*)?[mK]/gu, "");
}

/** Redacts Alibaba Cloud credentials and generic token-shaped values. */
export function sanitizeText(input: string): string {
  if (!input) return "";
  let output = stripAnsi(input);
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
const OAUTH_UNAUTHORIZED_PATTERN =
  /(official[- ]cli|允许访问的身份|allowed identit|not (?:allowed|authorized) to (?:use|authorize|login)|unauthori[sz]ed|access ?denied|forbidden|NoPermission|无权限|未授权|没有权限)/iu;
const OAUTH_PORT_PATTERN =
  /(12345|12346|12347|12348|12349|EADDRINUSE|address already in use|port[^.\n]{0,40}(?:in use|occupied|unavailable)|端口[^。\n]{0,20}占用)/iu;
const OAUTH_PHONE_PATTERN =
  /(mobile|phone number|phone login|sms|verification code|verify code|手机号|手机号码|短信|验证码)[^.\n]{0,80}(failed|failure|invalid|incorrect|denied|rejected|expired|失败|错误|无效|过期|拒绝)/iu;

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

/** True when the detected Aliyun CLI version supports browser OAuth login (>= 3.3.0). */
export function cliSupportsOAuth(version: string | null | undefined): boolean {
  if (!version) return false;
  const match = /^(\d+)\.(\d+)\.(\d+)/u.exec(version.trim());
  if (!match) return false;
  const [major, minor, patch] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const [minMajor, minMinor, minPatch] = OAUTH_MIN_CLI_VERSION.split(".").map(Number);
  if (major !== minMajor) return major > minMajor;
  if (minor !== minMinor) return minor > minMinor;
  return patch >= minPatch;
}

function hasProfileArg(args: readonly string[]): boolean {
  return args.some((arg) => arg === "--profile" || arg.startsWith("--profile="));
}

function parseStoredSession(raw: string): AliyunSessionInfo | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const record = parsed as Record<string, unknown>;
  const profile = typeof record.profile === "string" ? record.profile.trim() : "";
  const region = typeof record.region === "string" && record.region.trim() ? record.region.trim() : DEFAULT_REGION;
  if (!profile) return null;
  const mode: AliyunSessionMode = record.mode === "cli-profile" ? "cli-profile" : "oauth";
  const siteType = record.siteType === "INTL" ? "INTL" : record.siteType === "CN" ? "CN" : null;
  const accountId = typeof record.accountId === "string" && record.accountId.trim() ? record.accountId.trim() : null;
  const identityType = typeof record.identityType === "string" && record.identityType.trim() ? record.identityType.trim() : null;
  const lastLoginAt = typeof record.lastLoginAt === "number" && Number.isFinite(record.lastLoginAt) ? record.lastLoginAt : null;
  return { mode, profile, region, accountId, identityType, siteType, lastLoginAt };
}

function parseCallerIdentity(data: unknown): {
  accountId: string | null;
  identityType: string | null;
  arn: string | null;
  userId: string | null;
} {
  if (!data || typeof data !== "object") return { accountId: null, identityType: null, arn: null, userId: null };
  const record = data as Record<string, unknown>;
  const nested = record.Identity;
  const source =
    nested && typeof nested === "object" ? (nested as Record<string, unknown>) : record;
  const text = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
  return {
    accountId: text(source.AccountId) ?? text(source.AccountID),
    identityType: text(source.IdentityType),
    arn: text(source.Arn) ?? text(source.ARN),
    userId: text(source.UserId) ?? text(source.UserID),
  };
}

function extractOAuthUrl(text: string): string | null {
  if (!text) return null;
  const labelled = /SignIn\s+url\s*:\s*(https?:\/\/[^\s"'<>]+)/iu.exec(text);
  if (labelled) return labelled[1].replace(/[),.;]+$/u, "");
  const urls = text.match(/https?:\/\/[^\s"'<>]+/giu) ?? [];
  for (const raw of urls) {
    const url = raw.replace(/[),.;]+$/u, "");
    if (/(signin|oauth|authorize|login|passport|account\.aliyun|alibabacloud\.com)/iu.test(url)) return url;
  }
  return null;
}

function oauthFailureFromOutput(
  output: string,
  exit: AliyunSpawnExit,
  args: readonly string[],
): AliyunCommandError {
  const text = sanitizeText(output).trim();
  const message = text ? truncateText(text, 800) : `aliyun configure exited with code ${exit.exitCode ?? "unknown"}.`;
  if (OAUTH_UNAUTHORIZED_PATTERN.test(text)) {
    return withCommand(
      { kind: "oauth-unauthorized", message, hintKey: "oauth.error.unauthorizedHint", exitCode: exit.exitCode },
      args,
    );
  }
  if (OAUTH_PORT_PATTERN.test(text)) {
    return withCommand(
      { kind: "oauth-port", message, hintKey: "oauth.error.portHint", exitCode: exit.exitCode },
      args,
    );
  }
  if (TIMEOUT_PATTERN.test(text)) {
    return withCommand(
      { kind: "oauth-timeout", message, hintKey: "oauth.error.timeoutHint", exitCode: exit.exitCode },
      args,
    );
  }
  if (OAUTH_PHONE_PATTERN.test(text)) {
    return withCommand(
      { kind: "oauth-login-failed", message, hintKey: "oauth.error.phoneLoginHint", exitCode: exit.exitCode },
      args,
    );
  }
  return classifyExit({ stdout: "", stderr: text, exitCode: exit.exitCode }, args);
}

export function createAliyunRuntime(ctx: AliyunRuntimeContext): AliyunRuntime {
  let cachedConnection: AliyunConnection | null = null;
  let pendingConnection: Promise<AliyunConnection> | null = null;
  let currentSession: AliyunSessionInfo | null = null;

  const oauthTimeoutMs = ctx.oauthOptions?.timeoutMs ?? OAUTH_TIMEOUT_MS;
  const oauthPollMs = ctx.oauthOptions?.pollIntervalMs ?? OAUTH_POLL_INTERVAL_MS;
  const oauthLogoutDelayMs = ctx.oauthOptions?.logoutDelayMs ?? OAUTH_SWITCH_LOGOUT_DELAY_MS;

  function missingPermissions(): string[] {
    if (!ctx.permissions) return [];
    return REQUIRED_RUNTIME_PERMISSIONS.filter((permission) => !ctx.permissions!.has(permission));
  }

  function canUsePermission(permission: string): boolean {
    if (!ctx.permissions) return true;
    return ctx.permissions.has(permission);
  }

  function canReadStorage(): boolean {
    return Boolean(ctx.storage) && canUsePermission("storage.read");
  }

  function canWriteStorage(): boolean {
    return Boolean(ctx.storage) && canUsePermission("storage.write");
  }

  function canSpawn(): boolean {
    return Boolean(ctx.command.spawn) && canUsePermission("agent.command.spawn");
  }

  function canOpenExternal(): boolean {
    return Boolean(ctx.ui?.openExternal) && canUsePermission("shell.openExternal");
  }

  function storageUnavailableError(args: readonly string[]): AliyunCommandError {
    return withCommand(
      {
        kind: "storage-unavailable",
        message: "Plugin storage permissions (storage.read / storage.write) are not granted.",
        hintKey: "error.storageUnavailable.hint",
        exitCode: null,
      },
      args,
    );
  }

  async function readStoredSession(): Promise<AliyunSessionInfo | null> {
    if (!canReadStorage()) return null;
    try {
      const raw = await ctx.storage!.readFile(SESSION_STORAGE_PATH, "utf8");
      if (!raw) return null;
      return parseStoredSession(raw);
    } catch {
      return null;
    }
  }

  async function writeStoredSession(session: AliyunSessionInfo): Promise<void> {
    if (!canWriteStorage()) throw new Error("storage-unavailable");
    const stored = { version: 1, ...session };
    await ctx.storage!.writeFile(SESSION_STORAGE_PATH, JSON.stringify(stored), "utf8");
  }

  async function removeStoredSession(): Promise<void> {
    if (!canWriteStorage()) return;
    try {
      if (ctx.storage!.commit) {
        await ctx.storage!.commit([{ type: "remove", path: SESSION_STORAGE_PATH }]);
      } else {
        await ctx.storage!.writeFile(SESSION_STORAGE_PATH, "", "utf8");
      }
    } catch {
      // Signing out always clears the in-memory session even if storage rejects the removal.
    }
  }

  async function rawRun(args: string[], options: AliyunRunOptions = {}): Promise<AliyunRunResult> {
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

  async function run(args: string[], options: AliyunRunOptions = {}): Promise<AliyunRunResult> {
    const effectiveArgs =
      currentSession && currentSession.profile && !hasProfileArg(args)
        ? [...args, "--profile", currentSession.profile]
        : [...args];
    return rawRun(effectiveArgs, options);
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

  function invalidateConnection(): void {
    cachedConnection = null;
    pendingConnection = null;
  }

  async function verifyIdentity(
    profile: string,
    region: string,
  ): Promise<{ ok: true; session: Omit<AliyunSessionInfo, "mode" | "siteType" | "lastLoginAt"> } | { ok: false; error: AliyunCommandError }> {
    // Aliyun CLI 3.x defaults to JSON output; `--output json` is rejected by recent
    // releases (`bad flag format --output with field cols= required`).
    const args = ["sts", "GetCallerIdentity", "--profile", profile];
    const result = await rawRun(args, { timeoutMs: 20_000 });
    if (!result.ok) return { ok: false, error: result.error };
    let data: unknown;
    try {
      data = parseJsonOutput<unknown>(result.stdout);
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
    const record = data && typeof data === "object" ? (data as Record<string, unknown>) : null;
    if (record && record.Success === false) {
      const message =
        typeof record.Message === "string"
          ? record.Message
          : typeof record.ErrorMessage === "string"
            ? record.ErrorMessage
            : "The API reported a failure.";
      return { ok: false, error: apiError(message, args) };
    }
    const identity = parseCallerIdentity(data);
    return {
      ok: true,
      session: {
        profile,
        region,
        accountId: identity.accountId,
        identityType: identity.identityType,
      },
    };
  }

  async function loginCliProfile(input: AliyunCliLoginInput): Promise<AliyunLoginResult> {
    const profile = input.profile.trim();
    const region = (input.region ?? "").trim() || DEFAULT_REGION;
    const args = ["sts", "GetCallerIdentity", "--profile", profile || "<profile>"];
    if (!profile) {
      return {
        ok: false,
        error: withCommand(
          { kind: "invalid-input", message: "Select a CLI profile.", hintKey: "auth.cli.missingProfile", exitCode: null },
          args,
        ),
      };
    }
    const verified = await verifyIdentity(profile, region);
    if (!verified.ok) return { ok: false, error: verified.error };
    const session: AliyunSessionInfo = {
      mode: "cli-profile",
      profile,
      region,
      accountId: verified.session.accountId,
      identityType: verified.session.identityType,
      siteType: null,
      lastLoginAt: Date.now(),
    };
    if (canWriteStorage()) {
      try {
        await writeStoredSession(session);
      } catch {
        // Session persistence is best-effort; keep the in-memory login.
      }
    }
    currentSession = session;
    invalidateConnection();
    return { ok: true, session };
  }

  function oauthCancelledError(args: readonly string[]): AliyunCommandError {
    return withCommand(
      { kind: "oauth-cancelled", message: "Authorization was cancelled.", hintKey: "oauth.error.cancelledHint", exitCode: null },
      args,
    );
  }

  function loginOAuth(input: AliyunOAuthLoginInput): AliyunOAuthLoginSession {
    const profile = input.profile.trim();
    const region = input.region.trim();
    const siteType = input.siteType;
    const locale = input.locale === "zh" ? "zh" : "en";
    const spawnArgs = [
      "configure",
      "--mode",
      "OAuth",
      "--profile",
      profile || "<profile>",
      "--oauth-site-type",
      siteType,
    ];
    const timeoutMs = oauthTimeoutMs;
    const pollMs = oauthPollMs;

    let handleRef: AliyunSpawnHandle | null = null;
    let exitDisposable: { dispose(): void } | null = null;
    let pollTimer: ReturnType<typeof setInterval> | null = null;
    let timeoutTimer: ReturnType<typeof setTimeout> | null = null;
    let settled = false;
    let cancelled = false;
    let currentUrl: string | null = null;
    let resolvePromise!: (result: AliyunLoginResult) => void;

    const promise = new Promise<AliyunLoginResult>((resolve) => {
      resolvePromise = resolve;
    });

    function cleanupTimers() {
      if (pollTimer !== null) {
        clearInterval(pollTimer);
        pollTimer = null;
      }
      if (timeoutTimer !== null) {
        clearTimeout(timeoutTimer);
        timeoutTimer = null;
      }
      if (exitDisposable) {
        try {
          exitDisposable.dispose();
        } catch {
          // Ignore disposal errors.
        }
        exitDisposable = null;
      }
    }

    function finish(result: AliyunLoginResult) {
      if (settled) return;
      settled = true;
      cleanupTimers();
      resolvePromise(result);
    }

    async function openExternalResult(url: string): Promise<boolean> {
      if (!canOpenExternal()) return false;
      try {
        await ctx.ui!.openExternal(url);
        return true;
      } catch {
        // The CLI itself also tries to open the browser; the UI keeps the link available.
        return false;
      }
    }

    async function safeOpenExternal(url: string): Promise<void> {
      await openExternalResult(url);
    }

    function consumeOutput(output: string) {
      if (settled) return;
      const url = extractOAuthUrl(output);
      if (!url || url === currentUrl) return;
      currentUrl = url;
      input.onAuthorizationUrl?.(url);
      void safeOpenExternal(url);
    }

    async function finalizeExit(exit: AliyunSpawnExit) {
      if (settled) return;
      if (cancelled) {
        finish({ ok: false, error: oauthCancelledError(spawnArgs) });
        return;
      }
      if (handleRef) {
        try {
          const status = await handleRef.status();
          if (status.recentOutput) consumeOutput(status.recentOutput);
        } catch {
          // Ignore a failed final status read.
        }
      }
      if (settled) return;
      if (exit.exitCode === 0) {
        const setResult = await rawRun(
          ["configure", "set", "--profile", profile, "--region", region, "--language", locale],
          { timeoutMs: 15_000 },
        );
        if (!setResult.ok) {
          finish({ ok: false, error: setResult.error });
          return;
        }
        let verified = await verifyIdentity(profile, region);
        // Some login methods (phone / RAM sub-account) can finish in the browser
        // slightly before the CLI finishes persisting the profile; retry briefly.
        for (let attempt = 0; !verified.ok && attempt < 2; attempt += 1) {
          await new Promise((resolve) => setTimeout(resolve, 400));
          verified = await verifyIdentity(profile, region);
        }
        if (!verified.ok) {
          finish({ ok: false, error: verified.error });
          return;
        }
        const session: AliyunSessionInfo = {
          mode: "oauth",
          profile,
          region,
          accountId: verified.session.accountId,
          identityType: verified.session.identityType,
          siteType,
          lastLoginAt: Date.now(),
        };
        if (canWriteStorage()) {
          try {
            await writeStoredSession(session);
          } catch {
            // Session persistence is best-effort; keep the in-memory login.
          }
        }
        currentSession = session;
        invalidateConnection();
        finish({ ok: true, session });
        return;
      }
      let output = "";
      if (handleRef) {
        try {
          const status = await handleRef.status();
          output = status.recentOutput ?? "";
        } catch {
          // Ignore.
        }
      }
      finish({ ok: false, error: oauthFailureFromOutput(output, exit, spawnArgs) });
    }

    async function start() {
      if (!PROFILE_NAME_PATTERN.test(profile)) {
        finish({
          ok: false,
          error: withCommand(
            {
              kind: "invalid-input",
              message: "Profile names may contain letters, digits, dots, underscores and hyphens.",
              hintKey: "oauth.error.invalidProfileHint",
              exitCode: null,
            },
            spawnArgs,
          ),
        });
        return;
      }
      if (!region) {
        finish({
          ok: false,
          error: withCommand(
            { kind: "invalid-input", message: "Enter a region.", hintKey: "auth.regionRequired", exitCode: null },
            spawnArgs,
          ),
        });
        return;
      }
      if (!canSpawn() || !ctx.command.spawn) {
        finish({
          ok: false,
          error: withCommand(
            {
              kind: "permission-denied",
              message: "agent.command.spawn is not available for this plugin.",
              hintKey: "oauth.error.spawnPermissionHint",
              exitCode: null,
            },
            spawnArgs,
          ),
        });
        return;
      }
      const connection = await probeConnection(true);
      if (settled) return;
      if (!connection.installed) {
        finish({
          ok: false,
          error:
            connection.error ??
            withCommand(
              { kind: "not-installed", message: "Aliyun CLI is not installed.", hintKey: "error.notInstalled.hint", exitCode: null },
              spawnArgs,
            ),
        });
        return;
      }
      if (connection.version && !cliSupportsOAuth(connection.version)) {
        finish({
          ok: false,
          error: withCommand(
            {
              kind: "cli-version",
              message: `Aliyun CLI ${connection.version} does not support OAuth login; ${OAUTH_MIN_CLI_VERSION} or newer is required.`,
              hintKey: "oauth.error.cliVersionHint",
              exitCode: null,
            },
            spawnArgs,
          ),
        });
        return;
      }

      let handle: AliyunSpawnHandle;
      try {
        handle = await ctx.command.spawn(
          ALIYUN_BIN,
          ["configure", "--mode", "OAuth", "--profile", profile, "--oauth-site-type", siteType],
          { env: { ALIBABA_CLOUD_LANGUAGE: locale } },
        );
      } catch (thrown) {
        finish({ ok: false, error: classifyThrownError(thrown, spawnArgs) });
        return;
      }
      handleRef = handle;
      if (cancelled || settled) {
        try {
          await handle.stop();
        } catch {
          // Ignore.
        }
        return;
      }

      exitDisposable = handle.onExit((exit) => {
        void finalizeExit(exit);
      });

      timeoutTimer = setTimeout(() => {
        if (settled) return;
        const error = withCommand(
          {
            kind: "oauth-timeout",
            message: "Browser authorization timed out after 5 minutes.",
            hintKey: "oauth.error.timeoutHint",
            exitCode: null,
          },
          spawnArgs,
        );
        finish({ ok: false, error });
        void handle.stop().catch(() => undefined);
      }, timeoutMs);

      const poll = async () => {
        if (settled) return;
        try {
          const status = await handle.status();
          if (settled) return;
          consumeOutput(status.recentOutput ?? "");
          if (!status.running && status.exit) {
            void finalizeExit(status.exit);
          }
        } catch {
          // Transient status failures are ignored; onExit remains authoritative.
        }
      };
      void poll();
      pollTimer = setInterval(() => {
        void poll();
      }, pollMs);
    }

    void start();

    const reopenWithAccountSwitch = async (): Promise<boolean> => {
      if (!currentUrl) return false;
      const logoutOpened = await openExternalResult(ALIYUN_LOGOUT_URL);
      if (!logoutOpened) return false;
      await new Promise((resolve) => setTimeout(resolve, oauthLogoutDelayMs));
      if (settled) return false;
      return openExternalResult(currentUrl);
    };

    return {
      promise,
      getAuthorizationUrl: () => currentUrl,
      reopenAuthorizationUrl: async () => {
        if (!currentUrl) return false;
        return openExternalResult(currentUrl);
      },
      reopenWithAccountSwitch,
      switchAccount: reopenWithAccountSwitch,
      cancel: async () => {
        if (settled) return;
        cancelled = true;
        finish({ ok: false, error: oauthCancelledError(spawnArgs) });
        if (handleRef) {
          try {
            await handleRef.stop();
          } catch {
            // Ignore stop failures.
          }
        }
      },
    };
  }

  async function restoreSession(): Promise<AliyunSessionInfo | null> {
    if (!canReadStorage()) return null;
    const stored = await readStoredSession();
    if (!stored) return null;
    // Re-validate that the profile still exists and is valid in `aliyun configure list`.
    const connection = await probeConnection(true);
    const profile = connection.profiles.find((item) => item.profile === stored.profile);
    if (!connection.installed || !profile || !profile.valid) {
      await removeStoredSession();
      return null;
    }
    currentSession = stored;
    invalidateConnection();
    return stored;
  }

  async function logout(): Promise<void> {
    currentSession = null;
    invalidateConnection();
    await removeStoredSession();
  }

  function getSession(): AliyunSessionInfo | null {
    return currentSession;
  }

  async function probeConnection(ignoreSession = false): Promise<AliyunConnection> {
    const checkedAt = Date.now();
    let versionResult = await rawRun(["version"], { timeoutMs: 8000 });
    let version: string | null = null;
    if (versionResult.ok) {
      version = parseVersion(versionResult.stdout || versionResult.stderr);
    } else {
      // Some CLI builds only answer `--version`.
      const altResult = await rawRun(["--version"], { timeoutMs: 8000 });
      if (!altResult.ok) {
        return {
          installed: false,
          configured: false,
          version: null,
          profile: null,
          region: null,
          profiles: [],
          checkedAt,
          session: ignoreSession ? null : currentSession,
          error: altResult.error,
        };
      }
      version = parseVersion(altResult.stdout || altResult.stderr);
    }

    if (!ignoreSession && currentSession) {
      return {
        installed: true,
        configured: true,
        version,
        profile: currentSession.profile,
        region: currentSession.region,
        profiles: [],
        checkedAt,
        session: currentSession,
      };
    }

    const configResult = await rawRun(["configure", "list"], { timeoutMs: 10_000 });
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
      session: null,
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
            session: currentSession,
            error: classified,
          };
          cachedConnection = fallback;
          return fallback;
        });
    }
    return pendingConnection;
  }

  return {
    run,
    runJson,
    getConnection,
    invalidateConnection,
    getSession,
    loginOAuth,
    loginCliProfile,
    restoreSession,
    logout,
    missingPermissions,
  };
}
