import type { PluginNetworkApi, PluginSecretsApi, PluginStorageApi } from "@astravia-org/plugin-sdk";
import { DEFAULT_REGION } from "../domain/constants";
import type { DmsResultSet } from "../domain/dms";
import { asArray, asNumber, asRecord, asString, pickString, scalarText, type JsonRecord } from "../domain/values";
import { sanitizeText } from "./aliyun-runtime";

export const DMS_GATEWAY_PATH = "/service/http";
export const DMS_GATEWAY_CONFIG_PATH = "dms-gateway.json";
export const DMS_GATEWAY_TOKEN_SECRET_KEY = "dms-gateway-access-token";
export const DMS_GATEWAY_TIMEOUT_MS = 60_000;

/** Region -> Agent Data Gateway host. Unknown regions fall back to the same pattern. */
export const DMS_GATEWAY_HOSTS: Readonly<Record<string, string>> = {
  "cn-hangzhou": "agentic-onequery-cn-hangzhou.proxy.dms.aliyuncs.com",
  "cn-shanghai": "agentic-onequery-cn-shanghai.proxy.dms.aliyuncs.com",
  "cn-beijing": "agentic-onequery-cn-beijing.proxy.dms.aliyuncs.com",
  "cn-shenzhen": "agentic-onequery-cn-shenzhen.proxy.dms.aliyuncs.com",
  "cn-zhangjiakou": "agentic-onequery-cn-zhangjiakou.proxy.dms.aliyuncs.com",
  "cn-hongkong": "agentic-onequery-cn-hongkong.proxy.dms.aliyuncs.com",
  "ap-southeast-1": "agentic-onequery-ap-southeast-1.proxy.dms.aliyuncs.com",
  "ap-southeast-3": "agentic-onequery-ap-southeast-3.proxy.dms.aliyuncs.com",
  "ap-northeast-1": "agentic-onequery-ap-northeast-1.proxy.dms.aliyuncs.com",
  "cn-guangzhou": "agentic-onequery-cn-guangzhou.proxy.dms.aliyuncs.com",
  "cn-wulanchabu": "agentic-onequery-cn-wulanchabu.proxy.dms.aliyuncs.com",
  "ap-northeast-2": "agentic-onequery-ap-northeast-2.proxy.dms.aliyuncs.com",
  "us-west-1": "agentic-onequery-us-west-1.proxy.dms.aliyuncs.com",
  "us-east-1": "agentic-onequery-us-east-1.proxy.dms.aliyuncs.com",
  "me-east-1": "agentic-onequery-me-east-1.proxy.dms.aliyuncs.com",
};

export function normalizeDmsRegion(region: string): string {
  const trimmed = region.trim().toLowerCase();
  return trimmed || DEFAULT_REGION;
}

export function dmsGatewayHost(region: string): string {
  const normalized = normalizeDmsRegion(region);
  return DMS_GATEWAY_HOSTS[normalized] ?? `agentic-onequery-${normalized}.proxy.dms.aliyuncs.com`;
}

export function buildDmsGatewayUrl(region: string): string {
  return `https://${dmsGatewayHost(region)}${DMS_GATEWAY_PATH}`;
}

/** Schema is always "<catalog>." or "<catalog>.<database>"; dots inside the catalog are preserved. */
export function buildDmsGatewaySchema(catalog: string, database?: string | null): string {
  const trimmedCatalog = catalog.trim();
  if (!trimmedCatalog) throw new Error("Catalog name is required.");
  return `${trimmedCatalog}.${(database ?? "").trim()}`;
}

export interface DmsGatewayBodyInput {
  accessToken: string;
  agentId: string;
  catalog: string;
  database?: string | null;
  sql: string;
}

export interface DmsGatewayRequestBody {
  accessKey: string;
  accessSecret: string;
  schema: string;
  query: string;
}

