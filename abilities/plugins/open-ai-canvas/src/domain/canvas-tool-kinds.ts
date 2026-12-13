/**
 * 画布工具的类别与身份（ADR-0018 三）。
 *
 * 汇报要把「读了几次快照」和「改了几个节点」分开说，所以每个工具必须先有一个类别。
 * 这张表是唯一的事实源：tool-call 卡的注册名单、账本的分类、仪表板的读数都从它来，
 * 新增工具时只改这里一处。分类是语义，不是参数推断——`get_canvas_project` 的
 * `canvas_id` 再像写入参数也不能变成改动。
 */
export type CanvasToolKind = "mutate" | "generate" | "observe";

/** 宿主里的工具名形如 `mcp__open-ai-canvas__add_node`。 */
export const CANVAS_TOOL_PREFIX = "mcp__open-ai-canvas__";

export const CANVAS_TOOL_KINDS: Readonly<Record<string, CanvasToolKind>> = {
	// 项目
	create_canvas_project: "mutate",
	delete_canvas_project: "mutate",
	list_canvas_projects: "observe",
	get_canvas_project: "observe",
	list_workspace_projects: "observe",
	// 节点
	add_node: "mutate",
	update_node: "mutate",
	delete_node: "mutate",
	duplicate_node: "mutate",
	list_node_types: "observe",
	get_node_schema: "observe",
	// 连线
	connect_nodes: "mutate",
	delete_connection: "mutate",
	list_connections: "observe",
	// 生成
	run_generation: "generate",
	run_nodes: "generate",
	wait_for_task: "generate",
	get_task: "observe",
	list_assets: "observe",
	// 实时预览
	focus_canvas_node: "observe",
	click_canvas: "observe",
	get_canvas_snapshot: "observe",
	get_canvas_state: "observe",
	// 编排
	apply_workflow: "mutate",
	apply_operations: "mutate",
	export_workflow: "observe",
	// 技能库
	list_skills: "observe",
	get_skill: "observe",
	list_skill_files: "observe",
	read_skill_file: "observe",
	search_skill_files: "observe",
	list_added_skills: "observe",
	set_skill_added: "mutate",
	list_skill_presets: "observe",
};

/** 注册 tool-call 卡用的完整名单：少注册一个，锚点就可能落在它上面而画不出仪表板。 */
export const CANVAS_TOOL_NAMES: readonly string[] = Object.keys(CANVAS_TOOL_KINDS);

export interface CanvasToolIdentity {
	tool: string;
	kind: CanvasToolKind;
}

/**
 * 把宿主工具名还原成画布工具。不是本插件的工具返回 null —— 账本只收自己的。
 *
 * 不用 `startsWith` 后截断再查表：宿主给的名字可能带命名空间前缀变化，
 * 但工具名本身是稳定标识，按「最后一段」匹配更耐改。
 */
export function canvasToolIdentity(toolName: string): CanvasToolIdentity | null {
	const bare = toolName.startsWith(CANVAS_TOOL_PREFIX)
		? toolName.slice(CANVAS_TOOL_PREFIX.length)
		: toolName;
	const kind = CANVAS_TOOL_KINDS[bare];
	return kind ? { tool: bare, kind } : null;
}

export function isCanvasTool(toolName: string): boolean {
	return canvasToolIdentity(toolName) !== null;
}
