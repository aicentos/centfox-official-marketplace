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

const HERO_FEATURES = [
  { title: "auth.feature.oauth.title", desc: "auth.feature.oauth.desc" },
  { title: "auth.feature.profile.title", desc: "auth.feature.profile.desc" },
  { title: "auth.feature.products.title", desc: "auth.feature.products.desc" },
  { title: "auth.feature.ai.title", desc: "auth.feature.ai.desc" },
] as const;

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
    <div className="@container/workbench acw-root relative flex h-full min-h-0 min-w-[260px] overflow-hidden bg-background text-foreground">
      <aside className="relative hidden w-[44%] max-w-[600px] shrink-0 flex-col justify-between overflow-hidden border-r border-border bg-[#080b0f] p-8 @[820px]/workbench:flex">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 opacity-60 [background-image:linear-gradient(rgba(255,255,255,0.035)_1px,transparent_1px),linear-gradient(90deg,rgba(255,255,255,0.035)_1px,transparent_1px)] [background-size:44px_44px]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-[radial-gradient(circle,color-mix(in_oklab,#ff6a00_22%,transparent),transparent_68%)]"
        />
        <div className="relative flex items-center gap-3">
          <BrandMark iconUrl={iconUrl} size="md" />
          <div className="min-w-0">
            <p className="text-[13px] font-semibold text-foreground">{t("plugin.name")}</p>
            <p className="text-[10px] font-medium uppercase tracking-[0.16em] text-muted-foreground">Astravia</p>
          </div>
          <span className="ml-2 rounded-full border border-border bg-card/70 px-2 py-0.5 text-[10px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            {t("auth.hero.kicker")}
          </span>
        </div>

        <div className="relative flex flex-col gap-6 py-6">
          <div>
            <h1 className="text-[32px] font-semibold leading-[1.2] tracking-tight text-foreground">
              {normalizedLocale === "zh" ? (
                <>
                  把阿里云控制台，
                  <br />
                  收进一块<span className="text-brand">{t("auth.hero.titleAccent")}</span>
                </>
              ) : (
                t("auth.hero.title")
              )}
            </h1>
            <p className="mt-4 max-w-[420px] text-[13px] leading-6 text-muted-foreground">{t("auth.hero.body")}</p>
          </div>
          <div className="flex flex-col divide-y divide-border/70 border-y border-border/70">
            {HERO_FEATURES.map((feature) => (
              <div key={feature.title} className="grid grid-cols-[132px_minmax(0,1fr)] gap-3 py-3">
                <p className="text-[12px] font-medium text-foreground">{t(feature.title)}</p>
                <p className="text-[11px] leading-4 text-muted-foreground">{t(feature.desc)}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-muted-foreground">
          <span className="inline-flex items-center gap-1.5">
            <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            Aliyun CLI 3.3+
          </span>
          <span className="inline-flex items-center gap-1.5">只读权限</span>
          <span className="inline-flex items-center gap-1.5">不采集 AccessKey</span>
          <span className="inline-flex items-center gap-1.5 text-brand-strong">AI 上下文同步</span>
        </div>
      </aside>

      <div className="relative min-h-0 min-w-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[480px] flex-col justify-center gap-4 px-5 py-8 @[820px]/workbench:px-8">
          <header className="flex flex-col gap-2">
            <div className="flex items-center gap-3 @[820px]/workbench:hidden">
              <BrandMark iconUrl={iconUrl} size="md" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-brand-strong">
                  {t("auth.eyebrow")}
                </p>
                <p className="text-[14px] font-semibold text-foreground">{t("plugin.name")}</p>
              </div>
            </div>
            <div>
              <h2 className="text-[20px] font-semibold leading-7 tracking-tight text-foreground">{t("auth.signin.title")}</h2>
              <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t("auth.signin.subtitle")}</p>
            </div>
          </header>

          {missing.length > 0 ? (
            <div role="alert" className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-3.5 py-3 text-[12px] text-foreground">
              <p className="font-medium">{t("auth.permissions.missing", { permissions: missing.join(", ") })}</p>
              <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{t("auth.permissions.hint")}</p>
            </div>
          ) : null}

          <CliStatusCard t={t} connection={connection} checking={checking} onRefresh={() => void refresh(true)} />

          <OAuthLoginCard
            t={t}
            runtime={runtime}
            connection={connection}
            locale={normalizedLocale}
            onLoggedIn={onLoggedIn}
          />

          {validProfiles.length > 0 ? (
            <section
              className="overflow-hidden rounded-2xl border border-border bg-card"
              aria-label={t("auth.cli.continueTitle")}
            >
              <button
                type="button"
                aria-expanded={showCli}
                onClick={toggleCli}
                className="flex w-full items-center justify-between gap-3 px-4 py-3 text-left outline-none transition-colors hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring/50"
              >
                <span className="min-w-0">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-[12px] font-semibold text-foreground">{t("auth.cli.continueTitle")}</span>
                    <span className="rounded-full border border-brand/30 bg-brand-soft px-2 py-px text-[10px] font-medium text-brand-strong">
                      {t("auth.cli.detectedBadge")}
                    </span>
                  </span>
                  <span className="mt-0.5 block text-[11px] leading-4 text-muted-foreground">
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
