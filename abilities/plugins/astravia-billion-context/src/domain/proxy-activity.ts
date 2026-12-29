import { z } from "zod";

/** The proxy's own dashboard data. Root-relative on the service; answers JSON. */
export const PROXY_OVERVIEW_PATH = "/__bili/overview";

const nullableNumber = z.number().nullable().optional();
const nullableString = z.string().nullable().optional();
const nullableBoolean = z.boolean().nullable().optional();

const sessionSchema = z.object({
  id: nullableString,
  title: nullableString,
  model: nullableString,
  protocol: nullableString,
  upstreamOrigin: nullableString,
  live: nullableBoolean,
  requests: nullableNumber,
  contextTokens: nullableNumber,
  contextWindow: nullableNumber,
  tokensSaved: nullableNumber,
  foldCount: nullableNumber,
  inputTokens: nullableNumber,
  cachedTokens: nullableNumber,
  outputTokens: nullableNumber,
  cacheHitPct: nullableNumber,
  blocks: nullableNumber,
  grossSaved: nullableNumber,
  netSaved: nullableNumber,
  lastSeen: nullableString
});

const protocolSchema = z.object({
  protocol: nullableString,
  sessions: nullableNumber,
  requests: nullableNumber,
  inputTokens: nullableNumber,
  cachedTokens: nullableNumber,
  savedNet: nullableNumber,
  folds: nullableNumber,
  hitPct: nullableNumber,
  savedUsd: nullableNumber
});

const overviewSchema = z.object({
  overview: z.object({
    sessions: nullableNumber,
    live: nullableNumber,
    requests: nullableNumber,
    inputTokens: nullableNumber,
    cachedTokens: nullableNumber,
    outputTokens: nullableNumber,
    grossSavedTotal: nullableNumber,
    netSavedTotal: nullableNumber,
    foldsTotal: nullableNumber,
    blocks: nullableNumber,
    hitPct: nullableNumber,
    costUsdTotal: nullableNumber,
    savedUsdTotal: nullableNumber,
    savedUsdGrossTotal: nullableNumber,
    hasMoneyData: nullableBoolean,
    hasFoldData: nullableBoolean,
    byProtocol: z.array(protocolSchema).nullable().optional(),
    recent: z.array(sessionSchema).nullable().optional()
  }),
  version: nullableString,
  origin: nullableString
});

const OVERVIEW_ERROR_ISSUE_LIMIT = 3;

/** Names the fields that failed validation instead of exposing a raw ZodError. */
function formatOverviewError(error: z.ZodError): string {
  const details = error.issues.slice(0, OVERVIEW_ERROR_ISSUE_LIMIT).map((issue) => {
    const field = issue.path.length ? issue.path.join(".") : "overview";
    const reason = issue.message.replace(/^Invalid input:\s*/i, "");
    return `${field} (${reason})`;
  });
  const remaining = error.issues.length - details.length;
  const more = remaining > 0 ? `, +${remaining} more` : "";
  return `Invalid proxy overview: ${details.join(", ")}${more}`;
}

export type ProxySession = {
  id: string;
  /** The proxy's own label: the host's title, or the opening words of the conversation. */
  title?: string;
  model?: string;
  protocol?: string;
  upstreamOrigin?: string;
  live: boolean;
  requests: number;
  /** Tokens the model received on the latest request. */
  contextTokens: number;
  contextWindow?: number;
  /** Original tokens currently folded into summaries, so no longer sent. */
  foldedTokens: number;
  compressions: number;
  inputTokens?: number;
  cachedTokens?: number;
  outputTokens?: number;
  cacheHitPercent?: number;
  /** Gross tokens saved before summary costs, when the proxy reports it. */
  grossSavedTokens?: number;
  netSavedTokens?: number;
  lastSeen: string;
};

export type ProxyProtocol = {
  protocol: string;
  sessions: number;
  requests: number;
  sentTokens?: number;
  cachedTokens?: number;
  savedNetTokens?: number;
  compressions?: number;
  cacheHitPercent?: number;
  savedUsd?: number;
};

