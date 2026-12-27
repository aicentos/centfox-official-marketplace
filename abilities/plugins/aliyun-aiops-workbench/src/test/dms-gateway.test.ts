import { describe, expect, it, vi } from "vitest";
import {
  DMS_GATEWAY_HOSTS,
  DMS_GATEWAY_TOKEN_SECRET_KEY,
  buildDmsGatewayBody,
  buildDmsGatewaySchema,
  buildDmsGatewayUrl,
  createDmsGatewayClient,
  dmsGatewayHost,
  formatDmsGatewayError,
  parseDmsGatewayResponse,
  redactDmsSecret,
  type DmsGatewayContext,
} from "../shared/dms-gateway";

describe("DMS Agent Data Gateway pure helpers", () => {
  it("maps every supported region to its gateway host and falls back to the same pattern", () => {
    const regions = [
      "cn-hangzhou",
      "cn-shanghai",
      "cn-beijing",
      "cn-shenzhen",
      "cn-zhangjiakou",
      "cn-hongkong",
      "ap-southeast-1",
      "ap-southeast-3",
      "ap-northeast-1",
      "cn-guangzhou",
      "cn-wulanchabu",
      "ap-northeast-2",
      "us-west-1",
      "us-east-1",
      "me-east-1",
    ];
    for (const region of regions) {
      expect(DMS_GATEWAY_HOSTS[region]).toBe(`agentic-onequery-${region}.proxy.dms.aliyuncs.com`);
      expect(dmsGatewayHost(region)).toBe(`agentic-onequery-${region}.proxy.dms.aliyuncs.com`);
      expect(buildDmsGatewayUrl(region)).toBe(`https://agentic-onequery-${region}.proxy.dms.aliyuncs.com/service/http`);
    }
    expect(buildDmsGatewayUrl("cn-unknown-1")).toBe("https://agentic-onequery-cn-unknown-1.proxy.dms.aliyuncs.com/service/http");
    expect(buildDmsGatewayUrl("  CN-BEIJING  ")).toBe("https://agentic-onequery-cn-beijing.proxy.dms.aliyuncs.com/service/http");
  });

  it("builds the schema with catalog dots preserved and database optional", () => {
    expect(buildDmsGatewaySchema("my_catalog", "orders")).toBe("my_catalog.orders");
    expect(buildDmsGatewaySchema("my.catalog", "orders")).toBe("my.catalog.orders");
    expect(buildDmsGatewaySchema(" my_catalog ", "")).toBe("my_catalog.");
    expect(buildDmsGatewaySchema("my_catalog")).toBe("my_catalog.");
    expect(() => buildDmsGatewaySchema("   ", "orders")).toThrow();
  });

  it("puts the AccessToken in accessKey and the AgentId in accessSecret", () => {
    const body = buildDmsGatewayBody({
      accessToken: "token-abc",
      agentId: "agent-123",
      catalog: "c1",
      database: "db1",
      sql: "SELECT 1",
    });
    expect(body).toEqual({
      accessKey: "token-abc",
      accessSecret: "agent-123",
      schema: "c1.db1",
      query: "SELECT 1",
    });
  });
});

describe("DMS Agent Data Gateway response parser", () => {
  it("converts a RESULTSET with object rows and columnMetas into columns and string rows", () => {
    const parsed = parseDmsGatewayResponse(
      {
        type: "RESULTSET",
        count: 2,
        columnMetas: [{ name: "order_id" }, { name: "amount" }],
        rows: [
          { order_id: 1001, amount: "12.5" },
          { order_id: 1002, amount: null },
        ],
      },
      200,
    );
    expect(parsed.type).toBe("RESULTSET");
    expect(parsed.error).toBeNull();
    expect(parsed.resultSet).toEqual({
      success: true,
      message: null,
      columns: ["order_id", "amount"],
      rows: [
        ["1001", "12.5"],
        ["1002", ""],
      ],
      rowCount: 2,
    });
  });

  it("falls back to row keys when columnMetas is absent and supports string metas", () => {
    const parsed = parseDmsGatewayResponse({
      type: "resultset",
      columnMetas: ["id", "name"],
      rows: [{ id: 1, name: "Alice" }],
    });
    expect(parsed.type).toBe("RESULTSET");
    expect(parsed.resultSet?.columns).toEqual(["id", "name"]);
    expect(parsed.resultSet?.rows).toEqual([["1", "Alice"]]);
    expect(parsed.resultSet?.rowCount).toBe(1);

    const inferred = parseDmsGatewayResponse({
      type: "RESULTSET",
      rows: [
        { a: 1, b: 2 },
        { b: 3, c: 4 },
      ],
    });
    expect(inferred.type).toBe("RESULTSET");
    expect(inferred.resultSet?.columns).toEqual(["a", "b", "c"]);
    expect(inferred.resultSet?.rows).toEqual([
      ["1", "2", ""],
      ["", "3", "4"],
    ]);
  });

  it("recognises OK responses without a result set", () => {
    expect(parseDmsGatewayResponse({ type: "OK" }, 200)).toEqual({ type: "OK", resultSet: null, error: null });
  });

  it("reads ERROR details from the body even on HTTP 200", () => {
    const parsed = parseDmsGatewayResponse(
      {
        type: "ERROR",
        errorCode: "InvalidAccessKey",
        message: "Token is invalid",
        traceId: "trace-42",
        httpStatus: 401,
      },
      200,
    );
    expect(parsed.type).toBe("ERROR");
    expect(parsed.resultSet).toBeNull();
    expect(parsed.error).toEqual({
      errorCode: "InvalidAccessKey",
      message: "Token is invalid",
      traceId: "trace-42",
      httpStatus: 401,
    });
    expect(formatDmsGatewayError(parsed.error!)).toContain("errorCode: InvalidAccessKey");
    expect(formatDmsGatewayError(parsed.error!)).toContain("traceId: trace-42");
  });

  it("treats non-JSON or empty error bodies as an error and redacts secrets", () => {
    const parsed = parseDmsGatewayResponse("not json", 502);
    expect(parsed.type).toBe("ERROR");
    expect(parsed.error?.httpStatus).toBe(502);
    expect(redactDmsSecret("failed with token-secret-123 inside", "token-secret-123")).toBe("failed with *** inside");
  });
});

