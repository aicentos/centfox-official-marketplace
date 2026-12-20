import type { PluginContext } from "@astravia-org/plugin-sdk";
import { PPT_TOOLBOX_VIEW_ID } from "../shared/view-id";

/**
 * 写入演示文稿后打开插件自己的工作区视图（「PPT 工具箱」），
 * 让用户在页内直接看到大纲与逐页预览，而不是只能去点宿主内置的文件预览。
 * 旧宿主/未授权时 `openWorkspaceView` 不存在或抛错：忽略即可，工具结果本身仍然有效。
 */
export function openPptToolboxView(ctx: PluginContext): boolean {
	const open = ctx.ui?.openWorkspaceView;
	if (typeof open !== "function") return false;
	try {
		open.call(ctx.ui, PPT_TOOLBOX_VIEW_ID);
		return true;
	} catch {
		return false;
	}
}
