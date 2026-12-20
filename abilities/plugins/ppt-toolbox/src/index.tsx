import { definePlugin } from "@astravia-org/plugin-sdk";
import { PptToolboxView } from "./features/ppt-toolbox/components/ppt-toolbox-view";
import {
	clearPptToolboxRuntime,
	PPT_TOOLBOX_VIEW_ID,
	setPptToolboxRuntime,
	type PptToolboxRuntime,
} from "./runtime";
import { registerPptTools } from "./tools/register-tools";
import "./style.css";

/**
 * PPT Toolkit: PPT Master pipeline tools plus a first-class workspace view that
 * shows each project's stage, browser service URL, confirmed design, slides and
 * exported PPTX files.
 */
export default definePlugin({
	activate(ctx) {
		const runtime: PptToolboxRuntime = {
			fs: ctx.fs,
			notify: (options) => ctx.ui.notify(options),
			openWorkspaceView: () => ctx.ui.openWorkspaceView(PPT_TOOLBOX_VIEW_ID),
			previewFile: (path) => ctx.ui.previewFile({ path }),
			insertPrompt: (text) => ctx.conversation.insertText(text),
		};
		setPptToolboxRuntime(runtime);

		const disposables = registerPptTools(ctx.agent);
		disposables.push(
			ctx.ui.registerWorkspaceView({
				id: PPT_TOOLBOX_VIEW_ID,
				label: "%view.label%",
				description: "%view.description%",
				iconTint: false,
				component: PptToolboxView,
			}),
		);

		return () => {
			disposables.forEach((disposable) => {
				disposable?.dispose?.();
			});
			clearPptToolboxRuntime(runtime);
		};
	},
});
