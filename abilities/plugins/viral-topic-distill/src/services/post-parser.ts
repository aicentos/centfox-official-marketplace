import type { RemakePost } from "../domain/types";
import { decodeHtml, parseYouTubeInitialData } from "./collectors";
import { guessPlatform } from "../domain/format";
import { fetchJson, type AppDeps } from "./deps";

function firstMatch(html: string, re: RegExp): string | undefined {
  const m = re.exec(html);
  return m?.[1] ? decodeHtml(m[1].trim()) : undefined;
}

export function metaFromHtml(html: string): { title?: string; description?: string; image?: string; video?: string; author?: string; tags: string[] } {
  const title = firstMatch(html, /<meta[^>]+(?:property|name)=["']og:title["'][^>]+content=["']([^"']*)["']/i) ?? firstMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']og:title["']/i) ?? firstMatch(html, /<title[^>]*>([^<]*)<\/title>/i);
  const description =
    firstMatch(html, /<meta[^>]+(?:property|name)=["']og:description["'][^>]+content=["']([^"']*)["']/i) ??
    firstMatch(html, /<meta[^>]+(?:property|name)=["']description["'][^>]+content=["']([^"']*)["']/i) ??
    firstMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["'](?:og:description|description)["']/i);
  const image =
    firstMatch(html, /<meta[^>]+(?:property|name)=["']og:image(?::secure_url)?["'][^>]+content=["']([^"']*)["']/i) ??
    firstMatch(html, /<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']og:image["']/i);
  const video = firstMatch(html, /<meta[^>]+(?:property|name)=["']og:video(?::url|:secure_url)?["'][^>]+content=["']([^"']*)["']/i);
  const author = firstMatch(html, /<meta[^>]+(?:property|name)=["']author["'][^>]+content=["']([^"']*)["']/i);
  const tags = [...html.matchAll(/<meta[^>]+(?:property|name)=["']article:tag["'][^>]+content=["']([^"']*)["']/gi)].map((m) => decodeHtml(m[1] ?? "")).filter(Boolean);
  return { title, description, image, video, author, tags };
}

function urlListFirst(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const obj = value as Record<string, unknown>;
  const list = Array.isArray(obj.url_list) ? obj.url_list : Array.isArray(obj.urlList) ? obj.urlList : [];
  const first = list.find((u): u is string => typeof u === "string" && /^https?:\/\//i.test(u));
  if (first) return first;
  return typeof obj.url === "string" ? obj.url : undefined;
}

function deepObjects(value: unknown, out: Record<string, unknown>[] = [], depth = 0): Record<string, unknown>[] {
  if (depth > 12 || !value || typeof value !== "object") return out;
  if (Array.isArray(value)) {
    for (const item of value.slice(0, 80)) deepObjects(item, out, depth + 1);
    return out;
  }
  const obj = value as Record<string, unknown>;
  out.push(obj);
  for (const child of Object.values(obj)) deepObjects(child, out, depth + 1);
  return out;
}

/** 从抖音分享页的 RENDER_DATA / _ROUTER_DATA 中解析真实封面、标题、作者与视频信息。 */
export function parseDouyinPostHtml(html: string, url: string): RemakePost | null {
  const candidates: unknown[] = [];
  const render = /<script[^>]+id=["']RENDER_DATA["'][^>]*>([\s\S]*?)<\/script>/i.exec(html);
  if (render?.[1]) {
    try {
      candidates.push(JSON.parse(decodeURIComponent(render[1].trim())));
    } catch {
      /* ignore */
    }
  }
  const router = /window\._ROUTER_DATA\s*=\s*([\s\S]*?)\s*<\/script>/i.exec(html);
  if (router?.[1]) {
    try {
      candidates.push(JSON.parse(router[1].trim().replace(/;\s*$/, "")));
    } catch {
      /* ignore */
    }
  }
  for (const candidate of candidates) {
    const nodes = deepObjects(candidate);
    const node = nodes.find((o) => (typeof o.aweme_id === "string" || typeof o.awemeId === "string") && (o.desc !== undefined || o.title !== undefined || o.video !== undefined || Array.isArray(o.images)));
    if (!node) continue;
    const id = String(node.aweme_id ?? node.awemeId ?? "");
    const video = (node.video && typeof node.video === "object" ? node.video : undefined) as Record<string, unknown> | undefined;
    const rawImages = Array.isArray(node.images) ? node.images : [];
    const imageUrls: string[] = [];
    for (const img of rawImages.slice(0, 9)) {
      const u = urlListFirst(img) ?? urlListFirst((img as Record<string, unknown>)?.display_image);
      if (u) imageUrls.push(u);
    }
    const cover = video ? urlListFirst(video.origin_cover) ?? urlListFirst(video.originCover) ?? urlListFirst(video.cover) ?? urlListFirst(video.dynamic_cover) ?? urlListFirst(video.dynamicCover) : undefined;
    const videoUrl =
      (video && (urlListFirst(video.play_addr_h264) ?? urlListFirst(video.playAddrH264) ?? urlListFirst(video.play_addr) ?? urlListFirst(video.playAddr))) ?? undefined;
    const coverUrl = cover ?? imageUrls[0] ?? urlListFirst(node.cover);
    const desc = String(node.desc ?? node.title ?? "").trim();
    const authorObj = (node.author && typeof node.author === "object" ? node.author : undefined) as Record<string, unknown> | undefined;
    const stats = (node.statistics && typeof node.statistics === "object" ? node.statistics : {}) as Record<string, unknown>;
    const n = (key: string) => {
      const v = stats[key] ?? stats[key.replace(/_([a-z])/g, (_, c: string) => c.toUpperCase())];
      return Number(v) || undefined;
    };
    if (!coverUrl && !desc) continue;
    return {
      id: id || undefined,
      url,
      platform: "抖音",
      kind: videoUrl || video ? "video" : imageUrls.length ? "images" : "video",
      title: desc.split(/\s*#/)[0]?.trim().slice(0, 120) || desc.slice(0, 120) || undefined,
      text: desc || undefined,
      author: authorObj?.nickname ? { name: String(authorObj.nickname), handle: authorObj.unique_id ? String(authorObj.unique_id) : undefined } : undefined,
      images: coverUrl ? [{ url: coverUrl }] : imageUrls.map((u) => ({ url: u })),
      videoUrl: videoUrl && !/playwm/i.test(videoUrl) ? videoUrl : undefined,
      stats: { likes: n("digg_count"), comments: n("comment_count"), shares: n("share_count"), saves: n("collect_count") },
      tags: [...desc.matchAll(/#([^\s#]+)/g)].map((m) => m[1] ?? "").filter(Boolean),
    };
  }
  return null;
}

/** 从页面内嵌 JSON / 正则中尽量提取真实封面地址（小红书、抖音、通用页面兜底）。 */
export function extractEmbeddedCover(html: string, baseUrl: string): string | undefined {
  const normalized = html.replace(/\\u002F/gi, "/").replace(/\\\//g, "/");
  const patterns = [
    /"origin_cover"\s*:\s*\{[\s\S]{0,500}?"url_list"\s*:\s*\[\s*"(https?:[^"]+)"/i,
    /"dynamic_cover"\s*:\s*\{[\s\S]{0,500}?"url_list"\s*:\s*\[\s*"(https?:[^"]+)"/i,
    /"cover"\s*:\s*\{[\s\S]{0,500}?"url_list"\s*:\s*\[\s*"(https?:[^"]+)"/i,
    /"coverUrl"\s*:\s*"(https?:[^"]+)"/i,
    /"imageList"\s*:\s*\[\s*\{\s*"urlDefault"\s*:\s*"(https?:[^"]+)"/i,
    /"urlDefault"\s*:\s*"(https?:[^"]+xhscdn[^"]*)"/i,
    /<meta[^>]+(?:property|name)=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
  ];
  for (const re of patterns) {
    const m = re.exec(normalized);
    if (m?.[1]) {
      const u = absoluteUrl(decodeHtml(m[1].replace(/\\u0026/g, "&")), baseUrl);
      if (u) return u;
    }
  }
  return undefined;
}

function youtubeId(url: string): string {
  const m = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{6,})/.exec(url);
  return m?.[1] ?? "";
}

function absoluteUrl(url: string | undefined, base: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith("//")) return `https:${url}`;
  try {
    return new URL(url, base).toString();
  } catch {
    return undefined;
  }
}

export async function parsePost(deps: AppDeps, rawUrl: string): Promise<RemakePost> {
  const url = rawUrl.trim();
  if (!/^https?:\/\//i.test(url)) throw new Error("链接格式不对，检查是不是完整的帖子链接");
  const platform = guessPlatform(url);
  if (/douyin\.com|iesdouyin/i.test(url)) {
    try {
      const res = await deps.fetchText(url, {
        headers: {
          "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8",
          "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
        },
      });
      if (res.ok) {
        const parsed = parseDouyinPostHtml(res.body, url);
        if (parsed) return parsed;
      }
    } catch {
      /* 继续走通用 meta 解析 */
    }
  }
  if (platform === "YouTube") {
    const id = youtubeId(url);
    const res = await deps.fetchText(url, { headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8" } });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const meta = metaFromHtml(res.body);
    const data = parseYouTubeInitialData(res.body);
    let author = meta.author;
    let views: number | undefined;
    if (data) {
      const player = data as Record<string, unknown>;
      const details = player.playerResponse as Record<string, unknown> | undefined;
      const vd = details?.videoDetails as Record<string, unknown> | undefined;
      if (vd) {
        author = author ?? String(vd.author ?? "");
        views = Number(vd.viewCount ?? 0) || undefined;
      }
    }
    const title = meta.title ?? `YouTube ${id}`;
    return {
      id,
      url,
      platform,
      kind: "video",
      title,
      text: meta.description,
      author: { name: author },
      images: meta.image ? [{ url: meta.image }] : id ? [{ url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }] : [],
      stats: views ? { views } : undefined,
      tags: meta.tags,
    };
  }
  if (platform === "TikTok") {
    try {
      const oembed = await fetchJson<Record<string, unknown>>(deps, `https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`);
      const thumb = typeof oembed.thumbnail_url === "string" ? oembed.thumbnail_url : undefined;
      return {
        url,
        platform,
        kind: "video",
        title: typeof oembed.title === "string" ? oembed.title.slice(0, 140) : undefined,
        text: typeof oembed.title === "string" ? oembed.title : undefined,
        author: { name: String(oembed.author_name ?? ""), profileUrl: typeof oembed.author_url === "string" ? oembed.author_url : undefined },
        images: thumb ? [{ url: thumb }] : [],
      };
    } catch {
      /* fall back to page meta */
    }
  }
  if (platform === "X") {
    const res = await deps.fetchText(`https://publish.twitter.com/oembed?url=${encodeURIComponent(url)}`, { headers: { Accept: "application/json" } });
    if (res.ok) {
      try {
        const j = JSON.parse(res.body) as Record<string, unknown>;
        const html = String(j.html ?? "");
        const text = decodeHtml(html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim());
        return {
          url,
          platform,
          kind: "images",
          title: text.slice(0, 120),
          text,
          author: { name: String(j.author_name ?? "") },
          images: [],
        };
      } catch {
        /* fall back */
      }
    }
  }
  const res = await deps.fetchText(url, { headers: { "Accept-Language": "zh-CN,zh;q=0.9,en;q=0.8", "User-Agent": "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15" } });
  if (!res.ok) throw new Error(`HTTP ${res.status} ${res.statusText}`.trim());
  const meta = metaFromHtml(res.body);
  const image = absoluteUrl(meta.image, url) ?? extractEmbeddedCover(res.body, url);
  const video = absoluteUrl(meta.video, url);
  const isImages = /xiaohongshu|xhslink/.test(url);
  const isDouyin = platform === "抖音";
  return {
    url,
    platform,
    kind: isDouyin ? (res.body.includes('"video"') || video ? "video" : "images") : isImages || !video ? "images" : "video",
    title: meta.title,
    text: meta.description,
    author: meta.author ? { name: meta.author } : undefined,
    images: image ? [{ url: image }] : [],
    videoUrl: video,
    tags: meta.tags,
  };
}
