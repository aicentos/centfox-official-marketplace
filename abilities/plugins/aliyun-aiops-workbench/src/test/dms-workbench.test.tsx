// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { DmsWorkbench } from "../features/dms/components/dms-workbench";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

describe("DmsWorkbench", () => {
  it("loads the tenant, searches a database and runs a read-only query", async () => {
    const { runtime, calls, notify } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "dms-enterprise" && args[1] === "get-user-active-tenant") {
          return { stdout: JSON.stringify({ Success: true, Tenant: { Tid: 987654 } }) };
        }
        if (args[0] === "dms-enterprise" && args[1] === "search-database") {
          return {
            stdout: JSON.stringify({
              Success: true,
              SearchDatabaseList: {
                SearchDatabase: [
                  { DatabaseId: 101, SchemaName: "orders", DbType: "MySQL", Host: "rm-1.mysql.rds.aliyuncs.com", Port: 3306 },
                ],
              },
            }),
          };
        }
        if (args[0] === "dms-enterprise" && args[1] === "execute-script") {
          return {
            stdout: JSON.stringify({
              Success: true,
              Results: {
                Results: [
                  {
                    Success: true,
                    ColumnNames: ["id", "name"],
                    RowCount: 2,
                    Rows: { Row: [{ RowValue: ["1", "Alice"] }, { RowValue: ["2", "Bob"] }] },
                  },
                ],
              },
            }),
          };
        }
        return undefined;
      },
    });

    render(<DmsWorkbench runtime={runtime} notify={notify} t={makeT()} />);

    expect(await screen.findByTestId("dms-tenant-id")).toHaveProperty("textContent", "987654");

    fireEvent.change(screen.getByLabelText("Database keyword"), { target: { value: "orders" } });
    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));

    const row = await screen.findByText("orders");
    fireEvent.click(row);

    expect((screen.getByLabelText("SQL statement") as HTMLTextAreaElement).value).toBe("SHOW TABLES");
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));

    expect(await screen.findByText("Alice")).toBeTruthy();
    expect(screen.getByText("Bob")).toBeTruthy();
    expect(screen.getByText("id")).toBeTruthy();

    const executeCall = calls.find((args) => args[1] === "execute-script");
    expect(executeCall).toContain("--script");
    expect(executeCall).toContain("SHOW TABLES");
    expect(executeCall).toContain("--db-id");
    expect(executeCall).toContain("101");
    expect(executeCall).toContain("--tid");
    expect(executeCall).toContain("987654");
    expect(notify).not.toHaveBeenCalled();
  });

  it("blocks write SQL on the client and explains where to run it", async () => {
    const { runtime, calls } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "get-user-active-tenant") return { stdout: JSON.stringify({ Success: true, Tenant: { Tid: 1 } }) };
        if (args[1] === "search-database") {
          return {
            stdout: JSON.stringify({
              Success: true,
              SearchDatabaseList: { SearchDatabase: [{ DatabaseId: 7, SchemaName: "orders", DbType: "MySQL", Host: "h", Port: 3306 }] },
            }),
          };
        }
        return undefined;
      },
    });
    render(<DmsWorkbench runtime={runtime} notify={undefined} t={makeT()} />);
    await screen.findByTestId("dms-tenant-id");

    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));
    fireEvent.click(await screen.findByText("orders"));

    fireEvent.change(screen.getByLabelText("SQL statement"), { target: { value: "DROP TABLE orders" } });
    expect(await screen.findByText(/Only read-only statements are allowed/)).toBeTruthy();
    const runButton = screen.getByRole("button", { name: "Run query" }) as HTMLButtonElement;
    expect(runButton.disabled).toBe(true);
    expect(calls.some((args) => args[1] === "execute-script")).toBe(false);
  });

  it("shows an inline error and notifies when the tenant lookup fails", async () => {
    const { runtime, notify } = createTestRuntime({
      onCommand: () => ({ exitCode: 1, stderr: "Forbidden.RAM: NoPermission" }),
    });
    render(<DmsWorkbench runtime={runtime} notify={notify} t={makeT()} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Forbidden.RAM");
    await waitFor(() => expect(notify).toHaveBeenCalled());
    expect((notify.mock.calls[0][0] as { variant?: string }).variant).toBe("error");
  });
});

