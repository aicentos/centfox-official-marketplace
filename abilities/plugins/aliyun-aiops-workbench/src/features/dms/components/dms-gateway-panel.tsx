import type { RefObject } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { DmsGatewayConfigState } from "../../../shared/dms-gateway";
import { Button } from "../../../shared/components/button";
import { Field, controlClass } from "../../../shared/components/field";

export interface DmsGatewayFields {
  agentId: string;
  catalog: string;
  database: string;
  accessToken: string;
}

export type DmsGatewayStatus = "unconfigured" | "configured" | "permission-missing";

export interface DmsGatewayPanelProps {
  t: PluginTranslate;
  config: DmsGatewayConfigState;
  region: string;
  fields: DmsGatewayFields;
  open: boolean;
  saving: boolean;
  prompt: boolean;
  errorKey: "agentId" | "catalog" | "accessToken" | null;
  saveFailed?: boolean;
  sectionRef: RefObject<HTMLElement | null>;
  agentIdRef: RefObject<HTMLInputElement | null>;
  catalogRef: RefObject<HTMLInputElement | null>;
  tokenRef: RefObject<HTMLInputElement | null>;
  onToggle: () => void;
  onFieldChange: (field: keyof DmsGatewayFields, value: string) => void;
  onSave: () => void;
}

export function dmsGatewayStatus(config: DmsGatewayConfigState): DmsGatewayStatus {
  if (!config.configured) return "unconfigured";
  if (config.persistence === "memory") return "permission-missing";
  return "configured";
}

const STATUS_STYLE: Record<DmsGatewayStatus, string> = {
  unconfigured: "bg-panel-2 text-muted-foreground",
  configured: "bg-success-wash text-success",
  "permission-missing": "bg-warning-wash text-warning",
};

function errorMessage(t: PluginTranslate, errorKey: DmsGatewayPanelProps["errorKey"]): string | null {
  if (errorKey === "agentId") return t("dms.gateway.requiredAgentId");
  if (errorKey === "catalog") return t("dms.gateway.requiredCatalog");
  if (errorKey === "accessToken") return t("dms.gateway.requiredToken");
  return null;
}

