// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WorkbenchApp } from "../features/workbench/components/workbench-app";
import { createFakeSpawnHandle, createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

const AUTH_URL = "https://signin.aliyun.com/oauth2/authorize?client_id=astravia&state=xyz";
const IDENTITY_RESPONSE = JSON.stringify({
  AccountId: "1234567890123456",
  Arn: "acs:ram::1234567890123456:user/ops",
  IdentityType: "RAMUser",
  UserId: "user-1",
  RequestId: "req-1",
});

function renderApp(runtime: Parameters<typeof WorkbenchApp>[0]["runtime"], locale = "en") {
  return render(<WorkbenchApp t={makeT(locale === "zh" ? "zh" : "en")} runtime={runtime} locale={locale} />);
}

function makeOAuthCommandHandler(extra?: (args: string[]) => { stdout?: string; stderr?: string; exitCode?: number | null } | undefined) {
  return (args: string[]) => {
    if (args[0] === "sts" && args[1] === "GetCallerIdentity") {
      return { stdout: IDENTITY_RESPONSE };
    }
    if (args[0] === "configure" && args[1] === "set") {
      return { stdout: "", stderr: "", exitCode: 0 };
    }
    return extra?.(args);
  };
}

describe("browser OAuth login", () => {
  it("opens the authorization URL, enters the workspace after success and saves session metadata to storage", async () => {
    const spawnHandle = createFakeSpawnHandle(`SignIn url: ${AUTH_URL}\n`);
    const { runtime, runs, spawnCalls, storageFiles, openExternal } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
    });

    renderApp(runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    expect((screen.getByLabelText("Profile name") as HTMLInputElement).value).toBe("astravia-aiops");
    expect((document.getElementById("acw-oauth-region") as HTMLInputElement).value).toBe("cn-hangzhou");

    fireEvent.click(submit);

    await waitFor(() =>
      expect(openExternal).toHaveBeenCalledWith(AUTH_URL),
    );
    expect(spawnCalls).toHaveLength(1);
    expect(spawnCalls[0]).toMatchObject({
      file: "aliyun",
      args: ["configure", "--mode", "OAuth", "--profile", "astravia-aiops", "--oauth-site-type", "CN"],
      options: { env: { ALIBABA_CLOUD_LANGUAGE: "en" } },
    });

    expect(await screen.findByText("Browser opened. Complete authorization in your browser.")).toBeTruthy();
    expect(screen.getByText(AUTH_URL)).toBeTruthy();
    expect(screen.getByTestId("oauth-countdown").textContent).toContain("05:00");

    const reopen = screen.getByRole("button", { name: "Reopen authorization link" });
    fireEvent.click(reopen);
    await waitFor(() => expect(openExternal).toHaveBeenCalledTimes(2));
    expect(openExternal).toHaveBeenLastCalledWith(AUTH_URL);

    spawnHandle.finish(0);

    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("Browser OAuth");
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("astravia-aiops");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("cn-hangzhou");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("1234567890123456");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("RAMUser");

    const setCall = runs.find((run) => run.args[0] === "configure" && run.args[1] === "set");
    expect(setCall?.args).toEqual([
      "configure",
      "set",
      "--profile",
      "astravia-aiops",
      "--region",
      "cn-hangzhou",
      "--language",
      "en",
    ]);
    const identityCall = runs.find((run) => run.args[0] === "sts");
    expect(identityCall?.args).toEqual([
      "sts",
      "GetCallerIdentity",
      "--profile",
      "astravia-aiops",
    ]);
    expect(identityCall?.args).not.toContain("--output");

    const saved = JSON.parse(storageFiles.get("session.json") ?? "{}");
    expect(saved).toMatchObject({
      mode: "oauth",
      profile: "astravia-aiops",
      region: "cn-hangzhou",
      accountId: "1234567890123456",
      identityType: "RAMUser",
      siteType: "CN",
    });
    expect(typeof saved.lastLoginAt).toBe("number");
    expect(JSON.stringify(saved)).not.toContain("token");
    expect(JSON.stringify(saved)).not.toContain("secret");

    fireEvent.click(screen.getByRole("button", { name: "Switch account" }));
    await screen.findByRole("button", { name: "Sign in with browser" });
    expect(storageFiles.has("session.json")).toBe(false);
    expect(runs.some((run) => run.args[0] === "configure" && run.args[1] === "delete")).toBe(false);
  });

  it("switches accounts by logging out the browser session and reopening the same authorization link", async () => {
    const spawnHandle = createFakeSpawnHandle(`SignIn url: ${AUTH_URL}\n`);
    const { runtime, openExternal, storageFiles } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
      oauthOptions: { logoutDelayMs: 0 },
    });
    renderApp(runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit);
    await screen.findByText("Browser opened. Complete authorization in your browser.");
    await waitFor(() => expect(openExternal).toHaveBeenCalledWith(AUTH_URL));

    const switchButton = screen.getByRole("button", { name: "Sign in with another account" });
    fireEvent.click(switchButton);

    await waitFor(() => expect(openExternal).toHaveBeenCalledTimes(3));
    expect(openExternal.mock.calls[1][0]).toBe("https://signin.aliyun.com/logout");
    expect(openExternal.mock.calls[2][0]).toBe(AUTH_URL);

    // The same state/PKCE authorization link is still valid after switching accounts.
    spawnHandle.finish(0);
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(JSON.parse(storageFiles.get("session.json") ?? "{}")).toMatchObject({ mode: "oauth", profile: "astravia-aiops" });
  });

  it("passes INTL site, custom profile, region and Chinese language to the CLI", async () => {
    const spawnHandle = createFakeSpawnHandle(`SignIn url: ${AUTH_URL}\n`);
    const { runtime, runs, spawnCalls } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
    });
    renderApp(runtime, "zh");
    const submit = (await screen.findByRole("button", { name: "浏览器授权登录" })) as HTMLButtonElement;
    await screen.findByText("已就绪");

    fireEvent.click(screen.getByLabelText("国际站 INTL"));
    fireEvent.change(screen.getByLabelText("Profile 名称"), { target: { value: "team-ops" } });
    fireEvent.change(document.getElementById("acw-oauth-region") as HTMLInputElement, { target: { value: "ap-southeast-1" } });
    fireEvent.click(submit);

    await waitFor(() => expect(spawnCalls).toHaveLength(1));
    expect(spawnCalls[0]).toMatchObject({
      args: ["configure", "--mode", "OAuth", "--profile", "team-ops", "--oauth-site-type", "INTL"],
      options: { env: { ALIBABA_CLOUD_LANGUAGE: "zh" } },
    });
    spawnHandle.finish(0);
    await screen.findByRole("heading", { name: "概览" });
    const setCall = runs.find((run) => run.args[0] === "configure" && run.args[1] === "set");
    expect(setCall?.args).toEqual(
      expect.arrayContaining(["--profile", "team-ops", "--region", "ap-southeast-1", "--language", "zh"]),
    );
  });

  it("cancels the pending authorization and stops the spawned CLI process", async () => {
    const spawnHandle = createFakeSpawnHandle(`SignIn url: ${AUTH_URL}\n`);
    const { runtime, storageFiles } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
    });
    renderApp(runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit);
    await screen.findByText("Browser opened. Complete authorization in your browser.");

    fireEvent.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(spawnHandle.stopped).toBe(true));
    expect(await screen.findByRole("button", { name: "Sign in with browser" })).toBeTruthy();
    expect(screen.queryByRole("heading", { name: "Overview" })).toBeNull();
    expect(storageFiles.has("session.json")).toBe(false);
  });

  it("stays on the login page and explains RAM authorization denial", async () => {
    const spawnHandle = createFakeSpawnHandle("ERROR: official-cli is not installed; RAM user is not authorized\n");
    const { runtime, storageFiles } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
    });
    renderApp(runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit);
    await waitFor(() => expect(spawnHandle.handle.onExit).toHaveBeenCalled());
    spawnHandle.finish(1);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("official-cli");
    expect(alert.textContent).toContain("allowed identities");
    expect(screen.queryByRole("heading", { name: "Overview" })).toBeNull();
    expect(storageFiles.has("session.json")).toBe(false);
  });

  it("distinguishes port occupancy and generic non-zero failures", async () => {
    const portHandle = createFakeSpawnHandle("listen tcp 127.0.0.1:12345: bind: address already in use\n");
    const first = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => portHandle.handle,
    });
    const { unmount } = renderApp(first.runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit);
    await waitFor(() => expect(portHandle.handle.onExit).toHaveBeenCalled());
    portHandle.finish(1);
    expect((await screen.findByRole("alert")).textContent).toContain("12345-12349");
    unmount();
    cleanup();

    const crashHandle = createFakeSpawnHandle("unexpected configure crash\n");
    const second = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => crashHandle.handle,
    });
    renderApp(second.runtime);
    const submit2 = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit2);
    await waitFor(() => expect(crashHandle.handle.onExit).toHaveBeenCalled());
    crashHandle.finish(2);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("unexpected configure crash");
    expect(screen.queryByRole("heading", { name: "Overview" })).toBeNull();
  });

  it("times out after the configured window and stops the CLI process", async () => {
    const spawnHandle = createFakeSpawnHandle("");
    const { runtime, storageFiles } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
      oauthOptions: { timeoutMs: 40, pollIntervalMs: 10 },
    });
    renderApp(runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit);

    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("timed out after 5 minutes");
    expect(spawnHandle.stopped).toBe(true);
    expect(storageFiles.has("session.json")).toBe(false);
    expect(screen.queryByRole("heading", { name: "Overview" })).toBeNull();
  });

  it("shows install guidance and explains why login cannot start when the CLI is missing", async () => {
    const { runtime } = createTestRuntime({ cliMissing: true });
    renderApp(runtime);
    expect(await screen.findByText("Install Alibaba Cloud CLI")).toBeTruthy();
    expect(screen.getByRole("button", { name: "Copy command" })).toBeTruthy();
    const oauthSubmit = screen.getByRole("button", { name: "Sign in with browser" }) as HTMLButtonElement;
    expect(oauthSubmit.disabled).toBe(false);
    fireEvent.click(oauthSubmit);
    expect((await screen.findByRole("alert")).textContent).toContain("Install Alibaba Cloud CLI");

    fireEvent.click(screen.getByRole("button", { name: /Continue with a local authorized profile/ }));
    const cliSubmit = screen.getByRole("button", { name: "Use this profile" }) as HTMLButtonElement;
    expect(cliSubmit.disabled).toBe(false);
    fireEvent.click(cliSubmit);
    const alerts = await screen.findAllByRole("alert");
    expect(alerts.some((node) => node.textContent?.includes("not installed"))).toBe(true);
  });

  it("requires CLI 3.3.0 or newer for OAuth and shows upgrade guidance", async () => {
    const { runtime } = createTestRuntime({ versionOutput: "aliyun version 3.2.0" });
    renderApp(runtime);
    expect(await screen.findByText("Upgrade Alibaba Cloud CLI")).toBeTruthy();
    expect(screen.getByText("Version 3.2.0 is older than 3.3.0")).toBeTruthy();
    const oauthSubmit = screen.getByRole("button", { name: "Sign in with browser" }) as HTMLButtonElement;
    expect(oauthSubmit.disabled).toBe(false);
    expect(screen.getByText("Browser sign-in requires Alibaba Cloud CLI 3.3.0 or newer.")).toBeTruthy();
    fireEvent.click(oauthSubmit);
    expect((await screen.findByRole("alert")).textContent).toContain("3.3.0");
  });
});

