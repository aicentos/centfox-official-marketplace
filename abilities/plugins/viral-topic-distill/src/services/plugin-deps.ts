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
        headers: {
          "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          ...(init?.headers ?? {}),
        },
        ...(init?.json === undefined ? {} : { body: { type: "json" as const, value: init.json } }),
        responseType: "text",
        timeoutMs: init?.timeoutMs ?? 15_000,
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
      // 文本模型选择改用宿主的 ModelPicker（与会话输入栏同一份目录），不依赖 ai.models.list 权限。
      listModels: async () => ({ defaultModel: null, models: [] }),
      complete: (request) => ctx.ai.complete(request),
    },
    media: {
      listProviders: () => {
        if (!ctx.permissions.has("media.generate")) {
          throw new Error("插件缺少 media.generate 权限，无法读取宿主图片/视频模型。请在 设置 → 能力 → 插件 里重新授权。");
        }
        return ctx.media.listProviders();
      },
      submit: (request) => ctx.media.submit(request),
      wait: (job, options) => ctx.jobs.wait(job, options),
      get: (job) => ctx.jobs.get(job) as Promise<import("@astravia-org/plugin-sdk").PluginJob<import("@astravia-org/plugin-sdk").PluginMediaArtifact>>,
      cancel: (job) => ctx.jobs.cancel(job) as Promise<import("@astravia-org/plugin-sdk").PluginJob<import("@astravia-org/plugin-sdk").PluginMediaArtifact>>,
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
      // 先在点击的同步调用栈里用 execCommand 兜底，避免 Electron 插件页 clipboard API 被拒或丢失用户手势。
      try {
        const area = document.createElement("textarea");
        area.value = text;
        area.setAttribute("readonly", "");
        area.style.position = "fixed";
        area.style.left = "-9999px";
        area.style.top = "0";
        document.body.appendChild(area);
        area.focus();
        area.select();
        const ok = typeof document.execCommand === "function" ? document.execCommand("copy") : false;
        document.body.removeChild(area);
        if (ok) return true;
      } catch {
        /* 继续尝试 navigator.clipboard */
      }
      try {
        if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
          return true;
        }
      } catch {
        /* ignore */
      }
      return false;
    },
    sendPrompt: async (text, cwd) => {
      if (!ctx.permissions.has("agent.session.write")) {
        return { ok: false, error: "缺少 agent.session.write 权限，无法把任务直接交给宿主 AI。" };
      }
      const sendOnce = async (): Promise<{ ok: boolean; queued?: boolean; error?: string }> => {
        const result = await ctx.conversation.sendPrompt(text);
        if (result.status === "failed") return { ok: false, error: result.error?.message || "宿主 AI 拒绝了本次发送" };
        return { ok: true, queued: result.status === "queued" };
      };
      try {
        return await sendOnce();
      } catch (first) {
        if (cwd) {
          try {
            await ctx.conversation.createSession(cwd);
            return await sendOnce();
          } catch (second) {
            return { ok: false, error: second instanceof Error ? second.message : String(second) };
          }
        }
        return { ok: false, error: first instanceof Error ? first.message : String(first) };
      }
    },
    ...(typeof ctx.ui.getSidebarState === "function"
      ? {
          sidebar: {
            get: () => {
              const state = ctx.ui.getSidebarState();
              return { collapsed: state.collapsed, narrow: state.narrow, visible: state.visible };
            },
            subscribe: (listener: (state: { collapsed: boolean; narrow: boolean; visible: boolean }) => void) => {
              const disposable = ctx.ui.onSidebarStateChanged((state) => listener({ collapsed: state.collapsed, narrow: state.narrow, visible: state.visible }));
              return () => {
                try {
                  disposable.dispose();
                } catch {
                  /* ignore */
                }
              };
            },
            setCollapsed: (collapsed: boolean) => {
              if (!ctx.permissions.has("ui.sidebar.control")) return;
              ctx.ui.setSidebarCollapsed(collapsed);
            },
          },
        }
      : {}),
    onConversationEvent: (listener) => {
      try {
        const disposable = ctx.conversation.on((event) => listener(event as unknown as { type: string; message?: { role?: string; text?: string }; delta?: string }));
        return () => {
          try {
            disposable.dispose();
          } catch {
            /* ignore */
          }
        };
      } catch {
        return undefined;
      }
    },
    locale: () => ctx.i18n.locale,
    imageDataUrl: async (url: string) => {
      if (!ctx.permissions.has("network.fetch")) return null;
      if (!/^https?:\/\//i.test(url)) return null;
      try {
        const response = await ctx.network.request<string>({
          url,
          headers: { Accept: "image/avif,image/webp,image/apng,image/*,*/*;q=0.8", Referer: "https://www.youtube.com/" },
          responseType: "base64",
          timeoutMs: 15_000,
        });
        if (!response.ok || typeof response.body !== "string" || !response.body) return null;
        const contentType = Object.entries(response.headers ?? {}).find(([key]) => key.toLowerCase() === "content-type")?.[1] ?? "image/jpeg";
        const mime = contentType.split(";")[0]?.trim() || "image/jpeg";
        return `data:${mime};base64,${response.body}`;
      } catch {
        return null;
      }
    },
    ...(ctx.permissions.has("fs.read") && ctx.permissions.has("fs.write")
      ? {
          fs: {
            writeFile: (path: string, content: string, encoding?: "utf8" | "base64") => ctx.fs.writeFile(path, content, encoding),
            readBinaryFile: (path: string) => ctx.fs.readBinaryFile(path),
            createDirectory: (path: string) => ctx.fs.createDirectory(path).catch(() => undefined),
            delete: (path: string) => ctx.fs.delete(path),
          },
        }
      : {}),
    ...(ctx.permissions.has("agent.command.run")
      ? {
          command: {
            run: (file: string, args: string[], options?: { cwd?: string; timeoutMs?: number }) => ctx.command.run(file, args, options),
          },
        }
      : {}),
    ...(ctx.permissions.has("shell.open-external-app")
      ? {
          shell: {
            openPathWithDefaultApplication: (path: string) => ctx.shell.openPathWithDefaultApplication(path),
          },
        }
      : {}),
    ...(ctx.permissions.has("browser.read")
      ? {
          browserText: async (url: string, hosts: readonly string[]) => {
            const allowedHosts = hosts.filter((host) => {
              try {
                return host.trim().length > 0;
              } catch {
                return false;
              }
            });
            const session = await ctx.browser.sessions.create({ allowedHosts, headed: false });
            try {
              await ctx.browser.navigate(session.id, url);
              await new Promise((resolve) => setTimeout(resolve, 1800));
              const snapshot = await ctx.browser.snapshot(session.id).catch(() => null);
              const text = await ctx.browser.readText(session.id, { maxChars: 20_000 }).catch(() => null);
              return `${snapshot?.content ?? ""}\n${text?.text ?? ""}`.trim();
            } finally {
              await ctx.browser.sessions.close(session.id).catch(() => undefined);
            }
          },
        }
      : {}),
  };
}
