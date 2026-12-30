import { useTranslation } from "@astravia-org/plugin-sdk";
import {
	Button,
	DropdownMenu,
	DropdownMenuContent,
	DropdownMenuItem,
	DropdownMenuSeparator,
	DropdownMenuTrigger,
} from "@astravia-org/ui";
import type { ReactElement } from "react";
import { copyPrompt } from "../../../actions";
import type { SavedPrompt } from "../../../prompts";
import { runtime } from "../../../runtime";
import { IconButton } from "../../../shared/components/IconButton";
import { PLUGIN_ROOT } from "../../../shared/plugin-root";
import type { PromptEditorTarget } from "../editor-target";

const CARD =
	"relative flex h-32 flex-col gap-1.5 rounded-2xl bg-foreground/[0.035] p-4 text-left transition-colors hover:bg-foreground/[0.06]";

export function PromptCard({
	prompt,
	onOpen,
}: {
	readonly prompt: SavedPrompt;
	readonly onOpen: (open: PromptEditorTarget) => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<li className={`${CARD} group has-[[data-state=open]]:bg-foreground/[0.06]`}>
			{/* Covers the card, so the buttons above it are not nested inside another button. */}
			<button
				type="button"
				aria-label={`${t("action.edit")} ${prompt.title}`}
				onClick={() => onOpen({ kind: "edit", id: prompt.id })}
				className="absolute inset-0 rounded-2xl outline-none focus-visible:ring-2 focus-visible:ring-ring"
			/>
			<h3 className="truncate pr-14 text-[13px] leading-5 font-semibold text-foreground">{prompt.title}</h3>
			<p className="line-clamp-3 text-[12px] leading-relaxed whitespace-pre-line text-muted-foreground">
				{prompt.content}
			</p>
			<div className="absolute top-2.5 right-2.5 flex opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100">
				<IconButton label={t("action.copy")} icon="icon-[solar--copy-linear]" onClick={() => void copyPrompt(prompt)} />
				<DropdownMenu>
					<DropdownMenuTrigger asChild>
						<Button variant="ghost" size="icon-sm" aria-label={t("action.more")}>
							<span aria-hidden className="icon-[solar--menu-dots-bold] size-4" />
						</Button>
					</DropdownMenuTrigger>
					<DropdownMenuContent {...PLUGIN_ROOT} align="end">
						<DropdownMenuItem onSelect={() => runtime().store.setPinned(prompt.id, !prompt.pinned)}>
							<span aria-hidden className="icon-[solar--pin-linear] size-4" />
							{t(prompt.pinned ? "action.unpin" : "action.pin")}
						</DropdownMenuItem>
						<DropdownMenuItem onSelect={() => onOpen({ kind: "edit", id: prompt.id })}>
							<span aria-hidden className="icon-[solar--pen-2-linear] size-4" />
							{t("action.edit")}
						</DropdownMenuItem>
						<DropdownMenuSeparator />
						<DropdownMenuItem className="text-destructive" onSelect={() => onOpen({ kind: "delete", id: prompt.id })}>
							<span aria-hidden className="icon-[solar--trash-bin-minimalistic-linear] size-4" />
							{t("action.delete")}
						</DropdownMenuItem>
					</DropdownMenuContent>
				</DropdownMenu>
			</div>
		</li>
	);
}
