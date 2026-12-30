import { useTranslation } from "@astravia-org/plugin-sdk";
import {
	Button,
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@astravia-org/ui";
import type { ReactElement } from "react";
import type { SavedPrompt } from "../../../prompts";
import { runtime } from "../../../runtime";
import { PLUGIN_ROOT } from "../../../shared/plugin-root";

export function DeletePrompt({
	prompt,
	onClose,
}: {
	readonly prompt: SavedPrompt;
	readonly onClose: () => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<Dialog open onOpenChange={(open) => !open && onClose()}>
			<DialogContent {...PLUGIN_ROOT} className="max-w-sm" showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>{t("delete.title", { title: prompt.title })}</DialogTitle>
					<DialogDescription>{t("delete.hint")}</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button variant="ghost" onClick={onClose}>
						{t("action.cancel")}
					</Button>
					<Button
						variant="destructive"
						onClick={() => {
							runtime().store.remove(prompt.id);
							onClose();
						}}
					>
						{t("action.delete")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
