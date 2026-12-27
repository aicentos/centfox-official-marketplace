// @vitest-environment jsdom
import type { PluginContext } from "@astravia-org/plugin-sdk";
import { describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import zh from "../../locales/zh.json";
import plugin from "../index";
import { PRODUCT_IDS, WORKBENCH_TAB_ID } from "../plugin-ids";

function createFakeContext() {
  const registered: Array<Record<string, unknown>> = [];
  const notify = vi.fn();
  const registerWorkspaceView = vi.fn();
  const ctx = {
    plugin: { id: "aliyun-aiops-workbench", version: "1.0.6" },
    command: { run: vi.fn(), spawn: vi.fn() },
    storage: { readFile: vi.fn(), writeFile: vi.fn(), commit: vi.fn() },
    ui: {
      notify,
      openExternal: vi.fn(),
      registerActivityTab: (contribution: Record<string, unknown>) => {
        registered.push(contribution);
        return { dispose: vi.fn() };
      },
      registerWorkspaceView,
    },
    permissions: { has: vi.fn(() => true) },
  } as unknown as PluginContext;
  return { ctx, registered, notify, registerWorkspaceView };
}

describe("plugin activation", () => {
  it("registers exactly one dormant workbench tab with a localized label", () => {
    const { ctx, registered, registerWorkspaceView } = createFakeContext();
    const cleanup = plugin.activate(ctx) as () => void;

    expect(registered).toHaveLength(1);
    const [tab] = registered;
    expect(tab.id).toBe(WORKBENCH_TAB_ID);
    expect(tab.label).toBe("%tab.workbench.label%");
    expect(tab.initiallyVisible).toBe(false);
    expect(tab.retention).toBe("warm");
    expect(tab.scope_use).toEqual(["conversation", "project"]);
    expect(typeof tab.component).toBe("function");
    expect(registerWorkspaceView).not.toHaveBeenCalled();
    cleanup();
  });

  it("keeps every locale catalog key in sync and translated", () => {
    const enKeys = Object.keys(en).sort();
    const zhKeys = Object.keys(zh).sort();
    expect(zhKeys).toEqual(enKeys);
    for (const key of enKeys) {
      expect((en as Record<string, string>)[key].trim().length, key).toBeGreaterThan(0);
      expect((zh as Record<string, string>)[key].trim().length, key).toBeGreaterThan(0);
    }
    expect((en as Record<string, string>)["tab.workbench.label"]).toBeTruthy();
    expect((zh as Record<string, string>)["tab.workbench.label"]).toBeTruthy();
    for (const id of PRODUCT_IDS) {
      expect((en as Record<string, string>)[`product.${id}.label`]).toBeTruthy();
      expect((zh as Record<string, string>)["plugin.name"]).toBeTruthy();
    }
  });
});
