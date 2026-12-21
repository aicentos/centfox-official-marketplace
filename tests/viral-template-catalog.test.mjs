import { test } from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, "..");

test("viral-topic-distill template catalog is deterministic and up to date", () => {
  const out = execFileSync(process.execPath, [join(root, "scripts/build-viral-template-catalog.mjs"), "--check"], { encoding: "utf8" });
  assert.match(out, /template catalog up to date \(\d+ templates\)/);
  const md = readFileSync(
    join(root, "abilities/plugins/viral-topic-distill/agent/skills/viral-topic-distill/references/template-catalog.md"),
    "utf8",
  );
  assert.ok(md.includes("模板目录"), "catalog has heading");
  const entries = md.split("\n").filter((line) => line.startsWith("- `")).length;
  assert.ok(entries >= 150, `expected the full community catalog, got ${entries}`);
});
