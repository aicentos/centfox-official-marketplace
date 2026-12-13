/**
 * add_node 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, normalizeNodeMetadata, crypto } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  const nodeId = crypto.randomUUID();
  // 节点 id 是在这里生成的，事件流只能在这里知道它——参数里没有。
  deps.hooks.target?.({ nodeId, title: args.title || args.type });
  const operation = {
    type: "create_node",
    id: nodeId,
    node: {
      id: nodeId,
      type: args.type,
      title: args.title || args.type,
      position: args.position || { x: 0, y: 0 },
      ...(args.width !== undefined && { width: args.width }),
      ...(args.height !== undefined && { height: args.height }),
      metadata: normalizeNodeMetadata(args.type, args.metadata),
    },
  };
  return applyCanvasOperations(args.canvas_id, [operation], args.base_revision);
}
