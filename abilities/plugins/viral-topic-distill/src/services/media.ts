import type { PluginArtifactRef, PluginMediaArtifact, PluginMediaProviderDescriptor } from "@astravia-org/plugin-sdk";
import type { MediaOption } from "../domain/types";
import type { AppDeps } from "./deps";

type Cap = PluginMediaProviderDescriptor["capabilities"][number];

function hasGenerate(cap: Cap, kind: "image" | "video"): boolean {
  return cap.operation === "generate" && cap.kind === kind;
}

function modesOf(cap: Cap): string[] {
  return cap.operation === "generate" && Array.isArray(cap.modes) ? [...cap.modes] : [];
}

export function mediaOptions(providers: readonly PluginMediaProviderDescriptor[], kind: "image" | "video"): MediaOption[] {
  const out: MediaOption[] = [];
  for (const provider of providers) {
    for (const cap of provider.capabilities) {
      if (!hasGenerate(cap, kind)) continue;
      if (cap.operation !== "generate") continue;
      const models = cap.models ?? [];
      if (models.length) {
        for (const model of models) {
          out.push({
            providerId: provider.id,
            providerName: provider.displayName ?? provider.id,
            modelId: model.id,
            modelName: model.displayName ?? model.id,
            aspectRatios: [...(model.aspectRatios ?? cap.aspectRatios ?? [])],
            resolutions: [...(model.resolutions ?? cap.resolutions ?? [])],
            durations: [...(cap.durationsSeconds ?? [])],
            modes: [...model.modes],
          });
        }
      } else {
        out.push({
          providerId: provider.id,
          providerName: provider.displayName ?? provider.id,
          aspectRatios: [...(cap.aspectRatios ?? [])],
          resolutions: [...(cap.resolutions ?? [])],
          durations: [...(cap.durationsSeconds ?? [])],
          modes: modesOf(cap),
        });
      }
    }
  }
  return out;
}

const MEDIA_ERROR_TEXT: Record<string, string> = {
  unauthenticated: "宿主里对应的模型提供方还没有登录 / 配置 Key，请到 Astravia 设置里配置。",
  "provider-unavailable": "当前没有可用的媒体模型，请先在宿主设置里配置图片或视频模型。",
  "operation-unsupported": "当前模型不支持所选生成方式（例如文生视频），请换一个模型。",
  "invalid-request": "生成请求被模型拒绝，尝试缩短或改写提示词。",
  "not-entitled": "当前账号没有该模型的权益。",
  "quota-exhausted": "该模型额度已用完。",
  "content-rejected": "模型拒绝了这段提示词，请调整描述后重试。",
  "provider-timeout": "模型生成超时，可以重试。",
  "provider-failed": "模型生成失败，可以重试或换一个模型。",
  cancelled: "生成已取消。",
};

export function mediaErrorText(error: unknown): string {
  const code = (error as { code?: string } | null)?.code;
  if (code && MEDIA_ERROR_TEXT[code]) return MEDIA_ERROR_TEXT[code];
  return error instanceof Error ? error.message : String(error);
}

function pickOption(options: readonly MediaOption[], providerId: string, modelId: string): MediaOption {
  return (
    options.find((o) => o.providerId === providerId && (!modelId || o.modelId === modelId)) ??
    options.find((o) => o.providerId === providerId) ??
    options[0]!
  );
}

async function runJob(deps: AppDeps, job: Awaited<ReturnType<AppDeps["media"]["submit"]>>): Promise<{ url: string; blobId: string; mimeType: string }> {
  if (job.status === "failed") throw new Error(mediaErrorText(job.error));
  const done = job.status === "succeeded" ? job : await deps.media.wait(job);
  if (done.status !== "succeeded") throw new Error(mediaErrorText(done.error ?? new Error("生成未完成")));
  const artifact = done.artifacts[0] as PluginMediaArtifact | undefined;
  if (!artifact) throw new Error("模型任务完成但没有返回文件");
  return deps.media.persist(artifact as PluginArtifactRef);
}

export async function generateImage(
  deps: AppDeps,
  request: {
    prompt: string;
    options: readonly MediaOption[];
    providerId?: string;
    modelId?: string;
    aspectRatio?: string;
    dimensions?: { width: number; height: number };
  },
): Promise<{ url: string; blobId: string; mimeType: string; providerId: string; modelId?: string; prompt: string }> {
  if (!request.options.length) throw new Error(MEDIA_ERROR_TEXT["provider-unavailable"]);
  const option = pickOption(request.options, request.providerId ?? "", request.modelId ?? "");
  const aspect = request.aspectRatio && option.aspectRatios.includes(request.aspectRatio) ? request.aspectRatio : request.aspectRatio || option.aspectRatios[0];
  const job = await deps.media.submit({
    operation: "generate",
    providerId: option.providerId,
    ...(option.modelId ? { modelId: option.modelId } : {}),
    kind: "image",
    mode: "text-to-image",
    prompt: request.prompt,
    ...(request.dimensions ? { dimensions: request.dimensions } : {}),
    ...(aspect ? { aspectRatio: aspect } : {}),
    inputs: [],
  });
  const result = await runJob(deps, job);
  return { ...result, providerId: option.providerId, modelId: option.modelId, prompt: request.prompt };
}

export async function generateVideo(
  deps: AppDeps,
  request: {
    prompt: string;
    options: readonly MediaOption[];
    providerId?: string;
    modelId?: string;
    aspectRatio?: string;
    resolution?: string;
    durationSeconds?: number;
    imageBlobId?: string;
  },
): Promise<{ url: string; blobId: string; mimeType: string; providerId: string; modelId?: string; prompt: string }> {
  if (!request.options.length) throw new Error(MEDIA_ERROR_TEXT["provider-unavailable"]);
  const option = pickOption(request.options, request.providerId ?? "", request.modelId ?? "");
  const wantsI2V = Boolean(request.imageBlobId) && option.modes.includes("image-to-video");
  const mode = wantsI2V ? "image-to-video" : option.modes.includes("text-to-video") ? "text-to-video" : (option.modes[0] as "text-to-video");
  const aspect = request.aspectRatio && option.aspectRatios.includes(request.aspectRatio) ? request.aspectRatio : option.aspectRatios[0];
  const resolution = request.resolution && option.resolutions.includes(request.resolution) ? request.resolution : option.resolutions[0];
  const durationSources = option.durations.length ? option.durations : [];
  const duration = request.durationSeconds && durationSources.includes(request.durationSeconds) ? request.durationSeconds : durationSources[0];
  const job = await deps.media.submit({
    operation: "generate",
    providerId: option.providerId,
    ...(option.modelId ? { modelId: option.modelId } : {}),
    kind: "video",
    mode,
    prompt: request.prompt,
    ...(aspect ? { aspectRatio: aspect } : {}),
    ...(resolution ? { resolution } : {}),
    ...(duration ? { durationSeconds: duration } : {}),
    inputs: wantsI2V && request.imageBlobId ? [{ kind: "image", mimeType: "image/png", source: { type: "plugin-blob", blobId: request.imageBlobId } }] : [],
  });
  const result = await runJob(deps, job);
  return { ...result, providerId: option.providerId, modelId: option.modelId, prompt: request.prompt };
}
