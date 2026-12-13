/**
 * 画布的打开方式：在活动面板的 tab 里看，还是推到系统浏览器。
 *
 * 这是**侧栏视图**的开关，不是每个入口各判一次。模块作用域而不是 React 状态：
 * 输入栏开关在组件树之外触发打开，读的是同一个值。
 *
 * 持久化到插件自己的存储（`settings.json`）；读不到就当关闭——默认不劫持用户的浏览器。
 */
import type { PluginContext } from "@astravia-org/plugin-sdk";

const FILE = "settings.json";

interface CanvasSettings {
	/**
	 * 已废弃：自动打开外部浏览器的行为在 0.1.49 移除（它会和活动栏面板抢焦点）。
	 * 字段保留只是为了读写旧 settings.json 时不至于报错；不再有 UI 入口。
	 */
	externalBrowser: boolean;
	/** 活动面板宽度（像素）；undefined 表示用宿主的默认值。 */
	panelWidth?: number;
	/** 用户是否已经用过画布 tab：用过就保持上栏，不再每次激活都撤下。 */
	tabPinned?: boolean;
}

let settings: CanvasSettings = { externalBrowser: false };
let storage: Pick<PluginContext["storage"], "readFile" | "writeFile"> | null = null;
const listeners = new Set<() => void>();

function emit(): void {
	for (const listener of listeners) listener();
}

/** 激活时接线一次：读回上次的选择。失败不抛——开关回落默认值即可用。 */
export async function loadCanvasSettings(ctx: PluginContext): Promise<void> {
	storage = ctx.storage;
	try {
		const raw = await ctx.storage.readFile(FILE, "utf8");
		if (!raw) return;
		const parsed = JSON.parse(raw) as Partial<CanvasSettings>;
		settings = {
			externalBrowser: parsed.externalBrowser === true,
			...(typeof parsed.panelWidth === "number" && parsed.panelWidth > 0
				? { panelWidth: parsed.panelWidth }
				: {}),
			...(parsed.tabPinned === true ? { tabPinned: true } : {}),
		};
		emit();
	} catch {
		// 存储不可用或文件损坏：保持默认，不阻断激活。
	}
}

export function getCanvasSettings(): CanvasSettings {
	return settings;
}

export function setExternalBrowser(enabled: boolean): void {
	if (settings.externalBrowser === enabled) return;
	settings = { ...settings, externalBrowser: enabled };
	emit();
	void storage?.writeFile(FILE, JSON.stringify(settings), "utf8").catch(() => undefined);
}

/**
 * 记住活动面板宽度与「用户用过 tab」。
 *
 * 宽度只在插件自己的开面板动作里生效（宿主的拖拽不会通知我们），所以它是"上次打开的
 * 位置"，不是实时同步——用户手拖之后我们记不到，下一次恢复的仍是上一次记下的值。
 */
export function rememberPanelLayout(next: { panelWidth?: number; tabPinned?: boolean }): void {
	const merged: CanvasSettings = {
		...settings,
		...(typeof next.panelWidth === "number" && next.panelWidth > 0 ? { panelWidth: next.panelWidth } : {}),
		...(next.tabPinned === true ? { tabPinned: true } : {}),
	};
	if (merged.panelWidth === settings.panelWidth && merged.tabPinned === settings.tabPinned) return;
	settings = merged;
	emit();
	void storage?.writeFile(FILE, JSON.stringify(settings), "utf8").catch(() => undefined);
}

export function subscribeCanvasSettings(listener: () => void): () => void {
	listeners.add(listener);
	return () => listeners.delete(listener);
}
