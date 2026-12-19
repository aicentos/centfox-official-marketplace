import type { PluginContext } from "@astravia-org/plugin-sdk";
import type { AppDeps } from "./deps";

function memoryStorage(): { read(path: string): Promise<string | null>; write(path: string, data: string): Promise<void> } {
  const files = new Map<string, string>();
  return {
    read: async (path) => files.get(path) ?? null,
    write: async (path, data) => {
      files.set(path, data);
    },
  };
}

export function createAppDeps(ctx: PluginContext): AppDeps {
  const canStore = ctx.permissions.has("storage.read") && ctx.permissions.has("storage.write");
  const storage = canStore
    ? {
        read: (path: string) => ctx.storage.readFile(path, "utf8").catch(() => null),
        write: async (path: string, data: string) => {
          await ctx.storage.writeFile(path, data, "utf8");
        },
      }
    : memoryStorage();

  return {
    version: ctx.plugin.version,
    async fetchText(url, init) {
      if (!ctx.permissions.has("network.fetch")) {
        throw new Error("插件没有 network.fetch 权限，无法联网抓取公开页面。请在设置里重新授权。");
      }
      const response = await ctx.network.request<string>({
        url,
        method: init?.method ?? "GET",
        headers: init?.headers,
        ...(init?.json === undefined ? {} : { body: { type: "json" as const, value: init.json } }),
        responseType: "text",
        timeoutMs: init?.timeoutMs ?? 30_000,
      });
      const body = typeof response.body === "string" ? response.body : JSON.stringify(response.body ?? "");
      return {
        ok: response.ok,
        status: response.status,
        statusText: response.statusText,
        body,
        headers: response.headers ?? {},
      };
    },
    ai: {
      listModels: () => ctx.ai.listModels(),
      complete: (request) => ctx.ai.complete(request),
    },
    media: {
      listProviders: () => ctx.media.listProviders(),
      submit: (request) => ctx.media.submit(request),
      wait: (job) => ctx.jobs.wait(job),
      persist: async (artifact) => {
        const persisted = await ctx.artifacts.persist(artifact, { type: "plugin-blob" });
        if (persisted.type !== "plugin-blob") throw new Error("生成结果无法保存到插件存储");
        return { blobId: persisted.blobId, url: persisted.url, mimeType: persisted.mimeType };
      },
    },
    storage,
    notify: (message, error) => {
      ctx.ui.notify(error ? { message, error } : { message });
    },
    openExternal: (url) => {
      void ctx.ui.openExternal(url).catch((error: unknown) => ctx.ui.notify({ message: "无法打开链接", error }));
    },
    insertPrompt: (text) => {
      try {
        ctx.conversation.insertText(text);
      } catch (error) {
        ctx.ui.notify({ message: "无法把提示词放进会话输入框，请检查 agent.session.write 权限", error });
      }
    },
    copyText: async (text) => {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        return false;
      }
    },
    locale: () => ctx.i18n.locale,
  };
}
