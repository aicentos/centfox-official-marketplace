import { describe, expect, it, vi } from "vitest";
import type { PluginContext } from "@astravia-org/plugin-sdk";
import pluginManifest from "../../plugin.json";
import type {
  PluginConnectionStatus,
  PluginFsGrant,
  PluginProject,
  PluginScheduleRunContext,
  PluginScheduleTask,
} from "../domain/host-compat";
import { ObservatoryStore } from "../domain/observatory-store";
import { listCliStatuses, runLocalLighthouseAudit } from "../services/cli-provider-service";
import { runDiscoverabilityScan, searchHostAbilityCatalog } from "../services/entity-discovery-service";
import { fetchGoogleSearchConsoleSlice, resolveGoogleAccessToken } from "../services/google-provider";
import { authorizeGoogleOAuth, getGoogleOAuthAccessToken, getGoogleOAuthStatus } from "../services/oauth-connections";
import { registerObservatorySchedules, runAuditSweep } from "../services/observatory-scheduler";
import { runLiveSiteAudit } from "../services/safe-http-client";

function okResponse<T>(body: T) {
  return { ok: true, status: 200, statusText: "OK", headers: {}, body };
}

function createBaseCtx(overrides: Record<string, unknown> = {}): PluginContext {
  return {
    plugin: { id: "seo-geo-observatory", version: "0.1.0" },
    permissions: { has: () => true, require: () => undefined },
    storage: {
      readFile: vi.fn(async () => null),
      writeFile: vi.fn(async (p: string) => ({ revision: "1", changedPaths: [p] })),
    },
    secrets: {
      get: vi.fn(async () => undefined),
      has: vi.fn(async () => false),
      set: vi.fn(async () => undefined),
      delete: vi.fn(async () => undefined),
      keys: vi.fn(async () => []),
    },
    network: { request: vi.fn() },
    ui: { notify: vi.fn(() => ({ update: vi.fn(() => true), close: vi.fn() })), setWorkspaceViewBadge: vi.fn() },
    i18n: { locale: "en", t: (k: string) => k, onChange: () => ({ dispose: () => undefined }) },
    ...overrides,
  } as unknown as PluginContext;
}

describe("Local network request options and redirect tracing", () => {
  it("requests text with the local SDK option set and traces redirects manually", async () => {
    const requests: Array<Record<string, unknown>> = [];
    const ctx = createBaseCtx({
      network: {
        request: vi.fn(async (req: Record<string, unknown>) => {
          requests.push(req);
          if (req.url === "https://acme.dev/") {
            return { ok: false, status: 301, statusText: "Moved", headers: { location: "https://acme.dev/final" }, body: "" };
          }
          if (req.url === "https://acme.dev/final") {
            return {
              ...okResponse("<html><head><title>Acme</title></head><body><h1>Acme</h1><p>Hello world</p></body></html>"),
              headers: { "content-type": "text/html" },
              url: "https://acme.dev/final",
            };
          }
          if (String(req.url).endsWith("/robots.txt")) {
            return okResponse("User-agent: *\nAllow: /");
          }
          return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: "" };
        }),
      },
    });

    const run = await runLiveSiteAudit(ctx, "site-1", "https://acme.dev/", { probeEdgeBots: false });
    expect(run.page.finalUrl).toBe("https://acme.dev/final");
    expect(run.page.redirectHops).toBe(1);
    expect(run.page.statusCode).toBe(200);

    const pageRequest = requests.find((r) => r.url === "https://acme.dev/");
    expect(pageRequest).toMatchObject({
      method: "GET",
      responseType: "text",
    });
    // Local SDK PluginNetworkRequest does not accept redirect/encoding/maxBytes/overflow.
    expect(pageRequest).not.toHaveProperty("redirect");
    expect(pageRequest).not.toHaveProperty("encoding");
    expect(pageRequest).not.toHaveProperty("maxBytes");
    expect(pageRequest).not.toHaveProperty("overflow");
  });

  it("rejects redirects that point at private hosts", async () => {
    const ctx = createBaseCtx({
      network: {
        request: vi.fn(async (req: { url: string }) => {
          if (req.url === "https://acme.dev/") {
            return { ok: false, status: 302, statusText: "Found", headers: { Location: "http://127.0.0.1/admin" }, body: "" };
          }
          throw new Error("must not request private host");
        }),
      },
    });
    const run = await runLiveSiteAudit(ctx, "site-1", "https://acme.dev/", { probeEdgeBots: false });
    expect(run.page.statusCode).toBe(0);
    expect(run.page.redirectHops).toBe(0);
  });
});