/** Builds the gateway JSON body. accessKey is the AccessToken; accessSecret is the AgentId. */
export function buildDmsGatewayBody(input: DmsGatewayBodyInput): DmsGatewayRequestBody {
  return {
    accessKey: input.accessToken,
    accessSecret: input.agentId,
    schema: buildDmsGatewaySchema(input.catalog, input.database),
    query: input.sql,
  };
}

export interface DmsGatewayErrorInfo {
  errorCode: string | null;
  message: string;
  traceId: string | null;
  httpStatus: number | null;
}

export type DmsGatewayResponse =
  | { type: "RESULTSET"; resultSet: DmsResultSet; error: null }
  | { type: "OK"; resultSet: null; error: null }
  | { type: "ERROR"; resultSet: null; error: DmsGatewayErrorInfo }
  | { type: "UNKNOWN"; resultSet: null; error: DmsGatewayErrorInfo };

function readColumnMetaName(value: unknown, index: number): string {
  if (typeof value === "string") return value.trim() || `col_${index + 1}`;
  const record = asRecord(value);
  return (
    pickString(record, ["name", "columnName", "column", "label", "key", "field"]) ?? `col_${index + 1}`
  );
}

function parseColumnMetas(raw: unknown): string[] {
  return asArray(raw).map((item, index) => readColumnMetaName(item, index));
}

function parseGatewayRows(rawRows: unknown, initialColumns: string[]): { columns: string[]; rows: string[][] } {
  const columns = [...initialColumns];
  const rows: string[][] = [];
  const rawArray = asArray(rawRows);
  if (columns.length === 0) {
    for (const raw of rawArray) {
      const record = asRecord(raw);
      if (!record) continue;
      for (const key of Object.keys(record)) {
        if (!columns.includes(key)) columns.push(key);
      }
    }
  }
  for (const raw of rawArray) {
    if (Array.isArray(raw)) {
      rows.push(raw.map((cell) => scalarText(cell)));
      continue;
    }
    const record = asRecord(raw);
    if (!record) {
      rows.push([scalarText(raw)]);
      continue;
    }
    rows.push(columns.map((column) => scalarText(record[column])));
  }
  return { columns, rows };
}

function readErrorInfo(source: JsonRecord | null, fallback: JsonRecord | null, httpStatus: number | null): DmsGatewayErrorInfo {
  const merged: JsonRecord = { ...(fallback ?? {}), ...(source ?? {}) };
  const message =
    pickString(merged, ["message", "Message", "errorMessage", "ErrorMessage", "error_msg", "msg"]) ??
    (httpStatus !== null && httpStatus >= 400 ? `The DMS gateway responded with HTTP ${httpStatus}.` : "The DMS gateway returned an error.");
  const errorCode = pickString(merged, ["errorCode", "ErrorCode", "code", "Code"]);
  const traceId = pickString(merged, ["traceId", "traceID", "TraceId", "requestId", "RequestId"]);
  const bodyStatus = asNumber(merged.httpStatus ?? merged.status ?? merged.statusCode);
  return {
    errorCode,
    message,
    traceId,
    httpStatus: bodyStatus ?? httpStatus,
  };
}

/**
 * Parses an Agent Data Gateway response. The business `type` wins over the HTTP status:
 * a 200 can still carry `type: "ERROR"`, and an HTTP error can carry a JSON error body.
 */
