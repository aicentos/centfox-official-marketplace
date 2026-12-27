// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DmsWorkbench } from "../features/dms/components/dms-workbench";
import type { DmsGatewayClient, DmsGatewayConfigState, DmsGatewayExecuteResult } from "../shared/dms-gateway";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

function gatewayState(overrides: Partial<DmsGatewayConfigState> = {}): DmsGatewayConfigState {
  return {
    agentId: "agent-1",
    catalog: "catalog_a",
    database: "orders",
    region: "cn-hangzhou",
    hasAccessToken: true,
    configured: true,
    persistence: "persistent",
    storageAvailable: true,
    secretsAvailable: true,
    ...overrides,
  };
}

function createMockGateway(options: {
  state?: Partial<DmsGatewayConfigState>;
  execute?: (input: { region: string; sql: string }) => Promise<DmsGatewayExecuteResult> | DmsGatewayExecuteResult;
} = {}) {
  let state = gatewayState(options.state);
  const execute = vi.fn(async (input: { region: string; sql: string }): Promise<DmsGatewayExecuteResult> => {
    if (options.execute) return await options.execute(input);
    return {
      ok: true,
      results: [
        {
          success: true,
          message: null,
          columns: ["id", "name"],
          rows: [
            ["1", "Alice"],
            ["2", "Bob"],
          ],
          rowCount: 2,
        },
      ],
      errorMessage: null,
      errorCode: null,
      traceId: null,
      httpStatus: 200,
    };
  });
  const saveConfig = vi.fn(async (input: { agentId: string; catalog: string; database: string; region: string; accessToken?: string }) => {
    state = gatewayState({
      agentId: input.agentId,
      catalog: input.catalog,
      database: input.database,
      region: input.region,
      hasAccessToken: Boolean(input.accessToken) || state.hasAccessToken,
      configured: true,
      persistence: "persistent",
    });
    return { ok: true, config: state };
  });
  const loadConfig = vi.fn(async () => state);
  const client: DmsGatewayClient = { loadConfig, saveConfig, execute };
  return { client, loadConfig, saveConfig, execute, setState(next: Partial<DmsGatewayConfigState>) { state = gatewayState({ ...state, ...next }); } };
}

const tenantAndSearchHandler = (args: string[]) => {
  if (args[0] === "dms-enterprise" && args[1] === "get-user-active-tenant") {
    return { stdout: JSON.stringify({ Success: true, Tenant: { Tid: 42 } }) };
  }
  if (args[0] === "dms-enterprise" && args[1] === "search-database") {
    return {
      stdout: JSON.stringify({
        Success: true,
        SearchDatabaseList: {
          SearchDatabase: [
            { DatabaseId: 9, SchemaName: "orders", DbType: "MySQL", Host: "h", Port: 3306 },
          ],
        },
      }),
    };
  }
  return undefined;
};

