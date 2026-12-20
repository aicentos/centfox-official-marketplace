import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

/** Popost skills/popost/references 的全部 46 个主题文件（无遗漏对照基准）。 */
const POPOST_REFERENCES = [
  "asset-architecture.md", "create.md", "design-system.md", "editor-contract.md", "execution-contract.md",
  "fonts.md", "generic-scenes.md", "host-editor.md", "image-workflow.md", "imagery.md",
  "onboarding.md", "own-services.md", "platform-adaptation.md", "post-bundle.md", "project-manifest.md",
  "providers.md", "quality-review.md", "reproduce.md", "scene-templates.md", "social-series.md",
  "video-continuity.md", "video-draft-export.md", "video-editing.md", "video-effects.md", "video-elements.md",
  "video-examples.md", "video-motion.md", "video-native-observation.md", "video-overlays.md", "video-performers.md",
  "video-product.md", "video-project.md", "video-replication.md", "video-scenes.md", "video-sfx.md",
  "video-sound.md", "video-step-0-machine.md", "video-step-1-read.md", "video-step-2-structure.md", "video-step-3-content.md",
  "video-step-4-lines.md", "video-step-5-scenes.md", "video-step-6-voice.md", "video-step-7-deliver.md", "video-templates.md",
  "video-tools.md", "video.md",
] as const;

describe("Popost references adaptation coverage", () => {
  const dir = join(process.cwd(), "agent/skills/viral-topic-distill/references");
  const index = readFileSync(join(dir, "index.md"), "utf8");

  it("maps every upstream Popost reference topic to an adapted plugin reference", () => {
    const missing = POPOST_REFERENCES.filter((name) => !index.includes(name));
    expect(missing).toEqual([]);
  });

  it("every adapted document linked in the index exists on disk", () => {
    const linked = [...index.matchAll(/\]\(\.\/([^)]+\.md)\)/g)].map((m) => m[1]!);
    expect(linked.length).toBeGreaterThan(5);
    for (const file of linked) {
      expect(() => readFileSync(join(dir, file), "utf8"), file).not.toThrow();
    }
  });
});
