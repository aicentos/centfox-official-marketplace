import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DMS_DEFAULT_SQL,
  buildExecuteScriptArgs,
  buildGetActiveTenantArgs,
  buildSearchDatabaseArgs,
  parseActiveTenant,
  parseExecuteScriptResult,
  parseSearchDatabases,
  validateReadOnlySql,
  type DmsDatabase,
  type DmsResultSet,
  type DmsScriptResult,
  type SqlValidation,
} from "../../../domain/dms";
import { apiError, type PluginNotify } from "../../../shared/aliyun-runtime";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass, selectClass } from "../../../shared/components/field";
import { KeyValueGrid } from "../../../shared/components/key-value-grid";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";
import { SqlEditor } from "./sql-editor";

const SQL_TEMPLATES = [
  { id: "select", sql: "SELECT * FROM table LIMIT 20" },
  { id: "showTables", sql: "SHOW TABLES" },
  { id: "showCreate", sql: "SHOW CREATE TABLE" },
  { id: "explain", sql: "EXPLAIN" },
] as const;

interface ExecutionHistoryEntry {
  id: number;
  sql: string;
  status: "success" | "failed";
  durationMs: number;
  at: number;
}

function sqlErrorMessage(
  t: ProductWorkbenchProps["t"],
  validation: Extract<SqlValidation, { ok: false }>,
): string {
  if (validation.reason === "empty") return t("dms.sql.error.empty");
  if (validation.reason === "not-read-only") return t("dms.sql.error.notReadOnly");
  if (validation.reason === "multiple-statements") return t("dms.sql.error.multiple");
  return t("dms.sql.error.forbidden", { keyword: validation.keyword ?? "" });
}

function databaseColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<DmsDatabase>[] {
  return [
    { key: "schemaName", header: t("dms.column.schema"), render: (row) => <span className="font-medium text-foreground">{row.schemaName}</span> },
    { key: "databaseId", header: t("dms.column.databaseId"), mono: true },
    { key: "dbType", header: t("dms.column.type") },
    { key: "host", header: t("dms.column.host"), mono: true, render: (row) => `${row.host}:${row.port}` },
  ];
}

function resultColumns(columns: string[], rows: string[][], t: ProductWorkbenchProps["t"]): DataTableColumn<string[]>[] {
  const width = Math.max(columns.length, ...rows.map((row) => row.length), 0);
  return Array.from({ length: width }, (_, index) => ({
    key: String(index),
    header: columns[index] ?? t("dms.result.columnFallback", { index: index + 1 }),
    mono: true,
    render: (row: string[]) => row[index] ?? "",
  }));
}

