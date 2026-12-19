import type { RemakePlan, TemplateEntry, Topic } from "./types";
import { COVER_RATIOS } from "./remake-text";

export type CarouselRatio = "3:4" | "4:5" | "9:16" | "1:1" | "16:9";

export interface TextBlock {
  id: string;
  type: "text";
  x: number;
  y: number;
  width: number;
  height: number;
  text: string;
  fontSize: number;
  fontWeight: number;
  fontFamily: string;
  color: string;
  align: "left" | "center" | "right";
  lineHeight: number;
  letterSpacing?: number;
  background?: string;
  radius?: number;
  padding?: number;
  opacity?: number;
}

export interface ImageBlock {
  id: string;
  type: "image";
  x: number;
  y: number;
  width: number;
  height: number;
  src: string;
  fit: "cover" | "contain";
  radius?: number;
  opacity?: number;
  prompt?: string;
  alt?: string;
  /** 裁剪焦点 0..1（0=左/上，1=右/下）与缩放倍数。 */
  focalX?: number;
  focalY?: number;
  zoom?: number;
  /** CSS 滤镜，例如 grayscale(1) / sepia(0.6) contrast(1.05)。 */
  filter?: string;
}

export type CarouselBlock = TextBlock | ImageBlock;

export interface CarouselPage {
  id: string;
  background: string;
  blocks: CarouselBlock[];
}

export interface CarouselDoc {
  id: string;
  title: string;
  ratio: CarouselRatio;
  width: number;
  height: number;
  templateId?: string;
  templateName?: string;
  pages: CarouselPage[];
  updatedAt: number;
}

export interface CarouselPagePlan {
  heading: string;
  body?: string;
  bullets?: string[];
  imagePrompt?: string;
  layout?: "cover" | "statement" | "list" | "comparison" | "steps" | "quote" | "closing" | "magazine" | "news" | "photo";
}

export interface CarouselPlan {
  title?: string;
  subtitle?: string;
  pages: CarouselPagePlan[];
  caption?: string;
  hashtags?: string[];
}

export const RATIO_SIZES: Record<CarouselRatio, { width: number; height: number }> = {
  "3:4": { width: 1080, height: 1440 },
  "4:5": { width: 1080, height: 1350 },
  "9:16": { width: 1080, height: 1920 },
  "1:1": { width: 1080, height: 1080 },
  "16:9": { width: 1920, height: 1080 },
};

let idCounter = 0;
export function blockId(prefix = "b"): string {
  idCounter += 1;
  return `${prefix}-${Date.now().toString(36)}-${idCounter}`;
}

export function emptyPage(background = "#f5f6f8", blocks: CarouselBlock[] = []): CarouselPage {
  return { id: blockId("p"), background, blocks };
}

export function newCarouselDoc(title: string, ratio: CarouselRatio = "3:4", template?: TemplateEntry): CarouselDoc {
  const size = RATIO_SIZES[ratio];
  return {
    id: blockId("doc"),
    title,
    ratio,
    width: size.width,
    height: size.height,
    templateId: template?.id,
    templateName: template?.name,
    pages: [emptyPage("#f5f6f8")],
    updatedAt: Date.now(),
  };
}

const PALETTES: Array<{ bg: string; ink: string; accent: string; soft: string; card: string }> = [
  { bg: "#f4efe7", ink: "#1d1b18", accent: "#b94a2c", soft: "#e9dfd2", card: "#fffaf3" },
  { bg: "#101a28", ink: "#f3f6fb", accent: "#6ea8ff", soft: "#1b2a3f", card: "#162336" },
  { bg: "#f3f5f2", ink: "#262a27", accent: "#5c8a63", soft: "#e6efe7", card: "#ffffff" },
  { bg: "#fdf0f3", ink: "#2a141b", accent: "#d3456a", soft: "#f7dbe3", card: "#ffffff" },
  { bg: "#f7f3ff", ink: "#211a33", accent: "#6b4eff", soft: "#e7defc", card: "#ffffff" },
  { bg: "#0f1b1f", ink: "#eef7f6", accent: "#4fd1c5", soft: "#173037", card: "#14262b" },
];

