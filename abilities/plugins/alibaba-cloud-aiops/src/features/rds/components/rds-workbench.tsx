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
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { KeyValueGrid } from "../../../shared/components/key-value-grid";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function instanceColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<RdsInstance>[] {
  return [
    {
      key: "description",
      header: t("rds.column.instance"),
      render: (row) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="font-medium text-foreground">{row.description}</span>
          <span className="font-mono text-[11px] text-muted-foreground">{row.dbInstanceId}</span>
        </div>
      ),
    },
    {
      key: "engine",
      header: t("rds.column.engine"),
      render: (row) => (row.engineVersion ? `${row.engine} ${row.engineVersion}` : row.engine),
    },
    { key: "dbInstanceClass", header: t("rds.column.class"), mono: true },
    { key: "status", header: t("rds.column.status") },
    { key: "storageGb", header: t("rds.column.storageGb"), align: "right", render: (row) => (row.storageGb === null ? "—" : String(row.storageGb)) },
    { key: "payType", header: t("rds.column.payType") },
    { key: "expireTime", header: t("rds.column.expireTime") },
  ];
}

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
  const selectedIndex = selectedId
    ? instances.findIndex((instance) => instance.dbInstanceId === selectedId)
    : null;

  return (
    <div className="@container/workbench flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        <section className="flex flex-wrap items-end gap-3">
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
        </section>

        {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

        <AiAssistBar
          t={t}
          ai={ai}
          compact
          testId="rds-ai-bar"
          heading={t("rds.ai.heading")}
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

        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-semibold text-foreground">{t("rds.instances.title")}</h3>
          {loadingInstances && instances.length === 0 ? (
            <DataTable
              columns={instanceColumns(t)}
              rows={[]}
              rowKey={(row) => row.dbInstanceId}
              loading
              loadingLabel={t("rds.instances.loading")}
            />
          ) : instances.length > 0 ? (
            <>
              <ResultSummary items={[{ label: t("rds.instances.count"), value: String(instances.length) }]} />
              <DataTable
                columns={instanceColumns(t)}
                rows={instances}
                rowKey={(row) => row.dbInstanceId}
                caption={t("rds.instances.title")}
                loading={loadingInstances}
                loadingLabel={t("rds.instances.loading")}
                emptyLabel={t("rds.instances.empty")}
                onRowClick={handleSelect}
                selectedIndex={selectedIndex}
              />
            </>
          ) : instancesLoaded ? (
            <EmptyState title={t("rds.instances.empty")} description={t("rds.instances.emptyBody")} compact />
          ) : (
            <EmptyState title={t("rds.instances.idleTitle")} description={t("rds.instances.idleBody")} compact />
          )}
        </section>

        {selectedId ? (
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <div className="min-w-0">
              <h3 className="truncate text-[12px] font-semibold text-foreground">
                {selectedInstance?.description ?? attribute?.description ?? selectedId}
              </h3>
              <p className="mt-0.5 truncate font-mono text-[11px] text-muted-foreground">{selectedId}</p>
            </div>
            {detailLoading && !attribute ? (
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <Spinner />
                <span>{t("rds.detail.loading")}</span>
              </div>
            ) : (
              <KeyValueGrid items={attributeItems(attribute, selectedInstance, t)} />
            )}
          </section>
        ) : null}

        <p className="text-[11px] leading-4 text-muted-foreground">{t("rds.readOnlyHint")}</p>
      </div>
    </div>
  );
}
