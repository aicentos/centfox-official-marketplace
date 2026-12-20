import type { Disposable, PluginContext } from "@astravia-org/plugin-sdk";
import type { SourceKey } from "../domain/types";
import { PLATFORM_META } from "../domain/remake-text";
import type { AppDeps } from "../features/workbench/services/deps";
import type { WorkbenchStore } from "../features/workbench/services/store";
import { createCollectTool } from "./collect-tool";
import { createTopicsTool } from "./topics-tool";
import { createTemplatesTool } from "./templates-tool";
import { createRemakeTool } from "./remake-tool";
import { createMediaTool } from "./media-tool";
import { createHistoryTool } from "./history-tool";

/** 统一注册本插件的 Agent 工具；返回的 Disposable 由插件停用时释放。 */
export function registerTools(ctx: PluginContext, deps: AppDeps, store: WorkbenchStore): Disposable[] {
  if (!ctx.permissions.has("agent.tools.register")) return [];
  return [
    ctx.agent.registerTool(createCollectTool(store)),
    ctx.agent.registerTool(createTopicsTool(store)),
    ctx.agent.registerTool(createTemplatesTool()),
    ctx.agent.registerTool(createRemakeTool(store)),
    ctx.agent.registerTool(createMediaTool(deps, store)),
    ctx.agent.registerTool(createHistoryTool(store)),
  ];
}

export function readablePlatform(source: SourceKey): string {
  return PLATFORM_META[source]?.label ?? source;
}
