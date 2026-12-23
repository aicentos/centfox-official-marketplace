import { padSlideNumber, type Translate } from "../types";

interface StatusBarProps {
	project?: unknown;
	index: number;
	total: number;
	zoom: number;
	savedAt: string;
	dirty: boolean;
	selectionText?: string;
	pendingDrafts?: number;
	stale?: boolean;
	reorderPending?: boolean;
	t: Translate;
}

export function StatusBar({
	index,
	total,
	savedAt,
	dirty,
	selectionText,
	pendingDrafts = 0,
	stale = false,
	reorderPending = false,
	t,
}: StatusBarProps) {
	return (
		<footer className="flex h-8 shrink-0 select-none items-center gap-4 bg-panel px-4 font-mono text-[11px] text-faint">
			{dirty ? (
				<span className="flex shrink-0 items-center gap-1.5 text-primary-ink">
					<span className="icon-[lucide--circle-dot] text-[12px]" aria-hidden="true" />
					{t("notes.dirty")}
				</span>
			) : (
				<span className="flex shrink-0 items-center gap-1.5">
					<span className="icon-[lucide--check-circle] text-[12px] text-success" aria-hidden="true" />
					{savedAt ? t("notes.savedAt", { time: savedAt }) : t("status.saved")}
				</span>
			)}
			{reorderPending ? (
				<span className="flex shrink-0 items-center gap-1.5 text-warning">
					<span className="icon-[lucide--triangle-alert] text-[12px]" aria-hidden="true" />
					{t("status.reorderPending")}
				</span>
			) : pendingDrafts > 0 ? (
				<span className="flex shrink-0 items-center gap-1.5 text-ai-ink">
					<span className="icon-[lucide--file-plus] text-[12px]" aria-hidden="true" />
					{t("status.pendingDrafts", { count: pendingDrafts })}
				</span>
			) : stale ? (
				<span className="flex shrink-0 items-center gap-1.5 text-warning">
					<span className="icon-[lucide--circle-alert] text-[12px]" aria-hidden="true" />
					{t("status.stale")}
				</span>
			) : null}
			{selectionText ? (
				<span className="flex shrink-0 items-center gap-1.5 text-primary-ink">
					<span className="icon-[lucide--crop] text-[12px]" aria-hidden="true" />
					{t("status.selection")} · {selectionText}
				</span>
			) : null}
			<span className="ml-auto flex shrink-0 items-center gap-1.5 text-muted">
				{total > 0 ? `${padSlideNumber(index + 1, total)} / ${padSlideNumber(total, total)}` : null}
			</span>
		</footer>
	);
}
