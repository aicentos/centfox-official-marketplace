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

  it("falls back to safe defaults when fields are omitted or null across the payload", () => {
    const activity = parseProxyOverview({
      overview: {
        sessions: null,
        live: null,
        requests: null,
        inputTokens: null,
        cachedTokens: null,
        outputTokens: null,
        grossSavedTotal: null,
        netSavedTotal: null,
        foldsTotal: null,
        blocks: null,
        hitPct: null,
        costUsdTotal: null,
        savedUsdTotal: null,
        savedUsdGrossTotal: null,
        hasMoneyData: null,
        hasFoldData: null,
        byProtocol: [{ protocol: null, sessions: null, requests: 3, inputTokens: null, folds: null, hitPct: null, savedUsd: null }],
        recent: [{ id: null, requests: null, contextTokens: null, tokensSaved: null, foldCount: null, cacheHitPct: null, lastSeen: null }]
      },
      version: null,
      origin: null
    });

    expect(activity).toMatchObject({
      sessions: 0,
      live: 0,
      requests: 0,
      compressions: 0,
      blocks: 0,
      sentTokens: 0,
      cachedTokens: 0,
      outputTokens: 0,
      savedTokens: 0,
      netSavedTokens: 0,
      cacheHitPercent: 0,
      hasMoneyData: false,
      byProtocol: [{ protocol: "unknown", sessions: 0, requests: 3 }],
      recent: [{ id: "", live: false, requests: 0, contextTokens: 0, foldedTokens: 0, compressions: 0, lastSeen: "" }]
    });
    expect(activity.costUsd).toBeUndefined();
    expect(activity.savedUsd).toBeUndefined();
    expect(activity.version).toBeUndefined();
    expect(activity.origin).toBeUndefined();
  });

  it("accepts an overview that omits collections and counters entirely", () => {
    const activity = parseProxyOverview({ overview: {} });

    expect(activity).toMatchObject({
      sessions: 0,
      live: 0,
      requests: 0,
      sentTokens: 0,
      savedTokens: 0,
      compressions: 0,
      blocks: 0,
      byProtocol: [],
      recent: []
    });
  });

  it("throws a concise error naming the failing fields instead of a raw ZodError", () => {
    let caught: unknown;
    try {
      parseProxyOverview({
        overview: {
          sessions: "many",
          requests: 1,
          byProtocol: "none",
          recent: [{ id: "ok", requests: 1 }, null]
        }
      });
    } catch (error) {
      caught = error;
    }

    expect(caught).toBeInstanceOf(Error);
    const error = caught as Error;
    expect(error.name).toBe("Error");
    expect(error.message).toBe(
      "Invalid proxy overview: overview.sessions (expected number, received string), " +
        "overview.byProtocol (expected array, received string), " +
        "overview.recent.1 (expected object, received null)"
    );
    expect(error.message).not.toContain("ZodError");
    expect(error.message.length).toBeLessThanOrEqual(240);
  });

  it("rejects a payload that is not an overview object with a named field", () => {
    expect(() => parseProxyOverview(null)).toThrow(/^Invalid proxy overview: overview \(expected object, received null\)$/);
  });
});
