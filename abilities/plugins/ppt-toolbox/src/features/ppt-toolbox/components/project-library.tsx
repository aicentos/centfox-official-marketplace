import { useMemo, useState } from "react";
import type { PptProjectInfo } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import { formatClock } from "../format";
import type { Translate } from "../types";

interface ProjectLibraryProps {
	projects: PptProjectInfo[];
	selectedRoot: string | null;
	activeThumb?: string;
	covers: Record<string, string>;
	locale: string;
	loading: boolean;
	t: Translate;
	onSelect: (root: string) => void;
	onRefresh: () => void;
}

function stageTone(stage: PptProjectInfo["stage"]): string {
	return stage === "exported" ? "text-success" : "text-warning";
}

const skeletonRows = [0, 1];

export function ProjectLibrary({ projects, selectedRoot, activeThumb, covers, locale, loading, t, onSelect, onRefresh }: ProjectLibraryProps) {
	const [searching, setSearching] = useState(false);
	const [query, setQuery] = useState("");
	const visible = useMemo(() => {
		const keyword = query.trim().toLowerCase();
		if (!keyword) return projects;
		return projects.filter((project) => `${project.title} ${project.name} ${project.relPath}`.toLowerCase().includes(keyword));
	}, [projects, query]);
	const selected = projects.find((project) => project.root === selectedRoot);

	return (
		<aside className="flex h-full w-[196px] shrink-0 flex-col bg-panel">
			<div className="flex items-center justify-between gap-2 px-3.5 pb-1 pt-4">
				<div className="flex items-baseline gap-1.5">
					<h2 className="text-[12.5px] font-semibold text-ink">{t("top.library")}</h2>
					<span className="font-mono text-[11px] text-faint">{projects.length}</span>
				</div>
				<div className="flex items-center gap-0.5">
					<Button
						variant="ghost"
						size="icon"
						aria-label={t("library.search")}
						title={t("library.search")}
						onClick={() => setSearching((value) => !value)}
					>
						<span className="icon-[lucide--search] text-[14px]" aria-hidden="true" />
					</Button>
					<Button
						variant="ghost"
						size="icon"
						aria-label={t("view.refresh")}
						title={t("view.refresh")}
						onClick={onRefresh}
					>
						<span className={`icon-[lucide--refresh-cw] text-[13px] ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
					</Button>
				</div>
			</div>

			{searching ? (
				<div className="px-3 pb-1 pt-1.5">
					<input
						value={query}
						onChange={(event) => setQuery(event.target.value)}
						placeholder={t("library.search")}
						aria-label={t("library.search")}
						className="h-8 w-full rounded-control bg-well px-2.5 text-[12px] text-ink outline-none placeholder:text-faint focus:ring-1 focus:ring-primary/50"
					/>
				</div>
			) : null}

			<div className="mt-2 flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto px-2.5 pb-2">
				{visible.map((project) => {
					const active = project.root === selectedRoot;
					const thumb = covers[project.root] ?? (active ? activeThumb : undefined);
					return (
						<button
							key={project.root}
							type="button"
							aria-current={active ? "true" : undefined}
							onClick={() => onSelect(project.root)}
							title={project.title || project.name}
							className={`group w-full rounded-card p-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary ${active ? "bg-panel-2" : "hover:bg-well"}`}
						>
							<div className={`relative aspect-video w-full overflow-hidden rounded-control bg-stage ring-1 transition-colors ${active ? "ring-primary/60" : "ring-line"}`}>
								{thumb ? (
									<img src={thumb} alt="" className="size-full object-cover" draggable={false} />
								) : (
									<span className="flex size-full items-center justify-center text-faint">
										<span className="icon-[lucide--presentation] text-[20px]" aria-hidden="true" />
									</span>
								)}
							</div>
							<div className="mt-2 flex items-center gap-1.5">
								<span className="min-w-0 flex-1 truncate text-[12px] font-medium text-ink">{project.title || project.name}</span>
								{active ? <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-hidden="true" /> : null}
							</div>
							<div className="mt-1 flex items-center justify-between gap-1 font-mono text-[11px] text-faint">
								<span className={`flex items-center gap-1 ${stageTone(project.stage)}`}>
									<span
										className={`icon-[lucide--${project.stage === "exported" ? "check-circle" : "pencil-line"}] text-[11px]`}
										aria-hidden="true"
									/>
									<span className="truncate">{t(`stage.${project.stage}`)}</span>
								</span>
								<span className="flex shrink-0 items-center gap-1">
									<span className="icon-[lucide--clock] text-[11px]" aria-hidden="true" />
									{formatClock(project.updatedAt, locale)}
								</span>
							</div>
						</button>
					);
				})}
				{!loading && projects.length === 0 ? (
					<p className="px-1 pt-2 text-[11.5px] leading-relaxed text-faint">{t("view.empty.title")}</p>
				) : null}
				{loading && projects.length === 0 ? (
					<div className="flex flex-col gap-2 pt-1">
						{skeletonRows.map((item) => (
							<div key={item} className="h-[118px] animate-pulse rounded-card bg-well" />
						))}
					</div>
				) : null}
			</div>

			<div className="flex items-center gap-1.5 px-3.5 pb-3 pt-2 text-[11px] text-faint">
				<span className="icon-[lucide--folder] text-[12px]" aria-hidden="true" />
				<span className="min-w-0 truncate" title={selected?.root}>
					{selected?.relPath ?? "—"}
				</span>
			</div>
		</aside>
	);
}
