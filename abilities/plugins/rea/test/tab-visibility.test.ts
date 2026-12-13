/**
 * 「关闭的 tab 不该自己回来」的契约。
 *
 * 宿主把 activity-tab 的 attach 记录按工作区持久化；用户点 × 时宿主不通知插件。
 * 插件只能从「组件卸载 + 开关仍是开的」推断是用户关的，并落一份按 cwd 的 wantOpen。
 * 这些用例钉住的是那份记忆的读、写与默认值——它是「切会话又冒出来」的唯一开关。
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

const files = new Map<string, string>();
vi.mock("../src/features/case-board/plugin-context", () => ({
	getPluginContext: () => ({
		storage: {
			readFile: async (path: string) => files.get(path) ?? null,
			writeFile: async (path: string, data: string) => {
				files.set(path, data);
			},
		},
	}),
}));

const { rememberTabWanted, wantsTabOpen } = await import("../src/features/rea-workflow/tab-visibility");

beforeEach(() => {
	files.clear();
	vi.resetModules();
});

describe("tab visibility memory", () => {
	it("defaults to closed for an unknown workspace", async () => {
		// 没记录时必须是「不希望开」：默认开会让每次安装都多一张常驻面板。
		expect(await wantsTabOpen("/tmp/project-a")).toBe(false);
	});

	it("remembers an explicit open per workspace", async () => {
		await rememberTabWanted("/tmp/project-a", true);
		expect(await wantsTabOpen("/tmp/project-a")).toBe(true);
		// 另一个工作区互不影响：attach 记录本来就是按 cwd 存的。
		expect(await wantsTabOpen("/tmp/project-b")).toBe(false);
	});

	it("remembers a close so the tab stays closed after switching back", async () => {
		await rememberTabWanted("/tmp/project-a", true);
		await rememberTabWanted("/tmp/project-a", false);
		expect(await wantsTabOpen("/tmp/project-a")).toBe(false);
	});

	it("survives a fresh module load (persisted to plugin storage)", async () => {
		await rememberTabWanted("/tmp/project-a", true);
		// 模拟插件重载：清掉模块级缓存后重新导入，仍应读回同一条记录。
		vi.resetModules();
		const reloaded = await import("../src/features/rea-workflow/tab-visibility");
		expect(await reloaded.wantsTabOpen("/tmp/project-a")).toBe(true);
	});
});
