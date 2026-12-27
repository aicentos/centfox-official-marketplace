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
  blocked: boolean;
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

export function OAuthLoginCard({
  t,
  runtime,
  connection,
  locale,
  blocked,
  onLoggedIn,
}: OAuthLoginCardProps) {
  const [siteType, setSiteType] = useState<AliyunOAuthSiteType>("CN");
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [region, setRegion] = useState(DEFAULT_REGION);
  const [waiting, setWaiting] = useState(false);
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [authUrl, setAuthUrl] = useState<string | null>(null);
  const [error, setError] = useState<AliyunCommandError | null>(null);
  const [copied, setCopied] = useState(false);
  const activeRef = useRef<AliyunOAuthLoginSession | null>(null);
  const aliveRef = useRef(true);

  const supported = Boolean(connection?.installed && cliSupportsOAuth(connection.version));
  const disabled = blocked || !supported;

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
    if (disabled || waiting) return;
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

  return (
    <section className="rounded-xl border border-brand/25 bg-card p-3.5 @[640px]/workbench:p-4">
      <div className="flex items-start gap-2.5">
        <span
          aria-hidden="true"
          className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand-soft font-mono text-[10px] font-semibold text-brand-strong"
        >
          OAuth
        </span>
        <div className="min-w-0">
          <h2 className="text-[13px] font-semibold leading-5 text-foreground">{t("auth.oauth.cardTitle")}</h2>
          <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{t("auth.oauth.cardDescription")}</p>
        </div>
      </div>

      <p className="mt-2.5 rounded-lg border border-border bg-muted/30 px-2.5 py-2 text-[11px] leading-4 text-muted-foreground">
        {t("auth.oauth.ramNote")}
      </p>

      {error ? (
        <div className="mt-3">
          <ErrorNotice error={error} t={t} onDismiss={() => setError(null)} />
        </div>
      ) : null}

      {waiting ? (
        <div className="mt-3 flex flex-col gap-3 border-t border-border pt-3">
          <div className="flex items-start gap-2">
            <span className="mt-0.5">
              <Spinner />
            </span>
            <div className="min-w-0">
              <p className="text-[12px] font-medium text-foreground">{t("auth.oauth.waiting.title")}</p>
              <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">
                {t("auth.oauth.waiting.description", { profile: profile.trim(), site: siteType })}
              </p>
            </div>
          </div>

          <div className="rounded-lg border border-border bg-background p-2.5">
            <p className="text-[11px] font-medium text-muted-foreground">{t("auth.oauth.waiting.linkLabel")}</p>
            {authUrl ? (
              <div className="mt-1 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => void handleReopen()}
                  className="break-all rounded-sm text-left font-mono text-[11px] leading-4 text-brand-strong underline decoration-brand/40 underline-offset-2 outline-none hover:decoration-brand focus-visible:ring-2 focus-visible:ring-ring/50"
                >
                  {authUrl}
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <Button variant="secondary" size="sm" onClick={() => void handleReopen()}>
                    {t("auth.oauth.waiting.open")}
                  </Button>
                  <Button variant="ghost" size="sm" onClick={() => void handleCopyLink()}>
                    {copied ? t("auth.oauth.waiting.copied") : t("auth.oauth.waiting.copy")}
                  </Button>
                </div>
              </div>
            ) : (
              <p className="mt-1 inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Spinner className="h-3 w-3" />
                {t("auth.oauth.waiting.discovering")}
              </p>
            )}
          </div>

          <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.oauth.waiting.instructions")}</p>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-[11px] font-medium tabular-nums text-foreground" data-testid="oauth-countdown">
              {t("auth.oauth.waiting.countdown", { time: formatCountdown(remainingMs) })}
            </span>
            <Button variant="secondary" size="sm" onClick={() => void handleCancel()}>
              {t("auth.oauth.waiting.cancel")}
            </Button>
          </div>
        </div>
      ) : (
        <form className="mt-3 flex flex-col gap-3 border-t border-border pt-3" onSubmit={handleStart}>
          <fieldset className="min-w-0">
            <legend className="mb-1.5 text-[11px] font-medium text-muted-foreground">{t("auth.oauth.site")}</legend>
            <div className="flex flex-wrap gap-2">
              {(["CN", "INTL"] as const).map((site) => (
                <label
                  key={site}
                  className={`flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] transition-colors ${
                    siteType === site ? "border-brand/40 bg-brand-soft text-brand-strong" : "border-border bg-background text-foreground hover:bg-muted/40"
                  } ${disabled ? "cursor-not-allowed opacity-60" : ""}`}
                >
                  <input
                    type="radio"
                    name="acw-oauth-site"
                    value={site}
                    checked={siteType === site}
                    disabled={disabled}
                    onChange={() => setSiteType(site)}
                    className="h-3.5 w-3.5 accent-[var(--color-brand-solid)]"
                  />
                  <span>{t(`auth.oauth.site.${site}`)}</span>
                </label>
              ))}
            </div>
          </fieldset>

          <div className="grid grid-cols-1 gap-3 @[520px]/workbench:grid-cols-2">
            <Field label={t("auth.oauth.profile")} htmlFor="acw-oauth-profile" hint={t("auth.oauth.profileHint")}>
              <input
                id="acw-oauth-profile"
                type="text"
                value={profile}
                onChange={(event) => setProfile(event.target.value)}
                placeholder={DEFAULT_PROFILE}
                autoComplete="off"
                spellCheck={false}
                disabled={disabled}
                className={`${controlClass} font-mono`}
              />
            </Field>
            <Field label={t("auth.oauth.region")} htmlFor="acw-oauth-region" hint={t("auth.oauth.regionHint")}>
              <input
                id="acw-oauth-region"
                type="text"
                list="acw-oauth-region-list"
                value={region}
                onChange={(event) => setRegion(event.target.value)}
                placeholder={DEFAULT_REGION}
                autoComplete="off"
                spellCheck={false}
                disabled={disabled}
                className={controlClass}
              />
            </Field>
          </div>
          <datalist id="acw-oauth-region-list">
            {REGION_SUGGESTIONS.map((item) => (
              <option key={item} value={item} />
            ))}
          </datalist>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {!supported && !blocked ? (
              <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.oauth.requiresCli")}</p>
            ) : (
              <span />
            )}
            <Button type="submit" variant="primary" disabled={disabled}>
              {t("auth.oauth.submit")}
            </Button>
          </div>
        </form>
      )}
    </section>
  );
}