describe("Storage commit / readSnapshot / onDidChange sync", () => {
  it("commits atomically and reloads state written by another window", async () => {
    let revision = 1;
    const files: Record<string, string | null> = {};
    const commit = vi.fn(async (changes: Array<{ path: string; data: string }>) => {
      for (const change of changes) files[change.path] = change.data;
      revision += 1;
      return { revision: String(revision), changedPaths: changes.map((c) => c.path) };
    });
    const readSnapshot = vi.fn(async (paths: readonly string[]) => ({
      revision: String(revision),
      files: Object.fromEntries(paths.map((p) => [p, files[p] ?? null])),
    }));
    const ctx = createBaseCtx({
      storage: {
        readFile: vi.fn(async (p: string) => files[p] ?? null),
        writeFile: vi.fn(),
        commit,
        readSnapshot,
      },
    });

    const store = new ObservatoryStore(ctx);
    await store.ensureLoaded();
    await store.addSite({ url: "https://acme.dev" });
    expect(commit).toHaveBeenCalledTimes(2); // createBrand + addSite

    // Another window writes a brand into the same state file
    const persisted = JSON.parse(files["observatory-state.json"] as string) as {
      brands: Array<Record<string, unknown>>;
    };
    persisted.brands.push({ id: "brand-remote", name: "Remote", aliases: [], sameAs: [], defaultLocale: "en", competitors: [], prompts: [], createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" });
    files["observatory-state.json"] = JSON.stringify(persisted);
    revision += 1;

    await store.syncFromStorage();
    expect(store.getState().brands.some((b) => b.id === "brand-remote")).toBe(true);

    // Own revision is ignored without re-parsing
    const before = store.getState();
    await store.syncFromStorage();
    expect(store.getState()).toBe(before);
  });
});

describe("Projects, spaces and directory grants", () => {
  it("merges Astravia sidebar projects into known projects and persists grant ids", async () => {
    const projects: PluginProject[] = [
      { cwd: "/work/acme", name: "Acme App", location: "local", archived: false, spaceId: "space-1" },
    ];
    const grants: PluginFsGrant[] = [
      { grantId: "grant-1", kind: "directory", path: "/work/acme", name: "Acme App", access: "read", available: true },
    ];
    const resolve = vi.fn(async (cwd: string) =>
      projects.find((p) => cwd.startsWith(p.cwd)) ? { ...projects[0], cwd } : null,
    );
    const ctx = createBaseCtx({
      projects: {
        list: vi.fn(async () => projects),
        resolve,
        onDidChange: vi.fn(() => ({ dispose: () => undefined })),
      },
      spaces: { list: vi.fn(async () => [{ id: "space-1", name: "Client", isMain: false }]) },
      fs: {
        listGrants: vi.fn(async () => grants),
        onDidChangeGrants: vi.fn(() => ({ dispose: () => undefined })),
        readFile: vi.fn(),
      },
    });

    const store = new ObservatoryStore(ctx);
    await store.ensureLoaded();
    await store.refreshHostProjects();
    expect(store.getHostSpaces().map((s) => s.id)).toEqual(["space-1"]);

    const known = store.getKnownProjects();
    expect(known[0]).toMatchObject({ path: "/work/acme", name: "Acme App", spaceId: "space-1", source: "astravia-project" });

    const { site } = await store.addSite({ url: "https://acme.dev", repoPath: "/work/acme", repoGrantId: "grant-1" });
    expect(site.repoBinding).toMatchObject({ rootPath: "/work/acme", grantId: "grant-1" });

    // Switching to a different path drops the stale grant unless a new one is supplied
    await store.updateSite(site.id, { repoPath: "/work/other" });
    expect(store.getState().sites.find((s) => s.id === site.id)?.repoBinding?.grantId).toBeUndefined();
    await store.updateSite(site.id, { repoPath: "/work/other", repoGrantId: "grant-2" });
    expect(store.getState().sites.find((s) => s.id === site.id)?.repoBinding?.grantId).toBe("grant-2");

    await store.refreshGrants();
    expect(store.getGrants()).toEqual(grants);

    // Recording a subfolder resolves to the host project name and space
    await store.recordKnownProject("/work/acme/apps/web");
    const recorded = store.getState().knownProjects.find((p) => p.path === "/work/acme/apps/web");
    expect(recorded).toMatchObject({ name: "Acme App", spaceId: "space-1", source: "astravia-project" });
  });
});

describe("OAuth connections for Google Search Console", () => {
  function oauthStatus(connected: boolean): PluginConnectionStatus {
    return {
      providerId: "gsc",
      label: "Google Search Console",
      configured: true,
      connected,
      needsReauth: false,
      account: connected ? "seo@acme.dev" : null,
      scopes: ["openid", "email", "https://www.googleapis.com/auth/webmasters"],
      expiresAt: Date.now() + 3_600_000,
      redirectUri: "http://127.0.0.1:49152/callback",
    };
  }

  it("registers a client, authorizes and reads host-managed tokens", async () => {
    const setClient = vi.fn(async () => undefined);
    const authorize = vi.fn(async () => oauthStatus(true));
    const getAccessToken = vi.fn(async () => "host-token");
    const ctx = createBaseCtx({
      connections: {
        getStatus: vi.fn(async () => oauthStatus(false)),
        setClient,
        authorize,
        getAccessToken,
        disconnect: vi.fn(async () => undefined),
        onDidChange: vi.fn(() => ({ dispose: () => undefined })),
      },
    });

    const before = await getGoogleOAuthStatus(ctx);
    expect(before?.connected).toBe(false);

    const status = await authorizeGoogleOAuth(ctx, { clientId: "cid", clientSecret: "sec" });
    expect(setClient).toHaveBeenCalledWith("gsc", { clientId: "cid", clientSecret: "sec" });
    expect(authorize).toHaveBeenCalledWith("gsc");
    expect(status.account).toBe("seo@acme.dev");

    await expect(getGoogleOAuthAccessToken(ctx, { forceRefresh: true })).resolves.toBe("host-token");
    expect(getAccessToken).toHaveBeenCalledWith("gsc", { forceRefresh: true });
  });

  it("fetches GSC analytics with a host token and retries once with forceRefresh on 401", async () => {
    let refreshed = 0;
    const authHeaders: string[] = [];
    const ctx = createBaseCtx({
      connections: {
        getStatus: vi.fn(async () => oauthStatus(true)),
        setClient: vi.fn(),
        authorize: vi.fn(),
        getAccessToken: vi.fn(async (_id: string, opts?: { forceRefresh?: boolean }) => {
          if (opts?.forceRefresh) {
            refreshed += 1;
            return "fresh-token";
          }
          return "stale-token";
        }),
        disconnect: vi.fn(),
        onDidChange: vi.fn(() => ({ dispose: () => undefined })),
      },
      network: {
        request: vi.fn(async (req: { headers?: Record<string, string>; url: string }) => {
          const auth = req.headers?.Authorization ?? "";
          authHeaders.push(auth);
          if (auth === "Bearer stale-token") {
            return { ok: false, status: 401, statusText: "Unauthorized", headers: {}, body: { error: { message: "expired" } } };
          }
          if (req.url.includes("searchAnalytics")) {
            return okResponse({ rows: [{ keys: ["2026-12-01"], clicks: 10, impressions: 100, ctr: 0.1, position: 4.2 }] });
          }
          return okResponse({ sitemap: [] });
        }),
      },
    });

    const slice = await fetchGoogleSearchConsoleSlice(
      ctx,
      { siteUrl: "sc-domain:acme.dev", kind: "domain", authMode: "oauth" },
      {},
      28,
    );
    expect(slice.error).toBeUndefined();
    expect(slice.totals.clicks).toBe(10);
    expect(refreshed).toBeGreaterThanOrEqual(1);
    expect(authHeaders.some((h) => h === "Bearer fresh-token")).toBe(true);
  });

  it("reports a clear error when no Google account is connected", async () => {
    const ctx = createBaseCtx({
      connections: {
        getStatus: vi.fn(async () => oauthStatus(false)),
        setClient: vi.fn(),
        authorize: vi.fn(),
        getAccessToken: vi.fn(async () => null),
        disconnect: vi.fn(),
        onDidChange: vi.fn(() => ({ dispose: () => undefined })),
      },
    });
    await expect(
      resolveGoogleAccessToken(ctx, { siteUrl: "sc-domain:acme.dev", kind: "domain", authMode: "oauth" }, {}),
    ).rejects.toThrow(/not connected/i);

    const slice = await fetchGoogleSearchConsoleSlice(
      ctx,
      { siteUrl: "sc-domain:acme.dev", kind: "domain", authMode: "oauth" },
      {},
    );
    expect(slice.error).toMatch(/not connected/i);
  });
});

describe("User-installed CLI tools", () => {
  it("declares lighthouse/gcloud/curl commands and no host-managed providers.cli", () => {
    const manifest = pluginManifest as {
      commands?: string[];
      permissions?: string[];
      providers?: { cli?: unknown };
    };
    expect(manifest.providers?.cli).toBeUndefined();
    expect(manifest.commands).toEqual(expect.arrayContaining(["lighthouse", "gcloud", "curl"]));
    expect(manifest.permissions).toContain("agent.command.run");
  });

  it("probes each CLI via ctx.command.run and reports missing tools honestly", async () => {
    const run = vi.fn(async (cmd: string) => {
      if (cmd === "lighthouse") return { exitCode: 0, stdout: "12.1.0\n", stderr: "" };
      if (cmd === "gcloud") return { exitCode: 0, stdout: "Google Cloud SDK 512.0.0\n", stderr: "" };
      throw new Error("spawn curl ENOENT");
    });
    const ctx = createBaseCtx({ command: { run } });

    const list = await listCliStatuses(ctx);
    expect(list.map((s) => s.command)).toEqual(["lighthouse", "gcloud", "curl"]);
    const byCommand = new Map(list.map((s) => [s.command, s]));
    expect(byCommand.get("lighthouse")).toMatchObject({ available: true, version: "12.1.0" });
    expect(byCommand.get("gcloud")).toMatchObject({ available: true, version: "Google Cloud SDK 512.0.0" });
    expect(byCommand.get("curl")).toMatchObject({ available: false, reason: "not-installed" });
    expect(run).toHaveBeenCalledWith("lighthouse", ["--version"], { timeoutMs: 8_000 });
  });

  it("reports disabled without agent.command.run and never attempts installs", async () => {
    const run = vi.fn();
    const ctx = createBaseCtx({
      permissions: { has: () => false, require: () => undefined },
      command: { run },
    });
    const list = await listCliStatuses(ctx);
    expect(list).toHaveLength(3);
    for (const item of list) {
      expect(item).toMatchObject({ available: false, reason: "disabled" });
    }
    expect(run).not.toHaveBeenCalled();
  });

  it("maps a non-zero lighthouse probe to an honest failure", async () => {
    const ctx = createBaseCtx({
      command: {
        run: vi.fn(async (cmd: string) => ({
          exitCode: cmd === "lighthouse" ? 1 : 0,
          stdout: "",
          stderr: "boom",
        })),
      },
    });
    const list = await listCliStatuses(ctx);
    expect(list.find((s) => s.command === "lighthouse")).toMatchObject({
      available: false,
      reason: "error",
      detail: "boom",
    });
  });

  it("runs local lighthouse audits through ctx.command.run", async () => {
    const run = vi.fn(async (cmd: string) => ({
      exitCode: 0,
      stdout:
        cmd === "lighthouse"
          ? JSON.stringify({
              categories: {
                performance: { score: 0.92 },
                seo: { score: 1 },
                accessibility: { score: 0.88 },
                "best-practices": { score: 0.95 },
              },
              audits: { "largest-contentful-paint": { numericValue: 1800 } },
            })
          : "",
      stderr: "",
    }));
    const ctx = createBaseCtx({ command: { run } });
    const perf = await runLocalLighthouseAudit(ctx, "https://acme.dev", "mobile");
    expect(perf.lighthouse?.performance).toBe(92);
    expect(perf.lighthouse?.source).toBe("lighthouse-cli");
    expect(run).toHaveBeenCalledWith("lighthouse", expect.arrayContaining(["--output=json"]), { timeoutMs: 90_000 });
  });
});

describe("Abilities catalog discoverability", () => {
  it("searches the host Abilities catalog and exposes matchedFields", async () => {
    const list = vi.fn(async ({ query }: { query?: string }) => ({
      total: 1,
      items: [
        {
          id: "market:plugin:mcp-demo",
          type: "plugin" as const,
          slug: "mcp-demo",
          name: "Demo MCP",
          description: "Connect an MCP server for calendar tools",
          tags: ["mcp", "calendar"],
          category: "Development",
          author: "Astravia",
          version: "1.0.0",
          source: { kind: "market" as const, name: "Astravia Official" },
          installed: false,
          enabled: false,
          downloads: 0,
          matchedFields: query ? (["description", "tags"] as const) : [],
        },
      ],
    }));
    const ctx = createBaseCtx({ abilities: { list } });
    const store = new ObservatoryStore(ctx);

    const catalog = await searchHostAbilityCatalog(ctx, "mcp");
    expect(list).toHaveBeenCalledWith({ query: "mcp", limit: 50 });
    expect(catalog?.items[0]?.matchedFields).toEqual(["description", "tags"]);

    const result = await runDiscoverabilityScan(ctx, store, { query: "mcp", rootPath: "/workspace/empty" });
    expect(result.catalog?.total).toBe(1);
    expect(result.catalog?.items[0]?.slug).toBe("mcp-demo");
    expect(result.rows).toHaveLength(0);
  });

  it("links scanned marketplace entities to their host catalog row", async () => {
    const files: Record<string, string> = {
      "/market/.astravia/marketplace.source.json": JSON.stringify({
        schemaVersion: 3,
        name: "test",
        repository: "https://github.com/acme/market",
        abilities: [
          {
            type: "mcp",
            slug: "mcp-demo",
            name: "Demo MCP",
            description: "Connect an MCP server for calendar tools",
            version: "1.0.0",
            tags: ["mcp"],
            source: { path: "abilities/mcp/mcp-demo" },
          },
        ],
      }),
    };
    const ctx = createBaseCtx({
      fs: {
        readFile: vi.fn(async (path: string) => {
          if (path in files) return { content: files[path], encoding: "utf8" as const };
          throw new Error(`ENOENT ${path}`);
        }),
      },
      abilities: {
        list: vi.fn(async () => ({
          total: 1,
          items: [
            {
              id: "market:mcp:mcp-demo",
              type: "mcp" as const,
              slug: "mcp-demo",
              name: "Demo MCP",
              description: "Connect an MCP server for calendar tools",
              tags: ["mcp"],
              category: "Productivity",
              author: "Astravia",
              version: "1.0.0",
              source: { kind: "market" as const },
              installed: true,
              enabled: true,
              downloads: 3,
              matchedFields: ["name", "tags"] as const,
            },
          ],
        })),
      },
    });
    const store = new ObservatoryStore(ctx);
    const result = await runDiscoverabilityScan(ctx, store, { query: "mcp", rootPath: "/market" });
    const row = result.rows.find((r) => r.entityId === "astravia-market:mcp:mcp-demo");
    expect(row?.catalogHit).toEqual({ matchedFields: ["name", "tags"], installed: true, version: "1.0.0" });
  });
});

describe("Scheduled background sweeps and local notifications", () => {
  function auditNetwork() {
    return {
      request: vi.fn(async (req: { url: string }) => {
        if (req.url.endsWith("/robots.txt")) {
          return okResponse("User-agent: *\nDisallow: /\n");
        }
        if (req.url.endsWith("/sitemap.xml") || req.url.endsWith("/llms.txt")) {
          return { ok: false, status: 404, statusText: "Not Found", headers: {}, body: "" };
        }
        return okResponse("<html><head><title>Acme</title></head><body><h1>Acme</h1><p>Hello</p></body></html>");
      }),
    };
  }

  it("registers audit and refresh tasks when the host schedules and notifies with local toast fields", async () => {
    const tasks = new Map<string, PluginScheduleTask>();
    const runNow = vi.fn(async () => true);
    const register = vi.fn((task: PluginScheduleTask) => {
      tasks.set(task.id, task);
      return {
        runNow,
        cancel: vi.fn(),
        getStatus: vi.fn(async () => ({ id: task.id })),
        onDidChange: vi.fn(() => ({ dispose: () => undefined })),
        dispose: vi.fn(),
      };
    });
    const notify = vi.fn((_options: { message: string; variant?: string; durationMs?: number }) => undefined);
    const ctx = createBaseCtx({
      network: auditNetwork(),
      schedule: { register },
      ui: { notify, setWorkspaceViewBadge: vi.fn() },
    });
    const store = new ObservatoryStore(ctx);
    await store.ensureLoaded();
    await store.addSite({ url: "https://acme.dev" });

    const schedules = registerObservatorySchedules(ctx, store);
    expect([...tasks.keys()].sort()).toEqual(["observatory-audit", "observatory-refresh"]);
    const auditTask = tasks.get("observatory-audit")!;
    expect(auditTask.every).toEqual({ hours: 6 });
    expect(auditTask.catchUp).toBe("once");

    await schedules.runNow("audit");
    expect(runNow).toHaveBeenCalledTimes(1);

    const runContext: PluginScheduleRunContext = {
      signal: new AbortController().signal,
      reason: "schedule",
      lastRunAt: null,
      attempt: 1,
      reportProgress: vi.fn(),
    };
    await auditTask.run(runContext);

    const alertNotice = notify.mock.calls.find(
      ([options]) => options.variant === "warning" || options.variant === "error",
    );
    expect(alertNotice).toBeTruthy();
    expect(alertNotice![0].durationMs).toBe(6000);
    expect(alertNotice![0]).not.toHaveProperty("openView");
    expect(alertNotice![0]).not.toHaveProperty("system");

    schedules.dispose();
  });

  it("applies saved timing after load and re-registers only the task whose timing changed", async () => {
    const live = new Map<string, PluginScheduleTask>();
    const register = vi.fn((task: PluginScheduleTask) => {
      if (live.has(task.id)) throw new Error(`Schedule already registered: ${task.id}`);
      live.set(task.id, task);
      return {
        runNow: vi.fn(async () => true),
        cancel: vi.fn(),
        getStatus: vi.fn(async () => ({ id: task.id, disabled: false })),
        onDidChange: vi.fn(() => ({ dispose: () => undefined })),
        dispose: () => live.delete(task.id),
      };
    });
    const saved = {
      schemaVersion: 1,
      scheduleSettings: {
        audit: { enabled: false, timing: { kind: "every", hours: 6 } },
        refresh: { enabled: true, timing: { kind: "every", hours: "broken" } },
      },
    };
    const ctx = createBaseCtx({
      schedule: { register },
      storage: {
        readFile: vi.fn(async () => JSON.stringify(saved)),
        writeFile: vi.fn(async (p: string) => ({ revision: "1", changedPaths: [p] })),
      },
    });
    const store = new ObservatoryStore(ctx);
    const schedules = registerObservatorySchedules(ctx, store);
    await store.ensureLoaded();

    // Turned off: still registered for runNow(), but without a trigger. The unreadable entry uses its default.
    expect(live.get("observatory-audit")).not.toHaveProperty("every");
    expect(live.get("observatory-audit")).not.toHaveProperty("cron");
    expect(live.get("observatory-refresh")?.every).toEqual({ hours: 12 });

    register.mockClear();
    await store.updateScheduleSetting("audit", { enabled: true, timing: { kind: "daily", time: "08:05" } });
    expect(register).toHaveBeenCalledTimes(1);
    expect(live.get("observatory-audit")?.cron).toBe("5 8 * * *");

    await store.addSite({ url: "https://acme.dev" });
    expect(register).toHaveBeenCalledTimes(1);

    schedules.dispose();
    expect(live.size).toBe(0);
    await store.updateScheduleSetting("audit", { enabled: true, timing: { kind: "every", hours: 1 } });
    expect(register).toHaveBeenCalledTimes(1);
  });

  it("degrades honestly when the host has no scheduler and still runs manual sweeps", async () => {
    const ctx = createBaseCtx({ network: auditNetwork() });
    const store = new ObservatoryStore(ctx);
    await store.addSite({ url: "https://acme.dev" });

    const schedules = registerObservatorySchedules(ctx, store);
    expect(schedules.available).toBe(false);
    expect(schedules.getStatuses()).toEqual({});
    await expect(schedules.runNow("audit")).resolves.toBe(true);
    expect(store.getState().auditRuns[store.getActiveSite()!.id]?.length).toBe(1);

    const summary = await runAuditSweep(ctx, store, { reason: "manual" });
    expect(summary.sitesProcessed).toBe(1);
    expect(summary.errors).toEqual([]);
    schedules.dispose();
  });
});

describe("Revoked capability session during storage access", () => {
  const abortedSnapshot = () =>
    new Error(
      "Error invoking remote method 'astravia:plugins:storage:read-snapshot': CapabilityError: Capability invocation aborted: cap.foundation.astravia.storage.read-snapshot",
    );

  it("silently ignores an in-flight readSnapshot aborted by plugin deactivation", async () => {
    const notify = vi.fn();
    const ctx = createBaseCtx({
      storage: {
        readFile: vi.fn(),
        writeFile: vi.fn(),
        readSnapshot: vi.fn(async () => {
          throw abortedSnapshot();
        }),
        commit: vi.fn(async () => ({ revision: "2", changedPaths: ["observatory-state.json"] })),
      },
      ui: { notify, setWorkspaceViewBadge: vi.fn() },
    });
    const store = new ObservatoryStore(ctx);
    await expect(store.ensureLoaded()).resolves.toBeUndefined();
    expect(store.isLoaded()).toBe(true);
    expect(notify).not.toHaveBeenCalled();
  });

  it("still warns on genuine readSnapshot failures", async () => {
    const notify = vi.fn();
    const ctx = createBaseCtx({
      storage: {
        readFile: vi.fn(),
        writeFile: vi.fn(),
        readSnapshot: vi.fn(async () => {
          throw new Error("EACCES: permission denied");
        }),
      },
      ui: { notify, setWorkspaceViewBadge: vi.fn() },
    });
    const store = new ObservatoryStore(ctx);
    await store.ensureLoaded();
    expect(notify).toHaveBeenCalledWith(
      expect.objectContaining({ message: "Failed to load saved SEO & GEO observatory data; starting fresh." }),
    );
  });

  it("silently ignores a commit aborted while saving settings", async () => {
    const notify = vi.fn();
    const ctx = createBaseCtx({
      storage: {
        readFile: vi.fn(async () => null),
        writeFile: vi.fn(),
        readSnapshot: vi.fn(async () => ({ revision: "1", files: { "observatory-state.json": null } })),
        commit: vi.fn(async () => {
          throw new Error("CapabilityError: Capability invocation aborted: cap.foundation.astravia.storage.commit");
        }),
      },
      ui: { notify, setWorkspaceViewBadge: vi.fn() },
    });
    const store = new ObservatoryStore(ctx);
    await store.ensureLoaded();
    await store.updateScheduleSetting("audit", { enabled: true, timing: { kind: "every", hours: 6 } });
    await store.ensureLoaded();
    expect(notify).not.toHaveBeenCalled();
  });
});
