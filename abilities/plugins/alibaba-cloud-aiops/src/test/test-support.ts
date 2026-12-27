import type { PluginNotifyOptions, PluginTranslate } from "@astravia-org/plugin-sdk";
import { vi } from "vitest";
import en from "../../locales/en.json";
import zh from "../../locales/zh.json";
import { createAliyunRuntime, type AliyunRuntime } from "../shared/aliyun-runtime";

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
  onCommand?: (args: string[]) => FakeCommandResult | undefined | Promise<FakeCommandResult | undefined>;
}

export interface TestRuntime {
  runtime: AliyunRuntime;
  calls: string[][];
  notify: ReturnType<typeof vi.fn<(options: PluginNotifyOptions) => void>>;
}

export function createTestRuntime(options: TestRuntimeOptions = {}): TestRuntime {
  const calls: string[][] = [];
  const notify = vi.fn<(options: PluginNotifyOptions) => void>();
  const runtime = createAliyunRuntime({
    command: {
      run: async (_file, args) => {
        calls.push(args);
        if (args[0] === "version") {
          return { stdout: options.versionOutput ?? "aliyun version 3.0.0", stderr: "", exitCode: 0 };
        }
        if (args[0] === "configure" && args[1] === "list") {
          return { stdout: options.connectionOutput ?? CONFIGURE_LIST_OUTPUT, stderr: "", exitCode: 0 };
        }
        const result = (await options.onCommand?.(args)) ?? { exitCode: 1, stderr: `unexpected command: ${args.join(" ")}` };
        return {
          stdout: result.stdout ?? "",
          stderr: result.stderr ?? "",
          exitCode: result.exitCode ?? 0,
        };
      },
    },
  });
  return { runtime, calls, notify };
}
