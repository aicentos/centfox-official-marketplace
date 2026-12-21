import { useEffect, useState, type ReactNode } from "react";
import { useActiveConversation, useTranslation } from "@astravia-org/plugin-sdk";
import type { PptProjectInfo } from "../../../domain/project";
import { writeSlideNotes } from "../../../domain/project-scan";
import { getPptToolboxRuntime } from "../../../runtime";
import { Button } from "../../../shared/components/button";
import {
	peekPendingPptFocusRoot,
	subscribePptToolboxFocus,
	takePendingPptFocusRoot,
} from "../../../shared/events/ppt-toolbox-refresh";
import { usePptProjectDetail } from "../hooks/use-ppt-project-detail";
import { usePptProjects } from "../hooks/use-ppt-projects";
import { ConfirmSummaryCard } from "./confirm-summary-card";
import { EmptySurface } from "./empty-surface";
import { ExportListCard } from "./export-list-card";
import { ProjectList } from "./project-list";
import { ServiceBanner } from "./service-banner";
import { SlidePreview, type SlideSelection } from "./slide-preview";
import { StageSteps } from "./stage-steps";

function MetaChip({ children }: { children: ReactNode }) {
	return (
		<span className="ppt-inset inline-flex max-w-full items-center truncate rounded px-2 py-1 text-[11px] leading-none text-[var(--ppt-ink-faint)]">
			{children}
		</span>
	);
}

function LoadingCard({ lines = 3 }: { lines?: number }) {
	return (
		<div className="ppt-card p-4 sm:p-5">
			<div className="h-3 w-24 animate-pulse rounded bg-[var(--ppt-well)]" />
			<div className="mt-3 flex flex-col gap-2.5">
				{Array.from({ length: lines }).map((_, index) => (
					<div
						key={index}
						className="h-2.5 animate-pulse rounded bg-[var(--ppt-well)]"
						style={{ width: `${[92, 74, 58, 82][index % 4]}%` }}
					/>
				))}
			</div>
		</div>
	);
}

function PipelineSteps({ t }: { t: (key: string, values?: Record<string, string | number>) => string }) {
	const steps = ["view.empty.step.confirm", "view.empty.step.slides", "view.empty.step.preview", "view.empty.step.export"];
	return (
		<ol className="grid w-full grid-cols-1 gap-1.5 text-left sm:grid-cols-2">
			{steps.map((key, index) => (
				<li key={key} className="ppt-inset flex items-center gap-2.5 rounded-[6px] px-3 py-2">
					<span className="ppt-well flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-[var(--ppt-ink-soft)]">
						{index + 1}
					</span>
					<span className="text-[12px] text-[var(--ppt-ink-soft)]">{t(key)}</span>
				</li>
			))}
		</ol>
	);
}

function ProjectHeader({
	project,
	t,
	onRefresh,
	onEdit,
}: {
	project: PptProjectInfo;
	t: (key: string, values?: Record<string, string | number>) => string;
	onRefresh: () => void;
	onEdit: () => void;
}) {
	const chips: string[] = [];
	if (project.canvas) chips.push(project.canvas);
	if (project.visualStyle) chips.push(project.visualStyle);
	if (project.mode) chips.push(project.mode);
	if (project.confirm.summary?.pageCount) {
		chips.push(t("view.slideCountTarget").replace("{{count}}", String(project.slides.length)).replace("{{total}}", project.confirm.summary.pageCount));
	} else if (project.slides.length > 0) {
		chips.push(t("view.slideCount").replace("{{count}}", String(project.slides.length)));
	}

	return (
		<header className="flex min-w-0 flex-col gap-4">
			<div className="flex min-w-0 flex-wrap items-start justify-between gap-3">
				<div className="flex min-w-0 flex-col gap-1">
					<h1 className="break-words text-[20px] font-bold leading-tight tracking-tight text-[var(--ppt-ink)]">
						{project.title || project.name}
					</h1>
					{chips.length > 0 ? (
						<div className="mt-1 flex flex-wrap gap-1.5">
							{chips.map((chip, index) => (
								<MetaChip key={`${chip}-${index}`}>{chip}</MetaChip>
							))}
						</div>
					) : null}
				</div>
				<div className="flex shrink-0 items-center gap-1.5">
					<Button variant="secondary" size="sm" onClick={onEdit}>
						<span className="icon-[solar--pen-new-square-bold] text-[14px]" aria-hidden="true" />
						{t("view.edit")}
					</Button>
					<Button variant="ghost" size="icon" onClick={onRefresh} title={t("view.refresh")} aria-label={t("view.refresh")}>
						<span className="icon-[solar--refresh-bold] text-[14px]" aria-hidden="true" />
					</Button>
				</div>
			</div>
			<div className="ppt-card px-4 py-3.5">
				<StageSteps stage={project.stage} t={t} />
				<p className="mt-2.5 text-[11.5px] leading-relaxed text-[var(--ppt-ink-faint)]">
					{t(`stage.hint.${project.stage}`)}
				</p>
			</div>
		</header>
	);
}

