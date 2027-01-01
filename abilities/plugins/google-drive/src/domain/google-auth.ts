import type { PluginContext, PluginNetworkBody } from "@astravia-org/plugin-sdk";
import {
  CLIENT_SECRET_KEY,
  GOOGLE_AUTH_URL,
  GOOGLE_TOKEN_URL,
  OAUTH_EXTRA_PARAMS,
  OAUTH_SCOPES,
  REDIRECT_URI,
  TOKENS_SECRET_KEY
} from "../constants";
import type { GoogleClientCredentials } from "./google-credentials";

export interface GoogleConnectionStatus {
  configured: boolean;
  connected: boolean;
  needsReauth: boolean;
  scopes: readonly string[];
  expiresAt: number | null;
}

export interface AccessTokenProvider {
  getAccessToken(options?: { forceRefresh?: boolean }): Promise<string | null>;
}

export type AuthErrorCode = "declined" | "expired" | "state" | "missing" | "badCallback" | "invalid_client" | "redirect_uri" | "failed";

export class AuthError extends Error {
  constructor(readonly code: AuthErrorCode, message: string) {
    super(message);
    this.name = "AuthError";
  }
}

interface StoredTokens {
  refreshToken?: string;
  accessToken?: string;
  expiresAt?: number;
  scopes: string[];
  needsReauth?: boolean;
}

interface TokenResponse {
  access_token?: unknown;
  expires_in?: unknown;
  refresh_token?: unknown;
  scope?: unknown;
  error?: unknown;
  error_description?: unknown;
}

interface PendingAuthorization {
  state: string;
}

const TOKEN_HEADERS = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
const REFRESH_MARGIN_MS = 60_000;

/** The host sends JSON bodies as JSON text, so form fields ride inside a JSON string with neutral padding pairs. */
export function formRequestBody(params: Record<string, string>): PluginNetworkBody {
  return { type: "json", value: `pad=pad&${new URLSearchParams(params).toString()}&pad=pad` };
}

