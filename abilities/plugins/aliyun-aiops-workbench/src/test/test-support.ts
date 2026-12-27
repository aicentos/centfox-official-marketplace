import type { PluginNotifyOptions, PluginTranslate } from "@astravia-org/plugin-sdk";
import { vi } from "vitest";
import en from "../../locales/en.json";
import zh from "../../locales/zh.json";
import {
  createAliyunRuntime,
  type AliyunRuntime,
  type AliyunSpawnExit,
  type AliyunSpawnHandle,
  type AliyunSpawnOptions,
  type AliyunSpawnStatus,
  type AliyunStorageChange,
  type AliyunStorageStore,
} from "../shared/aliyun-runtime";

export function makeT(locale: "en" | "zh" = "en"): PluginTranslate {
  const catalog: Record<string, string> = locale === "zh" ? (zh as Record<string, string>) : (en as Record<string, string>);
  return (key: string, params?: Record<string, string | number>) => {
    const text = catalog[key];
    if (text === undefined) throw new Error(`Missing locale key: ${key}`);
    return text.replace(/\{\{(\w+)\}\}/g, (_match, name: string) =>
      name in (params ?? {}) ? String(params?.[name]) : `{{${name}}}`,
    );
  };
}

export interface FakeCommandResult {
  stdout?: string;
  stderr?: string;
  exitCode?: number | null;
}

export const CONFIGURE_LIST_OUTPUT = [
  "Profile    | Credential         | Valid   | Region      | Language",
  "-----------|--------------------|---------|-------------|---------",
  "default *  | AK:LTAI5tSecretXXX | Valid   | cn-hangzhou | en",
].join("\n");

export interface TestRuntimeOptions {
  connectionOutput?: string;
  versionOutput?: string;
  onCommand?: (
    args: string[],
    run: { env?: Record<string, string>; timeoutMs?: number },
  ) => FakeCommandResult | undefined | Promise<FakeCommandResult | undefined>;
  initialStorage?: Record<string, string>;
  storageEnabled?: boolean;
  permissions?: (permission: string) => boolean;
  cliMissing?: boolean;
  spawn?: (file: string, args?: string[], options?: AliyunSpawnOptions) => Promise<AliyunSpawnHandle>;
  openExternal?: (url: string) => Promise<void>;
  oauthOptions?: { timeoutMs?: number; pollIntervalMs?: number; logoutDelayMs?: number };
}

export interface TestRun {
  file: string;
  args: string[];
  env: Record<string, string> | undefined;
  timeoutMs?: number;
}

export interface TestSpawnCall {
  file: string;
  args: string[];
  options: AliyunSpawnOptions | undefined;
}

export interface TestStorage {
  readFile: ReturnType<typeof vi.fn<(path: string, encoding: "utf8" | "base64") => Promise<string | null>>>;
  writeFile: ReturnType<typeof vi.fn<(path: string, data: string, encoding: "utf8" | "base64") => Promise<unknown>>>;
  commit: ReturnType<typeof vi.fn<(changes: readonly AliyunStorageChange[]) => Promise<unknown>>>;
}

export interface TestRuntime {
  runtime: AliyunRuntime;
  calls: string[][];
  runs: TestRun[];
  spawnCalls: TestSpawnCall[];
  notify: ReturnType<typeof vi.fn<(options: PluginNotifyOptions) => void>>;
  storageFiles: Map<string, string>;
  storageApi: TestStorage | null;
  openExternal: ReturnType<typeof vi.fn<(url: string) => Promise<void>>>;
}

