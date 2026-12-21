import type { PptConfirmState } from "../../../domain/project";
import { CONFIRM_PHASE_LABEL_KEYS } from "../../../domain/project";

interface ConfirmSummaryCardProps {
	confirm: PptConfirmState;
	t: (key: string, values?: Record<string, string | number>) => string;
}

function SummaryRow({ label, value }: { label: string; value: string }) {
	return (
		<div className="flex min-w-0 flex-col gap-0.5">
			<dt className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ppt-ink-faint)]">{label}</dt>
			<dd className="break-words text-[12.5px] leading-relaxed text-[var(--ppt-ink-soft)]">{value}</dd>
		</div>
	);
}

export function ConfirmSummaryCard({ confirm, t }: ConfirmSummaryCardProps) {
	const summary = confirm.summary;
	const pending = confirm.phase.startsWith("awaiting");
	const phaseLabel = t(CONFIRM_PHASE_LABEL_KEYS[confirm.phase]);

	const rows: Array<{ labelKey: string; value: string }> = (
		[
			["confirm.audience", summary?.audience],
			["confirm.coreMessage", summary?.coreMessage],
			["confirm.pageCount", summary?.pageCount],
			["confirm.mode", summary?.mode],
			["confirm.visualStyle", summary?.visualStyle],
			["confirm.canvas", summary?.canvas],
			["confirm.readingMode", summary?.readingMode],
			["confirm.typography", summary?.typography],
			["confirm.imageUsage", summary?.imageUsage?.join(" · ")],
		] as Array<[string, string | undefined]>
	).flatMap(([labelKey, value]) => (value ? [{ labelKey, value }] : []));

	return (
		<section className="ppt-card p-4 sm:p-5">
			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="icon-[solar--palette-bold] text-[15px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
					<h2 className="text-[14px] font-bold tracking-tight text-[var(--ppt-ink)]">{t("confirm.title")}</h2>
				</div>
				<span
					className={[
						"rounded px-2 py-0.5 text-[11px] font-medium leading-none",
						confirm.phase === "confirmed"
							? "ppt-accent-soft text-[var(--ppt-accent)]"
							: pending
								? "bg-amber-500/15 text-amber-700 dark:text-amber-400"
								: "ppt-inset text-[var(--ppt-ink-faint)]",
					].join(" ")}
				>
					{phaseLabel}
				</span>
			</div>

			{pending ? (
				<p className="ppt-inset mt-3 rounded-[6px] px-3 py-2.5 text-[12px] leading-relaxed text-[var(--ppt-ink-faint)]">
					{t("confirm.pending")}
				</p>
			) : null}

			{summary && summary.palette.length > 0 ? (
				<div className="mt-4">
					<p className="text-[11px] font-semibold uppercase tracking-wide text-[var(--ppt-ink-faint)]">
						{t("confirm.palette")}
					</p>
					<div className="mt-2 flex flex-wrap gap-2">
						{summary.palette.map((swatch) => (
							<div key={`${swatch.role}-${swatch.hex}`} className="flex items-center gap-1.5" title={`${swatch.role} ${swatch.hex}`}>
								<span
									className="size-5 rounded border border-[var(--ppt-line-soft)]"
									style={{ backgroundColor: swatch.hex }}
									aria-hidden="true"
								/>
								<span className="font-mono text-[11px] text-[var(--ppt-ink-faint)]">{swatch.hex}</span>
							</div>
						))}
					</div>
				</div>
			) : null}

			{rows.length > 0 ? (
				<dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-3">
					{rows.map((row) => (
						<SummaryRow key={row.labelKey} label={t(row.labelKey)} value={row.value} />
					))}
				</dl>
			) : !pending ? (
				<p className="mt-3 text-[12px] leading-relaxed text-[var(--ppt-ink-faint)]">{t("confirm.empty")}</p>
			) : null}
		</section>
	);
}
