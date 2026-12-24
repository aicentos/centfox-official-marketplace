import { useMemo, useState } from "react";
import iconUrl from "../../../../assets/icon.png?inline";
import type { PptProjectInfo } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import { formatBytes, formatClock } from "../format";
import type { Translate } from "../types";

interface LibraryOverviewProps {
	projects: PptProjectInfo[];
	locale: string;
	t: Translate;
	onOpen: (root: string) => void;
	onRefresh: () => void;
}

export function LibraryOverview({ projects, locale, t, onOpen, onRefresh }: LibraryOverviewProps) {
	const [query, setQuery] = useState("");
	const visible = useMemo(() => {
		const keyword = query.trim().toLowerCase();
		if (!keyword) return projects;
		return projects.filter((project) => `${project.title} ${project.name} ${project.relPath}`.toLowerCase().includes(keyword));
	}, [projects, query]);

	return (
		<div className="ppt-root flex h-full min-h-0 w-full flex-col bg-surface text-ink">
			<header className="flex h-[52px] shrink-0 items-center gap-3 px-5">
				<span className="flex shrink-0 items-center gap-2 text-ink">
					<img src={iconUrl} alt="" className="size-5 shrink-0 rounded-control" aria-hidden="true" />
					<span className="text-[13px] font-semibold">{t("plugin.name")}</span>
				</span>
				<div className="ml-auto flex items-center gap-1">
					<Button
						variant="ghost"
						size="iconMd"
						onClick={onRefresh}
						aria-label={t("library.refresh")}
						title={t("library.refresh")}
					>
						<span className="icon-[lucide--refresh-cw] text-[15px]" aria-hidden="true" />
					</Button>
				</div>
			</header>

			<div className="min-h-0 flex-1 overflow-y-auto px-6 pb-10 pt-3">
				<div className="mx-auto flex max-w-[1120px] flex-col gap-6">
					<div className="flex flex-wrap items-end justify-between gap-4">
						<div className="flex items-baseline gap-2.5">
							<h1 className="font-display text-[28px] font-semibold tracking-tight text-ink">{t("library.title")}</h1>
							<span className="font-mono text-[12px] text-faint">{projects.length}</span>
						</div>
						<label className="flex h-9 w-[260px] max-w-full items-center gap-2 rounded-control bg-panel px-3 focus-within:ring-1 focus-within:ring-primary/50">
							<span className="icon-[lucide--search] text-[14px] text-faint" aria-hidden="true" />
							<input
								value={query}
								onChange={(event) => setQuery(event.target.value)}
								placeholder={t("library.search")}
								aria-label={t("library.search")}
								className="min-w-0 flex-1 bg-transparent text-[12px] text-ink outline-none placeholder:text-faint"
							/>
						</label>
					</div>

					{visible.length > 0 ? (
						<div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
							{visible.map((project, cardIndex) => {
								const exported = project.stage === "exported";
								const latest = [...project.exports].sort((a, b) => b.modifiedAt - a.modifiedAt)[0];
								return (
									<Button
										key={project.root}
										variant="bare"
										size="auto"
										onClick={() => onOpen(project.root)}
										className="group flex w-full flex-col items-stretch rounded-panel bg-panel p-4 text-left transition-colors hover:bg-panel-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
									>
										<span className="flex items-center gap-2">
											<span
												className={`inline-flex items-center gap-1.5 rounded-full px-2 py-1 font-mono text-[11px] ${
													exported ? "bg-success/12 text-success" : "bg-warning/12 text-warning"
												}`}
											>
												<span
													className={`icon-[lucide--${exported ? "check-circle" : "pencil-line"}] text-[11px]`}
													aria-hidden="true"
												/>
												{exported ? t("library.exported") : t("library.inProgress")}
											</span>
											<span className="ml-auto font-mono text-[11px] tabular-nums text-faint">
												{String(cardIndex + 1).padStart(2, "0")}
											</span>
										</span>

										<span className="mt-5 block font-display text-[22px] font-semibold leading-tight tracking-tight text-ink">
											{project.title || project.name}
										</span>
										<span className="mt-1.5 block truncate font-mono text-[11px] text-faint">{project.relPath}</span>

										{latest ? (
											<span className="mt-4 flex items-center gap-2 rounded-card bg-well px-3 py-2.5">
												<span className="icon-[lucide--file-text] shrink-0 text-[15px] text-primary-ink" aria-hidden="true" />
												<span className="min-w-0 flex-1 truncate font-mono text-[11px] text-muted">{latest.name}</span>
												<span className="shrink-0 font-mono text-[11px] text-faint">{formatBytes(latest.size)}</span>
											</span>
										) : (
											<span className="mt-4 flex items-center gap-2 rounded-card bg-well px-3 py-2.5 text-[11.5px] text-faint">
												<span className="icon-[lucide--file-clock] text-[14px]" aria-hidden="true" />
												{t(`stage.${project.stage}`)}
											</span>
										)}

										<span className="mt-4 flex items-center gap-4 font-mono text-[11px] text-faint">
											<span className="flex items-center gap-1.5" title={t("library.pages", { count: project.slides.length })}>
												<span className="icon-[lucide--files] text-[12px]" aria-hidden="true" />
												{project.slides.length}
											</span>
											{project.drafts.length > 0 ? (
												<span className="flex items-center gap-1.5 text-ai-ink">
													<span className="icon-[lucide--file-plus] text-[12px]" aria-hidden="true" />
													{t("library.drafts", { count: project.drafts.length })}
												</span>
											) : null}
											<span className="flex items-center gap-1.5">
												<span className="icon-[lucide--clock] text-[12px]" aria-hidden="true" />
												{formatClock(project.updatedAt, locale)}
											</span>
											<span className="ml-auto flex items-center gap-1.5 text-primary-ink transition-transform group-hover:translate-x-0.5">
												{t("library.open")}
												<span className="icon-[lucide--arrow-right] text-[12px]" aria-hidden="true" />
											</span>
										</span>
									</Button>
								);
							})}
						</div>
					) : query.trim() ? (
						<div className="flex flex-col items-center gap-2 rounded-panel bg-panel px-6 py-16 text-center">
							<span className="icon-[lucide--search-x] text-[26px] text-faint" aria-hidden="true" />
							<p className="text-[13px] font-medium text-ink">{t("view.empty.title")}</p>
							<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.empty.hint")}</p>
						</div>
					) : (
						<div className="flex flex-col items-center gap-2 rounded-panel bg-panel px-6 py-16 text-center">
							<span className="icon-[lucide--presentation] text-[26px] text-faint" aria-hidden="true" />
							<p className="text-[13px] font-medium text-ink">{t("view.empty.title")}</p>
							<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.empty.hint")}</p>
						</div>
					)}
				</div>
			</div>
		</div>
	);
}
