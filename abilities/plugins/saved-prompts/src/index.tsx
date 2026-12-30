import { definePlugin } from "@astravia-org/plugin-sdk";
import "./style.css";
import { LibraryView } from "./features/prompts/components/LibraryView";
import { PromptPanel } from "./features/prompts/components/PromptPanel";
import { usePromptAction } from "./features/prompts/usePromptAction";
import { LIBRARY_VIEW_ID, setRuntime } from "./runtime";

export default definePlugin({
	activate(ctx) {
		const store = setRuntime(ctx);
		void store.load();

		ctx.ui.registerComposerAction({ id: "insert", order: 20, useAction: usePromptAction });
		ctx.ui.registerActivityTab({
			id: "prompts",
			label: "%plugin.name%",
			component: PromptPanel,
			scope_use: ["conversation", "project"],
			initiallyVisible: false,
		});
		ctx.ui.registerWorkspaceView({
			id: LIBRARY_VIEW_ID,
			label: "%plugin.name%",
			description: "%view.tagline%",
			component: LibraryView,
		});
	},
});
