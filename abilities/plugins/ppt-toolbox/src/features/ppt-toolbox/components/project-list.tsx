import type { PptProjectInfo } from "../../../domain/project";
import { PROJECT_STAGE_LABEL_KEYS } from "../../../domain/project";
import { Button } from "../../../shared/components/button";

interface ProjectListProps {
	projects: PptProjectInfo[];
	selectedRoot: string | null;
	loading: boolean;
	cwd: string | null;
	t: (key: string, values?: Record<string, string | number>) => string;
	onSelect: (root: string) => void;
	onRefresh: () => void;
}

function stageTone(stage: PptProjectInfo["stage"]): string {
	switch (stage) {
		case "exported":
			return "ppt-accent-soft text-[var(--ppt-accent)]";
		case "authoring":
			return "ppt-inset text-[var(--ppt-ink-soft)]";
		case "confirming":
			return "ppt-accent-soft text-[var(--ppt-accent)]";
		default:
			return "ppt-inset text-[var(--ppt-ink-faint)]";
	}
}

export function ProjectList({ projects, selectedRoot, loading, cwd, t, onSelect, onRefresh }: ProjectListProps) {
	return (
		<aside className="ppt-panel ppt-divider-r flex h-full w-[248px] shrink-0 flex-col">
			<div className="flex items-center justify-between gap-2 px-4 pb-3 pt-4">
				<div className="flex min-w-0 items-center gap-2.5">
					<div className="ppt-accent-soft flex size-8 shrink-0 items-center justify-center rounded-[10px] text-[var(--ppt-accent)]">
						<span className="icon-[solar--presentation-graph-bold] text-[16px]" aria-hidden="true" />
					</div>
					<div className="min-w-0">
						<h1 className="truncate text-[13px] font-bold tracking-tight text-[var(--ppt-ink)]">{t("view.title")}</h1>
						<p className="truncate text-[11px] text-[var(--ppt-ink-faint)]">{t("view.subtitle")}</p>
					</div>
				</div>
				<Button
					variant="ghost"
					size="icon"
					onClick={onRefresh}
					title={t("view.refresh")}
					aria-label={t("view.refresh")}
				>
					<span
						className={`icon-[solar--refresh-bold] text-[14px] ${loading ? "animate-spin" : ""}`}
						aria-hidden="true"
					/>
				</Button>
			</div>

			<div className="flex items-center justify-between px-4 pb-2">
				<span className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ppt-ink-faint)]">
					{t("view.projectCount", { count: projects.length })}
				</span>
				{loading ? <span className="text-[11px] text-[var(--ppt-ink-faint)]">{t("view.scanning")}</span> : null}
			</div>

			<nav className="min-h-0 flex-1 overflow-y-auto px-2 pb-3" aria-label={t("view.projects")}>
				<ul className="flex flex-col gap-1">
					{projects.map((project) => {
						const selected = project.root === selectedRoot;
						return (
							<li key={project.root}>
								<button
									type="button"
									onClick={() => onSelect(project.root)}
									aria-current={selected ? "true" : undefined}
									className="ppt-row flex w-full flex-col gap-1.5 rounded-[10px] px-3 py-2.5 text-left focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ppt-accent)]"
								>
									<span className="flex items-baseline justify-between gap-2">
										<span className="min-w-0 truncate text-[12.5px] font-medium text-[var(--ppt-ink)]">
											{project.title || project.name}
										</span>
										<span className="shrink-0 font-mono text-[11px] tabular-nums text-[var(--ppt-ink-faint)]">
											{project.slides.length > 0 ? project.slides.length : "—"}
										</span>
									</span>
									<span className="flex items-center justify-between gap-2">
										<span className="flex min-w-0 items-center gap-1.5">
											<span
												className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium leading-none ${stageTone(project.stage)}`}
											>
												{t(PROJECT_STAGE_LABEL_KEYS[project.stage])}
											</span>
											{project.services.confirm || project.services.preview ? (
												<span className="ppt-live-dot size-1.5 shrink-0 rounded-full bg-emerald-500" aria-hidden="true" />
											) : null}
										</span>
										<span className="min-w-0 truncate font-mono text-[11px] text-[var(--ppt-ink-faint)]" title={project.relPath}>
											{project.relPath}
										</span>
									</span>
								</button>
							</li>
						);
					})}
				</ul>
			</nav>

			{cwd ? (
				<div className="ppt-divider-t px-4 py-3">
					<p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ppt-ink-faint)]">{t("view.cwd")}</p>
					<p className="mt-1 truncate font-mono text-[11px] text-[var(--ppt-ink-faint)]" title={cwd}>
						{cwd}
					</p>
				</div>
			) : null}
		</aside>
	);
}
