// @vitest-environment jsdom
import type { PluginContext } from "@astravia-org/plugin-sdk";
import { describe, expect, it, vi } from "vitest";
import en from "../../locales/en.json";
import zh from "../../locales/zh.json";
import plugin from "../index";
import { PRODUCT_TAB_IDS } from "../plugin-ids";

function createFakeContext() {
  const registered: Array<Record<string, unknown>> = [];
  const notify = vi.fn();
  const ctx = {
    command: { run: vi.fn() },
    ui: {
      notify,
      registerActivityTab: (contribution: Record<string, unknown>) => {
        registered.push(contribution);
        return { dispose: vi.fn() };
      },
    },
  } as unknown as PluginContext;
  return { ctx, registered, notify };
}

describe("plugin activation", () => {
  it("registers six dormant product tabs with localized labels", () => {
    const { ctx, registered } = createFakeContext();
    const cleanup = plugin.activate(ctx) as () => void;

    expect(registered.map((tab) => tab.id)).toEqual([...PRODUCT_TAB_IDS]);
    for (const tab of registered) {
      expect(tab.initiallyVisible).toBe(false);
      expect(tab.retention).toBe("warm");
      expect(tab.scope_use).toEqual(["conversation", "project"]);
      expect(tab.label).toMatch(/^%tab\.(dms|oss|ecs|rds|sls|ram)\.label%$/);
    }
    expect(registered).toHaveLength(6);
    expect(typeof registered[0].component).toBe("function");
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
    for (const id of PRODUCT_TAB_IDS) {
      expect((en as Record<string, string>)[`tab.${id}.label`]).toBeTruthy();
      expect((zh as Record<string, string>)[`tab.${id}.label`]).toBeTruthy();
    }
  });
});
