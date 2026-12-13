/**
 * click_canvas 工具实现。
 *
 * 只做参数校验 + 调画布 API / 编排，不持有状态（状态在画布后端与 agent-activity-hub）。
 */
import { errorResult, jsonResult, canvasPageViewerCount, publishCanvasCommand } from "../shared/deps.ts";
import type { ToolDeps } from "../shared/deps.ts";
import type { ToolResult } from "../shared/deps.ts";

export async function handle(_name: string, args: any, _deps: ToolDeps): Promise<ToolResult> {
  const hasSelector = typeof args.selector === "string" && args.selector.trim().length > 0;
  const hasText = typeof args.text === "string" && args.text.trim().length > 0;
  const hasPoint = Number.isFinite(args.x) && Number.isFinite(args.y);
  if (!hasSelector && !hasText && !hasPoint) {
    return errorResult("Give one of: selector, text, or x+y.");
  }
  const viewers = canvasPageViewerCount();
  if (viewers > 0) {
    publishCanvasCommand({
      type: "click",
      ...(hasSelector ? { selector: String(args.selector).trim() } : {}),
      ...(hasText ? { text: String(args.text).trim() } : {}),
      ...(hasPoint ? { x: Number(args.x), y: Number(args.y) } : {}),
      ...(args.label ? { label: String(args.label) } : {}),
      ...(typeof args.canvas_id === "string" ? { canvasId: args.canvas_id } : {}),
    });
  }
  return jsonResult({
    issued: viewers > 0,
    viewers,
    target: hasSelector ? args.selector : hasText ? args.text : `${args.x},${args.y}`,
    note:
      viewers > 0
        ? "The click was delivered to the open canvas page. Whether the app acted on it depends on what is at that spot — check the page."
        : "No canvas page is open, so the click was dropped. Open the canvas tab (or /__canvas/open) and call again.",
  });
}
