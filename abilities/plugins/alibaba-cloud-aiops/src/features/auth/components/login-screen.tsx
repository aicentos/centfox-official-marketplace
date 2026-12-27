import { useEffect, useMemo, useRef, useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunProfileInfo } from "../../../domain/connection";
import type {
  AliyunCliLoginInput,
  AliyunCommandError,
  AliyunRuntime,
  AliyunSessionInfo,
  PluginNotify,
} from "../../../shared/aliyun-runtime";
import { BrandMark } from "../../../shared/components/brand-mark";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { useAliyunConnection } from "../../../shared/hooks/use-aliyun-connection";
import { CliProfileForm } from "./cli-profile-form";
import { CliStatusCard } from "./cli-status-card";
import { OAuthLoginCard } from "./oauth-login-card";

export interface LoginScreenProps {
  t: PluginTranslate;
  runtime: AliyunRuntime;
  notify?: PluginNotify;
  iconUrl?: string;
  locale?: string;
  onLoggedIn: (session: AliyunSessionInfo) => void;
}

export function LoginScreen({ t, runtime, iconUrl, locale = "en", onLoggedIn }: LoginScreenProps) {
  const { connection, checking, refresh } = useAliyunConnection(runtime);
  const [cliSubmitting, setCliSubmitting] = useState(false);
  const [cliError, setCliError] = useState<AliyunCommandError | null>(null);
  const [showCli, setShowCli] = useState(false);
  const userToggledRef = useRef(false);
  const aliveRef = useRef(true);
  const missing = runtime.missingPermissions();
  const normalizedLocale: "en" | "zh" = locale.toLowerCase().startsWith("zh") ? "zh" : "en";
  const validProfiles = useMemo<AliyunProfileInfo[]>(
    () => (connection?.profiles ?? []).filter((profile) => profile.valid),
    [connection],
  );

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  // A valid local profile is the fastest path in: expand and highlight it by default.
  useEffect(() => {
    if (userToggledRef.current) return;
    if (connection?.installed && validProfiles.length > 0) setShowCli(true);
  }, [connection, validProfiles]);

  async function handleCliLogin(input: AliyunCliLoginInput): Promise<boolean> {
    if (cliSubmitting) return false;
    setCliError(null);
    setCliSubmitting(true);
    const result = await runtime.loginCliProfile(input);
    if (!aliveRef.current) return result.ok;
    setCliSubmitting(false);
    if (!result.ok) {
      setCliError(result.error);
      return false;
    }
    onLoggedIn(result.session);
    return true;
  }

  function toggleCli() {
    userToggledRef.current = true;
    setShowCli((value) => !value);
  }

  return (
    <div className="@container/workbench acw-root relative flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-background text-foreground">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-56 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,#ff6a00_16%,transparent),transparent_70%)]"
      />
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[560px] flex-col justify-center gap-4 px-5 py-8 @[640px]/workbench:py-10">
          <header className="flex flex-col gap-2">
            <div className="flex items-center gap-3">
              <BrandMark iconUrl={iconUrl} size="lg" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-strong">
                  {t("auth.eyebrow")}
                </p>
                <h1 className="mt-0.5 text-[22px] font-semibold leading-7 tracking-tight text-foreground">
                  {t("plugin.name")}
                </h1>
              </div>
            </div>
            <p className="max-w-[480px] text-[13px] leading-6 text-muted-foreground">{t("auth.subtitle")}</p>
          </header>

          {missing.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-3 text-[12px] text-foreground"
            >
              <p className="font-medium">{t("auth.permissions.missing", { permissions: missing.join(", ") })}</p>
              <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{t("auth.permissions.hint")}</p>
            </div>
          ) : null}

          <CliStatusCard t={t} connection={connection} checking={checking} onRefresh={() => void refresh(true)} />

          {validProfiles.length > 0 ? (
            <section
              className="overflow-hidden rounded-2xl border border-brand/35 bg-card shadow-[0_16px_40px_-30px_rgba(255,106,0,0.65)]"
              aria-label={t("auth.cli.continueTitle")}
            >
              <button
                type="button"
                aria-expanded={showCli}
                onClick={toggleCli}
                className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[13px] font-semibold text-foreground">{t("auth.cli.continueTitle")}</span>
                    <span className="rounded-full border border-brand/30 bg-brand-soft px-2 py-px text-[10px] font-medium text-brand-strong">
                      {t("auth.cli.detectedBadge")}
                    </span>
                  </span>
                  <span className="mt-1 block text-[11px] leading-4 text-muted-foreground">
                    {t("auth.cli.continueDescription")}
                  </span>
                </span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${showCli ? "rotate-180" : ""}`}
                >
                  <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {showCli ? (
                <div className="border-t border-border px-4 pb-4 pt-3.5">
                  {cliError ? (
                    <div className="mb-3">
                      <ErrorNotice error={cliError} t={t} onDismiss={() => setCliError(null)} />
                    </div>
                  ) : null}
                  <CliProfileForm
                    t={t}
                    connection={connection}
                    submitting={cliSubmitting}
                    onSubmit={handleCliLogin}
                  />
                </div>
              ) : null}
            </section>
          ) : null}

          <OAuthLoginCard
            t={t}
            runtime={runtime}
            connection={connection}
            locale={normalizedLocale}
            onLoggedIn={onLoggedIn}
          />

          {validProfiles.length === 0 ? (
            <section className="overflow-hidden rounded-xl border border-border bg-card">
              <button
                type="button"
                aria-expanded={showCli}
                onClick={toggleCli}
                className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] font-medium text-foreground">{t("auth.cli.cardTitle")}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">{t("auth.cli.description")}</span>
                </span>
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  aria-hidden="true"
                  className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${showCli ? "rotate-180" : ""}`}
                >
                  <path d="m6 9 6 6 6-6" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              </button>
              {showCli ? (
                <div className="border-t border-border px-4 pb-4 pt-3">
                  {cliError ? (
                    <div className="mb-3">
                      <ErrorNotice error={cliError} t={t} onDismiss={() => setCliError(null)} />
                    </div>
                  ) : null}
                  <CliProfileForm
                    t={t}
                    connection={connection}
                    submitting={cliSubmitting}
                    onSubmit={handleCliLogin}
                  />
                </div>
              ) : null}
            </section>
          ) : null}

          <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.footer")}</p>
        </div>
      </div>
    </div>
  );
}
