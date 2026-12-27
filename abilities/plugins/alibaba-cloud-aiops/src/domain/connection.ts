export interface AliyunProfileInfo {
  profile: string;
  region: string | null;
  valid: boolean;
  current: boolean;
}

export interface ParsedConfigureList {
  profiles: AliyunProfileInfo[];
}

function splitRow(line: string, usesPipes: boolean): string[] {
  if (usesPipes) return line.split("|").map((cell) => cell.trim());
  return line
    .split(/\s{2,}|\t+/)
    .map((cell) => cell.trim())
    .filter(Boolean);
}

function isSeparator(line: string): boolean {
  const compact = line.replace(/[\s|+\-:]+/g, "");
  return compact.length === 0;
}

function normalizeProfile(raw: string): { profile: string; current: boolean } | null {
  const current = /\*\s*$/u.test(raw);
  const profile = raw.replace(/\*+\s*$/u, "").trim();
  if (!profile) return null;
  return { profile, current };
}

function regionFromCells(cells: string[], regionIndex: number | null): string | null {
  if (regionIndex !== null && regionIndex < cells.length) {
    const value = cells[regionIndex]?.trim();
    if (value && value !== "-") return value;
  }
  const match = cells.find((cell) => /^[a-z]{2}-[a-z0-9-]+$/iu.test(cell));
  return match ?? null;
}

/**
 * Parses `aliyun configure list` output into profile/region/valid metadata.
 * The credential column is deliberately dropped: it must never reach the UI,
 * logs or error messages.
 */
export function parseConfigureList(output: string): ParsedConfigureList {
  const lines = output
    .split(/\r?\n/u)
    .map((line) => line.trim())
    .filter((line) => line.length > 0 && !isSeparator(line));
  if (lines.length === 0) return { profiles: [] };

  const headerIndex = lines.findIndex((line) => /profile/iu.test(line) && /region/iu.test(line));
  let usesPipes = lines.some((line) => line.includes("|"));
  let profileIndex = 0;
  let validIndex: number | null = null;
  let regionIndex: number | null = null;
  let start = 0;

  if (headerIndex >= 0) {
    const header = lines[headerIndex];
    usesPipes = header.includes("|");
    const cells = splitRow(header, usesPipes);
    const lower = cells.map((cell) => cell.toLowerCase());
    profileIndex = Math.max(0, lower.findIndex((cell) => cell.includes("profile")));
    validIndex = lower.findIndex((cell) => cell.includes("valid"));
    regionIndex = lower.findIndex((cell) => cell.includes("region"));
    start = headerIndex + 1;
  } else if (!usesPipes) {
    // Legacy plain output: Profile | Credential | Valid | Region without a header row.
    profileIndex = 0;
    usesPipes = false;
  }

  const profiles: AliyunProfileInfo[] = [];
  for (const line of lines.slice(start)) {
    if (/^(-+|\|?[-+\s|:]+)$/u.test(line)) continue;
    const cells = splitRow(line, usesPipes);
    if (cells.length === 0) continue;
    const normalized = normalizeProfile(cells[profileIndex] ?? "");
    if (!normalized) continue;
    // Skip repeated header rows.
    if (/^profile$/iu.test(normalized.profile)) continue;

    const validCell = validIndex !== null && validIndex < cells.length ? cells[validIndex] : null;
    let valid: boolean;
    if (validCell !== null) {
      valid = /valid/iu.test(validCell) && !/invalid/iu.test(validCell);
    } else {
      valid = cells.some((cell) => /^valid$/iu.test(cell));
    }
    const region = regionFromCells(cells, regionIndex);
    profiles.push({ profile: normalized.profile, region, valid, current: normalized.current });
  }

  return { profiles };
}

/**
 * Only the profile marked as current by `aliyun configure list` (the one the CLI actually
 * uses) is accepted. A single unmarked profile is treated as the default; with several
 * unmarked profiles we cannot know which one the CLI will pick, so none is selected.
 */
export function pickActiveProfile(profiles: readonly AliyunProfileInfo[]): AliyunProfileInfo | null {
  const current = profiles.find((profile) => profile.current);
  if (current) return current;
  if (profiles.length === 1) return profiles[0];
  return null;
}
