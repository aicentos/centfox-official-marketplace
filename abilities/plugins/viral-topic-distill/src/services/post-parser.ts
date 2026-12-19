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
  const image = absoluteUrl(meta.image, url);
  const video = absoluteUrl(meta.video, url);
  const isImages = /xiaohongshu|xhslink/.test(url);
  return {
    url,
    platform,
    kind: isImages || !video ? "images" : "video",
    title: meta.title,
    text: meta.description,
    author: meta.author ? { name: meta.author } : undefined,
    images: image ? [{ url: image }] : [],
    videoUrl: video,
    tags: meta.tags,
  };
}