describe("DmsWorkbench", () => {
  it("loads the tenant, searches a database and runs a read-only query through the Agent Data Gateway", async () => {
    const { runtime, calls, notify } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway();
    render(<DmsWorkbench runtime={runtime} notify={notify} t={makeT()} dmsGateway={gateway.client} />);

    expect(await screen.findByTestId("dms-tenant-id")).toHaveProperty("textContent", "42");

    fireEvent.change(screen.getByLabelText("Database keyword"), { target: { value: "orders" } });
    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));

    const row = await screen.findByText("orders");
    fireEvent.click(row);

    expect((screen.getByLabelText("SQL statement") as HTMLTextAreaElement).value).toBe("SHOW TABLES");
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));

    expect(await screen.findByText("Alice")).toBeTruthy();
    expect(screen.getByText("Bob")).toBeTruthy();
    expect(screen.getByText("id")).toBeTruthy();

    expect(gateway.execute).toHaveBeenCalledTimes(1);
    expect(gateway.execute).toHaveBeenCalledWith({ region: "cn-hangzhou", sql: "SHOW TABLES" });
    expect(calls.some((args) => args[1] === "execute-script")).toBe(false);
    expect(notify).not.toHaveBeenCalled();
  });

  it("prompts for gateway configuration and does not execute when the gateway is not configured", async () => {
    const { runtime, calls } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({ state: { configured: false, hasAccessToken: false, agentId: "", catalog: "" } });
    render(<DmsWorkbench runtime={runtime} t={makeT()} dmsGateway={gateway.client} />);
    await screen.findByTestId("dms-tenant-id");

    fireEvent.click(screen.getByRole("button", { name: "Run query" }));

    const prompt = await screen.findByTestId("dms-gateway-prompt");
    expect(prompt.textContent).toContain("Configure the Agent Data Gateway first");
    expect(gateway.execute).not.toHaveBeenCalled();
    expect(calls.some((args) => args[1] === "execute-script")).toBe(false);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByLabelText("AgentId")));
  });

  it("saves the gateway configuration with a password AccessToken and never echoes the token", async () => {
    const { runtime } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({ state: { configured: false, hasAccessToken: false, agentId: "", catalog: "" } });
    render(<DmsWorkbench runtime={runtime} t={makeT()} dmsGateway={gateway.client} />);
    await screen.findByTestId("dms-tenant-id");

    const tokenInput = screen.getByLabelText("AccessToken") as HTMLInputElement;
    expect(tokenInput.type).toBe("password");
    fireEvent.change(screen.getByLabelText("AgentId"), { target: { value: "agent-7" } });
    fireEvent.change(screen.getByLabelText("Catalog name"), { target: { value: "cat_prod" } });
    fireEvent.change(screen.getByLabelText("Default database (optional)"), { target: { value: "orders" } });
    fireEvent.change(tokenInput, { target: { value: "tok-value-1" } });

    fireEvent.click(screen.getByRole("button", { name: "Save configuration" }));

    await waitFor(() =>
      expect(gateway.saveConfig).toHaveBeenCalledWith({
        agentId: "agent-7",
        catalog: "cat_prod",
        database: "orders",
        region: "cn-hangzhou",
        accessToken: "tok-value-1",
      }),
    );
    await waitFor(() => expect(screen.getByTestId("dms-gateway-status").textContent).toContain("Configured"));
    expect((screen.getByLabelText("AccessToken") as HTMLInputElement).value).toBe("");
    expect(document.body.textContent).not.toContain("tok-value-1");

    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    await waitFor(() => expect(gateway.execute).toHaveBeenCalledWith({ region: "cn-hangzhou", sql: "SHOW TABLES" }));
  });

  it("shows the permission-missing state when persistence permissions are absent", async () => {
    const { runtime } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({
      state: { persistence: "memory", storageAvailable: false, secretsAvailable: false },
    });
    render(<DmsWorkbench runtime={runtime} t={makeT()} dmsGateway={gateway.client} />);
    expect(await screen.findByTestId("dms-gateway-status")).toHaveProperty("textContent", "Permissions missing");
    expect(screen.getByTestId("dms-gateway-degraded").textContent).toContain("kept in memory only");
  });

  it("blocks write SQL on the client and explains where to run it", async () => {
    const { runtime, calls } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway();
    render(<DmsWorkbench runtime={runtime} notify={undefined} t={makeT()} dmsGateway={gateway.client} />);
    await screen.findByTestId("dms-tenant-id");

    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));
    fireEvent.click(await screen.findByText("orders"));

    fireEvent.change(screen.getByLabelText("SQL statement"), { target: { value: "DROP TABLE orders" } });
    expect(await screen.findByText(/Only read-only statements are allowed/)).toBeTruthy();
    const runButton = screen.getByRole("button", { name: "Run query" }) as HTMLButtonElement;
    expect(runButton.disabled).toBe(true);
    expect(gateway.execute).not.toHaveBeenCalled();
    expect(calls.some((args) => args[1] === "execute-script")).toBe(false);
  });

  it("shows an inline error and notifies when the tenant lookup fails", async () => {
    const { runtime, notify } = createTestRuntime({
      onCommand: () => ({ exitCode: 1, stderr: "Forbidden.RAM: NoPermission" }),
    });
    const gateway = createMockGateway();
    render(<DmsWorkbench runtime={runtime} notify={notify} t={makeT()} dmsGateway={gateway.client} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Forbidden.RAM");
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect((notify.mock.calls[0][0] as { variant?: string }).variant).toBe("error");
  });

  it("keeps manual Catalog/database input with a clear hint when database search fails", async () => {
    const { runtime, notify } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "get-user-active-tenant") return { stdout: JSON.stringify({ Success: true, Tenant: { Tid: 1 } }) };
        if (args[1] === "search-database") return { exitCode: 1, stderr: "ExecuteScript OpenAPI已下线" };
        return undefined;
      },
    });
    const gateway = createMockGateway();
    render(<DmsWorkbench runtime={runtime} notify={notify} t={makeT()} dmsGateway={gateway.client} />);
    await screen.findByTestId("dms-tenant-id");
    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));
    expect((await screen.findByText(/enter the Catalog and database manually/i)).textContent).toContain("Agent Data Gateway");
    expect(screen.getByLabelText("Catalog name")).toBeTruthy();
    expect(screen.getByLabelText("Default database (optional)")).toBeTruthy();
  });
});

