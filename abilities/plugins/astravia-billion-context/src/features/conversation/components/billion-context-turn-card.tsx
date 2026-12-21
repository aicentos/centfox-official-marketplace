import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { BillionContext } from "../../../billion-context";
import { countSwitchedOn } from "../../../domain/provider-routing";
import { Button } from "../../../shared/components/button";
import { Icon } from "../../../shared/components/icon";
import { StatusDot } from "../../../shared/components/status-dot";
import { countKey } from "../../../shared/formatters/count-key";
import { formatTokenCount } from "../../../shared/formatters/token-count";
import { useProxyActivity } from "../../activity/hooks/use-proxy-activity";
import { useGatewayProviders } from "../../providers/hooks/use-gateway-providers";
import { useServiceStatus } from "../../service/hooks/use-service-status";

/**
 * The conversation's compression summary. It sits under the messages and fills
 * the conversation column: a status header opens the workspace, four compact
 * tiles put the net savings first, then compression count, cache hit and
 * requests. The proxy's own ACP markers still arrive in the middle of the
 * conversation (compress / decompress / search / status), matching upstream;
 * this card is the at-a-glance summary that stays after the turn finishes.
 */
export function BillionContextTurnCard({ billionContext }: { billionContext: BillionContext }): ReactElement | null {
  const { t } = useTranslation();
  const { status } = useServiceStatus(billionContext);
  const { providers } = useGatewayProviders(billionContext);
  const ready = status?.phase === "ready";
  const switchedOn = countSwitchedOn(providers ?? []);
  const { activity } = useProxyActivity(billionContext, ready && switchedOn > 0);
  if (!ready || switchedOn === 0) return null;

  const folds = activity?.compressions ?? 0;
  const requests = activity?.requests ?? 0;
  const hasTraffic = activity !== undefined && (requests > 0 || folds > 0);
  const netSaved = activity?.netSavedTokens ?? 0;
  const grossSaved = activity?.savedTokens ?? 0;
  const cacheHit = Math.max(0, Math.min(100, activity?.cacheHitPercent ?? 0));
  const sessions = activity?.sessions ?? 0;

  return (
    <div className="bc-root bc-turn-root w-full pb-4 pt-1">
      <section className="bc-turn-panel" aria-label="Billion Context">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <span className="bc-turn-mark">
              <Icon name="compress" className="size-[18px]" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[14px] font-semibold leading-none text-foreground">Billion Context</span>
                <span className="bc-turn-pill inline-flex items-center gap-1 rounded-full bg-emerald-500/12 px-2 py-1 text-[11px] font-medium leading-none text-emerald-600 dark:text-emerald-400">
                  <StatusDot tone="good" />
                  {t("turnCard.status")}
                </span>
              </div>
              <p className="mt-1.5 truncate text-[12px] leading-tight text-muted-foreground">
                {t(countKey("turnCard.activeProviders", switchedOn), { count: switchedOn })}
              </p>
            </div>
          </div>
          <Button variant="secondary" icon="dashboard" onClick={() => billionContext.openWorkspace()}>
            {t("turnCard.open")}
          </Button>
        </div>

        {hasTraffic ? (
          <div className="bc-turn-metrics mt-3">
            <div className="bc-turn-tile bc-turn-tile-primary">
              <div className="bc-turn-tile-head">
                <span className="bc-turn-tile-icon text-primary"><Icon name="saved" className="size-3.5" /></span>
                <span className="bc-turn-tile-label">{t("turnCard.netLabel")}</span>
              </div>
              <p className="bc-turn-tile-value text-primary">
                {formatTokenCount(netSaved)}
                <span className="bc-turn-tile-unit">Token</span>
              </p>
              <p className="bc-turn-tile-sub">{t("turnCard.gross", { tokens: formatTokenCount(grossSaved) })}</p>
            </div>

            <div className="bc-turn-tile">
              <div className="bc-turn-tile-head">
                <span className="bc-turn-tile-icon"><Icon name="compressions" className="size-3.5" /></span>
                <span className="bc-turn-tile-label">{t("turnCard.foldsLabel")}</span>
              </div>
              <p className="bc-turn-tile-value">{folds}</p>
              <p className="bc-turn-tile-sub">{t("turnCard.foldsHint")}</p>
            </div>

            <div className="bc-turn-tile">
              <div className="bc-turn-tile-head">
                <span className="bc-turn-tile-icon"><Icon name="cache" className="size-3.5" /></span>
                <span className="bc-turn-tile-label">{t("turnCard.cacheLabel")}</span>
              </div>
              <p className="bc-turn-tile-value">{Math.round(cacheHit)}%</p>
              <span className="bc-turn-meter" aria-hidden="true">
                <span style={{ width: `${cacheHit}%` }} />
              </span>
              <p className="bc-turn-tile-sub">{t("turnCard.cacheHint")}</p>
            </div>

            <div className="bc-turn-tile">
              <div className="bc-turn-tile-head">
                <span className="bc-turn-tile-icon"><Icon name="requests" className="size-3.5" /></span>
                <span className="bc-turn-tile-label">{t("turnCard.requestsLabel")}</span>
              </div>
              <p className="bc-turn-tile-value">{requests}</p>
              <p className="bc-turn-tile-sub">
                {t(countKey("turnCard.sessions", sessions), { count: sessions })}
              </p>
            </div>
          </div>
        ) : (
          <div className="bc-turn-idle mt-3">
            <span className="bc-turn-idle-icon"><Icon name="compress" className="size-4" /></span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-medium text-foreground">{t("turnCard.idle")}</p>
              <p className="mt-0.5 text-[11.5px] text-muted-foreground">{t("turnCard.idleHint")}</p>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}
