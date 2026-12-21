import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { PptProjectDetail } from "../../../domain/project";
import { Button } from "../../../shared/components/button";

interface SlidePreviewProps {
	detail: PptProjectDetail;
	slideImages: Record<string, string>;
	loading: boolean;
	t: (key: string, values?: Record<string, string | number>) => string;
	onSaveNotes: (slideName: string, content: string) => Promise<boolean>;
	onEditSlide?: (slideName: string, slideTitle: string, selection?: SlideSelection | null) => void;
}

export interface SlideSelection {
	/** Normalised 0..1 coordinates relative to the rendered slide. */
	x: number;
	y: number;
	w: number;
	h: number;
}

export function SlidePreview({ detail, slideImages, loading, t, onSaveNotes, onEditSlide }: SlidePreviewProps) {
	const [index, setIndex] = useState(0);
	const [editingNotes, setEditingNotes] = useState(false);
	const [notesDraft, setNotesDraft] = useState("");
	const [savingNotes, setSavingNotes] = useState(false);
	const total = detail.slides.length;
	const safeIndex = total > 0 ? Math.min(Math.max(index, 0), total - 1) : 0;
	const slide = detail.slides[safeIndex];
	const image = slide ? slideImages[slide.name] : undefined;
	const [imageFailed, setImageFailed] = useState(false);
	const [selection, setSelection] = useState<SlideSelection | null>(null);
	const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
	const selectRef = useRef<HTMLDivElement | null>(null);
	const notes = slide ? detail.notes[slide.name] : undefined;
	const notesKey = `${detail.root}\n${slide?.name ?? ""}`;
	const stageRatio = slide?.aspectRatio && Number.isFinite(slide.aspectRatio) && slide.aspectRatio > 0 ? slide.aspectRatio : 16 / 9;

	useEffect(() => {
		setIndex(0);
	}, [detail.root]);

	useEffect(() => {
		setEditingNotes(false);
		setSavingNotes(false);
	}, [notesKey]);

	useEffect(() => {
		setImageFailed(false);
		setSelection(null);
		setDragStart(null);
	}, [image, notesKey]);

	// Keep the selection valid when the slide list shrinks between refreshes.
	useEffect(() => {
		if (total > 0 && index > total - 1) setIndex(total - 1);
	}, [total, index]);

	const goPrev = (): void => setIndex((value) => Math.max(0, Math.min(value, total - 1) - 1));
	const goNext = (): void => setIndex((value) => Math.min(total - 1, Math.min(value, total - 1) + 1));

	const startEditNotes = (): void => {
		setNotesDraft(notes ?? "");
		setEditingNotes(true);
	};

	const saveNotes = async (): Promise<void> => {
		if (!slide || savingNotes) return;
		setSavingNotes(true);
		const saved = await onSaveNotes(slide.name, notesDraft);
		setSavingNotes(false);
		if (saved) setEditingNotes(false);
	};

	const pointOf = (event: ReactPointerEvent<HTMLElement>): { x: number; y: number } | null => {
		const rect = selectRef.current?.getBoundingClientRect();
		if (!rect || rect.width <= 0 || rect.height <= 0) return null;
		const clamp = (value: number) => Math.max(0, Math.min(1, value));
		return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
	};
	const startSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!image || imageFailed) return;
		const point = pointOf(event);
		if (!point) return;
		event.preventDefault();
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			/* jsdom / unsupported pointer capture */
		}
		setSelection(null);
		setDragStart(point);
	};
	const moveSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!dragStart) return;
		const point = pointOf(event);
		if (!point) return;
		setSelection({
			x: Math.min(dragStart.x, point.x),
			y: Math.min(dragStart.y, point.y),
			w: Math.abs(point.x - dragStart.x),
			h: Math.abs(point.y - dragStart.y),
		});
	};
	const finishSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!dragStart) return;
		const point = pointOf(event) ?? dragStart;
		const next = {
			x: Math.min(dragStart.x, point.x),
			y: Math.min(dragStart.y, point.y),
			w: Math.abs(point.x - dragStart.x),
			h: Math.abs(point.y - dragStart.y),
		};
		setDragStart(null);
		// A tiny drag is a click: clear the selection instead of keeping a useless box.
		setSelection(next.w >= 0.02 && next.h >= 0.02 ? next : null);
	};
	const selectionLabel = selection
		? `${Math.round(selection.w * 100)}% × ${Math.round(selection.h * 100)}% @ (${Math.round(selection.x * 100)}%, ${Math.round(selection.y * 100)}%)`
		: "";

	return (
		<section className="ppt-card flex min-w-0 flex-col p-4 sm:p-5">
			<div className="flex items-center justify-between gap-3">
				<div className="flex min-w-0 items-center gap-2">
					<span className="icon-[solar--gallery-wide-bold] text-[15px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
					<h2 className="text-[14px] font-bold tracking-tight text-[var(--ppt-ink)]">{t("slides.title")}</h2>
					<span className="ppt-inset rounded px-2 py-0.5 text-[11px] font-medium leading-none tabular-nums text-[var(--ppt-ink-faint)]">
						{total}
					</span>
				</div>
				<div className="flex shrink-0 items-center gap-1.5">
					{loading ? <span className="mr-1 text-[11px] text-[var(--ppt-ink-faint)]">{t("view.reading")}</span> : null}
					{total > 0 ? (
						<>
							{onEditSlide ? (
								<Button variant="secondary" size="sm" onClick={() => onEditSlide(slide.name, slide.title)}>
									<span className="icon-[solar--pen-new-square-bold] text-[13px]" aria-hidden="true" />
									{t("slides.editThis")}
								</Button>
							) : null}
							<span className="mr-1 font-mono text-[11px] tabular-nums text-[var(--ppt-ink-faint)]">
								{t("slides.position", { index: safeIndex + 1, total })}
							</span>
							<Button
								variant="ghost"
								size="icon"
								onClick={goPrev}
								disabled={safeIndex <= 0}
								aria-label={t("slides.prev")}
								title={t("slides.prev")}
							>
								<span className="icon-[solar--alt-arrow-left-bold] text-[14px]" aria-hidden="true" />
							</Button>
							<Button
								variant="ghost"
								size="icon"
								onClick={goNext}
								disabled={safeIndex >= total - 1}
								aria-label={t("slides.next")}
								title={t("slides.next")}
							>
								<span className="icon-[solar--alt-arrow-right-bold] text-[14px]" aria-hidden="true" />
							</Button>
						</>
					) : null}
				</div>
			</div>

			{total === 0 || !slide ? (
				<div className="ppt-inset mt-4 flex flex-col items-center justify-center gap-2 rounded-[6px] px-6 py-12 text-center">
					<span className="icon-[solar--presentation-graph-bold] text-[24px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
					<p className="text-[13px] font-semibold text-[var(--ppt-ink)]">{t("slides.empty.title")}</p>
					<p className="max-w-sm text-[12px] leading-relaxed text-[var(--ppt-ink-faint)]">{t("slides.empty.hint")}</p>
				</div>
			) : (
				<>
					<div className="ppt-stage mt-3 rounded-[6px] p-4 sm:p-6">
						<div
							ref={selectRef}
							className="relative mx-auto w-full overflow-hidden rounded-[2px]"
							style={{ aspectRatio: String(stageRatio) }}
						>
							{image && !imageFailed ? (
								<>
									<img
										src={image}
										alt={slide.title}
										onError={() => setImageFailed(true)}
										className="ppt-slide-shadow block size-full object-contain"
										draggable={false}
									/>
									<div
										role="presentation"
										aria-label={t("slides.selectArea")}
										data-slide-select="true"
										className="absolute inset-0 cursor-crosshair touch-none select-none"
										onPointerDown={startSelection}
										onPointerMove={moveSelection}
										onPointerUp={finishSelection}
										onPointerCancel={() => setDragStart(null)}
									>
										{selection ? (
											<div
												className="pointer-events-none absolute border-2 border-[var(--ppt-accent)] bg-[var(--ppt-accent)]/12"
												style={{
													left: `${selection.x * 100}%`,
													top: `${selection.y * 100}%`,
													width: `${selection.w * 100}%`,
													height: `${selection.h * 100}%`,
												}}
											>
												<span className="absolute -top-5 left-0 rounded-sm bg-[var(--ppt-accent)] px-1 py-0.5 text-[10px] font-semibold leading-none whitespace-nowrap text-[var(--primary-foreground)]">
													{selectionLabel}
												</span>
											</div>
										) : null}
									</div>
								</>
							) : (
								<div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-[var(--ppt-ink-faint)]">
									<span className="icon-[solar--gallery-bold] text-[24px]" aria-hidden="true" />
									<span className="font-mono text-[11px]">{slide.name}</span>
									{imageFailed ? (
										<>
											<span className="max-w-md text-[11.5px] leading-relaxed">{t("slides.renderFailed")}</span>
											<Button variant="secondary" size="sm" onClick={() => setImageFailed(false)}>
												{t("view.retry")}
											</Button>
										</>
									) : null}
								</div>
							)}
						</div>
					</div>
					{image && !imageFailed ? (
						<div className="mt-2 flex flex-wrap items-center gap-2 px-1 text-[11px] text-[var(--ppt-ink-faint)]">
							{selection ? (
								<>
									<span className="ppt-inset rounded px-2 py-1 font-mono text-[10.5px] text-[var(--ppt-accent)]">{selectionLabel}</span>
									{onEditSlide ? (
										<Button variant="primary" size="sm" onClick={() => onEditSlide(slide.name, slide.title, selection)}>
											<span className="icon-[solar--pen-new-square-bold] text-[13px]" aria-hidden="true" />
											{t("slides.editSelection")}
										</Button>
									) : null}
									<Button variant="ghost" size="sm" onClick={() => setSelection(null)}>
										{t("slides.clearSelection")}
									</Button>
								</>
							) : (
								<span>{t("slides.selectHint")}</span>
							)}
						</div>
					) : null}

					<div className="mt-3 flex items-center justify-between gap-3">
						<p className="min-w-0 truncate text-[12.5px] font-medium text-[var(--ppt-ink)]" title={slide.title}>
							{slide.title}
						</p>
						<p className="hidden shrink-0 font-mono text-[11px] text-[var(--ppt-ink-faint)] sm:block">{slide.name}</p>
					</div>

					{total > 1 ? (
						<div
							className="ppt-inset mt-3 flex gap-2 overflow-x-auto rounded-[6px] p-2"
							role="listbox"
							aria-label={t("slides.title")}
						>
							{detail.slides.map((item, itemIndex) => {
								const selected = itemIndex === safeIndex;
								const thumb = slideImages[item.name];
								return (
									<button
										key={item.name}
										type="button"
										role="option"
										aria-selected={selected}
										onClick={() => setIndex(itemIndex)}
										title={item.title}
										className={[
											"group relative aspect-video w-[128px] shrink-0 overflow-hidden rounded-[4px] bg-white transition-[outline-color,outline-width] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ppt-accent)]",
											selected
												? "outline-2 outline-offset-1 outline-[var(--ppt-accent)]"
												: "outline-0 hover:outline-1 hover:outline-[var(--ppt-line)]",
										].join(" ")}
									>
										{thumb ? (
											<img src={thumb} alt={item.title} className="h-full w-full object-contain" draggable={false} />
										) : (
											<span className="flex h-full w-full items-center justify-center text-[11px] text-[var(--ppt-ink-faint)]">
												{item.number}
											</span>
										)}
										<span
											className={[
												"absolute left-1 top-1 rounded px-1 py-0.5 text-[11px] font-semibold leading-none tabular-nums",
												selected ? "bg-[var(--ppt-accent)] text-[var(--primary-foreground)]" : "bg-white/90 text-neutral-600",
											].join(" ")}
										>
											{item.number}
										</span>
									</button>
								);
							})}
						</div>
					) : null}

					<div className="ppt-inset mt-3 rounded-[6px] px-3.5 py-3">
						<div className="flex items-center justify-between gap-2">
							<div className="flex items-center gap-1.5">
								<span className="icon-[solar--notes-bold] text-[14px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
								<h3 className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ppt-ink-faint)]">
									{t("slides.notes")}
								</h3>
							</div>
							{!editingNotes ? (
								<Button variant="ghost" size="sm" onClick={startEditNotes}>
									<span className="icon-[solar--pen-bold] text-[13px]" aria-hidden="true" />
									{notes ? t("slides.notesEdit") : t("slides.notesAdd")}
								</Button>
							) : null}
						</div>
						{editingNotes ? (
							<div className="mt-2 flex flex-col gap-2">
								<textarea
									value={notesDraft}
									onChange={(event) => setNotesDraft(event.target.value)}
									rows={4}
									placeholder={t("slides.notesPlaceholder")}
									aria-label={t("slides.notes")}
									className="w-full resize-y rounded-[6px] bg-[var(--ppt-surface)] px-3 py-2 text-[12.5px] leading-relaxed text-[var(--ppt-ink)] outline-none placeholder:text-[var(--ppt-ink-faint)] focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[var(--ppt-accent)]"
								/>
								<div className="flex items-center justify-end gap-1.5">
									<Button variant="ghost" size="sm" onClick={() => setEditingNotes(false)} disabled={savingNotes}>
										{t("slides.notesCancel")}
									</Button>
									<Button variant="primary" size="sm" onClick={() => void saveNotes()} disabled={savingNotes}>
										{savingNotes ? t("slides.notesSaving") : t("slides.notesSave")}
									</Button>
								</div>
							</div>
						) : notes ? (
							<p className="mt-1.5 whitespace-pre-wrap text-[12.5px] leading-relaxed text-[var(--ppt-ink-soft)]">{notes}</p>
						) : (
							<p className="mt-1.5 text-[12px] text-[var(--ppt-ink-faint)]">{t("slides.notesEmpty")}</p>
						)}
					</div>
				</>
			)}
		</section>
	);
}
