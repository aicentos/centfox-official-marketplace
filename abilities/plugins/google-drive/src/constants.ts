export const WORKSPACE_VIEW_ID = "drive";

/** See every file, change none. Creating files is covered by `drive.file`, which the sign-in asks for as well. */
export const READ_SCOPE = "https://www.googleapis.com/auth/drive.readonly";
export const WRITE_SCOPE = "https://www.googleapis.com/auth/drive.file";
export const OAUTH_SCOPES = [READ_SCOPE, WRITE_SCOPE] as const;
export const OAUTH_EXTRA_PARAMS = { access_type: "offline", prompt: "consent" } as const;

/** The plugin runs its own installed-app sign-in; none of these need a server. */
export const GOOGLE_AUTH_URL = "https://accounts.google.com/o/oauth2/v2/auth";
export const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";
export const REDIRECT_URI = "http://127.0.0.1:8765/";

export const CLIENT_SECRET_KEY = "google.oauth.client";
export const TOKENS_SECRET_KEY = "google.oauth.tokens";

/** Google's one-page setup: makes a project, switches the APIs on and creates a client only its owner can use. */
export const CREDENTIALS_URL = "https://console.cloud.google.com/auth/overview/personal?apis=ws,wsmcp,tasksmcp&clientType=desktop&isAgent=true";
