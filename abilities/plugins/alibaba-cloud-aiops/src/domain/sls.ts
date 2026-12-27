import { USER_AGENT } from "./constants";
import {
  asArray,
  asRecord,
  asString,
  pickField,
  pickFieldNumber,
  pickFieldString,
  scalarText,
  type JsonRecord,
} from "./values";

export interface SlsCommandOptions {
  region: string;
  userAgent?: string;
}

function userAgentOrDefault(userAgent: string | undefined): string {
  return userAgent && userAgent.trim() ? userAgent : USER_AGENT;
}

export const SLS_TIME_RANGES = [
  { id: "15m", seconds: 900 },
  { id: "1h", seconds: 3600 },
  { id: "24h", seconds: 86400 },
] as const;

export type SlsTimeRangeId = (typeof SLS_TIME_RANGES)[number]["id"];

export function slsRangeSeconds(id: SlsTimeRangeId): number {
  return SLS_TIME_RANGES.find((range) => range.id === id)?.seconds ?? 900;
}

export interface SlsLogsMeta {
  count: number;
  progress: string;
  returnedRows: number;
}

export interface SlsLogsResult {
  meta: SlsLogsMeta;
  columns: string[];
  rows: JsonRecord[];
}

export function buildListProjectsArgs(options: SlsCommandOptions): string[] {
  return ["sls", "list-project", "--region", options.region, "--user-agent", userAgentOrDefault(options.userAgent)];
}

export function buildListLogStoresArgs(options: SlsCommandOptions & { project: string }): string[] {
  return [
    "sls",
    "list-log-stores",
    "--project",
    options.project,
    "--region",
    options.region,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function buildGetLogsV2Args(
  options: SlsCommandOptions & {
    project: string;
    logstore: string;
    from: number;
    to: number;
    query: string;
  },
): string[] {
  return [
    "sls",
    "get-logs-v2",
    "--project",
    options.project,
    "--logstore",
    options.logstore,
    "--from",
    String(Math.floor(options.from)),
    "--to",
    String(Math.floor(options.to)),
    "--query",
    options.query,
    "--line",
    "100",
    "--offset",
    "0",
    "--reverse",
    "true",
    "--region",
    options.region,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

function dedupe(values: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const value of values) {
    if (seen.has(value)) continue;
    seen.add(value);
    result.push(value);
  }
  return result;
}

function nameOf(item: unknown, keys: readonly string[]): string | null {
  const direct = asString(item);
  if (direct) return direct;
  return pickFieldString(asRecord(item), keys);
}

export function parseSlsProjects(payload: unknown): string[] {
  let raw: unknown[] = [];
  if (Array.isArray(payload)) {
    raw = payload;
  } else {
    const record = asRecord(payload);
    const candidate = pickField(record, ["projects", "Projects", "project", "Project", "data", "items"]);
    if (Array.isArray(candidate)) raw = candidate;
    else {
      const nested = asRecord(candidate);
      raw = asArray(pickField(nested, ["projects", "Projects", "project", "items"]));
    }
  }
  return dedupe(
    raw
      .map((item) => nameOf(item, ["projectName", "ProjectName", "project", "name", "Name"]))
      .filter((item): item is string => item !== null),
  );
}

export function parseSlsLogStores(payload: unknown): string[] {
  let raw: unknown[] = [];
  if (Array.isArray(payload)) {
    raw = payload;
  } else {
    const record = asRecord(payload);
    const candidate = pickField(record, ["logstores", "Logstores", "logStores", "LogStores", "data", "items"]);
    raw = Array.isArray(candidate) ? candidate : asArray(pickField(asRecord(candidate), ["logstores", "Logstores", "items"]));
  }
  return dedupe(
    raw
      .map((item) => nameOf(item, ["logstoreName", "LogstoreName", "logstore", "name", "Name"]))
      .filter((item): item is string => item !== null),
  );
}

export function parseGetLogsV2(payload: unknown): SlsLogsResult {
  const record = asRecord(payload) ?? {};
  const meta = asRecord(pickField(record, ["meta", "Meta"])) ?? {};
  const count = pickFieldNumber(meta, ["count", "Count"]) ?? 0;
  const progressValue = pickField(meta, ["progress", "Progress"]);
  const progress = progressValue === undefined || progressValue === null ? "—" : scalarText(progressValue);
  const rawRows = asArray(pickField(record, ["data", "Data"]));
  const rows: JsonRecord[] = rawRows
    .map((item) => asRecord(item))
    .filter((item): item is JsonRecord => item !== null);

  const columns: string[] = [];
  const seen = new Set<string>();
  for (const row of rows) {
    for (const key of Object.keys(row)) {
      if (seen.has(key)) continue;
      seen.add(key);
      columns.push(key);
    }
  }
  if (seen.has("__time__")) {
    const index = columns.indexOf("__time__");
    if (index > 0) {
      columns.splice(index, 1);
      columns.unshift("__time__");
    }
  }
  return {
    meta: { count, progress, returnedRows: rows.length },
    columns,
    rows,
  };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

/** Formats SLS `__time__` (epoch seconds or milliseconds) as local `YYYY-MM-DD HH:mm:ss`. */
export function formatSlsTime(value: unknown): string {
  let millis: number | null = null;
  if (typeof value === "number" && Number.isFinite(value)) millis = value;
  else if (typeof value === "string" && /^\d+$/u.test(value.trim())) millis = Number(value.trim());
  if (millis === null) return scalarText(value);
  const date = new Date(millis < 1e12 ? millis * 1000 : millis);
  if (Number.isNaN(date.getTime())) return scalarText(value);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}
