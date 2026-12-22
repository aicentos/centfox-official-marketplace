import type { PptProjectInfo, PptSlideEntry } from "../../../domain/project";
import {
	padSlideNumber,
	selectionPixels,
	slidePixelBox,
	type SlideSelection,
	type Translate,
} from "../types";

export interface AiHistoryEntry {
	slideName: string;
	time: string;
	text: string;
	scope: "page" | "selection";
}

interface AiPanelProps {
	mode: "page" | "selection";
	project: PptProjectInfo;
	slide?: PptSlideEntry;
	index: number;
	total: number;
	selection: SlideSelection | null;
	prompt: string;
	sending: boolean;
	history: AiHistoryEntry[];
	t: Translate;
	onPrompt: (value: string) => void;
	onSend: () => void;
	onCopy: () => void;
}

const CHIP_KEYS = {
	page: ["ai.chip.tighten", "ai.chip.layout", "ai.chip.example", "ai.chip.oral"],
	selection: ["ai.chip.oral", "ai.chip.shorter", "ai.chip.example", "ai.chip.rewrite"],
};

export function AiPanel({ mode, project, slide, index, total, selection, prompt, sending, history, t, onPrompt, onSend, onCopy }: AiPanelProps) {
	const box = slidePixelBox(slide?.aspectRatio);
	const pixels = selection ? selectionPixels(selection, slide?.aspectRatio) : null;
	const slideHistory = slide ? history.filter((entry) => entry.slideName === slide.name) : [];
	const chips = CHIP_KEYS[mode];

	const appendChip = (chip: string): void => {
		const current = prompt.trim();
		onPrompt(current ? `${current} · ${chip}` : chip);
	};

	return (
		<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-3 py-3">
			<div className="rounded-card bg-panel p-3.5">
				<div className="flex items-center gap-2">
					<span className="icon-[lucide--square-dashed] text-[15px] text-primary" aria-hidden="true" />
					<span className="min-w-0 flex-1 truncate text-[12.5px] font-medium text-foreground">
						{mode === "page"
							? t("ai.pageCard", { number: padSlideNumber(slide?.number ?? index + 1, total), title: slide?.title ?? "—" })
							: t("ai.selectionCard")}
					</span>
					<span className="shrink-0 font-mono text-[10.5px] tabular-nums text-faint">
						{padSlideNumber(index + 1, total)} / {padSlideNumber(total, total)}
					</span>
				</div>
				{mode === "page" ? (
					<p className="mt-1.5 font-mono text-[10.5px] text-faint">{t("ai.pageDims", { w: box.w, h: box.h })}</p>
				) : pixels ? (
					<p className="mt-1.5 font-mono text-[10.5px] text-faint">{t("ai.selectionDims", pixels)}</p>
				) : (
					<p className="mt-1.5 text-[11.5px] leading-relaxed text-faint">{t("ai.selectionEmpty")}</p>
				)}
			</div>

			<div className="rounded-card bg-panel p-3.5">
				<div className="flex items-center justify-between gap-2">
					<label htmlFor="ppt-ai-prompt" className="text-[12px] font-medium text-foreground">
						{mode === "page" ? t("ai.promptLabel.page") : t("ai.promptLabel.selection")}
					</label>
					<button
						type="button"
						onClick={onCopy}
						disabled={mode === "selection" && !selection}
						aria-label={t("ai.copy")}
						title={t("ai.copy")}
						className="flex size-7 items-center justify-center rounded-lg text-faint transition-colors hover:bg-raised hover:text-foreground disabled:opacity-30 disabled:hover:bg-transparent"
					>
						<span className="icon-[lucide--copy] text-[13px]" aria-hidden="true" />
					</button>
				</div>
				<textarea
					id="ppt-ai-prompt"
					value={prompt}
					onChange={(event) => onPrompt(event.target.value)}
					aria-label={t("ai.promptPlaceholder")}
					placeholder={t("ai.promptPlaceholder")}
					rows={4}
					className="mt-2 w-full resize-none rounded-lg bg-well p-3 text-[12.5px] leading-[1.7] text-foreground outline-none placeholder:text-faint focus:ring-1 focus:ring-primary/45"
				/>
				<div className="mt-2.5 flex flex-wrap gap-1.5">
					{chips.map((key) => (
						<button
							key={key}
							type="button"
							onClick={() => appendChip(t(key))}
							className="rounded-full bg-well px-2.5 py-[5px] text-[11px] text-muted transition-colors hover:bg-raised hover:text-foreground"
						>
							{t(key)}
						</button>
					))}
				</div>
				<button
					type="button"
					onClick={onSend}
					disabled={sending || (mode === "selection" && !selection)}
					className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-lg bg-primary text-[12.5px] font-semibold text-primary-foreground shadow-[inset_0_1px_0_rgba(255,255,255,0.28),0_6px_16px_rgba(255,83,71,0.2)] transition-colors hover:bg-primary-hover disabled:opacity-40"
				>
					<span className={`icon-[lucide--${mode === "page" ? "layout-template" : "send"}] text-[14px]`} aria-hidden="true" />
					{sending ? t("ai.sending") : mode === "page" ? t("ai.generate") : t("ai.send")}
				</button>
				<p className="mt-2 flex items-center gap-1.5 font-mono text-[10.5px] text-success">
					<span className="icon-[lucide--shield-check] text-[12px]" aria-hidden="true" />
					{mode === "page"
						? t("ai.shield.page", { count: Math.max(0, total - 1) })
						: t("ai.shield.selection")}
				</p>
			</div>

			<div className="rounded-card bg-panel p-3.5">
				<div className="flex items-center justify-between gap-2">
					<span className="text-[12px] font-medium text-foreground">{t("ai.history")}</span>
					<span className="font-mono text-[10.5px] text-faint">{slideHistory.length}</span>
				</div>
				{slideHistory.length > 0 ? (
					<ul className="mt-3 flex flex-col gap-2.5">
						{slideHistory.slice(0, 4).map((entry, entryIndex) => (
							<li key={`${entry.time}-${entryIndex}`} className="flex items-start gap-2">
								<span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full bg-success/15 text-success">
									<span className="icon-[lucide--check] text-[10px]" aria-hidden="true" />
								</span>
								<div className="min-w-0">
									<p className="font-mono text-[10.5px] text-faint">
										{entry.time} · {entry.scope === "page" ? t("ai.pageTitle") : t("ai.selectionTitle")}
									</p>
									<p className="mt-0.5 truncate text-[11.5px] text-muted">{entry.text || t("ai.historySent")}</p>
								</div>
							</li>
						))}
					</ul>
				) : (
					<p className="mt-2 text-[11.5px] text-faint">{t("ai.historyEmpty")}</p>
				)}
				<p className="mt-3 text-[10.5px] leading-relaxed text-faint">{project.title || project.name}</p>
			</div>
		</div>
	);
}
