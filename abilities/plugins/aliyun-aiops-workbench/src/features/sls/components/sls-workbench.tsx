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
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass, selectClass } from "../../../shared/components/field";
import { Panel } from "../../../shared/components/panel";
import { PanelHeader } from "../../../shared/components/panel-header";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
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

export function SlsWorkbench({ runtime, notify, t, defaultRegion, session, ai }: ProductWorkbenchProps) {
  const [region, setRegion] = useRegion(defaultRegion);
  const ready = true;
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
    <div className="@container/workbench flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <RegionField
          t={t}
          id="acw-sls-region"
          value={region}
          onChange={handleRegionChange}
          disabled={false}
        />
        <Button
          variant="secondary"
          loading={loadingProjects}
          disabled={!ready || !region.trim()}
          onClick={() => void handleLoadProjects()}
        >
          {t("sls.projects.load")}
        </Button>
      </div>

      {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

      <Panel className="shrink-0">
        <div className="flex flex-wrap items-end gap-3 px-4 py-3">
          <Field
            label={t("sls.project.label")}
            htmlFor="acw-sls-project"
            className="w-full @[420px]/workbench:w-[180px] @[420px]/workbench:shrink-0"
            hint={projectsLoaded && projects.length === 0 ? t("sls.projects.empty") : undefined}
          >
            {projects.length > 0 ? (
              <select
                id="acw-sls-project"
                value={project}
                onChange={(event) => handleProjectChange(event.target.value)}
                disabled={false}
                className={`${selectClass} h-9 font-mono text-[12px]`}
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
                disabled={false}
                className={`${controlClass} h-9 font-mono text-[12px]`}
              />
            )}
          </Field>

          <div className="w-full @[420px]/workbench:w-[168px] @[420px]/workbench:shrink-0">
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
                disabled={logstores.length === 0}
                className={`${selectClass} h-9 font-mono text-[12px]`}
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
          </div>

          <Field label={t("sls.query.label")} htmlFor="acw-sls-query" className="min-w-[180px] flex-1" hint={t("sls.query.hint")}>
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
              disabled={false}
              className={`${controlClass} h-9 font-mono text-[12px]`}
            />
          </Field>

          <Field label={t("sls.range.label")} htmlFor="acw-sls-range" className="w-full @[420px]/workbench:w-[140px] @[420px]/workbench:shrink-0">
            <select
              id="acw-sls-range"
              value={timeRange}
              onChange={(event) => setTimeRange(event.target.value as SlsTimeRangeId)}
              disabled={false}
              className={`${selectClass} h-9 text-[12px]`}
            >
              {SLS_TIME_RANGES.map((range) => (
                <option key={range.id} value={range.id}>
                  {t(`sls.range.${range.id}`)}
                </option>
              ))}
            </select>
          </Field>

          <div className="flex shrink-0 items-center gap-2">
            <Button
              variant="secondary"
              loading={loadingLogstores}
              disabled={!ready || !region.trim() || !project.trim()}
              onClick={() => void handleLoadLogStores()}
              className="h-9"
            >
              {t("sls.logstores.load")}
            </Button>
            <Button variant="primary" loading={searching} disabled={!canQuery} onClick={() => void handleQuery()} className="h-9">
              {t("sls.query.action")}
            </Button>
          </div>
        </div>
      </Panel>

      <div className="grid min-h-0 grid-cols-1 gap-3 @[980px]/workbench:grid-cols-12">
        <div className="flex min-w-0 flex-col gap-3 @[980px]/workbench:col-span-3">
          <Panel className="shrink-0">
            <PanelHeader title={t("sls.project.label")} meta={projects.length > 0 ? String(projects.length) : undefined} />
            <div className="max-h-[180px] overflow-y-auto">
              {loadingProjects && projects.length === 0 ? (
                <div className="flex items-center gap-2 px-3.5 py-3 text-[12px] text-muted-foreground">
                  <Spinner />
                  <span>{t("common.loading")}</span>
                </div>
              ) : projects.length > 0 ? (
                <ul className="divide-y divide-line">
                  {projects.map((name) => {
                    const active = name === project;
                    return (
                      <li key={name} className={active ? "bg-panel-2/70" : ""}>
                        <button
                          type="button"
                          onClick={() => handleProjectChange(name)}
                          className="relative flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left outline-none transition-colors hover:bg-panel-2/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                        >
                          {active ? (
                            <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-[2px] rounded-full bg-primary" />
                          ) : null}
                          <span className={`truncate font-mono text-[12px] ${active ? "font-medium text-ink" : "text-ink-2"}`}>
                            {name}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-3.5 py-3 text-[11px] text-muted-foreground">
                  {projectsLoaded ? t("sls.projects.empty") : t("sls.projects.idle")}
                </p>
              )}
            </div>
          </Panel>

          <Panel className="flex min-h-0 flex-1 flex-col">
            <PanelHeader title={t("sls.logstore.label")} meta={project || "—"} />
            <div className="min-h-0 max-h-[260px] flex-1 overflow-y-auto">
              {loadingLogstores && logstores.length === 0 ? (
                <div className="flex items-center gap-2 px-3.5 py-3 text-[12px] text-muted-foreground">
                  <Spinner />
                  <span>{t("common.loading")}</span>
                </div>
              ) : logstores.length > 0 ? (
                <ul className="divide-y divide-line">
                  {logstores.map((name) => {
                    const active = name === logstore;
                    return (
                      <li key={name} className={active ? "bg-panel-2/70" : ""}>
                        <button
                          type="button"
                          onClick={() => {
                            setLogstore(name);
                            setResult(null);
                          }}
                          className="relative flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left outline-none transition-colors hover:bg-panel-2/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                        >
                          {active ? (
                            <span aria-hidden="true" className="absolute bottom-2 left-0 top-2 w-[2px] rounded-full bg-primary" />
                          ) : null}
                          <span className={`truncate font-mono text-[12px] ${active ? "font-medium text-ink" : "text-ink-2"}`}>
                            {name}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="px-3.5 py-3 text-[11px] text-muted-foreground">
                  {logstoresLoaded ? t("sls.logstores.empty") : t("sls.logstores.idle")}
                </p>
              )}
            </div>
            <p className="flex shrink-0 items-center gap-2 border-t border-line px-3.5 py-2.5 text-[11px] text-muted-foreground">
              {t("sls.selection.hint")}
            </p>
          </Panel>
        </div>

        <div className="flex min-w-0 flex-col gap-3 @[980px]/workbench:col-span-9">
          <Panel className="flex min-h-0 flex-1 flex-col">
            <PanelHeader
              title={t("sls.result.title")}
              meta={project || logstore ? `${project || "—"} / ${logstore || "—"}` : undefined}
              actions={
                <>
                  <span className="font-mono text-[11px] text-muted-foreground">get-logs-v2</span>
                  {result ? (
                    <span className="inline-flex h-5 items-center gap-1.5 rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                      <span className="h-1.5 w-1.5 rounded-full bg-success" />
                      {t("sls.result.done")}
                    </span>
                  ) : null}
                </>
              }
            />
            <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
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
            </div>
            <p className="flex shrink-0 items-center justify-between border-t border-line px-4 py-2.5 text-[11px] text-muted-foreground">
              <span>{t("sls.result.limitHint")}</span>
              <span className="font-mono text-[11px]">{region.trim() || "—"}</span>
            </p>
          </Panel>

          <AiAssistBar
            t={t}
            ai={ai}
            compact
            testId="sls-ai-bar"
            heading={t("sls.ai.heading")}
            context={[region.trim() || "—", project || "—", logstore || "—", session?.profile ?? "—"]}
            suggestions={[
              {
                id: "analyze",
                title: t("sls.ai.analyze.title"),
                prompt: t("sls.ai.analyze.prompt", {
                  region: region.trim() || "—",
                  profile: session?.profile ?? "—",
                  project: project.trim() || "—",
                  logstore: logstore.trim() || "—",
                }),
              },
            ]}
          />
        </div>
      </div>
    </div>
  );
}
