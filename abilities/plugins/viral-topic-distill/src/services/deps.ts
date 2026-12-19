import type { PluginAiCompleteRequest, PluginAiCompleteResult, PluginAiModelListResult } from "@astravia-org/plugin-sdk";
import type { PluginMediaArtifact, PluginMediaGenerateRequest, PluginJob, PluginMediaProviderDescriptor, PluginArtifactRef } from "@astravia-org/plugin-sdk";

export interface FetchLikeResponse {
  ok: boolean;
  status: number;
  statusText: string;
  body: string;
  headers: Record<string, string>;
}

export interface AppDeps {
  version: string;
  fetchText(url: string, init?: { method?: "GET" | "POST"; headers?: Record<string, string>; json?: unknown; timeoutMs?: number }): Promise<FetchLikeResponse>;
  ai: {
    listModels(): Promise<PluginAiModelListResult>;
    complete(request: PluginAiCompleteRequest): Promise<PluginAiCompleteResult>;
  };
  media: {
    listProviders(): Promise<readonly PluginMediaProviderDescriptor[]>;
    submit(request: PluginMediaGenerateRequest): Promise<PluginJob<PluginMediaArtifact>>;
    wait(job: PluginJob<PluginMediaArtifact>): Promise<PluginJob<PluginMediaArtifact>>;
    persist(artifact: PluginArtifactRef): Promise<{ blobId: string; url: string; mimeType: string }>;
  };
  storage: {
    read(path: string): Promise<string | null>;
    write(path: string, data: string): Promise<void>;
  };
  notify(message: string, error?: unknown): void;
  openExternal(url: string): void;
  insertPrompt(text: string): void;
  copyText(text: string): Promise<boolean>;
  locale(): string;
}

export async function fetchJson<T>(deps: AppDeps, url: string, headers?: Record<string, string>): Promise<T> {
  const res = await deps.fetchText(url, { headers: { Accept: "application/json", ...(headers ?? {}) } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
  return JSON.parse(res.body) as T;
}