function resultSetToCsv(resultSet: DmsResultSet): string {
  const width = Math.max(resultSet.columns.length, ...resultSet.rows.map((row) => row.length), 0);
  const escape = (value: string) => (/[",\n\r]/u.test(value) ? `"${value.replace(/"/gu, '""')}"` : value);
  const header = Array.from({ length: width }, (_, index) => resultSet.columns[index] ?? `col_${index + 1}`);
  const lines = [header, ...resultSet.rows].map((row) =>
    Array.from({ length: width }, (_, index) => escape(row[index] ?? "")).join(","),
  );
  return lines.join("\n");
}

function resultSetToJson(resultSet: DmsResultSet): string {
  const width = Math.max(resultSet.columns.length, ...resultSet.rows.map((row) => row.length), 0);
  const keys = Array.from({ length: width }, (_, index) => resultSet.columns[index] ?? `col_${index + 1}`);
  return JSON.stringify(
    resultSet.rows.map((row) => Object.fromEntries(keys.map((key, index) => [key, row[index] ?? ""]))),
    null,
    2,
  );
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    if (typeof navigator === "undefined" || !navigator.clipboard?.writeText) return false;
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

function feedback(notify: PluginNotify | undefined, variant: "success" | "error", message: string) {
  notify?.({ variant, message });
}

export function DmsWorkbench({ runtime, notify, t, defaultRegion, ai }: ProductWorkbenchProps) {
  const [region, setRegion] = useRegion(defaultRegion);
  const ready = true;
  const { error, report, clear } = useWorkbenchError(notify, t);

  const [tenantId, setTenantId] = useState<string | null>(null);
  const [tenantLoading, setTenantLoading] = useState(false);
  const [tenantError, setTenantError] = useState<string | null>(null);
  const tenantRequestRef = useRef(0);

  const loadTenant = useCallback(async (): Promise<string | null> => {
    const regionValue = region.trim();
    if (!regionValue) {
      setTenantError(t("dms.error.regionRequired"));
      return null;
    }
    const requestId = ++tenantRequestRef.current;
    setTenantLoading(true);
    setTenantError(null);
    const args = buildGetActiveTenantArgs({ region: regionValue });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 15_000 });
    if (requestId !== tenantRequestRef.current) return null;
    setTenantLoading(false);
    if (!result.ok) {
      setTenantError(result.error.message);
      setTenantId(null);
      report(result.error, "dms.error.tenant");
      return null;
    }
    const parsed = parseActiveTenant(result.data);
    if (!parsed.tid) {
      const nextError = apiError(parsed.errorMessage ?? t("dms.error.tenant"), args);
      setTenantError(nextError.message);
      setTenantId(null);
      report(nextError, "dms.error.tenant");
      return null;
    }
    setTenantId(parsed.tid);
    return parsed.tid;
  }, [region, runtime, report, t]);

  useEffect(() => {
    if (!ready || !region.trim()) {
      setTenantLoading(false);
      return;
    }
    void loadTenant();
  }, [ready, region, loadTenant]);

  function handleRegionChange(value: string) {
    setRegion(value);
    setTenantId(null);
    setTenantError(null);
    setDatabases([]);
    setSelectedDb(null);
    setSearched(false);
    setResult(null);
    setActiveResultIndex(0);
    setLastDuration(null);
    clear();
  }

  const [keyword, setKeyword] = useState("");
  const [databases, setDatabases] = useState<DmsDatabase[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [selectedDb, setSelectedDb] = useState<DmsDatabase | null>(null);

  async function handleSearch() {
    if (!ready || !region.trim() || searching) return;
    clear();
    setSearching(true);
    setSearched(false);
    const tid = tenantId ?? (await loadTenant());
    if (!tid) {
      setSearching(false);
      return;
    }
    const args = buildSearchDatabaseArgs({ tid, searchKey: keyword.trim(), region: region.trim() });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 15_000 });
    setSearching(false);
    setSearched(true);
    if (!result.ok) {
      setDatabases([]);
      report(result.error, "dms.error.search");
      return;
    }
    const parsed = parseSearchDatabases(result.data);
    if (parsed.errorMessage) {
      setDatabases([]);
      report(apiError(parsed.errorMessage, args), "dms.error.search");
      return;
    }
    setDatabases(parsed.databases);
    setSelectedDb(null);
    setResult(null);
    setActiveResultIndex(0);
    setLastDuration(null);
  }

  const [sql, setSql] = useState(DMS_DEFAULT_SQL);
  const [templateValue, setTemplateValue] = useState("");
  const sqlValidation = useMemo(() => validateReadOnlySql(sql), [sql]);
  const sqlError = sqlValidation.ok ? null : sqlErrorMessage(t, sqlValidation);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<DmsScriptResult | null>(null);
  const [activeResultIndex, setActiveResultIndex] = useState(0);
  const [lastDuration, setLastDuration] = useState<number | null>(null);
  const [history, setHistory] = useState<ExecutionHistoryEntry[]>([]);
  const historyIdRef = useRef(0);
  const [sqlCopied, setSqlCopied] = useState(false);
  const [idCopied, setIdCopied] = useState(false);
  const [copyFeedback, setCopyFeedback] = useState<string | null>(null);
  const [failedMessage, setFailedMessage] = useState<string | null>(null);

  function recordHistory(entrySql: string, status: "success" | "failed", durationMs: number) {
    historyIdRef.current += 1;
    const entry: ExecutionHistoryEntry = {
      id: historyIdRef.current,
      sql: entrySql,
      status,
      durationMs,
      at: Date.now(),
    };
    setHistory((current) => [entry, ...current].slice(0, 10));
  }

  async function handleExecute() {
    if (!ready || !selectedDb || !sqlValidation.ok || executing || !region.trim()) return;
    clear();
    setFailedMessage(null);
    setExecuting(true);
    const startedAt = Date.now();
    const tid = tenantId ?? (await loadTenant());
    if (!tid) {
      setExecuting(false);
      const duration = Date.now() - startedAt;
      setLastDuration(duration);
      recordHistory(sql.trim(), "failed", duration);
      return;
    }
    const args = buildExecuteScriptArgs({
      tid,
      dbId: selectedDb.databaseId,
      script: sql.trim(),
      region: region.trim(),
    });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 60_000 });
    const duration = Date.now() - startedAt;
    setExecuting(false);
    setLastDuration(duration);
    if (!response.ok) {
      recordHistory(sql.trim(), "failed", duration);
      setFailedMessage(response.error.message);
      report(response.error, "dms.error.execute");
      return;
    }
    const parsed = parseExecuteScriptResult(response.data);
    if (!parsed.success) {
      const message = parsed.errorMessage ?? t("dms.result.failedTitle");
      recordHistory(sql.trim(), "failed", duration);
      setFailedMessage(message);
      report(apiError(parsed.errorMessage ?? "The SQL statement failed.", args), "dms.error.execute");
      setResult(null);
      return;
    }
    setResult(parsed);
    setActiveResultIndex(0);
    recordHistory(sql.trim(), "success", duration);
  }

  async function handleCopySql() {
    const ok = await writeClipboard(sql);
    setSqlCopied(ok);
    if (ok) window.setTimeout(() => setSqlCopied(false), 2000);
    feedback(notify, ok ? "success" : "error", t(ok ? "dms.sql.copied" : "dms.sql.copyFailed"));
  }

  async function handleCopyId() {
    if (!selectedDb) return;
    const ok = await writeClipboard(selectedDb.databaseId);
    setIdCopied(ok);
    if (ok) window.setTimeout(() => setIdCopied(false), 2000);
    feedback(notify, ok ? "success" : "error", t(ok ? "dms.detail.copiedId" : "dms.result.copyFailed"));
  }

  async function handleCopyResult(format: "csv" | "json") {
    if (!result) return;
    const activeSet = result.results[activeResultIndex] ?? result.results[0];
    if (!activeSet) return;
    const text = format === "csv" ? resultSetToCsv(activeSet) : resultSetToJson(activeSet);
    const ok = await writeClipboard(text);
    setCopyFeedback(ok ? t(format === "csv" ? "dms.result.copiedCsv" : "dms.result.copiedJson") : t("dms.result.copyFailed"));
    if (ok) window.setTimeout(() => setCopyFeedback(null), 2000);
    feedback(notify, ok ? "success" : "error", t(ok ? (format === "csv" ? "dms.result.copiedCsv" : "dms.result.copiedJson") : "dms.result.copyFailed"));
  }

  function applyTemplate(value: string) {
    const template = SQL_TEMPLATES.find((item) => item.id === value);
    setTemplateValue(value);
    if (template) setSql(template.sql);
  }

  const selectedIndex = selectedDb
    ? databases.findIndex((database) => database.databaseId === selectedDb.databaseId)
    : null;
  const totalRows = result ? result.results.reduce((sum, item) => sum + item.rows.length, 0) : 0;
  const resultSets = result?.results ?? [];
  const activeSet = resultSets.length > 0 ? resultSets[Math.min(activeResultIndex, resultSets.length - 1)] : null;

  const databaseDetailItems = selectedDb
    ? [
        { label: t("dms.detail.schema"), value: selectedDb.schemaName },
        { label: t("dms.detail.databaseId"), value: selectedDb.databaseId, mono: true },
        { label: t("dms.detail.dbType"), value: selectedDb.dbType },
        { label: t("dms.detail.host"), value: `${selectedDb.host}:${selectedDb.port}`, mono: true },
      ]
    : [];

  const aiSummary = result
    ? `${resultSets.length} ${t("dms.result.sets")} / ${totalRows} ${t("dms.result.rows")}`
    : "—";
  const aiContext = {
    schema: selectedDb?.schemaName ?? "—",
    id: selectedDb?.databaseId ?? "—",
    dbType: selectedDb?.dbType ?? "—",
    sql: sql.trim() || "—",
    summary: aiSummary,
    region: region.trim() || "—",
  };

  return (
    <div className="@container/workbench flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        <section className="flex flex-wrap items-end gap-3">
          <RegionField
            t={t}
            id="acw-dms-region"
            value={region}
            onChange={handleRegionChange}
            disabled={false}
          />
          <div className="flex min-h-8 flex-wrap items-center gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1.5 text-[11px]">
            <span className="text-muted-foreground">{t("dms.tenant.label")}</span>
            {tenantLoading ? (
              <span className="inline-flex items-center gap-1.5 text-muted-foreground">
                <Spinner className="h-3 w-3" />
                {t("common.loading")}
              </span>
            ) : tenantId ? (
              <span className="font-mono font-medium text-foreground" data-testid="dms-tenant-id">
                {tenantId}
              </span>
            ) : tenantError ? (
              <span className="max-w-[220px] truncate text-destructive" title={tenantError}>
                {tenantError}
              </span>
            ) : (
              <span className="text-muted-foreground">—</span>
            )}
            <Button
              variant="ghost"
              size="sm"
              loading={tenantLoading}
              disabled={!ready || !region.trim()}
              onClick={() => void loadTenant()}
            >
              {t("dms.tenant.reload")}
            </Button>
          </div>
        </section>

        {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-end gap-2">
            <Field label={t("dms.search.label")} htmlFor="acw-dms-keyword" className="min-w-[160px] flex-1">
              <input
                id="acw-dms-keyword"
                type="text"
                value={keyword}
                onChange={(event) => setKeyword(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter") void handleSearch();
                }}
                placeholder={t("dms.search.placeholder")}
                autoComplete="off"
                disabled={false}
                className={controlClass}
              />
            </Field>
            <Button
              variant="primary"
              loading={searching}
              disabled={!ready || !region.trim()}
              onClick={() => void handleSearch()}
            >
              {t("dms.search.action")}
            </Button>
          </div>
          <div className="mt-3">
            {searching && databases.length === 0 ? (
              <DataTable
                columns={databaseColumns(t)}
                rows={[]}
                rowKey={(row) => row.databaseId}
                loading
                loadingLabel={t("dms.search.loading")}
              />
            ) : databases.length > 0 ? (
              <>
                <ResultSummary items={[{ label: t("dms.search.resultCount"), value: String(databases.length) }]} />
                <div className="mt-2">
                  <DataTable
                    columns={databaseColumns(t)}
                    rows={databases}
                    rowKey={(row) => row.databaseId}
                    caption={t("dms.search.tableLabel")}
                    onRowClick={(database) => {
                      setSelectedDb(database);
                      setResult(null);
                      setActiveResultIndex(0);
                      setFailedMessage(null);
                    }}
                    selectedIndex={selectedIndex}
                    emptyLabel={t("dms.search.emptyTitle")}
                  />
                </div>
              </>
            ) : searched ? (
              <EmptyState title={t("dms.search.emptyTitle")} description={t("dms.search.emptyBody")} compact />
            ) : (
              <EmptyState title={t("dms.search.idleTitle")} description={t("dms.search.idleBody")} compact />
            )}
          </div>
        </section>

        <section className="rounded-xl border border-border bg-card p-4" data-testid="dms-db-detail">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-foreground">{t("dms.detail.title")}</h3>
            {selectedDb ? (
              <Button variant="secondary" size="sm" onClick={() => void handleCopyId()}>
                {idCopied ? t("dms.detail.copiedId") : t("dms.detail.copyId")}
              </Button>
            ) : null}
          </div>
          {selectedDb ? (
            <div className="mt-3">
              <KeyValueGrid items={databaseDetailItems} />
            </div>
          ) : (
            <p className="mt-2 text-[11px] leading-4 text-muted-foreground">{t("dms.detail.noSelection")}</p>
          )}
        </section>

        <AiAssistBar
          t={t}
          ai={ai}
          testId="dms-ai-bar"
          heading={t("dms.ai.heading")}
          description={t("dms.ai.description")}
          suggestions={[
            { id: "optimize", title: t("dms.ai.optimize.title"), prompt: t("dms.ai.optimize.prompt", aiContext) },
            { id: "explain", title: t("dms.ai.explain.title"), prompt: t("dms.ai.explain.prompt", aiContext) },
            { id: "inspect", title: t("dms.ai.inspect.title"), prompt: t("dms.ai.inspect.prompt", aiContext) },
          ]}
        />

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[12px] font-semibold text-foreground">{t("dms.sql.title")}</h3>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {selectedDb
                  ? t("dms.sql.target", { schema: selectedDb.schemaName, id: selectedDb.databaseId })
                  : t("dms.sql.noTarget")}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="secondary" size="sm" onClick={() => void handleCopySql()}>
                {sqlCopied ? t("dms.sql.copied") : t("dms.sql.copy")}
              </Button>
              <Button
                variant="primary"
                loading={executing}
                disabled={!ready || !selectedDb || !sqlValidation.ok || !region.trim()}
                onClick={() => void handleExecute()}
              >
                {t("dms.sql.execute")}
              </Button>
            </div>
          </div>

          <div className="mb-3 flex flex-wrap items-end gap-2">
            <Field label={t("dms.template.label")} htmlFor="acw-dms-template" className="w-full @[360px]/workbench:max-w-[280px]">
              <select
                id="acw-dms-template"
                value={templateValue}
                onChange={(event) => applyTemplate(event.target.value)}
                className={selectClass}
              >
                <option value="">{t("dms.template.placeholder")}</option>
                {SQL_TEMPLATES.map((template) => (
                  <option key={template.id} value={template.id}>
                    {t(`dms.template.${template.id}`)}
                  </option>
                ))}
              </select>
            </Field>
            <p className="pb-2 text-[11px] text-muted-foreground">{t("dms.sql.shortcutHint")}</p>
          </div>

          <Field label={t("dms.sql.label")} htmlFor="acw-dms-sql" error={sqlError} hint={t("dms.sql.hint")}>
            <SqlEditor
              id="acw-dms-sql"
              value={sql}
              onChange={(value) => {
                setSql(value);
                setTemplateValue("");
              }}
              onRun={() => void handleExecute()}
              placeholder="SELECT * FROM your_table LIMIT 20"
              disabled={false}
            />
          </Field>
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-foreground">{t("dms.history.title")}</h3>
            {history.length > 0 ? (
              <Button variant="ghost" size="sm" onClick={() => setHistory([])}>
                {t("dms.history.clear")}
              </Button>
            ) : null}
          </div>
          {history.length === 0 ? (
            <EmptyState title={t("dms.history.emptyTitle")} description={t("dms.history.emptyBody")} compact />
          ) : (
            <ul className="flex flex-col gap-1.5" data-testid="dms-history">
              {history.map((entry) => (
                <li key={entry.id}>
                  <button
                    type="button"
                    onClick={() => {
                      setSql(entry.sql);
                      setTemplateValue("");
                    }}
                    title={t("dms.history.fillHint")}
                    className="flex w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-left outline-none transition-colors hover:border-brand/40 hover:bg-accent/60 focus-visible:ring-2 focus-visible:ring-ring/50"
                  >
                    <span
                      className={`shrink-0 rounded-full px-1.5 py-px text-[10px] font-medium leading-4 ${
                        entry.status === "success"
                          ? "bg-brand-soft text-brand-strong"
                          : "border border-destructive/40 bg-destructive/10 text-destructive"
                      }`}
                    >
                      {t(entry.status === "success" ? "dms.history.success" : "dms.history.failed")}
                    </span>
                    <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-foreground">{entry.sql}</span>
                    <span className="shrink-0 tabular-nums text-[10px] text-muted-foreground">
                      {t("dms.history.duration", { ms: entry.durationMs })}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="rounded-xl border border-border bg-card p-4">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[12px] font-semibold text-foreground">{t("dms.result.title")}</h3>
            {result && activeSet ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {copyFeedback ? <span className="text-[11px] text-brand-strong">{copyFeedback}</span> : null}
                <Button variant="secondary" size="sm" onClick={() => void handleCopyResult("csv")}>
                  {t("dms.result.copyCsv")}
                </Button>
                <Button variant="secondary" size="sm" onClick={() => void handleCopyResult("json")}>
                  {t("dms.result.copyJson")}
                </Button>
              </div>
            ) : null}
          </div>
          {executing ? (
            <DataTable
              columns={[{ key: "placeholder", header: t("dms.result.title") }]}
              rows={[]}
              rowKey={() => "loading"}
              loading
              loadingLabel={t("dms.result.loading")}
            />
          ) : failedMessage ? (
            <div
              role="alert"
              className="flex flex-col gap-1 rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-[12px] text-destructive"
            >
              <p className="font-medium">{t("dms.result.failedTitle")}</p>
              <p className="break-words text-[11px] leading-4">{failedMessage}</p>
            </div>
          ) : result ? (
            resultSets.length > 0 ? (
              <div className="flex flex-col gap-3">
                <ResultSummary
                  items={[
                    { label: t("dms.result.sets"), value: String(resultSets.length) },
                    { label: t("dms.result.rows"), value: String(totalRows) },
                    ...(lastDuration !== null
                      ? [{ label: t("dms.result.duration"), value: t("dms.result.executeMs", { ms: lastDuration }) }]
                      : []),
                  ]}
                />
                {resultSets.length > 1 ? (
                  <div role="tablist" aria-label={t("dms.result.title")} className="flex flex-wrap gap-1.5">
                    {resultSets.map((_, index) => {
                      const active = index === Math.min(activeResultIndex, resultSets.length - 1);
                      return (
                        <button
                          key={index}
                          type="button"
                          role="tab"
                          aria-selected={active}
                          onClick={() => setActiveResultIndex(index)}
                          className={`rounded-lg border px-2.5 py-1 text-[11px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring/50 ${
                            active
                              ? "border-brand/50 bg-brand-soft text-brand-strong"
                              : "border-border bg-background text-muted-foreground hover:bg-accent hover:text-foreground"
                          }`}
                        >
                          {t("dms.result.setIndex", { index: index + 1 })}
                        </button>
                      );
                    })}
                  </div>
                ) : null}
                {activeSet ? (
                  <div className="flex flex-col gap-2">
                    {!activeSet.success ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[12px] text-destructive"
                      >
                        {activeSet.message ?? t("dms.result.setFailed")}
                      </div>
                    ) : null}
                    {activeSet.success && activeSet.rows.length === 0 ? (
                      <EmptyState title={t("dms.result.emptyTitle")} description={t("dms.result.emptyBody")} compact />
                    ) : (
                      <DataTable
                        columns={resultColumns(activeSet.columns, activeSet.rows, t)}
                        rows={activeSet.rows}
                        rowKey={(_, rowIndex) => String(rowIndex)}
                        emptyLabel={t("dms.result.empty")}
                        loadingLabel={t("common.loading")}
                      />
                    )}
                  </div>
                ) : null}
              </div>
            ) : (
              <EmptyState title={t("dms.result.noneTitle")} description={t("dms.result.noneBody")} compact />
            )
          ) : (
            <EmptyState title={t("dms.result.idleTitle")} description={t("dms.result.idleBody")} compact />
          )}
        </section>
      </div>
    </div>
  );
}
