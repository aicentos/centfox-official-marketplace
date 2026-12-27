import { USER_AGENT } from "./constants";
import { asArray, asRecord, pickField, pickFieldNumber, pickFieldString } from "./values";

export interface OssCommandOptions {
  region: string;
  userAgent?: string;
}

function userAgentOrDefault(userAgent: string | undefined): string {
  return userAgent && userAgent.trim() ? userAgent : USER_AGENT;
}

export interface OssBucket {
  name: string;
  location: string;
  storageClass: string;
  creationDate: string;
}

export interface OssBucketStat {
  objectCount: number | null;
  storageBytes: number | null;
  multipartUploadCount: number | null;
  lastModifiedTime: string | null;
}

export interface OssObjectEntry {
  uri: string;
  key: string;
  lastModified: string | null;
  sizeBytes: number | null;
  storageClass: string | null;
  isFolder: boolean;
  raw: string;
}

export function buildListBucketsArgs(options: OssCommandOptions): string[] {
  return [
    "ossutil",
    "api",
    "list-buckets",
    "--output-format",
    "json",
    "--read-timeout",
    "60",
    "--connect-timeout",
    "30",
    "--user-agent",
    userAgentOrDefault(options.userAgent),
    "--region",
    options.region,
  ];
}

export function buildBucketStatArgs(options: OssCommandOptions & { bucket: string }): string[] {
  return [
    "ossutil",
    "api",
    "get-bucket-stat",
    "--bucket",
    options.bucket,
    "--output-format",
    "json",
    "--user-agent",
    userAgentOrDefault(options.userAgent),
    "--region",
    options.region,
  ];
}

export function buildListObjectsArgs(options: OssCommandOptions & { bucket: string; prefix?: string }): string[] {
  const prefix = (options.prefix ?? "").replace(/^\/+/u, "");
  const target = prefix ? `oss://${options.bucket}/${prefix}` : `oss://${options.bucket}/`;
  return [
    "ossutil",
    "ls",
    target,
    "--region",
    options.region,
    "--user-agent",
    userAgentOrDefault(options.userAgent),
  ];
}

export function parseListBuckets(payload: unknown): OssBucket[] {
  let raw: unknown[] = [];
  if (Array.isArray(payload)) {
    raw = payload;
  } else {
    const record = asRecord(payload);
    const buckets = pickField(record, ["Buckets"]);
    if (Array.isArray(buckets)) {
      raw = buckets;
    } else {
      const bucketContainer = asRecord(buckets);
      const nested = pickField(bucketContainer, ["Bucket", "bucket"]);
      raw = asArray(nested ?? pickField(record, ["BucketList", "bucketList", "Items"]));
    }
  }
  const buckets: OssBucket[] = [];
  for (const item of raw) {
    const entry = asRecord(item);
    if (!entry) continue;
    const name = pickFieldString(entry, ["Name", "name", "bucketName", "BucketName"]);
    if (!name) continue;
    buckets.push({
      name,
      location: pickFieldString(entry, ["Location", "location", "Region", "region"]) ?? "—",
      storageClass: pickFieldString(entry, ["StorageClass", "storageClass"]) ?? "—",
      creationDate: pickFieldString(entry, ["CreationDate", "creationDate", "CreationTime"]) ?? "—",
    });
  }
  return buckets;
}

export function parseBucketStat(payload: unknown): OssBucketStat {
  const record = asRecord(payload);
  return {
    objectCount: pickFieldNumber(record, ["ObjectCount", "objectCount"]),
    storageBytes: pickFieldNumber(record, ["Storage", "storage", "StorageSize", "storageSize"]),
    multipartUploadCount: pickFieldNumber(record, ["MultipartUploadCount", "multipartUploadCount"]),
    lastModifiedTime: pickFieldString(record, ["LastModifiedTime", "lastModifiedTime"]),
  };
}

export function formatBytes(bytes: number | null): string {
  if (bytes === null || !Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB", "PB"];
  let value = bytes;
  let unitIndex = 0;
  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024;
    unitIndex += 1;
  }
  const digits = unitIndex === 0 ? 0 : value >= 100 ? 0 : value >= 10 ? 1 : 2;
  return `${value.toFixed(digits)} ${units[unitIndex]}`;
}

const STORAGE_CLASSES = ["Standard-IA", "ColdArchive", "DeepColdArchive", "Standard", "IA", "Archive"];

/** Parses `ossutil ls` text output into object rows, keeping the raw line for reference. */
export function parseOssutilLs(stdout: string, bucket: string): OssObjectEntry[] {
  const prefix = `oss://${bucket}/`;
  const entries: OssObjectEntry[] = [];
  for (const rawLine of stdout.split(/\r?\n/u)) {
    const line = rawLine.trim();
    if (!line.includes("oss://")) continue;
    const uriMatch = /oss:\/\/[^\s]+/u.exec(line);
    if (!uriMatch) continue;
    const uri = uriMatch[0];
    const key = uri.startsWith(prefix) ? uri.slice(prefix.length) : uri.replace(/^oss:\/\/[^/]+\/?/u, "");
    const dateMatch = /(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?)/u.exec(line);
    const sizeMatch =
      /(?:^|\s)(\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?)\s+(\d+)\s/u.exec(line) ??
      /(?:^|\s)(\d+)\s+(?:Standard-IA|ColdArchive|DeepColdArchive|Standard|IA|Archive)\b/u.exec(line);
    let sizeBytes: number | null = null;
    if (sizeMatch) {
      const candidate = "2" in sizeMatch ? sizeMatch[2] : sizeMatch[1];
      const parsed = Number(candidate);
      if (Number.isFinite(parsed)) sizeBytes = parsed;
    }
    const storageClass = STORAGE_CLASSES.find((name) => new RegExp(`(?:^|\\s)${name}(?:\\s|$)`, "u").test(line)) ?? null;
    entries.push({
      uri,
      key: key || "/",
      lastModified: dateMatch ? dateMatch[1] : null,
      sizeBytes,
      storageClass,
      isFolder: key.endsWith("/"),
      raw: line,
    });
  }
  return entries;
}
