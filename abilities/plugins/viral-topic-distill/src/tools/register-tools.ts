import type { Disposable, PluginAgentToolRegistration, PluginContext } from "@astravia-org/plugin-sdk";
import type { CollectInput, SourceKey } from "../domain/types";
import { findTemplate, PLATFORM_META } from "../domain/remake-text";
import { ALL_TEMPLATES } from "../reference/template-index";
import { generateImage, generateVideo } from "../services/media";
import type { AppDeps } from "../services/deps";
import type { WorkbenchStore } from "../services/store";
import { TOOL_IDS } from "../plugin-ids";

const SCOPES = ["conversation", "project"] as const;

function summaryOf(data: Record<string, unknown[]>): Record<string, number> {
  return Object.fromEntries(Object.entries(data).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
}

export function registerTools(ctx: PluginContext, deps: AppDeps, store: WorkbenchStore): Disposable[] {
  if (!ctx.permissions.has("agent.tools.register")) return [];

  const collectTool: PluginAgentToolRegistration<Partial<CollectInput>> = {
    id: TOOL_IDS.collect,
    label: "搜集爆款素材",
    description:
      "Collect public viral posts for a niche from YouTube / TikTok / Reddit / X / 小红书 / 抖音 using public web pages (no plugin API key). Returns counts and top items; results also appear in the Viral Topic workbench UI. Use before viral_topics.",
    parameters: {
      type: "object",
      properties: {
        keywords: { type: "string", description: "Comma separated niche keywords, searched on YouTube and TikTok." },
        channel: { type: "string", description: "YouTube benchmark channel @handle or UC channel id." },
        reddit: { type: "string", description: "Comma separated subreddit names." },
        xAccounts: { type: "string", description: "Comma separated X handles." },
        xhsKeywords: { type: "string", description: "Comma separated 小红书 keywords." },
        douyinKeywords: { type: "string", description: "Comma separated 抖音 keywords." },
        wechatKeywords: { type: "string", description: "Comma separated 微信视频号 keywords." },
        deep: { type: "boolean", description: "Also fetch opening captions / comments (default true)." },
      },
      additionalProperties: false,
    },
    scope_use: [...SCOPES],
    timeoutMs: 180_000,
    handler: async ({ trigger }) => {
      const input = (trigger.input ?? {}) as Partial<CollectInput>;
      const current = store.getState().settings.form;
      const next: CollectInput = {
        keywords: input.keywords ?? current.keywords,
        channel: input.channel ?? current.channel,
        reddit: input.reddit ?? current.reddit,
        tiktokRange: input.tiktokRange ?? current.tiktokRange,
        deep: input.deep ?? current.deep,
        xAccounts: input.xAccounts ?? current.xAccounts,
        xhsKeywords: input.xhsKeywords ?? current.xhsKeywords,
        douyinKeywords: input.douyinKeywords ?? current.douyinKeywords,
        wechatKeywords: input.wechatKeywords ?? current.wechatKeywords,
      };
      await store.updateForm(next);
      await store.collect();
      const state = store.getState();
      if (state.error) return { ok: false, error: state.error };
      const data = state.data as unknown as Record<string, unknown[]>;
      const top = {
        yt: state.data.yt.slice(0, 5).map((x) => ({ title: x.title, views: x.views, url: x.url })),
        tt: state.data.tt.slice(0, 5).map((x) => ({ title: x.title, views: x.views, url: x.url })),
        ch: state.data.ch.slice(0, 5).map((x) => ({ title: x.title, views: x.views, url: x.url })),
        rd: state.data.rd.slice(0, 5),
      };
      return {
        ok: true,
        counts: summaryOf({ ...data, runs: [] as unknown[] }),
        failures: state.logs.filter((l) => !l.ok).map((l) => `${l.label}: ${l.err ?? "failed"}`),
        top,
        note: "素材已同步到「爆款选题工作台」面板；下一步可调用 viral_topics 出选题。",
      };
    },
  };

  const topicsTool: PluginAgentToolRegistration<{ modelKey?: string; profile?: string; count?: number }> = {
    id: TOOL_IDS.topics,
    label: "生成选题清单",
    description:
      "Generate 10 evidence-based topic ideas from the collected data using the host's configured text model (no API key). Call viral_collect first. Returns topics with title, evidence and format, and stores them in the workbench.",
    parameters: {
      type: "object",
      properties: {
        modelKey: { type: "string", description: "Optional host text model key; omit to use the selected/default model." },
        profile: { type: "string", description: "Creator positioning, e.g. AI video tutorials posted on X and 小红书." },
        count: { type: "integer", minimum: 3, maximum: 20, description: "How many topics (default 10)." },
      },
      additionalProperties: false,
    },
    scope_use: [...SCOPES],
    timeoutMs: 120_000,
    handler: async ({ trigger }) => {
      const input = (trigger.input ?? {}) as { modelKey?: string; profile?: string; count?: number };
      if (input.modelKey || input.profile) {
        await store.updateSettings({ ...(input.modelKey ? { textModel: input.modelKey } : {}), ...(input.profile ? { me: input.profile } : {}) });
      }
      const total = Object.values(store.getState().data).reduce((s, v) => s + (Array.isArray(v) ? v.length : 0), 0);
      if (!total) return { ok: false, error: "还没有素材数据，请先调用 viral_collect。" };
      await store.generateTopics();
      const state = store.getState();
      if (state.error && !state.topics.length) return { ok: false, error: state.error };
      return { ok: true, modelKey: state.settings.textModel, count: state.topics.length, topics: state.topics };
    },
  };

  const templatesTool: PluginAgentToolRegistration<{ query?: string; platform?: string; limit?: number }> = {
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

  const remakeTool: PluginAgentToolRegistration<{
    url: string;
    brief?: string;
    targetPlatform?: string;
    language?: string;
    sound?: string;
    templateId?: string;
    modelKey?: string;
  }> = {
    id: TOOL_IDS.remakePlan,
    label: "生成复刻方案",
    description:
      "Parse a social post link (YouTube, TikTok, X, 小红书, 抖音, etc.) and build a remake plan with the host's configured text model: analysis, what to keep/swap, shot list with visual prompts, title/caption/hashtags and an editable remake instruction. No Popost/Monid key is used.",
    parameters: {
      type: "object",
      properties: {
        url: { type: "string", description: "Reference post link or share text containing a link." },
        brief: { type: "string", description: "The user's own topic / content idea." },
        targetPlatform: { type: "string", description: "同原平台 / 抖音竖屏视频 / 小红书图文 / X / TikTok / YouTube Shorts / Instagram" },
        language: { type: "string", description: "中文 / 英文 / 与原帖一致" },
        sound: { type: "string", description: "原片声音处理方式" },
        templateId: { type: "string", description: "Optional template id from viral_templates." },
        modelKey: { type: "string", description: "Optional host text model key." },
      },
      required: ["url"],
      additionalProperties: false,
    },
    scope_use: [...SCOPES],
    timeoutMs: 150_000,
    handler: async ({ trigger }) => {
      const input = (trigger.input ?? { url: "" }) as { url: string; brief?: string; targetPlatform?: string; language?: string; sound?: string; templateId?: string; modelKey?: string };
      const url = String(input.url ?? "").trim();
      if (!url) return { ok: false, error: "url is required" };
      if (input.modelKey) await store.updateSettings({ textModel: input.modelKey });
      store.updateRemake({
        url,
        brief: input.brief ?? store.getState().remake.brief,
        ...(input.targetPlatform ? { targetPlatform: input.targetPlatform } : {}),
        ...(input.language ? { language: input.language } : {}),
        ...(input.sound ? { sound: input.sound } : {}),
        ...(input.templateId !== undefined ? { templateId: input.templateId } : {}),
      });
      await store.parseRemake(url);
      if (store.getState().remake.error) return { ok: false, error: store.getState().remake.error };
      await store.planRemake();
      const r = store.getState().remake;
      if (r.error) return { ok: false, error: r.error };
      return { ok: true, post: r.post, plan: r.plan, instruction: r.plan?.instruction ?? "" };
    },
  };

  const mediaTool: PluginAgentToolRegistration<{
    kind: "image" | "video";
    prompt: string;
    aspectRatio?: string;
    durationSeconds?: number;
    providerId?: string;
    modelId?: string;
  }> = {
    id: TOOL_IDS.media,
    label: "用宿主模型生成媒体",
    description:
      "Generate an image or short video with the user's connected host media providers (no plugin API key). Stores the result in plugin blob storage and returns its URL. For remake projects prefer the workbench; use this for topic covers, storyboard frames, or a remake clip.",
    parameters: {
      type: "object",
      properties: {
        kind: { type: "string", enum: ["image", "video"] },
        prompt: { type: "string", description: "Visual prompt for the model." },
        aspectRatio: { type: "string", description: "Optional aspect ratio supported by the provider." },
        durationSeconds: { type: "number", description: "Video duration in seconds." },
        providerId: { type: "string", description: "Optional media provider id." },
        modelId: { type: "string", description: "Optional model id." },
      },
      required: ["kind", "prompt"],
      additionalProperties: false,
    },
    scope_use: [...SCOPES],
    timeoutMs: 300_000,
    handler: async ({ trigger }) => {
      const input = (trigger.input ?? { kind: "image", prompt: "" }) as { kind: "image" | "video"; prompt: string; aspectRatio?: string; durationSeconds?: number; providerId?: string; modelId?: string };
      const state = store.getState();
      const options = input.kind === "image" ? state.imageOptions : state.videoOptions;
      if (!options.length) return { ok: false, error: input.kind === "image" ? "宿主里没有可用的图片模型，请先在 Astravia 设置里配置。" : "宿主里没有可用的视频模型，请先在 Astravia 设置里配置。" };
      try {
        const option =
          options.find((o) => o.providerId === input.providerId && (!input.modelId || o.modelId === input.modelId)) ??
          options.find((o) => o.providerId === input.providerId) ??
          options.find((o) => o.providerId === (input.kind === "image" ? state.settings.imageProvider : state.settings.videoProvider)) ??
          options[0]!;
        if (input.kind === "image") {
          const result = await generateImage(deps, {
            prompt: input.prompt,
            options,
            providerId: option.providerId,
            modelId: option.modelId,
            aspectRatio: input.aspectRatio,
          });
          return { ok: true, kind: "image", url: result.url, blobId: result.blobId, providerId: result.providerId, modelId: result.modelId };
        }
        const result = await generateVideo(deps, {
          prompt: input.prompt,
          options,
          providerId: option.providerId,
          modelId: option.modelId,
          aspectRatio: input.aspectRatio,
          durationSeconds: input.durationSeconds,
        });
        return { ok: true, kind: "video", url: result.url, blobId: result.blobId, providerId: result.providerId, modelId: result.modelId };
      } catch (error) {
        return { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
    },
  };

  const historyTool: PluginAgentToolRegistration<{ limit?: number }> = {
    id: TOOL_IDS.history,
    label: "查看选题历史",
    description: "List saved collection runs, favorited topics and remake records from the Viral Topic workbench.",
    parameters: { type: "object", properties: { limit: { type: "integer", minimum: 1, maximum: 20 } }, additionalProperties: false },
    scope_use: [...SCOPES],
    handler: async ({ trigger }) => {
      const limit = ((trigger.input as { limit?: number } | undefined)?.limit ?? 5) | 0;
      const state = store.getState();
      return {
        runs: state.history.slice(0, limit).map((r) => ({ id: r.id, title: r.title, ts: r.ts, counts: summaryOf(r.data as unknown as Record<string, unknown[]>), topics: r.topics.slice(0, 5) })),
        favorites: state.favorites.slice(0, limit),
        remakes: state.remakeHistory.slice(0, limit).map((r) => ({ id: r.id, url: r.url, platform: r.platform, brief: r.brief, ts: r.ts })),
      };
    },
  };

  return [ctx.agent.registerTool(collectTool), ctx.agent.registerTool(topicsTool), ctx.agent.registerTool(templatesTool), ctx.agent.registerTool(remakeTool), ctx.agent.registerTool(mediaTool), ctx.agent.registerTool(historyTool)];
}

export function readablePlatform(source: SourceKey): string {
  return PLATFORM_META[source]?.label ?? source;
}
