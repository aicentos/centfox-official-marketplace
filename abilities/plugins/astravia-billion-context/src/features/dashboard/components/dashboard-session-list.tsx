import { useTranslation } from "@astravia-org/plugin-sdk";
import { type ReactElement } from "react";
import type { ProxySession } from "../../../domain/proxy-activity";
import { Icon } from "../../../shared/components/icon";
import { DashboardSessionRow } from "./dashboard-session-row";

/** Every conversation the proxy knows about, most active first. */
export function DashboardSessionList({ sessions, total }: { sessions: readonly ProxySession[]; total: number }): ReactElement {
  const { t } = useTranslation();
  return (
    <section className="bc-panel overflow-hidden" aria-label={t("dashboard.sessions.title")}>
      <div className="flex items-center justify-between gap-4 px-4 py-3.5">
        <div className="flex items-center gap-2">
          <Icon name="sessions" className="size-4 text-muted-foreground" />
          <h2 className="text-[13px] font-semibold text-foreground">{t("dashboard.sessions.title")}</h2>
        </div>
        <span className="text-[11px] text-muted-foreground tabular-nums">{t("dashboard.sessions.count", { count: total })}</span>
      </div>
      {sessions.length === 0 ? (
        <p className="px-4 py-6 text-[12px] text-muted-foreground">{t("dashboard.empty")}</p>
      ) : (
        <ul className="space-y-0.5 px-2 pb-2">
          {sessions.map((session) => <DashboardSessionRow key={session.id} session={session} />)}
        </ul>
      )}
    </section>
  );
}
