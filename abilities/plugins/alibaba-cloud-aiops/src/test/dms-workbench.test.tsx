// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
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
