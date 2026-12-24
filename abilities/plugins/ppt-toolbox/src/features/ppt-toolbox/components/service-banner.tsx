import type { PptProjectInfo, PptServiceInfo } from "../../../domain/project";
import { serviceHost } from "../format";

interface ServiceBannerProps {
	project: PptProjectInfo;
	t: (key: string, values?: Record<string, string | number>) => string;
}

export function ServiceBanner({ project, t }: ServiceBannerProps) {
	const confirmService = project.services.confirm;
	const previewService = project.services.preview;
	const awaitingConfirm = project.confirm.phase.startsWith("awaiting");
	// Prefer the confirmation page while a decision is pending; otherwise show the live preview.
	const active: PptServiceInfo | undefined =
		awaitingConfirm && confirmService ? confirmService : (previewService ?? confirmService);

	if (!active) {
		return (
			<section className="flex items-start gap-3 rounded-card bg-well px-4 py-3.5">
				<span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-panel text-faint" aria-hidden="true">
					<span className="icon-[lucide--monitor] text-[16px]" />
				</span>
				<div className="min-w-0">
					<p className="text-[13px] font-semibold text-ink">{t("service.none.title")}</p>
					<p className="mt-0.5 text-[11.5px] leading-relaxed text-faint">{t("service.none.hint")}</p>
				</div>
			</section>
		);
	}

	const isConfirm = active.kind === "confirm";
	const stageNumber = typeof project.confirm.activeStage === "number" ? project.confirm.activeStage : null;
	return (
		<section aria-label={isConfirm ? t("service.title.confirming") : t("service.title.preview")} className="rounded-card bg-well p-4">
			<div className="flex flex-wrap items-start justify-between gap-3">
				<div className="flex min-w-0 items-start gap-3">
					<span className="flex size-9 shrink-0 items-center justify-center rounded-control bg-panel text-primary-ink" aria-hidden="true">
						<span className="icon-[lucide--monitor] text-[16px]" />
					</span>
					<div className="min-w-0">
						<div className="flex flex-wrap items-center gap-2">
							<h2 className="text-[13px] font-bold tracking-tight text-ink">
								{isConfirm ? t("service.title.confirming") : t("service.title.preview")}
							</h2>
							<span className="inline-flex items-center gap-1.5 rounded-full bg-success/12 px-2 py-0.5 text-[11px] font-medium leading-none text-success">
								<span className="size-1.5 rounded-full bg-success" aria-hidden="true" />
								{t("service.live")}
							</span>
							{stageNumber ? (
								<span className="rounded-control bg-panel px-2 py-0.5 text-[11px] font-medium leading-none text-faint">
									{t("service.stage", { stage: stageNumber })}
								</span>
							) : null}
						</div>
						<p className="mt-1 max-w-xl text-[11.5px] leading-relaxed text-faint">
							{isConfirm ? t("service.confirmHint") : t("service.previewHint")}
						</p>
					</div>
				</div>
				<a
					href={active.url}
					target="_blank"
					rel="noreferrer"
					className="inline-flex h-8 shrink-0 items-center justify-center gap-1.5 rounded-control bg-panel-2 px-3 text-[12px] font-semibold text-ink transition-colors hover:bg-panel-3"
				>
					<span className="icon-[lucide--external-link] text-[14px]" aria-hidden="true" />
					{t("service.open")}
				</a>
			</div>
			<div className="mt-3 flex min-w-0 items-center gap-2 rounded-control bg-panel px-3 py-2">
				<span className="icon-[lucide--link] shrink-0 text-[14px] text-faint" aria-hidden="true" />
				<code className="min-w-0 flex-1 truncate font-mono text-[11.5px] text-muted" title={active.url}>
					{active.url}
				</code>
				<span className="hidden shrink-0 font-mono text-[11px] text-faint sm:inline">{serviceHost(active.url)}</span>
			</div>
		</section>
	);
}
