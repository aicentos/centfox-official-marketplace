import { useRef, useState } from "react";
import {
  buildBucketStatArgs,
  buildListBucketsArgs,
  buildListObjectsArgs,
  formatBytes,
  parseBucketStat,
  parseListBuckets,
  parseOssutilLs,
  type OssBucket,
  type OssBucketStat,
  type OssObjectEntry,
} from "../../../domain/oss";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass } from "../../../shared/components/field";
import { Panel } from "../../../shared/components/panel";
import { PanelHeader } from "../../../shared/components/panel-header";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function bucketColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<OssBucket>[] {
  return [
    { key: "name", header: t("oss.column.bucket"), mono: true, render: (row) => <span className="font-medium text-ink">{row.name}</span> },
    { key: "location", header: t("oss.column.location") },
    { key: "storageClass", header: t("oss.column.storageClass") },
    { key: "creationDate", header: t("oss.column.created") },
  ];
}

function objectColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<OssObjectEntry>[] {
  return [
    {
      key: "key",
      header: t("oss.column.object"),
      render: (row) => (
        <div className="flex min-w-0 flex-col gap-0.5">
          <span className="break-all font-mono text-[11px] text-ink">{row.key}</span>
          {row.isFolder ? <span className="text-[10px] uppercase tracking-wide text-muted-foreground">{t("oss.folderBadge")}</span> : null}
        </div>
      ),
    },
    { key: "sizeBytes", header: t("oss.column.size"), align: "right", render: (row) => (row.isFolder ? "—" : formatBytes(row.sizeBytes)) },
    { key: "lastModified", header: t("oss.column.modified"), mono: true, render: (row) => row.lastModified ?? "—" },
    {
      key: "storageClass",
      header: t("oss.column.class"),
      render: (row) => row.storageClass ?? "—",
    },
    {
      key: "raw",
      header: t("oss.column.raw"),
      render: (row) => (
        <span className="block max-w-[360px] truncate font-mono text-[11px] text-muted-foreground" title={row.raw}>
          {row.raw}
        </span>
      ),
    },
  ];
}

