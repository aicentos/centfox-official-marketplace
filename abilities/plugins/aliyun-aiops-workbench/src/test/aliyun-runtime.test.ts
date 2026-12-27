import { describe, expect, it } from "vitest";
import { createFakeSpawnHandle, createTestRuntime } from "./test-support";
import {
  classifyThrownError,
  commandLine,
  createAliyunRuntime,
  parseJsonOutput,
  sanitizeText,
  stripAnsi,
  truncateText,
  type AliyunCommandRunner,
} from "../shared/aliyun-runtime";

function makeRuntime(handler: AliyunCommandRunner) {
  const calls: Array<{ file: string; args: string[]; timeoutMs?: number }> = [];
  const runtime = createAliyunRuntime({
    command: {
      run: async (file, args, options) => {
        calls.push({ file, args, timeoutMs: options?.timeoutMs });
        return handler(file, args, options);
      },
    },
  });
  return { runtime, calls };
}

describe("credential sanitization", () => {
  it("redacts Alibaba Cloud keys, STS tokens, bearer tokens and key/token assignments", () => {
    const raw = [
      "AccessKeyId=LTAI5tAbCdEfGhIjKlMnOp",
      "accessKeySecret: super-secret-value",
      "SecurityToken: CAISgA1234567890",
      '{"accessKeyId":"LTAI5tAnotherSecret","securityToken":"tok_123456"}',
      "Authorization: Bearer abcdefghijklmnop",
      "STS.FwAAAABBBBCCCCDDDD",
      "normal line stays",
    ].join("\n");
    const sanitized = sanitizeText(raw);
    expect(sanitized).not.toContain("LTAI5tAbCdEfGhIjKlMnOp");
    expect(sanitized).not.toContain("super-secret-value");
    expect(sanitized).not.toContain("CAISgA1234567890");
    expect(sanitized).not.toContain("LTAI5tAnotherSecret");
    expect(sanitized).not.toContain("tok_123456");
    expect(sanitized).not.toContain("abcdefghijklmnop");
    expect(sanitized).not.toContain("FwAAAABBBBCCCCDDDD");
    expect(sanitized).toContain("normal line stays");
  });

  it("strips ANSI escapes and literal colour brackets from messages", () => {
    expect(stripAnsi("\u001b[1;31mERROR\u001b[0m: bad flag")).toBe("ERROR: bad flag");
    expect(stripAnsi("[1;31mERROR[0m: bad flag")).toBe("ERROR: bad flag");
    expect(sanitizeText("\u001b[31mdenied\u001b[0m [1;33mwarn[0m")).toBe("denied warn");
  });

  it("truncates long text and sanitizes command lines", () => {
    expect(truncateText("abcdefghij", 5)).toBe("abcd…");
    expect(truncateText("abc", 5)).toBe("abc");
    expect(commandLine(["dms-enterprise", "search-database", "--script", "SELECT LTAI5tAbCdEfGh"])).not.toContain("LTAI5t");
  });
});

