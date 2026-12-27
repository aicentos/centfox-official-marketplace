import { useState } from "react";
import {
  SLS_TIME_RANGES,
  buildGetLogsV2Args,
  buildListLogStoresArgs,
  buildListProjectsArgs,
  formatSlsTime,
  parseGetLogsV2,
  parseSlsLogStores,
  parseSlsProjects,
  slsRangeSeconds,
  type SlsLogsResult,
  type SlsTimeRangeId,
} from "../../../domain/sls";
import { scalarText } from "../../../domain/values";
import type { AliyunRuntime } from "../../../shared/aliyun-runtime";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass, selectClass } from "../../../shared/components/field";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { WorkbenchShell } from "../../../shared/components/workbench-shell";
import { useAliyunConnection } from "../../../shared/hooks/use-aliyun-connection";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";
import type { JsonRecord } from "../../../domain/values";

function logColumns(columns: string[]): DataTableColumn<JsonRecord>[] {
  return columns.map((column) => ({
    key: column,
    header: column,
    mono: true,
    render: (row: JsonRecord) => {
      const value = row[column];
      const text = column === "__time__" ? formatSlsTime(value) : scalarText(value);
      return (
        <span className="block max-w-[320px] truncate text-[11px]" title={text}>
          {text || "—"}
        </span>
      );
    },
  }));
}

