import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_REGION } from "../../../domain/constants";
import {
  DMS_DEFAULT_SQL,
  buildGetActiveTenantArgs,
  buildSearchDatabaseArgs,
  parseActiveTenant,
  parseSearchDatabases,
  validateReadOnlySql,
  type DmsDatabase,
  type DmsResultSet,
  type DmsScriptResult,
  type SqlValidation,
} from "../../../domain/dms";
import {
  apiError,
  type AliyunCommandError,
  type PluginNotify,
} from "../../../shared/aliyun-runtime";
import {
  buildDmsGatewaySchema,
  createDmsGatewayClient,
  type DmsGatewayClient,
  type DmsGatewayConfigState,
} from "../../../shared/dms-gateway";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { controlClass, selectClass } from "../../../shared/components/field";
import { Panel } from "../../../shared/components/panel";
import { PanelHeader } from "../../../shared/components/panel-header";
import { RegionField } from "../../../shared/components/region-field";
import { ResultSummary } from "../../../shared/components/result-summary";
import { Spinner } from "../../../shared/components/spinner";
import { useRegion } from "../../../shared/hooks/use-region";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";
import { DmsGatewayPanel, type DmsGatewayFields } from "./dms-gateway-panel";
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

function emptyGatewayConfig(): DmsGatewayConfigState {
  return {
    agentId: "",
    catalog: "",
    database: "",
    region: DEFAULT_REGION,
    hasAccessToken: false,
    configured: false,
    persistence: "memory",
    storageAvailable: true,
    secretsAvailable: true,
  };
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

function gatewayErrorMessage(response: {
  errorMessage: string | null;
  errorCode: string | null;
  traceId: string | null;
  httpStatus: number | null;
}, fallback: string): string {
  const message = response.errorMessage?.trim() || fallback;
  const extras: string[] = [];
  if (response.errorCode) extras.push(`errorCode: ${response.errorCode}`);
  if (response.traceId) extras.push(`traceId: ${response.traceId}`);
  if (response.httpStatus !== null && !message.includes(`HTTP ${response.httpStatus}`)) {
    extras.push(`HTTP ${response.httpStatus}`);
  }
  return extras.length > 0 && !message.includes("errorCode:") ? `${message} · ${extras.join(" · ")}` : message;
}

export function DmsWorkbench({ runtime, notify, t, defaultRegion, ai, dmsGateway, width }: ProductWorkbenchProps) {
  const wide = (width ?? 0) >= 820;
  const [region, setRegion] = useRegion(defaultRegion);
  const ready = true;
  const { error, report, clear } = useWorkbenchError(notify, t);
  const gateway = useMemo<DmsGatewayClient>(() => dmsGateway ?? createDmsGatewayClient({}), [dmsGateway]);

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

  const [keyword, setKeyword] = useState("");
  const [databases, setDatabases] = useState<DmsDatabase[]>([]);
  const [searching, setSearching] = useState(false);
  const [searched, setSearched] = useState(false);
  const [searchHint, setSearchHint] = useState(false);
  const [selectedDb, setSelectedDb] = useState<DmsDatabase | null>(null);

  function handleRegionChange(value: string) {
    setRegion(value);
    setTenantId(null);
    setTenantError(null);
    setDatabases([]);
    setSelectedDb(null);
    setSearched(false);
    setSearchHint(false);
    setResult(null);
    setActiveResultIndex(0);
    setLastDuration(null);
    clear();
  }

  async function handleSearch() {
    if (!ready || !region.trim() || searching) return;
    clear();
    setSearching(true);
    setSearched(false);
    setSearchHint(false);
    const tid = tenantId ?? (await loadTenant());
    if (!tid) {
      setSearching(false);
      setSearchHint(true);
      return;
    }
    const args = buildSearchDatabaseArgs({ tid, searchKey: keyword.trim(), region: region.trim() });
    const result = await runtime.runJson<unknown>(args, { timeoutMs: 15_000 });
    setSearching(false);
    setSearched(true);
    if (!result.ok) {
      setDatabases([]);
      setSearchHint(true);
      report(result.error, "dms.error.search");
      return;
    }
    const parsed = parseSearchDatabases(result.data);
    if (parsed.errorMessage) {
      setDatabases([]);
      setSearchHint(true);
      report(apiError(parsed.errorMessage, args), "dms.error.search");
      return;
    }
    setDatabases(parsed.databases);
    setSelectedDb(null);
    setResult(null);
    setActiveResultIndex(0);
    setLastDuration(null);
  }

  // ---- Agent Data Gateway configuration ----
  const [gatewayConfig, setGatewayConfig] = useState<DmsGatewayConfigState>(emptyGatewayConfig);
  const [gatewayFields, setGatewayFields] = useState<DmsGatewayFields>({
    agentId: "",
    catalog: "",
    database: "",
    accessToken: "",
  });
  const [gatewayOpen, setGatewayOpen] = useState(true);
  const [gatewaySaving, setGatewaySaving] = useState(false);
  const [gatewayPrompt, setGatewayPrompt] = useState(false);
  const [gatewayErrorKey, setGatewayErrorKey] = useState<"agentId" | "catalog" | "accessToken" | null>(null);
  const [gatewaySaveFailed, setGatewaySaveFailed] = useState(false);
  const gatewaySectionRef = useRef<HTMLElement | null>(null);
  const gatewayAgentIdRef = useRef<HTMLInputElement | null>(null);
  const gatewayCatalogRef = useRef<HTMLInputElement | null>(null);
  const gatewayTokenRef = useRef<HTMLInputElement | null>(null);
  const gatewayAliveRef = useRef(true);

  useEffect(() => {
    gatewayAliveRef.current = true;
    void gateway
      .loadConfig()
      .then((loaded) => {
        if (!gatewayAliveRef.current) return;
        setGatewayConfig(loaded);
        setGatewayFields((current) => ({
          agentId: current.agentId || loaded.agentId,
          catalog: current.catalog || loaded.catalog,
          database: current.database || loaded.database,
          accessToken: current.accessToken,
        }));
      })
      .catch(() => undefined);
    return () => {
      gatewayAliveRef.current = false;
    };
  }, [gateway]);

  useEffect(() => {
    if (!gatewayPrompt || !gatewayOpen) return;
    gatewaySectionRef.current?.scrollIntoView?.({ block: "nearest" });
    const target = !gatewayFields.agentId.trim()
      ? gatewayAgentIdRef.current
      : !gatewayFields.catalog.trim()
        ? gatewayCatalogRef.current
        : !gatewayConfig.hasAccessToken
          ? gatewayTokenRef.current
          : gatewayAgentIdRef.current;
    target?.focus();
  }, [gatewayPrompt, gatewayOpen, gatewayFields.agentId, gatewayFields.catalog, gatewayConfig.hasAccessToken]);

  const gatewaySchema = useMemo(() => {
    if (!gatewayConfig.configured) return null;
    try {
      return buildDmsGatewaySchema(gatewayConfig.catalog, gatewayConfig.database);
    } catch {
      return null;
    }
  }, [gatewayConfig.configured, gatewayConfig.catalog, gatewayConfig.database]);

  function handleGatewayFieldChange(field: keyof DmsGatewayFields, value: string) {
    setGatewayFields((current) => ({ ...current, [field]: value }));
    setGatewayErrorKey(null);
    setGatewaySaveFailed(false);
  }

  async function handleSaveGateway() {
    if (gatewaySaving) return;
    const agentId = gatewayFields.agentId.trim();
    const catalog = gatewayFields.catalog.trim();
    const accessToken = gatewayFields.accessToken.trim();
    if (!agentId) {
      setGatewayErrorKey("agentId");
      return;
    }
    if (!catalog) {
      setGatewayErrorKey("catalog");
      return;
    }
    if (!accessToken && !gatewayConfig.hasAccessToken) {
      setGatewayErrorKey("accessToken");
      return;
    }
    setGatewaySaving(true);
    setGatewayErrorKey(null);
    setGatewaySaveFailed(false);
    try {
      const result = await gateway.saveConfig({
        agentId,
        catalog,
        database: gatewayFields.database.trim(),
        region: region.trim() || DEFAULT_REGION,
        accessToken: accessToken || undefined,
      });
      if (!gatewayAliveRef.current) return;
      setGatewayConfig(result.config);
      if (!result.ok) {
        setGatewayErrorKey(result.errorKey ?? null);
        return;
      }
      setGatewayFields((current) => ({ ...current, accessToken: "" }));
      setGatewayPrompt(false);
      setGatewayOpen(true);
      feedback(notify, "success", t("dms.gateway.saved"));
    } catch {
      if (gatewayAliveRef.current) {
        setGatewaySaveFailed(true);
        feedback(notify, "error", t("dms.gateway.saveFailed"));
      }
    } finally {
      if (gatewayAliveRef.current) setGatewaySaving(false);
    }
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

  function gatewayError(errorKind: string | undefined): AliyunCommandError {
    const hintKey =
      errorKind === "permission"
        ? "dms.gateway.error.permissionHint"
        : errorKind === "network"
          ? "dms.gateway.error.networkHint"
          : errorKind === "not-configured"
            ? "dms.gateway.notConfigured"
            : "dms.gateway.error.hint";
    return {
      kind: errorKind === "permission" ? "permission-denied" : "api-error",
      message: "",
      hintKey,
      command: "DMS Agent Data Gateway · POST /service/http",
      exitCode: null,
    };
  }

  async function handleExecute() {
    if (!ready || !sqlValidation.ok || executing || !region.trim()) return;
    clear();
    setFailedMessage(null);
    if (!gatewayConfig.configured) {
      setGatewayPrompt(true);
      setGatewayOpen(true);
      return;
    }
    setExecuting(true);
    const startedAt = Date.now();
    const response = await gateway.execute({ region: region.trim(), sql: sql.trim() });
    const duration = Date.now() - startedAt;
    setExecuting(false);
    setLastDuration(duration);
    if (!response.ok) {
      recordHistory(sql.trim(), "failed", duration);
      const message = gatewayErrorMessage(response, t("dms.result.failedTitle"));
      setFailedMessage(message);
      setResult(null);
      const base = gatewayError(response.errorKind);
      report({ ...base, message }, "dms.error.execute");
      return;
    }
    setResult({ success: true, errorMessage: null, results: response.results });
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

  function insertAiPrompt(prompt: string) {
    if (!ai) return;
    ai.insertText(prompt);
  }

  const totalRows = result ? result.results.reduce((sum, item) => sum + item.rows.length, 0) : 0;
  const resultSets = result?.results ?? [];
  const activeSet = resultSets.length > 0 ? resultSets[Math.min(activeResultIndex, resultSets.length - 1)] : null;

  const aiSummary = result
    ? `${resultSets.length} ${t("dms.result.sets")} / ${totalRows} ${t("dms.result.rows")}`
    : "—";
  const aiContext = {
    schema: gatewaySchema ?? selectedDb?.schemaName ?? "—",
    id: selectedDb?.databaseId ?? "—",
    dbType: selectedDb?.dbType ?? "—",
    sql: sql.trim() || "—",
    summary: aiSummary,
    region: region.trim() || "—",
  };
  const optimizePrompt = t("dms.ai.optimize.prompt", aiContext);
  const fixPrompt = t("dms.ai.fix.prompt", aiContext);
  const sqlLineCount = Math.max(1, sql.split("\n").length);

  return (
    <div className="@container/workbench flex min-h-0 flex-col gap-3">
      <div className="flex flex-wrap items-end gap-3">
        <RegionField
          t={t}
          id="acw-dms-region"
          value={region}
          onChange={handleRegionChange}
          disabled={false}
        />
        <div className="flex min-h-8 flex-wrap items-center gap-1.5 rounded-control bg-panel px-2.5 py-1 text-[11px]">
          <span className="whitespace-nowrap text-muted-foreground">{t("dms.tenant.label")}</span>
          {tenantLoading ? (
            <span className="inline-flex items-center gap-1.5 whitespace-nowrap text-muted-foreground">
              <Spinner className="h-3 w-3" />
              {t("common.loading")}
            </span>
          ) : tenantId ? (
            <span className="whitespace-nowrap font-mono font-medium text-ink" data-testid="dms-tenant-id">
              {tenantId}
            </span>
          ) : tenantError ? (
            <span className="max-w-[220px] truncate text-danger" title={tenantError}>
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
      </div>

      <DmsGatewayPanel
        t={t}
        config={gatewayConfig}
        region={region}
        fields={gatewayFields}
        open={gatewayOpen}
        saving={gatewaySaving}
        prompt={gatewayPrompt}
        errorKey={gatewayErrorKey}
        saveFailed={gatewaySaveFailed}
        sectionRef={gatewaySectionRef}
        agentIdRef={gatewayAgentIdRef}
        catalogRef={gatewayCatalogRef}
        tokenRef={gatewayTokenRef}
        onToggle={() => setGatewayOpen((value) => !value)}
        onFieldChange={handleGatewayFieldChange}
        onSave={() => void handleSaveGateway()}
      />

      {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

      <div className="grid min-h-0 gap-3" style={{ gridTemplateColumns: wide ? "repeat(12, minmax(0, 1fr))" : "1fr" }}>
        {/* Left: databases + selected details */}
        <Panel style={{ gridColumn: wide ? "span 3" : undefined }} className="flex min-h-0 flex-col">
          <PanelHeader
            title={t("dms.databases.title")}
            meta={databases.length > 0 ? t("dms.databases.count", { count: databases.length }) : undefined}
            actions={
              <span className="inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                <span className="h-1.5 w-1.5 rounded-full bg-success" />
                {t("dms.databases.connected")}
              </span>
            }
          />
          <div className="shrink-0 px-3 py-2.5">
            <label htmlFor="acw-dms-keyword" className="sr-only">
              {t("dms.search.label")}
            </label>
            <div className="flex items-center gap-1.5">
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
                className={`${controlClass} h-8 min-w-0 flex-1 text-[12px]`}
              />
              <Button
                variant="primary"
                size="sm"
                loading={searching}
                disabled={!ready || !region.trim()}
                onClick={() => void handleSearch()}
                className="h-8"
              >
                {t("dms.search.action")}
              </Button>
            </div>
            {searchHint ? (
              <p role="status" className="mt-2 text-[11px] leading-4 text-warning">
                {t("dms.search.manualFallback")}
              </p>
            ) : null}
          </div>

          <div className="min-h-0 max-h-[300px] flex-1 overflow-y-auto @[1020px]/workbench:max-h-none">
            {searching && databases.length === 0 ? (
              <div className="flex items-center justify-center gap-2 px-3 py-6 text-[12px] text-muted-foreground">
                <Spinner />
                <span>{t("dms.search.loading")}</span>
              </div>
            ) : databases.length > 0 ? (
              <ul className="flex flex-col gap-0.5 px-2 pb-2">
                {databases.map((database) => {
                  const active = selectedDb?.databaseId === database.databaseId;
                  return (
                    <li key={database.databaseId}>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDb(database);
                          setResult(null);
                          setActiveResultIndex(0);
                          setFailedMessage(null);
                        }}
                        className={`block w-full min-w-0 rounded-control px-2.5 py-2 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40 ${
                          active ? "bg-panel-2" : "hover:bg-panel-2/50"
                        }`}
                      >
                        <div className="flex min-w-0 items-center justify-between gap-2">
                          <span
                            className={`min-w-0 truncate font-mono text-[12px] ${active ? "font-medium text-ink" : "text-ink-2"}`}
                          >
                            {database.schemaName}
                          </span>
                          <span className="shrink-0 whitespace-nowrap rounded bg-info-wash px-1.5 py-px text-[10px] text-info">
                            {database.dbType}
                          </span>
                        </div>
                        <div className="mt-0.5 flex min-w-0 items-center justify-between gap-2 text-[11px] text-muted-foreground">
                          <span className="min-w-0 truncate">#{database.databaseId}</span>
                        </div>
                        <p className="mt-0.5 truncate font-mono text-[10px] text-faint">
                          {database.host}:{database.port}
                        </p>
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : searched ? (
              <div className="p-3">
                <EmptyState title={t("dms.search.emptyTitle")} description={t("dms.search.emptyBody")} compact />
              </div>
            ) : (
              <div className="p-3">
                <EmptyState title={t("dms.search.idleTitle")} description={t("dms.search.idleBody")} compact />
              </div>
            )}
          </div>

          <div
            data-testid="dms-db-detail"
            className="shrink-0 bg-code/40 px-3.5 py-2.5"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="whitespace-nowrap text-[11px] font-medium uppercase tracking-[0.08em] text-faint">
                {t("dms.detail.title")}
              </span>
              {selectedDb ? (
                <button
                  type="button"
                  onClick={() => void handleCopyId()}
                  className="whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] text-muted-foreground transition-colors hover:bg-panel-2 hover:text-ink"
                >
                  {idCopied ? t("dms.detail.copiedId") : t("dms.detail.copyId")}
                </button>
              ) : null}
            </div>
            {selectedDb ? (
              <>
                <p className="mt-1.5 truncate font-mono text-[13px] font-medium text-ink">{selectedDb.schemaName}</p>
                <dl className="mt-1.5 grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <dt className="shrink-0 text-muted-foreground">{t("dms.detail.databaseId")}</dt>
                    <dd className="min-w-0 truncate font-mono text-ink-2">{selectedDb.databaseId}</dd>
                  </div>
                  <div className="flex min-w-0 items-center justify-between gap-2">
                    <dt className="shrink-0 text-muted-foreground">{t("dms.detail.dbType")}</dt>
                    <dd className="min-w-0 truncate text-ink-2">{selectedDb.dbType}</dd>
                  </div>
                  <div className="col-span-2 flex items-start justify-between gap-2 pt-0.5">
                    <dt className="shrink-0 text-muted-foreground">{t("dms.detail.host")}</dt>
                    <dd
                      className="min-w-0 truncate font-mono text-[10px] text-ink-2"
                      title={`${selectedDb.host}:${selectedDb.port}`}
                    >
                      {selectedDb.host}:{selectedDb.port}
                    </dd>
                  </div>
                </dl>
              </>
            ) : (
              <p className="mt-1.5 text-[11px] leading-4 text-muted-foreground">{t("dms.detail.noSelection")}</p>
            )}
          </div>
          <p className="flex h-7 shrink-0 items-center gap-1.5 px-3 text-[10px] text-muted-foreground">
            <span className="truncate">{t("dms.readOnlyScope")}</span>
          </p>
        </Panel>

        {/* Right: editor + results + AI */}
        <div style={{ gridColumn: wide ? "span 9" : undefined }} className="flex min-w-0 flex-col gap-3">
          <Panel className="shrink-0">
            <PanelHeader
              title={t("dms.sql.title")}
              meta={
                gatewaySchema
                  ? t("dms.sql.targetGateway", { schema: gatewaySchema })
                  : t("dms.sql.noGatewayTarget")
              }
              actions={
                <>
                  <label htmlFor="acw-dms-template" className="sr-only">
                    {t("dms.template.label")}
                  </label>
                  <select
                    id="acw-dms-template"
                    value={templateValue}
                    onChange={(event) => applyTemplate(event.target.value)}
                    className={`${selectClass} h-7 w-auto max-w-[150px] px-2 text-[11px]`}
                  >
                    <option value="">{t("dms.template.placeholder")}</option>
                    {SQL_TEMPLATES.map((template) => (
                      <option key={template.id} value={template.id}>
                        {t(`dms.template.${template.id}`)}
                      </option>
                    ))}
                  </select>
                  <Button variant="ghost" size="sm" onClick={() => void handleCopySql()}>
                    {sqlCopied ? t("dms.sql.copied") : t("dms.sql.copy")}
                  </Button>
                  <button
                    type="button"
                    disabled={!ai}
                    onClick={() => insertAiPrompt(optimizePrompt)}
                    className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-control bg-panel-2 px-2 text-[11px] font-medium text-primary-ink transition-colors hover:bg-panel-3 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {t("dms.editor.aiOptimize")}
                  </button>
                  <button
                    type="button"
                    disabled={!ai}
                    onClick={() => insertAiPrompt(fixPrompt)}
                    className="inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-control bg-panel-2 px-2 text-[11px] text-ink-2 transition-colors hover:bg-panel-3 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {t("dms.editor.aiFix")}
                  </button>
                </>
              }
            />
            <div className="px-4 py-3">
              <label htmlFor="acw-dms-sql" className="sr-only">
                {t("dms.sql.label")}
              </label>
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
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                {sqlError ? (
                  <p role="alert" className="text-[11px] leading-4 text-danger">
                    {sqlError}
                  </p>
                ) : (
                  <p className="min-w-0 text-[11px] leading-4 text-muted-foreground">{t("dms.sql.hint")}</p>
                )}
                <span className="whitespace-nowrap font-mono text-[10px] text-faint">
                  {t("dms.sql.stats", { lines: sqlLineCount, chars: sql.length })}
                </span>
              </div>
            </div>
            <div className="flex min-h-10 flex-wrap items-center justify-between gap-3 bg-code/30 px-3.5 py-1.5">
              <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-muted-foreground">
                <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <span className={`h-1.5 w-1.5 rounded-full ${sqlValidation.ok ? "bg-success" : "bg-danger"}`} />
                  {sqlValidation.ok ? t("dms.sql.readOnlyOk") : t("dms.sql.readOnlyBlocked")}
                </span>
                <span className="whitespace-nowrap">{t("dms.sql.shortcutHint")}</span>
                <span className="whitespace-nowrap">
                  {t("dms.history.title")} {history.length}
                </span>
              </div>
              <Button
                variant="primary"
                size="sm"
                loading={executing}
                disabled={!ready || !sqlValidation.ok || !region.trim()}
                onClick={() => void handleExecute()}
                className="h-8"
              >
                {t("dms.sql.execute")}
              </Button>
            </div>
          </Panel>

          <div className="grid min-h-0 gap-3" style={{ gridTemplateColumns: wide ? "repeat(12, minmax(0, 1fr))" : "1fr" }}>
            <Panel style={{ gridColumn: wide ? "span 8" : undefined }} className="flex min-h-0 flex-col">
              <PanelHeader
                title={t("dms.result.title")}
                meta={
                  result
                    ? `${resultSets.length} ${t("dms.result.sets")}${lastDuration !== null ? ` · ${t("dms.result.executeMs", { ms: lastDuration })}` : ""}`
                    : undefined
                }
                actions={
                  result && activeSet ? (
                    <>
                      {copyFeedback ? <span className="whitespace-nowrap text-[11px] text-primary-ink">{copyFeedback}</span> : null}
                      <button
                        type="button"
                        onClick={() => void handleCopyResult("csv")}
                        className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-control bg-panel-2 px-2 text-[11px] text-ink-2 transition-colors hover:bg-panel-3"
                      >
                        {t("dms.result.copyCsv")}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyResult("json")}
                        className="inline-flex h-7 items-center gap-1 whitespace-nowrap rounded-control bg-panel-2 px-2 text-[11px] text-ink-2 transition-colors hover:bg-panel-3"
                      >
                        {t("dms.result.copyJson")}
                      </button>
                      <span
                        className={`inline-flex h-5 items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[10px] font-medium ${
                          activeSet.success ? "bg-success-wash text-success" : "bg-danger-wash text-danger"
                        }`}
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-current" />
                        {t(activeSet.success ? "dms.result.success" : "dms.result.failedTitle")}
                      </span>
                    </>
                  ) : null
                }
              />
              {resultSets.length > 1 ? (
                <div
                  role="tablist"
                  aria-label={t("dms.result.title")}
                  className="flex shrink-0 flex-wrap items-center gap-1.5 px-3.5 py-2"
                >
                  {resultSets.map((_, index) => {
                    const active = index === Math.min(activeResultIndex, resultSets.length - 1);
                    return (
                      <button
                        key={index}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        aria-label={t("dms.result.setIndex", { index: index + 1 })}
                        onClick={() => setActiveResultIndex(index)}
                        className={`inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-control px-2.5 text-[12px] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-primary/40 ${
                          active ? "bg-panel-2 font-medium text-ink" : "text-muted-foreground hover:bg-panel-2/60 hover:text-ink"
                        }`}
                      >
                        {t("dms.result.setIndex", { index: index + 1 })}
                        <span className="rounded-full bg-panel-3 px-1.5 font-mono text-[10px] text-ink-2">
                          {resultSets[index]?.rows.length ?? 0}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ) : null}

              <div className="flex min-h-0 flex-1 flex-col gap-2 p-3">
                {executing ? (
                  <DataTable
                    columns={[{ key: "placeholder", header: t("dms.result.title") }]}
                    rows={[]}
                    rowKey={() => "loading"}
                    loading
                    loadingLabel={t("dms.result.loading")}
                  />
                ) : failedMessage ? (
                  <div role="alert" className="flex flex-col gap-1 rounded-control bg-danger-wash px-3 py-2.5 text-[12px] text-danger">
                    <p className="font-medium">{t("dms.result.failedTitle")}</p>
                    <p className="break-words text-[11px] leading-4">{failedMessage}</p>
                  </div>
                ) : result ? (
                  resultSets.length > 0 ? (
                    <>
                      <ResultSummary
                        items={[
                          { label: t("dms.result.sets"), value: String(resultSets.length) },
                          { label: t("dms.result.rows"), value: String(totalRows) },
                          ...(lastDuration !== null
                            ? [{ label: t("dms.result.duration"), value: t("dms.result.executeMs", { ms: lastDuration }) }]
                            : []),
                        ]}
                      />
                      {activeSet ? (
                        !activeSet.success ? (
                          <div role="alert" className="rounded-control bg-danger-wash px-3 py-2 text-[12px] text-danger">
                            {activeSet.message ?? t("dms.result.setFailed")}
                          </div>
                        ) : activeSet.rows.length === 0 ? (
                          <EmptyState title={t("dms.result.emptyTitle")} description={t("dms.result.emptyBody")} compact />
                        ) : (
                          <DataTable
                            columns={resultColumns(activeSet.columns, activeSet.rows, t)}
                            rows={activeSet.rows}
                            rowKey={(_, rowIndex) => String(rowIndex)}
                            emptyLabel={t("dms.result.empty")}
                            loadingLabel={t("common.loading")}
                            maxHeightClass="max-h-[300px]"
                          />
                        )
                      ) : null}
                    </>
                  ) : (
                    <EmptyState title={t("dms.result.noneTitle")} description={t("dms.result.noneBody")} compact />
                  )
                ) : (
                  <EmptyState title={t("dms.result.idleTitle")} description={t("dms.result.idleBody")} compact />
                )}
              </div>
            </Panel>

            <div style={{ gridColumn: wide ? "span 4" : undefined }} className="flex min-w-0 flex-col">
              <AiAssistBar
                t={t}
                ai={ai}
                compact
                testId="dms-ai-bar"
                className="flex-1"
                heading={t("dms.ai.heading")}
                description={t("dms.ai.description")}
                badge={t("dms.ai.contextReady")}
                context={[
                  gatewaySchema ?? selectedDb?.schemaName ?? "—",
                  aiSummary,
                  t("workspace.readOnlyBadge"),
                  region.trim() || "—",
                ]}
                suggestions={[
                  {
                    id: "explain",
                    title: t("dms.ai.explain.title"),
                    description: t("dms.ai.explain.description", aiContext),
                    prompt: t("dms.ai.explain.prompt", aiContext),
                  },
                  {
                    id: "optimize",
                    title: t("dms.ai.optimize.title"),
                    description: t("dms.ai.optimize.description", aiContext),
                    prompt: optimizePrompt,
                  },
                  {
                    id: "inspect",
                    title: t("dms.ai.inspect.title"),
                    description: t("dms.ai.inspect.description", aiContext),
                    prompt: t("dms.ai.inspect.prompt", aiContext),
                  },
                ]}
              />
            </div>
          </div>

          {history.length > 0 ? (
            <section data-testid="dms-history" className="min-w-0 rounded-sheet bg-panel">
              <PanelHeader
                title={t("dms.history.title")}
                actions={
                  <Button variant="ghost" size="sm" onClick={() => setHistory([])}>
                    {t("dms.history.clear")}
                  </Button>
                }
              />
              <ul className="flex flex-col gap-0.5 px-2 pb-2">
                {history.map((entry) => (
                  <li key={entry.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSql(entry.sql);
                        setTemplateValue("");
                      }}
                      title={t("dms.history.fillHint")}
                      className="flex w-full min-w-0 items-center gap-2 rounded-control px-2 py-2 text-left outline-none transition-colors hover:bg-panel-2/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
                    >
                      <span
                        className={`shrink-0 whitespace-nowrap rounded-full px-1.5 py-px text-[10px] font-medium leading-4 ${
                          entry.status === "success"
                            ? "bg-success-wash text-success"
                            : "bg-danger-wash text-danger"
                        }`}
                      >
                        {t(entry.status === "success" ? "dms.history.success" : "dms.history.failed")}
                      </span>
                      <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink">{entry.sql}</span>
                      <span className="shrink-0 whitespace-nowrap tabular-nums text-[10px] text-muted-foreground">
                        {t("dms.history.duration", { ms: entry.durationMs })}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </div>
      </div>
    </div>
  );
}
