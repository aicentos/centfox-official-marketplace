import { useRef, useState } from "react";
import {
  buildDescribeDbInstanceAttributeArgs,
  buildDescribeDbInstancesArgs,
  parseRdsInstanceAttribute,
  parseRdsInstances,
  type RdsInstance,
  type RdsInstanceAttribute,
} from "../../../domain/rds";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { KeyValueGrid } from "../../../shared/components/key-value-grid";
import { Panel } from "../../../shared/components/panel";
import { PanelHeader } from "../../../shared/components/panel-header";
import { RegionField } from "../../../shared/components/region-field";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function attributeItems(attribute: RdsInstanceAttribute | null, fallback: RdsInstance | null, t: ProductWorkbenchProps["t"]) {
  const valueOrDash = (value: string | number | null | undefined) => (value === null || value === undefined || value === "" ? "—" : String(value));
  return [
    { label: t("rds.detail.instanceId"), value: valueOrDash(attribute?.dbInstanceId ?? fallback?.dbInstanceId), mono: true },
    { label: t("rds.detail.engine"), value: valueOrDash(attribute?.engine ?? fallback?.engine) },
    { label: t("rds.detail.engineVersion"), value: valueOrDash(attribute?.engineVersion ?? fallback?.engineVersion), mono: true },
    { label: t("rds.detail.category"), value: valueOrDash(attribute?.category) },
    { label: t("rds.detail.class"), value: valueOrDash(attribute?.dbInstanceClass ?? fallback?.dbInstanceClass), mono: true },
    { label: t("rds.detail.storage"), value: attribute?.storage != null ? `${attribute.storage} GB` : fallback?.storageGb != null ? `${fallback.storageGb} GB` : "—" },
    { label: t("rds.detail.maxConnections"), value: valueOrDash(attribute?.maxConnections) },
    { label: t("rds.detail.maxIops"), value: valueOrDash(attribute?.maxIops) },
    { label: t("rds.detail.maxIomBps"), value: valueOrDash(attribute?.maxIomBps) },
    { label: t("rds.detail.kernel"), value: valueOrDash(attribute?.currentKernelVersion), mono: true },
    { label: t("rds.detail.expireTime"), value: valueOrDash(attribute?.expireTime ?? fallback?.expireTime), mono: true },
    { label: t("rds.detail.payType"), value: valueOrDash(attribute?.payType ?? fallback?.payType) },
    { label: t("rds.detail.zone"), value: valueOrDash(attribute?.zoneId), mono: true },
    { label: t("rds.detail.vpc"), value: valueOrDash(attribute?.vpcId ?? fallback?.vpcId), mono: true },
    { label: t("rds.detail.lockMode"), value: valueOrDash(attribute?.lockMode) },
    { label: t("rds.detail.securityIps"), value: valueOrDash(attribute?.securityIPList), mono: true },
  ];
}

