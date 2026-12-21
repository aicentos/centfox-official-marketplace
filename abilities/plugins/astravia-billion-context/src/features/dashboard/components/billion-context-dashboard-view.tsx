import { useTranslation } from "@astravia-org/plugin-sdk";
import { useEffect, type ReactElement } from "react";
import type { BillionContext } from "../../../billion-context";
import { useProxyActivity } from "../../activity/hooks/use-proxy-activity";
import { Button } from "../../../shared/components/button";
import { Icon } from "../../../shared/components/icon";
import { useServiceStatus } from "../../service/hooks/use-service-status";
import { DashboardSessionList } from "./dashboard-session-list";
import { DashboardStats } from "./dashboard-stats";
import { DashboardSummary } from "./dashboard-summary";
import { ProtocolBreakdown } from "./protocol-breakdown";

/**
 * The plugin's full panel: everything the proxy reports, laid out in the same
 * design system as the overview page. Opened from the overview's activity
 * section, so it has no permanent sidebar entry.
 */
export function BillionContextDashboardView({ billionContext }: { billionContext: BillionContext }): ReactElement {
  const { t } = useTranslation();
  const service = useServiceStatus(billionContext);
  const serviceReady = service.status?.phase === "ready";
  const { activity, error, refresh } = useProxyActivity(billionContext, serviceReady);

  useEffect(() => {
    billionContext.setWorkspaceHeader({ title: "%dashboard.label%" });
    return () => billionContext.setWorkspaceHeader(null);
  }, [billionContext]);

  return (
    <div className="bc-root h-full overflow-y-auto bg-background">
      <div className="mx-auto max-w-5xl space-y-6 px-6 py-8">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex min-w-0 items-start gap-3">
            <Button
              variant="icon"
              icon="back"
              title={t("dashboard.back")}
              aria-label={t("dashboard.back")}
              onClick={() => billionContext.openWorkspace()}
            />
            <div className="min-w-0">
              <h1 className="text-[15px] font-semibold tracking-tight text-foreground">{t("dashboard.title")}</h1>
              <p className="mt-1 max-w-2xl text-[12px] leading-relaxed text-muted-foreground">{t("dashboard.subtitle")}</p>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {activity ? (
              <span className="hidden items-center gap-1.5 text-[11px] text-muted-foreground tabular-nums sm:inline-flex">
                <Icon name="clock" className="size-3.5" />
                {activity.updatedAt ? new Date(activity.updatedAt).toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit", second: "2-digit" }) : ""}
              </span>
            ) : null}
            <Button
              variant="icon"
              icon="refresh"
              title={t("dashboard.refresh")}
              aria-label={t("dashboard.refresh")}
              disabled={!serviceReady}
              onClick={refresh}
            />
          </div>
        </header>

        {serviceReady ? null : (
          <div className="bc-inset flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <p className="text-[12px] leading-relaxed text-muted-foreground">{t("dashboard.stopped")}</p>
            <Button variant="primary" icon="play" disabled={service.busy} onClick={() => void service.run("error.start", () => billionContext.startService())}>
              {t("dashboard.start")}
            </Button>
          </div>
        )}
        {error ? <p className="text-[12px] leading-relaxed text-destructive" role="alert">{t("dashboard.loadFailed", { details: error })}</p> : null}

        {activity ? (
          <>
            <DashboardSummary activity={activity} />
            <DashboardStats activity={activity} />
            {activity.byProtocol.length > 0 ? (
              <div className="grid grid-cols-1 items-start gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                <ProtocolBreakdown protocols={activity.byProtocol} />
                <section className="bc-panel flex flex-col justify-between gap-4 p-5" aria-label={t("dashboard.hero.eyebrow")}>
                  <div className="flex items-center gap-2">
                    <Icon name="server" className="size-4 text-muted-foreground" />
                    <h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.service.title")}</h2>
                  </div>
                  <dl className="grid grid-cols-2 gap-2">
                    <div className="bc-inset px-3 py-2.5">
                      <dt className="text-[11px] text-muted-foreground">{t("dashboard.service.version")}</dt>
                      <dd className="mt-1 truncate text-[12px] font-medium text-foreground tabular-nums">
                        {activity.version ?? service.status?.version?.replace(/\+.*$/u, "") ?? "—"}
                      </dd>
                    </div>
                    <div className="bc-inset px-3 py-2.5">
                      <dt className="text-[11px] text-muted-foreground">{t("dashboard.service.origin")}</dt>
                      <dd className="mt-1 truncate text-[12px] font-medium text-foreground tabular-nums">{activity.origin ?? "—"}</dd>
                    </div>
                  </dl>
                </section>
              </div>
            ) : null}
            <DashboardSessionList sessions={activity.recent} total={activity.sessions} />
          </>
        ) : serviceReady ? (
          <p className="bc-inset px-4 py-3 text-[12px] leading-relaxed text-muted-foreground">{t("dashboard.loading")}</p>
        ) : null}
      </div>
    </div>
  );
}