export function createTestRuntime(options: TestRuntimeOptions = {}): TestRuntime {
  const calls: string[][] = [];
  const runs: TestRun[] = [];
  const spawnCalls: TestSpawnCall[] = [];
  const notify = vi.fn<(options: PluginNotifyOptions) => void>();
  const storageFiles = new Map<string, string>(Object.entries(options.initialStorage ?? {}));
  const storageApi: TestStorage | null =
    options.storageEnabled === false
      ? null
      : {
          readFile: vi.fn(async (path: string) => storageFiles.get(path) ?? null),
          writeFile: vi.fn(async (path: string, data: string) => {
            storageFiles.set(path, data);
            return { revision: "rev-1", changedPaths: [path] };
          }),
          commit: vi.fn(async (changes: readonly AliyunStorageChange[]) => {
            const changed: string[] = [];
            for (const change of changes) {
              if (change.type === "remove") {
                if (storageFiles.delete(change.path)) changed.push(change.path);
              } else {
                storageFiles.set(change.path, change.data);
                changed.push(change.path);
              }
            }
            return { revision: "rev-2", changedPaths: changed };
          }),
        };
  const openExternal = vi.fn(options.openExternal ?? (async (_url: string) => undefined));

  const runtime = createAliyunRuntime({
    command: {
      run: async (file, args, runOptions) => {
        calls.push(args);
        runs.push({ file, args, env: runOptions?.env, timeoutMs: runOptions?.timeoutMs });
        if (args[0] === "version" || args[0] === "--version") {
          if (options.cliMissing) {
            return { stdout: "", stderr: "aliyun: command not found", exitCode: 127 };
          }
          if (args[0] === "version") {
            return { stdout: options.versionOutput ?? "aliyun version 3.4.0", stderr: "", exitCode: 0 };
          }
        }
        if (args[0] === "configure" && args[1] === "list") {
          return { stdout: options.connectionOutput ?? CONFIGURE_LIST_OUTPUT, stderr: "", exitCode: 0 };
        }
        const result =
          (await options.onCommand?.(args, runOptions ?? {})) ??
          { exitCode: 1, stderr: `unexpected command: ${args.join(" ")}` };
        return {
          stdout: result.stdout ?? "",
          stderr: result.stderr ?? "",
          exitCode: result.exitCode ?? 0,
        };
      },
      spawn: async (file, args, spawnOptions) => {
        spawnCalls.push({ file, args: [...(args ?? [])], options: spawnOptions });
        if (!options.spawn) throw new Error("spawn is not configured in this test");
        return options.spawn(file, args, spawnOptions);
      },
    },
    storage: storageApi ?? undefined,
    ui: { openExternal },
    permissions: options.permissions ? { has: options.permissions } : undefined,
    oauthOptions: options.oauthOptions,
  });
  return { runtime, calls, runs, spawnCalls, notify, storageFiles, storageApi, openExternal };
}

export interface FakeSpawnHandle {
  handle: AliyunSpawnHandle;
  setOutput(text: string): void;
  appendOutput(text: string): void;
  finish(exitCode: number | null, signal?: string | null): void;
  stopped: boolean;
}

export function createFakeSpawnHandle(initialOutput = ""): FakeSpawnHandle {
  let running = true;
  let output = initialOutput;
  let exit: AliyunSpawnExit | undefined;
  const listeners = new Set<(exit: AliyunSpawnExit) => void>();
  let stopped = false;

  function emitExit(value: AliyunSpawnExit) {
    if (!running) return;
    running = false;
    exit = value;
    for (const listener of listeners) listener(value);
  }

  const handle: AliyunSpawnHandle = {
    spawnId: "spawn-test-1",
    pid: 4321,
    stop: vi.fn(async () => {
      stopped = true;
      emitExit({ exitCode: null, signal: "SIGTERM" });
    }),
    status: vi.fn(async (): Promise<AliyunSpawnStatus> => ({
      running,
      pid: 4321,
      exit,
      recentOutput: output,
    })),
    onExit: vi.fn((listener: (value: AliyunSpawnExit) => void) => {
      listeners.add(listener);
      return {
        dispose: () => {
          listeners.delete(listener);
        },
      };
    }),
  };

  return {
    handle,
    setOutput(text: string) {
      output = text;
    },
    appendOutput(text: string) {
      output += text;
    },
    finish(exitCode: number | null, signal: string | null = null) {
      emitExit({ exitCode, signal });
    },
    get stopped() {
      return stopped;
    },
  };
}

export type { AliyunStorageStore };
