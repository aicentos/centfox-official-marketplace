// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { SlsWorkbench } from "../features/sls/components/sls-workbench";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

describe("SlsWorkbench", () => {
  it("loads projects and logstores then queries logs with get-logs-v2", async () => {
    const { runtime, calls, notify } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "sls" && args[1] === "list-project") {
          return { stdout: JSON.stringify({ projects: [{ projectName: "prod-log" }, { projectName: "test-log" }] }) };
        }
        if (args[0] === "sls" && args[1] === "list-log-stores") {
          return { stdout: JSON.stringify({ logstores: ["app-logs", "audit-logs"] }) };
        }
        if (args[0] === "sls" && args[1] === "get-logs-v2") {
          return {
            stdout: JSON.stringify({
              meta: { count: 2, progress: "Complete" },
              data: [
                { __time__: 1700000000, level: "ERROR", message: "boom" },
                { __time__: 1700000060, level: "INFO", message: "ok" },
              ],
            }),
          };
        }
        return undefined;
      },
    });

    render(<SlsWorkbench runtime={runtime} notify={notify} t={makeT()} />);
    await screen.findByText("Connected");

    fireEvent.click(screen.getByRole("button", { name: "Load projects" }));
    await screen.findByRole("option", { name: "test-log" });
    const projectSelect = screen.getByLabelText("Project") as HTMLSelectElement;
    expect(projectSelect.value).toBe("prod-log");
    fireEvent.change(projectSelect, { target: { value: "test-log" } });
    expect(projectSelect.value).toBe("test-log");

    fireEvent.click(screen.getByRole("button", { name: "Load logstores" }));
    const logstoreSelect = screen.getByLabelText("Logstore") as HTMLSelectElement;
    await waitFor(() => expect(logstoreSelect.value).toBe("app-logs"));

    fireEvent.click(screen.getByRole("button", { name: "Query logs" }));
    expect(await screen.findByText("boom")).toBeTruthy();
    expect(screen.getByText("ERROR")).toBeTruthy();
    expect(screen.getByText("Complete")).toBeTruthy();

    const queryCall = calls.find((args) => args[1] === "get-logs-v2");
    expect(queryCall).toEqual(
      expect.arrayContaining([
        "sls",
        "get-logs-v2",
        "--project",
        "test-log",
        "--logstore",
        "app-logs",
        "--query",
        "*",
        "--line",
        "100",
        "--offset",
        "0",
        "--reverse",
        "true",
      ]),
    );
    expect(calls.some((args) => args[1] === "get-logs")).toBe(false);
    expect(notify).not.toHaveBeenCalled();
  });

  it("keeps the query button disabled until a logstore is selected", async () => {
    const { runtime } = createTestRuntime({ onCommand: () => undefined });
    render(<SlsWorkbench runtime={runtime} notify={undefined} t={makeT()} />);
    await screen.findByText("Connected");
    const button = () => screen.getByRole("button", { name: "Query logs" }) as HTMLButtonElement;
    expect(button().disabled).toBe(true);
  });
});
