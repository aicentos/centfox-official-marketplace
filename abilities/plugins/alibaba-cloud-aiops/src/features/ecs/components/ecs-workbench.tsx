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
import { Field, controlClass } from "../../../shared/components/field";
import { KeyValueGrid } from "../../../shared/components/key-value-grid";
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

function instanceColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<EcsInstance>[] {
  return [
    {
      key: "name",
      header: t("ecs.column.name"),
      render: (row) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-foreground">{row.name}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{row.instanceId}</span>
        </div>
      ),
    },
    { key: "status", header: t("ecs.column.status") },
    { key: "instanceType", header: t("ecs.column.instanceType"), mono: true },
    { key: "spec", header: t("ecs.column.spec"), render: (row) => specText(row) },
    { key: "publicIp", header: t("ecs.column.publicIp"), mono: true, render: (row) => ipText(row) },
  ];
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
  const selectedIndex = selectedId ? filteredInstances.findIndex((instance) => instance.instanceId === selectedId) : null;

  return (
    <div className="@container/workbench flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        <section className="flex flex-wrap items-end gap-3">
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
        </section>

        {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

        <AiAssistBar
          t={t}
          ai={ai}
          compact
          testId="ecs-ai-bar"
          heading={t("ecs.ai.heading")}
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

        <section className="flex flex-col gap-2">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-foreground">{t("ecs.instances.title")}</h3>
            <Field label={t("ecs.filter.label")} htmlFor="acw-ecs-filter" className="w-full @[360px]/workbench:max-w-[220px]">
              <input
                id="acw-ecs-filter"
                type="search"
                value={filter}
                onChange={(event) => setFilter(event.target.value)}
                placeholder={t("ecs.filter.placeholder")}
                autoComplete="off"
                disabled={false}
                className={controlClass}
              />
            </Field>
          </div>
          {loadingInstances && instances.length === 0 ? (
            <DataTable
              columns={instanceColumns(t)}
              rows={[]}
              rowKey={(row) => row.instanceId}
              loading
              loadingLabel={t("ecs.instances.loading")}
            />
          ) : instances.length > 0 ? (
            <>
              <ResultSummary
                items={[
                  { label: t("ecs.instances.count"), value: String(instances.length) },
                  { label: t("ecs.instances.shown"), value: String(filteredInstances.length) },
                ]}
              />
              <DataTable
                columns={instanceColumns(t)}
                rows={filteredInstances}
                rowKey={(row) => row.instanceId}
                caption={t("ecs.instances.title")}
                loading={loadingInstances}
                loadingLabel={t("ecs.instances.loading")}
                emptyLabel={t("ecs.instances.filterEmpty")}
                onRowClick={handleSelect}
                selectedIndex={selectedIndex}
              />
            </>
          ) : instancesLoaded ? (
            <EmptyState title={t("ecs.instances.empty")} description={t("ecs.instances.emptyBody")} compact />
          ) : (
            <EmptyState title={t("ecs.instances.idleTitle")} description={t("ecs.instances.idleBody")} compact />
          )}
        </section>

        {selectedId ? (
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate text-[12px] font-semibold text-foreground">
                  {selectedInstance?.name ?? detail?.instanceName ?? selectedId}
                </h3>
                <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{selectedId}</p>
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

            {detailLoading && !detail ? (
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <Spinner />
                <span>{t("ecs.detail.loading")}</span>
              </div>
            ) : (
              <KeyValueGrid items={detailItems(detail, selectedInstance, t)} />
            )}

            {disksLoaded || loadingDisks ? (
              <div className="flex flex-col gap-2 border-t border-border pt-3">
                <h4 className="text-[12px] font-medium text-foreground">{t("ecs.disks.title")}</h4>
                {loadingDisks && disks.length === 0 ? (
                  <DataTable
                    columns={diskColumns(t)}
                    rows={[]}
                    rowKey={(row) => row.diskId}
                    loading
                    loadingLabel={t("ecs.disks.loading")}
                  />
                ) : (
                  <DataTable
                    columns={diskColumns(t)}
                    rows={disks}
                    rowKey={(row) => row.diskId}
                    caption={t("ecs.disks.title")}
                    loading={loadingDisks}
                    loadingLabel={t("ecs.disks.loading")}
                    emptyLabel={t("ecs.disks.empty")}
                  />
                )}
              </div>
            ) : null}
          </section>
        ) : null}
      </div>
    </div>
  );
}
