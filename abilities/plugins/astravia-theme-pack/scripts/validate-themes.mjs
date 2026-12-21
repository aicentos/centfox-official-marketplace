// Validates the pure-appearance theme pack: plugin.json identity, every declared theme file,
// and the core light/dark tokens each theme must provide. Works with any tooling version,
// including hosts whose SDK predates the `themes` manifest field.
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const manifest = JSON.parse(readFileSync(join(root, "plugin.json"), "utf8"));
const required = ["background", "foreground", "card", "primary", "border"];
const errors = [];

if (manifest.id !== "astravia-theme-pack") errors.push(`plugin.json id must be astravia-theme-pack (got ${manifest.id})`);
for (const field of ["themes", "backgrounds", "ornaments"]) {
  for (const item of manifest[field] ?? []) {
    if (!item.id || !item.label) errors.push(`${field} entry missing id/label`);
    if (field !== "themes") continue;
    const file = join(root, item.path);
    if (!existsSync(file)) {
      errors.push(`theme file missing: ${item.path}`);
      continue;
    }
    try {
      const theme = JSON.parse(readFileSync(file, "utf8"));
      for (const mode of ["light", "dark"]) {
        if (!theme[mode]) {
          errors.push(`${item.path}: missing ${mode}`);
          continue;
        }
        for (const token of required) {
          if (!theme[mode][token]) errors.push(`${item.path}: ${mode}.${token} missing`);
        }
      }
    } catch (error) {
      errors.push(`${item.path}: invalid JSON (${error instanceof Error ? error.message : String(error)})`);
    }
  }
}
if (!(manifest.themes ?? []).length) errors.push("no themes declared in plugin.json");
if (errors.length) {
  console.error(errors.join("\n"));
  process.exit(1);
}
console.log(`astravia-theme-pack: ${manifest.themes.length} themes valid`);
