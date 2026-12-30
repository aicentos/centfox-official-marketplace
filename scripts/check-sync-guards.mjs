/**
 * Fast pre-checks for upstream sync accidents:
 * - minAppVersion left in upstream scheme (0.5.x) marks whole source too old
 * - pluginApiVersion newer than the Plugin API shipped in minAppVersion
 *   (publish verify reads PLUGIN_API_VERSION from that Desktop tag and
 *   rejects the whole candidate, e.g. theme-pack ^2.20.0 at min 0.1.0)
 * - upstream author brand surviving brand cleanup
 */
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

const source = readFileSync(".centfox/marketplace.source.json", "utf8");
const catalog = JSON.parse(source);
const violations = [];
for (const [, version] of source.matchAll(/"minAppVersion":\s*"([^"]+)"/g)) {
	if (!/^0\.1\.\d+$/.test(version)) violations.push(`minAppVersion ${version} is not Centfox scheme 0.1.x`);
}

// Plugin API shipped per Centfox release line: 0.1.0-0.1.6 -> 2.17.0,
// 0.1.7-0.1.15 -> 2.20.0, 0.1.16-0.1.21 -> 2.21.0, 0.1.22+ -> 2.22.0
// (verified against each v0.1.x tag). Unknown future
// lines are left to publish verify rather than guessed here.
function hostApiFor(minAppVersion) {
	const match = /^0\.1\.(\d+)$/.exec(minAppVersion ?? "");
	if (!match) return null;
	const patch = Number(match[1]);
	if (patch >= 22) return [2, 22, 0];
	if (patch >= 16) return [2, 21, 0];
	return patch >= 7 ? [2, 20, 0] : [2, 17, 0];
}

for (const entry of catalog.abilities ?? []) {
	if (entry.type !== "plugin" || !entry.source?.path) continue;
	const manifestPath = join(entry.source.path, "plugin.json");
	if (!existsSync(manifestPath)) continue;
	const range = JSON.parse(readFileSync(manifestPath, "utf8")).pluginApiVersion;
	const required = /^\^(\d+)\.(\d+)\.(\d+)$/.exec(range ?? "")?.slice(1).map(Number);
	const host = hostApiFor(entry.minAppVersion);
	if (!required || !host) continue;
	const compatible = host[0] === required[0] &&
		(host[1] > required[1] || (host[1] === required[1] && host[2] >= required[2]));
	if (!compatible) {
		violations.push(`${entry.slug}@${entry.version} requires Plugin API ${range}, unavailable in Desktop ${entry.minAppVersion} (API ${host.join(".")}); raise minAppVersion`);
	}
}
if (source.includes("Astravia Community")) violations.push("author brand 'Astravia Community' survived cleanup");
if (violations.length > 0) {
	console.error(`sync-guards:\n${[...new Set(violations)].join("\n")}`);
	process.exit(1);
}
console.log("sync-guards ok");
