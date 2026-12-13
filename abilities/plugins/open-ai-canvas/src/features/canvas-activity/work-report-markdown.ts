import type { WorkReport } from "../../domain/canvas-work-report.ts";

/**
 * 汇报的纯文本版（「复制汇报」按钮的内容）。
 *
 * 只组合调用方给的标签，不内置任何语言：卡片把 `t()` 的结果传进来，这里不判断
 * 当前语言。格式稳定才有人愿意贴到聊天里——所以行数与顺序写死，不随界面布局变。
 */
export interface WorkReportLabels {
	title: string;
	metrics: string;
	tools: string;
	nodes: string;
	canvases: string;
	tasks: string;
	canvasId(canvasId: string): string;
}

export function formatWorkReportMarkdown(report: WorkReport, labels: WorkReportLabels): string {
	const lines: string[] = [];
	lines.push(`## ${labels.title}`);
	lines.push("");
	lines.push(labels.metrics);
	lines.push("");
	if (report.byTool.length > 0) {
		lines.push(`**${labels.tools}**`);
		for (const entry of report.byTool) {
			lines.push(`- ${entry.tool} ×${entry.count}`);
		}
		lines.push("");
	}
	if (report.recentNodes.length > 0) {
		lines.push(`**${labels.nodes}**`);
		for (const node of report.recentNodes) {
			const name = node.title ?? node.nodeId ?? node.key;
			lines.push(`- ${name}（${node.tool}）`);
		}
		lines.push("");
	}
	if (report.canvases.length > 0) {
		lines.push(`**${labels.canvases}**`);
		for (const canvas of report.canvases) {
			lines.push(`- ${labels.canvasId(canvas.canvasId)} · ${canvas.nodes} · ${canvas.actions}`);
		}
		lines.push("");
	}
	if (report.tasks.running + report.tasks.done + report.tasks.failed > 0) {
		lines.push(`**${labels.tasks}**`);
		lines.push(`- ${report.tasks.running} / ${report.tasks.done} / ${report.tasks.failed}`);
	}
	return lines.join("\n").trimEnd();
}
