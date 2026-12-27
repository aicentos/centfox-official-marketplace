export const PLUGIN_ID = "alibaba-cloud-aiops";

export type ProductTabId = "dms" | "oss" | "ecs" | "rds" | "sls" | "ram";

export const PRODUCT_TAB_IDS: readonly ProductTabId[] = ["dms", "oss", "ecs", "rds", "sls", "ram"];

export function tabLabelKey(id: ProductTabId): string {
  return `tab.${id}.label`;
}
