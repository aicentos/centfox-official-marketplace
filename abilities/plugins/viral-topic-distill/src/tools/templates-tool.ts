import type { PluginAgentToolRegistration } from "@astravia-org/plugin-sdk";
import { TOOL_IDS } from "../plugin-ids";
import { findTemplate } from "../domain/remake-text";
import { ALL_TEMPLATES } from "../reference/template-index";
import { SCOPES } from "./tool-helpers";

export function createTemplatesTool(): PluginAgentToolRegistration<{ query?: string; platform?: string; limit?: number }> {
const tool: PluginAgentToolRegistration<any> = {
  id: TOOL_IDS.templates,
  label: "检索 Popost 模板",
  description:
    "Search the bundled Popost template catalog (199 community visual formats + 5 generic structures) for a hook/layout structure to reuse. Returns template ids that can be passed to viral_remake_plan.",
  parameters: {
    type: "object",
    properties: {
      query: { type: "string", description: "Keywords, e.g. 对比 / 观点解读 / 教程 / 带货 / step." },
      platform: { type: "string", description: "optional: generic | xiaohongshu | tiktok | instagram" },
      limit: { type: "integer", minimum: 1, maximum: 30 },
    },
    additionalProperties: false,
  },
  scope_use: [...SCOPES],
  handler: async ({ trigger }) => {
    const input = (trigger.input ?? {}) as { query?: string; platform?: string; limit?: number };
    const hits = findTemplate(ALL_TEMPLATES, input.query ?? "", input.platform);
    return { total: hits.length, items: hits.slice(0, input.limit ?? 10).map((t) => ({ id: t.id, platform: t.platform, name: t.name, summary: t.summary, useWhen: t.useWhen, output: t.output })) };
  },
};

  return tool;
}
