import type { GenericTemplate, TemplateEntry } from "../domain/types";
import { GENERIC_TEMPLATES } from "./generic-templates.generated";
import { TEMPLATE_CATALOG } from "./templates.generated";
import { TEMPLATE_GUIDES } from "./template-guides.generated";

/** 把 Popost 的 5 个通用结构模板也折成同一张目录，供 UI 选择与检索。 */
function genericEntry(t: GenericTemplate): TemplateEntry {
  const lines = t.scenario.split("\n").map((line) => line.trim()).filter(Boolean);
  return {
    id: t.id,
    platform: "generic",
    name: t.title,
    nameEn: t.id,
    summary: lines.slice(0, 4).join(" ").slice(0, 180),
    summaryEn: lines.slice(0, 4).join(" ").slice(0, 180),
    useWhen: t.tags.slice(0, 6).join(" / "),
    instructions: t.scenario.slice(0, 900),
    output: "按该结构生成可编辑图文",
    previews: [],
    goals: t.tags,
    guide: t.scenario,
  };
}

export const ALL_TEMPLATES: readonly TemplateEntry[] = [
  ...GENERIC_TEMPLATES.map(genericEntry),
  ...TEMPLATE_CATALOG.map((t) => ({ ...t, guide: TEMPLATE_GUIDES[t.id] ?? "" })),
];
