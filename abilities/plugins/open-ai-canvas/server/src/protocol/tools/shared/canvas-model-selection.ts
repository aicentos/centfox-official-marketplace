/**
 * 节点生成时自动挑选画布可用模型。
 *
 * 为什么需要它：画布的任务接口要求显式给出模型选择（`modelSelection` 或
 * `logicalModelId`），只带一个 `model` 字符串会被拒（"媒体生成必须显式指定模型"）。
 * 而用户在画布里配好的图片/视频渠道模型（含从宿主同步过来的 astravia-bridge-host-*
 * 渠道）根本没有写进节点 metadata —— 于是"创建了节点却不会自动生成"。
 *
 * 这里只做一件事：读 `/api/model-catalog`，按节点类型挑一个 available 的模型，
 * 优先 astravia 桥渠道（宿主那批模型），否则取第一个可用。
 */
import { rawCanvasApi } from "./canvas-api.ts";

export interface ResolvedModel {
  kind: string;
  channelId: string;
  channelModelKey: string;
  displayName?: string;
  /** 命中的方式：节点自带还是自动挑选。 */
  source: "node" | "auto";
}

interface CatalogModel {
  modelKey?: string;
  capability?: string;
  available?: boolean;
  displayName?: string;
}

interface CatalogChannel {
  id?: string;
  name?: string;
  displayName?: string;
  models?: CatalogModel[];
}

export function catalogChannels(body: any): CatalogChannel[] {
  const data = body?.data ?? body;
  const channels = data?.channels ?? [];
  return Array.isArray(channels) ? (channels as CatalogChannel[]) : [];
}

/** 从目录里挑一个该能力下可用的模型；优先 astravia 桥渠道。 */
export function pickModelFromCatalog(
  body: any,
  kind: string,
  preferredKey?: string,
): ResolvedModel | null {
  const channels = catalogChannels(body);
  const candidates: Array<{ channel: CatalogChannel; model: CatalogModel }> = [];
  for (const channel of channels) {
    if (!channel?.id || !Array.isArray(channel.models)) continue;
    for (const model of channel.models) {
      if (!model?.modelKey) continue;
      if (model.capability !== kind) continue;
      if (model.available === false) continue;
      candidates.push({ channel, model });
    }
  }
  if (candidates.length === 0) return null;

  const matchPreferred = preferredKey
    ? candidates.find(
        ({ model }) =>
          model.modelKey === preferredKey ||
          (model.displayName && model.displayName === preferredKey),
      )
    : undefined;
  const isBridge = (channel: CatalogChannel) =>
    /astravia-bridge|host-image|host-video/i.test(`${channel.name ?? ""} ${channel.id ?? ""}`);
  const chosen =
    matchPreferred ??
    candidates.find(({ channel }) => isBridge(channel)) ??
    candidates[0];

  return {
    kind,
    channelId: String(chosen.channel.id),
    channelModelKey: String(chosen.model.modelKey),
    ...(chosen.model.displayName ? { displayName: chosen.model.displayName } : {}),
    source: matchPreferred ? "node" : "auto",
  };
}

/** 读一次目录并挑模型。失败返回 null（调用方应给出可读原因，而不是假装成功）。 */
export async function resolveNodeModel(
  kind: string,
  preferredKey?: string,
): Promise<{ model: ResolvedModel | null; error?: string }> {
  const result = await rawCanvasApi("GET", "/api/model-catalog");
  if (result.status !== 200) {
    return { model: null, error: `model-catalog HTTP ${result.status}` };
  }
  const model = pickModelFromCatalog(result.body, kind, preferredKey);
  if (!model) return { model: null, error: `no available ${kind} model in the canvas catalog` };
  return { model };
}
