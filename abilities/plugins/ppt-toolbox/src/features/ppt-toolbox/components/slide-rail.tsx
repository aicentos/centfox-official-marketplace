import type { PptSlideEntry } from "../../../domain/project";
import { padSlideNumber, type Translate } from "../types";

interface SlideRailProps {
	slides: PptSlideEntry[];
	slideImages: Record<string, string>;
	activeIndex: number;
	t: Translate;
	onSelect: (index: number) => void;
}

export function SlideRail({ slides, slideImages, activeIndex, t, onSelect }: SlideRailProps) {
	return (
		<aside className="flex h-full w-[168px] shrink-0 flex-col bg-rail">
			<div className="flex items-center justify-between gap-2 px-3 pb-2 pt-4">
				<h2 className="text-[12px] font-semibold text-foreground">{t("slides.title")}</h2>
				<span className="font-mono text-[11px] text-faint">{slides.length}</span>
			</div>
			<div className="flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-3 pb-3">
				{slides.map((slide, itemIndex) => {
					const active = itemIndex === activeIndex;
					const thumb = slideImages[slide.name];
					return (
						<button
							key={slide.name}
							type="button"
							aria-current={active ? "true" : undefined}
							onClick={() => onSelect(itemIndex)}
							title={slide.title}
							className="group flex w-full items-start gap-2 text-left"
						>
							<span
								className={`w-[16px] shrink-0 pt-0.5 text-right font-mono text-[10.5px] tabular-nums ${
									active ? "font-semibold text-primary" : "text-faint"
								}`}
							>
								{padSlideNumber(slide.number, slides.length)}
							</span>
							<span
								className={`relative aspect-video w-[118px] shrink-0 overflow-hidden rounded-[5px] bg-desk transition-shadow ${
									active
										? "shadow-[0_6px_18px_rgba(0,0,0,0.55)] ring-2 ring-primary"
										: "ring-1 ring-white/10 group-hover:ring-white/25"
								}`}
							>
								{thumb ? (
									<img src={thumb} alt="" className="size-full object-cover" draggable={false} />
								) : (
									<span className="flex size-full items-center justify-center text-faint">
										<span className="icon-[lucide--image] text-[16px]" aria-hidden="true" />
									</span>
								)}
							</span>
						</button>
					);
				})}
				{slides.length === 0 ? (
					<p className="px-1 pt-3 text-[11.5px] leading-relaxed text-faint">{t("slides.empty.title")}</p>
				) : null}
			</div>
		</aside>
	);
}
