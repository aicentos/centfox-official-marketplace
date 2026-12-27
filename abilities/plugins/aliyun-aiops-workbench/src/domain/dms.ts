import { USER_AGENT } from "./constants";
import { asArray, asBoolean, asRecord, asString, pickString } from "./values";

export const DMS_DEFAULT_SQL = "SHOW TABLES";

export interface DmsDatabase {
  databaseId: string;
  schemaName: string;
  dbType: string;
  host: string;
  port: string;
}

export interface DmsResultSet {
  success: boolean;
  message: string | null;
  columns: string[];
  rows: string[][];
  rowCount: number;
}

export interface DmsScriptResult {
  success: boolean;
  errorMessage: string | null;
  results: DmsResultSet[];
}

export interface DmsTenantResult {
  tid: string | null;
  errorMessage: string | null;
}

export interface DmsDatabaseSearchResult {
  databases: DmsDatabase[];
  errorMessage: string | null;
}

export interface CommonCommandOptions {
  region: string;
  userAgent?: string;
}

function userAgentOrDefault(userAgent: string | undefined): string {
  return userAgent && userAgent.trim() ? userAgent : USER_AGENT;
}

export function buildGetActiveTenantArgs(options: CommonCommandOptions): string[] {
  return [
    "dms-enterprise",
    "get-user-active-tenant",
    "--region",
    options.region,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
    "--read-timeout",
    "10",
    "--connect-timeout",
    "10",
  ];
}

export function buildSearchDatabaseArgs(
  options: CommonCommandOptions & { tid: string; searchKey: string },
): string[] {
  return [
    "dms-enterprise",
    "search-database",
    "--tid",
    options.tid,
    "--search-key",
    options.searchKey,
    "--region",
    options.region,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
    "--read-timeout",
    "10",
    "--connect-timeout",
    "10",
  ];
}

export function parseActiveTenant(payload: unknown): DmsTenantResult {
  const record = asRecord(payload);
  if (!record) return { tid: null, errorMessage: "Unexpected response while reading the DMS tenant." };
  if (asBoolean(record.Success) === false) {
    return { tid: null, errorMessage: pickString(record, ["ErrorMessage", "Message"]) ?? "Could not resolve the DMS tenant." };
  }
  const tenant = asRecord(record.Tenant);
  const tid = asString(tenant?.Tid) ?? asString(tenant?.TenantId) ?? asString(record.Tid);
  if (!tid) return { tid: null, errorMessage: pickString(record, ["ErrorMessage", "Message"]) ?? "No DMS tenant ID was returned." };
  return { tid, errorMessage: null };
}

export function parseSearchDatabases(payload: unknown): DmsDatabaseSearchResult {
  const record = asRecord(payload);
  if (!record) return { databases: [], errorMessage: "Unexpected response while searching databases." };
  if (asBoolean(record.Success) === false) {
    return { databases: [], errorMessage: pickString(record, ["ErrorMessage", "Message"]) ?? "Database search failed." };
  }
  const list = asRecord(record.SearchDatabaseList);
  const rawDatabases = asArray(list?.SearchDatabase ?? record.SearchDatabase ?? record.Databases);
  const databases: DmsDatabase[] = [];
  for (const item of rawDatabases) {
    const entry = asRecord(item);
    if (!entry) continue;
    const databaseId = asString(entry.DatabaseId) ?? asString(entry.DbId);
    if (!databaseId) continue;
    databases.push({
      databaseId,
      schemaName: pickString(entry, ["SchemaName", "DatabaseName", "Name"]) ?? "—",
      dbType: pickString(entry, ["DbType", "Engine"]) ?? "—",
      host: pickString(entry, ["Host", "HostAddress"]) ?? "—",
      port: asString(entry.Port) ?? "—",
    });
  }
  return { databases, errorMessage: null };
}

export type SqlValidation =
  | { ok: true }
  | { ok: false; reason: "empty" | "not-read-only" | "multiple-statements" | "forbidden-keyword"; keyword?: string };

const READ_ONLY_START = /^(?:select|show|desc|describe|explain|with)\b/iu;
const FORBIDDEN_KEYWORDS = [
  "insert",
  "update",
  "delete",
  "drop",
  "alter",
  "create",
  "truncate",
  "rename",
  "replace",
  "merge",
  "grant",
  "revoke",
  "call",
  "execute",
  "exec",
  "prepare",
  "deallocate",
  "handler",
  "load",
  "lock",
  "unlock",
  "flush",
  "kill",
  "shutdown",
  "set",
  "into\\s+outfile",
  "into\\s+dumpfile",
];

function stripSqlNoise(sql: string): string {
  return sql
    .replace(/\/\*[\s\S]*?\*\//gu, " ")
    .replace(/--[^\n\r]*/gu, " ")
    .replace(/#[^\n\r]*/gu, " ")
    .replace(/'(?:''|\\.|[^'])*'/gu, "''")
    .replace(/"(?:""|\\.|[^"])*"/gu, '""')
    .replace(/`(?:``|[^`])*`/gu, "`id`");
}

/** Front-end guard: only read-only statements may be sent to the DMS Agent Data Gateway. */
export function validateReadOnlySql(sql: string): SqlValidation {
  const trimmed = sql.trim();
  if (!trimmed) return { ok: false, reason: "empty" };
  const cleaned = stripSqlNoise(trimmed).trim();
  if (!READ_ONLY_START.test(cleaned)) return { ok: false, reason: "not-read-only" };

  const withoutTrailing = cleaned.replace(/;\s*$/u, "");
  if (withoutTrailing.includes(";")) return { ok: false, reason: "multiple-statements" };

  const lower = withoutTrailing.toLowerCase();
  // SHOW / DESC / DESCRIBE are metadata reads; `SHOW CREATE TABLE` is safe and must not
  // trip the DDL keyword guard.
  if (/^(?:show|desc|describe)\b/u.test(lower)) return { ok: true };
  for (const keyword of FORBIDDEN_KEYWORDS) {
    const pattern = new RegExp(`\\b(?:${keyword})\\b`, "iu");
    if (pattern.test(lower)) {
      return { ok: false, reason: "forbidden-keyword", keyword: keyword.replace(/\\s\+/gu, " ") };
    }
  }
  return { ok: true };
}
