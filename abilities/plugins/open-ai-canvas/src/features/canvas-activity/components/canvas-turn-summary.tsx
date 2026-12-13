import type { JSX } from "react";
import type { CanvasLedgerStore } from "../../../domain/canvas-action-ledger.ts";
import { CanvasWorkReportCard, type CanvasWorkReportActions } from "./canvas-work-report-card.tsx";
import { useCanvasWorkReport } from "../use-canvas-work-report.ts";

/**
 * 会话页底部的兜底汇报（ADR-0018 二）。
 *
 * 正常路径下汇报画在锚点卡上，这里什么都不显示——两处都画就是 0.1.59 那份重复。
 * 只有当宿主没有给出轮次事件（旧宿主、插件在轮次中途激活）时，锚点无法判定，
 * 才退回到这里渲染同一份仪表板，并在卡片里标明「统计不完整」。
 *
 * 不再轮询 `/__canvas/agent/summary`：那是 30 分钟滚动窗口，不是这一轮。
 */
export function CanvasTurnSummary({
	ledger,
	actions,
}: {
	ledger: CanvasLedgerStore;
	actions: CanvasWorkReportActions;
}): JSX.Element | null {
	const report = useCanvasWorkReport(ledger);
	if (!report.hasActivity) return null;
	if (report.turnEventsSeen) return null;
	return <CanvasWorkReportCard report={report} actions={actions} />;
}
