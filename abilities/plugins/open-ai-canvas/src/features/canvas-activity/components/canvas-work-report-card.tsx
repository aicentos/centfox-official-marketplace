import { useEffect, useState, type JSX } from "react";
import { useTranslation } from "@astravia-org/plugin-sdk";
import { cn } from "@astravia-org/ui";
import type { WorkReport } from "../../../domain/canvas-work-report.ts";
import { StatusPill } from "../../../shared/components/status-pill.tsx";
import { writeClipboard } from "../../canvas-workspace/services/clipboard.ts";
import { nodeTypeTint } from "../canvas-node-visuals.ts";
import { formatWorkReportMarkdown } from "../work-report-markdown.ts";
import { toolLabel } from "./canvas-action-row.tsx";

/**
 * 本轮工作汇报（ADR-0018 二）。
 *
 * 只画账本算出来的数：没有「预计」「大约」，没有装饰性缩略图。四格读数是这一轮的
 * 净结果，不是事件条数；观察与改动分开，因为「读了 5 次快照」不等于「改了 5 处」。
 */
export interface CanvasWorkReportActions {
	openCanvas(): void;
	/** 返回在收指令的画布页面数；null 表示请求没发出去（服务没起）。 */
	focusNode(input: { canvasId?: string; nodeId?: string; label?: string }): Promise<number | null>;
}

