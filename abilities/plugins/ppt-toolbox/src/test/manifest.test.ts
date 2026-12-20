import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

function readJson<T = Record<string, unknown>>(relativePath: string): T {
	return JSON.parse(readFileSync(new URL(relativePath, import.meta.url), "utf8")) as T;
}

function collectPlaceholders(value: unknown, keys = new Set<string>()): Set<string> {
	if (typeof value === "string") {
		for (const match of value.matchAll(/^%([^%]+)%$/g)) keys.add(match[1] as string);
	} else if (Array.isArray(value)) {
		for (const item of value) collectPlaceholders(item, keys);
	} else if (value && typeof value === "object") {
		for (const item of Object.values(value)) collectPlaceholders(item, keys);
	}
	return keys;
}

describe("插件清单与 Skill 展示", () => {
	const manifest = readJson<{
		id: string;
		version: string;
		permissions: string[];
		agent: {
			systemPrompt?: string;
			skillPaths: string[];
			skillPresentation: {
				defaultVisibility: string;
				skills: Record<string, { defaultVisibility: string; displayName: string; displayDescription?: string }>;
			};
		};
	}>("../../plugin.json");
	const en = readJson<Record<string, string>>("../../locales/en.json");
	const zh = readJson<Record<string, string>>("../../locales/zh.json");

	it("只申请与上游一致的六项权限，且不在清单中注入常驻系统提示", () => {
		expect(manifest.permissions).toEqual([
			"ui.slot.workspace-view",
			"agent.tools.register",
			"agent.toolHandler.execute",
			"agent.skills.control",
			"fs.read",
			"fs.write",
		]);
		expect(manifest.agent.systemPrompt).toBeUndefined();
		for (const file of ["src/index.tsx", "src/tools/register-tools.ts", "src/features/ppt-toolbox/components/service-banner.tsx"]) {
			const source = readFileSync(resolve(process.cwd(), file), "utf8");
			expect(source, file).not.toContain("openExternal");
		}
		expect(readFileSync(resolve(process.cwd(), "src/tools/register-tools.ts"), "utf8")).not.toContain(
			"registerSystemPromptProvider",
		);
		for (const file of ["src/index.tsx", "src/runtime.ts", "src/tools/ppt-wait-confirmation.ts"]) {
			const source = readFileSync(resolve(process.cwd(), file), "utf8");
			expect(source, file).not.toContain("ctx.conversation");
			expect(source, file).not.toContain("sendPrompt");
			expect(source, file).not.toContain("insertText");
		}
	});

	it("默认公开 ppt-master 入口，ppt-authoring 由主技能按需加载", () => {
		expect(manifest.agent.skillPaths).toContain("agent/skills");
		const presentation = manifest.agent.skillPresentation;
		expect(presentation.defaultVisibility).toBe("hidden");
		expect(presentation.skills["ppt-master"]).toMatchObject({
			defaultVisibility: "visible",
			displayName: "%skill.master.name%",
			displayDescription: "%skill.master.description%",
		});
		expect(presentation.skills["ppt-authoring"]).toMatchObject({
			defaultVisibility: "hidden",
			displayName: "%skill.name%",
			displayDescription: "%skill.description%",
		});
	});

	it("Skill 展示名与插件中文/英文名均按用户要求统一", () => {
		expect(en["plugin.name"]).toBe("PPT Toolkit");
		expect(en["skill.name"]).toBe("PPT Toolkit");
		expect(zh["plugin.name"]).toBe("PPT工具箱");
		expect(zh["skill.name"]).toBe("PPT工具箱");
		for (const catalog of [en, zh]) {
			for (const value of Object.values(catalog)) {
				expect(value).not.toContain("PPT Toolbox");
				expect(value).not.toContain("PPT 工具箱");
			}
		}
	});

	it("清单里引用的每个 %key% 都有英文与中文译文，SKILL.md 身份一致", () => {
		const placeholders = collectPlaceholders(manifest);
		expect(placeholders.size).toBeGreaterThan(0);
		for (const key of placeholders) {
			expect(en[key], `en missing ${key}`).toBeTruthy();
			expect(zh[key], `zh missing ${key}`).toBeTruthy();
		}
		const skill = readFileSync(resolve(process.cwd(), "agent/skills/ppt-authoring/SKILL.md"), "utf8");
		expect(skill).toMatch(/^---\nname: ppt-authoring\n/);
		expect(skill).toContain("PPT Toolkit");
		expect(skill).not.toContain("PPT Toolbox");
	});

	it("plugin、ability、package 与市场条目的版本保持一致", () => {
		const pkg = readJson<{ version: string }>("../../package.json");
		const ability = readJson<{ version: string }>("../../ability.json");
		expect(manifest.version).toBe(pkg.version);
		expect(ability.version).toBe(pkg.version);
		const catalog = readJson<{ abilities: Array<{ slug: string; name: string; version: string }> }>(
			"../../../../../.astravia/marketplace.source.json",
		);
		const entry = catalog.abilities.find((item) => item.slug === "ppt-toolbox");
		expect(entry).toMatchObject({ name: "PPT Toolkit", version: pkg.version });
	});
});