describe("DmsWorkbench advanced SQL tools", () => {
  const baseHandler = (args: string[]) => {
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

  async function selectOrders(runtime: ReturnType<typeof createTestRuntime>["runtime"], notify?: ReturnType<typeof createTestRuntime>["notify"], ai?: unknown) {
    render(<DmsWorkbench runtime={runtime} notify={notify} ai={ai as never} t={makeT()} />);
    await screen.findByTestId("dms-tenant-id");
    fireEvent.click(screen.getByRole("button", { name: "Search databases" }));
    fireEvent.click(await screen.findByText("orders"));
  }

  it("applies SQL templates, shows database details and copies SQL", async () => {
    const writeText = vi.fn(async (_text: string) => undefined);
    Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
    const { runtime, notify } = createTestRuntime({ onCommand: baseHandler });
    await selectOrders(runtime, notify);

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
    const { runtime, calls } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "execute-script") {
          return {
            stdout: JSON.stringify({
              Success: true,
              Results: { Results: [{ Success: true, ColumnNames: ["id"], Rows: { Row: [{ RowValue: ["1"] }] } }] },
            }),
          };
        }
        return baseHandler(args);
      },
    });
    await selectOrders(runtime);
    const editor = screen.getByLabelText("SQL statement") as HTMLTextAreaElement;
    fireEvent.change(editor, { target: { value: "SELECT 1" } });
    fireEvent.keyDown(editor, { key: "Enter", metaKey: true });

    await waitFor(() => expect(calls.some((args) => args[1] === "execute-script")).toBe(true));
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
    const { runtime, notify } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "execute-script") {
          return {
            stdout: JSON.stringify({
              Success: true,
              Results: {
                Results: [
                  { Success: true, ColumnNames: ["id", "name"], Rows: { Row: [{ RowValue: ["1", "Alice"] }] } },
                  { Success: true, ColumnNames: ["total"], Rows: { Row: [{ RowValue: ["99"] }] } },
                ],
              },
            }),
          };
        }
        return baseHandler(args);
      },
    });
    await selectOrders(runtime, notify);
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

  it("shows a clear failure state and failure history when the query fails", async () => {
    const { runtime } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "execute-script") {
          return { stdout: JSON.stringify({ Success: false, ErrorMessage: "Unknown column 'foo'" }) };
        }
        return baseHandler(args);
      },
    });
    await selectOrders(runtime);
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    const resultSection = (await screen.findByText("Query failed")).closest("section") as HTMLElement;
    expect(resultSection.textContent).toContain("Unknown column 'foo'");
    expect((await screen.findByTestId("dms-history")).textContent).toContain("Failed");
  });

  it("builds DMS AI prompts with the selected database, SQL and result summary", async () => {
    const ai = {
      insertText: vi.fn((_text: string) => true),
      sendPrompt: vi.fn(async (_text: string) => "sent" as const),
    };
    const { runtime } = createTestRuntime({
      onCommand: (args) => {
        if (args[1] === "execute-script") {
          return {
            stdout: JSON.stringify({
              Success: true,
              Results: { Results: [{ Success: true, ColumnNames: ["id"], Rows: { Row: [{ RowValue: ["1"] }] } }] },
            }),
          };
        }
        return baseHandler(args);
      },
    });
    await selectOrders(runtime, undefined, ai);
    fireEvent.click(screen.getByRole("button", { name: "Run query" }));
    await screen.findByText("id");

    fireEvent.click(screen.getByRole("button", { name: "Fill into chat: AI optimize SQL" }));
    expect(ai.insertText).toHaveBeenCalledTimes(1);
    const optimizePrompt = String(ai.insertText.mock.calls[0][0]);
    expect(optimizePrompt).toContain("orders");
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
    expect(String(ai.insertText.mock.calls[0][0])).toContain("orders");
    fireEvent.click(screen.getByRole("button", { name: "AI fix" }));
    expect(ai.insertText).toHaveBeenCalledTimes(2);
  });
});
