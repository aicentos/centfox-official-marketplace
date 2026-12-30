import {
	type PluginComposerActionContext,
	type PluginComposerActionState,
	useTranslation,
} from "@astravia-org/plugin-sdk";
import { useEffect } from "react";
import { openLibrary } from "../../actions";
import { runtime } from "../../runtime";
import { PromptPicker } from "./components/PromptPicker";

/** The button next to the model picker. While it is mounted, the side panel can reach this composer too. */
export function usePromptAction({ draft }: PluginComposerActionContext): PluginComposerActionState {
	const { t } = useTranslation();
	useEffect(() => {
		const { composers } = runtime();
		composers.push(draft);
		return () => {
			const index = composers.indexOf(draft);
			if (index >= 0) composers.splice(index, 1);
		};
	}, [draft]);
	return {
		title: t("plugin.name"),
		tooltipDescription: t("action.description"),
		icon: <span className="icon-[solar--bookmark-linear]" />,
		popover: { component: PromptPicker, size: "md", title: t("plugin.name") },
		tooltipLinks: [{ id: "manage", label: t("action.manage"), onSelect: () => openLibrary() }],
	};
}