export function parseDmsGatewayResponse(payload: unknown, httpStatus: number | null = null): DmsGatewayResponse {
  const root = asRecord(payload);
  const nested = asRecord(root?.data) ?? asRecord(root?.result);
  const nestedLooksLikeBody =
    nested !== null &&
    (nested.type !== undefined ||
      nested.columnMetas !== undefined ||
      nested.rows !== undefined ||
      nested.errorCode !== undefined);
  const source = nestedLooksLikeBody ? nested : root;
  const typeText = (pickString(source, ["type", "resultType"]) ?? pickString(root, ["type"]) ?? "").toUpperCase();

  if (typeText === "ERROR") {
    return { type: "ERROR", resultSet: null, error: readErrorInfo(source, root, httpStatus) };
  }
  if (typeText === "OK") {
    return { type: "OK", resultSet: null, error: null };
  }
  if (typeText === "RESULTSET") {
    const columns = parseColumnMetas(source?.columnMetas ?? source?.columns);
    const rawRows = source?.rows ?? source?.rowsData ?? [];
    const { columns: parsedColumns, rows } = parseGatewayRows(rawRows, columns);
    const count = asNumber(source?.count ?? source?.totalCount) ?? rows.length;
    return {
      type: "RESULTSET",
      resultSet: {
        success: true,
        message: pickString(source, ["message", "Message"]),
        columns: parsedColumns,
        rows,
        rowCount: count,
      },
      error: null,
    };
  }
  if (
    source &&
    (Array.isArray(source.columnMetas) || Array.isArray(source.rows)) &&
    !pickString(source, ["errorCode", "ErrorCode", "code"])
  ) {
    const columns = parseColumnMetas(source.columnMetas);
    const { columns: parsedColumns, rows } = parseGatewayRows(source.rows ?? [], columns);
    const count = asNumber(source.count) ?? rows.length;
    return {
      type: "RESULTSET",
      resultSet: { success: true, message: null, columns: parsedColumns, rows, rowCount: count },
      error: null,
    };
  }
  const error = readErrorInfo(source, root, httpStatus);
  if (httpStatus !== null && httpStatus >= 400) {
    return { type: "ERROR", resultSet: null, error };
  }
  return {
    type: "UNKNOWN",
    resultSet: null,
    error: { ...error, message: "Unexpected response from the DMS Agent Data Gateway." },
  };
}

export function formatDmsGatewayError(error: DmsGatewayErrorInfo): string {
  const lines = [error.message];
  if (error.errorCode) lines.push(`errorCode: ${error.errorCode}`);
  if (error.traceId) lines.push(`traceId: ${error.traceId}`);
  if (error.httpStatus !== null && error.httpStatus !== undefined) lines.push(`HTTP ${error.httpStatus}`);
  return lines.join(" · ");
}

/** Replaces any literal occurrence of the secret with *** in addition to standard sanitization. */
export function redactDmsSecret(input: string, secret: string | null | undefined): string {
  let output = sanitizeText(input);
  const trimmed = (secret ?? "").trim();
  if (trimmed.length >= 4) output = output.split(trimmed).join("***");
  return output;
}

export interface DmsGatewayConfig {
  agentId: string;
  catalog: string;
  database: string;
  region: string;
}

export interface DmsGatewayConfigState extends DmsGatewayConfig {
  hasAccessToken: boolean;
  configured: boolean;
  persistence: "persistent" | "memory";
  storageAvailable: boolean;
  secretsAvailable: boolean;
}

export interface DmsGatewaySaveInput {
  agentId: string;
  catalog: string;
  database: string;
  region: string;
  /** Omit or leave empty to keep the previously saved token. */
  accessToken?: string;
}

export interface DmsGatewaySaveResult {
  ok: boolean;
  config: DmsGatewayConfigState;
  errorKey?: "agentId" | "catalog" | "accessToken";
}

export type DmsGatewayErrorKind = "not-configured" | "invalid-config" | "permission" | "network" | "gateway";

export interface DmsGatewayExecuteInput {
  region: string;
  sql: string;
}

export interface DmsGatewayExecuteResult {
  ok: boolean;
  results: DmsResultSet[];
  errorMessage: string | null;
  errorCode: string | null;
  traceId: string | null;
  httpStatus: number | null;
  errorKind?: DmsGatewayErrorKind;
}

export interface DmsGatewayClient {
  loadConfig(): Promise<DmsGatewayConfigState>;
  saveConfig(input: DmsGatewaySaveInput): Promise<DmsGatewaySaveResult>;
  execute(input: DmsGatewayExecuteInput): Promise<DmsGatewayExecuteResult>;
}

export interface DmsGatewayContext {
  network?: { request?: PluginNetworkApi["request"] };
  storage?: Pick<PluginStorageApi, "readFile" | "writeFile"> & Partial<Pick<PluginStorageApi, "commit">>;
  secrets?: Partial<Pick<PluginSecretsApi, "get" | "set" | "has" | "delete">>;
  permissions?: { has(permission: string): boolean };
}