function LoadingSurface() {
	return (
		<div className="flex w-full flex-col gap-4 px-5 py-5 sm:px-6">
			<div className="h-7 w-64 animate-pulse rounded bg-[var(--ppt-well)]" />
			<div className="h-20 animate-pulse rounded-[10px] bg-[var(--ppt-raised)]" />
			<div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
				<div className="aspect-video animate-pulse rounded-[10px] bg-[var(--ppt-raised)]" />
				<LoadingCard />
			</div>
		</div>
	);
}

export function PptToolboxView() {
	const { t, locale } = useTranslation();
	const conversation = useActiveConversation();
	const cwd = conversation?.cwd ?? null;
	const { projects, loading, error, refresh } = usePptProjects(cwd);
	const [selectedRoot, setSelectedRoot] = useState<string | null>(null);
	const [refreshVersion, setRefreshVersion] = useState(0);
	const [editOpen, setEditOpen] = useState(false);
	const [editSlide, setEditSlide] = useState<{ number: number; name: string; title: string; selection?: SlideSelection | null } | null>(null);
	const [editRequest, setEditRequest] = useState("");
	const [editSending, setEditSending] = useState(false);

	const selected = projects.find((project) => project.root === selectedRoot) ?? null;
	const { detail, slideImages, loading: detailLoading, error: detailError } = usePptProjectDetail(
		cwd,
		selected,
		refreshVersion,
	);

	const activeDetail = detail && selected && detail.root === selected.root ? detail : null;
	const selectedProject = activeDetail ?? selected;

	useEffect(() => {
		const pending = peekPendingPptFocusRoot();
		if (pending && projects.some((project) => project.root === pending)) {
			takePendingPptFocusRoot();
			setSelectedRoot(pending);
			return;
		}
		setSelectedRoot((current) => {
			if (current && projects.some((project) => project.root === current)) return current;
			return projects[0]?.root ?? null;
		});
	}, [projects]);

	useEffect(() => {
		return subscribePptToolboxFocus(({ root }) => {
			setSelectedRoot(root);
			setRefreshVersion((value) => value + 1);
		});
	}, []);

	const handleRefresh = (): void => {
		refresh();
		setRefreshVersion((value) => value + 1);
	};


	const handlePreviewExport = (path: string): void => {
		const runtime = getPptToolboxRuntime();
		if (!runtime) return;
		try {
			runtime.previewFile(path);
		} catch (cause) {
			runtime.notify({
				message: t("exports.openFailed"),
				variant: "error",
				error: cause,
			});
		}
	};

	const handleSaveNotes = async (slideName: string, content: string): Promise<boolean> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !activeDetail) return false;
		try {
			await writeSlideNotes(runtime.fs, activeDetail.root, slideName, content);
			setRefreshVersion((value) => value + 1);
			runtime.notify({ message: t("slides.notesSaved"), variant: "success" });
			return true;
		} catch (cause) {
			runtime.notify({
				message: t("slides.notesSaveFailed"),
				variant: "error",
				error: cause,
			});
			return false;
		}
	};

	const openEdit = (slide?: { number: number; name: string; title: string; selection?: SlideSelection | null }): void => {
		setEditSlide(slide ?? null);
		setEditRequest("");
		setEditOpen(true);
	};

	const composeEditPrompt = (): string => {
		if (!selectedProject) return "";
		const head = t("view.editPrompt", { title: selectedProject.title || selectedProject.name });
		const target = editSlide ? `\n${t("view.editTargetSlide", { number: editSlide.number, name: editSlide.name })}` : "";
		const region = editSlide?.selection
			? `\n${t("view.editTargetSelection", {
					x: Math.round(editSlide.selection.x * 100),
					y: Math.round(editSlide.selection.y * 100),
					w: Math.round(editSlide.selection.w * 100),
					h: Math.round(editSlide.selection.h * 100),
				})}`
			: "";
		const body = editRequest.trim() || (editSlide ? `${editSlide.selection ? t("slides.editSelection") : t("slides.editThis")}（${editSlide.title}）` : "");
		return `${head}${target}${region}${body ? `\n${body}` : ""}`;
	};

	const copyEditPrompt = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return;
		try {
			await navigator.clipboard.writeText(composeEditPrompt());
			runtime.notify({ message: t("view.editPromptCopied"), variant: "success" });
		} catch (cause) {
			runtime.notify({ message: t("view.editPromptCopyFailed"), variant: "warning", error: cause });
		}
	};

	const sendEditPrompt = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject || editSending) return;
		const prompt = composeEditPrompt();
		if (!runtime.sendPrompt) {
			await copyEditPrompt();
			setEditOpen(false);
			return;
		}
		setEditSending(true);
		try {
			const result = await runtime.sendPrompt(prompt, cwd ?? undefined);
			if (result.ok) {
				runtime.notify({ message: t("view.editSent"), variant: "success" });
				setEditOpen(false);
			} else {
				runtime.notify({ message: `${t("view.editSendFailed")} ${result.error ?? ""}`.trim(), variant: "error" });
			}
		} catch (cause) {
			runtime.notify({ message: t("view.editSendFailed"), variant: "error", error: cause });
		} finally {
			setEditSending(false);
		}
	};

	const handleEdit = (): void => openEdit();

	let main: ReactNode;
	if (!cwd) {
		main = <EmptySurface iconClass="icon-[solar--folder-open-bold]" title={t("view.noProject.title")} hint={t("view.noProject.hint")} />;
	} else if (error && projects.length === 0) {
		main = (
			<EmptySurface iconClass="icon-[solar--danger-triangle-bold]" title={t("view.error.scan")} hint={error}>
				<Button variant="secondary" size="sm" onClick={handleRefresh}>
					{t("view.retry")}
				</Button>
			</EmptySurface>
		);
	} else if (!selectedProject && loading) {
		main = <LoadingSurface />;
	} else if (!selectedProject) {
		main = (
			<EmptySurface iconClass="icon-[solar--presentation-graph-bold]" title={t("view.empty.title")} hint={t("view.empty.hint")}>
				<PipelineSteps t={t} />
			</EmptySurface>
		);
	} else {
		main = (
			<div className="flex w-full flex-col gap-4 px-5 py-5 sm:px-6">
				<ProjectHeader project={selectedProject} t={t} onRefresh={handleRefresh} onEdit={handleEdit} />

				{activeDetail ? (
					<ExportListCard
						exports={activeDetail.exports}
						locale={locale}
						t={t}
						onPreview={handlePreviewExport}
					/>
				) : (
					<LoadingCard lines={2} />
				)}

				{detailError ? (
					<div className="ppt-card flex items-center justify-between gap-3 px-4 py-3">
						<div className="flex min-w-0 items-center gap-2.5">
							<span className="icon-[solar--danger-triangle-bold] shrink-0 text-[15px] text-red-600 dark:text-red-400" aria-hidden="true" />
							<div className="min-w-0">
								<p className="text-[12.5px] font-medium text-[var(--ppt-ink)]">{t("view.error.read")}</p>
								<p className="mt-0.5 truncate text-[11px] text-[var(--ppt-ink-faint)]" title={detailError}>
									{detailError}
								</p>
							</div>
						</div>
						<Button variant="secondary" size="sm" onClick={handleRefresh}>
							{t("view.retry")}
						</Button>
					</div>
				) : null}

				<div className="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,1fr)_300px]">
					<div className="min-w-0">
						{activeDetail ? (
							<SlidePreview
								detail={activeDetail}
								slideImages={slideImages}
								loading={detailLoading}
								t={t}
								onSaveNotes={handleSaveNotes}
								onEditSlide={(name, title, selection) => openEdit({ number: activeDetail.slides.find((item) => item.name === name)?.number ?? 1, name, title, selection })}
							/>
						) : (
							<LoadingCard lines={4} />
						)}
					</div>
					<div className="flex min-w-0 flex-col gap-4">
						{activeDetail ? (
							<ConfirmSummaryCard confirm={activeDetail.confirm} t={t} />
						) : (
							<LoadingCard lines={4} />
						)}
					</div>
				</div>

				<ServiceBanner project={selectedProject} t={t} />
			</div>
		);
	}

	return (
		<div className="ppt-root flex h-full min-h-0 w-full flex-col gap-3 overflow-y-auto p-3 sm:gap-4 sm:p-4 md:flex-row md:overflow-hidden">
			<ProjectList
				projects={projects}
				selectedRoot={selectedProject?.root ?? null}
				loading={loading}
				t={t}
				onSelect={(root) => {
					setSelectedRoot(root);
					setRefreshVersion((value) => value + 1);
				}}
				onRefresh={handleRefresh}
			/>
			<main className="ppt-panel flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden rounded-[10px]">
				<div className="min-h-0 flex-1 overflow-y-auto">{main}</div>
			</main>
			{editOpen && selectedProject ? (
				<div
					role="dialog"
					aria-modal="true"
					aria-label={t("view.editDialogTitle")}
					className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/55 p-4"
					onClick={() => { if (!editSending) setEditOpen(false); }}
				>
					<div
						className="ppt-panel flex w-full max-w-[560px] flex-col gap-3 rounded-[10px] p-4 shadow-2xl"
						onClick={(event) => event.stopPropagation()}
					>
						<div className="flex items-center gap-2">
							<span className="icon-[solar--pen-new-square-bold] text-[16px] text-[var(--ppt-accent)]" aria-hidden="true" />
							<h2 className="min-w-0 flex-1 text-[14px] font-bold text-[var(--ppt-ink)]">{t("view.editDialogTitle")}</h2>
							<Button variant="ghost" size="icon" aria-label={t("view.editCancel")} title={t("view.editCancel")} onClick={() => setEditOpen(false)} disabled={editSending}>
								<span className="icon-[solar--close-circle-linear] text-[15px]" aria-hidden="true" />
							</Button>
						</div>
						<p className="text-[12px] leading-relaxed text-[var(--ppt-ink-soft)]">
							{editSlide ? t("view.editTargetSlide", { number: editSlide.number, name: editSlide.name }) : t("view.editTargetAll")}
							{editSlide?.selection
								? ` · ${t("view.editTargetSelection", {
										x: Math.round(editSlide.selection.x * 100),
										y: Math.round(editSlide.selection.y * 100),
										w: Math.round(editSlide.selection.w * 100),
										h: Math.round(editSlide.selection.h * 100),
									})}`
								: ""} · {selectedProject.title || selectedProject.name}
						</p>
						<textarea
							value={editRequest}
							onChange={(event) => setEditRequest(event.target.value)}
							rows={4}
							placeholder={t("view.editPlaceholder")}
							aria-label={t("view.editPlaceholder")}
							className="w-full resize-y rounded-[6px] bg-[var(--ppt-inset)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--ppt-ink)] outline-none placeholder:text-[var(--ppt-ink-faint)] focus-visible:outline-2 focus-visible:outline-[var(--ppt-accent)]"
						/>
						<div className="flex flex-wrap items-center justify-end gap-1.5">
							<Button variant="ghost" size="sm" onClick={() => setEditOpen(false)} disabled={editSending}>{t("view.editCancel")}</Button>
							<Button variant="secondary" size="sm" onClick={() => void copyEditPrompt()}>
								<span className="icon-[solar--copy-linear] text-[13px]" aria-hidden="true" />
								{t("view.editCopy")}
							</Button>
							<Button variant="primary" size="sm" onClick={() => void sendEditPrompt()} disabled={editSending}>
								<span className="icon-[solar--magic-stick-3-bold] text-[13px]" aria-hidden="true" />
								{editSending ? t("view.editSending") : t("view.editSend")}
							</Button>
						</div>
					</div>
				</div>
			) : null}
		</div>
	);
}
