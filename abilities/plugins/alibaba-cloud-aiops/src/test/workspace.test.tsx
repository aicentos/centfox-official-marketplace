// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { WorkspaceShell } from "../features/workspace/components/workspace-shell";
import { createTestRuntime, makeT } from "./test-support";

afterEach(cleanup);

const session = {
  mode: "oauth" as const,
  profile: "ops",
  region: "cn-hangzhou",
  accountId: "1234567890123456",
  identityType: "RAMUser",
  siteType: "CN" as const,
  lastLoginAt: 1700000000000,
};

describe("WorkspaceShell", () => {
  it("opens on the overview and switches products from the cards and sidebar", async () => {
    const { runtime, notify } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "dms-enterprise" && args[1] === "get-user-active-tenant") {
          return { stdout: JSON.stringify({ Success: true, Tenant: { Tid: 1 } }) };
        }
        if (args[0] === "ossutil" && args[2] === "list-buckets") {
          return { stdout: JSON.stringify({ Buckets: { Bucket: [] } }) };
        }
        return undefined;
      },
    });

    render(<WorkspaceShell t={makeT()} runtime={runtime} notify={notify} session={session} onLogout={() => undefined} />);

    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
    expect(screen.getAllByRole("button", { name: /^Open / })).toHaveLength(6);
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("ops");
    expect(screen.getByTestId("workspace-account-mode").textContent).toContain("Browser OAuth");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("cn-hangzhou");
    expect(screen.getByTestId("workspace-account-region").textContent).toContain("RAMUser");
    expect(screen.getByText(/For complex scenarios/)).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: /Data Management Service/ }));
    expect(await screen.findByRole("heading", { name: "Data Management Service (DMS)" })).toBeTruthy();
    expect(await screen.findByTestId("dms-tenant-id")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "OSS" }));
    expect(await screen.findByRole("heading", { name: "Object Storage Service (OSS)" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Load buckets" }));
    expect(await screen.findByText("No buckets in this region")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Overview" }));
    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
  });
});
