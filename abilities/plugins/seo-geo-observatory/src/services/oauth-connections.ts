import type { Disposable, PluginContext } from "@astravia-org/plugin-sdk";
import { hostContext, supportsOAuthConnections, type PluginConnectionStatus } from "../domain/host-compat";

/** OAuth provider id declared in `plugin.json#providers.oauth`. */
export const GOOGLE_OAUTH_PROVIDER_ID = "gsc";

const UNSUPPORTED_MESSAGE =
  "This Astravia version does not support host-managed OAuth connections. Use a Google service account, an OAuth access token, or gcloud ADC instead.";

function hasConnectionsApi(ctx: PluginContext): boolean {
  return supportsOAuthConnections(ctx);
}

/** Current OAuth account status for Google Search Console, or `null` when unsupported. */
export async function getGoogleOAuthStatus(ctx: PluginContext): Promise<PluginConnectionStatus | null> {
  const connections = hostContext(ctx).connections;
  if (!connections || typeof connections.getStatus !== "function") return null;
  try {
    return await connections.getStatus(GOOGLE_OAUTH_PROVIDER_ID);
  } catch {
    return null;
  }
}

/** Register the user's own Google OAuth client (client secret never ships in the plugin). */
export async function setGoogleOAuthClient(
  ctx: PluginContext,
  client: { clientId: string; clientSecret?: string } | null,
): Promise<void> {
  const connections = hostContext(ctx).connections;
  if (!connections || typeof connections.setClient !== "function") {
    throw new Error(UNSUPPORTED_MESSAGE);
  }
  await connections.setClient(
    GOOGLE_OAUTH_PROVIDER_ID,
    client ? { clientId: client.clientId.trim(), clientSecret: client.clientSecret?.trim() || undefined } : null,
  );
}

/**
 * Open the host browser OAuth flow. Optionally supplies the user's own client id/secret first.
 * Call from a user action — the host waits up to 5 minutes for the callback.
 */
export async function authorizeGoogleOAuth(
  ctx: PluginContext,
  client?: { clientId?: string; clientSecret?: string },
): Promise<PluginConnectionStatus> {
  const connections = hostContext(ctx).connections;
  if (!connections || typeof connections.authorize !== "function") {
    throw new Error(UNSUPPORTED_MESSAGE);
  }
  if (client?.clientId?.trim()) {
    await setGoogleOAuthClient(ctx, {
      clientId: client.clientId,
      clientSecret: client.clientSecret,
    });
  }
  return connections.authorize(GOOGLE_OAUTH_PROVIDER_ID);
}

/** Forget the connected Google account (keeps the registered OAuth client). */
export async function disconnectGoogleOAuth(ctx: PluginContext): Promise<void> {
  const connections = hostContext(ctx).connections;
  if (!connections || typeof connections.disconnect !== "function") return;
  await connections.disconnect(GOOGLE_OAUTH_PROVIDER_ID);
}

/**
 * A valid access token minted/refreshed by the host, or `null` when not connected.
 * `forceRefresh` is passed after the service answered 401.
 */
export async function getGoogleOAuthAccessToken(
  ctx: PluginContext,
  options?: { forceRefresh?: boolean },
): Promise<string | null> {
  const connections = hostContext(ctx).connections;
  if (!connections || typeof connections.getAccessToken !== "function") return null;
  try {
    return await connections.getAccessToken(
      GOOGLE_OAUTH_PROVIDER_ID,
      options?.forceRefresh ? { forceRefresh: true } : undefined,
    );
  } catch {
    return null;
  }
}

export function onGoogleOAuthStatusChanged(
  ctx: PluginContext,
  listener: (status: PluginConnectionStatus) => void,
): Disposable | null {
  const connections = hostContext(ctx).connections;
  if (!hasConnectionsApi(ctx) || typeof connections?.onDidChange !== "function") return null;
  return connections.onDidChange(listener);
}
