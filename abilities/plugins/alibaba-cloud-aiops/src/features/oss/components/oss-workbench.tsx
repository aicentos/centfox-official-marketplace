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
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function bucketColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<OssBucket>[] {
  return [
    { key: "name", header: t("oss.column.bucket"), mono: true, render: (row) => <span className="font-medium text-foreground">{row.name}</span> },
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
          <span className="break-all font-mono text-[11px] text-foreground">{row.key}</span>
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

export function OssWorkbench({ runtime, notify, t, defaultRegion, session, ai }: ProductWorkbenchProps) {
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
    <div className="@container/workbench flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        <section className="flex flex-wrap items-end gap-3">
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
        </section>

        {error ? <ErrorNotice error={error} t={t} extraHint={errorExtraHint} onDismiss={clear} /> : null}

        <AiAssistBar
          t={t}
          ai={ai}
          compact
          testId="oss-ai-bar"
          heading={t("oss.ai.heading")}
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

        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-semibold text-foreground">{t("oss.buckets.title")}</h3>
          {buckets.length > 0 ? (
            <>
              <ResultSummary items={[{ label: t("oss.buckets.count"), value: String(buckets.length) }]} />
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
              />
            </>
          ) : loadingBuckets ? (
            <DataTable
              columns={bucketColumns(t)}
              rows={[]}
              rowKey={(bucket) => bucket.name}
              loading
              loadingLabel={t("oss.buckets.loading")}
            />
          ) : bucketsLoaded ? (
            <EmptyState title={t("oss.buckets.empty")} description={t("oss.buckets.emptyBody")} compact />
          ) : (
            <EmptyState title={t("oss.buckets.idleTitle")} description={t("oss.buckets.idleBody")} compact />
          )}
        </section>

        {selectedBucket ? (
          <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="truncate font-mono text-[12px] font-semibold text-foreground">{selectedBucket.name}</h3>
                <p className="mt-0.5 text-[11px] text-muted-foreground">
                  {selectedBucket.location} · {selectedBucket.storageClass}
                </p>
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
              <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                <Spinner />
                <span>{t("oss.stat.loading")}</span>
              </div>
            ) : bucketStat ? (
              <ResultSummary
                items={[
                  { label: t("oss.stat.objects"), value: bucketStat.objectCount === null ? "—" : bucketStat.objectCount.toLocaleString("en-US") },
                  { label: t("oss.stat.storage"), value: formatBytes(bucketStat.storageBytes) },
                  { label: t("oss.stat.multipart"), value: bucketStat.multipartUploadCount === null ? "—" : String(bucketStat.multipartUploadCount) },
                  { label: t("oss.stat.lastModified"), value: bucketStat.lastModifiedTime ?? "—" },
                ]}
              />
            ) : null}

            <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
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
                  className={`${controlClass} font-mono`}
                />
              </Field>
              <Button
                variant="primary"
                loading={loadingObjects}
                disabled={!ready || !region.trim()}
                onClick={() => void handleListObjects()}
              >
                {t("oss.objects.load")}
              </Button>
            </div>
          </section>
        ) : null}

        {selectedBucket ? (
          <section className="flex flex-col gap-2">
            <h3 className="text-[12px] font-semibold text-foreground">{t("oss.objects.title")}</h3>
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
          </section>
        ) : null}

        <p className="text-[11px] leading-4 text-muted-foreground">{t("oss.ossutilHint")}</p>
      </div>
    </div>
  );
}
