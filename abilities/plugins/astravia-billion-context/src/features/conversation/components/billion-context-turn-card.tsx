import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { BillionContext } from "../../../billion-context";
import { countSwitchedOn } from "../../../domain/provider-routing";
import { Button } from "../../../shared/components/button";
import { Icon } from "../../../shared/components/icon";
import { countKey } from "../../../shared/formatters/count-key";
import { formatTokenCount } from "../../../shared/formatters/token-count";
import { useProxyActivity } from "../../activity/hooks/use-proxy-activity";
import { useGatewayProviders } from "../../providers/hooks/use-gateway-providers";
import { useServiceStatus } from "../../service/hooks/use-service-status";

/**
 * The conversation's compact compression strip. It replaces the raw ACP marker text
 * (disabled in the proxy config via `compress.visibilityMarkers: false`) with a
 * single card that says what compression has saved and opens the full page.
 * It stays out of the way whenever compression is not active.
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
  const detail = activity && folds > 0
    ? `${t("turnCard.saved", { tokens: formatTokenCount(activity.savedTokens) })} · ${t(countKey("turnCard.folds", folds), { count: folds })}`
    : t("turnCard.idle");
  return (
    <div className="bc-root px-4 pb-3 pt-1">
      <div className="bc-panel mx-auto flex max-w-3xl items-center gap-3 px-3 py-2.5">
        <span className="bc-inset flex size-8 shrink-0 items-center justify-center text-primary">
          <Icon name="compress" className="size-4" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[12px] font-medium text-foreground">Billion Context</p>
          <p className="truncate text-[11px] tabular-nums text-muted-foreground">{detail}</p>
        </div>
        <Button variant="ghost" icon="arrowRight" onClick={() => billionContext.openWorkspace()}>
          {t("turnCard.open")}
        </Button>
      </div>
    </div>
  );
}
