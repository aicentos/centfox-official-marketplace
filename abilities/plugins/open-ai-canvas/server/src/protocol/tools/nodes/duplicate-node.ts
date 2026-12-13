/**
 * duplicate_node 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, errorResult, fetchCanvasDocument, jsonResult, canvasGraphOf, crypto } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, deps: ToolDeps): Promise<ToolResult> {
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: payload } = canvasGraphOf(doc);
  const source = (payload.nodes || []).find((item) => item.id === args.node_id);
  if (!source) return errorResult(`Node not found: ${args.node_id}. Call get_canvas_snapshot to list node ids.`);

  const offset =
    args.offset && Number.isFinite(args.offset.x) && Number.isFinite(args.offset.y)
      ? args.offset
      : { x: 80, y: 80 };
  const base = source.position || { x: 0, y: 0 };
  const position = { x: base.x + offset.x, y: base.y + offset.y };
  const nodeId = crypto.randomUUID();
  deps.hooks.target?.({ nodeId, title: source.title || source.type });

  const result = await applyCanvasOperations(
    args.canvas_id,
    [
      {
        type: "create_node",
        id: nodeId,
        node: {
          id: nodeId,
          type: source.type,
          title: source.title ?? source.type,
          position,
          ...(source.width !== undefined && { width: source.width }),
          ...(source.height !== undefined && { height: source.height }),
          metadata: source.metadata || {},
        },
      },
    ],
    args.base_revision,
  );
  if (result.isError) return result;
  return jsonResult({
    canvas_id: args.canvas_id,
    source_node_id: args.node_id,
    node_id: nodeId,
    position,
    note: "Edges are not copied; call connect_nodes for the ones you need.",
  });
}
