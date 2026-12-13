/**
 * 活动栏 tab 的「用户想要它开着吗」记忆（按工作区）。
 *
 * 宿主把 attach 记录按工作区持久化：只要调用过 setActivityTabVisible(true)，之后切会话、
 * 重载插件、重启应用，tab 都会自己回来。用户点 tab 上的 × 关掉时宿主不会通知插件，
 * 于是「关了又出现」——这不是宿主 bug，是插件没记住用户的关闭意图。
 *
 * 所以插件自己记一份按 cwd 的 wantOpen：
 *   · 输入栏开关打开 → true（并 attach）；
 *   · 输入栏开关关闭 → false（并 detach）；
 *   · tab 组件卸载且 wantOpen 仍是 true → 说明是用户点了 ×，记 false 并 detach。
 * 激活 / 切会话时按这份记录校正一次，清掉宿主里残留的 attach。
 */
import { getPluginContext } from "../case-board/plugin-context";

const FILE = "tab-visibility.json";

interface TabVisibilityFile {
	schemaVersion: 1;
	/** cwd → 是否希望 tab 上栏。缺省视为 false：REA 面板本来就是按需打开。 */
	wantOpen: Record<string, boolean>;
}

const EMPTY: TabVisibilityFile = { schemaVersion: 1, wantOpen: {} };

let cache: TabVisibilityFile | null = null;

function key(cwd: string | null | undefined): string {
	return cwd && cwd.trim() ? cwd : "__default__";
}

async function read(): Promise<TabVisibilityFile> {
	if (cache) return cache;
	try {
		const raw = await getPluginContext().storage.readFile(FILE, "utf8");
		const parsed = raw ? (JSON.parse(raw) as TabVisibilityFile) : null;
		cache = {
			schemaVersion: 1,
			wantOpen: parsed?.wantOpen && typeof parsed.wantOpen === "object" ? parsed.wantOpen : {},
		};
	} catch {
		cache = { ...EMPTY };
	}
	return cache;
}

/** 这个工作区希望 tab 上栏吗？没记录 = 不希望（避免 defaults 把面板常驻）。 */
export async function wantsTabOpen(cwd: string | null | undefined): Promise<boolean> {
	const file = await read();
	return file.wantOpen[key(cwd)] === true;
}

export async function rememberTabWanted(cwd: string | null | undefined, want: boolean): Promise<void> {
	const file = await read();
	const next: TabVisibilityFile = {
		schemaVersion: 1,
		wantOpen: { ...file.wantOpen, [key(cwd)]: want },
	};
	cache = next;
	try {
		await getPluginContext().storage.writeFile(FILE, JSON.stringify(next), "utf8");
	} catch {
		// 存储不可用就不持久化：本次会话内仍以内存缓存为准。
	}
}
