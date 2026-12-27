import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { PRODUCT_IDS, productLabelKey, type ProductId } from "../../../plugin-ids";

export interface ProductOverviewProps {
  t: PluginTranslate;
  onSelect: (id: ProductId) => void;
}

export function ProductOverview({ t, onSelect }: ProductOverviewProps) {
  return (
    <div className="@container/workbench flex flex-col gap-4">
      <div className="min-w-0">
        <h2 className="text-[16px] font-semibold leading-5 text-foreground">{t("workspace.overview.title")}</h2>
        <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t("workspace.overview.subtitle")}</p>
      </div>

      <div className="grid grid-cols-1 gap-3 @[420px]/workbench:grid-cols-2 @[720px]/workbench:grid-cols-3">
        {PRODUCT_IDS.map((id) => (
          <button
            key={id}
            type="button"
            onClick={() => onSelect(id)}
            aria-label={`${t("workspace.overview.open")} ${t(`${id}.title`)}`}
            className="group flex min-h-[124px] min-w-0 flex-col items-start gap-2.5 rounded-xl border border-border bg-card p-3.5 text-left outline-none transition-colors hover:border-brand/40 hover:bg-muted/30 focus-visible:ring-2 focus-visible:ring-ring/50"
          >
            <span
              aria-hidden="true"
              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand-soft font-mono text-[10px] font-semibold tracking-tight text-brand-strong"
            >
              {t(productLabelKey(id))}
            </span>
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-semibold leading-5 text-foreground">
                {t(`${id}.title`)}
              </span>
              <span className="mt-1 line-clamp-2 block text-[11px] leading-4 text-muted-foreground">
                {t(`${id}.subtitle`)}
              </span>
            </span>
            <span className="mt-auto text-[11px] font-medium text-brand-strong opacity-80 transition-opacity group-hover:opacity-100">
              {t("workspace.overview.openHint")}
            </span>
          </button>
        ))}
      </div>

      <p className="rounded-xl border border-dashed border-border bg-muted/20 px-3.5 py-3 text-[11px] leading-4 text-muted-foreground">
        {t("workspace.overview.skillHint")}
      </p>
    </div>
  );
}
