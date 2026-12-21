import type { PptProjectStage } from "../../../domain/project";
import { PROJECT_STAGE_LABEL_KEYS } from "../../../domain/project";

const STAGES: PptProjectStage[] = ["draft", "confirming", "designing", "authoring", "exported"];

interface StageStepsProps {
	stage: PptProjectStage;
	t: (key: string, values?: Record<string, string | number>) => string;
}

export function StageSteps({ stage, t }: StageStepsProps) {
	const activeIndex = Math.max(0, STAGES.indexOf(stage));
	return (
		<ol className="flex w-full items-start gap-1" aria-label={t("stage.stepper")}>
			{STAGES.map((item, index) => {
				const state = index < activeIndex ? "done" : index === activeIndex ? "active" : "todo";
				return (
					<li key={item} className="flex min-w-0 flex-1 flex-col gap-1.5">
						<div className="flex items-center gap-1">
							<span
								className={[
									"flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold tabular-nums transition-colors",
									state === "active"
										? "bg-[var(--ppt-accent)] text-[var(--primary-foreground)]"
										: state === "done"
											? "ppt-accent-soft text-[var(--ppt-accent)]"
											: "ppt-well text-[var(--ppt-ink-faint)]",
								].join(" ")}
							>
								{state === "done" ? (
									<span className="icon-[solar--check-circle-bold] text-[13px]" aria-hidden="true" />
								) : (
									index + 1
								)}
							</span>
							{index < STAGES.length - 1 ? (
								<span
									className={[
										"h-px min-w-2 flex-1 rounded-full",
										index < activeIndex ? "bg-[var(--ppt-accent)]" : "bg-[var(--ppt-line-soft)]",
									].join(" ")}
									aria-hidden="true"
								/>
							) : null}
						</div>
						<span
							className={[
								"truncate text-[11px] leading-none",
								state === "active" ? "font-semibold text-[var(--ppt-ink)]" : "text-[var(--ppt-ink-faint)]",
							].join(" ")}
						>
							{t(PROJECT_STAGE_LABEL_KEYS[item])}
						</span>
					</li>
				);
			})}
		</ol>
	);
}
