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
  type DmsScriptResult,
  type SqlValidation,
} from "../../../domain/dms";
import { apiError, type AliyunRuntime } from "../../../shared/aliyun-runtime";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass, textareaClass } from "../../../shared/components/field";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { WorkbenchShell } from "../../../shared/components/workbench-shell";
import { useAliyunConnection } from "../../../shared/hooks/use-aliyun-connection";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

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

export function DmsWorkbench({ runtime, notify, t }: ProductWorkbenchProps & { runtime: AliyunRuntime }) {
  const { connection, checking, refresh } = useAliyunConnection(runtime);
  const [region, setRegion] = useRegion(connection);
  const ready = Boolean(connection?.installed && connection.configured);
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
  }

  const [sql, setSql] = useState(DMS_DEFAULT_SQL);
  const sqlValidation = useMemo(() => validateReadOnlySql(sql), [sql]);
  const sqlError = sqlValidation.ok ? null : sqlErrorMessage(t, sqlValidation);
  const [executing, setExecuting] = useState(false);
  const [result, setResult] = useState<DmsScriptResult | null>(null);

  async function handleExecute() {
    if (!ready || !selectedDb || !sqlValidation.ok || executing || !region.trim()) return;
    clear();
    setExecuting(true);
    const tid = tenantId ?? (await loadTenant());
    if (!tid) {
      setExecuting(false);
      return;
    }
    const args = buildExecuteScriptArgs({
      tid,
      dbId: selectedDb.databaseId,
      script: sql.trim(),
      region: region.trim(),
    });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 60_000 });
    setExecuting(false);
    if (!response.ok) {
      report(response.error, "dms.error.execute");
      return;
    }
    const parsed = parseExecuteScriptResult(response.data);
    if (!parsed.success) {
      report(apiError(parsed.errorMessage ?? "The SQL statement failed.", args), "dms.error.execute");
      setResult(null);
      return;
    }
    setResult(parsed);
  }

  const selectedIndex = selectedDb
    ? databases.findIndex((database) => database.databaseId === selectedDb.databaseId)
    : null;
  const totalRows = result ? result.results.reduce((sum, item) => sum + item.rows.length, 0) : 0;

  return (
    <WorkbenchShell
      t={t}
      iconLabel="DMS"
      title={t("dms.title")}
      subtitle={t("dms.subtitle")}
      connection={connection}
      checking={checking}
      onRefreshConnection={() => void refresh(true)}
    >
      <div className="flex flex-col gap-4">
        <section className="flex flex-wrap items-end gap-3">
          <RegionField
            t={t}
            id="acw-dms-region"
            value={region}
            onChange={handleRegionChange}
            disabled={checking || !connection?.installed}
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

        <section className="rounded-xl border border-border bg-card p-3">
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
                disabled={checking || !connection?.installed}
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

        <section className="rounded-xl border border-border bg-card p-3">
          <div className="mb-2 flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[12px] font-semibold text-foreground">{t("dms.sql.title")}</h3>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                {selectedDb
                  ? t("dms.sql.target", { schema: selectedDb.schemaName, id: selectedDb.databaseId })
                  : t("dms.sql.noTarget")}
              </p>
            </div>
            <Button
              variant="primary"
              loading={executing}
              disabled={!ready || !selectedDb || !sqlValidation.ok || !region.trim()}
              onClick={() => void handleExecute()}
            >
              {t("dms.sql.execute")}
            </Button>
          </div>
          <Field label={t("dms.sql.label")} htmlFor="acw-dms-sql" error={sqlError} hint={t("dms.sql.hint")}>
            <textarea
              id="acw-dms-sql"
              value={sql}
              onChange={(event) => setSql(event.target.value)}
              spellCheck={false}
              rows={5}
              placeholder="SELECT * FROM your_table LIMIT 20"
              disabled={checking || !connection?.installed}
              className={textareaClass}
            />
          </Field>
        </section>

        <section className="rounded-xl border border-border bg-card p-3">
          <h3 className="mb-2 text-[12px] font-semibold text-foreground">{t("dms.result.title")}</h3>
          {executing ? (
            <DataTable
              columns={[{ key: "placeholder", header: t("dms.result.title") }]}
              rows={[]}
              rowKey={() => "loading"}
              loading
              loadingLabel={t("dms.result.loading")}
            />
          ) : result ? (
            result.results.length > 0 ? (
              <div className="flex flex-col gap-3">
                <ResultSummary
                  items={[
                    { label: t("dms.result.sets"), value: String(result.results.length) },
                    { label: t("dms.result.rows"), value: String(totalRows) },
                  ]}
                />
                {result.results.map((resultSet, index) => (
                  <div key={index} className="flex flex-col gap-2">
                    {result.results.length > 1 ? (
                      <h4 className="text-[12px] font-medium text-foreground">
                        {t("dms.result.setIndex", { index: index + 1 })}
                      </h4>
                    ) : null}
                    {!resultSet.success ? (
                      <div
                        role="alert"
                        className="rounded-lg border border-destructive/40 bg-destructive/10 px-3 py-2 text-[12px] text-destructive"
                      >
                        {resultSet.message ?? t("dms.result.setFailed")}
                      </div>
                    ) : null}
                    <DataTable
                      columns={resultColumns(resultSet.columns, resultSet.rows, t)}
                      rows={resultSet.rows}
                      rowKey={(_, rowIndex) => String(rowIndex)}
                      emptyLabel={t("dms.result.empty")}
                      loadingLabel={t("common.loading")}
                    />
                  </div>
                ))}
              </div>
            ) : (
              <EmptyState title={t("dms.result.noneTitle")} description={t("dms.result.noneBody")} compact />
            )
          ) : (
            <EmptyState title={t("dms.result.idleTitle")} description={t("dms.result.idleBody")} compact />
          )}
        </section>
      </div>
    </WorkbenchShell>
  );
}
