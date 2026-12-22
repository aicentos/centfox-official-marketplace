import { useEffect, useState } from "react";
import { useActiveConversation, useTranslation } from "@astravia-org/plugin-sdk";
import type { PptExportEntry } from "../../../domain/project";
import { writeSlideNotes } from "../../../domain/project-scan";
import { getPptToolboxRuntime } from "../../../runtime";
import {
	peekPendingPptFocusRoot,
	subscribePptToolboxFocus,
	takePendingPptFocusRoot,
} from "../../../shared/events/ppt-toolbox-refresh";
import { usePptProjectDetail } from "../hooks/use-ppt-project-detail";
import { usePptProjects } from "../hooks/use-ppt-projects";
import { formatClock } from "../format";
import {
	selectionPixels,
	ZOOM_FIT,
	type AiMode,
	type SlideSelection,
} from "../types";
import { AiPanel, type AiHistoryEntry } from "./ai-panel";
import { Inspector, type InspectorTab } from "./inspector";
import { LibraryOverview } from "./library-overview";
import { NotesPanel } from "./notes-panel";
import { PresentOverlay } from "./present-overlay";
import { ProjectLibrary } from "./project-library";
import { SlideRail } from "./slide-rail";
import { SlideStage } from "./slide-stage";
import { StatusBar } from "./status-bar";
import { SummaryPanel } from "./summary-panel";
import { ToolStrip } from "./tool-strip";
import { WorkspaceTopBar } from "./workspace-top-bar";

function latestExport(exports: PptExportEntry[]): PptExportEntry | undefined {
	return [...exports].sort((a, b) => b.modifiedAt - a.modifiedAt)[0];
}

