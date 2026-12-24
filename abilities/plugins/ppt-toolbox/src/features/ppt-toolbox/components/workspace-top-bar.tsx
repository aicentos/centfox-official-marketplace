import iconUrl from "../../../../assets/icon.png?inline";
import type { PptProjectInfo } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import type { Translate } from "../types";

interface WorkspaceTopBarProps {
	project: PptProjectInfo;
	t: Translate;
	onLibrary: () => void;
	onPresent: () => void;
	onExport: () => void;
	onContinue: () => void;
}

export function WorkspaceTopBar({
	project,
	t,
	onLibrary,
	onPresent,
	onExport,
	onContinue,
}: WorkspaceTopBarProps) {
	const exported = project.stage === "exported";
	const exportPrimary =
		project.exports.length > 0 &&
		project.drafts.length === 0 &&
		!project.materializePending &&
		!project.exportStale;
	const title = project.title || project.name;

	return (
		<header className="flex h-[52px] shrink-0 items-center gap-3 bg-panel px-4">
			<div className="flex min-w-0 items-center gap-2.5">
				<span className="flex shrink-0 items-center gap-2 text-ink">
					<img src={iconUrl} alt="" className="size-[18px] shrink-0 rounded-control" aria-hidden="true" />
					<span className="text-[13px] font-semibold">{t("plugin.name")}</span>
				</span>
				<Button variant="ghost" size="compact" onClick={onLibrary}>
					<span className="icon-[lucide--library] text-[14px]" aria-hidden="true" />
					{t("top.library")}
				</Button>
				<span className="flex min-w-0 items-center px-1.5 text-[13px] font-medium text-ink" title={title}>
					<span className="min-w-0 max-w-[260px] truncate">{title}</span>
				</span>
				<span className={`flex shrink-0 items-center gap-1.5 text-[11px] ${exported ? "text-status-export" : "text-status-draft"}`}>
					<span className={`size-1.5 rounded-full ${exported ? "bg-status-export" : "bg-status-draft"}`} aria-hidden="true" />
					{t(`stage.${project.stage}`)}
				</span>
			</div>

			<div className="ml-auto flex shrink-0 items-center gap-2">
				<Button variant="ghost" size="sm" onClick={onPresent} disabled={project.slides.length === 0}>
					<span className="icon-[lucide--play] text-[14px]" aria-hidden="true" />
					{t("top.present")}
				</Button>
				<Button
					variant={exportPrimary ? "primary" : "secondary"}
					size="sm"
					onClick={onExport}
					disabled={project.exports.length === 0}
				>
					<span className="icon-[lucide--download] text-[14px]" aria-hidden="true" />
					{t("top.exportPptx")}
				</Button>
				<Button variant="secondary" size="sm" onClick={onContinue}>
					<span className="icon-[lucide--square-pen] text-[14px]" aria-hidden="true" />
					{t("view.edit")}
				</Button>
			</div>
		</header>
	);
}