export function paletteFor(seed: string): (typeof PALETTES)[number] {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PALETTES[hash % PALETTES.length]!;
}

function layoutKindFor(template?: TemplateEntry, page?: CarouselPagePlan): CarouselPagePlan["layout"] {
  if (page?.layout) return page.layout;
  if (template?.layout && ["cover", "statement", "list", "comparison", "steps", "quote", "closing", "magazine", "news", "photo"].includes(template.layout)) {
    return template.layout as CarouselPagePlan["layout"];
  }
  const text = `${template?.id ?? ""} ${template?.name ?? ""} ${template?.summary ?? ""} ${template?.useWhen ?? ""} ${(template?.goals ?? []).join(" ")} ${(template?.categories ?? []).join(" ")}`.toLowerCase();
  if (/comparison|对比|横评|比较/.test(text)) return "comparison";
  if (/step-guide|步骤|教程|手把手|流程/.test(text)) return "steps";
  if (/curated-list|清单|合集|盘点|列表/.test(text)) return "list";
  if (/commerce-sell|带货|种草|商品/.test(text)) return "steps";
  if (/magazine|人物生平|life-profile|新闻|news|brief/.test(text)) return "magazine";
  if (/quote|观点|argument|explainer|viewpoint/.test(text)) return "quote";
  if (/photo|日常|生活|lifestyle|behind-the-scenes|人物/.test(text)) return "photo";
  return "statement";
}

export function textBlock(patch: Partial<TextBlock> & { text: string }): TextBlock {
  return {
    id: blockId("t"),
    type: "text",
    x: 80,
    y: 120,
    width: 920,
    height: 160,
    fontSize: 52,
    fontWeight: 700,
    fontFamily: "system",
    color: "#11141a",
    align: "left",
    lineHeight: 1.35,
    ...patch,
  };
}

export function imageBlock(patch: Partial<ImageBlock> & { x: number; y: number; width: number; height: number }): ImageBlock {
  return {
    id: blockId("i"),
    type: "image",
    src: "",
    fit: "cover",
    ...patch,
  };
}

function addPageBlocks(page: CarouselPage, blocks: CarouselBlock[]): CarouselPage {
  return { ...page, blocks: [...page.blocks, ...blocks] };
}

