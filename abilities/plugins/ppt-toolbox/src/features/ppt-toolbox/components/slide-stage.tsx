import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import type { PptProjectInfo, PptSlideEntry } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import {
	padSlideNumber,
	selectionPixels,
	slideAspectRatio,
	slidePixelBox,
	ZOOM_MAX,
	ZOOM_MIN,
	ZOOM_STEP,
	ZOOM_FIT,
	type AiMode,
	type SlideSelection,
	type Translate,
} from "../types";

interface SlideStageProps {
	project: PptProjectInfo;
	slide?: PptSlideEntry;
	index: number;
	total: number;
	image?: string;
	imageLoading: boolean;
	mode: AiMode;
	selection: SlideSelection | null;
	zoom: number;
	t: Translate;
	onSelect: (index: number) => void;
	onSelectionChange: (selection: SlideSelection | null) => void;
	onZoom: (zoom: number) => void;
}

const HANDLE_POSITIONS = [
	"-left-[5px] -top-[5px]",
	"-right-[5px] -top-[5px]",
	"-left-[5px] -bottom-[5px]",
	"-right-[5px] -bottom-[5px]",
];

export function SlideStage({
	project,
	slide,
	index,
	total,
	image,
	imageLoading,
	mode,
	selection,
	zoom,
	t,
	onSelect,
	onSelectionChange,
	onZoom,
}: SlideStageProps) {
	const [imageFailed, setImageFailed] = useState(false);
	const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null);
	const [viewportWidth, setViewportWidth] = useState(0);
	const frameRef = useRef<HTMLDivElement | null>(null);
	const viewportRef = useRef<HTMLDivElement | null>(null);
	const ratio = slideAspectRatio(slide?.aspectRatio);
	const box = slidePixelBox(slide?.aspectRatio);

	useEffect(() => {
		setImageFailed(false);
		setDragStart(null);
	}, [image, slide?.name]);

	useEffect(() => {
		const node = viewportRef.current;
		if (!node) return;
		const measure = (): void => setViewportWidth(node.clientWidth);
		measure();
		if (typeof ResizeObserver === "undefined") return;
		const observer = new ResizeObserver(measure);
		observer.observe(node);
		return () => observer.disconnect();
	}, [Boolean(slide)]);

	const selectable = mode === "selection" && Boolean(image) && !imageFailed;

	const pointOf = (event: ReactPointerEvent<HTMLElement>): { x: number; y: number } | null => {
		const rect = frameRef.current?.getBoundingClientRect();
		if (!rect || rect.width <= 0 || rect.height <= 0) return null;
		const clamp = (value: number) => Math.max(0, Math.min(1, value));
		return { x: clamp((event.clientX - rect.left) / rect.width), y: clamp((event.clientY - rect.top) / rect.height) };
	};

	const startSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!selectable) return;
		const point = pointOf(event);
		if (!point) return;
		event.preventDefault();
		try {
			event.currentTarget.setPointerCapture(event.pointerId);
		} catch {
			/* jsdom / unsupported pointer capture */
		}
		setDragStart(point);
		onSelectionChange(null);
	};

	const moveSelection = (event: ReactPointerEvent<HTMLDivElement>): void => {
		if (!dragStart) return;
		const point = pointOf(event);
		if (!point) return;
		onSelectionChange({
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
		onSelectionChange(next.w >= 0.02 && next.h >= 0.02 ? next : null);
	};

	const prev = (): void => onSelect(Math.max(0, index - 1));
	const next = (): void => onSelect(Math.min(total - 1, index + 1));
	const stepZoom = (delta: number): void => onZoom(Math.max(ZOOM_MIN, Math.min(ZOOM_MAX, zoom + delta)));
	const pixelSelection = selection ? selectionPixels(selection, slide?.aspectRatio) : null;
	const hasSlide = Boolean(slide);
	const fitWidth = viewportWidth > 0 ? Math.max(200, viewportWidth - 48) : 860;
	const stageWidth = Math.round(Math.min(860, fitWidth) * (zoom / 100));

	return (
		<section className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-stage">
			<div className="relative flex shrink-0 items-center justify-between gap-4 px-6 pt-4">
				<div className="flex min-w-0 items-baseline gap-2.5">
					<span className="font-mono text-[12px] font-semibold tabular-nums text-primary-ink">
						{hasSlide ? padSlideNumber(slide!.number, total) : "--"}
					</span>
					<span className="truncate text-[13px] font-medium text-muted">{slide?.title ?? t("slides.empty.title")}</span>
				</div>
				<div className="flex shrink-0 items-center gap-3 text-[11px] text-faint">
					{project.canvas ? (
						<span className="flex items-center gap-1.5">
							<span className="icon-[lucide--monitor] text-[12px]" aria-hidden="true" />
							{project.canvas}
						</span>
					) : null}
					{project.visualStyle ? (
						<span className="flex items-center gap-1.5">
							<span className="icon-[lucide--palette] text-[12px]" aria-hidden="true" />
							{project.visualStyle}
						</span>
					) : null}
				</div>
			</div>

			<div ref={viewportRef} className="relative flex min-h-0 flex-1 overflow-auto px-6 py-5">
				{hasSlide ? (
					<div className="relative m-auto shrink-0" style={{ width: `${stageWidth}px` }}>
						<div
							ref={frameRef}
							className={`relative w-full rounded-control ${
								mode === "page" ? "outline outline-2 outline-offset-4 outline-primary" : ""
							}`}
							style={{ aspectRatio: String(ratio) }}
						>
							<div className="absolute inset-0 overflow-hidden rounded-control bg-slide-paper ring-1 ring-line">
								{image && !imageFailed ? (
									<img
										src={image}
										alt={slide!.title}
										onError={() => setImageFailed(true)}
										className="block size-full object-contain"
										draggable={false}
									/>
								) : imageLoading ? (
									<div className="size-full animate-pulse bg-panel-2" />
								) : (
									<div className="flex size-full flex-col items-center justify-center gap-2 px-4 text-center text-faint">
										<span className="icon-[lucide--image-off] text-[22px]" aria-hidden="true" />
										<span className="font-mono text-[11px] text-muted">{slide!.name}</span>
										{imageFailed ? (
											<>
												<span className="max-w-[360px] text-[11.5px] leading-relaxed">{t("slides.renderFailed")}</span>
												<Button variant="secondary" size="compact" onClick={() => setImageFailed(false)} className="mt-1">
													{t("view.retry")}
												</Button>
											</>
										) : null}
									</div>
								)}
							</div>

							{selectable ? (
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
										className="pointer-events-none absolute rounded-control bg-primary/10 ring-1 ring-primary"
											style={{
												left: `${selection.x * 100}%`,
												top: `${selection.y * 100}%`,
												width: `${selection.w * 100}%`,
												height: `${selection.h * 100}%`,
											}}
										>
											{HANDLE_POSITIONS.map((position) => (
												<span
													key={position}
													className={`absolute size-[9px] rounded-full border-[1.5px] border-primary bg-surface ${position}`}
													aria-hidden="true"
												/>
											))}
											{pixelSelection ? (
												<>
													<span className="absolute left-0 top-0 -translate-y-[calc(100%+8px)] rounded-control bg-primary px-2 py-1 text-[11px] font-semibold leading-none text-primary-foreground">
														{t("ai.selectionBadge", { w: pixelSelection.w, h: pixelSelection.h })}
													</span>
													<span className="absolute bottom-0 right-0 translate-y-[calc(100%+8px)] rounded-control bg-panel px-2 py-1 font-mono text-[11px] leading-none text-muted ring-1 ring-line">
														{t("ai.selectionPixels", { x: pixelSelection.x, y: pixelSelection.y })}
													</span>
												</>
											) : null}
										</div>
									) : null}
								</div>
							) : null}

							{mode === "page" ? (
								<div className="pointer-events-none absolute inset-0" aria-hidden="true">
									<span className="absolute left-0 top-0 -translate-y-[calc(100%+14px)] whitespace-nowrap rounded-control bg-primary px-2 py-1 text-[11px] font-semibold leading-none text-primary-foreground">
										{t("ai.pageLabel", { number: slide!.number, w: box.w, h: box.h })}
									</span>
								</div>
							) : null}
						</div>
					</div>
				) : (
					<div className="flex max-w-[360px] flex-col items-center gap-2 text-center">
						<span className="icon-[lucide--layout-template] text-[28px] text-faint" aria-hidden="true" />
						<p className="text-[13px] font-semibold text-ink">{t("slides.empty.title")}</p>
						<p className="text-[12px] leading-relaxed text-faint">{t("slides.empty.hint")}</p>
					</div>
				)}
			</div>

			{hasSlide ? (
				<div className="relative flex shrink-0 justify-center pb-3">
					<div className="flex items-center gap-0.5 rounded-full bg-panel p-1 ring-1 ring-line">
						<Button variant="ghost" size="circle" onClick={prev} disabled={index <= 0} aria-label={t("slides.prev")} title={t("slides.prev")}>
							<span className="icon-[lucide--chevron-left] text-[15px]" aria-hidden="true" />
						</Button>
						<Button
							variant="ghost"
							size="circle"
							onClick={next}
							disabled={index >= total - 1}
							aria-label={t("slides.next")}
							title={t("slides.next")}
						>
							<span className="icon-[lucide--chevron-right] text-[15px]" aria-hidden="true" />
						</Button>
						<span className="mx-1 font-mono text-[11px] tabular-nums text-muted">
							{padSlideNumber(slide!.number, total)} / {padSlideNumber(total, total)}
						</span>
						<Button
							variant="ghost"
							size="circle"
							onClick={() => stepZoom(-ZOOM_STEP)}
							disabled={zoom <= ZOOM_MIN}
							aria-label={t("stage.zoomOut")}
							title={t("stage.zoomOut")}
						>
							<span className="icon-[lucide--minus] text-[14px]" aria-hidden="true" />
						</Button>
						<span className="w-9 text-center font-mono text-[11px] tabular-nums text-muted">{zoom}%</span>
						<Button
							variant="ghost"
							size="circle"
							onClick={() => stepZoom(ZOOM_STEP)}
							disabled={zoom >= ZOOM_MAX}
							aria-label={t("stage.zoomIn")}
							title={t("stage.zoomIn")}
						>
							<span className="icon-[lucide--plus] text-[14px]" aria-hidden="true" />
						</Button>
						<Button variant="ghost" size="pill" onClick={() => onZoom(ZOOM_FIT)}>
							{t("stage.dock.fit")}
						</Button>
					</div>
				</div>
			) : null}
		</section>
	);
}
