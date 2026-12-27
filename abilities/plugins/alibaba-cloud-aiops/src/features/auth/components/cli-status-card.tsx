import { useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import { ALIYUN_CLI_DOCS_URL, ALIYUN_INSTALL_COMMAND } from "../../../domain/constants";
import { cliSupportsOAuth, type AliyunConnection } from "../../../shared/aliyun-runtime";
import { Button } from "../../../shared/components/button";
import { Spinner } from "../../../shared/components/spinner";

export interface CliStatusCardProps {
  t: PluginTranslate;
  connection: AliyunConnection | null;
  checking: boolean;
  onRefresh: () => void;
}

export function CliStatusCard({ t, connection, checking, onRefresh }: CliStatusCardProps) {
  const [copied, setCopied] = useState(false);
  const installed = Boolean(connection?.installed);
  const version = connection?.version ?? null;
  const supported = installed && cliSupportsOAuth(version);
  const probing = checking && !connection;

  async function handleCopy() {
    try {
      if (typeof navigator !== "undefined" && navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(ALIYUN_INSTALL_COMMAND);
        setCopied(true);
        window.setTimeout(() => setCopied(false), 2000);
      }
    } catch {
      setCopied(false);
    }
  }

  return (
    <section className="rounded-xl border border-border bg-card p-3.5" aria-label={t("cli.status.title")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <span
            aria-hidden="true"
            className={`h-2 w-2 shrink-0 rounded-full ${
              probing ? "animate-pulse bg-muted-foreground" : supported ? "bg-brand" : "bg-destructive"
            }`}
          />
          <h2 className="truncate text-[12px] font-semibold text-foreground">{t("cli.status.title")}</h2>
          {probing ? (
            <span className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <Spinner className="h-3 w-3" />
              {t("connection.checking")}
            </span>
          ) : !installed ? (
            <span className="truncate text-[11px] text-destructive">{t("connection.cliMissing")}</span>
          ) : supported ? (
            <span className="truncate text-[11px] text-muted-foreground">
              {t("cli.status.detected", { version: version ?? "—" })}
            </span>
          ) : (
            <span className="truncate text-[11px] text-destructive">
              {t("cli.status.unsupported", { version: version ?? "—" })}
            </span>
          )}
        </div>
        <Button variant="ghost" size="sm" loading={checking} onClick={onRefresh}>
          {t("cli.status.recheck")}
        </Button>
      </div>

      {probing ? null : supported ? (
        <div className="mt-2 flex flex-col gap-1">
          <p className="text-[11px] leading-4 text-muted-foreground">{t("cli.status.ready")}</p>
          <p className="text-[11px] leading-4 text-muted-foreground">
            {t("cli.status.profileCount", { count: connection?.profiles.length ?? 0 })}
          </p>
        </div>
      ) : (
        <div className="mt-2.5 flex flex-col gap-2 border-t border-border pt-2.5">
          <p className="text-[12px] font-medium text-foreground">
            {installed ? t("cli.upgrade.title") : t("cli.install.title")}
          </p>
          <p className="text-[11px] leading-4 text-muted-foreground">
            {installed ? t("cli.upgrade.body", { version: version ?? "—" }) : t("cli.install.body")}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="min-w-0 flex-1 break-all rounded-lg border border-border bg-background px-2.5 py-1.5 font-mono text-[11px] leading-4 text-foreground">
              {ALIYUN_INSTALL_COMMAND}
            </code>
            <Button variant="secondary" size="sm" onClick={() => void handleCopy()}>
              {copied ? t("cli.install.copied") : t("cli.install.copy")}
            </Button>
          </div>
          <p className="text-[11px] leading-4 text-muted-foreground">
            {t("cli.install.docsHint")}{" "}
            <span className="font-mono text-foreground">{ALIYUN_CLI_DOCS_URL}</span>
          </p>
          {connection?.error ? (
            <p className="break-words text-[11px] leading-4 text-muted-foreground">{connection.error.message}</p>
          ) : null}
        </div>
      )}
    </section>
  );
}