/** 根据页面计划生成一页可编辑版式（五类通用结构 + 默认封面/正文）。 */
export function buildPageFromPlan(plan: CarouselPagePlan, index: number, size: { width: number; height: number }, palette = PALETTES[0]!, template?: TemplateEntry): CarouselPage {
  const W = size.width;
  const H = size.height;
  const pad = Math.round(W * 0.07);
  const layout = index === 0 && !plan.layout ? "cover" : layoutKindFor(template, plan);
  const blocks: CarouselBlock[] = [];
  const base = { fontFamily: "system", color: palette!.ink };
  const title = plan.heading || `第 ${index + 1} 页`;
  const body = plan.body ?? "";
  const bullets = plan.bullets ?? [];

  if (index === 0 && (!plan.layout || plan.layout === "cover")) {
    blocks.push(
      textBlock({ ...base, text: title, x: pad, y: Math.round(H * 0.16), width: W - pad * 2, height: Math.round(H * 0.26), fontSize: Math.round(W * 0.072), fontWeight: 800, lineHeight: 1.18, align: "left" }),
      textBlock({ ...base, text: plan.body || (bullets.join(" · ") || "点击编辑这段说明"), x: pad, y: Math.round(H * 0.48), width: W - pad * 2, height: Math.round(H * 0.16), fontSize: Math.round(W * 0.032), fontWeight: 500, color: palette!.ink, opacity: 0.78, align: "left" }),
      imageBlock({ x: pad, y: Math.round(H * 0.68), width: W - pad * 2, height: Math.round(H * 0.22), prompt: plan.imagePrompt, radius: 28, alt: "封面图" }),
      textBlock({ ...base, text: `${String(index + 1).padStart(2, "0")} / —`, x: pad, y: H - Math.round(H * 0.065), width: 300, height: 40, fontSize: Math.round(W * 0.022), fontWeight: 600, color: palette!.accent }),
    );
    return { ...emptyPage(palette!.bg), blocks };
  }

  if (layout === "comparison") {
    const items = (bullets.length ? bullets : body.split(/[\n；;]/).filter(Boolean)).slice(0, 2);
    blocks.push(
      textBlock({ ...base, text: title, x: pad, y: pad + 20, width: W - pad * 2, height: 170, fontSize: Math.round(W * 0.058), fontWeight: 800, lineHeight: 1.2 }),
    );
    const colW = Math.round((W - pad * 2 - 28) / 2);
    items.forEach((item, i) => {
      const x = pad + i * (colW + 28);
      blocks.push(
        textBlock({ ...base, text: `0${i + 1}`, x: x + 26, y: Math.round(H * 0.31), width: colW - 52, height: 80, fontSize: Math.round(W * 0.055), fontWeight: 800, color: palette!.accent }),
        textBlock({ ...base, text: item.replace(/^[A-Za-z0-9\s]+[:：]/, "").trim(), x: x + 26, y: Math.round(H * 0.4), width: colW - 52, height: Math.round(H * 0.36), fontSize: Math.round(W * 0.034), fontWeight: 600, lineHeight: 1.45 }),
      );
    });
    blocks.push(textBlock({ ...base, text: body || "结论：什么条件下更匹配谁", x: pad, y: Math.round(H * 0.79), width: W - pad * 2, height: 130, fontSize: Math.round(W * 0.028), fontWeight: 600, color: palette!.accent, background: palette!.soft, radius: 22, padding: 24 }));
    return { ...emptyPage(palette!.bg), blocks };
  }

  if (layout === "steps") {
    blocks.push(textBlock({ ...base, text: title, x: pad, y: pad + 20, width: W - pad * 2, height: 160, fontSize: Math.round(W * 0.058), fontWeight: 800, lineHeight: 1.2 }));
    const steps = bullets.length ? bullets : body.split(/\n/).filter(Boolean);
    const top = Math.round(H * 0.27);
    const stepH = Math.min(190, Math.floor((H * 0.62) / Math.max(steps.length, 1)) - 18);
    steps.slice(0, 5).forEach((step, i) => {
      const y = top + i * (stepH + 18);
      blocks.push(
        textBlock({ ...base, text: String(i + 1), x: pad, y, width: stepH, height: stepH, fontSize: Math.round(stepH * 0.42), fontWeight: 800, color: "#ffffff", background: palette!.accent, radius: Math.round(stepH / 2), align: "center" } as Partial<TextBlock> & { text: string }),
        textBlock({ ...base, text: step.replace(/^\d+[.、)]\s*/, ""), x: pad + stepH + 22, y: y + 12, width: W - pad * 2 - stepH - 22, height: stepH - 24, fontSize: Math.round(W * 0.032), fontWeight: 600, lineHeight: 1.4, background: palette!.card, radius: 22, padding: 22 }),
      );
    });
    return { ...emptyPage(palette!.bg), blocks };
  }

  if (layout === "list") {
    blocks.push(textBlock({ ...base, text: title, x: pad, y: pad + 20, width: W - pad * 2, height: 160, fontSize: Math.round(W * 0.058), fontWeight: 800, lineHeight: 1.2 }));
    const rows = bullets.length ? bullets : body.split(/\n|；|;/).filter(Boolean);
    const top = Math.round(H * 0.28);
    const rowH = Math.min(150, Math.floor((H * 0.62) / Math.max(rows.length, 1)) - 14);
    rows.slice(0, 6).forEach((row, i) => {
      const y = top + i * (rowH + 14);
      blocks.push(
        textBlock({ ...base, text: row.replace(/^\d+[.、)]\s*/, ""), x: pad, y, width: W - pad * 2, height: rowH, fontSize: Math.round(W * 0.034), fontWeight: 600, lineHeight: 1.35, background: palette!.card, radius: 20, padding: 22, background2: undefined } as Partial<TextBlock> & { text: string }),
      );
    });
    return { ...emptyPage(palette!.bg), blocks };
  }

  if (layout === "quote") {
    blocks.push(
      textBlock({ ...base, text: "“", x: pad, y: Math.round(H * 0.1), width: 160, height: 160, fontSize: Math.round(W * 0.15), fontWeight: 800, color: palette!.accent }),
      textBlock({ ...base, text: title, x: pad, y: Math.round(H * 0.23), width: W - pad * 2, height: Math.round(H * 0.34), fontSize: Math.round(W * 0.056), fontWeight: 800, lineHeight: 1.3 }),
      textBlock({ ...base, text: bullets.length ? bullets.join("\n") : body, x: pad, y: Math.round(H * 0.6), width: W - pad * 2, height: Math.round(H * 0.26), fontSize: Math.round(W * 0.032), fontWeight: 500, lineHeight: 1.55, background: palette!.soft, radius: 24, padding: 28 }),
    );
    return { ...emptyPage(palette!.bg), blocks };
  }

  if (layout === "magazine") {
    blocks.push(
      textBlock({ ...base, text: title, x: pad, y: pad + 10, width: W - pad * 2, height: Math.round(H * 0.18), fontSize: Math.round(W * 0.06), fontWeight: 800, lineHeight: 1.18 }),
      textBlock({ ...base, text: `ISSUE ${String(index + 1).padStart(2, "0")} · ${plan.imagePrompt ? "FEATURE" : "STORY"}`, x: pad, y: pad, width: W - pad * 2, height: 36, fontSize: Math.round(W * 0.018), fontWeight: 700, color: palette!.accent, letterSpacing: 2 }),
      imageBlock({ x: pad, y: Math.round(H * 0.24), width: Math.round(W * 0.56), height: Math.round(H * 0.42), prompt: plan.imagePrompt, radius: 18, alt: "主图" }),
      textBlock({ ...base, text: bullets.length ? bullets.join("\n\n") : body, x: pad + Math.round(W * 0.6), y: Math.round(H * 0.24), width: Math.round(W * 0.4 - pad), height: Math.round(H * 0.42), fontSize: Math.round(W * 0.024), fontWeight: 500, lineHeight: 1.55, background: palette!.soft, radius: 18, padding: 22 }),
      textBlock({ ...base, text: body || "一段导语 / 结论", x: pad, y: Math.round(H * 0.71), width: W - pad * 2, height: Math.round(H * 0.2), fontSize: Math.round(W * 0.028), fontWeight: 600, lineHeight: 1.45 }),
    );
    return { ...emptyPage(palette!.bg), blocks };
  }
  if (layout === "news") {
    blocks.push(
      textBlock({ ...base, text: title, x: pad, y: pad + 34, width: W - pad * 2, height: Math.round(H * 0.2), fontSize: Math.round(W * 0.064), fontWeight: 900, lineHeight: 1.15 }),
      textBlock({ ...base, text: `DAILY BRIEF · ${new Date().toLocaleDateString("zh-CN")}`, x: pad, y: pad, width: W - pad * 2, height: 34, fontSize: Math.round(W * 0.02), fontWeight: 700, color: palette!.accent }),
      imageBlock({ x: pad, y: Math.round(H * 0.27), width: W - pad * 2, height: Math.round(H * 0.25), prompt: plan.imagePrompt, radius: 16, alt: "新闻图" }),
      textBlock({ ...base, text: bullets.length ? bullets.slice(0, 3).map((b) => `— ${b}`).join("\n") : body, x: pad, y: Math.round(H * 0.56), width: W - pad * 2, height: Math.round(H * 0.34), fontSize: Math.round(W * 0.032), fontWeight: 600, lineHeight: 1.55, background: palette!.card, radius: 16, padding: 24 }),
    );
    return { ...emptyPage(palette!.bg), blocks };
  }
  if (layout === "photo") {
    blocks.push(
      imageBlock({ x: 0, y: 0, width: W, height: Math.round(H * 0.58), prompt: plan.imagePrompt, alt: "主图", focalY: 0.35 }),
      textBlock({ ...base, text: title, x: pad, y: Math.round(H * 0.62), width: W - pad * 2, height: Math.round(H * 0.12), fontSize: Math.round(W * 0.055), fontWeight: 800, lineHeight: 1.25 }),
      textBlock({ ...base, text: bullets.length ? bullets.map((b) => `· ${b}`).join("\n") : body, x: pad, y: Math.round(H * 0.76), width: W - pad * 2, height: Math.round(H * 0.17), fontSize: Math.round(W * 0.03), fontWeight: 500, lineHeight: 1.5 }),
    );
    return { ...emptyPage(palette!.bg), blocks };
  }

  // statement / closing
  blocks.push(
    textBlock({ ...base, text: `0${index + 1}`, x: pad, y: pad + 10, width: 200, height: 60, fontSize: Math.round(W * 0.03), fontWeight: 700, color: palette!.accent }),
    textBlock({ ...base, text: title, x: pad, y: Math.round(H * 0.18), width: W - pad * 2, height: Math.round(H * 0.26), fontSize: Math.round(W * 0.056), fontWeight: 800, lineHeight: 1.2 }),
    textBlock({ ...base, text: bullets.length ? bullets.map((b) => `• ${b}`).join("\n") : body, x: pad, y: Math.round(H * 0.47), width: W - pad * 2, height: Math.round(H * 0.32), fontSize: Math.round(W * 0.034), fontWeight: 500, lineHeight: 1.55, opacity: 0.85 }),
    imageBlock({ x: pad, y: Math.round(H * 0.77), width: W - pad * 2, height: Math.round(H * 0.15), prompt: plan.imagePrompt, radius: 24, opacity: 0.95 }),
  );
  return { ...emptyPage(palette!.bg), blocks };
}