describe("aliyun runtime", () => {
  it("runs aliyun with the passed args and timeout, returning sanitized output", async () => {
    const { runtime, calls } = makeRuntime(async () => ({
      stdout: '{"ok":true,"token":"accessToken=abc12345"}',
      stderr: "",
      exitCode: 0,
    }));
    const result = await runtime.run(["ecs", "describe-instances"], { timeoutMs: 1234 });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.stdout).toContain('"ok":true');
      expect(result.stdout).not.toContain("abc12345");
    }
    expect(calls[0]).toMatchObject({ file: "aliyun", args: ["ecs", "describe-instances"], timeoutMs: 1234 });
  });

  it("classifies a rejected ENOENT as not-installed", async () => {
    const { runtime } = makeRuntime(async () => {
      throw new Error("spawn aliyun ENOENT");
    });
    const result = await runtime.run(["version"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("not-installed");
      expect(result.error.hintKey).toBe("error.notInstalled.hint");
      expect(result.error.command).toBe("aliyun version");
    }
  });

  it("classifies disabled commands and permission rejections", async () => {
    const disabled = makeRuntime(async () => {
      throw new Error('Command "aliyun" is not enabled for this plugin');
    });
    const disabledResult = await disabled.runtime.run(["version"]);
    expect(disabledResult.ok).toBe(false);
    if (!disabledResult.ok) expect(disabledResult.error.kind).toBe("command-disabled");

    const denied = makeRuntime(async () => {
      throw new Error("Permission denied: agent.command.run is not granted");
    });
    const deniedResult = await denied.runtime.run(["version"]);
    expect(deniedResult.ok).toBe(false);
    if (!deniedResult.ok) expect(deniedResult.error.kind).toBe("permission-denied");

    expect(classifyThrownError(new Error("request timed out"), ["version"]).kind).toBe("timeout");
  });

  it("classifies non-zero exits, redacts stderr and detects RAM permission failures", async () => {
    const { runtime } = makeRuntime(async () => ({
      stdout: "",
      stderr: "Error LTAI5tLeakyKey123456 accessKeySecret=leak-me",
      exitCode: 1,
    }));
    const result = await runtime.run(["ecs", "describe-instances"]);
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.kind).toBe("nonzero");
      expect(result.error.exitCode).toBe(1);
      expect(result.error.message).not.toContain("LTAI5tLeakyKey123456");
      expect(result.error.message).not.toContain("leak-me");
      expect(result.stderr).not.toContain("leak-me");
    }

    const forbidden = makeRuntime(async () => ({ stdout: "", stderr: "Forbidden.RAM: NoPermission", exitCode: 1 }));
    const forbiddenResult = await forbidden.runtime.run(["ecs", "describe-instances"]);
    expect(forbiddenResult.ok).toBe(false);
    if (!forbiddenResult.ok) expect(forbiddenResult.error.kind).toBe("permission-denied");
  });

  it("parses JSON with leading CLI banners and reports invalid JSON", async () => {
    const good = makeRuntime(async () => ({ stdout: 'warning: update available\n{"Success":true}', stderr: "", exitCode: 0 }));
    const parsed = await good.runtime.runJson<{ Success: boolean }>(["dms-enterprise", "get-user-active-tenant"]);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.data.Success).toBe(true);

    const bad = makeRuntime(async () => ({ stdout: "not json at all", stderr: "", exitCode: 0 }));
    const badResult = await bad.runtime.runJson(["sls", "list-project"]);
    expect(badResult.ok).toBe(false);
    if (!badResult.ok) {
      expect(badResult.error.kind).toBe("invalid-json");
      expect(badResult.error.hintKey).toBe("error.invalidJson.hint");
    }
    expect(() => parseJsonOutput("")).toThrow();
  });
});