export function CanvasWorkReportCard({
	report,
	actions,
}: {
	report: WorkReport;
	actions: CanvasWorkReportActions;
}): JSX.Element {
	const { t } = useTranslation();
	const [notice, setNotice] = useState<string | null>(null);
	const [copied, setCopied] = useState(false);

	useEffect(() => {
		if (!copied) return;
		const timer = setTimeout(() => setCopied(false), 1600);
		return () => clearTimeout(timer);
	}, [copied]);

	const taskCount = report.tasks.running + report.tasks.done + report.tasks.failed;

	const metrics = [
		{ key: "actions", label: t("report.metric.actions"), value: report.actions },
		{ key: "nodes", label: t("report.metric.nodes"), value: report.nodes },
		{ key: "observes", label: t("report.metric.observes"), value: report.observes },
		{
			key: "failed",
			label: t("report.metric.failed"),
			value: report.failed,
			tone: report.failed > 0 ? "text-rose-600 dark:text-rose-400" : undefined,
		},
	];

	const copy = async () => {
		const markdown = formatWorkReportMarkdown(report, {
			title: t("report.title"),
			metrics: `${t("report.metric.actions")} ${report.actions} · ${t("report.metric.nodes")} ${report.nodes} · ${t("report.metric.failed")} ${report.failed}`,
			tools: t("report.tools"),
			nodes: t("report.nodes.title"),
			canvases: t("report.canvases.title"),
			tasks: t("report.tasks.title"),
			canvasId: (canvasId) => `${t("report.canvas")} ${canvasId.slice(0, 8)}`,
		});
		if (await writeClipboard(markdown)) {
			setCopied(true);
			setNotice(null);
		} else {
			// 静默失败会让人以为剪贴板坏了：明确说这次没复制成功。
			setNotice(t("report.action.copyFailed"));
		}
	};

	return (
		<section className="my-2 rounded-xl border border-border/60 bg-card px-3.5 py-3 text-[12px] leading-5">
			<header className="flex flex-wrap items-center gap-x-2 gap-y-1">
				<span className="text-[13px] font-semibold">{t("report.title")}</span>
				<StatusPill tone={report.running ? "warning" : "success"}>
					{report.running ? t("report.status.running") : t("report.status.settled")}
				</StatusPill>
				{report.turn > 0 ? (
					<span className="ml-auto font-mono text-[11px] text-muted-foreground">
						{t("report.turn", { turn: report.turn })}
					</span>
				) : null}
			</header>

			<div className="mt-2.5 grid grid-cols-4 gap-2">
				{metrics.map((metric) => (
					<div key={metric.key} className="min-w-0">
						<div
							className={cn(
								"text-[15px] leading-6 font-semibold tabular-nums",
								metric.tone,
							)}
						>
							{metric.value}
						</div>
						<div className="truncate text-[10px] leading-4 text-muted-foreground">
							{metric.label}
						</div>
					</div>
				))}
			</div>

			{report.byTool.length > 0 ? (
				<div className="mt-2 flex flex-wrap gap-1.5">
					{report.byTool.slice(0, 6).map((entry) => (
						<span
							key={entry.tool}
							className={cn(
								"rounded-full px-2 py-0.5 text-[11px]",
								entry.kind === "observe"
									? "bg-muted/70 text-muted-foreground"
									: "bg-primary/10 text-primary",
							)}
						>
							{toolLabel(t, entry.tool)}
							{entry.count > 1 ? ` ×${entry.count}` : ""}
						</span>
					))}
				</div>
			) : null}

			{report.recentNodes.length > 0 ? (
				<ul className="mt-2 space-y-0.5">
					{report.recentNodes.slice(0, 5).map((node) => (
						<li key={`${node.key}-${node.at}`} className="flex min-w-0 items-center gap-1.5">
							<span
								aria-hidden
								className="size-1.5 shrink-0 rounded-full"
								style={{ backgroundColor: nodeTypeTint(node.nodeType) }}
							/>
							<span className="min-w-0 flex-1 truncate">
								{node.title ?? node.nodeId?.slice(0, 8) ?? t("report.node.unlocated")}
							</span>
							<span className="shrink-0 text-[11px] text-muted-foreground">
								{toolLabel(t, node.tool)}
							</span>
							{node.nodeId ? (
								<button
									type="button"
									onClick={() => {
										void actions
											.focusNode({
												...(node.canvasId ? { canvasId: node.canvasId } : {}),
												nodeId: node.nodeId as string,
												...(node.title ? { label: node.title } : {}),
											})
											.then((viewers) => {
												if (viewers === null) setNotice(t("report.focus.failed"));
												else if (viewers === 0) setNotice(t("report.focus.noViewer"));
												else setNotice(t("report.focus.sent"));
											});
									}}
									className="shrink-0 rounded px-1.5 text-[11px] text-primary hover:bg-primary/10"
								>
									{t("report.action.focus")}
								</button>
							) : null}
						</li>
					))}
				</ul>
			) : null}

			{report.failures.length > 0 ? (
				<ul className="mt-1.5 space-y-0.5 text-[11px] text-rose-600 dark:text-rose-400">
					{report.failures.map((failure, index) => (
						<li key={`${failure.tool}-${index}`} className="truncate">
							{toolLabel(t, failure.tool)}
							{failure.error ? ` · ${failure.error}` : ""}
						</li>
					))}
				</ul>
			) : null}

			{taskCount > 0 ? (
				<div className="mt-1.5 text-[11px] text-muted-foreground">
					{t("report.tasks.line", {
						running: report.tasks.running,
						done: report.tasks.done,
						failed: report.tasks.failed,
					})}
				</div>
			) : null}

			{!report.turnEventsSeen ? (
				<div className="mt-1.5 text-[11px] text-muted-foreground">{t("report.partial")}</div>
			) : null}

			<footer className="mt-2.5 flex flex-wrap items-center gap-2">
				<button
					type="button"
					onClick={actions.openCanvas}
					className="rounded-md bg-primary/10 px-2.5 py-1 text-[12px] font-medium text-primary hover:bg-primary/15"
				>
					{t("report.action.open")}
				</button>
				<button
					type="button"
					onClick={() => void copy()}
					className="rounded-md px-2.5 py-1 text-[12px] text-muted-foreground hover:bg-muted/60"
				>
					{copied ? t("report.action.copied") : t("report.action.copy")}
				</button>
				{notice ? (
					<span className="ml-auto text-[11px] text-muted-foreground">{notice}</span>
				) : null}
			</footer>
		</section>
	);
}
