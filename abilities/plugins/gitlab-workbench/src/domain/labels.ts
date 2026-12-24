import type { GlabClient } from "./glab-client";

export interface LabelRow {
    name: string;
    color?: string;
}

/** 项目里可用的标签（筛选下拉的数据源），按页取全。 */
export async function listLabels(client: GlabClient, host: string, path: string): Promise<LabelRow[]> {
    const body = await client.apiAll<Record<string, unknown>>(`projects/${await client.projectRef(host, path)}/labels`, {
        host,
        // 不传 `order_by`：排序在前端做，少一个参数就少一处版本差异。
    });
    return body
        .map((entry) => ({
            name: typeof entry.name === "string" ? entry.name : "",
            color: typeof entry.color === "string" ? entry.color : undefined,
        }))
        .filter((label) => label.name !== "")
        .sort((a, b) => a.name.localeCompare(b.name));
}
