import type { JSX } from "react";
import type { PluginToolCallSlotProps } from "@astravia-org/plugin-sdk";

/**
 * 会话回复行里的「画布动作卡」。
 *
 * 为什么用 tool-call 插槽而不是消息卡片：MCP 工具无法向宿主投递 `details.cards`，
 * 会话里默认只有一行 JSON 文本；`registerToolCallSlot` 是唯一能替掉那行、把自己的
 * 结果渲染成界面的入口（SDK ui.ts 的 PluginToolCallSlotContribution 注释即此意）。
 *
 * 卡片只画**真的拿到的数据**：节点标题/类型/坐标来自工具参数与返回体，坐标缺失就不画
 * 小地图，而不是摆一个装饰性缩略图。
 */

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
	focus_canvas_node: "定位节点",
	click_canvas: "页面点击",
	get_canvas_snapshot: "画布快照",
	create_canvas_project: "新建画布",
	export_workflow: "导出工作流",
};

const NODE_VISUALS: Record<string, { label: string; tint: string }> = {
	image: { label: "图片", tint: "#38bdf8" },
	video: { label: "视频", tint: "#a78bfa" },
	text: { label: "文本", tint: "#34d399" },
	audio: { label: "音频", tint: "#fbbf24" },
	config: { label: "配置", tint: "#94a3b8" },
};

/** 工具名形如 `mcp__open-ai-canvas__add_node`。 */
function bareToolName(toolName: string): string {
	const parts = toolName.split("__");
	return parts.length >= 3 ? parts.slice(2).join("__") : toolName;
}

function parsePayload(text: string | undefined): any {
	if (!text) return null;
	try {
		const parsed = JSON.parse(text);
		const data = parsed?.code !== undefined && parsed?.data !== undefined ? parsed.data : parsed;
		return data && typeof data === "object" ? data : null;
	} catch {
		return null;
	}
}

function StatusPill({ status }: { status: string }): JSX.Element {
	const tone =
		status === "success"
			? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
			: status === "error"
				? "bg-rose-500/15 text-rose-600 dark:text-rose-400"
				: status === "pending"
					? "bg-amber-500/15 text-amber-600 dark:text-amber-400"
					: "bg-muted text-muted-foreground";
	const label =
		status === "success" ? "完成" : status === "error" ? "失败" : status === "pending" ? "进行中" : "已取消";
	return <span className={`rounded-full px-2 py-0.5 text-[11px] leading-4 ${tone}`}>{label}</span>;
}

/**
 * 节点落点小图：把画布坐标按固定比例缩进 180×96 里。
 * 只用于「这次改的节点在哪」，不是画布缩略图——没有其他节点，也不假装有。
 */
function NodePin({ x, y }: { x: number; y: number }): JSX.Element {
	// 画布上节点通常在 0–3000 之间；用对数式压缩，远点和近点都还看得见。
	const clamp = (value: number) => Math.max(0, Math.min(1, value / 2400));
	const left = 6 + clamp(x) * 168;
	const top = 6 + clamp(y) * 84;
	return (
		<svg width={180} height={96} viewBox="0 0 180 96" className="shrink-0 rounded-md bg-muted/40">
			<defs>
				<pattern id="canvas-pin-grid" width="12" height="12" patternUnits="userSpaceOnUse">
					<circle cx="1" cy="1" r="0.6" fill="currentColor" opacity="0.18" />
				</pattern>
			</defs>
			<rect width="180" height="96" fill="url(#canvas-pin-grid)" />
			<circle cx={left} cy={top} r="7" fill="#22d3ee" opacity="0.22" />
			<circle cx={left} cy={top} r="3" fill="#22d3ee" />
		</svg>
	);
}

function KeyValue({ label, value }: { label: string; value: string }): JSX.Element {
	return (
		<div className="flex min-w-0 gap-1.5">
			<span className="shrink-0 text-muted-foreground">{label}</span>
			<span className="truncate font-medium">{value}</span>
		</div>
	);
}

