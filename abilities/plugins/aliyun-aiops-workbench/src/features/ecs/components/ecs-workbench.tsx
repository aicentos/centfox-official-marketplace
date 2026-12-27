import { useRef, useState } from "react";
import {
  buildDescribeDisksArgs,
  buildDescribeInstanceAttributeArgs,
  buildDescribeInstanceStatusArgs,
  buildDescribeInstancesArgs,
  parseEcsDisks,
  parseEcsInstanceDetail,
  parseEcsInstances,
  type EcsDisk,
  type EcsInstance,
  type EcsInstanceDetail,
} from "../../../domain/ecs";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { controlClass } from "../../../shared/components/field";
import { KeyValueGrid } from "../../../shared/components/key-value-grid";
import { Panel } from "../../../shared/components/panel";
import { PanelHeader } from "../../../shared/components/panel-header";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function specText(instance: EcsInstance): string {
  const cpu = instance.cpu === null ? null : `${instance.cpu} vCPU`;
  const memory = instance.memoryMb === null ? null : `${instance.memoryMb} MB`;
  const parts = [cpu, memory].filter(Boolean);
  return parts.length > 0 ? parts.join(" / ") : "—";
}

function ipText(instance: EcsInstance): string {
  const ips = instance.publicIps.length > 0 ? instance.publicIps : instance.eipAddress ? [instance.eipAddress] : [];
  return ips.length > 0 ? ips.join(", ") : "—";
}

function diskColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<EcsDisk>[] {
  return [
    { key: "diskId", header: t("ecs.column.diskId"), mono: true },
    { key: "name", header: t("ecs.column.name") },
    { key: "sizeGb", header: t("ecs.column.sizeGb"), align: "right", render: (row) => (row.sizeGb === null ? "—" : String(row.sizeGb)) },
    { key: "category", header: t("ecs.column.category") },
    { key: "type", header: t("ecs.column.diskType") },
    { key: "status", header: t("ecs.column.status") },
    { key: "device", header: t("ecs.column.device"), mono: true },
  ];
}

function detailItems(detail: EcsInstanceDetail | null, fallback: EcsInstance | null, t: ProductWorkbenchProps["t"]) {
  const publicIps = detail && detail.publicIps.length > 0 ? detail.publicIps : fallback?.publicIps ?? [];
  const privateIps = detail && detail.privateIps.length > 0 ? detail.privateIps : fallback?.privateIps ?? [];
  return [
    { label: t("ecs.detail.status"), value: detail?.status ?? fallback?.status ?? "—" },
    { label: t("ecs.detail.health"), value: detail?.healthStatus ?? "—" },
    { label: t("ecs.detail.instanceType"), value: detail?.instanceType ?? fallback?.instanceType ?? "—", mono: true },
    { label: t("ecs.detail.os"), value: detail?.osName ?? detail?.osType ?? fallback?.osType ?? "—" },
    {
      label: t("ecs.detail.cpu"),
      value: detail?.cpu != null ? `${detail.cpu} vCPU` : fallback?.cpu != null ? `${fallback.cpu} vCPU` : "—",
    },
    {
      label: t("ecs.detail.memory"),
      value:
        detail?.memoryMb != null
          ? `${detail.memoryMb} MB`
          : fallback?.memoryMb != null
            ? `${fallback.memoryMb} MB`
            : "—",
    },
    { label: t("ecs.detail.publicIp"), value: publicIps.join(", ") || "—", mono: true },
    { label: t("ecs.detail.privateIp"), value: privateIps.join(", ") || "—", mono: true },
    { label: t("ecs.detail.vpc"), value: detail?.vpcId ?? fallback?.vpcId ?? "—", mono: true },
    { label: t("ecs.detail.vswitch"), value: detail?.vSwitchId ?? fallback?.vSwitchId ?? "—", mono: true },
    {
      label: t("ecs.detail.securityGroups"),
      value: (detail && detail.securityGroupIds.length > 0 ? detail.securityGroupIds : fallback?.securityGroupIds ?? []).join(", ") || "—",
      mono: true,
    },
    { label: t("ecs.detail.zone"), value: detail?.zoneId ?? fallback?.zoneId ?? "—", mono: true },
    { label: t("ecs.detail.chargeType"), value: detail?.chargeType ?? fallback?.chargeType ?? "—" },
    { label: t("ecs.detail.hostName"), value: detail?.hostName ?? "—", mono: true },
    { label: t("ecs.detail.created"), value: detail?.creationTime ?? fallback?.creationTime ?? "—" },
    { label: t("ecs.detail.expires"), value: detail?.expireTime ?? "—" },
  ];
}