export function carouselFromPages(pages: CarouselPagePlan[], opts: { title: string; ratio?: CarouselRatio; template?: TemplateEntry }): CarouselDoc {
  const ratio = opts.ratio ?? "3:4";
  const size = RATIO_SIZES[ratio];
  const palette = typeof opts.template?.palette === "number" ? PALETTES[opts.template.palette % PALETTES.length]! : paletteFor(opts.template?.id ?? opts.title);
  const built = (pages.length ? pages : [{ heading: opts.title, body: "点击编辑页面内容" }] as CarouselPagePlan[]).map((page, i) => buildPageFromPlan(page, i, size, palette, opts.template));
  return {
    id: blockId("doc"),
    title: opts.title,
    ratio,
    width: size.width,
    height: size.height,
    templateId: opts.template?.id,
    templateName: opts.template?.name,
    pages: built,
    updatedAt: Date.now(),
  };
}

export function carouselPrompt(input: { title: string; source?: string; template?: TemplateEntry; pageCount?: number; language?: string; style?: string; profile?: string }): string {
  const t = input.template;
  const styleHint: Record<string, string> = {
    xhs: "小红书高收藏干货风格：短句、口语化标题、每页一个观点、结尾引导收藏/评论",
    tutorial: "手把手教程风格：步骤清晰、每一步可执行、给出检查点与常见坑",
    compare: "清单/对比风格：先立标准再并列对比，最后给条件结论",
    magazine: "观点杂志风格：大胆标题、金句化观点、数据支撑、留白排版",
    story: "故事图文风格：人物/冲突/转折/结果，画面感强、代入感强",
  };
  return `你是顶级社媒图文（轮播图）内容总监与视觉编辑。主题：「${input.title}」
${input.profile ? `创作者定位：${input.profile}\n` : ""}${input.style ? `内容风格：${styleHint[input.style] ?? input.style}\n` : ""}${input.source ? `真实素材/依据（只能引用这里出现的数据，不得编造数字或来源）：\n${String(input.source).slice(0, 3600)}\n` : ""}${t ? `参考模板：${t.name}（${t.summary}）；使用场景：${t.useWhen}；制作说明：${t.instructions.slice(0, 600)}；产出：${t.output}\n${t.guide ? `模板完整规范：\n${t.guide.slice(0, 1200)}\n` : ""}` : ""}
输出 ${input.pageCount ?? 8} 页高质量图文轮播，${input.language ?? "中文"}。硬要求：
1. 第 1 页是强钩子封面（标题不超过 14 字 + 一句副标题/利益点），最后一页是明确的行动/收藏/评论引导；中间每页只讲一个信息点，标题有信息量、不是空话。
2. 至少 1 页引用抓到的真实数据/案例/热评（写出具体平台、数字或原话）；没有数据就用具体场景/步骤代替，不编造数字。
3. 每页给出适合手机阅读的精炼正文或 2-4 条要点；不要长篇论文、不要重复口水话。
4. imagePrompt 写可直接用于文生图的画面描述：主体、构图、光线、色调、文字留白方向，具体可拍可画，避免抽象形容词。
5. layout 在 cover|statement|list|comparison|steps|quote|closing|magazine|news|photo 中按内容选择并保持节奏变化。
只输出 JSON，不要 markdown：{"title":"标题","subtitle":"副标题","caption":"发布文案","hashtags":["#话题"],"pages":[{"heading":"页标题","body":"正文","bullets":["要点"],"imagePrompt":"配图画面提示词","layout":"cover"}]}`;
}

