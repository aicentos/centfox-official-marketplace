import { describe, expect, it } from "vitest";
import { collectRun, friendlyNetworkError, parseBilibiliHtmlSearch, parseBingPlatformResults } from "../features/workbench/services/collectors";
import type { CollectInput } from "../domain/types";
import { createFakeDeps } from "./fake-deps";
import { extractTopicKeywords, inferCollectForm } from "../tools/pipeline-tool";

function emptyForm(patch: Partial<CollectInput> = {}): CollectInput {
  return { keywords: "", channel: "", reddit: "", tiktokRange: "", deep: false, xAccounts: "", xhsKeywords: "", douyinKeywords: "", wechatKeywords: "", ...patch };
}

const XHS_BING = `<html><body><ol><li class="b_algo"><h2><a href="https://www.xiaohongshu.com/explore/64abc123def">兵马俑历史必看攻略 - 小红书</a></h2><p>真实笔记摘要</p></li></ol></body></html>`;
const DY_BING = `<html><body><ol><li class="b_algo"><h2><a href="https://www.douyin.com/video/7400000000000000001">一分钟看懂兵马俑 - 抖音</a></h2><p>视频摘要</p></li></ol></body></html>`;

function response(body: string, status = 200) {
  return { ok: status < 400, status, statusText: status === 200 ? "OK" : "Error", headers: {}, body };
}

describe("collector reliability", () => {
  it("extracts a short topic keyword from a full one-sentence request", () => {
    expect(extractTopicKeywords("我需要做一个讲解兵马俑历史的视频，请你搜集素材开始选题完成流水线")).toBe("兵马俑历史");
    expect(extractTopicKeywords("做一条 AI 视频教程的小红书图文和复刻视频")).toBe("AI 视频教程");
    expect(extractTopicKeywords("做一个咖啡拉花教程的抖音视频")).toBe("咖啡拉花教程");
    const form = inferCollectForm("我需要做一个讲解兵马俑历史的视频，请你搜集素材开始选题完成流水线");
    expect(form.keywords).toBe("兵马俑历史");
    expect(form.xhsKeywords).toBe("兵马俑历史");
    expect(form.douyinKeywords).toBe("兵马俑历史");
    expect(form.wechatKeywords).toBe("兵马俑历史");
    expect(form.channel).toBe("@history");
    expect(form.reddit).toContain("AskHistorians");
    expect(form.xAccounts.length).toBeGreaterThan(0);
    expect(form.tiktokRange.length).toBeGreaterThan(0);
    expect(form.deep).toBe(true);
  });

  it("maps raw host network errors to an actionable VPN/proxy hint", () => {
    const message = friendlyNetworkError("Error invoking remote method 'astravia:plugins:network.request': Error: connect ECONNREFUSED");
    expect(message).toContain("网络连接失败");
    expect(message).toContain("VPN");
    expect(friendlyNetworkError("B 站搜索没有返回视频")).toBe("B 站搜索没有返回视频");
  });

  it("parses Bing fallback results for 小红书 and 抖音", () => {
    const xhs = parseBingPlatformResults(XHS_BING, "xhs", "兵马俑");
    expect(xhs).toHaveLength(1);
    expect(xhs[0]?.id).toBe("64abc123def");
    expect(xhs[0]?.url).toBe("https://www.xiaohongshu.com/explore/64abc123def");
    expect(xhs[0]?.title).toBe("兵马俑历史必看攻略");
    const dy = parseBingPlatformResults(DY_BING, "dy", "兵马俑");
    expect(dy[0]?.id).toBe("7400000000000000001");
    expect(dy[0]?.url).toBe("https://www.douyin.com/video/7400000000000000001");
  });

  it("parses Bilibili HTML search results when the API is risk-controlled", () => {
    const html = `<html><body><script>window.__INITIAL_STATE__=${JSON.stringify({ search: { data: [{ bvid: "BV1xx411c7mD", title: "兵马俑<em>历史</em>讲解", author: "博物馆", stat: { view: 12345 } }] } })};</script></body></html>`;
    const items = parseBilibiliHtmlSearch(html, "兵马俑历史");
    expect(items[0]?.id).toBe("BV1xx411c7mD");
    expect(items[0]?.title).toBe("兵马俑历史讲解");
    const raw = `<a href="https://www.bilibili.com/video/BV1yy411c7mE" title="另一个兵马俑视频">x</a><script>{"bvid":"BV1yy411c7mE","title":"另一个兵马俑视频"}</script>`;
    expect(parseBilibiliHtmlSearch(raw, "兵马俑")[0]?.id).toBe("BV1yy411c7mE");
  });

  it("falls back to Bing for 小红书 and 抖音 when direct search pages are blocked", async () => {
    const fake = createFakeDeps({
      fetch: (url) => {
        if (url.includes("xiaohongshu.com/search_result")) return response("login required", 403);
        if (url.includes("douyin.com/search/")) return response("", 500);
        if (url.includes("bing.com/search") && url.includes("xiaohongshu")) return response(XHS_BING);
        if (url.includes("bing.com/search") && url.includes("douyin")) return response(DY_BING);
        return response("", 404);
      },
    });
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ xhsKeywords: "兵马俑", douyinKeywords: "兵马俑" }));
    expect(data.xhs).toHaveLength(1);
    expect(data.xhs[0]?.title).toContain("兵马俑");
    expect(data.dy).toHaveLength(1);
    expect(data.dy[0]?.title).toBe("一分钟看懂兵马俑");
    expect(data.runs.every((run) => run.ok)).toBe(true);
  });

  it("sends a buvid cookie and uses HTML fallback when Bilibili returns 412", async () => {
    let cookieHeader = "";
    const html = `<html><body><script>window.__INITIAL_STATE__=${JSON.stringify({ search: { data: [{ bvid: "BV1xx411c7mD", title: "兵马俑历史讲解", author: "博物馆" }] } })};</script></body></html>`;
    const fake = createFakeDeps({
      fetch: (url, init) => {
        if (url.includes("finger/spi")) return response(JSON.stringify({ code: 0, data: { b_3: "buvid-test", b_4: "buvid4-test" } }));
        if (url.includes("api.bilibili.com/x/web-interface/search/type")) {
          cookieHeader = String((init?.headers as Record<string, string> | undefined)?.Cookie ?? "");
          return response("blocked", 412);
        }
        if (url.includes("search.bilibili.com/all")) return response(html);
        if (url.includes("youtube.com/results")) return response("", 200);
        if (url.includes("tiktok.com")) return response("", 404);
        return response("", 404);
      },
    });
    fake.deps.browserText = async () => "";
    const data = await collectRun(fake.deps, emptyForm({ keywords: "兵马俑历史" }));
    expect(cookieHeader).toContain("buvid3=buvid-test");
    expect(data.bili[0]?.id).toBe("BV1xx411c7mD");
    expect(data.bili[0]?.title).toBe("兵马俑历史讲解");
    expect(data.runs.find((run) => run.label.includes("B 站"))?.ok).toBe(true);
  });
});
