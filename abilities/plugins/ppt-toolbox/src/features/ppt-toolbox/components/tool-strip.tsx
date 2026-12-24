import type { PptServiceInfo } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import type { AiMode, Translate } from "../types";

interface ToolStripProps {
	mode: AiMode;
	service?: PptServiceInfo;
	t: Translate;
	onMode: (mode: AiMode) => void;
}

export function ToolStrip({ mode, service, t, onMode }: ToolStripProps) {
	const hint =
		mode === "page"
			? t("ai.hint.page")
			: mode === "selection"
				? t("ai.hint.selection")
				: mode === "new"
					? t("ai.hint.new")
					: t("ai.hint.idle");

	return (
		<div className="flex h-11 shrink-0 items-center gap-3 bg-stage px-6">
			<div className="flex shrink-0 items-center gap-0.5 rounded-control bg-panel p-0.5 ring-1 ring-line">
				<Button
					variant="aiSelector"
					size="auto"
					aria-pressed={mode === "page"}
					onClick={() => onMode("page")}
					className="flex items-center gap-1.5 px-2.5 py-1.5"
				>
					<span className="icon-[lucide--layout-template] text-[13px]" aria-hidden="true" />
					{t("ai.page")}
				</Button>
				<Button
					variant="aiSelector"
					size="auto"
					aria-pressed={mode === "selection"}
					onClick={() => onMode("selection")}
					className="flex items-center gap-1.5 px-2.5 py-1.5"
				>
					<span className="icon-[lucide--crop] text-[13px]" aria-hidden="true" />
					{t("ai.selection")}
				</Button>
			</div>
			<span className="min-w-0 flex-1 truncate text-[12px] text-faint">{hint}</span>
			{service ? (
				<a
					href={service.url}
					target="_blank"
					rel="noreferrer"
					className="flex h-7 shrink-0 items-center gap-1.5 rounded-control px-2 font-mono text-[11px] text-success transition-colors hover:bg-panel"
				>
					<span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
					{service.kind === "confirm" ? t("service.title.confirming") : t("service.title.preview")}
				</a>
			) : null}
			{mode ? (
				<Button
					variant="ghost"
					size="compact"
					onClick={() => onMode(null)}
					className="gap-1.5 px-2.5"
				>
					<span className="icon-[lucide--x] text-[13px]" aria-hidden="true" />
					{t("ai.cancel")}
				</Button>
			) : null}
		</div>
	);
}
