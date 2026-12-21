import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxyActivity } from "../../../domain/proxy-activity";
import { Icon } from "../../../shared/components/icon";
import { formatTokenCount } from "../../../shared/formatters/token-count";

/**
 * The page's one focal block: how many tokens compression has saved in total,
 * with the numbers that put it in perspective beside it.
 */
export function DashboardSummary({ activity }: { activity: ProxyActivity }): ReactElement {
  const { t } = useTranslation();
  const average = activity.compressions > 0 ? Math.round(activity.savedTokens / activity.compressions) : 0;
  const facts = [
    { key: "net", value: `${formatTokenCount(activity.netSavedTokens)} Token` },
    { key: "folds", value: String(activity.compressions) },
    { key: "average", value: `${formatTokenCount(average)} Token` }
  ];
  return (
    <section className="bc-panel p-5" aria-label={t("dashboard.hero.eyebrow")}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-muted-foreground">
            <Icon name="saved" className="size-3.5 text-primary" />
            {t("dashboard.hero.eyebrow")}
          </p>
          <p className="mt-2 flex items-baseline gap-2">
            <span className="text-[34px] font-semibold leading-none tracking-tight text-primary tabular-nums">
              {formatTokenCount(activity.savedTokens)}
            </span>
            <span className="text-[13px] font-medium text-muted-foreground">Token</span>
          </p>
          <p className="mt-2 text-[12px] leading-relaxed text-muted-foreground">{t("dashboard.hero.saved")}</p>
        </div>
        <dl className="grid grid-cols-3 gap-2 sm:w-[430px]">
          {facts.map((fact) => (
            <div key={fact.key} className="bc-inset px-2.5 py-2.5">
              <dt className="text-[11px] text-muted-foreground">{t(`dashboard.hero.${fact.key}`)}</dt>
              <dd className="mt-1 truncate text-[12px] font-semibold text-foreground tabular-nums">{fact.value}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}
