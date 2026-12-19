import { describe, expect, it } from "vitest";
import { parseBrowserText } from "../services/collectors";
import { buildCapCutMeta, buildVoiceScript } from "../services/exporter";
import { WorkbenchStore } from "../services/store";
import { createFakeDeps } from "./fake-deps";
import { ALL_TEMPLATES } from "../reference/template-index";

describe("browser snapshot parser and extra exports", () => {
  it("extracts platform links from browser snapshot text", () => {
    const content = [
      '- link "AI 视频技巧" https://www.youtube.com/watch?v=abc123',
      '- link "另一条" https://www.youtube.com/watch?v=def456',
      '- link "重复" https://www.youtube.com/watch?v=abc123',
    ].join("\n");
    const items = parseBrowserText(content, "yt", "AI");
    expect(items).toHaveLength(2);
    expect(items[0]).toMatchObject({ id: "abc123", url: "https://www.youtube.com/watch?v=abc123" });
    expect(items[0]?.title).toContain("AI 视频技巧");
  });

  it("writes voiceover script and CapCut meta", () => {
    const plan = {
      analysis: {},
      keep: [],
      swap: [],
      shots: [
        { no: 1, seconds: 3, visualPrompt: "a", dialogue: "第一句" },
        { no: 2, seconds: 4, visualPrompt: "b", subtitle: "第二句" },
      ],
      instruction: "",
      title: "测试",
    };
    const script = buildVoiceScript(plan, "测试");
    expect(script).toContain("0:00–0:03");
    expect(script).toContain("第一句");
    expect(script).toContain("第二句");
    const meta = JSON.parse(buildCapCutMeta("测试", 7_000_000));
    expect(meta.draft_name).toBe("测试");
    expect(meta.draft_timeline_duration).toBe(7_000_000);
  });

  it("duplicates a carousel project in the library", async () => {
    const fake = createFakeDeps();
    const store = new WorkbenchStore(fake.deps);
    store.setTemplateCatalog(ALL_TEMPLATES);
    await store.load();
    await store.createCarouselFromTemplate(ALL_TEMPLATES.find((t) => t.id === "comparison")!, false);
    const original = store.getState().carousel!;
    await store.saveCarousel({ ...original, title: "原项目" });
    await store.duplicateCarousel(original.id);
    expect(store.getState().carouselLibrary.map((d) => d.title)).toEqual(["原项目 副本", "原项目"]);
    expect(store.getState().carousel?.id).not.toBe(original.id);
  });
});
