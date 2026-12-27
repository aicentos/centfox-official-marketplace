import { describe, expect, it } from "vitest";
import { parseProxyOverview } from "../src/domain/proxy-activity";

describe("parseProxyOverview", () => {
  it("accepts the optional counters the service omits or sends as null", () => {
    const activity = parseProxyOverview({
      overview: {
        sessions: 2,
        live: 1,
        requests: 8,
        inputTokens: 0,
        cachedTokens: 0,
        outputTokens: 0,
        grossSavedTotal: 0,
        foldsTotal: 0,
        hitPct: null,
        byProtocol: [{ protocol: "openai", sessions: 2, requests: 8, inputTokens: 0, cachedTokens: 0, savedNet: 0, folds: 0, hitPct: null }],
        recent: [
          { id: "s1", requests: 8, tokensSaved: 120, cacheHitPct: null, lastSeen: "2026-12-22T00:00:00.000Z" },
          { id: "s2", requests: 0, contextTokens: 0, tokensSaved: 0, cacheHitPct: 0, lastSeen: "2026-12-22T00:00:00.000Z" }
        ]
      }
    });

    expect(activity.cacheHitPercent).toBe(0);
    expect(activity.byProtocol[0].cacheHitPercent).toBeUndefined();
    expect(activity.recent[0].contextTokens).toBe(0);
    expect(activity.recent[0].cacheHitPercent).toBeUndefined();
    expect(activity.recent[1].cacheHitPercent).toBe(0);
  });
});