interface FakeStore {
  storageFiles: Map<string, string>;
  secrets: Map<string, string>;
  networkCalls: unknown[];
  request: ReturnType<typeof vi.fn>;
}

function makeGatewayContext(options: {
  storage?: boolean;
  secrets?: boolean;
  network?: boolean;
  permissions?: (permission: string) => boolean;
  response?: { ok?: boolean; status?: number; body?: unknown };
  throwNetwork?: Error;
} = {}): FakeStore & { ctx: DmsGatewayContext } {
  const storageFiles = new Map<string, string>();
  const secrets = new Map<string, string>();
  const networkCalls: unknown[] = [];
  const request = vi.fn(async (req: unknown) => {
    networkCalls.push(req);
    if (options.throwNetwork) throw options.throwNetwork;
    return {
      ok: (options.response?.status ?? 200) < 400,
      status: options.response?.status ?? 200,
      statusText: "OK",
      headers: {},
      body: options.response?.body ?? { type: "OK" },
    };
  });
  const ctx: DmsGatewayContext = {
    storage:
      options.storage === false
        ? undefined
        : {
            readFile: async (path) => storageFiles.get(path) ?? null,
            writeFile: async (path, data) => {
              storageFiles.set(path, data);
              return { revision: "r", changedPaths: [path] };
            },
          },
    secrets:
      options.secrets === false
        ? undefined
        : {
            get: async (key) => secrets.get(key),
            set: async (key, value) => {
              secrets.set(key, value);
            },
          },
    network: options.network === false ? undefined : { request: request as never },
    permissions: options.permissions ? { has: options.permissions } : undefined,
  };
  return { storageFiles, secrets, networkCalls, request, ctx };
}

