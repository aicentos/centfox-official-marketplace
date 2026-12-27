// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("offers context-aware AI suggestions on the overview with insert and send actions", async () => {
    const { runtime } = createTestRuntime({ onCommand: () => undefined });
    const ai = {
      insertText: vi.fn((_text: string) => true),
      sendPrompt: vi.fn(async (_text: string) => "sent" as const),
    };
    render(
      <WorkspaceShell
        t={makeT()}
        runtime={runtime}
        ai={ai}
        session={session}
        onLogout={() => undefined}
      />,
    );
    const section = screen.getByTestId("overview-ai-section");
    expect(section.textContent).toContain("Inspect ECS instances");
    expect(section.textContent).toContain("Analyze RDS slow queries");
    expect(section.textContent).toContain("Inventory OSS objects");

    fireEvent.click(screen.getByRole("button", { name: "Fill into chat: Inspect ECS instances" }));
    expect(ai.insertText).toHaveBeenCalledTimes(1);
    expect(String(ai.insertText.mock.calls[0][0])).toContain("cn-hangzhou");
    expect(String(ai.insertText.mock.calls[0][0])).toContain("1234567890123456");

    fireEvent.click(screen.getByRole("button", { name: "Send to Astravia: Analyze RDS slow queries" }));
    expect(ai.sendPrompt).toHaveBeenCalledTimes(1);
  });

  it("shows the design facts and session card on the overview without a separate AI page", async () => {
    const { runtime } = createTestRuntime({ onCommand: () => undefined });
    render(<WorkspaceShell t={makeT()} runtime={runtime} session={session} onLogout={() => undefined} />);
    expect(screen.getByText("Current identity")).toBeTruthy();
    expect(screen.getAllByText("Account ID").length).toBeGreaterThan(0);
    expect(screen.getByText("Profile · Site")).toBeTruthy();
    expect(screen.getAllByText("Sign-in method").length).toBeGreaterThan(0);
    expect(screen.getByText("Session & credentials")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "AI collaboration" })).toBeNull();
    // The only AI entry points are context prompts for the host conversation, not a separate page.
    expect(screen.getByRole("button", { name: "Ask Astravia" })).toBeTruthy();
  });

  it("turns the top Ask Astravia action into a context prompt for the host conversation", async () => {
    const { runtime } = createTestRuntime({ onCommand: () => undefined });
    const ai = {
      insertText: vi.fn((_text: string) => true),
      sendPrompt: vi.fn(async (_text: string) => "sent" as const),
    };
    render(<WorkspaceShell t={makeT()} runtime={runtime} ai={ai} session={session} onLogout={() => undefined} />);
    fireEvent.click(screen.getByRole("button", { name: "Ask Astravia" }));
    expect(ai.insertText).toHaveBeenCalledTimes(1);
    const prompt = String(ai.insertText.mock.calls[0][0]);
    expect(prompt).toContain("ops");
    expect(prompt).toContain("cn-hangzhou");
    expect(prompt).toContain("1234567890123456");
    expect(prompt).toContain("RAMUser");
    expect(screen.getByRole("heading", { name: "Overview" })).toBeTruthy();
  });

  it("adds product-specific AI actions in every product workbench", async () => {
    const { runtime } = createTestRuntime({
      onCommand: (args) => {
        if (args[0] === "dms-enterprise" && args[1] === "get-user-active-tenant") {
          return { stdout: JSON.stringify({ Success: true, Tenant: { Tid: 1 } }) };
        }
        return undefined;
      },
    });
    const ai = {
      insertText: vi.fn((_text: string) => true),
      sendPrompt: vi.fn(async (_text: string) => "sent" as const),
    };
    render(<WorkspaceShell t={makeT()} runtime={runtime} ai={ai} session={session} onLogout={() => undefined} />);
    const expected = [
      ["DMS", "dms-ai-bar"],
      ["OSS", "oss-ai-bar"],
      ["ECS", "ecs-ai-bar"],
      ["RDS", "rds-ai-bar"],
      ["SLS", "sls-ai-bar"],
      ["RAM", "ram-ai-bar"],
    ] as const;
    for (const [label, testId] of expected) {
      fireEvent.click(screen.getByRole("button", { name: label }));
      expect(await screen.findByTestId(testId)).toBeTruthy();
    }
  });
});
