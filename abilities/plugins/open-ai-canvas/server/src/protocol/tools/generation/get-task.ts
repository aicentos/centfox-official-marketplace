/**
 * get_task 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { callCanvasApi, errorResult } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  // run_generation 超时会回 task_id 并让调用方“用 get_task 查”——以前那个工具根本不存在。
  // 缺参时直接拒：否则拼出 /api/tasks/undefined，画布只会回一个含糊的 404。
  if (!args.task_id) return errorResult("task_id is required");
  return callCanvasApi("GET", `/api/tasks/${encodeURIComponent(args.task_id)}`);
}