describe("DMS Agent Data Gateway client", () => {
  it("persists only the token in secrets and non-sensitive config in storage", async () => {
    const { ctx, storageFiles, secrets } = makeGatewayContext();
    const client = createDmsGatewayClient(ctx);
    const result = await client.saveConfig({
      agentId: "agent-1",
      catalog: "cat.main",
      database: "orders",
      region: "cn-hangzhou",
      accessToken: "tok-secret-1",
    });
    expect(result.ok).toBe(true);
    expect(result.config).toMatchObject({
      agentId: "agent-1",
      catalog: "cat.main",
      database: "orders",
      hasAccessToken: true,
      configured: true,
      persistence: "persistent",
    });
    expect(JSON.stringify(result.config)).not.toContain("tok-secret-1");
    expect(secrets.get(DMS_GATEWAY_TOKEN_SECRET_KEY)).toBe("tok-secret-1");
    const storedConfig = storageFiles.get("dms-gateway.json") ?? "";
    expect(storedConfig).toContain("cat.main");
    expect(storedConfig).toContain("agent-1");
    expect(storedConfig).not.toContain("tok-secret-1");

    const reloaded = createDmsGatewayClient(ctx);
    const state = await reloaded.loadConfig();
    expect(state).toMatchObject({ agentId: "agent-1", catalog: "cat.main", hasAccessToken: true, configured: true });
  });

  it("keeps a saved token when AccessToken is left blank", async () => {
    const { ctx, secrets } = makeGatewayContext();
    const client = createDmsGatewayClient(ctx);
    await client.saveConfig({ agentId: "a", catalog: "c", database: "", region: "cn-hangzhou", accessToken: "tok-1" });
    const second = await client.saveConfig({ agentId: "a2", catalog: "c2", database: "db", region: "cn-beijing" });
    expect(second.ok).toBe(true);
    expect(second.config.persistence).toBe("persistent");
    expect(secrets.get(DMS_GATEWAY_TOKEN_SECRET_KEY)).toBe("tok-1");
  });

  it("sends the gateway HTTP request with the right URL, headers and body", async () => {
    const store = makeGatewayContext({
      response: {
        status: 200,
        body: {
          type: "RESULTSET",
          count: 1,
          columnMetas: [{ name: "order_id" }],
          rows: [{ order_id: 1001 }],
        },
      },
    });
    const client = createDmsGatewayClient(store.ctx);
    await client.saveConfig({
      agentId: "agent-9",
      catalog: "catalog.a",
      database: "sales",
      region: "cn-shanghai",
      accessToken: "tok-xyz",
    });
    const result = await client.execute({ region: "cn-shanghai", sql: "SELECT order_id FROM orders" });
    expect(result.ok).toBe(true);
    expect(result.results).toEqual([
      {
        success: true,
        message: null,
        columns: ["order_id"],
        rows: [["1001"]],
        rowCount: 1,
      },
    ]);
    expect(store.request).toHaveBeenCalledTimes(1);
    expect(store.networkCalls[0]).toEqual({
      url: "https://agentic-onequery-cn-shanghai.proxy.dms.aliyuncs.com/service/http",
      method: "POST",
      headers: { "Content-Type": "application/json;charset=utf-8" },
      body: {
        type: "json",
        value: {
          accessKey: "tok-xyz",
          accessSecret: "agent-9",
          schema: "catalog.a.sales",
          query: "SELECT order_id FROM orders",
        },
      },
      responseType: "json",
      timeoutMs: 60_000,
    });
  });

  it("returns an OK result without rows", async () => {
    const store = makeGatewayContext({ response: { status: 200, body: { type: "OK" } } });
    const client = createDmsGatewayClient(store.ctx);
    await client.saveConfig({ agentId: "a", catalog: "c", database: "", region: "cn-hangzhou", accessToken: "tok" });
    const result = await client.execute({ region: "cn-hangzhou", sql: "SHOW TABLES" });
    expect(result).toMatchObject({ ok: true, results: [], errorMessage: null });
  });

  it("surfaces gateway ERROR fields and never leaks the AccessToken into errors", async () => {
    const store = makeGatewayContext({
      response: {
        status: 200,
        body: {
          type: "ERROR",
          errorCode: "AccessDenied",
          message: "Agent rejected request with tok-SECRET-999",
          traceId: "trace-1",
          httpStatus: 403,
        },
      },
    });
    const client = createDmsGatewayClient(store.ctx);
    await client.saveConfig({ agentId: "a", catalog: "c", database: "", region: "cn-hangzhou", accessToken: "tok-SECRET-999" });
    const result = await client.execute({ region: "cn-hangzhou", sql: "SELECT 1" });
    expect(result.ok).toBe(false);
    expect(result.errorKind).toBe("gateway");
    expect(result.errorCode).toBe("AccessDenied");
    expect(result.traceId).toBe("trace-1");
    expect(result.httpStatus).toBe(403);
    expect(result.errorMessage).toContain("AccessDenied");
    expect(result.errorMessage).toContain("trace-1");
    expect(result.errorMessage).not.toContain("tok-SECRET-999");
  });

  it("reports network failures without leaking the token", async () => {
    const store = makeGatewayContext({ throwNetwork: new Error("connection failed for tok-net") });
    const client = createDmsGatewayClient(store.ctx);
    await client.saveConfig({ agentId: "a", catalog: "c", database: "", region: "cn-hangzhou", accessToken: "tok-net" });
    const result = await client.execute({ region: "cn-hangzhou", sql: "SELECT 1" });
    expect(result.ok).toBe(false);
    expect(result.errorKind).toBe("network");
    expect(result.errorMessage).toContain("connection failed");
    expect(result.errorMessage).not.toContain("tok-net");
  });

  it("degrades to memory-only config with a permission signal and blocks execution without network.fetch", async () => {
    const store = makeGatewayContext({
      storage: false,
      secrets: false,
      permissions: (permission) => permission !== "network.fetch",
    });
    const client = createDmsGatewayClient(store.ctx);
    const saved = await client.saveConfig({
      agentId: "a",
      catalog: "c",
      database: "",
      region: "cn-hangzhou",
      accessToken: "tok-mem",
    });
    expect(saved.ok).toBe(true);
    expect(saved.config).toMatchObject({
      configured: true,
      persistence: "memory",
      storageAvailable: false,
      secretsAvailable: false,
    });
    const executed = await client.execute({ region: "cn-hangzhou", sql: "SELECT 1" });
    expect(executed.ok).toBe(false);
    expect(executed.errorKind).toBe("permission");
    expect(store.request).not.toHaveBeenCalled();

    const fresh = createDmsGatewayClient(store.ctx);
    const reloaded = await fresh.loadConfig();
    expect(reloaded.configured).toBe(false);
    expect(reloaded.hasAccessToken).toBe(false);
  });

  it("refuses to execute before the gateway is configured", async () => {
    const store = makeGatewayContext();
    const client = createDmsGatewayClient(store.ctx);
    const result = await client.execute({ region: "cn-hangzhou", sql: "SELECT 1" });
    expect(result.ok).toBe(false);
    expect(result.errorKind).toBe("not-configured");
    expect(store.request).not.toHaveBeenCalled();
  });
});
