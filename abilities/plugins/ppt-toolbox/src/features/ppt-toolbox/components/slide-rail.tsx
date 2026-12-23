import type { DeckEntry, PageDraft } from "../../../domain/page-draft";
import { deckEntryKey } from "../../../domain/page-draft";
import { Button } from "../../../shared/components/button";
import { DRAFT_STATUS_ICON, padSlideNumber, type Translate } from "../types";

interface SlideRailProps {
	entries: DeckEntry[];
	slideImages: Record<string, string>;
	activeKey: string;
	activePageCount: number;
	t: Translate;
	onSelectPage: (index: number) => void;
	onSelectDraft: (draft: PageDraft) => void;
	onAddPage: () => void;
}

export function SlideRail({
	entries,
	slideImages,
	activeKey,
	activePageCount,
	t,
	onSelectPage,
	onSelectDraft,
	onAddPage,
}: SlideRailProps) {
	const pageCount = entries.filter((entry) => entry.type === "page").length;
	let pageNumber = 0;

	return (
		<aside className="flex h-full w-[160px] shrink-0 flex-col bg-panel">
			<div className="flex h-11 shrink-0 items-center justify-between gap-2 px-3">
				<h2 className="text-[12px] font-semibold text-ink">{t("slides.title")}</h2>
				<span className="font-mono text-[11px] tabular-nums text-faint">{pageCount}</span>
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto px-3 pb-3 pt-1">
				{entries.map((entry) => {
					const key = deckEntryKey(entry);
					const active = key === activeKey;
					if (entry.type === "page") {
						const index = pageNumber;
						pageNumber += 1;
						const thumb = slideImages[entry.slide.name];
						return (
							<Button
								key={key}
								variant="bare"
								size="auto"
								aria-current={active ? "true" : undefined}
								onClick={() => onSelectPage(index)}
								title={entry.slide.title}
								className={`group flex w-full items-start gap-2 rounded-control p-1.5 text-left transition-colors ${
									active ? "bg-primary/12" : "hover:bg-panel-2"
								}`}
							>
								<span
									className={`flex size-5 shrink-0 items-center justify-center rounded-full font-mono text-[11px] tabular-nums ${
										active ? "bg-primary font-semibold text-primary-foreground" : "bg-panel-2 text-faint"
									}`}
								>
									{padSlideNumber(entry.slide.number, activePageCount)}
								</span>
								<span
								className={`relative aspect-video w-[106px] shrink-0 overflow-hidden rounded-control bg-stage transition-colors ${
										active
											? "ring-2 ring-primary ring-offset-2 ring-offset-panel"
											: "ring-1 ring-line group-hover:ring-primary/40"
									}`}
								>
									{thumb ? (
										<img src={thumb} alt="" className="size-full object-cover" draggable={false} />
									) : (
										<span className="flex size-full items-center justify-center text-faint">
											<span className="icon-[lucide--image] text-[16px]" aria-hidden="true" />
										</span>
									)}
								</span>
							</Button>
						);
					}
					const draft = entry.draft;
					const statusIcon = DRAFT_STATUS_ICON[draft.status];
					return (
						<Button
							key={key}
							variant="bare"
							size="auto"
							aria-current={active ? "true" : undefined}
							aria-label={t("rail.planned", { brief: draft.brief })}
							onClick={() => onSelectDraft(draft)}
							title={draft.brief}
							className={`group flex w-full items-start gap-2 rounded-control p-1.5 text-left transition-colors ${
								active ? "bg-primary/12" : "hover:bg-panel-2"
							}`}
						>
							<span
								className={`flex size-5 shrink-0 items-center justify-center pt-0.5 ${
									draft.status === "failed" ? "text-danger" : active ? "text-ai" : "text-faint"
								}`}
							>
								<span className={`${statusIcon} text-[12px]`} aria-hidden="true" />
							</span>
							<span
							className={`relative aspect-video w-[106px] shrink-0 overflow-hidden rounded-control bg-panel-2 p-2 transition-colors ${
									active
										? "ring-2 ring-primary ring-offset-2 ring-offset-panel"
										: "ring-1 ring-line group-hover:ring-ai/40"
								}`}
							>
								<span className="flex items-center gap-1 font-mono text-[11px] uppercase tracking-wide text-ai">
									<span className="icon-[lucide--file-plus] text-[11px]" aria-hidden="true" />
									{t("ai.new")}
								</span>
								<span className="mt-1 line-clamp-2 text-[11px] leading-[1.35] text-muted">{draft.brief}</span>
							</span>
						</Button>
					);
				})}
				{entries.length === 0 ? (
					<p className="px-1 pt-2 text-[11.5px] leading-relaxed text-faint">{t("slides.empty.title")}</p>
				) : null}
			</div>
			<div className="shrink-0 px-3 pb-3">
				<Button
					variant="secondary"
					size="md"
					onClick={onAddPage}
					aria-label={t("rail.addPage")}
					title={t("rail.addPage")}
					className="w-full gap-1.5 text-[11.5px] font-medium"
				>
					<span className="icon-[lucide--plus] text-[14px] text-primary-ink" aria-hidden="true" />
					{t("rail.addPage")}
				</Button>
			</div>
		</aside>
	);
}
