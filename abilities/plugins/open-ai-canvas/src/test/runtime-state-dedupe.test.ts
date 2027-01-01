import { describe, expect, it } from "vitest";
import type { PluginContext } from "@astravia-org/plugin-sdk";
import { CanvasController, type CanvasState } from "../runtime.ts";

function mount() {
  const controller = new CanvasController({} as PluginContext);
  const states: CanvasState[] = [];
  controller.subscribe(() => states.push(controller.getState()));
  const setState = (patch: Partial<CanvasState>) => {
    (controller as unknown as { setState(patch: Partial<CanvasState>): void }).setState(patch);
  };
  return { controller, states, setState };
}

const flush = () => new Promise<void>((resolve) => queueMicrotask(resolve));

describe("CanvasController state broadcasts", () => {
  it("ignores a rebuilt progress object with identical fields", async () => {
    const { states, setState } = mount();
    const progress = {
      stage: "download",
      percent: 42,
      receivedBytes: 420,
      totalBytes: 1000,
      speed: 20,
      etaSeconds: 30,
      fileName: "canvas.zip",
    };
    setState({ progress });
    await flush();
    expect(states).toHaveLength(1);

    setState({ progress: { ...progress } });
    await flush();
    expect(states).toHaveLength(1);

    setState({ progress: { ...progress, percent: 43 } });
    await flush();
    expect(states).toHaveLength(2);
  });

  it("ignores rebuilt platform and viewer snapshots with the same values", async () => {
    const { states, setState } = mount();
    setState({ supportedPlatforms: ["darwin-arm64"], agentViewers: { tab: 1, external: 2 } });
    await flush();
    expect(states).toHaveLength(1);

    setState({ supportedPlatforms: ["darwin-arm64"], agentViewers: { tab: 1, external: 2 } });
    await flush();
    expect(states).toHaveLength(1);

    setState({ agentViewers: { tab: 1, external: 3 } });
    await flush();
    expect(states).toHaveLength(2);
  });
});