export function parseCarouselPlan(raw: string): CarouselPlan | null {
  const text = String(raw ?? "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const obj = JSON.parse(text.slice(start, end + 1)) as Record<string, unknown>;
    const pagesRaw = Array.isArray(obj.pages) ? obj.pages : [];
    const pages: CarouselPagePlan[] = pagesRaw
      .filter((p): p is Record<string, unknown> => Boolean(p) && typeof p === "object")
      .map((p) => ({
        heading: String(p.heading ?? p.title ?? ""),
        body: p.body != null ? String(p.body) : undefined,
        bullets: Array.isArray(p.bullets) ? p.bullets.map(String) : undefined,
        imagePrompt: p.imagePrompt != null ? String(p.imagePrompt) : undefined,
        layout: typeof p.layout === "string" && ["cover", "statement", "list", "comparison", "steps", "quote", "closing", "magazine", "news", "photo"].includes(p.layout) ? (p.layout as CarouselPagePlan["layout"]) : undefined,
      }))
      .filter((p) => p.heading);
    if (!pages.length) return null;
    return {
      title: obj.title != null ? String(obj.title) : undefined,
      subtitle: obj.subtitle != null ? String(obj.subtitle) : undefined,
      caption: obj.caption != null ? String(obj.caption) : undefined,
      hashtags: Array.isArray(obj.hashtags) ? obj.hashtags.map(String) : undefined,
      pages,
    };
  } catch {
    return null;
  }
}

