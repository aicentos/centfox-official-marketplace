import { useEffect } from "react";
import type { PptSlideEntry } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import { padSlideNumber, slideAspectRatio, type Translate } from "../types";

interface PresentOverlayProps {
	title: string;
	slides: PptSlideEntry[];
	slideImages: Record<string, string>;
	notes: Record<string, string>;
	index: number;
	t: Translate;
	onIndex: (index: number) => void;
	onExit: () => void;
}

export function PresentOverlay({ title, slides, slideImages, notes, index, t, onIndex, onExit }: PresentOverlayProps) {
	const total = slides.length;
	const slide = slides[index];
	const image = slide ? slideImages[slide.name] : undefined;
	const ratio = slideAspectRatio(slide?.aspectRatio);

	useEffect(() => {
		const onKey = (event: KeyboardEvent): void => {
			if (event.key === "Escape") onExit();
			else if (event.key === "ArrowLeft") onIndex(Math.max(0, index - 1));
			else if (event.key === "ArrowRight") onIndex(Math.min(total - 1, index + 1));
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [index, total, onIndex, onExit]);

	if (!slide) return null;

	return (
		<div
			className="absolute inset-0 z-10 flex flex-col overflow-hidden bg-surface text-ink"
			role="dialog"
			aria-modal="true"
			aria-label={t("top.present")}
		>
			<div className="relative flex shrink-0 items-center justify-between px-6 py-4">
				<span className="flex items-center gap-2 font-mono text-[11px] text-faint">
					<span className="size-1.5 rounded-full bg-status-export" aria-hidden="true" />
					{title}
				</span>
				<Button variant="ghost" size="compact" onClick={onExit}>
					<span className="icon-[lucide--x] text-[13px]" aria-hidden="true" />
					{t("present.exit")}
				</Button>
			</div>

			<div className="relative flex min-h-0 flex-1 items-center justify-center px-6">
				<div
					className="relative w-[1180px] max-w-full overflow-hidden rounded-control bg-stage ring-1 ring-line"
					style={{ aspectRatio: String(ratio) }}
				>
					{image ? (
						<img src={image} alt={slide.title} className="size-full object-contain" draggable={false} />
					) : (
						<div className="flex size-full items-center justify-center font-mono text-[12px] text-faint">{slide.name}</div>
					)}
				</div>
			</div>

			<div className="relative flex shrink-0 flex-col items-center gap-3 px-6 pb-5 pt-4">
				<div className="flex w-[720px] max-w-full items-start gap-2.5 rounded-card bg-panel px-3.5 py-2.5 text-[12px] leading-relaxed text-muted">
					<span className="icon-[lucide--notebook-pen] mt-0.5 shrink-0 text-[13px] text-primary-ink" aria-hidden="true" />
					<span className="min-w-0 line-clamp-2">{notes[slide.name] || t("slides.notesEmpty")}</span>
				</div>
				<div className="flex items-center gap-1 rounded-full bg-panel p-1 ring-1 ring-line">
					<Button
						variant="ghost"
						size="circle"
						onClick={() => onIndex(Math.max(0, index - 1))}
						disabled={index <= 0}
						aria-label={t("slides.prev")}
						title={t("slides.prev")}
					>
						<span className="icon-[lucide--chevron-left] text-[15px]" aria-hidden="true" />
					</Button>
					<span className="px-1 font-mono text-[11px] tabular-nums text-muted">
						{padSlideNumber(slide.number, total)} / {padSlideNumber(total, total)}
					</span>
					<Button
						variant="ghost"
						size="circle"
						onClick={() => onIndex(Math.min(total - 1, index + 1))}
						disabled={index >= total - 1}
						aria-label={t("slides.next")}
						title={t("slides.next")}
					>
						<span className="icon-[lucide--chevron-right] text-[15px]" aria-hidden="true" />
					</Button>
					<span className="ml-2 mr-2.5 font-mono text-[11px] text-faint">{t("present.hint")}</span>
				</div>
			</div>
		</div>
	);
}
