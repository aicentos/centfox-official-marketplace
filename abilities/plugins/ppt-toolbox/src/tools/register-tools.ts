import type { Disposable, PluginAgentApi } from "@astravia-org/plugin-sdk";
import { createPptProjectStatusTool } from "./ppt-project-status";
import { createPptBrowserServiceTool } from "./ppt-browser-service";
import { createPptShowWorkspaceTool } from "./ppt-show-workspace";

export function registerPptTools(agent: PluginAgentApi): Disposable[] {
	return [
		agent.registerTool(createPptProjectStatusTool() as never),
		agent.registerTool(createPptBrowserServiceTool() as never),
		agent.registerTool(createPptShowWorkspaceTool() as never),
	];
}
