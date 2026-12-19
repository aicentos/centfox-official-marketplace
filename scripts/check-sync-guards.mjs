/**
 * Fast pre-checks for upstream sync accidents:
 * - minAppVersion left in upstream scheme (0.5.x) marks whole source too old
 * - upstream author brand surviving brand cleanup
 */
import { readFileSync } from "node:fs";

const source = readFileSync(".centfox/marketplace.source.json", "utf8");
const violations = [];
for (const [, version] of source.matchAll(/"minAppVersion":\s*"([^"]+)"/g)) {
	if (!/^0\.1\.\d+$/.test(version)) violations.push(`minAppVersion ${version} is not Centfox scheme 0.1.x`);
}
if (source.includes("Astravia Community")) violations.push("author brand 'Astravia Community' survived cleanup");
if (violations.length > 0) {
	console.error(`sync-guards:\n${[...new Set(violations)].join("\n")}`);
	process.exit(1);
}
console.log("sync-guards ok");
