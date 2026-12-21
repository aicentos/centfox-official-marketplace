import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBillionContext, type BillionContext } from "../src/billion-context";
import { BillionContextTurnCard } from "../src/features/conversation/components/billion-context-turn-card";
import { DEEPSEEK, fixture } from "./helpers";

vi.mock("@astravia-org/plugin-sdk", () => {
  const t = (key: string, values?: Record<string, unknown>) =>
    values ? `${key} ${Object.values(values).join(" ")}` : key;
  return { useTranslation: () => ({ t }) };
});

let active: BillionContext | undefined;
afterEach(async () => { cleanup(); await active?.dispose(); active = undefined; });

describe("conversation turn card", () => {
  it("fills the conversation column and shows savings details", async () => {
    const f = fixture({ providers: [DEEPSEEK], switchedOn: ["deepseek"] });
    f.setOverview({
      overview: {
        sessions: 1, requests: 14, inputTokens: 100000, grossSavedTotal: 8049, netSavedTotal: 7600, foldsTotal: 2, hitPct: 91,
        recent: []
      },
      version: "0.1.219",
      origin: "127.0.0.1:41000"
    });
    active = createBillionContext(f.context);
    const { container } = render(<BillionContextTurnCard billionContext={active} />);

    expect(await screen.findByText(/turnCard\.saved .* · turnCard\.folds\.other 2/u)).toBeTruthy();
    expect(screen.getByText("turnCard.net 7.6k")).toBeTruthy();
    expect(screen.getByText("turnCard.requests.other 14")).toBeTruthy();
    expect(screen.getByText("turnCard.hit 91")).toBeTruthy();
    expect(container.firstElementChild?.className).toContain("w-full");
    expect(container.querySelector(".max-w-3xl, .px-4")).toBeNull();
  });

  it("opens the overview and hides when no provider is switched on", async () => {
    const f = fixture({ providers: [DEEPSEEK], switchedOn: ["deepseek"] });
    active = createBillionContext(f.context);
    const { container } = render(<BillionContextTurnCard billionContext={active} />);

    await userEvent.setup().click(await screen.findByRole("button", { name: "turnCard.open" }));
    expect(f.ui.openWorkspaceView).toHaveBeenCalledWith("overview");
  });

  it("stays hidden when no provider is switched on", async () => {
    const off = fixture({ providers: [DEEPSEEK] });
    active = createBillionContext(off.context);
    const { container } = render(<BillionContextTurnCard billionContext={active} />);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(container.firstChild).toBeNull();
  });
});