describe("existing CLI profile login", () => {
  it("shows valid local profiles expanded by default with credential type and region", async () => {
    const { runtime } = createTestRuntime({
      connectionOutput: [
        "Profile    | Credential         | Valid   | Region      | Language",
        "-----------|--------------------|---------|-------------|---------",
        "astravia-aiops * | OAuth        | Valid   | cn-shanghai | zh",
      ].join("\n"),
    });
    renderApp(runtime);
    expect(await screen.findByRole("button", { name: "Use this profile" })).toBeTruthy();
    expect(screen.getByText("astravia-aiops")).toBeTruthy();
    expect(screen.getByText("cn-shanghai")).toBeTruthy();
    expect(screen.getByTestId("cli-profile-credential-astravia-aiops").textContent).toContain("Browser OAuth");
    expect(screen.getByRole("button", { name: /Continue with a local authorized profile/ }).getAttribute("aria-expanded")).toBe("true");
  });

  it("classifies phone-number sign-in failures with a dedicated hint", async () => {
    const spawnHandle = createFakeSpawnHandle("mobile verification code failed: phone number login failed\n");
    const { runtime } = createTestRuntime({
      onCommand: makeOAuthCommandHandler(),
      spawn: async () => spawnHandle.handle,
    });
    renderApp(runtime);
    const submit = (await screen.findByRole("button", { name: "Sign in with browser" })) as HTMLButtonElement;
    await screen.findByText("Ready");
    fireEvent.click(submit);
    await waitFor(() => expect(spawnHandle.handle.onExit).toHaveBeenCalled());
    spawnHandle.finish(1);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Phone number sign-in failed");
  });

  it("enters the workspace with a valid local profile and shows account details", async () => {
    const { runtime, runs, storageFiles } = createTestRuntime({
      connectionOutput: [
        "Profile    | Credential         | Valid   | Region      | Language",
        "-----------|--------------------|---------|-------------|---------",
        "default *  | AK:LTAI5tSecretXXX | Valid   | cn-hangzhou | en",
        "broken     | AK:LTAI5tBrokenKey | Invalid | cn-beijing  | en",
      ].join("\n"),
      onCommand: (args) => {
        if (args[0] === "sts" && args[1] === "GetCallerIdentity") {
          return { stdout: IDENTITY_RESPONSE };
        }
        return undefined;
      },
    });
    renderApp(runtime);
    // A valid local profile is expanded and highlighted by default.
    const submit = (await screen.findByRole("button", { name: "Use this profile" })) as HTMLButtonElement;
    await screen.findByText("default");
    expect(screen.getByText("default")).toBeTruthy();
    expect(screen.getByTestId("cli-profile-credential-default").textContent).toContain("Access Key");
    expect(screen.queryByText("broken")).toBeNull();
    expect(document.body.textContent).not.toContain("LTAI5t");

    fireEvent.click(submit);
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("Local CLI profile");
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("default");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("RAMUser");
    const identityCall = runs.find((run) => run.args[0] === "sts");
    expect(identityCall?.args).toEqual(["sts", "GetCallerIdentity", "--profile", "default"]);
    expect(identityCall?.args).not.toContain("--output");
    const saved = JSON.parse(storageFiles.get("session.json") ?? "{}");
    expect(saved).toMatchObject({
      mode: "cli-profile",
      profile: "default",
      region: "cn-hangzhou",
      accountId: "1234567890123456",
    });

    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await screen.findByRole("button", { name: "Sign in with browser" });
    expect(storageFiles.has("session.json")).toBe(false);
    expect(runs.some((run) => run.args[0] === "configure" && run.args[1] === "delete")).toBe(false);
  });
});

