import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxySession } from "../../../domain/proxy-activity";
import { Icon } from "../../../shared/components/icon";
import { StatusDot } from "../../../shared/components/status-dot";
import { countKey } from "../../../shared/formatters/count-key";
import { formatTokenCount } from "../../../shared/formatters/token-count";
import { formatSeenAt } from "../../../shared/formatters/value-text";

/**
 * One conversation in the full dashboard: context window bar, how much was
 * folded away, and the traffic behind it.
 */
export function DashboardSessionRow({ session }: { session: ProxySession }): ReactElement {
  const { t } = useTranslation();
  const contextWindow = session.contextWindow;
  const used = contextWindow ? Math.min(1, session.contextTokens / contextWindow) : 0;
  const folded = contextWindow ? Math.min(1 - used, session.foldedTokens / contextWindow) : 0;
  const saved = session.netSavedTokens ?? session.grossSavedTokens ?? session.foldedTokens;
  const contextText = contextWindow
    ? t("dashboard.session.context", { used: formatTokenCount(session.contextTokens), window: formatTokenCount(contextWindow) })
    : t("dashboard.session.contextNoWindow", { used: formatTokenCount(session.contextTokens) });
  return (
    <li className="rounded-lg px-3 py-3 transition-colors hover:bg-[var(--bc-wash)]">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {session.live ? <StatusDot tone="good" /> : null}
            <p className="min-w-0 truncate text-[13px] font-medium text-foreground">
              {session.title ?? t("dashboard.sessions.untitled")}
            </p>
          </div>
          <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-muted-foreground">
            {session.model ? <span className="text-muted-foreground">{session.model}</span> : null}
            {session.protocol ? <><span aria-hidden="true">·</span><span>{session.protocol}</span></> : null}
            {session.upstreamOrigin ? <><span aria-hidden="true">·</span><span className="truncate">{session.upstreamOrigin}</span></> : null}
            <span aria-hidden="true">·</span>
            <Icon name="clock" className="size-3" />
            <span>{formatSeenAt(session.lastSeen)}</span>
          </p>
        </div>
        <div className="shrink-0 text-right">
          <p className="text-[14px] font-semibold text-primary tabular-nums">+{formatTokenCount(saved)}</p>
          <p className="mt-0.5 text-[11px] text-muted-foreground">{t("dashboard.session.savedLabel")}</p>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <div className="flex h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[var(--bc-well)]" aria-hidden="true">
          <span className="bg-primary" style={{ width: `${used * 100}%` }} />
          <span className="bc-stripes" style={{ width: `${folded * 100}%` }} />
        </div>
        <span className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{contextText}</span>
      </div>
      <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
        <span className="inline-flex items-center gap-1">
          <Icon name="compress" className="size-3" />
          {t(countKey("dashboard.session.folds", session.compressions), { count: session.compressions })}
        </span>
        <span>{t(countKey("dashboard.session.requests", session.requests), { count: session.requests })}</span>
        {session.cacheHitPercent !== undefined ? <span>{t("dashboard.session.cacheHit", { pct: session.cacheHitPercent })}</span> : null}
        {session.foldedTokens > 0 ? <span>{t("activity.session.folded", { count: formatTokenCount(session.foldedTokens) })}</span> : null}
      </p>
    </li>
  );
}
