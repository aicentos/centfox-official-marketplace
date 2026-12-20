/** 工具写完演示文稿后通知视图刷新；与视图侧的事件名保持单一来源。 */
export const PPT_TOOLBOX_REFRESH_EVENT = "ppt-toolbox:refresh";

export interface PptToolboxRefreshDetail {
	/** 本次写入的 .pptx 绝对路径；视图据此选中新生成的稿件。 */
	path?: string;
}

export function announcePptToolboxRefresh(path?: string): void {
	if (typeof window === "undefined") return;
	window.dispatchEvent(new CustomEvent<PptToolboxRefreshDetail>(PPT_TOOLBOX_REFRESH_EVENT, { detail: { path } }));
}