export function EcsWorkbench({ runtime, notify, t, defaultRegion, session, ai }: ProductWorkbenchProps) {
  const [region, setRegion] = useRegion(defaultRegion);
  const ready = true;
  const { error, report, clear } = useWorkbenchError(notify, t);

  const [instances, setInstances] = useState<EcsInstance[]>([]);
  const [instancesLoaded, setInstancesLoaded] = useState(false);
  const [loadingInstances, setLoadingInstances] = useState(false);
  const [filter, setFilter] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<EcsInstanceDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const detailRequestRef = useRef(0);

  const [disks, setDisks] = useState<EcsDisk[]>([]);
  const [disksLoaded, setDisksLoaded] = useState(false);
  const [loadingDisks, setLoadingDisks] = useState(false);
  const diskRequestRef = useRef(0);

  function resetSelection() {
    detailRequestRef.current += 1;
    diskRequestRef.current += 1;
    setSelectedId(null);
    setDetail(null);
    setDetailLoading(false);
    setDisks([]);
    setDisksLoaded(false);
    setLoadingDisks(false);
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
    const args = buildDescribeInstancesArgs({ region: region.trim() });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 30_000 });
    setLoadingInstances(false);
    setInstancesLoaded(true);
    if (!result.ok) {
      setInstances([]);
      resetSelection();
      report(result.error, "ecs.error.instances");
      return;
    }
    setInstances(parseEcsInstances(result.data));
    resetSelection();
  }

  async function loadDetail(instanceId: string) {
    if (!ready || !region.trim()) return;
    const requestId = ++detailRequestRef.current;
    setDetailLoading(true);
    const attributeArgs = buildDescribeInstanceAttributeArgs({ region: region.trim(), instanceId });
    const statusArgs = buildDescribeInstanceStatusArgs({ region: region.trim(), instanceId });
    const [attributeResult, statusResult] = await Promise.all([
      runtime.runJson<unknown>(attributeArgs, { timeoutMs: 20_000 }),
      runtime.runJson<unknown>(statusArgs, { timeoutMs: 20_000 }),
    ]);
    if (requestId !== detailRequestRef.current) return;
    setDetailLoading(false);
    if (!attributeResult.ok) {
      setDetail(null);
      report(attributeResult.error, "ecs.error.detail");
      return;
    }
    if (!statusResult.ok) {
      report(statusResult.error, "ecs.error.detail");
    }
    setDetail(parseEcsInstanceDetail(attributeResult.data, statusResult.ok ? statusResult.data : null));
  }

  function handleSelect(instance: EcsInstance) {
    if (selectedId === instance.instanceId) return;
    clear();
    setSelectedId(instance.instanceId);
    setDetail(null);
    setDisks([]);
    setDisksLoaded(false);
    diskRequestRef.current += 1;
    void loadDetail(instance.instanceId);
  }

  async function loadDisks(instanceId: string) {
    if (!ready || !region.trim() || loadingDisks) return;
    clear();
    const requestId = ++diskRequestRef.current;
    setLoadingDisks(true);
    setDisksLoaded(true);
    const args = buildDescribeDisksArgs({ region: region.trim(), instanceId });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 20_000 });
    if (requestId !== diskRequestRef.current) return;
    setLoadingDisks(false);
    if (!result.ok) {
      setDisks([]);
      report(result.error, "ecs.error.disks");
      return;
    }
    setDisks(parseEcsDisks(result.data));
  }

  const normalizedFilter = filter.trim().toLowerCase();
  const filteredInstances = normalizedFilter
    ? instances.filter((instance) =>
        [instance.instanceId, instance.name, instance.instanceType, ...instance.publicIps, ...instance.privateIps, instance.eipAddress ?? ""]
          .join(" ")
          .toLowerCase()
          .includes(normalizedFilter),
      )
    : instances;
  const selectedInstance = selectedId ? instances.find((instance) => instance.instanceId === selectedId) ?? null : null;
  const runningCount = instances.filter((instance) => instance.status === "Running").length;

  return (
    <div className="@container/workbench flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-wrap items-end gap-3">
          <RegionField
            t={t}
            id="acw-ecs-region"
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
            {t("ecs.instances.load")}
          </Button>
        </div>
        {instances.length > 0 ? (
          <ResultSummary
            items={[
              { label: t("ecs.instances.count"), value: String(instances.length) },
              { label: t("ecs.instances.running"), value: String(runningCount) },
              { label: t("ecs.instances.shown"), value: String(filteredInstances.length) },
            ]}
          />
        ) : null}
      </div>

      {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

      <div className="grid min-h-0 grid-cols-1 gap-3 @[1000px]/workbench:grid-cols-12">
        <Panel className="flex min-h-0 flex-col @[1000px]/workbench:col-span-5">
          <PanelHeader
            title={t("ecs.instances.title")}
            meta={instances.length > 0 ? `${region.trim() || "—"} · ${instances.length}` : region.trim() || undefined}
            actions={
              instancesLoaded && instances.length > 0 ? (
                <span className="inline-flex h-5 items-center gap-1.5 rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  {t("ecs.instances.loaded")}
                </span>
              ) : undefined
            }
          />
          <div className="shrink-0 border-b border-line px-4 py-2.5">
            <label htmlFor="acw-ecs-filter" className="sr-only">
              {t("ecs.filter.label")}
            </label>
            <input
              id="acw-ecs-filter"
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder={t("ecs.filter.placeholder")}
              autoComplete="off"
              disabled={false}
              className={`${controlClass} h-8 text-[12px]`}
            />
          </div>

          <div className="min-h-0 max-h-[420px] flex-1 overflow-y-auto @[1000px]/workbench:max-h-none">
            {loadingInstances && instances.length === 0 ? (
              <div className="flex items-center justify-center gap-2 px-3 py-6 text-[12px] text-muted-foreground">
                <Spinner />
                <span>{t("ecs.instances.loading")}</span>
              </div>
            ) : instances.length > 0 ? (
              filteredInstances.length === 0 ? (
                <div className="p-3">
                  <EmptyState title={t("ecs.instances.filterEmpty")} description={t("ecs.filter.placeholder")} compact />
                </div>
              ) : (
                <ul className="divide-y divide-line">
                  {filteredInstances.map((instance) => {
                    const active = selectedId === instance.instanceId;
                    const running = instance.status === "Running";
                    return (
                      <li key={instance.instanceId} className={active ? "bg-panel-2/80" : ""}>
                        <button
                          type="button"
                          onClick={() => handleSelect(instance)}
                          className="relative block w-full px-4 py-2.5 text-left outline-none transition-colors hover:bg-panel-2/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                        >
                          {active ? (
                            <span
                              aria-hidden="true"
                              className="absolute bottom-2 left-0 top-2 w-[2px] rounded-full bg-primary"
                            />
                          ) : null}
                          <div className="flex items-center justify-between gap-2">
                            <span className={`truncate text-[13px] ${active ? "font-semibold text-ink" : "font-medium text-ink-2"}`}>
                              {instance.name}
                            </span>
                            <span
                              className={`inline-flex h-5 shrink-0 items-center gap-1.5 rounded-full px-2 text-[10px] font-medium ${
                                running ? "bg-success-wash text-success" : "bg-panel-3 text-muted-foreground"
                              }`}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-current" />
                              {t(running ? "ecs.status.running" : "ecs.status.stopped")}
                            </span>
                          </div>
                          <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                            <span className="truncate font-mono text-[11px]">{instance.instanceId}</span>
                            <span className="shrink-0 truncate">
                              {instance.instanceType} · <span className="font-mono">{ipText(instance)}</span>
                            </span>
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )
            ) : instancesLoaded ? (
              <div className="p-3">
                <EmptyState title={t("ecs.instances.empty")} description={t("ecs.instances.emptyBody")} compact />
              </div>
            ) : (
              <div className="p-3">
                <EmptyState title={t("ecs.instances.idleTitle")} description={t("ecs.instances.idleBody")} compact />
              </div>
            )}
          </div>
          <p className="shrink-0 border-t border-line px-4 py-2.5 text-[12px] text-muted-foreground">
            {t("ecs.instances.footer", { shown: filteredInstances.length, total: instances.length })}
          </p>
        </Panel>

        <div className="flex min-w-0 flex-col gap-3 @[1000px]/workbench:col-span-7">
          {selectedId ? (
            <>
              <Panel className="flex min-h-0 flex-col">
                <div className="flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-3 border-b border-line px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h3 className="truncate text-[13px] font-semibold text-ink">
                      {selectedInstance?.name ?? detail?.instanceName ?? selectedId}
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
                        {t(selectedInstance.status === "Running" ? "ecs.status.running" : "ecs.status.stopped")}
                      </span>
                    ) : null}
                  </div>
                  <Button
                    variant="secondary"
                    size="sm"
                    loading={loadingDisks}
                    disabled={!ready || !region.trim()}
                    onClick={() => void loadDisks(selectedId)}
                  >
                    {t("ecs.disks.action")}
                  </Button>
                </div>
                <div className="px-4 py-3.5">
                  {detailLoading && !detail ? (
                    <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                      <Spinner />
                      <span>{t("ecs.detail.loading")}</span>
                    </div>
                  ) : (
                    <div className="grid shrink-0 grid-cols-1 gap-2 rounded-control bg-code px-3 py-2.5 @[460px]/workbench:grid-cols-3 @[460px]/workbench:divide-x @[460px]/workbench:divide-line">
                      <div className="@[460px]/workbench:px-2">
                        <p className="text-[12px] text-muted-foreground">{t("ecs.detail.instanceType")}</p>
                        <p className="mt-1 truncate font-mono text-[13px] font-medium text-ink">
                          {detail?.instanceType ?? selectedInstance?.instanceType ?? "—"}
                        </p>
                      </div>
                      <div className="@[460px]/workbench:px-2">
                        <p className="text-[12px] text-muted-foreground">{t("ecs.detail.spec")}</p>
                        <p className="mt-1 truncate text-[13px] font-medium text-ink">
                          {selectedInstance ? specText(selectedInstance) : "—"}
                        </p>
                      </div>
                      <div className="@[460px]/workbench:px-2">
                        <p className="text-[12px] text-muted-foreground">{t("ecs.detail.zone")}</p>
                        <p className="mt-1 flex items-center gap-1.5 truncate font-mono text-[13px] font-medium text-ink">
                          <span
                            className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                              detail?.healthStatus === "Normal" ? "bg-success" : "bg-faint"
                            }`}
                          />
                          {detail?.zoneId ?? selectedInstance?.zoneId ?? "—"}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
                <div className="border-t border-line px-4 pb-4 pt-3">
                  <KeyValueGrid items={detailItems(detail, selectedInstance, t)} cols={2} />
                </div>
              </Panel>

              <Panel className="shrink-0">
                <PanelHeader
                  title={t("ecs.disks.title")}
                  meta={disksLoaded ? t("ecs.disks.count", { count: disks.length }) : selectedId}
                  actions={<span className="font-mono text-[11px] text-muted-foreground">DescribeDisks</span>}
                />
                <div className="p-3">
                  {loadingDisks && disks.length === 0 ? (
                    <DataTable
                      columns={diskColumns(t)}
                      rows={[]}
                      rowKey={(row) => row.diskId}
                      loading
                      loadingLabel={t("ecs.disks.loading")}
                    />
                  ) : disksLoaded ? (
                    <DataTable
                      columns={diskColumns(t)}
                      rows={disks}
                      rowKey={(row) => row.diskId}
                      caption={t("ecs.disks.title")}
                      loading={loadingDisks}
                      loadingLabel={t("ecs.disks.loading")}
                      emptyLabel={t("ecs.disks.empty")}
                      maxHeightClass="max-h-[240px]"
                    />
                  ) : (
                    <p className="text-[11px] leading-4 text-muted-foreground">{t("ecs.disks.hint")}</p>
                  )}
                </div>
              </Panel>
            </>
          ) : (
            <Panel className="flex min-h-[220px] items-center justify-center p-6">
              <EmptyState title={t("ecs.instances.idleTitle")} description={t("ecs.instances.idleBody")} compact />
            </Panel>
          )}

          <AiAssistBar
            t={t}
            ai={ai}
            compact
            testId="ecs-ai-bar"
            heading={t("ecs.ai.heading")}
            context={[region.trim() || "—", session?.profile ?? "—", selectedInstance?.instanceId ?? selectedId ?? "—"]}
            suggestions={[
              {
                id: "inspect",
                title: t("ecs.ai.inspect.title"),
                prompt: t("ecs.ai.inspect.prompt", {
                  region: region.trim() || "—",
                  profile: session?.profile ?? "—",
                  instance: selectedInstance
                    ? `${selectedInstance.instanceId} (${selectedInstance.name})`
                    : selectedId ?? "—",
                }),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
