import { useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { PRODUCT_IDS, productLabelKey, type ProductId, type WorkspacePageId } from "../../../plugin-ids";
import type { AliyunRuntime, AliyunSessionInfo, PluginNotify } from "../../../shared/aliyun-runtime";
import { BrandMark } from "../../../shared/components/brand-mark";
import { Button } from "../../../shared/components/button";
import { StatusPill } from "../../../shared/components/status-pill";
import { DmsWorkbench } from "../../dms/components/dms-workbench";
import { EcsWorkbench } from "../../ecs/components/ecs-workbench";
import { OssWorkbench } from "../../oss/components/oss-workbench";
import { RamWorkbench } from "../../ram/components/ram-workbench";
import { RdsWorkbench } from "../../rds/components/rds-workbench";
import { SlsWorkbench } from "../../sls/components/sls-workbench";
import { ProductOverview } from "./product-overview";

export interface WorkspaceShellProps {
  t: PluginTranslate;
  runtime: AliyunRuntime;
  notify?: PluginNotify;
  session: AliyunSessionInfo;
  iconUrl?: string;
  onLogout: () => void | Promise<void>;
}

function renderProduct(
  id: ProductId,
  t: PluginTranslate,
  runtime: AliyunRuntime,
  notify: PluginNotify | undefined,
  session: AliyunSessionInfo,
) {
  const common = { runtime, notify, defaultRegion: session.region, session, t };
  switch (id) {
    case "dms":
      return <DmsWorkbench {...common} />;
    case "oss":
      return <OssWorkbench {...common} />;
    case "ecs":
      return <EcsWorkbench {...common} />;
    case "rds":
      return <RdsWorkbench {...common} />;
    case "sls":
      return <SlsWorkbench {...common} />;
    case "ram":
      return <RamWorkbench {...common} />;
  }
}

export function WorkspaceShell({ t, runtime, notify, session, iconUrl, onLogout }: WorkspaceShellProps) {
  const [page, setPage] = useState<WorkspacePageId>("overview");
  const modeLabel = t(session.mode === "oauth" ? "workspace.mode.oauth" : "workspace.mode.cliProfile");
  const accountDetail = `${modeLabel} · ${session.profile}`;

  const navItems: { id: WorkspacePageId; label: string }[] = [
    { id: "overview", label: t("workspace.nav.overview") },
    ...PRODUCT_IDS.map((id) => ({ id, label: t(productLabelKey(id)) })),
  ];

  return (
    <div className="@container/workspace acw-root flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-background text-foreground [--acw-brand-strong:#b33c00] dark:[--acw-brand-strong:#ffb27a]">
      <header className="shrink-0 border-b border-border bg-card/60 px-4 py-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <BrandMark iconUrl={iconUrl} size="sm" />
            <div className="min-w-0">
              <h1 className="truncate text-[14px] font-semibold leading-5 text-foreground">{t("plugin.name")}</h1>
              <p className="truncate text-[11px] leading-4 text-muted-foreground">{t("workspace.subtitle")}</p>
            </div>
          </div>

          <div className="flex min-w-0 flex-wrap items-center justify-end gap-2">
            <StatusPill tone="ok" label={t("workspace.connected")} detail={accountDetail} />
            <div className="flex min-w-0 flex-col items-end gap-0.5 text-[11px] leading-4">
              <span className="max-w-[300px] truncate font-medium text-foreground" data-testid="workspace-account-mode">
                {modeLabel}
                <span className="ml-1 font-mono text-muted-foreground">{session.profile}</span>
              </span>
              <span className="max-w-[340px] truncate text-muted-foreground" data-testid="workspace-account-region">
                {t("workspace.regionLabel")} <span className="font-mono text-foreground">{session.region}</span>
                {session.accountId ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {t("workspace.accountIdLabel")}{" "}
                    <span className="font-mono text-foreground">{session.accountId}</span>
                  </>
                ) : null}
                {session.identityType ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    {t("workspace.identityTypeLabel")}{" "}
                    <span className="font-mono text-foreground">{session.identityType}</span>
                  </>
                ) : null}
              </span>
            </div>
            <Button variant="secondary" size="sm" onClick={() => void onLogout()}>
              {t("workspace.switchAccount")}
            </Button>
            <Button variant="ghost" size="sm" onClick={() => void onLogout()}>
              {t("workspace.logout")}
            </Button>
          </div>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col @[640px]/workspace:flex-row">
        <nav
          aria-label={t("workspace.nav.label")}
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-card/40 p-2 @[640px]/workspace:w-44 @[640px]/workspace:flex-col @[640px]/workspace:overflow-x-visible @[640px]/workspace:overflow-y-auto @[640px]/workspace:border-b-0 @[640px]/workspace:border-r @[640px]/workspace:p-3"
        >
          {navItems.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setPage(item.id)}
                className={`inline-flex shrink-0 items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-[12px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 @[640px]/workspace:w-full ${
                  active
                    ? "bg-brand-soft text-brand-strong"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`h-1.5 w-1.5 shrink-0 rounded-full ${active ? "bg-brand" : "bg-transparent"}`}
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-background p-4">
          {page === "overview" ? (
            <ProductOverview t={t} onSelect={(id) => setPage(id)} />
          ) : (
            <div className="@container/workbench flex flex-col gap-3">
              <div className="min-w-0">
                <h2 className="text-[16px] font-semibold leading-5 text-foreground">{t(`${page}.title`)}</h2>
                <p className="mt-0.5 text-[12px] leading-4 text-muted-foreground">{t(`${page}.subtitle`)}</p>
              </div>
              {renderProduct(page, t, runtime, notify, session)}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
