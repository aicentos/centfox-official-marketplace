import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { PRODUCT_IDS, productLabelKey, type ProductId } from "../../../plugin-ids";
import type { AiAssist } from "../../../shared/ai-assist";
import type { AliyunSessionInfo } from "../../../shared/aliyun-runtime";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { ProductGlyph } from "../../../shared/components/product-glyph";

export interface ProductOverviewProps {
  t: PluginTranslate;
  session?: AliyunSessionInfo;
  ai?: AiAssist;
  onSelect: (id: ProductId) => void;
}

export function ProductOverview({ t, session, ai, onSelect }: ProductOverviewProps) {
  const context = {
    region: session?.region ?? "—",
    profile: session?.profile ?? "—",
    account: session?.accountId ?? "—",
    identity: session?.identityType ?? "—",
  };

  return (
    <div className="@container/workbench mx-auto flex w-full max-w-[1120px] flex-col gap-5">
      <section className="relative overflow-hidden rounded-2xl border border-border bg-card px-5 py-5">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-16 -top-24 h-64 w-64 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,#ff6a00_20%,transparent),transparent_68%)]"
        />
        <div className="relative flex flex-col gap-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-strong">
            {t("workspace.overview.eyebrow")}
          </p>
          <h2 className="text-[20px] font-semibold leading-7 tracking-tight text-foreground">
            {t("workspace.overview.title")}
          </h2>
          <p className="max-w-[640px] text-[13px] leading-6 text-muted-foreground">{t("workspace.overview.subtitle")}</p>
          {session ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5">
              <span className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
                {t(session.mode === "oauth" ? "workspace.mode.oauth" : "workspace.mode.cliProfile")}
              </span>
              <span className="rounded-full border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-foreground">
                {session.profile}
              </span>
              <span className="rounded-full border border-border bg-background px-2.5 py-1 font-mono text-[11px] text-foreground">
                {session.region}
              </span>
              {session.accountId ? (
                <span className="rounded-full border border-brand/25 bg-brand-soft px-2.5 py-1 font-mono text-[11px] text-brand-strong">
                  {session.accountId}
                </span>
              ) : null}
              {session.identityType ? (
                <span className="rounded-full border border-border bg-background px-2.5 py-1 text-[11px] text-muted-foreground">
                  {session.identityType}
                </span>
              ) : null}
            </div>
          ) : null}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-3 @[420px]/workbench:grid-cols-2 @[820px]/workbench:grid-cols-3">
        {PRODUCT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-label={`${t("workspace.overview.open")} ${t(`${id}.title`)}`}
            className="group relative flex min-h-[148px] min-w-0 flex-col items-start gap-3 overflow-hidden rounded-2xl border border-border bg-card p-4 text-left shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] outline-none transition-all duration-150 hover:-translate-y-0.5 hover:border-brand/50 hover:bg-[color-mix(in_oklab,#ff6a00_4%,var(--card))] hover:shadow-[0_14px_30px_-22px_rgba(0,0,0,0.9)] focus-visible:ring-2 focus-visible:ring-ring/60 motion-reduce:transition-none motion-reduce:hover:translate-y-0"
          >
            <div className="flex w-full items-start justify-between gap-2">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-brand/25 bg-brand-soft text-brand-strong transition-colors group-hover:bg-brand group-hover:text-[#120b05]">
                <ProductGlyph product={id} className="h-5 w-5" />
              </span>
              <span className="rounded-full border border-border bg-background px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
                {t(productLabelKey(id))}
              </span>
            </div>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold leading-5 text-foreground">
                {t(`${id}.title`)}
              </span>
              <span className="mt-1 line-clamp-2 block text-[11px] leading-4 text-muted-foreground">
                {t(`${id}.subtitle`)}
              </span>
            </span>
            <span className="mt-auto inline-flex items-center gap-1 text-[11px] font-medium text-brand-strong">
              {t("workspace.overview.openHint")}
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true" className="h-3 w-3 transition-transform group-hover:translate-x-0.5">
                <path d="m9 6 6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </span>
          </button>
        ))}
      </div>

      <AiAssistBar
        t={t}
        ai={ai}
        testId="overview-ai-section"
        heading={t("ai.overview.heading")}
        description={t("ai.overview.description")}
        suggestions={[
          { id: "ecs", title: t("ai.overview.ecs.title"), prompt: t("ai.overview.ecs.prompt", context) },
          { id: "rds", title: t("ai.overview.rds.title"), prompt: t("ai.overview.rds.prompt", context) },
          { id: "oss", title: t("ai.overview.oss.title"), prompt: t("ai.overview.oss.prompt", context) },
        ]}
      />

      <p className="flex items-start gap-2.5 rounded-2xl border border-dashed border-border bg-card/60 px-4 py-3 text-[11px] leading-4 text-muted-foreground">
        <span aria-hidden="true" className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md bg-brand-soft text-brand-strong">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-3 w-3">
            <path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1" strokeLinecap="round" />
          </svg>
        </span>
        <span>{t("workspace.overview.skillHint")}</span>
      </p>
    </div>
  );
}
