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
  width?: number;
  onSelect: (id: ProductId) => void;
}

function formatLoginTime(value: number | null | undefined): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function ProductOverview({ t, session, ai, width = 0, onSelect }: ProductOverviewProps) {
  const wide = width >= 640;
  const mid = width >= 520;
  const threeCol = width >= 860;
  const bottomWide = width >= 900;
  const accountId = session?.accountId ?? "—";
  const modeLabel = session
    ? t(session.mode === "oauth" ? "workspace.mode.oauth" : "workspace.mode.cliProfile")
    : "—";
  const siteLabel = session
    ? t(session.siteType === "INTL" ? "workspace.site.INTL" : "workspace.site.CN")
    : "—";
  const context = {
    region: session?.region ?? "—",
    profile: session?.profile ?? "—",
    account: accountId,
    identity: session?.identityType ?? "—",
  };

  const facts = [
    {
      id: "identity",
      label: t("workspace.overview.fact.identity"),
      value: session?.identityType ?? session?.profile ?? "—",
      note: session?.profile ?? "",
      mono: false,
    },
    {
      id: "account",
      label: t("workspace.overview.fact.account"),
      value: accountId,
      note: "",
      mono: true,
    },
    {
      id: "profile",
      label: t("workspace.overview.fact.profileSite"),
      value: session?.profile ?? "—",
      note: siteLabel,
      mono: true,
    },
    {
      id: "mode",
      label: t("workspace.overview.fact.mode"),
      value: modeLabel,
      note: session?.lastLoginAt ? formatLoginTime(session.lastLoginAt) : t("workspace.overview.fact.readOnlyNote"),
      mono: false,
    },
  ];

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4">
      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[22px] font-semibold leading-8 tracking-tight text-ink">
            {t("workspace.overview.title")}
          </h2>
          <p className="mt-0.5 max-w-[760px] text-[13px] leading-5 text-muted-foreground">
            {t("workspace.overview.subtitle")}
          </p>
        </div>
        <span className="inline-flex h-8 shrink-0 items-center whitespace-nowrap rounded-control bg-panel px-3 text-[12px] text-muted-foreground">
          {t("workspace.readOnlyBadge")}
        </span>
      </header>

      <section className="grid gap-2" style={{ gridTemplateColumns: wide ? "repeat(4, minmax(0, 1fr))" : "1fr" }}>
        {facts.map((fact) => (
          <div key={fact.id} className="min-w-0 rounded-sheet bg-panel px-4 py-3" style={{ paddingInline: wide ? 20 : undefined }}>
            <p className="whitespace-nowrap text-[12px] text-muted-foreground">{fact.label}</p>
            <p className="mt-1 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
              <span
                className={`min-w-0 break-all text-[15px] font-medium text-ink ${fact.mono ? "font-mono text-[13px]" : ""}`}
              >
                {fact.value}
              </span>
              {fact.note ? <span className="min-w-0 break-words text-[11px] text-muted-foreground">{fact.note}</span> : null}
            </p>
          </div>
        ))}
      </section>

      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[15px] font-semibold text-ink">{t("workspace.nav.products")}</h3>
        <span className="text-[12px] text-muted-foreground">{t("workspace.overview.productsHint")}</span>
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: threeCol ? "repeat(3, minmax(0, 1fr))" : mid ? "repeat(2, minmax(0, 1fr))" : "1fr" }}>
        {PRODUCT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-label={`${t("workspace.overview.open")} ${t(`${id}.title`)}`}
            className="group flex min-h-[136px] min-w-0 flex-col rounded-sheet bg-panel p-4 text-left outline-none transition-colors hover:bg-panel-2/70 focus-visible:ring-2 focus-visible:ring-primary/40"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <ProductGlyph product={id} className="h-[18px] w-[18px] shrink-0 text-ink-2" />
                <span className="min-w-0 break-words text-[14px] font-semibold leading-5 text-ink">{t(`${id}.title`)}</span>
              </div>
              <span className="shrink-0 whitespace-nowrap rounded-full bg-code-2 px-2 py-0.5 text-[10px] text-muted-foreground">
                {t(productLabelKey(id))}
              </span>
            </div>
            <p className="mt-1.5 text-[12px] leading-5 text-muted-foreground">{t(`${id}.subtitle`)}</p>
            <div className="mt-auto flex flex-wrap items-center gap-1.5 pt-3">
              <span className="inline-flex h-5 items-center whitespace-nowrap rounded-control bg-code-2 px-1.5 text-[10px] text-ink-2">
                {t(`workspace.overview.tag.${id}`)}
              </span>
              <span className="inline-flex h-5 items-center whitespace-nowrap rounded-control bg-primary-wash px-1.5 text-[10px] font-medium text-primary-ink">
                {t("workspace.overview.readOnlyTag")}
              </span>
            </div>
          </button>
        ))}
      </div>

      <div className="grid gap-3" style={{ gridTemplateColumns: bottomWide ? "minmax(0, 1fr) 300px" : "1fr" }}>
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

        <section className="flex min-w-0 flex-col rounded-sheet bg-panel">
          <div className="px-4 pb-1 pt-3">
            <h3 className="text-[13px] font-semibold text-ink">{t("workspace.overview.session.title")}</h3>
            <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
              {t("workspace.overview.session.note")}
            </p>
          </div>
          <dl className="flex flex-1 flex-col gap-0.5 px-4 py-1.5">
            <SessionRow label={t("workspace.session.mode")} value={modeLabel} />
            <SessionRow label={t("workspace.session.profile")} value={session?.profile ?? "—"} mono />
            <SessionRow label={t("workspace.session.region")} value={session?.region ?? "—"} mono />
            <SessionRow label={t("workspace.session.site")} value={siteLabel} />
            <SessionRow label={t("workspace.session.account")} value={accountId} mono />
            <SessionRow label={t("workspace.session.identity")} value={session?.identityType ?? "—"} mono />
            <SessionRow
              label={t("workspace.session.lastLogin")}
              value={formatLoginTime(session?.lastLoginAt)}
              mono
            />
          </dl>
          <p className="px-4 pb-3 pt-2 text-[11px] leading-4 text-muted-foreground">
            {t("workspace.overview.skillHint")}
          </p>
        </section>
      </div>
    </div>
  );
}

function SessionRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex min-w-0 items-baseline justify-between gap-3 py-2">
      <dt className="shrink-0 whitespace-nowrap text-[11px] text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 break-all text-right text-[12px] text-ink ${mono ? "font-mono text-[11px]" : ""}`}>
        {value}
      </dd>
    </div>
  );
}
