import { useTranslation } from "@astravia-org/plugin-sdk";
import { Button } from "@astravia-org/ui";
import { type ReactElement, useEffect, useMemo, useState } from "react";
import { openLibrary } from "../../../actions";
import { findPrompts } from "../../../prompts";
import { useLibraryRequest } from "../../../runtime";
import { usePrompts } from "../../../store";
import { LoadFailed } from "../../../shared/components/LoadFailed";
import { SearchField } from "../../../shared/components/SearchField";
import type { PromptEditorTarget } from "../editor-target";
import { DeletePrompt } from "./DeletePrompt";
import { PromptCard } from "./PromptCard";
import { PromptEditor } from "./PromptEditor";
import { Starters } from "./Starters";

const GRID = "grid grid-cols-[repeat(auto-fill,minmax(15.5rem,1fr))] gap-3";

/** The page behind the sidebar entry, where prompts are written and looked after. */
export function LibraryView(): ReactElement {
	const { t } = useTranslation();
	const { status, prompts } = usePrompts();
	const [query, setQuery] = useState("");
	const [open, setOpen] = useState<PromptEditorTarget | null>(null);
	const found = useMemo(() => findPrompts(prompts, query), [prompts, query]);

	// Keep the suggestions while the page stays open, so several can be added in a row.
	const [startedEmpty, setStartedEmpty] = useState(false);
	const empty = status === "ready" && prompts.length === 0;
	useEffect(() => {
		if (empty) setStartedEmpty(true);
	}, [empty]);

	// The composer and the side panel open this page to write or edit one prompt.
	const request = useLibraryRequest();
	useEffect(() => {
		if (!request) return;
		if (request.kind === "new") setOpen({ kind: "new" });
		else if (request.kind === "edit") setOpen({ kind: "edit", id: request.id });
		else setOpen(null);
	}, [request]);
	const close = (): void => {
		setOpen(null);
		if (request && request.kind !== "browse") openLibrary();
	};

	const target = open && open.kind !== "new" ? prompts.find((prompt) => prompt.id === open.id) : undefined;
	const groups = [
		{ key: "pinned", items: found.filter((prompt) => prompt.pinned) },
		{ key: "all", items: found.filter((prompt) => !prompt.pinned) },
	].filter((group) => group.items.length > 0);

	return (
		<div className="h-full w-full overflow-y-auto [scrollbar-gutter:stable]">
			<div className="mx-auto flex w-full max-w-4xl flex-col gap-8 px-8 pt-2 pb-12">
				<header className="flex flex-wrap items-end justify-between gap-4">
					<div className="flex flex-col gap-1">
						<h1 className="text-[26px] leading-tight font-bold tracking-tight text-foreground">{t("plugin.name")}</h1>
						<p className="text-[13px] text-muted-foreground">{t("view.tagline")}</p>
					</div>
					{status === "ready" ? (
						<div className="flex items-center gap-2">
							{prompts.length > 0 ? (
								<SearchField className="w-52" value={query} onChange={setQuery} />
							) : null}
							<Button variant="primary" onClick={() => setOpen({ kind: "new" })}>
								{t("action.new")}
							</Button>
						</div>
					) : null}
				</header>

				{status === "failed" ? <LoadFailed /> : null}
				{groups.map((group) => (
					<section key={group.key} className="flex flex-col gap-3">
						{groups.length > 1 || group.key === "pinned" ? (
							<h2 className="flex items-baseline gap-2 text-[13px] font-semibold text-foreground">
								{t(`group.${group.key}`)}
								<span className="text-[11px] font-normal text-muted-foreground/60 tabular-nums">
									{group.items.length}
								</span>
							</h2>
						) : null}
						<ul className={GRID}>
							{group.items.map((prompt) => (
								<PromptCard key={prompt.id} prompt={prompt} onOpen={setOpen} />
							))}
						</ul>
					</section>
				))}
				{prompts.length > 0 && found.length === 0 ? (
					<p className="py-16 text-center text-[13px] text-muted-foreground">{t("search.empty")}</p>
				) : null}
				{status === "ready" && (empty || startedEmpty) && !query ? <Starters prompts={prompts} /> : null}
			</div>

			{open?.kind === "new" && status === "ready" ? <PromptEditor onClose={close} /> : null}
			{open?.kind === "edit" && target ? <PromptEditor key={target.id} prompt={target} onClose={close} /> : null}
			{open?.kind === "delete" && target ? <DeletePrompt prompt={target} onClose={close} /> : null}
		</div>
	);
}
