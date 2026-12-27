export const PLUGIN_ID = "alibaba-cloud-aiops";

export const WORKBENCH_TAB_ID = "workbench";

export type ProductId = "dms" | "oss" | "ecs" | "rds" | "sls" | "ram";

export const PRODUCT_IDS: readonly ProductId[] = ["dms", "oss", "ecs", "rds", "sls", "ram"];

export type WorkspacePageId = "overview" | "ai" | ProductId;

export function productLabelKey(id: ProductId): string {
  return `product.${id}.label`;
}
