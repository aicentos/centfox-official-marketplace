export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

export function asRecord(value: unknown): JsonRecord | null {
  return isRecord(value) ? value : null;
}

export function asArray(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

/** Returns a trimmed non-empty string, otherwise null. */
export function asString(value: unknown): string | null {
  if (typeof value === "string") {
    const trimmed = value.trim();
    return trimmed ? trimmed : null;
  }
  if (typeof value === "number" && Number.isFinite(value)) return String(value);
  return null;
}

export function asNumber(value: unknown): number | null {
  if (typeof value === "number" && Number.isFinite(value)) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value);
    if (Number.isFinite(parsed)) return parsed;
  }
  return null;
}

export function asBoolean(value: unknown): boolean | null {
  if (typeof value === "boolean") return value;
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

/** Best-effort text for table cells; null/undefined becomes an empty string. */
export function scalarText(value: unknown): string {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

export function pickString(record: JsonRecord | null, keys: readonly string[]): string | null {
  if (!record) return null;
  for (const key of keys) {
    const value = asString(record[key]);
    if (value !== null) return value;
  }
  return null;
}

export function pickNumber(record: JsonRecord | null, keys: readonly string[]): number | null {
  if (!record) return null;
  for (const key of keys) {
    const value = asNumber(record[key]);
    if (value !== null) return value;
  }
  return null;
}

/** Looks a field up by exact name first, then case-insensitively (CLI JSON casing varies). */
export function pickField(record: JsonRecord | null, names: readonly string[]): unknown {
  if (!record) return undefined;
  for (const name of names) {
    if (name in record) return record[name];
  }
  const lowered = new Set(names.map((name) => name.toLowerCase()));
  for (const [key, value] of Object.entries(record)) {
    if (lowered.has(key.toLowerCase())) return value;
  }
  return undefined;
}

export function pickFieldString(record: JsonRecord | null, names: readonly string[]): string | null {
  return asString(pickField(record, names));
}

export function pickFieldNumber(record: JsonRecord | null, names: readonly string[]): number | null {
  return asNumber(pickField(record, names));
}

/** Collects string arrays from `{ Key: string[] }` envelopes or plain arrays. */
export function stringList(value: unknown): string[] {
  if (Array.isArray(value)) {
    return value.map((item) => asString(item)).filter((item): item is string => item !== null);
  }
  const record = asRecord(value);
  if (!record) return [];
  for (const key of ["IpAddress", "SecurityGroupId", "Items"]) {
    if (Array.isArray(record[key])) {
      return (record[key] as unknown[])
        .map((item) => asString(item))
        .filter((item): item is string => item !== null);
    }
  }
  return [];
}