describe("connection probe", () => {
  const table = [
    "Profile    | Credential         | Valid   | Region      | Language",
    "-----------|--------------------|---------|-------------|---------",
    "default *  | AK:LTAI5tSecretXXX | Valid   | cn-hangzhou | en",
  ].join("\n");

  it("parses version and configure list, never exposes credentials, and caches the result", async () => {
    const { runtime, calls } = makeRuntime(async (_file, args) => {
      if (args[0] === "version") return { stdout: "aliyun version 3.0.5", stderr: "", exitCode: 0 };
      if (args[0] === "configure") return { stdout: table, stderr: "", exitCode: 0 };
      return { stdout: "", stderr: "unexpected", exitCode: 1 };
    });
    const connection = await runtime.getConnection();
    expect(connection).toMatchObject({
      installed: true,
      configured: true,
      version: "3.0.5",
      profile: "default",
      region: "cn-hangzhou",
    });
    expect(connection.profiles).toHaveLength(1);
    expect(JSON.stringify(connection)).not.toContain("LTAI");
    expect(JSON.stringify(connection)).not.toContain("AK:");
    const callsAfterFirst = calls.length;
    await runtime.getConnection();
    expect(calls.length).toBe(callsAfterFirst);
    await runtime.getConnection(true);
    expect(calls.length).toBeGreaterThan(callsAfterFirst);
  });

  it("falls back to --version when version fails and treats missing CLI as not installed", async () => {
    const fallback = makeRuntime(async (_file, args) => {
      if (args[0] === "version") return { stdout: "", stderr: "unknown command", exitCode: 1 };
      if (args[0] === "--version") return { stdout: "aliyun 3.0.9", stderr: "", exitCode: 0 };
      if (args[0] === "configure") return { stdout: table, stderr: "", exitCode: 0 };
      return { stdout: "", stderr: "", exitCode: 1 };
    });
    expect((await fallback.runtime.getConnection()).version).toBe("3.0.9");

    const missing = makeRuntime(async () => {
      throw new Error("spawn aliyun ENOENT");
    });
    const connection = await missing.runtime.getConnection();
    expect(connection.installed).toBe(false);
    expect(connection.configured).toBe(false);
    expect(connection.error?.kind).toBe("not-installed");
  });

  it("reports installed but unconfigured when configure list fails or has no valid profile", async () => {
    const failing = makeRuntime(async (_file, args) => {
      if (args[0] === "version") return { stdout: "aliyun 3.0.0", stderr: "", exitCode: 0 };
      return { stdout: "", stderr: "configure not found", exitCode: 1 };
    });
    const failedConnection = await failing.runtime.getConnection();
    expect(failedConnection).toMatchObject({ installed: true, configured: false });

    const invalid = makeRuntime(async (_file, args) => {
      if (args[0] === "version") return { stdout: "aliyun 3.0.0", stderr: "", exitCode: 0 };
      return {
        stdout:
          "Profile | Credential | Valid | Region\ndefault * | AK:LTAI5tMaskedCred | Invalid | cn-hangzhou\nwork | AK:LTAI5tOtherCred | Valid | cn-beijing",
        stderr: "",
        exitCode: 0,
      };
    });
    const invalidConnection = await invalid.runtime.getConnection();
    expect(invalidConnection.configured).toBe(false);
    expect(invalidConnection.profile).toBe("default");
    expect(JSON.stringify(invalidConnection)).not.toContain("LTAI");

    const failingWithStdout = makeRuntime(async (_file, args) => {
      if (args[0] === "version") return { stdout: "aliyun 3.0.0", stderr: "", exitCode: 0 };
      return {
        stdout: "Profile | Credential | Valid | Region\ndefault * | AK:LTAI5tMaskedCred | Valid | cn-hangzhou",
        stderr: "boom",
        exitCode: 1,
      };
    });
    const failedWithStdout = await failingWithStdout.runtime.getConnection();
    expect(failedWithStdout.configured).toBe(false);
    expect(failedWithStdout.error?.message).toBe("boom");
    expect(failedWithStdout.error?.message).not.toContain("Credential");
    expect(JSON.stringify(failedWithStdout)).not.toContain("LTAI");
  });
});

