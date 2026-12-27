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
  const aliveRef = useRef(true);
  const missing = runtime.missingPermissions();
  const blocked =
    missing.includes("agent.command.spawn") ||
    missing.includes("storage.read") ||
    missing.includes("storage.write") ||
    missing.includes("shell.openExternal");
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
    <div className="@container/workbench acw-root flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-background text-foreground [--acw-brand-strong:#b33c00] dark:[--acw-brand-strong:#ffb27a]">
      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto flex w-full max-w-[720px] flex-col gap-4 px-4 py-6 @[640px]/workbench:py-8">
          <header className="flex items-start gap-3">
            <BrandMark iconUrl={iconUrl} size="lg" />
            <div className="min-w-0">
              <p className="text-[11px] font-medium uppercase tracking-wide text-brand-strong">
                {t("auth.eyebrow")}
              </p>
              <h1 className="mt-0.5 text-[18px] font-semibold leading-6 text-foreground">{t("plugin.name")}</h1>
              <p className="mt-1 text-[12px] leading-5 text-muted-foreground">{t("auth.subtitle")}</p>
            </div>
          </header>

          {missing.length > 0 ? (
            <div
              role="alert"
              className="rounded-xl border border-brand/35 bg-brand-soft px-3.5 py-3 text-[12px] text-foreground"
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
            blocked={blocked}
            onLoggedIn={onLoggedIn}
          />

          <section className="rounded-xl border border-border bg-card p-3.5 @[640px]/workbench:p-4">
            <div className="mb-3 min-w-0">
              <h2 className="text-[13px] font-semibold leading-5 text-foreground">{t("auth.cli.cardTitle")}</h2>
              <p className="mt-0.5 text-[11px] leading-4 text-muted-foreground">{t("auth.cli.description")}</p>
            </div>
            {cliError ? (
              <div className="mb-3">
                <ErrorNotice error={cliError} t={t} onDismiss={() => setCliError(null)} />
              </div>
            ) : null}
            <CliProfileForm
              t={t}
              connection={connection}
              submitting={cliSubmitting}
              blocked={blocked}
              onSubmit={handleCliLogin}
            />
          </section>

          <p className="text-[11px] leading-4 text-muted-foreground">{t("auth.footer")}</p>
        </div>
      </div>
    </div>
  );
}