export type ProxyActivity = {
  /** Local clock time of the read that produced this snapshot. */
  updatedAt: number;
  sessions: number;
  live: number;
  requests: number;
  compressions: number;
  blocks: number;
  /** Input tokens sent to providers across all sessions. */
  sentTokens: number;
  cachedTokens: number;
  outputTokens: number;
  /** Input tokens that later requests did not carry because earlier turns were folded. */
  savedTokens: number;
  netSavedTokens: number;
  cacheHitPercent: number;
  costUsd?: number;
  savedUsd?: number;
  hasMoneyData: boolean;
  version?: string;
  origin?: string;
  byProtocol: ProxyProtocol[];
  recent: ProxySession[];
};

export function parseProxyOverview(body: unknown): ProxyActivity {
  const parsed = overviewSchema.safeParse(body);
  if (!parsed.success) throw new Error(formatOverviewError(parsed.error));

  const { overview } = parsed.data;
  const version = parsed.data.version ?? undefined;
  const origin = parsed.data.origin ?? undefined;

  return {
    updatedAt: Date.now(),
    sessions: overview.sessions ?? 0,
    live: overview.live ?? overview.sessions ?? 0,
    requests: overview.requests ?? 0,
    compressions: overview.foldsTotal ?? 0,
    blocks: overview.blocks ?? overview.foldsTotal ?? 0,
    sentTokens: overview.inputTokens ?? 0,
    cachedTokens: overview.cachedTokens ?? 0,
    outputTokens: overview.outputTokens ?? 0,
    savedTokens: overview.grossSavedTotal ?? 0,
    netSavedTokens: overview.netSavedTotal ?? overview.grossSavedTotal ?? 0,
    cacheHitPercent: overview.hitPct ?? 0,
    ...(overview.costUsdTotal != null ? { costUsd: overview.costUsdTotal } : {}),
    ...(overview.savedUsdTotal != null ? { savedUsd: overview.savedUsdTotal } : {}),
    hasMoneyData: overview.hasMoneyData ?? false,
    ...(version ? { version } : {}),
    ...(origin ? { origin } : {}),
    byProtocol: (overview.byProtocol ?? []).map((protocol) => ({
      protocol: protocol.protocol ?? "unknown",
      sessions: protocol.sessions ?? 0,
      requests: protocol.requests ?? 0,
      ...(protocol.inputTokens != null ? { sentTokens: protocol.inputTokens } : {}),
      ...(protocol.cachedTokens != null ? { cachedTokens: protocol.cachedTokens } : {}),
      ...(protocol.savedNet != null ? { savedNetTokens: protocol.savedNet } : {}),
      ...(protocol.folds != null ? { compressions: protocol.folds } : {}),
      ...(protocol.hitPct != null ? { cacheHitPercent: protocol.hitPct } : {}),
      ...(protocol.savedUsd != null ? { savedUsd: protocol.savedUsd } : {})
    })),
    recent: (overview.recent ?? []).map((session) => ({
      id: session.id ?? "",
      ...(session.title ? { title: session.title } : {}),
      ...(session.model ? { model: session.model } : {}),
      ...(session.protocol ? { protocol: session.protocol } : {}),
      ...(session.upstreamOrigin ? { upstreamOrigin: session.upstreamOrigin } : {}),
      live: session.live ?? false,
      requests: session.requests ?? 0,
      contextTokens: session.contextTokens ?? 0,
      ...(session.contextWindow != null ? { contextWindow: session.contextWindow } : {}),
      foldedTokens: session.tokensSaved ?? 0,
      compressions: session.foldCount ?? 0,
      ...(session.inputTokens != null ? { inputTokens: session.inputTokens } : {}),
      ...(session.cachedTokens != null ? { cachedTokens: session.cachedTokens } : {}),
      ...(session.outputTokens != null ? { outputTokens: session.outputTokens } : {}),
      ...(session.cacheHitPct != null ? { cacheHitPercent: session.cacheHitPct } : {}),
      ...(session.grossSaved != null ? { grossSavedTokens: session.grossSaved } : {}),
      ...(session.netSaved != null ? { netSavedTokens: session.netSaved } : {}),
      lastSeen: session.lastSeen ?? ""
    }))
  };
}