export function OssWorkbench({ runtime, notify, t, defaultRegion, session, ai, width }: ProductWorkbenchProps) {
  const wide = (width ?? 0) >= 780;
  const [region, setRegion] = useRegion(defaultRegion);
  const ready = true;
  const { error, report, clear } = useWorkbenchError(notify, t);

  const [buckets, setBuckets] = useState<OssBucket[]>([]);
  const [bucketsLoaded, setBucketsLoaded] = useState(false);
  const [loadingBuckets, setLoadingBuckets] = useState(false);
  const [selectedBucket, setSelectedBucket] = useState<OssBucket | null>(null);
  const [bucketStat, setBucketStat] = useState<OssBucketStat | null>(null);
  const [statLoading, setStatLoading] = useState(false);
  const statRequestRef = useRef(0);
  const bucketsRequestRef = useRef(0);

  const [prefix, setPrefix] = useState("");
  const [objects, setObjects] = useState<OssObjectEntry[]>([]);
  const [objectsQueried, setObjectsQueried] = useState(false);
  const [loadingObjects, setLoadingObjects] = useState(false);
  const objectRequestRef = useRef(0);

  function handleRegionChange(value: string) {
    setRegion(value);
    setBuckets([]);
    setBucketsLoaded(false);
    setSelectedBucket(null);
    setBucketStat(null);
    setObjects([]);
    setObjectsQueried(false);
    bucketsRequestRef.current += 1;
    statRequestRef.current += 1;
    objectRequestRef.current += 1;
    setLoadingBuckets(false);
    setStatLoading(false);
    setLoadingObjects(false);
    clear();
  }

  async function handleLoadBuckets() {
    if (!ready || !region.trim() || loadingBuckets) return;
    clear();
    const requestId = ++bucketsRequestRef.current;
    statRequestRef.current += 1;
    objectRequestRef.current += 1;
    setStatLoading(false);
    setLoadingObjects(false);
    setLoadingBuckets(true);
    const args = buildListBucketsArgs({ region: region.trim() });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 70_000 });
    if (requestId !== bucketsRequestRef.current) return;
    setLoadingBuckets(false);
    setBucketsLoaded(true);
    if (!result.ok) {
      setBuckets([]);
      setSelectedBucket(null);
      report(result.error, "oss.error.buckets");
      return;
    }
    const parsed = parseListBuckets(result.data);
    setBuckets(parsed);
    setSelectedBucket(null);
    setBucketStat(null);
    setObjects([]);
    setObjectsQueried(false);
  }

  async function loadBucketStat(bucket: OssBucket) {
    if (!ready || !region.trim()) return;
    const requestId = ++statRequestRef.current;
    setStatLoading(true);
    const args = buildBucketStatArgs({ bucket: bucket.name, region: region.trim() });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 30_000 });
    if (requestId !== statRequestRef.current) return;
    setStatLoading(false);
    if (!result.ok) {
      setBucketStat(null);
      report(result.error, "oss.error.stat");
      return;
    }
    setBucketStat(parseBucketStat(result.data));
  }

  function handleSelectBucket(bucket: OssBucket) {
    if (selectedBucket?.name === bucket.name) return;
    clear();
    setSelectedBucket(bucket);
    setBucketStat(null);
    setObjects([]);
    setObjectsQueried(false);
    setPrefix("");
    objectRequestRef.current += 1;
    void loadBucketStat(bucket);
  }

  async function handleListObjects() {
    if (!ready || !selectedBucket || !region.trim() || loadingObjects) return;
    clear();
    const requestId = ++objectRequestRef.current;
    setLoadingObjects(true);
    setObjectsQueried(true);
    const args = buildListObjectsArgs({ bucket: selectedBucket.name, prefix: prefix.trim(), region: region.trim() });
    const result = await runtime.run(args, { timeoutMs: 60_000 });
    if (requestId !== objectRequestRef.current) return;
    setLoadingObjects(false);
    if (!result.ok) {
      setObjects([]);
      report(result.error, "oss.error.objects");
      return;
    }
    const output = [result.stdout, result.stderr].filter((part) => part.trim()).join("\n");
    setObjects(parseOssutilLs(output, selectedBucket.name));
  }

  const selectedBucketIndex = selectedBucket
    ? buckets.findIndex((bucket) => bucket.name === selectedBucket.name)
    : null;
  const folderCount = objects.filter((entry) => entry.isFolder).length;
  const errorExtraHint =
    error && /ossutil/iu.test(error.message) ? t("oss.ossutilHint") : undefined;

  return (
    <div className="@container/workbench flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <RegionField
          t={t}
          id="acw-oss-region"
          value={region}
          onChange={handleRegionChange}
          disabled={false}
        />
        <Button
          variant="primary"
          loading={loadingBuckets}
          disabled={!ready || !region.trim()}
          onClick={() => void handleLoadBuckets()}
        >
          {t("oss.buckets.load")}
        </Button>
      </div>

      {error ? <ErrorNotice error={error} t={t} extraHint={errorExtraHint} onDismiss={clear} /> : null}

      <div className="grid min-h-0 gap-3" style={{ gridTemplateColumns: wide ? "repeat(12, minmax(0, 1fr))" : "1fr" }}>
        <Panel style={{ gridColumn: wide ? "span 4" : undefined }} className="flex min-h-0 flex-col">
          <PanelHeader
            title={t("oss.buckets.title")}
            meta={buckets.length > 0 ? t("oss.buckets.countValue", { count: buckets.length }) : undefined}
            actions={
              bucketsLoaded && buckets.length > 0 ? (
                <span className="inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  {t("oss.buckets.loaded")}
                </span>
              ) : undefined
            }
          />
          <div className="min-h-0 flex-1 overflow-y-auto p-3">
            {buckets.length > 0 ? (
              <>
                <ResultSummary items={[{ label: t("oss.buckets.count"), value: String(buckets.length) }]} />
                <div className="mt-2">
                  <DataTable
                    columns={bucketColumns(t)}
                    rows={buckets}
                    rowKey={(bucket) => bucket.name}
                    caption={t("oss.buckets.title")}
                    loading={loadingBuckets}
                    loadingLabel={t("oss.buckets.loading")}
                    emptyLabel={t("oss.buckets.empty")}
                    onRowClick={handleSelectBucket}
                    selectedIndex={selectedBucketIndex}
                    maxHeightClass="max-h-[360px]"
                  />
                </div>
              </>
            ) : loadingBuckets ? (
              <div className="flex items-center justify-center gap-2 py-6 text-[12px] text-muted-foreground">
                <Spinner />
                <span>{t("oss.buckets.loading")}</span>
              </div>
            ) : bucketsLoaded ? (
              <EmptyState title={t("oss.buckets.empty")} description={t("oss.buckets.emptyBody")} compact />
            ) : (
              <EmptyState title={t("oss.buckets.idleTitle")} description={t("oss.buckets.idleBody")} compact />
            )}
          </div>
          <div className="flex shrink-0 items-start gap-2 bg-code/50 px-3.5 py-2.5 text-[11px] leading-5 text-muted-foreground">
            <span className="mt-0.5 shrink-0 text-faint">i</span>
            <span>{t("oss.ossutilHint")}</span>
          </div>
        </Panel>

        <div style={{ gridColumn: wide ? "span 8" : undefined }} className="flex min-w-0 flex-col gap-3">
          {selectedBucket ? (
            <>
              <Panel className="shrink-0">
                <div className="flex min-h-11 flex-wrap items-center justify-between gap-3 px-4 py-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <h3 className="truncate font-mono text-[13px] font-medium text-ink">{selectedBucket.name}</h3>
                    <span className="inline-flex h-5 items-center rounded-full bg-panel-3 px-2 text-[10px] text-ink-2">
                      {selectedBucket.storageClass}
                    </span>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    loading={statLoading}
                    disabled={!ready}
                    onClick={() => void loadBucketStat(selectedBucket)}
                  >
                    {t("oss.stat.reload")}
                  </Button>
                </div>
                {statLoading && !bucketStat ? (
                  <div className="flex items-center gap-2 px-4 py-3 text-[12px] text-muted-foreground">
                    <Spinner />
                    <span>{t("oss.stat.loading")}</span>
                  </div>
                ) : bucketStat ? (
                  <div className="grid grid-cols-2 divide-y divide-line @[560px]/workbench:grid-cols-4 @[560px]/workbench:divide-x @[560px]/workbench:divide-y-0">
                    <StatCell label={t("oss.stat.objects")} value={bucketStat.objectCount === null ? "—" : bucketStat.objectCount.toLocaleString("en-US")} />
                    <StatCell label={t("oss.stat.storage")} value={formatBytes(bucketStat.storageBytes)} />
                    <StatCell label={t("oss.stat.multipart")} value={bucketStat.multipartUploadCount === null ? "—" : String(bucketStat.multipartUploadCount)} tone={bucketStat.multipartUploadCount ? "warning" : "normal"} />
                    <StatCell label={t("oss.stat.lastModified")} value={bucketStat.lastModifiedTime ?? "—"} mono />
                  </div>
                ) : (
                  <p className="px-4 py-3 text-[11px] text-muted-foreground">{selectedBucket.location} · {selectedBucket.storageClass}</p>
                )}
              </Panel>

              <Panel className="flex min-h-0 flex-col">
                <PanelHeader
                  title={t("oss.objects.title")}
                  meta={objects.length > 0 ? t("oss.objects.countValue", { count: objects.length, folders: folderCount }) : undefined}
                  actions={
                    <span className="inline-flex h-5 items-center rounded-full bg-primary-wash px-2 font-mono text-[10px] text-primary-ink">
                      ossutil
                    </span>
                  }
                />
                <div className="flex shrink-0 flex-wrap items-end gap-2 px-4 py-2.5">
                  <Field label={t("oss.objects.prefixLabel")} htmlFor="acw-oss-prefix" className="min-w-[160px] flex-1">
                    <input
                      id="acw-oss-prefix"
                      type="text"
                      value={prefix}
                      onChange={(event) => setPrefix(event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") void handleListObjects();
                      }}
                      placeholder={t("oss.objects.prefixPlaceholder")}
                      autoComplete="off"
                      spellCheck={false}
                      disabled={false}
                      className={`${controlClass} h-8 font-mono text-[11px]`}
                    />
                  </Field>
                  <Button
                    variant="primary"
                    size="sm"
                    loading={loadingObjects}
                    disabled={!ready || !region.trim()}
                    onClick={() => void handleListObjects()}
                    className="h-8"
                  >
                    {t("oss.objects.load")}
                  </Button>
                </div>

                <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
                  {loadingObjects && objects.length === 0 ? (
                    <DataTable
                      columns={objectColumns(t)}
                      rows={[]}
                      rowKey={(entry) => entry.uri}
                      loading
                      loadingLabel={t("oss.objects.loading")}
                    />
                  ) : objects.length > 0 ? (
                    <>
                      <ResultSummary
                        items={[
                          { label: t("oss.objects.count"), value: String(objects.length) },
                          { label: t("oss.objects.folders"), value: String(folderCount) },
                        ]}
                      />
                      <DataTable
                        columns={objectColumns(t)}
                        rows={objects}
                        rowKey={(entry, index) => `${entry.uri}-${index}`}
                        caption={t("oss.objects.title")}
                        loading={loadingObjects}
                        loadingLabel={t("oss.objects.loading")}
                        emptyLabel={t("oss.objects.empty")}
                        maxHeightClass="max-h-[320px]"
                      />
                    </>
                  ) : objectsQueried ? (
                    <EmptyState title={t("oss.objects.empty")} description={t("oss.objects.emptyBody")} compact />
                  ) : (
                    <EmptyState title={t("oss.objects.idleTitle")} description={t("oss.objects.idleBody")} compact />
                  )}
                </div>
                <p className="flex shrink-0 items-center justify-between px-4 py-2 text-[11px] text-muted-foreground">
                  <span>{t("oss.objects.footerCount", { count: objects.length })}</span>
                  <span className="font-mono text-[11px]">ossutil · {region.trim() || "—"}</span>
                </p>
              </Panel>
            </>
          ) : (
            <Panel className="flex min-h-[200px] items-center justify-center p-6">
              <EmptyState title={t("oss.buckets.idleTitle")} description={t("oss.buckets.idleBody")} compact />
            </Panel>
          )}

          <AiAssistBar
            t={t}
            ai={ai}
            compact
            testId="oss-ai-bar"
            heading={t("oss.ai.heading")}
            badge={selectedBucket?.name}
            context={[region.trim() || "—", session?.profile ?? "—", selectedBucket?.name ?? "—", prefix.trim() || "*"]}
            suggestions={[
              {
                id: "analyze",
                title: t("oss.ai.analyze.title"),
                prompt: t("oss.ai.analyze.prompt", {
                  region: region.trim() || "—",
                  profile: session?.profile ?? "—",
                  bucket: selectedBucket?.name ?? "—",
                  prefix: prefix.trim() || "*",
                  summary: bucketStat
                    ? `objects=${bucketStat.objectCount ?? "—"}, storage=${formatBytes(bucketStat.storageBytes)}, multipart=${bucketStat.multipartUploadCount ?? "—"}`
                    : "—",
                }),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}

function StatCell({
  label,
  value,
  mono = false,
  tone = "normal",
}: {
  label: string;
  value: string;
  mono?: boolean;
  tone?: "normal" | "warning";
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <p className="text-[12px] text-muted-foreground">{label}</p>
      <p
        className={`mt-1 truncate text-[21px] font-semibold leading-none tabular-nums ${
          tone === "warning" ? "text-warning" : "text-ink"
        } ${mono ? "font-mono text-[14px] leading-[22px]" : ""}`}
      >
        {value}
      </p>
    </div>
  );
}
