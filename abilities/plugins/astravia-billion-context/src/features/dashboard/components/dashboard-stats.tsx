import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxyActivity } from "../../../domain/proxy-activity";
import { Icon, type IconName } from "../../../shared/components/icon";
import { formatTokenCount } from "../../../shared/formatters/token-count";
import { formatUsd } from "../../../shared/formatters/value-text";

type Stat = { key: string; icon: IconName; value: string; hint?: string };

/** The neutral running totals below the savings block. */
export function DashboardStats({ activity }: { activity: ProxyActivity }): ReactElement {
  const { t } = useTranslation();
  const stats: Stat[] = [
    { key: "sessions", icon: "sessions", value: String(activity.sessions), hint: t("dashboard.stat.live", { count: activity.live }) },
    { key: "requests", icon: "requests", value: String(activity.requests) },
    { key: "input", icon: "sent", value: formatTokenCount(activity.sentTokens) },
    { key: "cached", icon: "cache", value: formatTokenCount(activity.cachedTokens) },
    { key: "output", icon: "document", value: formatTokenCount(activity.outputTokens) },
    { key: "hit", icon: "graph", value: `${activity.cacheHitPercent}%` }
  ];
  if (activity.hasMoneyData && activity.costUsd !== undefined) {
    stats.push({ key: "cost", icon: "money", value: formatUsd(activity.costUsd) });
  }
  if (activity.hasMoneyData && activity.savedUsd !== undefined) {
    stats.push({ key: "savedUsd", icon: "money", value: formatUsd(activity.savedUsd) });
  }
  return (
    <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
      {stats.map((stat) => (
        <div key={stat.key} className="bc-tile px-3.5 py-3">
          <dt className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
            <Icon name={stat.icon} className="size-3.5" />
            {t(`dashboard.stat.${stat.key}`)}
          </dt>
          <dd className="mt-1.5 flex items-baseline gap-2">
            <span className="text-[20px] font-semibold leading-none text-foreground tabular-nums">{stat.value}</span>
            {stat.hint ? <span className="text-[11px] text-muted-foreground">{stat.hint}</span> : null}
          </dd>
        </div>
      ))}
    </dl>
  );
}
