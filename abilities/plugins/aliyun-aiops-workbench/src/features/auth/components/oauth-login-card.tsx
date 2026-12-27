import { useEffect, useRef, useState, type FormEvent } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { DEFAULT_REGION } from "../../../domain/constants";
import {
  OAUTH_TIMEOUT_MS,
  cliSupportsOAuth,
  type AliyunCommandError,
  type AliyunConnection,
  type AliyunOAuthLoginSession,
  type AliyunOAuthSiteType,
  type AliyunRuntime,
  type AliyunSessionInfo,
} from "../../../shared/aliyun-runtime";
import { Button } from "../../../shared/components/button";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass } from "../../../shared/components/field";
import { Spinner } from "../../../shared/components/spinner";

export interface OAuthLoginCardProps {
  t: PluginTranslate;
  runtime: AliyunRuntime;
  connection: AliyunConnection | null;
  locale: "en" | "zh";
  onLoggedIn: (session: AliyunSessionInfo) => void;
}

const PROFILE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/u;
const REGION_SUGGESTIONS = [
  "cn-hangzhou",
  "cn-shanghai",
  "cn-beijing",
  "cn-shenzhen",
  "cn-hongkong",
  "ap-southeast-1",
  "eu-central-1",
  "us-west-1",
] as const;
const DEFAULT_PROFILE = "astravia-aiops";

function localError(message: string, hintKey: string): AliyunCommandError {
  return { kind: "invalid-input", message, hintKey, command: "aliyun configure --mode OAuth" };
}

function formatCountdown(remainingMs: number): string {
  const totalSeconds = Math.max(0, Math.ceil(remainingMs / 1000));
  const minutes = String(Math.floor(totalSeconds / 60)).padStart(2, "0");
  const seconds = String(totalSeconds % 60).padStart(2, "0");
  return `${minutes}:${seconds}`;
}

