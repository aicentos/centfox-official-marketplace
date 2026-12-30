import type { PluginAgentToolRegistration, PluginContext, PluginNetworkRequest, PluginNetworkResponse } from "@astravia-org/plugin-sdk";
import { vi } from "vitest";
import zh from "../../locales/zh.json";
import { CLIENT_SECRET_KEY, GOOGLE_AUTH_URL, OAUTH_SCOPES, REDIRECT_URI, TOKENS_SECRET_KEY } from "../constants";
import type { DriveFile } from "../domain/drive-client";

const ALL_SCOPES = [...OAUTH_SCOPES];
export const CLIENT = { clientId: "test.apps.googleusercontent.com", clientSecret: "not-a-real-secret" };
export const credentialsFile = (content: unknown = { installed: { client_id: CLIENT.clientId, client_secret: CLIENT.clientSecret } }) =>
  new File([typeof content === "string" ? content : JSON.stringify(content)], "client_secret_test.json", { type: "application/json" });
const translate = (key: string, values: Record<string, string | number> = {}) =>
  ((zh as Record<string, string>)[key] ?? key).replace(/\{\{(\w+)\}\}/gu, (_match, name: string) => String(values[name] ?? ""));
const base64 = (text: string) => Buffer.from(text, "utf8").toString("base64");

export interface StoredFile extends DriveFile {
  content?: string;
  sheets?: Record<string, string[][]>;
}

interface PendingCode {
  scopes: string[];
}

