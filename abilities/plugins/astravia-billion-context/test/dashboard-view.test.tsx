import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createBillionContext, type BillionContext } from "../src/billion-context";
import { BillionContextDashboardView } from "../src/features/dashboard/components/billion-context-dashboard-view";
import { DEEPSEEK, fixture } from "./helpers";

vi.mock("@astravia-org/plugin-sdk", () => {
  const t = (key: string, values?: Record<string, unknown>) =>
    values ? `${key} ${Object.values(values).join(" ")}` : key;
  return { useTranslation: () => ({ t }) };
});

const RICH_OVERVIEW = {
  overview: {
    sessions: 2,
    live: 1,
    requests: 40,
    inputTokens: 200_000,
    cachedTokens: 180_000,
    outputTokens: 5_000,
    grossSavedTotal: 12_000,
    netSavedTotal: 11_500,
    foldsTotal: 5,
    blocks: 5,
    hitPct: 90,
    costUsdTotal: 1.234,
    savedUsdTotal: 0.5,
    hasMoneyData: true,
    byProtocol: [
      { protocol: "openai", sessions: 2, requests: 40, inputTokens: 200_000, savedNet: 11_500, folds: 5, hitPct: 90, savedUsd: 0.5 }
    ],
    recent: [{
      id: "sess-1", title: "Long conversation", model: "deepseek-chat", protocol: "openai",
      upstreamOrigin: "https://api.deepseek.com", live: true, requests: 40, contextTokens: 14_486,
      contextWindow: 40_000, tokensSaved: 2_892, foldCount: 5, cacheHitPct: 90,
      grossSaved: 12_000, netSaved: 11_500, lastSeen: "2026-12-14T07:31:19.790Z"
    }]
  },
  version: "0.1.219",
  origin: "127.0.0.1:57186"
};

let active: BillionContext | undefined;
afterEach(async () => { cleanup(); await active?.dispose(); active = undefined; });

function mount() {
  const f = fixture({ providers: [DEEPSEEK], switchedOn: ["deepseek"] });
  f.setOverview(RICH_OVERVIEW);
  active = createBillionContext(f.context);
  render(<BillionContextDashboardView billionContext={active} />);
  return { f, user: userEvent.setup() };
}

describe("full dashboard", () => {
  it("shows the savings summary, the totals and the protocol breakdown", async () => {
    mount();

    expect(await screen.findByText("dashboard.hero.eyebrow")).toBeTruthy();
    expect(screen.getByText("dashboard.stat.hit")).toBeTruthy();
    expect(screen.getByText("90%")).toBeTruthy();
    expect(screen.getByText("dashboard.protocol.title")).toBeTruthy();
    expect(screen.getAllByText("openai").length).toBeGreaterThan(0);
    expect(screen.getByText("dashboard.service.version")).toBeTruthy();
    expect(screen.getByText("0.1.219")).toBeTruthy();
  });

  it("lists each conversation with its details", async () => {
    mount();

    expect(await screen.findByText("Long conversation")).toBeTruthy();
    expect(screen.getByText("deepseek-chat")).toBeTruthy();
    expect(screen.getByText(/dashboard\.session\.context 14\.5k 40k/u)).toBeTruthy();
    expect(screen.getByText("dashboard.session.folds.other 5")).toBeTruthy();
    expect(screen.getByText("dashboard.session.requests.other 40")).toBeTruthy();
  });

  it("goes back to the overview", async () => {
    const { f, user } = mount();

    await user.click(await screen.findByRole("button", { name: "dashboard.back" }));

    expect(f.ui.openWorkspaceView).toHaveBeenCalledWith("overview");
  });
});