function randomState(): string {
  const bytes = new Uint8Array(16);
  if (typeof globalThis.crypto?.getRandomValues === "function") globalThis.crypto.getRandomValues(bytes);
  else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
  return [...bytes].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function parseJson(text: unknown): unknown {
  if (typeof text !== "string") return text;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function readStoredTokens(value: unknown): StoredTokens | undefined {
  if (!isRecord(value)) return undefined;
  const scopes = Array.isArray(value.scopes) ? value.scopes.filter((item): item is string => typeof item === "string") : [];
  return {
    ...(typeof value.refreshToken === "string" && value.refreshToken ? { refreshToken: value.refreshToken } : {}),
    ...(typeof value.accessToken === "string" && value.accessToken ? { accessToken: value.accessToken } : {}),
    ...(typeof value.expiresAt === "number" && Number.isFinite(value.expiresAt) ? { expiresAt: value.expiresAt } : {}),
    scopes,
    ...(value.needsReauth === true ? { needsReauth: true } : {})
  };
}

function parseCallback(input: string): { code?: string; state?: string; error?: string } {
  if (/\s/u.test(input)) throw new AuthError("badCallback", "The pasted address contains whitespace.");
  let url: URL;
  if (/^https?:\/\//iu.test(input)) {
    try {
      url = new URL(input);
    } catch {
      throw new AuthError("badCallback", "The pasted address is not a valid URL.");
    }
  } else if (input.startsWith("?") || input.startsWith("/?") || input.includes("code=") || input.includes("error=")) {
    const query = input.startsWith("/?") ? input.slice(1) : input.startsWith("?") ? input : `/?${input}`;
    url = new URL(query, REDIRECT_URI);
  } else {
    // A bare authorization code copied out of the address bar.
    return { code: input };
  }
  return {
    ...(url.searchParams.get("code") ? { code: url.searchParams.get("code")! } : {}),
    ...(url.searchParams.get("state") ? { state: url.searchParams.get("state")! } : {}),
    ...(url.searchParams.get("error") ? { error: url.searchParams.get("error")! } : {})
  };
}

/**
 * Installed-app OAuth for Google Drive, run inside the plugin. The user's Desktop app client and
 * tokens live in the host's encrypted secret store; expired access tokens are refreshed on demand.
 */
export class GoogleAuth implements AccessTokenProvider {
  private readonly listeners = new Set<() => void>();
  private pending: PendingAuthorization | undefined;
  private refreshing: Promise<string | null> | undefined;
  private refreshingForce = false;

  constructor(private readonly ctx: Pick<PluginContext, "secrets" | "network">) {}

  subscribe(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  }

  async getStatus(): Promise<GoogleConnectionStatus> {
    const [client, tokens] = await Promise.all([this.readClient(), this.readTokens()]);
    const configured = client !== undefined;
    const usable = tokens !== undefined && tokens.needsReauth !== true
      && (tokens.refreshToken !== undefined || (tokens.accessToken !== undefined && (tokens.expiresAt ?? 0) > Date.now()));
    return {
      configured,
      connected: configured && usable,
      needsReauth: tokens?.needsReauth === true,
      scopes: tokens?.scopes ?? [],
      expiresAt: tokens?.expiresAt ?? null
    };
  }

  async saveClient(client: GoogleClientCredentials): Promise<void> {
    const previous = await this.readClient();
    await this.ctx.secrets.set(CLIENT_SECRET_KEY, JSON.stringify(client));
    const changed = previous?.clientId !== client.clientId || previous?.clientSecret !== client.clientSecret;
    if (changed) await this.ctx.secrets.delete(TOKENS_SECRET_KEY);
    this.pending = undefined;
    this.emit();
  }

  /** Builds the Google consent URL and remembers the state that must come back with the callback. */
  async beginAuthorization(): Promise<string> {
    const client = await this.readClient();
    if (!client) throw new AuthError("failed", "Google credentials are not configured.");
    const state = randomState();
    this.pending = { state };
    const url = new URL(GOOGLE_AUTH_URL);
    url.searchParams.set("client_id", client.clientId);
    url.searchParams.set("redirect_uri", REDIRECT_URI);
    url.searchParams.set("response_type", "code");
    url.searchParams.set("scope", OAUTH_SCOPES.join(" "));
    url.searchParams.set("state", state);
    for (const [name, value] of Object.entries(OAUTH_EXTRA_PARAMS)) url.searchParams.set(name, value);
    return url.toString();
  }

  cancelAuthorization(): void {
    this.pending = undefined;
  }

  /** Takes the address the browser ended on (or just the code) and turns it into stored tokens. */
  async completeAuthorization(callback: string): Promise<void> {
    const input = callback.trim();
    if (!input) throw new AuthError("missing", "No redirect address or code was provided.");
    const parsed = parseCallback(input);
    if (parsed.error) {
      if (parsed.error === "access_denied") throw new AuthError("declined", parsed.error);
      throw new AuthError("failed", parsed.error);
    }
    if (!parsed.code) throw new AuthError("badCallback", "The pasted value has no authorization code.");
    if (this.pending && parsed.state !== undefined && parsed.state !== this.pending.state) {
      throw new AuthError("state", "The authorization state does not match.");
    }
    const client = await this.readClient();
    if (!client) throw new AuthError("failed", "Google credentials are not configured.");
    const response = await this.requestToken({
      grant_type: "authorization_code",
      code: parsed.code,
      client_id: client.clientId,
      client_secret: client.clientSecret,
      redirect_uri: REDIRECT_URI
    });
    const tokens = this.mergeTokens(response, await this.readTokens());
    await this.writeTokens(tokens);
    this.pending = undefined;
    this.emit();
  }

  async getAccessToken(options: { forceRefresh?: boolean } = {}): Promise<string | null> {
    const force = options.forceRefresh === true;
    if (this.refreshing) {
      if (!force || this.refreshingForce) return this.refreshing;
      try {
        await this.refreshing;
      } catch {
        // The shared refresh failed; retry below as an explicit forced refresh.
      }
      const pending: Promise<string | null> | undefined = this.refreshing;
      if (pending !== undefined) return this.getAccessToken(options);
    }
    const run = this.readAccessToken(force);
    this.refreshing = run;
    this.refreshingForce = force;
    const clear = () => {
      if (this.refreshing === run) {
        this.refreshing = undefined;
        this.refreshingForce = false;
      }
    };
    run.then(clear, clear);
    return run;
  }

  async disconnect(): Promise<void> {
    this.pending = undefined;
    await this.ctx.secrets.delete(TOKENS_SECRET_KEY);
    this.emit();
  }

  private async readAccessToken(forceRefresh: boolean): Promise<string | null> {
    const [client, tokens] = await Promise.all([this.readClient(), this.readTokens()]);
    if (!client || !tokens || tokens.needsReauth) return null;
    const fresh = tokens.accessToken !== undefined && (tokens.expiresAt ?? 0) > Date.now() + REFRESH_MARGIN_MS;
    if (!forceRefresh && fresh) return tokens.accessToken!;
    if (tokens.refreshToken) return this.refresh(client, tokens);
    return tokens.accessToken !== undefined && (tokens.expiresAt ?? 0) > Date.now() ? tokens.accessToken : null;
  }

  private async refresh(client: GoogleClientCredentials, tokens: StoredTokens): Promise<string | null> {
    try {
      const response = await this.requestToken({
        grant_type: "refresh_token",
        refresh_token: tokens.refreshToken!,
        client_id: client.clientId,
        client_secret: client.clientSecret
      });
      const next = this.mergeTokens(response, tokens);
      await this.writeTokens(next);
      return next.accessToken ?? null;
    } catch (error) {
      if (error instanceof AuthError && (error.code === "invalid_client" || error.code === "expired")) {
        await this.writeTokens({ scopes: tokens.scopes, needsReauth: true });
        this.emit();
        return null;
      }
      throw error;
    }
  }

  private async requestToken(params: Record<string, string>): Promise<TokenResponse> {
    const response = await this.ctx.network.request<unknown>({
      url: GOOGLE_TOKEN_URL,
      method: "POST",
      headers: TOKEN_HEADERS,
      body: formRequestBody(params),
      responseType: "json",
      timeoutMs: 30_000
    });
    const parsed = parseJson(response.body);
    const body: TokenResponse = isRecord(parsed) ? parsed : {};
    if (!response.ok || typeof body.access_token !== "string" || !body.access_token) {
      const code = typeof body.error === "string" ? body.error : "";
      const description = typeof body.error_description === "string" ? body.error_description : `HTTP ${response.status}`;
      if (code === "access_denied") throw new AuthError("declined", description);
      if (code === "invalid_client" || code === "unauthorized_client" || code === "deleted_client") throw new AuthError("invalid_client", description);
      if (code === "invalid_grant") throw new AuthError("expired", description);
      if (code === "redirect_uri_mismatch") throw new AuthError("redirect_uri", description);
      throw new AuthError("failed", description);
    }
    return body;
  }

  private mergeTokens(response: TokenResponse, previous: StoredTokens | undefined): StoredTokens {
    const scopes = typeof response.scope === "string" && response.scope.trim()
      ? response.scope.trim().split(/\s+/u)
      : previous?.scopes ?? [];
    const current = previous?.needsReauth ? undefined : previous;
    const seconds = typeof response.expires_in === "number" && Number.isFinite(response.expires_in) ? response.expires_in : undefined;
    const refreshToken = typeof response.refresh_token === "string" && response.refresh_token ? response.refresh_token : current?.refreshToken;
    return {
      accessToken: response.access_token as string,
      ...(refreshToken ? { refreshToken } : {}),
      ...(seconds !== undefined ? { expiresAt: Date.now() + seconds * 1000 } : {}),
      scopes
    };
  }

  private async readClient(): Promise<GoogleClientCredentials | undefined> {
    const raw = await this.ctx.secrets.get(CLIENT_SECRET_KEY);
    if (!raw) return undefined;
    const parsed = parseJson(raw);
    if (!isRecord(parsed) || typeof parsed.clientId !== "string" || typeof parsed.clientSecret !== "string") return undefined;
    return { clientId: parsed.clientId, clientSecret: parsed.clientSecret };
  }

  private async readTokens(): Promise<StoredTokens | undefined> {
    const raw = await this.ctx.secrets.get(TOKENS_SECRET_KEY);
    if (!raw) return undefined;
    return readStoredTokens(parseJson(raw));
  }

  private async writeTokens(tokens: StoredTokens): Promise<void> {
    await this.ctx.secrets.set(TOKENS_SECRET_KEY, JSON.stringify(tokens));
  }

  private emit(): void {
    for (const listener of this.listeners) listener();
  }
}
