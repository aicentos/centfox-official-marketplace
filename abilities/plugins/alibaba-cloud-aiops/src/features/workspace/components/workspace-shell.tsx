import { useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { PRODUCT_IDS, productLabelKey, type ProductId, type WorkspacePageId } from "../../../plugin-ids";
import type { AiAssist } from "../../../shared/ai-assist";
import type { AliyunRuntime, AliyunSessionInfo, PluginNotify } from "../../../shared/aliyun-runtime";
import { BrandMark } from "../../../shared/components/brand-mark";
import { Button } from "../../../shared/components/button";
import { ProductGlyph } from "../../../shared/components/product-glyph";
import { DmsWorkbench } from "../../dms/components/dms-workbench";
import { EcsWorkbench } from "../../ecs/components/ecs-workbench";
import { OssWorkbench } from "../../oss/components/oss-workbench";
import { RamWorkbench } from "../../ram/components/ram-workbench";
import { RdsWorkbench } from "../../rds/components/rds-workbench";
import { SlsWorkbench } from "../../sls/components/sls-workbench";
import { AiCollabPage } from "../../ai-collab/components/ai-collab-page";
import { ProductOverview } from "./product-overview";

export interface WorkspaceShellProps {
  t: PluginTranslate;
  runtime: AliyunRuntime;
  notify?: PluginNotify;
  ai?: AiAssist;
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
  ai: AiAssist | undefined,
) {
  const common = { runtime, notify, defaultRegion: session.region, session, t, ai };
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

export function WorkspaceShell({ t, runtime, notify, ai, session, iconUrl, onLogout }: WorkspaceShellProps) {
  const [page, setPage] = useState<WorkspacePageId>("overview");
  const modeLabel = t(session.mode === "oauth" ? "workspace.mode.oauth" : "workspace.mode.cliProfile");
  const accountDetail = `${modeLabel} · ${session.profile}`;
  const avatarLetter = (session.profile || "A").slice(0, 1).toUpperCase();

  const navItems: { id: WorkspacePageId; label: string }[] = [
    { id: "overview", label: t("workspace.nav.overview") },
    { id: "ai", label: t("workspace.nav.ai") },
    ...PRODUCT_IDS.map((id) => ({ id, label: t(productLabelKey(id)) })),
  ];

  return (
    <div className="@container/workspace acw-root flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-muted/20 text-foreground">
      <header className="flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-3.5 py-2 @[640px]/workspace:px-4">
        <div className="flex min-w-0 items-center gap-2.5">
          <BrandMark iconUrl={iconUrl} size="sm" />
          <div className="min-w-0">
            <h1 className="truncate text-[13px] font-semibold leading-5 text-foreground">{t("plugin.name")}</h1>
            <p className="hidden truncate text-[11px] leading-4 text-muted-foreground @[480px]/workspace:block">
              {t("workspace.subtitle")}
            </p>
          </div>
        </div>

        <div className="flex min-w-0 items-center gap-2">
          <div className="flex min-w-0 items-center gap-2 rounded-full border border-border bg-card px-2 py-1">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-brand-soft text-[10px] font-semibold text-brand-strong"
            >
              {avatarLetter}
            </span>
            <div className="min-w-0 leading-tight">
              <span className="block max-w-[150px] truncate text-[11px] font-medium text-foreground @[520px]/workspace:max-w-[230px]" data-testid="workspace-account-mode">
                <span className="text-muted-foreground">{modeLabel} · </span>
                <span className="font-mono">{session.profile}</span>
              </span>
              <span className="hidden max-w-[260px] truncate text-[10px] text-muted-foreground @[520px]/workspace:block" data-testid="workspace-account-region">
                <span className="font-mono">{session.region}</span>
                {session.accountId ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{session.accountId}</span>
                  </>
                ) : null}
                {session.identityType ? (
                  <>
                    <span aria-hidden="true"> · </span>
                    <span>{session.identityType}</span>
                  </>
                ) : null}
              </span>
            </div>
          </div>
          <Button variant="primary" size="sm" onClick={() => setPage("ai")}>
            {t("workspace.ai.topAction")}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => void onLogout()}>
            {t("workspace.switchAccount")}
          </Button>
          <Button variant="secondary" size="sm" onClick={() => void onLogout()}>
            {t("workspace.logout")}
          </Button>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col @[640px]/workspace:flex-row">
        <aside
          aria-label={t("workspace.nav.label")}
          className="flex shrink-0 gap-1 overflow-x-auto border-b border-border bg-card p-2 @[640px]/workspace:w-52 @[640px]/workspace:flex-col @[640px]/workspace:overflow-x-visible @[640px]/workspace:overflow-y-auto @[640px]/workspace:border-b-0 @[640px]/workspace:border-r @[640px]/workspace:p-3"
        >
          <p className="hidden px-2 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.14em] text-muted-foreground/70 @[640px]/workspace:block">
            {t("workspace.nav.label")}
          </p>
          {navItems.map((item) => {
            const active = page === item.id;
            return (
              <button
                key={item.id}
                type="button"
                aria-current={active ? "page" : undefined}
                onClick={() => setPage(item.id)}
                className={`relative inline-flex shrink-0 items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[12px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 @[640px]/workspace:w-full ${
                  active
                    ? "bg-brand-soft text-brand-strong"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`absolute inset-y-1.5 left-0 hidden w-[2px] rounded-full bg-brand @[640px]/workspace:block ${
                    active ? "opacity-100" : "opacity-0"
                  }`}
                />
                <ProductGlyph product={item.id} className="h-4 w-4 shrink-0" />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </button>
            );
          })}
        </aside>

        <main className="min-h-0 min-w-0 flex-1 overflow-y-auto bg-muted/20 p-4 @[640px]/workspace:p-5">
          {page === "overview" ? (
            <ProductOverview t={t} session={session} ai={ai} onSelect={(id) => setPage(id)} />
          ) : page === "ai" ? (
            <AiCollabPage t={t} session={session} ai={ai} />
          ) : (
            <div className="@container/workbench mx-auto flex w-full max-w-[1120px] flex-col gap-4">
              <div className="flex items-start gap-3">
                <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-brand/20 bg-brand-soft text-brand-strong">
                  <ProductGlyph product={page} className="h-4 w-4" />
                </span>
                <div className="min-w-0">
                  <h2 className="text-[17px] font-semibold leading-6 tracking-tight text-foreground">{t(`${page}.title`)}</h2>
                  <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{t(`${page}.subtitle`)}</p>
                </div>
              </div>
              {renderProduct(page, t, runtime, notify, session, ai)}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