/** 当 AI 未就绪时，用选题/复刻方案生成一份可编辑的初稿。 */
export function carouselPlanFromTopic(topic: Topic, data?: unknown): CarouselPagePlan[] {
  const run = data as Partial<import("./types").RunData> | undefined;
  const counts = run
    ? (["yt", "tt", "ch", "rd", "x", "xhs", "dy", "bili"] as const).map((k) => (Array.isArray(run[k]) ? run[k]!.length : 0)).reduce((a, b) => a + b, 0)
    : 0;
  const top = run?.yt?.[0]?.title || run?.bili?.[0]?.title || run?.tt?.[0]?.title || run?.xhs?.[0]?.title || run?.rd?.[0]?.title || "";
  const topMetric = run?.yt?.[0]?.views || run?.bili?.[0]?.views || run?.tt?.[0]?.views || run?.xhs?.[0]?.likes || run?.rd?.[0]?.likes;
  const evidence = topic.why || (counts ? `来自 ${counts} 条爆款素材的对标观察` : "来自对标频道与评论区的真实需求");
  return [
    { heading: topic.t.slice(0, 22), body: `${topic.why || "把这条做成一看就懂的干货"}${counts ? `（基于 ${counts} 条素材拆解）` : ""}`, layout: "cover", imagePrompt: `封面视觉：围绕「${topic.t}」的清晰主视觉，${topic.fmt || "图文"}风格，高对比标题留白，干净背景，专业摄影质感` },
    { heading: "为什么现在值得做", body: evidence, bullets: top ? [`同类爆款参考：${top.slice(0, 42)}`, ...(topMetric ? [`最高数据：${topMetric > 10000 ? `${(topMetric / 10000).toFixed(1)} 万` : String(topMetric)}`] : [])] : [topic.why || "需求明确、素材成熟、可快速验证"], layout: "statement", imagePrompt: `数据趋势感的编辑画面：简洁图表与便签元素，${topic.t} 主题，蓝白配色，留出标题区` },
    { heading: "一句话讲清核心", body: `把「${topic.t}」拆成一个普通人能立刻理解、立刻照做的结论。`, layout: "quote", imagePrompt: `引用卡片视觉：深色背景、大字号引号、干净排版，${topic.t} 关键词高亮` },
    { heading: "3 个关键做法", bullets: ["找准一个具体场景与对象，不要泛泛而谈", "用真实案例或数据开篇，先给结果再讲过程", "结尾给出明确行动指令与可复用的模板"], layout: "steps", imagePrompt: `三步信息图：编号 1/2/3 卡片，清晰的箭头与勾选图标，${topic.t} 主题` },
    { heading: "常见坑对比", bullets: ["只讲概念不讲操作 → 改成可复制步骤", "堆功能不展示结果 → 先放前后对比", "开头太长没钩子 → 前 3 秒给冲突或收益"], layout: "comparison", imagePrompt: `左右对比版式：左边错误示例灰暗，右边正确示例明亮，${topic.t} 主题，清晰分割` },
    { heading: "可以直接套用的清单", bullets: ["选题钩子：一句话说清读者能得到什么", "内容结构：结果 → 证据 → 步骤 → 避坑", "发布动作：配 3 个精准标签并置顶评论引导"], layout: "list", imagePrompt: `清单卡片视觉：纸张/便签质感，四行勾选清单，${topic.t} 主题，留白舒适` },
    { heading: "画面与素材建议", body: "用真实场景截图、前后对比或人物演示替代纯文字；每个画面只表达一个重点。", layout: "photo", imagePrompt: `生活方式摄影：真实工作台/手机屏幕/人物操作场景，自然光，${topic.t} 主题，浅景深` },
    { heading: "现在就做这一条", body: `按这份结构今天做完一版并发布，24 小时后回来对照数据，再决定是否追更同一栏目。`, bullets: ["收藏这份图文，照着模板逐页填内容", "评论区告诉我：下期想拆哪一条？"], layout: "closing", imagePrompt: `收尾行动卡：大字「收藏起来照着做」，暖色渐变背景，${topic.t} 主题，简洁按钮形状` },
  ];
}

