import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

describe("always-dark workbench theme", () => {
  it("overrides host semantic tokens on .acw-root with the graphite + orange palette", () => {
    const rootBlock = css.slice(css.indexOf(".acw-root {"), css.indexOf("@layer base"));
    expect(rootBlock).toContain("--background: #0b0d10");
    expect(rootBlock).toContain("--card: #12171d");
    expect(rootBlock).toContain("--muted: #1a212a");
    expect(rootBlock).toContain("--foreground: #e7ecf3");
    expect(rootBlock).toContain("--muted-foreground: #8e98a6");
    expect(rootBlock).toContain("--border: #27303b");
    expect(rootBlock).toContain("--primary: #ff6a00");
    expect(rootBlock).toContain("--ring: #ff6a00");
    expect(rootBlock).toContain("color-scheme: dark");
  });
});
