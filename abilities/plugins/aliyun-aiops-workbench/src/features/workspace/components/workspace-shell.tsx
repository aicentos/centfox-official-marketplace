import { useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { PRODUCT_IDS, productLabelKey, type ProductId, type WorkspacePageId } from "../../../plugin-ids";
import type { AiAssist } from "../../../shared/ai-assist";
import type { AliyunRuntime, AliyunSessionInfo, PluginNotify } from "../../../shared/aliyun-runtime";
import type { DmsGatewayClient } from "../../../shared/dms-gateway";
import { BrandMark } from "../../../shared/components/brand-mark";
import { ProductGlyph, type ProductGlyphId } from "../../../shared/components/product-glyph";
import { useElementWidth } from "../../../shared/hooks/use-element-width";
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
  ai?: AiAssist;
  session: AliyunSessionInfo;
  dmsGateway?: DmsGatewayClient;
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
  dmsGateway: DmsGatewayClient | undefined,
  width: number,
) {
  const common = { runtime, notify, defaultRegion: session.region, session, t, ai, dmsGateway, width };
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

function NavItem({
  icon,
  label,
  active,
  wide,
  onClick,
}: {
  icon: ProductGlyphId;
  label: string;
  active: boolean;
  wide: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`relative inline-flex h-8 shrink-0 items-center gap-2.5 rounded-control px-2.5 text-left text-[12px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 ${
        wide ? "w-full" : ""
      } ${
        active
          ? "bg-panel-2 font-medium text-ink"
          : "text-muted-foreground hover:bg-panel-2/60 hover:text-ink"
      }`}
    >
      <ProductGlyph product={icon} className={`h-4 w-4 shrink-0 ${active ? "text-ink" : "text-faint"}`} />
      <span className="truncate whitespace-nowrap">{label}</span>
    </button>
  );
}