describe("DmsWorkbench advanced SQL tools", () => {
  async function selectOrders(
    runtime: ReturnType<typeof createTestRuntime>["runtime"],
    gateway: DmsGatewayClient,
    notify?: ReturnType<typeof createTestRuntime>["notify"],
    ai?: unknown,
  ) {
    render(<DmsWorkbench runtime={runtime} notify={notify} ai={ai as never} t={makeT()} dmsGateway={gateway} />);
    await screen.findByTestId("dms-tenant-id");
    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));
    fireEvent.click(await screen.findByText("orders"));
  }

  it("applies SQL templates, shows database details and copies SQL", async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { runtime, notify } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway();
    await selectOrders(runtime, gateway.client, notify);

    expect(screen.getByTestId("dms-db-detail").textContent).toContain("orders");
    expect(screen.getByTestId("dms-db-detail").textContent).toContain("9");
    expect(screen.getByTestId("dms-db-detail").textContent).toContain("h:3306");

    const template = screen.getByLabelText("SQL template") as HTMLSelectElement;
    fireEvent.change(template, { target: { value: "select" } });
    expect((screen.getByLabelText("SQL statement") as HTMLTextAreaElement).value).toBe("SELECT * FROM table LIMIT 20");
    fireEvent.change(template, { target: { value: "showCreate" } });
    expect((screen.getByLabelText("SQL statement") as HTMLTextAreaElement).value).toBe("SHOW CREATE TABLE");
    fireEvent.change(template, { target: { value: "explain" } });
    expect((screen.getByLabelText("SQL statement") as HTMLTextAreaElement).value).toBe("EXPLAIN");

    fireEvent.click(screen.getByRole("button", { name: "Copy SQL" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("EXPLAIN"));
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
    expect(screen.getByTestId("dms-sql-gutter").textContent).toContain("1");
  });

  it("runs with Cmd/Ctrl+Enter, records history with duration and reloads clicked entries", async () => {
    const { runtime } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({
      execute: () => ({
        ok: true,
        results: [
          { success: true, message: null, columns: ["id"], rows: [["1"]], rowCount: 1 },
        ],
        errorMessage: null,
        errorCode: null,
        traceId: null,
        httpStatus: 200,
      }),
    });
    await selectOrders(runtime, gateway.client);
    const editor = screen.getByLabelText("SQL statement") as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: "SELECT 1" } });
    fireEvent.keyDown(editor, { key: "Enter", metaKey: true });

    await waitFor(() => expect(gateway.execute).toHaveBeenCalledWith({ region: "cn-hangzhou", sql: "SELECT 1" }));
    const history = await screen.findByTestId("dms-history");
    expect(history.textContent).toContain("SELECT 1");
    expect(history.textContent).toContain("Success");
    expect(history.textContent).toContain("ms");
    expect(screen.getByText("Duration")).toBeTruthy();

    fireEvent.change(editor, { target: { value: "SHOW TABLES" } });
    fireEvent.click(screen.getByRole("button", { name: /SELECT 1/ }));
    expect((screen.getByLabelText("SQL statement") as HTMLTextAreaElement).value).toBe("SELECT 1");
  });

  it("switches between multiple result sets and copies them as CSV and JSON", async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { runtime, notify } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({
      execute: () => ({
        ok: true,
        results: [
          { success: true, message: null, columns: ["id", "name"], rows: [["1", "Alice"]], rowCount: 1 },
          { success: true, message: null, columns: ["total"], rows: [["99"]], rowCount: 1 },
        ],
        errorMessage: null,
        errorCode: null,
        traceId: null,
        httpStatus: 200,
      }),
    });
    await selectOrders(runtime, gateway.client, notify);
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    expect(await screen.findByText("Alice")).toBeTruthy();
    expect(screen.getByRole("tab", { name: "Result set 1" }).getAttribute("aria-selected")).toBe("true");

    fireEvent.click(screen.getByRole("tab", { name: "Result set 2" }));
    expect(screen.getByText("total")).toBeTruthy();
    expect(screen.queryByText("Alice")).toBeNull();

    fireEvent.click(screen.getByRole("button", { name: "Copy CSV" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith("total\n99"));

    fireEvent.click(screen.getByRole("button", { name: "Copy JSON" }));
    await waitFor(() => {
      const jsonCall = writeText.mock.calls.find((call) => String(call[0]).trim().startsWith("["));
      expect(jsonCall).toBeTruthy();
      expect(JSON.parse(String(jsonCall?.[0]))).toEqual([{ total: "99" }]);
    });
    expect(notify).toHaveBeenCalledWith(expect.objectContaining({ variant: "success" }));
  });

  it("shows a clear failure state with errorCode and traceId and failure history when the gateway errors", async () => {
    const { runtime } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({
      execute: () => ({
        ok: false,
        results: [],
        errorMessage: "SQL syntax error · errorCode: InvalidSQL · traceId: trace-77 · HTTP 400",
        errorCode: "InvalidSQL",
        traceId: "trace-77",
        httpStatus: 400,
        errorKind: "gateway",
      }),
    });
    await selectOrders(runtime, gateway.client);
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    const resultSection = (await screen.findByText("Query failed")).closest("section") as HTMLElement;
    expect(resultSection.textContent).toContain("SQL syntax error");
    expect(resultSection.textContent).toContain("InvalidSQL");
    expect(resultSection.textContent).toContain("trace-77");
    expect((await screen.findByTestId("dms-history")).textContent).toContain("Failed");
  });

  it("shows the OK empty state when the gateway returns no result set", async () => {
    const { runtime } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({
      execute: () => ({
        ok: true,
        results: [],
        errorMessage: null,
        errorCode: null,
        traceId: null,
        httpStatus: 200,
      }),
    });
    await selectOrders(runtime, gateway.client);
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    expect(await screen.findByText("No result sets")).toBeTruthy();
  });

  it("builds DMS AI prompts with the selected database, SQL and result summary", async () => {
    const ai = {
      insertText: vi.fn((_text: string) => true),
      sendPrompt: vi.fn(async (_text: string) => "sent" as const),
    };
    const { runtime } = createTestRuntime({ onCommand: tenantAndSearchHandler });
    const gateway = createMockGateway({
      execute: () => ({
        ok: true,
        results: [{ success: true, message: null, columns: ["id"], rows: [["1"]], rowCount: 1 }],
        errorMessage: null,
        errorCode: null,
        traceId: null,
        httpStatus: 200,
      }),
    });
    await selectOrders(runtime, gateway.client, undefined, ai);
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    await screen.findByText("id");

    fireEvent.click(screen.getByRole("button", { name: "Fill into chat: AI optimize SQL" }));
    expect(ai.insertText).toHaveBeenCalledTimes(1);
    const optimizePrompt = String(ai.insertText.mock.calls[0][0]);
    expect(optimizePrompt).toContain("catalog_a.orders");
    expect(optimizePrompt).toContain("SHOW TABLES");

    fireEvent.click(screen.getByRole("button", { name: "Send to Astravia: AI explain results" }));
    await waitFor(() => expect(ai.sendPrompt).toHaveBeenCalledTimes(1));
    const explainPrompt = String(ai.sendPrompt.mock.calls[0][0]);
    expect(explainPrompt).toContain("1 Result sets / 1 Rows");

    expect(screen.getByRole("button", { name: "Send to Astravia: AI generate inspection SQL" })).toBeTruthy();

    // The editor toolbar exposes quick AI optimize / fix actions that fill the host chat input.
    ai.insertText.mockClear();
    fireEvent.click(screen.getByRole("button", { name: "AI optimize" }));
    expect(ai.insertText).toHaveBeenCalledTimes(1);
    expect(String(ai.insertText.mock.calls[0][0])).toContain("catalog_a.orders");
    fireEvent.click(screen.getByRole("button", { name: "AI fix" }));
    expect(ai.insertText).toHaveBeenCalledTimes(2);
  });
});