export function CanvasToolCallCard({ toolCall }: PluginToolCallSlotProps): JSX.Element {
	const tool = bareToolName(toolCall.toolName);
	const payload = parsePayload(toolCall.result);
	const args = toolCall.args ?? {};

	const canvasId = typeof args.canvas_id === "string" ? args.canvas_id : undefined;
	const nodeTitle =
		(typeof payload?.title === "string" && payload.title) ||
		(typeof args.title === "string" && args.title) ||
		undefined;
	const nodeType =
		(typeof payload?.type === "string" && payload.type) ||
		(typeof args.type === "string" && args.type) ||
		undefined;
	const position =
		(payload?.position && typeof payload.position.x === "number" ? payload.position : null) ??
		(args.position && typeof (args.position as any).x === "number" ? (args.position as any) : null);

	const visual = nodeType ? NODE_VISUALS[nodeType] : undefined;

	return (
		<div className="my-1.5 rounded-lg border border-border/70 bg-card px-3 py-2 text-[12px] leading-5">
			<div className="flex items-center gap-2">
				<span className="font-medium">{TOOL_LABELS[tool] ?? tool}</span>
				<StatusPill status={toolCall.status} />
				{canvasId ? (
					<span className="ml-auto font-mono text-[11px] text-muted-foreground">
						{canvasId.slice(0, 8)}
					</span>
				) : null}
			</div>

			<div className="mt-1.5 flex gap-3">
				<div className="min-w-0 flex-1 space-y-0.5">
					{visual ? (
						<div className="flex items-center gap-1.5">
							<span
								className="inline-block size-2 rounded-full"
								style={{ backgroundColor: visual.tint }}
							/>
							<span className="font-medium">{visual.label}</span>
							{nodeTitle ? <span className="truncate text-muted-foreground">· {nodeTitle}</span> : null}
						</div>
					) : null}

					{position ? (
						<KeyValue label="位置" value={`${Math.round(position.x)}, ${Math.round(position.y)}`} />
					) : null}

					{tool === "apply_workflow" && payload?.mapping ? (
						<KeyValue
							label="节点"
							value={`${Object.keys(payload.mapping).length} 个已落位`}
						/>
					) : null}

					{tool === "connect_nodes" && (args.from_node_id || args.to_node_id) ? (
						<KeyValue
							label="连线"
							value={`${String(args.from_node_id ?? "?").slice(0, 6)} → ${String(args.to_node_id ?? "?").slice(0, 6)}`}
						/>
					) : null}

					{(tool === "run_generation" || tool === "run_nodes") && payload ? (
						<>
							<KeyValue label="状态" value={String(payload.status ?? (payload.ran !== undefined ? `跑了 ${payload.ran} 个` : "未知"))} />
							{payload.task_id ? <KeyValue label="任务" value={String(payload.task_id).slice(0, 12)} /> : null}
							{payload.stopped_at !== undefined && payload.stopped_at !== null ? (
								<KeyValue label="中断于" value={`第 ${Number(payload.stopped_at) + 1} 个`} />
							) : null}
						</>
					) : null}

					{(tool === "focus_canvas_node" || tool === "click_canvas") && payload ? (
						<KeyValue
							label="页面"
							value={
								Number(payload.viewers) > 0
									? `已送达（${payload.viewers} 个页面）`
									: "没有画布页面在收，指令被丢弃"
							}
						/>
					) : null}

					{tool === "get_canvas_snapshot" && payload ? (
						<KeyValue
							label="内容"
							value={`${payload.node_count ?? 0} 节点 · ${payload.connection_count ?? 0} 连线 · rev ${payload.revision ?? "?"}`}
						/>
					) : null}

					{toolCall.isError ? (
						<div className="truncate text-rose-600 dark:text-rose-400">
							{String(toolCall.result ?? "").slice(0, 160)}
						</div>
					) : null}
				</div>

				{position ? <NodePin x={position.x} y={position.y} /> : null}
			</div>
		</div>
	);
}
