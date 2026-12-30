import type { PluginContext, PluginWorkspaceViewHeader } from "@astravia-org/plugin-sdk";
import { CREDENTIALS_URL, READ_SCOPE, WORKSPACE_VIEW_ID } from "../constants";
import { DriveClient } from "./drive-client";
import { DriveError } from "./drive-error";
import { AuthError, GoogleAuth, type GoogleConnectionStatus } from "./google-auth";
import { CredentialsError, readCredentials } from "./google-credentials";

export interface DriveCenterState {
  status: GoogleConnectionStatus | undefined;
  account: string | null;
  /** The browser is open and the plugin waits for the user to paste the redirect address or code. */
  connecting: boolean;
  problem: string | undefined;
  /** Goes up when the list of files may have changed. */
  revision: number;
}

/** The user's own Google credentials and the account signed in with them. */
export class DriveCenter {
  readonly client: DriveClient;
  private readonly auth: GoogleAuth;
  private state: DriveCenterState = { status: undefined, account: null, connecting: false, problem: undefined, revision: 0 };
  private readonly listeners = new Set<() => void>();
  private readonly unsubscribeAuth: () => void;
  private attempt = 0;

  constructor(private readonly ctx: PluginContext) {
    this.auth = new GoogleAuth(ctx);
    this.client = new DriveClient(this.auth, ctx.network);
    this.unsubscribeAuth = this.auth.subscribe(() => {
      void this.refreshStatus();
    });
  }

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  readonly getState = (): DriveCenterState => this.state;
  readonly t = (key: string, values?: Record<string, string | number>): string => this.ctx.i18n.t(key, values);

  /** Google lets the user untick single permissions, and then answers as if the missing files did not exist. */
  get limited(): boolean {
    const { status } = this.state;
    return status?.connected === true && !status.scopes.includes(READ_SCOPE);
  }

  async start(): Promise<void> {
    await this.refreshStatus();
    await this.loadAccount();
  }

  dispose(): void {
    this.unsubscribeAuth();
    this.listeners.clear();
  }

  /** Keeps the client from the user's credentials file in the host's encrypted secret store. */
  async useCredentials(file: File): Promise<void> {
    this.cancelSignIn();
    this.setState({ problem: undefined });
    try {
      await this.auth.saveClient(await readCredentials(file));
      await this.refreshStatus();
    } catch (error) {
      if (error instanceof CredentialsError) this.setState({ problem: this.t(`credentials.${error.reason}`) });
      else this.reportError("credentials.saveFailed", error);
    }
  }

  openCredentialsPage(): void {
    this.openExternal(CREDENTIALS_URL);
  }

  /** Opens Google's consent page; the browser ends on a loopback address the user copies back. */
  async signIn(): Promise<void> {
    const attempt = ++this.attempt;
    this.setState({ connecting: true, problem: undefined });
    try {
      const url = await this.auth.beginAuthorization();
      if (attempt !== this.attempt) return;
      await this.ctx.ui.openExternal(url);
    } catch (error) {
      if (attempt !== this.attempt) return;
      this.setState({ connecting: false, problem: this.t("connect.failed") });
      this.ctx.ui.notify({ message: this.t("connect.failed"), error });
    }
  }

  /** Exchanges the pasted redirect address (or bare code) for tokens and loads the account. */
  async completeSignIn(callback: string): Promise<void> {
    const attempt = this.attempt;
    this.setState({ problem: undefined });
    try {
      await this.auth.completeAuthorization(callback);
      if (attempt !== this.attempt) return;
      this.setState({ connecting: false, revision: this.state.revision + 1 });
      await this.refreshStatus();
      await this.loadAccount();
    } catch (error) {
      if (attempt !== this.attempt) return;
      if (error instanceof AuthError) {
        this.setState({ problem: this.authMessage(error) });
      } else {
        this.setState({ problem: this.t("connect.failed") });
        this.ctx.ui.notify({ message: this.t("connect.failed"), error });
      }
    }
  }

  cancelSignIn(): void {
    this.attempt += 1;
    this.auth.cancelAuthorization();
    this.setState({ connecting: false });
  }

  filesChanged(): void {
    this.setState({ revision: this.state.revision + 1 });
  }

  async disconnect(): Promise<void> {
    this.attempt += 1;
    await this.auth.disconnect();
    this.setState({ account: null, connecting: false, problem: undefined });
    await this.refreshStatus();
  }

  explain(error: unknown): string {
    if (error instanceof DriveError) return this.t(`failure.${error.code}`, { reason: error.message });
    return error instanceof Error ? error.message : String(error);
  }

  reportError(messageKey: string, error: unknown): void {
    this.ctx.ui.notify({ message: this.t(messageKey), error });
  }

  openExternal(link: string): void {
    void this.ctx.ui.openExternal(link);
  }

  setHeader(header: PluginWorkspaceViewHeader | null): void {
    this.ctx.ui.setWorkspaceViewHeader(WORKSPACE_VIEW_ID, header);
  }

  private authMessage(error: AuthError): string {
    switch (error.code) {
      case "declined": return this.t("connect.declined");
      case "expired": return this.t("connect.expired");
      case "state": return this.t("connect.stateMismatch");
      case "missing":
      case "badCallback": return this.t("connect.pasteRequired");
      case "invalid_client": return this.t("credentials.refused");
      case "redirect_uri": return this.t("connect.redirectMismatch");
      default: return this.t("connect.failed");
    }
  }

  private async refreshStatus(): Promise<void> {
    const status = await this.auth.getStatus();
    this.setState({ status, ...(status.connected ? {} : { account: null }) });
  }

  /** Only shown to the user, so failing to learn it is not a problem worth reporting. */
  private async loadAccount(): Promise<void> {
    if (!this.state.status?.connected) return;
    const account = await this.client.account().catch(() => null);
    if (account) this.setState({ account });
  }

  private setState(changes: Partial<DriveCenterState>): void {
    this.state = { ...this.state, ...changes };
    for (const listener of this.listeners) listener();
  }
}
