import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxyProtocol } from "../../../domain/proxy-activity";
import { Icon } from "../../../shared/components/icon";
import { formatTokenCount } from "../../../shared/formatters/token-count";

/** Where the traffic went, grouped by the API protocol the proxy spoke. */
export function ProtocolBreakdown({ protocols }: { protocols: readonly ProxyProtocol[] }): ReactElement | null {
  const { t } = useTranslation();
  if (protocols.length === 0) return null;
  const totalRequests = protocols.reduce((sum, protocol) => sum + protocol.requests, 0) || 1;
  return (
    <section className="bc-panel p-5" aria-label={t("dashboard.protocol.title")}>
      <div className="flex items-center gap-2">
        <Icon name="protocol" className="size-4 text-muted-foreground" />
        <h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.protocol.title")}</h2>
      </div>
      <ul className="mt-4 space-y-4">
        {protocols.map((protocol) => {
          const share = Math.max(0, Math.min(1, protocol.requests / totalRequests));
          return (
            <li key={protocol.protocol}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                <span className="text-[13px] font-medium text-foreground">{protocol.protocol}</span>
                <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground tabular-nums">
                  <span>{t("dashboard.protocol.sessions", { count: protocol.sessions })}</span>
                  <span>{t("dashboard.protocol.requests", { count: protocol.requests })}</span>
                  {protocol.savedNetTokens !== undefined ? (
                    <span className="text-foreground">{t("dashboard.protocol.saved", { tokens: formatTokenCount(protocol.savedNetTokens) })}</span>
                  ) : null}
                  {protocol.cacheHitPercent !== undefined ? (
                    <span>{t("dashboard.protocol.hit", { pct: protocol.cacheHitPercent })}</span>
                  ) : null}
                </span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[var(--bc-well)]" aria-hidden="true">
                <span className="block h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
