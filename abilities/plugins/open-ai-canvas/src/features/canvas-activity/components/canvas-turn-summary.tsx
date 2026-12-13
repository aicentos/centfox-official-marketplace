import { useEffect, useState, type JSX } from "react";
import { useTranslation } from "@astravia-org/plugin-sdk";
import type { CanvasController } from "../../../runtime.ts";

/**
 * 会话页下方的「这一轮画布做了什么」。
 *
 * 数据来自 shim 的 `/__canvas/agent/summary`——与光标同源，所以它说的是**真的发生过**
 * 的事：工具名、成败、动了哪些节点。宿主的重放/切会话不会让它凭空多出内容。
 *
 * 为什么挂在 turn-card 而不是 tool-call 卡：tool-call 卡是每一次调用的流水，一轮结束后
 * 用户要的是结论（改了几个节点、失败几个、要不要看）。这里只回答这个问题。
 */
interface Summary {
	readonly total: number;
	readonly ok: number;
	readonly failed: number;
	readonly byTool: ReadonlyArray<{ tool: string; count: number }>;
	readonly canvases: ReadonlyArray<{ canvasId: string; nodes: number }>;
	readonly nodes: ReadonlyArray<{ nodeId: string; title?: string; at: number }>;
	readonly lastAt: number | null;
}

const TOOL_LABELS: Record<string, string> = {
	add_node: "新增节点",
	update_node: "修改节点",
	delete_node: "删除节点",
	duplicate_node: "复制节点",
	connect_nodes: "连线",
	apply_workflow: "套用工作流",
	apply_operations: "批量操作",
	run_generation: "生成",
	run_nodes: "顺序生成",
	focus_canvas_node: "定位",
	click_canvas: "点击",
	get_canvas_snapshot: "读取快照",
};

export function CanvasTurnSummary({ controller }: { controller: CanvasController }): JSX.Element | null {
	const { t } = useTranslation();
	const [summary, setSummary] = useState<Summary | null>(null);

	useEffect(() => {
		let alive = true;
		const poll = async () => {
			const base = controller.getState().phase === "running" ? controller.getViewUrl() : undefined;
			if (!base) {
				if (alive) setSummary(null);
				return;
			}
			try {
				const response = await fetch(`${base}/__canvas/agent/summary?minutes=30`, { cache: "no-store" });
				if (!response.ok) return;
				const data = (await response.json()) as Summary;
				if (alive) setSummary(data);
			} catch {
				// 服务在重启：保持上一次的值，不要闪一下消失
			}
		};
		void poll();
		const timer = setInterval(() => void poll(), 5000);
		return () => {
			alive = false;
			clearInterval(timer);
		};
	}, [controller]);

	// 没有动作就不占位置：这一轮与画布无关时，这里什么都不该出现。
	if (!summary || summary.total === 0) return null;

	const recent = summary.nodes.slice(-4).reverse();
	const canvas = summary.canvases[0];

	return (
		<div className="mt-2 rounded-xl border border-border/70 bg-card/60 px-3 py-2 text-[12px] leading-5">
			<div className="flex flex-wrap items-center gap-x-3 gap-y-1">
				<span className="font-medium">{t("turn.title")}</span>
				<span className="text-muted-foreground">
					{summary.total} 次操作 · 改到 {summary.nodes.length} 个节点
					{summary.failed > 0 ? ` · ${summary.failed} 次失败` : ""}
				</span>
				{canvas ? (
					<span className="ml-auto font-mono text-[11px] text-muted-foreground">
						{canvas.canvasId.slice(0, 8)}
					</span>
				) : null}
			</div>

			<div className="mt-1 flex flex-wrap gap-1.5">
				{summary.byTool.slice(0, 6).map((entry) => (
					<span
						key={entry.tool}
						className="rounded-full bg-muted px-2 py-0.5 text-[11px] text-muted-foreground"
					>
						{TOOL_LABELS[entry.tool] ?? entry.tool}
						{entry.count > 1 ? ` ×${entry.count}` : ""}
					</span>
				))}
			</div>

			{recent.length > 0 ? (
				<ul className="mt-1.5 space-y-0.5">
					{recent.map((node) => (
						<li key={`${node.nodeId}-${node.at}`} className="flex min-w-0 gap-1.5">
							<span className="shrink-0 text-muted-foreground">·</span>
							<span className="truncate">{node.title ?? node.nodeId.slice(0, 8)}</span>
						</li>
					))}
				</ul>
			) : null}
		</div>
	);
}