export function WorkspaceShell({ t, runtime, notify, ai, session, dmsGateway, iconUrl, onLogout }: WorkspaceShellProps) {
  const [page, setPage] = useState<WorkspacePageId>("overview");
  const { ref, width } = useElementWidth<HTMLDivElement>();
  const wide = width >= 720;
  const showRegionPill = width >= 720;
  const showIdentityPill = width >= 900;
  const modeLabel = t(session.mode === "oauth" ? "workspace.mode.oauth" : "workspace.mode.cliProfile");
  const siteKey = session.siteType === "INTL" ? "workspace.site.INTL" : "workspace.site.CN";
  const siteLabel = t(siteKey);
  const accountId = session.accountId ?? "—";
  const identityLabel = session.identityType ?? modeLabel;
  const avatarLetter = (session.profile || "A").slice(0, 1).toUpperCase();
  const pageTitle = page === "overview" ? t("workspace.nav.overview") : t(`${page}.title`);

  function handleAskAstravia() {
    if (!ai) return;
    ai.insertText(
      t("workspace.ai.topPrompt", {
        profile: session.profile,
        region: session.region,
        account: accountId,
        identity: identityLabel,
      }),
    );
  }

  return (
    <div ref={ref} className="acw-root flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-background text-foreground">
      <div className={`flex min-h-0 flex-1 ${wide ? "flex-row" : "flex-col"}`}>
        <aside
          aria-label={t("workspace.nav.label")}
          className={`flex shrink-0 flex-col bg-panel ${wide ? "w-[208px]" : "w-full"}`}
        >
          <div className={`flex shrink-0 items-center gap-2.5 px-3 ${wide ? "h-14 px-4" : "h-12"}`}>
            <BrandMark iconUrl={iconUrl} size="sm" />
            <div className="min-w-0 leading-tight">
              <p className="truncate text-[12px] font-semibold text-ink">{t("plugin.name")}</p>
              <p className="truncate text-[10px] text-muted-foreground">Astravia · {t("workspace.subtitle")}</p>
            </div>
          </div>

          <div className={wide ? "px-3 pt-3" : "hidden"}>
              <div className="flex items-center gap-2.5 rounded-sheet bg-panel-2/60 px-2.5 py-2">
                <span className="relative grid h-7 w-7 shrink-0 place-items-center rounded-control bg-panel-2 text-[11px] font-semibold text-ink-2">
                  {avatarLetter}
                  <span
                    aria-hidden="true"
                    className="absolute -bottom-0.5 -right-0.5 h-2 w-2 rounded-full border border-surface bg-success"
                  />
                </span>
                <div className="min-w-0 flex-1 leading-tight">
                  <span className="block truncate text-[12px] font-medium text-ink" data-testid="workspace-account-mode">
                    <span className="text-muted-foreground">{modeLabel} · </span>
                    <span className="font-mono">{session.profile}</span>
                  </span>
                  <span className="block truncate text-[10px] text-muted-foreground" data-testid="workspace-account-region">
                    <span className="font-mono">{session.region}</span>
                    <span aria-hidden="true"> · </span>
                    <span className="font-mono">{accountId}</span>
                    <span aria-hidden="true"> · </span>
                    <span>{identityLabel}</span>
                  </span>
                </div>
              </div>
          </div>

          <nav
            className={`flex min-h-0 flex-1 gap-1 ${
              wide ? "block overflow-y-auto p-3" : "items-center overflow-x-auto p-2"
            }`}
          >
            {wide ? (
              <p className="px-2.5 pb-1.5 text-[11px] font-medium tracking-[0.08em] text-faint">
                {t("workspace.nav.workbench")}
              </p>
            ) : null}
            <div className={wide ? "flex flex-col items-stretch gap-0.5" : "flex items-center gap-1"}>
              <NavItem
                icon="overview"
                label={t("workspace.nav.overview")}
                active={page === "overview"}
                wide={wide}
                onClick={() => setPage("overview")}
              />
            </div>
            {wide ? (
              <p className="px-2.5 pb-1.5 pt-4 text-[11px] font-medium tracking-[0.08em] text-faint">
                {t("workspace.nav.products")}
              </p>
            ) : null}
            <div className={wide ? "flex flex-col items-stretch gap-0.5" : "flex items-center gap-1"}>
              {PRODUCT_IDS.map((id) => (
                <NavItem
                  key={id}
                  icon={id}
                  label={t(productLabelKey(id))}
                  active={page === id}
                  wide={wide}
                  onClick={() => setPage(id)}
                />
              ))}
            </div>
          </nav>

          <div
            className={`flex shrink-0 flex-wrap items-center justify-between gap-2 px-3 py-2 ${
              wide ? "block px-4 py-3" : ""
            }`}
          >
            {wide ? (
              <div className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-muted-foreground">{t("workspace.profileLabel")}</span>
                  <span className="truncate font-mono text-[11px] text-ink-2">{session.profile}</span>
                </div>
                <div className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="text-muted-foreground">{t("workspace.regionLabel")}</span>
                  <span className="truncate font-mono text-[11px] text-ink-2">{session.region}</span>
                </div>
                <p className="truncate text-[10px] text-faint">{siteLabel}</p>
              </div>
            ) : null}
            <div className={`flex items-center gap-1 ${wide ? "-ml-2 mt-2.5" : ""}`}>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control px-2 text-[11px] text-muted-foreground transition-colors hover:bg-panel-2 hover:text-ink"
              >
                {t("workspace.switchAccount")}
              </button>
              <button
                type="button"
                onClick={() => void onLogout()}
                className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control px-2 text-[11px] text-muted-foreground transition-colors hover:bg-panel-2 hover:text-ink"
              >
                {t("workspace.logout")}
              </button>
            </div>
          </div>
        </aside>

        <div className="flex min-h-0 min-w-0 flex-1 flex-col">
          <header
            className={`flex min-h-14 shrink-0 flex-wrap items-center justify-between gap-2 bg-panel py-2 ${
              wide ? "px-6" : "px-3.5"
            }`}
          >
            <div className="flex min-w-0 items-center gap-2 text-[13px]">
              <span className="text-muted-foreground">{t("workspace.nav.workbench")}</span>
              <span aria-hidden="true" className="text-faint">
                /
              </span>
              <span className="truncate font-medium text-ink">{pageTitle}</span>
            </div>
            <div className="flex min-w-0 flex-wrap items-center gap-1.5">
              <span className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-panel-2 px-2.5 text-[11px] text-muted-foreground">
                {t("workspace.readOnlyBadge")}
              </span>
              {showRegionPill ? (
                <span className="inline-flex h-7 shrink-0 items-center whitespace-nowrap rounded-full bg-panel-2 px-2.5 font-mono text-[11px] text-ink-2">
                  {session.region}
                </span>
              ) : null}
              {showIdentityPill ? (
                <span className="inline-flex h-7 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-panel-2 px-2.5 text-[11px] text-ink-2">
                  <span>{identityLabel}</span>
                  <span className="font-mono text-muted-foreground">{accountId}</span>
                </span>
              ) : null}
              <button
                type="button"
                onClick={handleAskAstravia}
                disabled={!ai}
                className="inline-flex h-8 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-control bg-primary-wash px-3 text-[12px] font-medium text-primary-ink transition-colors hover:bg-primary/20 disabled:cursor-not-allowed disabled:opacity-40"
              >
                {t("workspace.ai.topAction")}
              </button>
            </div>
          </header>

          <main className={`min-h-0 min-w-0 flex-1 overflow-y-auto bg-background ${wide ? "p-5" : "p-4"}`}>
            {page === "overview" ? (
              <ProductOverview t={t} session={session} ai={ai} width={width} onSelect={(id) => setPage(id)} />
            ) : (
              <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4">
                <div className="flex items-start gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-sheet border border-primary/25 bg-primary-wash text-primary-ink">
                    <ProductGlyph product={page} className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h2 className="text-[22px] font-semibold leading-8 tracking-tight text-ink">{t(`${page}.title`)}</h2>
                    <p className="mt-0.5 text-[12px] leading-5 text-muted-foreground">{t(`${page}.subtitle`)}</p>
                  </div>
                </div>
                {renderProduct(page, t, runtime, notify, session, ai, dmsGateway, width)}
              </div>
            )}
          </main>
        </div>
      </div>
    </div>
  );
}