export function DmsGatewayPanel({
  t,
  config,
  region,
  fields,
  open,
  saving,
  prompt,
  errorKey,
  saveFailed = false,
  sectionRef,
  agentIdRef,
  catalogRef,
  tokenRef,
  onToggle,
  onFieldChange,
  onSave,
}: DmsGatewayPanelProps) {
  const status = dmsGatewayStatus(config);
  const statusLabel = t(`dms.gateway.status.${status === "permission-missing" ? "permissionMissing" : status}`);
  const saveError = errorMessage(t, errorKey) ?? (saveFailed ? t("dms.gateway.saveFailed") : null);
  const degraded = !config.storageAvailable || !config.secretsAvailable;

  return (
    <section
      ref={sectionRef}
      data-testid="dms-gateway-panel"
      aria-label={t("dms.gateway.title")}
      className="min-w-0 rounded-sheet bg-panel"
    >
      <button
        type="button"
        aria-expanded={open}
        onClick={onToggle}
        className="flex w-full min-w-0 flex-wrap items-center justify-between gap-2 rounded-sheet px-4 py-3 text-left outline-none transition-colors hover:bg-panel-2/50 focus-visible:ring-2 focus-visible:ring-primary/40"
      >
        <span className="flex min-w-0 items-center gap-2.5">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-control bg-panel-2 text-ink-2">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" className="h-4 w-4" aria-hidden="true">
              <rect x="4" y="4" width="16" height="6" rx="2" />
              <rect x="4" y="14" width="16" height="6" rx="2" />
              <path d="M8 7h.01M8 17h.01M12 7h4M12 17h4" />
            </svg>
          </span>
          <span className="min-w-0">
            <span className="block whitespace-nowrap text-[13px] font-semibold text-ink">{t("dms.gateway.title")}</span>
            <span className="block text-[11px] leading-4 text-muted-foreground">{t("dms.gateway.subtitleShort")}</span>
          </span>
        </span>
        <span className="flex shrink-0 items-center gap-2">
          <span
            data-testid="dms-gateway-status"
            className={`inline-flex h-5 items-center whitespace-nowrap rounded-full px-2 text-[10px] font-medium ${STATUS_STYLE[status]}`}
          >
            {statusLabel}
          </span>
          <span
            aria-hidden="true"
            className={`text-[10px] text-faint transition-transform ${open ? "rotate-180" : ""}`}
          >
            ▾
          </span>
        </span>
      </button>

      {open ? (
        <div className="flex flex-col gap-3 px-4 pb-4 pt-1">
          <p className="text-[11px] leading-4 text-muted-foreground">{t("dms.gateway.subtitle")}</p>

          {prompt ? (
            <div
              role="alert"
              data-testid="dms-gateway-prompt"
              className="rounded-control bg-warning-wash px-3 py-2 text-[11px] leading-4 text-warning"
            >
              {t("dms.gateway.notConfigured")}
            </div>
          ) : null}

          {degraded ? (
            <p
              data-testid="dms-gateway-degraded"
              className="rounded-control bg-warning-wash px-3 py-2 text-[11px] leading-4 text-warning"
            >
              {t("dms.gateway.permissionNote")}
            </p>
          ) : null}

          <div className="grid grid-cols-1 gap-3 @[620px]/workbench:grid-cols-2">
            <Field label={t("dms.gateway.agentId")} htmlFor="acw-dms-gateway-agent-id">
              <input
                ref={agentIdRef}
                id="acw-dms-gateway-agent-id"
                type="text"
                value={fields.agentId}
                onChange={(event) => onFieldChange("agentId", event.target.value)}
                placeholder={t("dms.gateway.agentIdPlaceholder")}
                autoComplete="off"
                spellCheck={false}
                className={`${controlClass} h-8 font-mono text-[12px]`}
              />
            </Field>
            <Field label={t("dms.gateway.catalog")} htmlFor="acw-dms-gateway-catalog">
              <input
                ref={catalogRef}
                id="acw-dms-gateway-catalog"
                type="text"
                value={fields.catalog}
                onChange={(event) => onFieldChange("catalog", event.target.value)}
                placeholder={t("dms.gateway.catalogPlaceholder")}
                autoComplete="off"
                spellCheck={false}
                className={`${controlClass} h-8 font-mono text-[12px]`}
              />
            </Field>
            <Field
              label={t("dms.gateway.accessToken")}
              htmlFor="acw-dms-gateway-access-token"
              hint={t("dms.gateway.accessTokenHint")}
            >
              <input
                ref={tokenRef}
                id="acw-dms-gateway-access-token"
                type="password"
                value={fields.accessToken}
                onChange={(event) => onFieldChange("accessToken", event.target.value)}
                placeholder={
                  config.hasAccessToken
                    ? t("dms.gateway.accessTokenPlaceholderSaved")
                    : t("dms.gateway.accessTokenPlaceholderEmpty")
                }
                autoComplete="new-password"
                spellCheck={false}
                className={`${controlClass} h-8 font-mono text-[12px]`}
              />
            </Field>
            <Field
              label={t("dms.gateway.database")}
              htmlFor="acw-dms-gateway-database"
              hint={t("dms.gateway.databaseHint")}
            >
              <input
                id="acw-dms-gateway-database"
                type="text"
                value={fields.database}
                onChange={(event) => onFieldChange("database", event.target.value)}
                placeholder={t("dms.gateway.databasePlaceholder")}
                autoComplete="off"
                spellCheck={false}
                className={`${controlClass} h-8 font-mono text-[12px]`}
              />
            </Field>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="min-w-0 text-[11px] leading-4 text-muted-foreground">
              {t("dms.gateway.endpointHint", { region: region.trim() || "cn-hangzhou" })}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {saveError ? (
                <span role="alert" className="text-[11px] leading-4 text-danger">
                  {saveError}
                </span>
              ) : null}
              <Button variant="primary" size="sm" loading={saving} onClick={onSave}>
                {saving ? t("dms.gateway.saving") : t("dms.gateway.save")}
              </Button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