function emptyConfig(): DmsGatewayConfig {
  return { agentId: "", catalog: "", database: "", region: DEFAULT_REGION };
}

function readStoredConfig(raw: string | null): Partial<DmsGatewayConfig> | null {
  if (!raw) return null;
  try {
    const parsed = asRecord(JSON.parse(raw));
    if (!parsed) return null;
    return {
      agentId: asString(parsed.agentId) ?? "",
      catalog: asString(parsed.catalog) ?? "",
      database: asString(parsed.database) ?? "",
      region: asString(parsed.region) ?? DEFAULT_REGION,
    };
  } catch {
    return null;
  }
}

export function createDmsGatewayClient(ctx: DmsGatewayContext): DmsGatewayClient {
  let memoryConfig: DmsGatewayConfig = emptyConfig();
  let memoryToken: string | null = null;
  let configPersisted = false;
  let tokenPersisted = false;

  function allowed(permission: string): boolean {
    if (!ctx.permissions) return true;
    try {
      return ctx.permissions.has(permission);
    } catch {
      return false;
    }
  }

  function storageAvailable(): boolean {
    return Boolean(ctx.storage) && allowed("storage.read") && allowed("storage.write");
  }

  function secretsAvailable(): boolean {
    return Boolean(ctx.secrets?.get) && Boolean(ctx.secrets?.set) && allowed("secrets.read") && allowed("secrets.write");
  }

  function state(): DmsGatewayConfigState {
    const storageOk = storageAvailable();
    const secretsOk = secretsAvailable();
    const hasAccessToken = Boolean(memoryToken && memoryToken.trim());
    const configured = Boolean(memoryConfig.agentId && memoryConfig.catalog && hasAccessToken);
    return {
      ...memoryConfig,
      hasAccessToken,
      configured,
      persistence: configPersisted && tokenPersisted ? "persistent" : "memory",
      storageAvailable: storageOk,
      secretsAvailable: secretsOk,
    };
  }

  async function loadConfig(): Promise<DmsGatewayConfigState> {
    if (ctx.storage && allowed("storage.read")) {
      try {
        const raw = await ctx.storage.readFile(DMS_GATEWAY_CONFIG_PATH, "utf8");
        const parsed = readStoredConfig(raw);
        if (parsed) {
          memoryConfig = { ...memoryConfig, ...parsed };
          configPersisted = true;
        }
      } catch {
        configPersisted = false;
      }
    }
    if (ctx.secrets?.get && allowed("secrets.read")) {
      try {
        const token = await ctx.secrets.get(DMS_GATEWAY_TOKEN_SECRET_KEY);
        if (token && token.trim()) {
          memoryToken = token.trim();
          tokenPersisted = true;
        }
      } catch {
        tokenPersisted = false;
      }
    }
    return state();
  }

  async function saveConfig(input: DmsGatewaySaveInput): Promise<DmsGatewaySaveResult> {
    const agentId = input.agentId.trim();
    const catalog = input.catalog.trim();
    const database = input.database.trim();
    const region = input.region.trim() || DEFAULT_REGION;
    if (!agentId) return { ok: false, config: state(), errorKey: "agentId" };
    if (!catalog) return { ok: false, config: state(), errorKey: "catalog" };
    const nextToken = (input.accessToken ?? "").trim();
    if (nextToken) {
      memoryToken = nextToken;
      tokenPersisted = false;
    }
    if (!memoryToken) return { ok: false, config: state(), errorKey: "accessToken" };

    memoryConfig = { agentId, catalog, database, region };

    if (ctx.storage && allowed("storage.write")) {
      try {
        const payload = JSON.stringify({ version: 1, agentId, catalog, database, region });
        await ctx.storage.writeFile(DMS_GATEWAY_CONFIG_PATH, payload, "utf8");
        configPersisted = true;
      } catch {
        configPersisted = false;
      }
    } else {
      configPersisted = false;
    }

    if (ctx.secrets?.set && allowed("secrets.write")) {
      try {
        await ctx.secrets.set(DMS_GATEWAY_TOKEN_SECRET_KEY, memoryToken);
        tokenPersisted = true;
      } catch {
        tokenPersisted = false;
      }
    } else {
      tokenPersisted = false;
    }
    return { ok: true, config: state() };
  }

  function failure(
    errorKind: DmsGatewayErrorKind,
    message: string,
    extras: Partial<DmsGatewayExecuteResult> = {},
  ): DmsGatewayExecuteResult {
    const rawMessage = extras.errorMessage ?? message;
    return {
      ok: false,
      results: [],
      errorMessage: redactDmsSecret(rawMessage, memoryToken),
      errorCode: extras.errorCode ?? null,
      traceId: extras.traceId ?? null,
      httpStatus: extras.httpStatus ?? null,
      errorKind: extras.errorKind ?? errorKind,
    };
  }

  async function resolveToken(): Promise<string | null> {
    if (memoryToken && memoryToken.trim()) return memoryToken.trim();
    if (ctx.secrets?.get && allowed("secrets.read")) {
      try {
        const token = await ctx.secrets.get(DMS_GATEWAY_TOKEN_SECRET_KEY);
        if (token && token.trim()) {
          memoryToken = token.trim();
          tokenPersisted = true;
          return memoryToken;
        }
      } catch {
        // Secrets unavailable; fall through to the not-configured state.
      }
    }
    return null;
  }

  async function execute(input: DmsGatewayExecuteInput): Promise<DmsGatewayExecuteResult> {
    const token = await resolveToken();
    const config = memoryConfig;
    if (!token || !config.agentId || !config.catalog) {
      return failure("not-configured", "Configure the DMS Agent Data Gateway (AgentId, Catalog and AccessToken) before running SQL.", {
        errorKind: "not-configured",
      });
    }
    if (!ctx.network?.request || !allowed("network.fetch")) {
      return failure("permission", "network.fetch is not available for this plugin.", { errorCode: "NETWORK_PERMISSION" });
    }
    const region = input.region.trim() || config.region || DEFAULT_REGION;
    if (!region) {
      return failure("invalid-config", "A region is required to reach the DMS Agent Data Gateway.");
    }
    const url = buildDmsGatewayUrl(region);
    const body = buildDmsGatewayBody({
      accessToken: token,
      agentId: config.agentId,
      catalog: config.catalog,
      database: config.database,
      sql: input.sql.trim(),
    });

    let response;
    try {
      response = await ctx.network.request({
        url,
        method: "POST",
        headers: { "Content-Type": "application/json;charset=utf-8" },
        body: { type: "json", value: body },
        responseType: "json",
        timeoutMs: DMS_GATEWAY_TIMEOUT_MS,
      });
    } catch (thrown) {
      const message = thrown instanceof Error ? thrown.message : typeof thrown === "string" ? thrown : "Network request failed.";
      return failure("network", message, { errorMessage: message });
    }

    let payload: unknown = response.body;
    if (typeof payload === "string") {
      try {
        payload = JSON.parse(payload);
      } catch {
        // Leave as text; the parser below treats it as an unexpected response.
      }
    }
    const parsed = parseDmsGatewayResponse(payload, response.status);
    if (parsed.type === "RESULTSET") {
      return {
        ok: true,
        results: parsed.resultSet ? [parsed.resultSet] : [],
        errorMessage: null,
        errorCode: null,
        traceId: null,
        httpStatus: response.status,
      };
    }
    if (parsed.type === "OK") {
      return { ok: true, results: [], errorMessage: null, errorCode: null, traceId: null, httpStatus: response.status };
    }
    const info = parsed.error;
    return failure("gateway", formatDmsGatewayError(info), {
      errorCode: info.errorCode,
      traceId: info.traceId,
      httpStatus: info.httpStatus ?? response.status,
    });
  }

  return { loadConfig, saveConfig, execute };
}