/** The local host: encrypted secrets, mediated network with Google's OAuth token endpoint, and a small Drive behind it. */
export function createHost(options: { connected?: boolean; configured?: boolean; files?: StoredFile[] } = {}) {
  const drive = new Map((options.files ?? []).map((file) => [file.id, file]));
  const disk = new Map<string, string>();
  const secretMap = new Map<string, string>();
  const requests: PluginNetworkRequest[] = [];
  const tokenRequests: Array<{ grantType: string; params: Record<string, string> }> = [];
  const codes = new Map<string, PendingCode>();
  let codeCount = 0;
  let issued = 0;
  let acceptedAccess = "";
  let authUrl: URL | undefined;
  let tokenFailure: string | undefined;
  let refreshFailure: string | undefined;
  let failure: { status: number; body: unknown } | undefined;
  let unauthorized = 0;

  if (options.configured || options.connected) secretMap.set(CLIENT_SECRET_KEY, JSON.stringify(CLIENT));
  if (options.connected) {
    issued = 1;
    acceptedAccess = "token-1";
    secretMap.set(TOKENS_SECRET_KEY, JSON.stringify({ accessToken: "token-1", refreshToken: "refresh-1", expiresAt: Date.now() + 3_600_000, scopes: ALL_SCOPES }));
  }

  const answer = (code: number, body: unknown): PluginNetworkResponse => ({ ok: code < 300, status: code, statusText: "", headers: {}, body });
  const error = (code: number, reason: string, message = reason) => answer(code, { error: { code, message, errors: [{ reason }] } });
  const publicFields = ({ content: _content, sheets: _sheets, ...file }: StoredFile) => file;
  const readStoredClient = (): { clientId?: string; clientSecret?: string } => {
    try {
      return JSON.parse(secretMap.get(CLIENT_SECRET_KEY) ?? "{}") as { clientId?: string; clientSecret?: string };
    } catch {
      return {};
    }
  };
  const tokenError = (status: number, code: string) => answer(status, { error: code, error_description: code });

  async function handleToken(input: PluginNetworkRequest): Promise<PluginNetworkResponse> {
    const contentType = Object.entries(input.headers ?? {}).find(([name]) => name.toLowerCase() === "content-type")?.[1];
    if (input.body?.type !== "json" || contentType !== "application/x-www-form-urlencoded") return tokenError(400, "invalid_request");
    // The local host always serializes JSON bodies with JSON.stringify, even strings.
    const serialized = JSON.stringify(input.body.value);
    const parsed = new URLSearchParams(typeof serialized === "string" ? serialized : "");
    const params: Record<string, string> = {};
    for (const [name, value] of parsed) params[name] = value;
    const grantType = params.grant_type ?? "";
    tokenRequests.push({ grantType, params });
    if (tokenFailure) {
      const code = tokenFailure;
      tokenFailure = undefined;
      return tokenError(code === "redirect_uri_mismatch" ? 400 : 401, code);
    }
    const client = readStoredClient();
    if (!client.clientId || params.client_id !== client.clientId || params.client_secret !== client.clientSecret) return tokenError(401, "invalid_client");
    if (grantType === "authorization_code") {
      if (params.redirect_uri !== REDIRECT_URI) return tokenError(400, "redirect_uri_mismatch");
      const pending = codes.get(params.code ?? "");
      if (!pending) return tokenError(400, "invalid_grant");
      codes.delete(params.code!);
      const accessToken = `token-${++issued}`;
      acceptedAccess = accessToken;
      return answer(200, { access_token: accessToken, expires_in: 3600, refresh_token: "refresh-1", scope: pending.scopes.join(" "), token_type: "Bearer" });
    }
    if (grantType === "refresh_token") {
      if (params.refresh_token !== "refresh-1") return tokenError(400, "invalid_grant");
      if (refreshFailure) return tokenError(refreshFailure === "invalid_client" ? 401 : 400, refreshFailure);
      const accessToken = `token-${++issued}`;
      acceptedAccess = accessToken;
      return answer(200, { access_token: accessToken, expires_in: 3600, token_type: "Bearer" });
    }
    return tokenError(400, "unsupported_grant_type");
  }

  const request = vi.fn(async (input: PluginNetworkRequest): Promise<PluginNetworkResponse> => {
    requests.push(input);
    const url = new URL(input.url);
    if (url.hostname === "oauth2.googleapis.com") return handleToken(input);
    if (input.headers?.Authorization !== `Bearer ${acceptedAccess}`) {
      unauthorized += 1;
      return error(401, "authError");
    }
    if (failure) return answer(failure.status, input.responseType === "base64" ? base64(JSON.stringify(failure.body)) : input.responseType === "text" ? JSON.stringify(failure.body) : failure.body);
    if (url.pathname === "/drive/v3/about") return answer(200, { user: { emailAddress: "me@gmail.com" } });
    if (url.pathname === "/drive/v3/files") {
      const q = url.searchParams.get("q")!;
      if (q.includes("fullText") && url.searchParams.has("orderBy")) return error(403, "forbidden", "Sorting is not supported for queries with fullText terms.");
      const term = /name contains '((?:[^'\\]|\\.)*)'/u.exec(q)?.[1]?.replace(/\\(.)/gu, "$1");
      return answer(200, { files: [...drive.values()].filter((file) => !term || `${file.name} ${file.content ?? ""}`.includes(term)).map(publicFields) });
    }
    if (url.pathname === "/upload/drive/v3/files") {
      if (input.body?.type !== "multipart") return error(400, "badContent");
      const [metadata, content] = input.body.files!;
      const meta = JSON.parse(Buffer.from(metadata!.data, "base64").toString("utf8")) as { name: string; mimeType: string };
      const file: StoredFile = { id: `created-${drive.size + 1}-xxxx`, ...meta, webViewLink: "https://docs.google.com/document/d/created", content: Buffer.from(content!.data, "base64").toString("utf8") };
      drive.set(file.id, file);
      return answer(200, publicFields(file));
    }
    const [, kind, id, action, range] = /^\/(?:drive\/v3\/(files)|v4\/(?:spreadsheets))\/([^/]+)(?:\/(export|values)(?:\/(.+))?)?$/u.exec(url.pathname) ?? [];
    const file = drive.get(id ?? "");
    if (!file) return error(404, "notFound", `File not found: ${id}.`);
    if (kind !== "files") {
      if (action !== "values") return answer(200, { sheets: Object.entries(file.sheets ?? {}).map(([title, rows]) => ({ properties: { title, sheetType: "GRID", gridProperties: { rowCount: rows.length, columnCount: rows[0]?.length ?? 0 } } })) });
      const title = /^'((?:[^']|'')+)'!/u.exec(decodeURIComponent(range!))![1]!.replace(/''/gu, "'");
      return answer(200, { values: file.sheets?.[title] });
    }
    if (action === "export" || url.searchParams.get("alt") === "media") {
      const text = action === "export" ? `${url.searchParams.get("mimeType")}|${file.content}` : file.content ?? "";
      return answer(200, input.responseType === "base64" ? base64(text) : text);
    }
    return answer(200, publicFields(file));
  });

  const tools = new Map<string, PluginAgentToolRegistration<never>>();
  const secrets = {
    get: async (key: string) => secretMap.get(key),
    has: async (key: string) => secretMap.has(key),
    keys: async () => [...secretMap.keys()],
    set: vi.fn(async (key: string, value: string) => {
      if (value === "") secretMap.delete(key);
      else secretMap.set(key, value);
    }),
    delete: vi.fn(async (key: string) => {
      secretMap.delete(key);
    }),
    onChange: () => ({ dispose: () => undefined })
  };
  const context = {
    secrets,
    network: { request },
    fs: {
      stat: async (path: string) => (disk.has(path) ? { size: 1, modifiedAt: 0, createdAt: 0 } : null),
      writeFile: async (path: string, content: string, encoding?: string) => { disk.set(path, encoding === "base64" ? Buffer.from(content, "base64").toString("utf8") : content); }
    },
    ui: {
      openExternal: vi.fn(async (url: string) => {
        if (url.startsWith(GOOGLE_AUTH_URL)) authUrl = new URL(url);
      }),
      setWorkspaceViewHeader: vi.fn(),
      notify: vi.fn()
    },
    i18n: { locale: "zh", t: translate },
    agent: { registerTool: (tool: PluginAgentToolRegistration<never>) => { tools.set(tool.name!, tool); return { dispose: () => tools.delete(tool.name!) }; } }
  };

  return {
    context: context as unknown as PluginContext, ui: context.ui, secrets, secretMap, drive, disk, requests, tokenRequests, tools,
    get refreshes() { return tokenRequests.filter((entry) => entry.grantType === "refresh_token").length; },
    get unauthorized() { return unauthorized; },
    callTool: <T>(name: string, input: unknown) => Promise.resolve(tools.get(name)!.handler({ trigger: { input }, session: { id: "s", cwd: "/work", scenario: "conversation" } } as never)) as Promise<T>,
    /** The consent URL the plugin last opened in the browser. */
    get authUrl(): URL {
      if (!authUrl) throw new Error("No Google authorization page was opened.");
      return authUrl;
    },
    /** The address Google would redirect the browser to after the user agrees, with these permissions ticked. */
    finishInBrowser(scopes: readonly string[] = ALL_SCOPES): string {
      const url = this.authUrl;
      const code = `code-${++codeCount}`;
      codes.set(code, { scopes: [...scopes] });
      return `${REDIRECT_URI}?state=${encodeURIComponent(url.searchParams.get("state") ?? "")}&code=${code}&scope=${encodeURIComponent(scopes.join(" "))}`;
    },
    /** The address Google would redirect to when the user closes the consent page. */
    denyInBrowser(): string {
      const url = this.authUrl;
      return `${REDIRECT_URI}?error=access_denied&state=${encodeURIComponent(url.searchParams.get("state") ?? "")}`;
    },
    /** Makes the next token exchange fail with this Google OAuth error code. */
    failNextToken: (code: string) => { tokenFailure = code; },
    /** Makes every token refresh fail with this Google OAuth error code. */
    setRefreshFailure: (code: string | undefined) => { refreshFailure = code; },
    /** Google answers 401 to the current access token; the next refresh issues a new one. */
    expireToken: () => { acceptedAccess = `token-${issued + 1}`; },
    expireStoredAccessToken: () => {
      const stored = JSON.parse(secretMap.get(TOKENS_SECRET_KEY) ?? "{}") as Record<string, unknown>;
      secretMap.set(TOKENS_SECRET_KEY, JSON.stringify({ ...stored, expiresAt: Date.now() - 1000 }));
    },
    fail: (code: number, reason: string, message = reason) => { failure = { status: code, body: { error: { code, message, errors: [{ reason }] } } }; }
  };
}
export type Host = ReturnType<typeof createHost>;

const google = (type: string) => `application/vnd.google-apps.${type}`;
const link = (id: string) => `https://docs.google.com/document/d/${id}/edit`;
export const PLAN: StoredFile = { id: "plan-doc-0001", name: "Q3 计划", mimeType: google("document"), modifiedTime: "2026-12-29T02:00:00.000Z", webViewLink: link("plan-doc-0001"), content: "# 计划\n目标 42" };
export const BUDGET: StoredFile = { id: "budget-sheet-1", name: "预算", mimeType: google("spreadsheet"), webViewLink: link("budget-sheet-1"), sheets: { "Q1": [["项目", "金额"], ["差旅", "1,200"]], "It's Q2": [["a", "b"]] } };
export const CONTRACT: StoredFile = { id: "contract-pdf-1", name: "合同/终稿.pdf", mimeType: "application/pdf", size: "2048", webViewLink: link("contract-pdf-1"), content: "%PDF" };
