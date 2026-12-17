/**
 * run_generation 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { applyCanvasOperations, callCanvasApi, errorResult, fetchCanvasDocument, inferGenerationMode, jsonResult, canvasGraphOf, normalizeNodeMetadata } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";
import { resolveNodeModel } from "../shared/canvas-model-selection.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  // 1. 读取节点 config
  const doc = await fetchCanvasDocument(args.canvas_id);
  if (doc.isError) return doc;
  const { graph: runGraph } = canvasGraphOf(doc);
  const nodes = runGraph.nodes || [];
  const node = nodes.find((n) => n.id === args.node_id);
  if (!node) return errorResult(`Node ${args.node_id} not found in canvas.`);

  const metadata = node.metadata || {};
  const config = metadata.config && typeof metadata.config === "object" ? metadata.config : {};
  const model = config.model || metadata.model || "";
  const prompt =
    args.prompt ||
    (typeof metadata.prompt === "string" && metadata.prompt) ||
    (typeof metadata.content === "string" && metadata.content) ||
    (typeof metadata.composerContent === "string" && metadata.composerContent) ||
    "";

  // 文本类节点不花额度：正文直接落盘，generate 在这里没有意义。
  // script 的正文在 composerContent（实测），写成 content 的话节点看起来还是空的。
  if (["text", "markdown", "script"].includes(node.type)) {
    if (!prompt) {
      return jsonResult({ node_id: node.id, status: "skipped", reason: "no-content", note: "Nothing to write: give prompt/content." });
    }
    const patch = normalizeNodeMetadata(node.type, { content: prompt });
    if (node.type === "script" && prompt && !patch.composerContent) patch.composerContent = prompt;
    const written = await applyCanvasOperations(args.canvas_id, [
      { type: "patch_node", id: node.id, patch: { metadata: { ...metadata, ...patch } } },
    ]);
    if (written.isError) return written;
    return jsonResult({
      node_id: node.id,
      status: "written",
      field: node.type === "script" ? "metadata.composerContent" : "metadata.content",
      chars: prompt.length,
      note: "Text nodes are written, not generated — no quota spent.",
    });
  }

  if (!prompt) {
    return jsonResult({ node_id: node.id, status: "skipped", reason: "no-prompt", note: "Give a prompt or set metadata.prompt." });
  }

  // 2. 模型：画布任务要求显式给出 modelSelection（logicalModelId 或 channelId+channelModelKey），
  //    只给一个 model 字符串会被拒（"媒体生成必须显式指定模型"）。节点 metadata 里通常没有
  //    模型——所以这里读一次画布模型目录，优先用节点自己带的，否则自动挑一个可用的
  //    （优先 astravia 桥渠道，也就是宿主同步过去的图片/视频模型）。
  const mode = inferGenerationMode(node.type);
  const nodeChannelId = typeof metadata.channelId === "string" ? metadata.channelId : "";
  const nodeChannelKey = typeof metadata.channelModelKey === "string" ? metadata.channelModelKey : "";
  const nodeLogicalId = typeof metadata.logicalModelId === "string" ? metadata.logicalModelId : "";
  const preferred = nodeChannelKey || model || undefined;

  let selection: Record<string, unknown> = {};
  let chosen: { channelId: string; channelModelKey: string; displayName?: string } | null = null;

  if (nodeChannelId && nodeChannelKey) {
    selection = { kind: "channel", channelId: nodeChannelId, modelKey: nodeChannelKey };
    chosen = { channelId: nodeChannelId, channelModelKey: nodeChannelKey };
  } else if (nodeLogicalId) {
    selection = { kind: "logical", logicalModelId: nodeLogicalId };
  } else {
    const resolved = await resolveNodeModel(mode, preferred);
    if (resolved.model) {
      chosen = resolved.model;
      selection = {
        kind: "channel",
        channelId: resolved.model.channelId,
        modelKey: resolved.model.channelModelKey,
      };
    } else {
      return jsonResult({
        node_id: node.id,
        status: "skipped",
        ok: false,
        reason: "no-model",
        error: resolved.error,
        note:
          "No available " + mode + " model in the canvas catalog. Configure an image/video service in the host settings (it syncs to the canvas channel), then retry — do NOT fabricate placeholder media.",
      });
    }
  }

  const taskBody = {
    type: `canvas_${mode}`,
    operation: mode,
    prompt,
    ...(chosen ? { model: chosen.channelModelKey } : {}),
    ...(selection && Object.keys(selection).length > 0 ? { modelSelection: selection } : {}),
    input: { mode, prompt, config },
  };
  const taskResult = await callCanvasApi("POST", "/api/tasks", taskBody);

  // 自动挑的模型写回节点 metadata：画布节点卡片上会显示选中的模型，下次直接复用。
  if (chosen && !nodeChannelId) {
    void applyCanvasOperations(args.canvas_id, [
      {
        type: "patch_node",
        id: node.id,
        patch: {
          metadata: {
            ...metadata,
            channelId: chosen.channelId,
            channelModelKey: chosen.channelModelKey,
          },
        },
      },
    ]).catch(() => undefined);
  }
  // 失败不抛：批量里一个节点没模型/超时不代表整轮作废，调用方要能继续。
  if (taskResult.isError) {
    return jsonResult({
      node_id: node.id,
      status: "failed",
      ok: false,
      error: String(taskResult.content?.[0]?.text ?? "").slice(0, 300),
      note: "This node failed to start; other nodes can still run. Do NOT fabricate images/videos with code, SVG or placeholder art — report the missing model or error to the user.",
    });
  }

  let task;
  try {
    task = JSON.parse(taskResult.content[0].text);
  } catch {
    return jsonResult({ node_id: node.id, status: "failed", ok: false, error: "unparseable-task-response" });
  }
  const taskId = task?.id || task?.data?.id;
  if (!taskId) return jsonResult({ node_id: node.id, status: "failed", ok: false, error: "task-creation-returned-no-id" });

  // 3. 轮询任务状态
  const timeoutMs = (args.timeout_seconds || 120) * 1000;
  const deadline = Date.now() + timeoutMs;
  const pollIntervalMs = 2000;
  let finalResult = null;

  while (Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, pollIntervalMs));
    const statusResult = await callCanvasApi("GET", `/api/tasks/${taskId}`);
    if (statusResult.isError) return statusResult;
    let status;
    try {
      status = JSON.parse(statusResult.content[0].text);
    } catch {
      continue;
    }
    finalResult = status;
    const statusLower = String(status.status || "").toLowerCase();
    if (["succeeded", "completed", "success", "failed", "cancelled", "canceled"].includes(statusLower)) {
      break;
    }
  }

  if (!finalResult) {
    return jsonResult({ task_id: taskId, status: "timeout", note: "Task did not complete within the timeout. Use get_task to check later." });
  }

  // 4. 提取结果 URL 和 resource_id
  const resultUrl = finalResult.outputUrl || finalResult.resultUrl || finalResult.url || finalResult.output?.url || null;
  const resourceId = finalResult.resourceId || finalResult.outputResourceId || finalResult.output?.resourceId || null;

  return jsonResult({
    task_id: taskId,
    status: finalResult.status,
    result_url: resultUrl,
    resource_id: resourceId,
    raw: finalResult,
  });
}
