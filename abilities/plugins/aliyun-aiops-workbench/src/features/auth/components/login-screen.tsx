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

const HERO_BADGES = [
  { key: "auth.badge.cli", icon: "⟨⟩" },
  { key: "auth.badge.readOnly", icon: "✓" },
  { key: "auth.badge.noAk", icon: "⊘" },
  { key: "auth.badge.ai", icon: "✦" },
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

  const cliVersion = connection?.version;

  return (
    <div className="@container/workbench acw-root relative flex h-full min-h-0 min-w-[260px] overflow-hidden bg-background text-foreground">
      <aside className="acw-grid-bg relative hidden w-[44%] max-w-[600px] shrink-0 flex-col justify-between overflow-hidden px-12 py-10 @[900px]/workbench:flex">
        <div className="relative flex items-center gap-2.5">
          <BrandMark iconUrl={iconUrl} size="sm" />
          <span className="text-[14px] font-semibold text-ink">{t("plugin.name")}</span>
          <span aria-hidden="true" className="mx-1 h-4 w-px bg-line-strong" />
          <span className="text-[12px] text-muted-foreground">Astravia</span>
          <span className="ml-2 inline-flex items-center gap-1.5 rounded-full border border-line bg-panel/70 px-2 py-0.5 font-mono text-[10px] tracking-[0.08em] text-muted-foreground">
            <span className="h-1.5 w-1.5 rounded-full bg-success" />
            {t("auth.hero.kicker")}
          </span>
        </div>

        <div className="relative max-w-[520px]">
          <h1 className="text-[38px] font-semibold leading-[1.16] tracking-tight text-ink">
            {normalizedLocale === "zh" ? (
              <>
                把阿里云控制台，
                <br />
                收进一块<span className="text-primary">{t("auth.hero.titleAccent")}</span>
              </>
            ) : (
              t("auth.hero.title")
            )}
          </h1>
          <p className="mt-4 text-[14px] leading-relaxed text-ink-2">{t("auth.hero.body")}</p>

          <dl className="mt-8 border-t border-line">
            {HERO_FEATURES.map((feature) => (
              <div key={feature.title} className="flex gap-5 border-b border-line py-3">
                <dt className="w-[132px] shrink-0 text-[13px] font-medium text-ink">{t(feature.title)}</dt>
                <dd className="flex-1 text-[12px] leading-relaxed text-muted-foreground">{t(feature.desc)}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="relative flex flex-wrap items-center gap-x-5 gap-y-1.5 text-[11px] text-muted-foreground">
          {HERO_BADGES.map((badge) => (
            <span key={badge.key} className={`inline-flex items-center gap-1.5 ${badge.key === "auth.badge.ai" ? "text-primary-ink" : ""}`}>
              <span aria-hidden="true">{badge.icon}</span>
              {t(badge.key)}
            </span>
          ))}
        </div>
      </aside>

      <section className="relative flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto border-line bg-panel px-5 py-7 @[900px]/workbench:w-[560px] @[900px]/workbench:flex-none @[900px]/workbench:border-l @[900px]/workbench:px-10">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute left-0 right-0 top-0 h-px bg-gradient-to-r from-transparent via-primary/60 to-transparent"
        />
        <div className="mx-auto flex min-h-full w-full max-w-[460px] flex-1 flex-col justify-center gap-4">
          <header className="flex flex-col gap-2">
            <div className="flex items-center gap-3 @[900px]/workbench:hidden">
              <BrandMark iconUrl={iconUrl} size="md" />
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-primary-ink">
                  {t("auth.eyebrow")}
                </p>
                <p className="text-[14px] font-semibold text-ink">{t("plugin.name")}</p>
              </div>
            </div>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <h2 className="text-[22px] font-semibold leading-8 tracking-tight text-ink">
                  {t("auth.signin.title")}
                </h2>
                <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t("auth.signin.subtitle")}</p>
              </div>
              {cliVersion ? (
                <span className="mt-1 inline-flex h-6 shrink-0 items-center rounded-full border border-line bg-panel-2 px-2 font-mono text-[10px] text-muted-foreground">
                  CLI {cliVersion}
                </span>
              ) : null}
            </div>
          </header>

          {missing.length > 0 ? (
            <div role="alert" className="rounded-control border border-warning/30 bg-warning-wash px-3.5 py-3 text-[12px] text-ink">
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
              className="overflow-hidden rounded-sheet border border-line bg-code/60"
              aria-label={t("auth.cli.continueTitle")}
            >
              <button
                type="button"
                aria-expanded={showCli}
                onClick={toggleCli}
                className="flex w-full items-center justify-between gap-3 border-b border-line px-3.5 py-2 text-left outline-none transition-colors hover:bg-panel-2/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
              >
                <span className="flex min-w-0 items-center gap-2 text-[12px] text-muted-foreground">
                  <span className="truncate font-medium text-ink">{t("auth.cli.continueTitle")}</span>
                  <span className="shrink-0 rounded-full bg-primary-wash px-2 py-px text-[10px] font-medium text-primary-ink">
                    {t("auth.cli.detectedBadge")}
                  </span>
                  <span className="hidden truncate text-[11px] @[480px]/workbench:inline">
                    {t("auth.cli.continueDescription")}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`shrink-0 text-[10px] text-faint transition-transform ${showCli ? "rotate-180" : ""}`}
                >
                  ▾
                </span>
              </button>
              {showCli ? (
                <div className="px-3.5 py-3">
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
          ) : (
            <section className="overflow-hidden rounded-sheet border border-line bg-code/60">
              <button
                type="button"
                aria-expanded={showCli}
                onClick={toggleCli}
                className="flex w-full items-center justify-between gap-3 px-3.5 py-2.5 text-left outline-none transition-colors hover:bg-panel-2/60 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/40"
              >
                <span className="min-w-0">
                  <span className="block text-[12px] font-medium text-ink">{t("auth.cli.continueTitle")}</span>
                  <span className="mt-0.5 block truncate text-[11px] text-muted-foreground">
                    {t("auth.cli.cardTitle")} · {t("auth.cli.description")}
                  </span>
                </span>
                <span
                  aria-hidden="true"
                  className={`shrink-0 text-[10px] text-faint transition-transform ${showCli ? "rotate-180" : ""}`}
                >
                  ▾
                </span>
              </button>
              {showCli ? (
                <div className="border-t border-line px-3.5 py-3">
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
          )}

          <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.footer")}</p>
        </div>
      </section>
    </div>
  );
}
