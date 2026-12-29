import type { Disposable, PluginContext } from "@astravia-org/plugin-sdk";

/**
 * Types and narrow structural views for host capabilities that are optional or newer than the
 * local Astravia plugin SDK. Plugins must treat every one of these as best-effort and degrade
 * honestly when the host does not provide them.
 */
export interface PluginFsGrant {
  grantId: string;
  kind: "directory" | "file";
  path: string;
  name?: string;
  access: "read" | "write" | "readwrite";
  available: boolean;
}

export interface PluginProject {
  cwd: string;
  name: string;
  location: "local" | "ssh";
  archived?: boolean;
  spaceId?: string;
}

export interface PluginSpace {
  id: string;
  name: string;
  isMain?: boolean;
}

export interface PluginConnectionStatus {
  providerId: string;
  label: string;
  configured: boolean;
  connected: boolean;
  needsReauth: boolean;
  account: string | null;
  scopes?: readonly string[];
  expiresAt?: number;
  redirectUri?: string;
}

export interface PluginScheduleProgress {
  fraction?: number;
  message?: string;
}

export interface PluginScheduleStatus {
  id?: string;
  taskId?: string;
  label?: string;
  state?: "idle" | "running" | "succeeded" | "failed" | "disabled" | "cancelled";
  disabled?: boolean;
  nextRunAt?: number | null;
  lastRunAt?: number | null;
  lastFinishedAt?: number | null;
  lastStatus?: "success" | "error" | "cancelled" | "interrupted" | "skipped" | null;
  lastError?: string | null;
  progress?: PluginScheduleProgress | null;
}

export interface PluginScheduleRunContext {
  reason: "schedule" | "manual";
  signal?: AbortSignal;
  lastRunAt?: number | null;
  attempt?: number;
  reportProgress(progress: PluginScheduleProgress): void;
}

export interface PluginScheduleTask {
  id: string;
  label: string;
  description?: string;
  every?: { hours?: number; minutes?: number };
  cron?: string;
  catchUp?: "once" | "none";
  retry?: { attempts: number; delayMs: number };
  timeoutMs?: number;
  run: (context: PluginScheduleRunContext) => Promise<void>;
}

export interface PluginScheduleHandle {
  onDidChange(listener: (status: PluginScheduleStatus) => void): Disposable;
  getStatus(): Promise<PluginScheduleStatus>;
  runNow(): Promise<boolean>;
  cancel?(): void;
  dispose(): void;
}

export type PluginAbilitySearchField =
  | "name"
  | "description"
  | "tags"
  | "slug"
  | "category"
  | "author";

export interface PluginAbilityInfo {
  id: string;
  type: "plugin" | "skill" | "mcp" | "bundle";
  slug: string;
  name: string;
  description: string;
  tags: readonly string[];
  category: string;
  author?: string;
  version: string;
  source: { kind: string; name?: string };
  installed: boolean;
  enabled: boolean;
  downloads?: number;
  matchedFields: readonly PluginAbilitySearchField[];
}

export interface HostProjectsApi {
  list(options?: { includeArchived?: boolean }): Promise<PluginProject[]>;
  resolve(cwd: string): Promise<PluginProject | null>;
  onDidChange?(listener: () => void): Disposable;
}

export interface HostSpacesApi {
  list(): Promise<PluginSpace[]>;
  onDidChange?(listener: () => void): Disposable;
}

export interface HostConnectionsApi {
  getStatus(providerId: string): Promise<PluginConnectionStatus>;
  setClient(providerId: string, client: { clientId: string; clientSecret?: string } | null): Promise<void>;
  authorize(providerId: string): Promise<PluginConnectionStatus>;
  getAccessToken(providerId: string, options?: { forceRefresh?: boolean }): Promise<string | null>;
  disconnect(providerId: string): Promise<void>;
  onDidChange?(listener: (status: PluginConnectionStatus) => void): Disposable;
}

export interface HostAbilitiesApi {
  list(options: { query?: string; limit?: number }): Promise<{
    total: number;
    items: PluginAbilityInfo[];
  }>;
}

export interface HostCompatContext extends PluginContext {
  /** Local SDK 0.3.x has none of these; older/newer hosts may expose them at runtime. */
  projects?: HostProjectsApi;
  spaces?: HostSpacesApi;
  connections?: HostConnectionsApi;
  abilities?: HostAbilitiesApi;
  schedule?: {
    register(task: PluginScheduleTask): PluginScheduleHandle;
  };
}

export function hostContext(ctx: PluginContext): HostCompatContext {
  return ctx as HostCompatContext;
}

export function supportsProjects(ctx: PluginContext): boolean {
  const compat = hostContext(ctx);
  return typeof compat.projects?.list === "function" || typeof compat.projects?.resolve === "function";
}

export function supportsAbilitiesCatalog(ctx: PluginContext): boolean {
  return typeof hostContext(ctx).abilities?.list === "function";
}

export function supportsOAuthConnections(ctx: PluginContext): boolean {
  return typeof hostContext(ctx).connections?.getStatus === "function";
}

export function supportsSchedule(ctx: PluginContext): boolean {
  return typeof hostContext(ctx).schedule?.register === "function";
}

export function hostFsWithGrants(ctx: PluginContext): PluginContext["fs"] & {
  listGrants?: () => Promise<PluginFsGrant[]>;
  onDidChangeGrants?: (listener: () => void) => Disposable;
  pickDirectory?: (options?: { access?: string; defaultPath?: string }) => Promise<{ path: string; name?: string; grantId?: string } | null>;
} {
  return ctx.fs as PluginContext["fs"] & {
    listGrants?: () => Promise<PluginFsGrant[]>;
    onDidChangeGrants?: (listener: () => void) => Disposable;
    pickDirectory?: (options?: { access?: string; defaultPath?: string }) => Promise<{ path: string; name?: string; grantId?: string } | null>;
  };
}

export function hostStorageWithChanges(ctx: PluginContext): PluginContext["storage"] & {
  onDidChange?: (listener: (event: { changedPaths: string[] }) => void) => Disposable;
} {
  return ctx.storage as PluginContext["storage"] & {
    onDidChange?: (listener: (event: { changedPaths: string[] }) => void) => Disposable;
  };
}
