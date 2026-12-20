import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const css = readFileSync(join(process.cwd(), "src/style.css"), "utf8");

describe("workbench UI safety", () => {
  it("keeps plugin text selectable while buttons stay non-selectable", () => {
    expect(css).toMatch(/\.vt-root,\s*\n\s*\.vt-root \* \{[\s\S]*?user-select: text !important/);
    expect(css).toMatch(/\.vt-root button,[\s\S]*?user-select: none !important/);
  });

  it("constrains the wide workbench grid row so the main sheet scrolls to the bottom", () => {
    expect(css).toMatch(/\.vt-workbench-body\.vt-body-wide \{[\s\S]*?grid-template-rows: minmax\(0, 1fr\) !important/);
    expect(css).toMatch(/\.vt-workbench-body\.vt-body-wide > \.vt-sheet \{[\s\S]*?overflow-y: auto !important/);
  });
});