export function PptToolboxView() {
	const { t, locale } = useTranslation();
	const conversation = useActiveConversation();
	const cwd = conversation?.cwd ?? null;
	const { projects, loading, error, refresh } = usePptProjects(cwd);
	const [selectedRoot, setSelectedRoot] = useState<string | null>(null);
	const [refreshVersion, setRefreshVersion] = useState(0);
	const [view, setView] = useState<"workspace" | "library">("workspace");
	const [slideIndex, setSlideIndex] = useState(0);
	const [aiMode, setAiMode] = useState<AiMode>(null);
	const [selection, setSelection] = useState<SlideSelection | null>(null);
	const [prompt, setPrompt] = useState("");
	const [sending, setSending] = useState(false);
	const [history, setHistory] = useState<AiHistoryEntry[]>([]);
	const [draft, setDraft] = useState<{ root: string; slide: string; value: string } | null>(null);
	const [saving, setSaving] = useState(false);
	const [zoom, setZoom] = useState(ZOOM_FIT);
	const [tab, setTab] = useState<InspectorTab>("notes");
	const [presenting, setPresenting] = useState(false);

	const selected = projects.find((project) => project.root === selectedRoot) ?? null;
	const { detail, slideImages, loading: detailLoading, error: detailError } = usePptProjectDetail(
		cwd,
		selected,
		refreshVersion,
	);
	const activeDetail = detail && selected && detail.root === selected.root ? detail : null;
	const selectedProject = activeDetail ?? selected;
	const slides = activeDetail?.slides ?? selected?.slides ?? [];

	useEffect(() => {
		const pending = peekPendingPptFocusRoot();
		if (pending && projects.some((project) => project.root === pending)) {
			takePendingPptFocusRoot();
			setSelectedRoot(pending);
			setView("workspace");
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
			setView("workspace");
			setRefreshVersion((value) => value + 1);
		});
	}, []);

	useEffect(() => {
		if (slides.length > 0 && slideIndex >= slides.length) setSlideIndex(0);
	}, [slides.length, slideIndex]);

	useEffect(() => {
		setSelection(null);
	}, [selectedRoot, slideIndex]);

	const slide = slides[slideIndex];
	const slideName = slide?.name;
	const projectRoot = selectedProject?.root;
	const slideNotes = slideName && activeDetail ? (activeDetail.notes[slideName] ?? "") : "";
	const draftActive = Boolean(draft && slideName && projectRoot && draft.root === projectRoot && draft.slide === slideName);
	const draftValue = draftActive ? draft!.value : slideNotes;
	const dirty = Boolean(draftActive && draft!.value !== slideNotes);

	const handleRefresh = (): void => {
		refresh();
		setRefreshVersion((value) => value + 1);
	};

	const handleSelectProject = (root: string): void => {
		setSelectedRoot(root);
		setSlideIndex(0);
		setAiMode(null);
		setPrompt("");
		setDraft(null);
		setZoom(ZOOM_FIT);
		setRefreshVersion((value) => value + 1);
	};

	const handlePreviewExport = (path: string): void => {
		const runtime = getPptToolboxRuntime();
		if (!runtime) return;
		try {
			runtime.previewFile(path);
		} catch (cause) {
			runtime.notify({ message: t("exports.openFailed"), variant: "error", error: cause });
		}
	};

	const handleExport = (): void => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return;
		const file = latestExport(selectedProject.exports);
		if (!file) {
			runtime.notify({ message: t("top.exportMissing"), variant: "warning" });
			return;
		}
		handlePreviewExport(file.path);
	};

	const handleSaveNotes = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !activeDetail || !slideName || saving || !dirty) return;
		setSaving(true);
		try {
			await writeSlideNotes(runtime.fs, activeDetail.root, slideName, draftValue);
			setRefreshVersion((value) => value + 1);
			runtime.notify({ message: t("slides.notesSaved"), variant: "success" });
		} catch (cause) {
			runtime.notify({ message: t("slides.notesSaveFailed"), variant: "error", error: cause });
		} finally {
			setSaving(false);
		}
	};

	const composePrompt = (): string => {
		if (!selectedProject || !slide) return "";
		const head = t(
			aiMode === "selection" ? "ai.promptPrefix.selection" : "ai.promptPrefix.page",
			{ number: slide.number, name: slide.name },
		);
		if (aiMode === "selection" && !selection && !prompt.trim()) return "";
		const region = aiMode === "selection" && selection
			? `\n${t("view.editTargetSelection", {
					x: Math.round(selection.x * 100),
					y: Math.round(selection.y * 100),
					w: Math.round(selection.w * 100),
					h: Math.round(selection.h * 100),
				})}`
			: "";
		const body = prompt.trim() || (aiMode === "selection" ? t("slides.editSelection") : t("slides.editThis"));
		return `${head}${region}\n${body} · ${selectedProject.title || selectedProject.name}`;
	};

	const handleCopy = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject) return;
		const text = composePrompt();
		if (!text) return;
		try {
			await navigator.clipboard.writeText(text);
			runtime.notify({ message: t("view.editPromptCopied"), variant: "success" });
		} catch (cause) {
			runtime.notify({ message: t("view.editPromptCopyFailed"), variant: "warning", error: cause });
		}
	};

	const handleSend = async (): Promise<void> => {
		const runtime = getPptToolboxRuntime();
		if (!runtime || !selectedProject || !slide || sending) return;
		if (aiMode === "selection" && !selection) return;
		const text = composePrompt();
		if (!text) return;
		if (!runtime.sendPrompt) {
			await handleCopy();
			return;
		}
		setSending(true);
		try {
			const result = await runtime.sendPrompt(text, cwd ?? undefined);
			if (result.ok) {
				runtime.notify({ message: t("view.editSent"), variant: "success" });
				const scope: "page" | "selection" = aiMode === "selection" ? "selection" : "page";
				const entry: AiHistoryEntry = {
					slideName: slide.name,
					time: formatClock(Date.now(), locale),
					text: prompt.trim() || (aiMode === "selection" ? t("slides.editSelection") : t("slides.editThis")),
					scope,
				};
				setHistory((entries) => [entry, ...entries].slice(0, 6));
				setPrompt("");
			} else {
				runtime.notify({ message: `${t("view.editSendFailed")} ${result.error ?? ""}`.trim(), variant: "error" });
			}
		} catch (cause) {
			runtime.notify({ message: t("view.editSendFailed"), variant: "error", error: cause });
		} finally {
			setSending(false);
		}
	};

	const openAi = (mode: AiMode): void => {
		if (!mode) {
			setAiMode(null);
			return;
		}
		setAiMode((current) => (current === mode ? null : mode));
		setPrompt("");
	};

	const latest = selectedProject ? latestExport(selectedProject.exports) : undefined;
	const savedAt = selectedProject ? formatClock(latest?.modifiedAt ?? selectedProject.updatedAt, locale) : "";
	const pixelSelection = selection && slide ? selectionPixels(selection, slide.aspectRatio) : null;
	const selectionText = aiMode === "selection" && pixelSelection
		? `${pixelSelection.w} × ${pixelSelection.h}`
		: undefined;
	const service = selectedProject?.services.confirm ?? selectedProject?.services.preview;

	if (presenting && activeDetail && slides.length > 0) {
		return (
			<PresentOverlay
				title={selectedProject?.title || selectedProject?.name || ""}
				slides={slides}
				slideImages={slideImages}
				notes={activeDetail.notes}
				index={Math.min(slideIndex, slides.length - 1)}
				t={t}
				onIndex={setSlideIndex}
				onExit={() => setPresenting(false)}
			/>
		);
	}

	if (view === "library") {
		return (
			<LibraryOverview
				projects={projects}
				locale={locale}
				t={t}
				onOpen={(root) => {
					handleSelectProject(root);
					setView("workspace");
				}}
				onRefresh={handleRefresh}
			/>
		);
	}

	return (
		<div className="ppt-root flex h-full min-h-0 w-full flex-col bg-surface text-foreground">
			{selectedProject ? (
				<WorkspaceTopBar
					project={selectedProject}
					t={t}
					onLibrary={() => setView("library")}
					onPresent={() => setPresenting(true)}
					onExport={handleExport}
					onContinue={() => openAi("page")}
				/>
			) : (
				<header className="flex h-12 shrink-0 items-center gap-3 px-4">
					<span className="text-[13px] font-semibold text-foreground">{t("plugin.name")}</span>
				</header>
			)}

			{!cwd ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
					<span className="icon-[lucide--folder-open] text-[26px] text-faint" aria-hidden="true" />
					<p className="text-[13px] font-medium text-foreground">{t("view.noProject.title")}</p>
					<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.noProject.hint")}</p>
				</div>
			) : error && projects.length === 0 ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-3 px-6 text-center">
					<span className="icon-[lucide--triangle-alert] text-[26px] text-danger" aria-hidden="true" />
					<p className="text-[13px] font-medium text-foreground">{t("view.error.scan")}</p>
					<p className="max-w-[420px] text-[12px] leading-relaxed text-faint">{error}</p>
					<button
						type="button"
						onClick={handleRefresh}
						className="h-8 rounded-lg bg-panel px-3.5 text-[12px] text-foreground hover:bg-raised"
					>
						{t("view.retry")}
					</button>
				</div>
			) : !selectedProject && loading ? (
				<div className="flex min-h-0 flex-1 items-center justify-center">
					<span className="icon-[lucide--loader-circle] animate-spin text-[22px] text-faint" aria-hidden="true" />
				</div>
			) : !selectedProject ? (
				<div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-2 px-6 text-center">
					<span className="icon-[lucide--presentation] text-[26px] text-faint" aria-hidden="true" />
					<p className="text-[13px] font-medium text-foreground">{t("view.empty.title")}</p>
					<p className="max-w-[380px] text-[12px] leading-relaxed text-faint">{t("view.empty.hint")}</p>
				</div>
			) : (
				<div className="flex min-h-0 flex-1">
					<ProjectLibrary
						projects={projects}
						selectedRoot={selectedProject.root}
						activeThumb={slideImages[slides[0]?.name ?? ""]}
						locale={locale}
						loading={loading}
						t={t}
						onSelect={handleSelectProject}
						onRefresh={handleRefresh}
					/>

					<SlideRail
						slides={slides}
						slideImages={slideImages}
						activeIndex={slideIndex}
						t={t}
						onSelect={setSlideIndex}
					/>

					<div className="flex min-h-0 min-w-0 flex-1 flex-col">
						<ToolStrip mode={aiMode} service={service} t={t} onMode={openAi} />
						<SlideStage
							project={selectedProject}
							slide={slide}
							index={slideIndex}
							total={slides.length}
							image={slide ? slideImages[slide.name] : undefined}
							imageLoading={detailLoading}
							mode={aiMode}
							selection={selection}
							zoom={zoom}
							t={t}
							onSelect={setSlideIndex}
							onSelectionChange={setSelection}
							onZoom={setZoom}
						/>
						{detailError ? (
							<div className="flex shrink-0 items-center gap-2 bg-well px-4 py-2 text-[11.5px] text-danger">
								<span className="icon-[lucide--triangle-alert] text-[13px]" aria-hidden="true" />
								<span className="min-w-0 flex-1 truncate" title={detailError}>
									{t("view.error.read")} · {detailError}
								</span>
								<button type="button" onClick={handleRefresh} className="shrink-0 text-foreground hover:text-primary">
									{t("view.retry")}
								</button>
							</div>
						) : null}
					</div>

					<aside className="flex w-[300px] shrink-0 flex-col border-l-0 bg-surface">
						<Inspector
							activeTab={tab}
							aiMode={aiMode}
							t={t}
							onTab={(next) => {
								setTab(next);
								setAiMode(null);
							}}
							onCloseAi={() => setAiMode(null)}
						>
							{aiMode ? (
								<AiPanel
									mode={aiMode}
									project={selectedProject}
									slide={slide}
									index={slideIndex}
									total={slides.length}
									selection={selection}
									prompt={prompt}
									sending={sending}
									history={history}
									t={t}
									onPrompt={setPrompt}
									onSend={() => void handleSend()}
									onCopy={() => void handleCopy()}
								/>
							) : tab === "notes" ? (
								<NotesPanel
									slide={slide}
									index={slideIndex}
									total={slides.length}
									draft={draftValue}
									dirty={dirty}
									saving={saving}
									t={t}
									onDraft={(value) => setDraft(slideName && projectRoot ? { root: projectRoot, slide: slideName, value } : null)}
									onSave={() => void handleSaveNotes()}
									onDiscard={() => setDraft(null)}
									onAiPage={() => openAi("page")}
								/>
							) : (
								<SummaryPanel
									project={selectedProject}
									locale={locale}
									t={t}
									onOpenExport={handlePreviewExport}
								/>
							)}
						</Inspector>
					</aside>
				</div>
			)}

			{selectedProject ? (
				<StatusBar
					project={selectedProject}
					index={slideIndex}
					total={slides.length}
					zoom={zoom}
					savedAt={savedAt}
					dirty={dirty}
					selectionText={selectionText}
					t={t}
				/>
			) : null}
		</div>
	);
}