describe("session restore and permissions", () => {
  it("auto-enters the workspace from storage when the saved profile is still valid", async () => {
    const stored = JSON.stringify({
      version: 1,
      mode: "oauth",
      profile: "default",
      region: "cn-hangzhou",
      accountId: "acct-restored",
      identityType: "RAMUser",
      siteType: "CN",
      lastLoginAt: 1700000000000,
    });
    const { runtime, runs } = createTestRuntime({ initialStorage: { "session.json": stored } });
    renderApp(runtime);
    expect(await screen.findByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("default");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("acct-restored");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("RAMUser");
    const listCall = runs.find((run) => run.args[0] === "configure" && run.args[1] === "list");
    expect(listCall?.args).toEqual(expect.arrayContaining(["configure", "list"]));
    expect(screen.queryByRole("heading", { name: "Sign in with browser" })).toBeNull();
  });

  it("shows a non-blocking permission banner when optional permissions are not granted", async () => {
    const { runtime } = createTestRuntime({
      permissions: (permission) => permission !== "storage.read" && permission !== "storage.write",
    });
    renderApp(runtime);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("storage.read");
    expect(alert.textContent).toContain("storage.write");
    expect(alert.textContent).toContain("not granted");
    const oauthSubmit = screen.getByRole("button", { name: "Sign in with browser" }) as HTMLButtonElement;
    expect(oauthSubmit.disabled).toBe(false);
    expect(await screen.findByRole("button", { name: "Use this profile" })).toBeTruthy();
  });
});