export function carouselPlanFromRemake(plan: RemakePlan, title: string): CarouselPagePlan[] {
  const pages: CarouselPagePlan[] = [
    { heading: title || plan.title || "复刻同款", body: plan.analysis?.hook || plan.analysis?.firstImpression || "照着原帖的结构改成我的主题", layout: "cover", imagePrompt: plan.mediaPrompt || plan.shots?.[0]?.visualPrompt },
  ];
  if (plan.shots?.length) {
    plan.shots.slice(0, 8).forEach((shot) => {
      pages.push({
        heading: shot.subtitle || shot.dialogue || `第 ${shot.no} 镜`,
        body: shot.dialogue || shot.camera || "",
        bullets: shot.sound ? [shot.sound] : undefined,
        imagePrompt: shot.visualPrompt,
        layout: "statement",
      });
    });
  } else if (plan.keep?.length || plan.swap?.length) {
    pages.push({ heading: "保留什么", bullets: plan.keep?.slice(0, 4) ?? [], layout: "list" });
    pages.push({ heading: "换掉什么", bullets: plan.swap?.slice(0, 4) ?? [], layout: "list" });
  }
  pages.push({ heading: plan.title || "收尾", body: plan.caption || "把这条内容发出去，记录数据再优化。", layout: "closing" });
  return pages;
}

export function ratioFromPlatform(platform: string): CarouselRatio {
  if (/小红书|3:4/.test(platform)) return "3:4";
  if (/Instagram|4:5/.test(platform)) return "4:5";
  if (/抖音|TikTok|Shorts|9:16/.test(platform)) return "9:16";
  if (/X|16:9/.test(platform)) return "16:9";
  return "3:4";
}

export function ratioFromCover(ratio: string): CarouselRatio {
  if (ratio in RATIO_SIZES) return ratio as CarouselRatio;
  if (ratio === "2.35:1" || ratio === "5:2") return "16:9";
  return "3:4";
}

export function coverSizeLabel(ratio: string): string {
  return COVER_RATIOS[ratio]?.size ?? "";
}
