/**
 * 账本 → 工作汇报（ADR-0018 三）。
 *
 * 纯函数：同样的账本永远算出同一份汇报，所以「为什么显示 3 个节点」可以用单测回答。
 * 三种工具类别在这里各算各的：观察不计改动，生成额外统计任务，改动按节点去重。
 */
import type { CanvasActionEntry, CanvasLedgerState } from "./canvas-action-ledger.ts";
import type { CanvasToolKind } from "./canvas-tool-kinds.ts";

export interface WorkReportNode {
	/** 去重键：真实节点 id，或 `call:<toolCallId>`（没有 id 的改动按一次计一处）。 */
	key: string;
	nodeId?: string;
	title?: string;
	nodeType?: string;
	tool: string;
	canvasId?: string;
	at: number;
}

export interface WorkReportCanvas {
	canvasId: string;
	actions: number;
	nodes: number;
}

export interface WorkReport {
	turn: number;
	/** 本轮是否还在生成中。 */
	running: boolean;
	/** 宿主是否给过轮次事件；false 时界面必须说明「统计不完整」。 */
	turnEventsSeen: boolean;
	/** 改动数（mutate + generate）。 */
	actions: number;
	observes: number;
	/** 改到的节点数（去重）。 */
	nodes: number;
	failed: number;
	pending: number;
	byTool: ReadonlyArray<{ tool: string; kind: CanvasToolKind; count: number }>;
	/** 失败的调用（最多 3 条），仪表板只展示原文，不改写。 */
	failures: ReadonlyArray<{ tool: string; title?: string; error?: string }>;
	canvases: readonly WorkReportCanvas[];
	/** 最近动过的节点，新的在前。 */
	recentNodes: readonly WorkReportNode[];
	tasks: { running: number; done: number; failed: number };
	lastAt: number | null;
	/** 本轮最后一次画布调用；仪表板画在它对应的那张卡上。 */
	anchorToolCallId: string | null;
	/** 本轮是否有任何画布动作。false 时 turn 卡不应占位。 */
	hasActivity: boolean;
}

export const EMPTY_REPORT: WorkReport = {
	turn: 0,
	running: false,
	turnEventsSeen: false,
	actions: 0,
	observes: 0,
	nodes: 0,
	failed: 0,
	pending: 0,
	byTool: [],
	failures: [],
	canvases: [],
	recentNodes: [],
	tasks: { running: 0, done: 0, failed: 0 },
	lastAt: null,
	anchorToolCallId: null,
	hasActivity: false,
};

const DONE_TASK_STATES = new Set(["succeeded", "completed", "success", "done"]);
const FAILED_TASK_STATES = new Set(["failed", "error", "cancelled", "canceled"]);

/** 一个条目贡献的节点键。没有 id 的改动按调用计一处——这是个数，不是一个节点名。 */
export function nodeKeysOf(entry: CanvasActionEntry): readonly string[] {
	if (entry.nodeIds && entry.nodeIds.length > 0) return entry.nodeIds;
	if (entry.nodeId) return [entry.nodeId];
	if (entry.kind === "observe") return [];
	return [`call:${entry.toolCallId}`];
}

export function buildWorkReport(state: CanvasLedgerState): WorkReport {
	const byTool = new Map<string, { tool: string; kind: CanvasToolKind; count: number }>();
	const nodeKeys = new Set<string>();
	const canvases = new Map<string, { actions: number; keys: Set<string> }>();
	const recentNodes: WorkReportNode[] = [];
	const seenNodeKeys = new Set<string>();
	const tasks = { running: 0, done: 0, failed: 0 };
	const failures: Array<{ tool: string; title?: string; error?: string }> = [];
	const anchor = state.entries.length > 0 ? state.entries[state.entries.length - 1] : null;

	let actions = 0;
	let observes = 0;
	let failed = 0;
	let pending = 0;
	let lastAt: number | null = null;

	for (const entry of state.entries) {
		if (entry.kind === "observe") observes += 1;
		else actions += 1;

		const counter = byTool.get(entry.tool) ?? { tool: entry.tool, kind: entry.kind, count: 0 };
		counter.count += 1;
		byTool.set(entry.tool, counter);

		if (entry.status === "error") {
			failed += 1;
			if (failures.length < 3) {
				failures.push({
					tool: entry.tool,
					...(entry.title ? { title: entry.title } : {}),
					...(entry.error ? { error: entry.error } : {}),
				});
			}
		}
		if (entry.status === "pending") pending += 1;
		lastAt = lastAt === null ? entry.at : Math.max(lastAt, entry.at);

		const keys = nodeKeysOf(entry);
		for (const key of keys) nodeKeys.add(key);

		if (entry.canvasId) {
			const canvas = canvases.get(entry.canvasId) ?? { actions: 0, keys: new Set<string>() };
			canvas.actions += 1;
			for (const key of keys) canvas.keys.add(key);
			canvases.set(entry.canvasId, canvas);
		}

		if (entry.kind === "generate") {
			const status = (entry.taskStatus ?? "").toLowerCase();
			if (DONE_TASK_STATES.has(status)) tasks.done += 1;
			else if (FAILED_TASK_STATES.has(status)) tasks.failed += 1;
			else if (entry.status === "pending" || status) tasks.running += 1;
		}

		// 「最近动过的节点」只列能指名道姓的：有 id 或标题。观察类不进列表。
		if (entry.kind !== "observe") {
			const key = keys[0] ?? `call:${entry.toolCallId}`;
			if (!seenNodeKeys.has(key) && (entry.nodeId || entry.title)) {
				seenNodeKeys.add(key);
				recentNodes.push({
					key,
					...(entry.nodeId ? { nodeId: entry.nodeId } : {}),
					...(entry.title ? { title: entry.title } : {}),
					...(entry.nodeType ? { nodeType: entry.nodeType } : {}),
					...(entry.canvasId ? { canvasId: entry.canvasId } : {}),
					tool: entry.tool,
					at: entry.at,
				});
			}
		}
	}

	recentNodes.sort((a, b) => b.at - a.at);

	return {
		turn: state.turn,
		running: state.running,
		turnEventsSeen: state.turnEventsSeen,
		actions,
		observes,
		nodes: nodeKeys.size,
		failed,
		pending,
		byTool: [...byTool.values()].sort((a, b) => b.count - a.count),
		failures,
		canvases: [...canvases.entries()].map(([canvasId, value]) => ({
			canvasId,
			actions: value.actions,
			nodes: value.keys.size,
		})),
		recentNodes: recentNodes.slice(0, 6),
		tasks,
		lastAt,
		anchorToolCallId: anchor ? anchor.toolCallId : null,
		hasActivity: state.entries.length > 0,
	};
}
