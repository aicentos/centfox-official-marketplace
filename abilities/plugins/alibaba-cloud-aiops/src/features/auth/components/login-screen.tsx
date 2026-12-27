import { useEffect, useRef, useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type {
  AliyunCliLoginInput,
  AliyunCommandError,
  AliyunRuntime,
  AliyunSessionInfo,
  PluginNotify,
} from "../../../shared/aliyun-runtime";
import { BrandMark } from "../../../shared/components/brand-mark";
import { Button } from "../../../shared/components/button";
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
  const aliveRef = useRef(true);
  const missing = runtime.missingPermissions();
  const normalizedLocale: "en" | "zh" = locale.toLowerCase().startsWith("zh") ? "zh" : "en";

  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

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

  return (
    <div className="@container/workbench acw-root relative flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-background text-foreground [--acw-brand-strong:#b33c00] dark:[--acw-brand-strong:#ffb27a]">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-64 bg-[radial-gradient(ellipse_at_top,color-mix(in_oklab,#ff6a00_18%,transparent),transparent_70%)]"
      />
      <div className="relative min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex min-h-full w-full max-w-[520px] flex-col justify-center gap-5 px-5 py-8 @[640px]/workbench:py-10">
          <header className="flex flex-col gap-2.5">
            <div className="flex items-center gap-3">
              <BrandMark iconUrl={iconUrl} size="lg" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-strong">
                  {t("auth.eyebrow")}
                </p>
                <h1 className="mt-0.5 text-[21px] font-semibold leading-7 tracking-tight text-foreground">
                  {t("plugin.name")}
                </h1>
              </div>
            </div>
            <p className="max-w-[460px] text-[13px] leading-6 text-muted-foreground">{t("auth.subtitle")}</p>
          </header>

          {missing.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-3.5 py-3 text-[12px] text-foreground"
            >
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

          <section className="rounded-xl border border-border/80 bg-card/70">
            <button
              type="button"
              aria-expanded={showCli}
              onClick={() => setShowCli((value) => !value)}
              className="flex w-full items-center justify-between gap-3 rounded-xl px-4 py-3 text-left outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring/50"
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
              <div className="border-t border-border/80 px-4 pb-4 pt-3">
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

          <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.footer")}</p>
        </div>
      </div>
    </div>
  );
}