export function RdsWorkbench({ runtime, notify, t, defaultRegion, session, ai }: ProductWorkbenchProps) {
  const [region, setRegion] = useRegion(defaultRegion);
  const ready = true;
  const { error, report, clear } = useWorkbenchError(notify, t);

  const [instances, setInstances] = useState<RdsInstance[]>([]);
  const [instancesLoaded, setInstancesLoaded] = useState(false);
  const [loadingInstances, setLoadingInstances] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [attribute, setAttribute] = useState<RdsInstanceAttribute | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestRef = useRef(0);

  function resetSelection() {
    detailRequestRef.current += 1;
    setSelectedId(null);
    setAttribute(null);
    setDetailLoading(false);
  }

  function handleRegionChange(value: string) {
    setRegion(value);
    setInstances([]);
    setInstancesLoaded(false);
    resetSelection();
    clear();
  }

  async function handleLoadInstances() {
    if (!ready || !region.trim() || loadingInstances) return;
    clear();
    setLoadingInstances(true);
    const args = buildDescribeDbInstancesArgs({ region: region.trim() });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 30_000 });
    setLoadingInstances(false);
    setInstancesLoaded(true);
    if (!result.ok) {
      setInstances([]);
      resetSelection();
      report(result.error, "rds.error.instances");
      return;
    }
    setInstances(parseRdsInstances(result.data));
    resetSelection();
  }

  async function loadDetail(instanceId: string) {
    if (!ready || !region.trim()) return;
    const requestId = ++detailRequestRef.current;
    setDetailLoading(true);
    const args = buildDescribeDbInstanceAttributeArgs({ region: region.trim(), dbInstanceId: instanceId });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 20_000 });
    if (requestId !== detailRequestRef.current) return;
    setDetailLoading(false);
    if (!result.ok) {
      setAttribute(null);
      report(result.error, "rds.error.detail");
      return;
    }
    setAttribute(parseRdsInstanceAttribute(result.data));
  }

  function handleSelect(instance: RdsInstance) {
    if (selectedId === instance.dbInstanceId) return;
    clear();
    setSelectedId(instance.dbInstanceId);
    setAttribute(null);
    void loadDetail(instance.dbInstanceId);
  }

  const selectedInstance = selectedId
    ? instances.find((instance) => instance.dbInstanceId === selectedId) ?? null
    : null;

  return (
    <div className="@container/workbench flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <RegionField
          t={t}
          id="acw-rds-region"
          value={region}
          onChange={handleRegionChange}
          disabled={false}
        />
        <Button
          variant="primary"
          loading={loadingInstances}
          disabled={!ready || !region.trim()}
          onClick={() => void handleLoadInstances()}
        >
          {t("rds.instances.load")}
        </Button>
      </div>

      {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

      <div className="grid min-h-0 grid-cols-1 gap-3 @[1000px]/workbench:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 @[1000px]/workbench:col-span-4">
          <Panel className="flex min-h-0 flex-col">
            <PanelHeader
              title={t("rds.instances.title")}
              meta={region.trim() || undefined}
              actions={
                instancesLoaded && instances.length > 0 ? (
                  <span className="inline-flex h-5 items-center gap-1.5 rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                    <span className="h-1.5 w-1.5 rounded-full bg-success" />
                    {t("rds.instances.loaded")}
                  </span>
                ) : undefined
              }
            />
            <div className="min-h-0 max-h-[360px] flex-1 overflow-y-auto @[1000px]/workbench:max-h-none">
              {loadingInstances && instances.length === 0 ? (
                <div className="flex items-center justify-center gap-2 px-3 py-6 text-[12px] text-muted-foreground">
                  <Spinner />
                  <span>{t("rds.instances.loading")}</span>
                </div>
              ) : instances.length > 0 ? (
                <ul className="divide-y divide-line">
                  {instances.map((instance) => {
                    const active = selectedId === instance.dbInstanceId;
                    return (
                      <li key={instance.dbInstanceId} className={active ? "bg-panel-2/80" : ""}>
                        <button
                          type="button"
                          onClick={() => handleSelect(instance)}
                          className="relative block w-full px-4 py-3 text-left outline-none transition-colors hover:bg-panel-2/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                        >
                          {active ? (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-3 left-0 top-3 w-[2px] rounded-full bg-primary"
                            />
                          ) : null}
                          <div className="flex items-center justify-between gap-2">
                            <span className={`truncate text-[13px] ${active ? "font-semibold text-ink" : "font-medium text-ink-2"}`}>
                              {instance.description}
                            </span>
                            <span
                              className={`inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-[10px] font-medium ${
                                instance.status === "Running"
                                  ? "bg-success-wash text-success"
                                  : "bg-panel-3 text-muted-foreground"
                              }`}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                              {t(instance.status === "Running" ? "rds.status.running" : "rds.status.other")}
                            </span>
                          </div>
                          <p className="mt-1 truncate font-mono text-[11px] text-muted-foreground">{instance.dbInstanceId}</p>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="flex min-w-0 items-center gap-1.5 truncate">
                              <span className="truncate">
                                {instance.engineVersion ? `${instance.engine} ${instance.engineVersion}` : instance.engine}
                              </span>
                              {instance.dbInstanceClass ? (
                                <span className="shrink-0 truncate font-mono text-[10px] text-faint">
                                  {instance.dbInstanceClass}
                                </span>
                              ) : null}
                            </span>
                            <span className="shrink-0 font-mono text-[11px]">
                              {instance.storageGb === null ? "—" : `${instance.storageGb} GB`}
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : instancesLoaded ? (
                <div className="p-3">
                  <EmptyState title={t("rds.instances.empty")} description={t("rds.instances.emptyBody")} compact />
                </div>
              ) : (
                <div className="p-3">
                  <EmptyState title={t("rds.instances.idleTitle")} description={t("rds.instances.idleBody")} compact />
                </div>
              )}
            </div>
            <div className="flex shrink-0 items-center justify-between gap-2 border-t border-line bg-code/60 px-4 py-2.5 text-[11px] text-muted-foreground">
              <span>{t("rds.instances.footer", { count: instances.length })}</span>
              <span className="font-mono text-[11px]">{region.trim() || "—"}</span>
            </div>
          </Panel>

          <AiAssistBar
            t={t}
            ai={ai}
            compact
            testId="rds-ai-bar"
            heading={t("rds.ai.heading")}
            context={[region.trim() || "—", session?.profile ?? "—", selectedId ?? "—"]}
            suggestions={[
              {
                id: "assess",
                title: t("rds.ai.assess.title"),
                prompt: t("rds.ai.assess.prompt", {
                  region: region.trim() || "—",
                  profile: session?.profile ?? "—",
                  instance: selectedId ?? "—",
                  summary: attribute
                    ? `maxConnections=${attribute.maxConnections ?? "—"}, maxIops=${attribute.maxIops ?? "—"}, storage=${attribute.storage ?? "—"}`
                    : "—",
                }),
              },
            ]}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3 @[1000px]/workbench:col-span-8">
          {selectedId ? (
            <Panel className="flex min-h-0 flex-1 flex-col">
              <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <h3 className="truncate text-[14px] font-semibold text-ink">
                    {selectedInstance?.description ?? attribute?.description ?? selectedId}
                  </h3>
                  <span className="truncate font-mono text-[12px] text-muted-foreground">{selectedId}</span>
                  {selectedInstance ? (
                    <span
                      className={`inline-flex h-5 items-center gap-1.5 rounded-full px-2 text-[10px] font-medium ${
                        selectedInstance.status === "Running"
                          ? "bg-success-wash text-success"
                          : "bg-panel-3 text-muted-foreground"
                      }`}
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-current" />
                      {t(selectedInstance.status === "Running" ? "rds.status.running" : "rds.status.other")}
                    </span>
                  ) : null}
                </div>
                <span className="shrink-0 text-[12px] text-muted-foreground">DescribeDBInstanceAttribute</span>
              </div>

              <div className="px-4 py-4">
                <div className="grid shrink-0 grid-cols-1 gap-2 rounded-control bg-code px-3 py-3 @[520px]/workbench:grid-cols-3 @[520px]/workbench:divide-x @[520px]/workbench:divide-line">
                  <div className="@[520px]/workbench:px-2">
                    <p className="text-[12px] text-muted-foreground">{t("rds.detail.class")}</p>
                    <p className="mt-1 truncate font-mono text-[13px] font-medium text-ink">
                      {attribute?.dbInstanceClass ?? selectedInstance?.dbInstanceClass ?? "—"}
                    </p>
                  </div>
                  <div className="@[520px]/workbench:px-2">
                    <p className="text-[12px] text-muted-foreground">{t("rds.detail.engine")}</p>
                    <p className="mt-1 truncate text-[13px] font-medium text-ink">
                      {attribute?.engine ?? selectedInstance?.engine ?? "—"}
                      {attribute?.engineVersion ?? selectedInstance?.engineVersion
                        ? ` ${attribute?.engineVersion ?? selectedInstance?.engineVersion}`
                        : ""}
                    </p>
                  </div>
                  <div className="@[520px]/workbench:px-2">
                    <p className="text-[12px] text-muted-foreground">{t("rds.detail.storage")}</p>
                    <p className="mt-1 truncate font-mono text-[13px] font-medium text-ink">
                      {attribute?.storage != null
                        ? `${attribute.storage} GB`
                        : selectedInstance?.storageGb != null
                          ? `${selectedInstance.storageGb} GB`
                          : "—"}
                    </p>
                  </div>
                </div>
              </div>

              <div className="border-t border-line px-4 pb-4 pt-3">
                {detailLoading && !attribute ? (
                  <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                    <Spinner />
                    <span>{t("rds.detail.loading")}</span>
                  </div>
                ) : (
                  <KeyValueGrid items={attributeItems(attribute, selectedInstance, t)} cols={2} />
                )}
              </div>
              <p className="flex shrink-0 items-center gap-2 border-t border-line bg-code/50 px-4 py-2.5 text-[12px] text-muted-foreground">
                <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-faint" />
                {t("rds.readOnlyHint")}
              </p>
            </Panel>
          ) : (
            <Panel className="flex min-h-[260px] items-center justify-center p-6">
              <EmptyState title={t("rds.instances.idleTitle")} description={t("rds.instances.idleBody")} compact />
            </Panel>
          )}
        </div>
      </div>
    </div>
  );
}