describe("session management", () => {
  it("signs in with an existing CLI profile, saves storage and appends --profile to product commands", async () => {
    const { runtime, runs, storageFiles } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "sts" && args[1] === "GetCallerIdentity") {
          return {
            stdout: JSON.stringify({
              AccountId: "1234567890123456",
              IdentityType: "RAMUser",
              Arn: "acs:ram::1234567890123456:user/ops",
              UserId: "user-1",
            }),
          };
        }
        return undefined;
      },
    });

    const login = await runtime.loginCliProfile({ profile: "default", region: "cn-hangzhou" });
    expect(login.ok).toBe(true);
    if (login.ok) {
      expect(login.session).toMatchObject({
        mode: "cli-profile",
        profile: "default",
        region: "cn-hangzhou",
        accountId: "1234567890123456",
        identityType: "RAMUser",
      });
    }
    const identityCall = runs.find((run) => run.args[0] === "sts");
    expect(identityCall?.args).toEqual(["sts", "GetCallerIdentity", "--profile", "default"]);
    expect(identityCall?.args).not.toContain("--output");
    expect(JSON.parse(storageFiles.get("session.json") ?? "{}")).toMatchObject({
      mode: "cli-profile",
      profile: "default",
      region: "cn-hangzhou",
      accountId: "1234567890123456",
    });

    const connection = await runtime.getConnection(true);
    expect(connection).toMatchObject({
      installed: true,
      configured: true,
      profile: "default",
      region: "cn-hangzhou",
    });

    await runtime.run(["ecs", "describe-instances", "--region", "cn-hangzhou"]);
    const ecsCall = runs.find((run) => run.args[0] === "ecs");
    expect(ecsCall?.args).toEqual(expect.arrayContaining(["ecs", "describe-instances", "--profile", "default"]));
    expect(ecsCall?.args.filter((arg) => arg === "--profile")).toHaveLength(1);

    await runtime.run(["sts", "GetCallerIdentity", "--profile", "other"]);
    const explicit = runs.filter((run) => run.args[0] === "sts").pop();
    expect(explicit?.args).toEqual(expect.arrayContaining(["--profile", "other"]));
    expect(explicit?.args.filter((arg) => arg === "--profile")).toHaveLength(1);
  });

  it("restores a saved session only while the profile is still valid and clears storage on logout", async () => {
    const stored = JSON.stringify({
      version: 1,
      mode: "oauth",
      profile: "default",
      region: "cn-hangzhou",
      accountId: "1234567890123456",
      identityType: "RAMUser",
      siteType: "CN",
      lastLoginAt: 1700000000000,
    });
    const { runtime, runs, storageFiles } = createTestRuntime({
      initialStorage: { "session.json": stored },
      onCommand: () => undefined,
    });

    const session = await runtime.restoreSession();
    expect(session).toMatchObject({
      mode: "oauth",
      profile: "default",
      region: "cn-hangzhou",
      accountId: "1234567890123456",
      identityType: "RAMUser",
      siteType: "CN",
    });

    const listCall = runs.find((run) => run.args[0] === "configure" && run.args[1] === "list");
    expect(listCall?.args).toEqual(expect.arrayContaining(["configure", "list"]));
    expect(runs.some((run) => run.args[1] === "delete")).toBe(false);

    await runtime.logout();
    expect(runtime.getSession()).toBeNull();
    expect(storageFiles.has("session.json")).toBe(false);
    expect(runs.some((run) => run.args[1] === "delete")).toBe(false);
  });

  it("does not restore a stored session when its profile is no longer valid", async () => {
    const stored = JSON.stringify({
      version: 1,
      mode: "oauth",
      profile: "astravia-aiops",
      region: "cn-hangzhou",
      accountId: "1",
      identityType: "RAMUser",
      siteType: "CN",
      lastLoginAt: 1700000000000,
    });
    const { runtime, storageFiles } = createTestRuntime({
      initialStorage: { "session.json": stored },
      connectionOutput: [
        "Profile | Credential | Valid | Region",
        "default * | AK:LTAI5tSecret | Valid | cn-hangzhou",
      ].join("\n"),
    });
    expect(await runtime.restoreSession()).toBeNull();
    expect(storageFiles.has("session.json")).toBe(false);
  });
});

describe("OAuth account switching", () => {
  it("opens the logout page and then reopens the same authorization URL", async () => {
    const authUrl = "https://signin.aliyun.com/oauth2/authorize?client_id=astravia&state=abc";
    const spawnHandle = createFakeSpawnHandle(`SignIn url: ${authUrl}\n`);
    const { runtime, openExternal } = createTestRuntime({
      spawn: async () => spawnHandle.handle,
      onCommand: (args) => {
        if (args[0] === "sts" && args[1] === "GetCallerIdentity") {
          return { stdout: JSON.stringify({ AccountId: "1", IdentityType: "RAMUser" }) };
        }
        return undefined;
      },
      oauthOptions: { logoutDelayMs: 0 },
    });
    const session = runtime.loginOAuth({
      profile: "astravia-aiops",
      region: "cn-hangzhou",
      siteType: "CN",
      locale: "en",
    });
    for (let i = 0; i < 100 && openExternal.mock.calls.length === 0; i += 1) {
      await new Promise((resolve) => setTimeout(resolve, 5));
    }
    expect(session.getAuthorizationUrl()).toBe(authUrl);
    expect(openExternal.mock.calls.map((call) => call[0])).toEqual([authUrl]);

    const switched = await session.reopenWithAccountSwitch();
    expect(switched).toBe(true);
    expect(openExternal.mock.calls.map((call) => call[0])).toEqual([
      authUrl,
      "https://signin.aliyun.com/logout",
      authUrl,
    ]);
    expect(session.getAuthorizationUrl()).toBe(authUrl);

    await session.cancel();
  });
});