export function OAuthLoginCard({ t, runtime, connection, locale, onLoggedIn }: OAuthLoginCardProps) {
  const [siteType, setSiteType] = useState<AliyunOAuthSiteType>("CN");
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [region, setRegion] = useState(DEFAULT_REGION);
  const [waiting, setWaiting] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [error, setError] = useState<AliyunCommandError | null>(null);
  const [copied, setCopied] = useState(false);
  const [switching, setSwitching] = useState(false);
  const activeRef = useRef<AliyunOAuthLoginSession | null>(null);
  const aliveRef = useRef(true);

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
      const active = activeRef.current;
      activeRef.current = null;
      if (active) void active.cancel();
    };
  }, []);

  useEffect(() => {
    if (!waiting || startedAt === null) return;
    setNow(Date.now());
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [waiting, startedAt]);

  const remainingMs = startedAt === null ? 0 : Math.max(0, startedAt + OAUTH_TIMEOUT_MS - now);

  function handleStart(event: FormEvent) {
    event.preventDefault();
    if (waiting) return;
    setError(null);
    const trimmedProfile = profile.trim();
    const trimmedRegion = region.trim();
    if (!PROFILE_PATTERN.test(trimmedProfile)) {
      setError(localError(t("oauth.error.invalidProfileHint"), "oauth.error.invalidProfileHint"));
      return;
    }
    if (!trimmedRegion) {
      setError(localError(t("auth.regionRequired"), "auth.regionRequired"));
      return;
    }
    const missing = runtime.missingPermissions();
    if (missing.includes("agent.command.spawn")) {
      setError(localError(t("oauth.error.spawnPermissionHint"), "oauth.error.spawnPermissionHint"));
      return;
    }
    if (!connection) {
      setError(localError(t("connection.checking"), "oauth.error.cliVersionHint"));
      return;
    }
    if (!connection.installed) {
      setError(localError(t("cli.install.title"), "error.notInstalled.hint"));
      return;
    }
    if (!cliSupportsOAuth(connection.version)) {
      setError(localError(t("auth.oauth.requiresCli"), "oauth.error.cliVersionHint"));
      return;
    }
    setAuthUrl(null);
    setCopied(false);
    setStartedAt(Date.now());
    setNow(Date.now());
    setWaiting(true);
    const active = runtime.loginOAuth({
      profile: trimmedProfile,
      region: trimmedRegion,
      siteType,
      locale,
      onAuthorizationUrl: (url) => {
        if (aliveRef.current) setAuthUrl(url);
      },
    });
    activeRef.current = active;
    void active.promise.then((result) => {
      if (!aliveRef.current) return;
      if (activeRef.current === active) activeRef.current = null;
      setWaiting(false);
      if (result.ok) {
        onLoggedIn(result.session);
        return;
      }
      if (result.error.kind === "oauth-cancelled") return;
      setError(result.error);
    });
  }

  async function handleReopen() {
    const active = activeRef.current;
    if (!active) return;
    await active.reopenAuthorizationUrl();
  }

  async function handleSwitchAccount() {
    const active = activeRef.current;
    if (!active || switching) return;
    setSwitching(true);
    try {
      await active.switchAccount();
    } finally {
      if (aliveRef.current) setSwitching(false);
    }
  }

  async function handleCopyLink() {
    if (!authUrl) return;
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(authUrl);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      setCopied(false);
    }
  }

  async function handleCancel() {
    const active = activeRef.current;
    activeRef.current = null;
    if (active) await active.cancel();
    if (aliveRef.current) {
      setWaiting(false);
      setAuthUrl(null);
      setStartedAt(null);
    }
  }

  const ready = Boolean(connection?.installed && cliSupportsOAuth(connection.version));

  return (
    <section className="rounded-sheet bg-gradient-to-b from-primary-wash/70 to-transparent p-px">
      <div className="rounded-[11px] bg-code/80 px-4 pb-4 pt-3.5">
        <div className="flex items-center gap-2.5">
          <span
            aria-hidden="true"
            className="grid h-7 w-7 shrink-0 place-items-center rounded-control bg-primary text-primary-foreground"
          >
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" className="h-4 w-4">
              <circle cx="12" cy="12" r="9" />
              <path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />
            </svg>
          </span>
          <div className="min-w-0 flex-1">
            <h2 className="text-[14px] font-semibold leading-5 text-ink">{t("auth.oauth.cardTitle")}</h2>
            <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.oauth.ramNote")}</p>
          </div>
          <span
            className={`inline-flex h-5 shrink-0 items-center rounded-full px-2 text-[10px] font-medium ${
              ready ? "bg-primary-wash text-primary-ink" : "bg-panel-2 text-muted-foreground"
            }`}
          >
            {ready ? t("auth.oauth.readyBadge") : t("auth.oauth.setupBadge")}
          </span>
        </div>

        {!waiting ? (
          <p className="mt-2.5 text-[12px] leading-5 text-muted-foreground">{t("auth.oauth.cardDescription")}</p>
        ) : null}

        {error ? (
          <div className="mt-3">
            <ErrorNotice error={error} t={t} onDismiss={() => setError(null)} />
          </div>
        ) : null}

        {waiting ? (
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex items-start gap-3 rounded-control border border-primary/25 bg-primary-wash/50 px-3 py-2.5">
              <span className="mt-0.5">
                <Spinner className="h-4 w-4 text-primary-ink" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13px] font-semibold text-ink">{t("auth.oauth.waiting.title")}</p>
                <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
                  {t("auth.oauth.waiting.description", { profile: profile.trim(), site: siteType })}
                </p>
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-panel-3">
                  <div
                    className="h-full rounded-full bg-primary shadow-[0_0_12px_rgba(255,106,0,0.55)] transition-[width] duration-1000 ease-linear"
                    style={{ width: `${Math.max(4, Math.min(100, (remainingMs / OAUTH_TIMEOUT_MS) * 100))}%` }}
                  />
                </div>
              </div>
            </div>

            <div className="rounded-control bg-code-2/80 p-3">
              <p className="text-[11px] font-medium text-muted-foreground">{t("auth.oauth.waiting.linkLabel")}</p>
              {authUrl ? (
                <div className="mt-1.5 flex flex-col gap-2">
                  <button
                    type="button"
                    onClick={() => void handleReopen()}
                    className="break-all rounded-sm text-left font-mono text-[11px] leading-4 text-primary-ink underline decoration-primary/40 underline-offset-2 outline-none hover:decoration-primary focus-visible:ring-2 focus-visible:ring-primary/40"
                  >
                    {authUrl}
                  </button>
                  <div className="flex flex-wrap items-center gap-2">
                    <Button variant="secondary" size="sm" onClick={() => void handleReopen()}>
                      {t("auth.oauth.waiting.open")}
                    </Button>
                    <Button
                      variant="secondary"
                      size="sm"
                      loading={switching}
                      onClick={() => void handleSwitchAccount()}
                    >
                      {switching ? t("auth.oauth.waiting.switching") : t("auth.oauth.waiting.switchAccount")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => void handleCopyLink()}>
                      {copied ? t("auth.oauth.waiting.copied") : t("auth.oauth.waiting.copy")}
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                  <Spinner className="h-3 w-3" />
                  {t("auth.oauth.waiting.discovering")}
                </p>
              )}
            </div>

            <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.oauth.waiting.instructions")}</p>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px] font-medium tabular-nums text-ink" data-testid="oauth-countdown">
                {t("auth.oauth.waiting.countdown", { time: formatCountdown(remainingMs) })}
              </span>
              <Button variant="secondary" size="sm" onClick={() => void handleCancel()}>
                {t("auth.oauth.waiting.cancel")}
              </Button>
            </div>
          </div>
        ) : (
          <form className="mt-3 flex flex-col gap-3" onSubmit={handleStart}>
            <div className="grid grid-cols-1 gap-3 @[460px]/workbench:grid-cols-2">
              <div className="min-w-0">
                <span className="mb-1 block text-[12px] text-muted-foreground">{t("auth.oauth.site")}</span>
                <div className="inline-flex h-9 w-full items-center gap-0.5 rounded-control bg-code-2 p-0.5">
                  {(["CN", "INTL"] as const).map((site) => (
                    <label
                      key={site}
                      className={`flex h-full min-w-0 flex-1 cursor-pointer items-center justify-center rounded-[5px] px-1.5 text-[11px] font-medium transition-colors ${
                        siteType === site ? "bg-panel-3 text-ink" : "text-muted-foreground hover:text-ink"
                      }`}
                    >
                      <input
                        type="radio"
                        name="acw-oauth-site"
                        value={site}
                        checked={siteType === site}
                        onChange={() => setSiteType(site)}
                        className="sr-only"
                      />
                      <span className="whitespace-nowrap">{t(`auth.oauth.site.${site}`)}</span>
                    </label>
                  ))}
                </div>
              </div>
              <Field label={t("auth.oauth.profile")} htmlFor="acw-oauth-profile">
                <input
                  id="acw-oauth-profile"
                  type="text"
                  value={profile}
                  onChange={(event) => setProfile(event.target.value)}
                  placeholder={DEFAULT_PROFILE}
                  autoComplete="off"
                  spellCheck={false}
                  className={`${controlClass} h-9 font-mono text-[12px]`}
                />
              </Field>
            </div>

            <Field label={t("auth.oauth.region")} htmlFor="acw-oauth-region">
              <input
                id="acw-oauth-region"
                type="text"
                list="acw-oauth-region-list"
                value={region}
                onChange={(event) => setRegion(event.target.value)}
                placeholder={DEFAULT_REGION}
                autoComplete="off"
                spellCheck={false}
                className={`${controlClass} h-9 font-mono text-[12px]`}
              />
            </Field>
            <datalist id="acw-oauth-region-list">
              {REGION_SUGGESTIONS.map((item) => (
                <option key={item} value={item} />
              ))}
            </datalist>

            {!ready ? (
              <p className="rounded-control bg-warning-wash px-3 py-2 text-[11px] leading-4 text-warning">
                {t("auth.oauth.requiresCli")}
              </p>
            ) : null}

            <div className="flex flex-col gap-1.5">
              <Button type="submit" variant="primary" size="lg" className="w-full">
                {t("auth.oauth.submit")}
              </Button>
              <p className="text-center text-[11px] leading-4 text-muted-foreground">{t("auth.oauth.submitHint")}</p>
            </div>
          </form>
        )}
      </div>
    </section>
  );
}
