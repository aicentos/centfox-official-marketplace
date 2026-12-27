import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("../style.css", import.meta.url), "utf8");

describe("always-dark workbench theme", () => {
  it("overrides host semantic tokens on .acw-root with the Night Telemetry palette", () => {
    const rootBlock = css.slice(css.indexOf(".acw-root {"), css.indexOf("@layer base"));
    expect(rootBlock).toContain("--background: #0b0d10");
    expect(rootBlock).toContain("--card: #11151a");
    expect(rootBlock).toContain("--secondary: #161c24");
    expect(rootBlock).toContain("--muted: #161c24");
    expect(rootBlock).toContain("--foreground: #e8edf4");
    expect(rootBlock).toContain("--muted-foreground: #8c96a5");
    expect(rootBlock).toContain("--border: rgba(255, 255, 255, 0.08)");
    expect(rootBlock).toContain("--primary: #ff6a00");
    expect(rootBlock).toContain("--ring: #ff6a00");
    expect(rootBlock).toContain("color-scheme: dark");
  });

  it("exposes the design panel, line, code and status tokens to utilities", () => {
    expect(css).toContain("--color-panel: #11151a");
    expect(css).toContain("--color-panel-2: #161c24");
    expect(css).toContain("--color-line: rgba(255, 255, 255, 0.08)");
    expect(css).toContain("--color-code: #080a0d");
    expect(css).toContain("--color-success: #3fd68f");
    expect(css).toContain("--color-warning: #f5b942");
    expect(css).toContain("--color-danger: #fb7185");
    expect(css).toContain("--color-info: #38c8e8");
  });
});