export function SlsWorkbench({ runtime, notify, t }: ProductWorkbenchProps & { runtime: AliyunRuntime }) {
  const { connection, checking, refresh } = useAliyunConnection(runtime);
  const [region, setRegion] = useRegion(connection);
  const ready = Boolean(connection?.installed && connection.configured);
  const { error, report, clear } = useWorkbenchError(notify, t);

  const [projects, setProjects] = useState<string[]>([]);
  const [projectsLoaded, setProjectsLoaded] = useState(false);
  const [loadingProjects, setLoadingProjects] = useState(false);
  const [project, setProject] = useState("");

  const [logstores, setLogstores] = useState<string[]>([]);
  const [logstoresLoaded, setLogstoresLoaded] = useState(false);
  const [loadingLogstores, setLoadingLogstores] = useState(false);
  const [logstore, setLogstore] = useState("");

  const [query, setQuery] = useState("*");
  const [timeRange, setTimeRange] = useState<SlsTimeRangeId>("15m");
  const [searching, setSearching] = useState(false);
  const [result, setResult] = useState<SlsLogsResult | null>(null);

  function resetQueryState() {
    setLogstores([]);
    setLogstoresLoaded(false);
    setLogstore("");
    setResult(null);
  }

  function handleRegionChange(value: string) {
    setRegion(value);
    setProjects([]);
    setProjectsLoaded(false);
    setProject("");
    resetQueryState();
    clear();
  }

  function handleProjectChange(value: string) {
    setProject(value);
    resetQueryState();
    clear();
  }

  async function handleLoadProjects() {
    if (!ready || !region.trim() || loadingProjects) return;
    clear();
    setLoadingProjects(true);
    const args = buildListProjectsArgs({ region: region.trim() });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 30_000 });
    setLoadingProjects(false);
    setProjectsLoaded(true);
    if (!response.ok) {
      setProjects([]);
      report(response.error, "sls.error.projects");
      return;
    }
    const parsed = parseSlsProjects(response.data);
    setProjects(parsed);
    if (!parsed.includes(project)) {
      setProject(parsed[0] ?? "");
      resetQueryState();
    }
  }

  async function handleLoadLogStores() {
    if (!ready || !region.trim() || !project.trim() || loadingLogstores) return;
    clear();
    setLoadingLogstores(true);
    const args = buildListLogStoresArgs({ project: project.trim(), region: region.trim() });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 30_000 });
    setLoadingLogstores(false);
    setLogstoresLoaded(true);
    if (!response.ok) {
      setLogstores([]);
      setLogstore("");
      setResult(null);
      report(response.error, "sls.error.logstores");
      return;
    }
    const parsed = parseSlsLogStores(response.data);
    setLogstores(parsed);
    setLogstore((current) => (parsed.includes(current) ? current : parsed[0] ?? ""));
    setResult(null);
  }

  async function handleQuery() {
    if (!ready || !region.trim() || !project.trim() || !logstore.trim() || searching) return;
    clear();
    setSearching(true);
    const to = Math.floor(Date.now() / 1000);
    const from = to - slsRangeSeconds(timeRange);
    const args = buildGetLogsV2Args({
      project: project.trim(),
      logstore: logstore.trim(),
      from,
      to,
      query: query.trim() || "*",
      region: region.trim(),
    });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 60_000 });
    setSearching(false);
    if (!response.ok) {
      setResult(null);
      report(response.error, "sls.error.query");
      return;
    }
    setResult(parseGetLogsV2(response.data));
  }

  const canQuery = ready && Boolean(region.trim()) && Boolean(project.trim()) && Boolean(logstore.trim());

  return (
    <WorkbenchShell
      t={t}
      iconLabel="SLS"
      title={t("sls.title")}
      subtitle={t("sls.subtitle")}
      connection={connection}
      checking={checking}
      onRefreshConnection={() => void refresh(true)}
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-wrap items-end gap-3">
          <RegionField
            t={t}
            id="acw-sls-region"
            value={region}
            onChange={handleRegionChange}
            disabled={checking || !connection?.installed}
          />
          <Button
            variant="primary"
            loading={loadingProjects}
            disabled={!ready || !region.trim()}
            onClick={() => void handleLoadProjects()}
          >
            {t("sls.projects.load")}
          </Button>
        </section>

        {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-3">
          <div className="flex flex-wrap items-end gap-2">
            <Field
              label={t("sls.project.label")}
              htmlFor="acw-sls-project"
              className="min-w-[160px] flex-1"
              hint={projectsLoaded && projects.length === 0 ? t("sls.projects.empty") : undefined}
            >
              {projects.length > 0 ? (
                <select
                  id="acw-sls-project"
                  value={project}
                  onChange={(event) => handleProjectChange(event.target.value)}
                  disabled={checking || !connection?.installed}
                  className={selectClass}
                >
                  {projects.map((name) => (
                    <option key={name} value={name}>
                      {name}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  id="acw-sls-project"
                  type="text"
                  value={project}
                  onChange={(event) => handleProjectChange(event.target.value)}
                  placeholder={t("sls.project.placeholder")}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={checking || !connection?.installed}
                  className={`${controlClass} font-mono`}
                />
              )}
            </Field>
            <Button
              variant="secondary"
              loading={loadingLogstores}
              disabled={!ready || !region.trim() || !project.trim()}
              onClick={() => void handleLoadLogStores()}
            >
              {t("sls.logstores.load")}
            </Button>
          </div>

          <Field
            label={t("sls.logstore.label")}
            htmlFor="acw-sls-logstore"
            hint={logstoresLoaded && logstores.length === 0 ? t("sls.logstores.empty") : undefined}
          >
            <select
              id="acw-sls-logstore"
              value={logstore}
              onChange={(event) => {
                setLogstore(event.target.value);
                setResult(null);
              }}
              disabled={checking || !connection?.installed || logstores.length === 0}
              className={selectClass}
            >
              {logstores.length === 0 ? (
                <option value="">{t("sls.logstore.placeholder")}</option>
              ) : (
                logstores.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))
              )}
            </select>
          </Field>

          <div className="flex flex-wrap items-end gap-2 border-t border-border pt-3">
            <Field
              label={t("sls.query.label")}
              htmlFor="acw-sls-query"
              className="min-w-[160px] flex-1"
              hint={t("sls.query.hint")}
            >
              <input
                id="acw-sls-query"
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleQuery();
                }}
                placeholder="* | SELECT ..."
                autoComplete="off"
                spellCheck={false}
                disabled={checking || !connection?.installed}
                className={`${controlClass} font-mono`}
              />
            </Field>
            <Field label={t("sls.range.label")} htmlFor="acw-sls-range" className="w-full @[360px]/workbench:w-[140px]">
              <select
                id="acw-sls-range"
                value={timeRange}
                onChange={(event) => setTimeRange(event.target.value as SlsTimeRangeId)}
                disabled={checking || !connection?.installed}
                className={selectClass}
              >
                {SLS_TIME_RANGES.map((range) => (
                  <option key={range.id} value={range.id}>
                    {t(`sls.range.${range.id}`)}
                  </option>
                ))}
              </select>
            </Field>
            <Button variant="primary" loading={searching} disabled={!canQuery} onClick={() => void handleQuery()}>
              {t("sls.query.action")}
            </Button>
          </div>
        </section>

        <section className="flex flex-col gap-2">
          <h3 className="text-[12px] font-semibold text-foreground">{t("sls.result.title")}</h3>
          {searching ? (
            <DataTable
              columns={[{ key: "placeholder", header: t("sls.result.title") }]}
              rows={[]}
              rowKey={() => "loading"}
              loading
              loadingLabel={t("sls.result.loading")}
            />
          ) : result ? (
            <>
              <ResultSummary
                items={[
                  { label: t("sls.result.count"), value: String(result.meta.count) },
                  { label: t("sls.result.returned"), value: String(result.meta.returnedRows) },
                  { label: t("sls.result.progress"), value: result.meta.progress },
                ]}
              />
              <p className="text-[11px] leading-4 text-muted-foreground">{t("sls.result.limitHint")}</p>
              {result.rows.length > 0 ? (
                <DataTable
                  columns={logColumns(result.columns)}
                  rows={result.rows}
                  rowKey={(_, index) => String(index)}
                  caption={t("sls.result.title")}
                  emptyLabel={t("sls.result.emptyTitle")}
                  maxHeightClass="max-h-[420px]"
                />
              ) : (
                <EmptyState title={t("sls.result.emptyTitle")} description={t("sls.result.emptyBody")} compact />
              )}
            </>
          ) : (
            <EmptyState title={t("sls.result.idleTitle")} description={t("sls.result.idleBody")} compact />
          )}
        </section>
      </div>
    </WorkbenchShell>
  );
}
