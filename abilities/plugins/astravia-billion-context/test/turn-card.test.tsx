import { readFileSync } from "node:fs";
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
  it("uses a compact card and keeps savings details available", async () => {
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

    expect(await screen.findByText("turnCard.netLabel")).toBeTruthy();
    expect(screen.getByText("turnCard.status")).toBeTruthy();
    const sub = container.querySelector(".bc-turn-sub")?.textContent ?? "";
    expect(sub).toContain("turnCard.activeProviders.one 1");
    expect(sub).toContain("turnCard.autoHint");
    expect(screen.getByText("turnCard.foldsLabel")).toBeTruthy();
    expect(screen.getByText("turnCard.cacheLabel")).toBeTruthy();
    expect(screen.getByText("turnCard.requestsLabel")).toBeTruthy();
    expect(screen.getByText("turnCard.sessionsLabel")).toBeTruthy();

    const hero = container.querySelector(".bc-turn-hero");
    expect(hero?.textContent).toContain("turnCard.netLabel");
    expect(hero?.textContent).toContain("7.6k");
    expect(hero?.textContent).toContain("Token");
    expect(hero?.textContent).toContain("turnCard.heroMeta.other 8k 2");

    expect(container.querySelector(".bc-turn-metrics")).toBeTruthy();
    const tiles = [...container.querySelectorAll(".bc-turn-stat")];
    const tile = (label: string) => tiles.find((item) => item.textContent?.includes(label));
    expect(tile("turnCard.foldsLabel")?.textContent).toContain("2");
    expect(tile("turnCard.foldsLabel")?.getAttribute("title")).toBe("turnCard.foldsHint");
    expect(tile("turnCard.cacheLabel")?.textContent).toContain("91%");
    expect(tile("turnCard.cacheLabel")?.getAttribute("title")).toBe("turnCard.cacheHint");
    expect(tile("turnCard.requestsLabel")?.textContent).toContain("14");
    expect(tile("turnCard.requestsLabel")?.getAttribute("title")).toBe("turnCard.requestsHint");
    expect(tile("turnCard.sessionsLabel")?.textContent).toContain("1");
    expect(tile("turnCard.sessionsLabel")?.getAttribute("title")).toBe("turnCard.sessionsHint");

    expect(container.firstElementChild?.className).toContain("w-full");
    expect(container.querySelector(".max-w-3xl, .px-4")).toBeNull();
    expect(container.querySelector(".bc-turn-bento")).toBeNull();
  });

  it("caps the card width and scales typography with the card container", () => {
    const css = readFileSync("src/style.css", "utf8");
    expect(css).toContain("container-type: inline-size");
    expect(css).toContain("width: 100% !important;\n    max-width: none !important;");
    expect(css).toContain("min-height: 0 !important");
    expect(css).toContain("border: none !important;");
    expect(css).toContain("border-radius: 18px !important;");
    expect(css).toMatch(/\.bc-turn-hero \{[\s\S]*?background: var\(--bc-accent-soft\) !important;/);
    expect(css).toMatch(/\.bc-turn-stat \{[\s\S]*?background: var\(--bc-inset\) !important;/);
    expect(css).toMatch(/\.bc-turn-hero \{[\s\S]*?box-shadow: none !important;/);
    expect(css).toMatch(/\.bc-turn-stat \{[\s\S]*?box-shadow: none !important;/);
    expect(css).not.toContain("min(100%, 620px)");
    expect(css).toContain("clamp(22px, 4.6cqw, 30px)");
    expect(css).toContain("@container bc-turn (max-width: 400px)");
  });

  it("opens the overview and hides when no provider is switched on", async () => {
    const f = fixture({ providers: [DEEPSEEK], switchedOn: ["deepseek"] });
    active = createBillionContext(f.context);
    const { container } = render(<BillionContextTurnCard billionContext={active} />);

    expect(await screen.findByText("turnCard.idle")).toBeTruthy();
    expect(screen.getByText("turnCard.idleHint")).toBeTruthy();
    expect(container.querySelector(".bc-turn-metrics")).toBeNull();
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
