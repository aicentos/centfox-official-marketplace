import type { PptExportEntry } from "../../../domain/project";
import { Button } from "../../../shared/components/button";
import { formatBytes, formatTimestamp } from "../format";

interface ExportListCardProps {
	exports: PptExportEntry[];
	locale: string;
	t: (key: string, values?: Record<string, string | number>) => string;
	onPreview: (path: string) => void;
}

export function ExportListCard({ exports, locale, t, onPreview }: ExportListCardProps) {
	const latest = exports[0];
	const older = exports.slice(1);

	return (
		<section className="ppt-card p-4 sm:p-5">
			<div className="flex items-center justify-between gap-2">
				<div className="flex items-center gap-2">
					<span className="icon-[solar--file-check-bold] text-[15px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
					<h2 className="text-[14px] font-bold tracking-tight text-[var(--ppt-ink)]">{t("exports.finalTitle")}</h2>
				</div>
				{exports.length > 0 ? (
					<span className="ppt-inset rounded px-2 py-0.5 text-[11px] font-medium tabular-nums text-[var(--ppt-ink-faint)]">
						{exports.length}
					</span>
				) : null}
			</div>

			{!latest ? (
				<div className="mt-3 flex items-start gap-3">
					<span className="icon-[solar--presentation-graph-bold] mt-0.5 text-[18px] text-[var(--ppt-ink-faint)]" aria-hidden="true" />
					<div className="min-w-0">
						<p className="text-[12.5px] text-[var(--ppt-ink-soft)]">{t("exports.empty")}</p>
						<p className="mt-0.5 text-[11px] leading-relaxed text-[var(--ppt-ink-faint)]">{t("exports.emptyHint")}</p>
					</div>
				</div>
			) : (
				<>
					<div className="ppt-inset mt-3 flex flex-wrap items-center gap-3 rounded-[6px] p-3">
						<span className="ppt-well flex size-9 shrink-0 items-center justify-center rounded-[6px] text-[var(--ppt-accent)]" aria-hidden="true">
							<span className="icon-[solar--presentation-graph-bold] text-[18px]" />
						</span>
						<div className="min-w-0 flex-1">
							<p className="truncate text-[13px] font-semibold text-[var(--ppt-ink)]" title={latest.name}>
								{latest.name}
							</p>
							<p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--ppt-ink-faint)]" title={latest.path}>
								{formatBytes(latest.size)} · {formatTimestamp(latest.modifiedAt, locale)}
							</p>
						</div>
						<Button variant="primary" size="md" onClick={() => onPreview(latest.path)}>
							<span className="icon-[solar--folder-open-bold] text-[14px]" aria-hidden="true" />
							{t("exports.open")}
						</Button>
					</div>

					{older.length > 0 ? (
						<ul className="mt-2 flex flex-col gap-0.5">
							{older.map((item) => (
								<li key={item.path} className="ppt-row flex items-center gap-3 rounded-[6px] px-3 py-2">
									<div className="min-w-0 flex-1">
										<p className="truncate text-[12px] font-medium text-[var(--ppt-ink-soft)]" title={item.name}>
											{item.name}
										</p>
										<p className="mt-0.5 truncate font-mono text-[11px] tabular-nums text-[var(--ppt-ink-faint)]" title={item.path}>
											{formatBytes(item.size)} · {formatTimestamp(item.modifiedAt, locale)}
										</p>
									</div>
									<Button variant="secondary" size="sm" onClick={() => onPreview(item.path)}>
										{t("exports.open")}
									</Button>
								</li>
							))}
						</ul>
					) : null}
				</>
			)}
		</section>
	);
}
