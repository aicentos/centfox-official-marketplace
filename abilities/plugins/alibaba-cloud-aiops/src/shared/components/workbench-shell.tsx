import type { ReactNode } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunConnection } from "../aliyun-runtime";
import { Button } from "./button";
import { ConnectionNotice } from "./connection-notice";
import { ConnectionStatusPill } from "./connection-status";

export interface WorkbenchShellProps {
  t: PluginTranslate;
  iconLabel: string;
  title: string;
  subtitle: string;
  connection: AliyunConnection | null;
  checking: boolean;
  onRefreshConnection: () => void;
  children: ReactNode;
}

export function WorkbenchShell({
  t,
  iconLabel,
  title,
  subtitle,
  connection,
  checking,
  onRefreshConnection,
  children,
}: WorkbenchShellProps) {
  return (
    <div className="@container/workbench acw-root relative flex h-full min-h-0 min-w-[260px] flex-col overflow-hidden bg-background text-foreground [--acw-brand-strong:#b33c00] dark:[--acw-brand-strong:#ffb27a]">
      <header className="shrink-0 border-b border-border bg-card/60 px-4 py-3">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2.5">
            <span
              aria-hidden="true"
              className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand-soft font-mono text-[10px] font-semibold tracking-tight text-brand-strong"
            >
              {iconLabel}
            </span>
            <div className="min-w-0">
              <h2 className="truncate text-[16px] font-semibold leading-5 text-foreground">{title}</h2>
              <p className="mt-0.5 text-[12px] leading-4 text-muted-foreground">{subtitle}</p>
            </div>
          </div>
          <Button
            variant="ghost"
            size="sm"
            loading={checking}
            onClick={onRefreshConnection}
            aria-label={t("connection.refresh")}
            title={t("connection.refresh")}
            className="shrink-0"
          >
            <span>{t("connection.refresh")}</span>
          </Button>
        </div>
        <div className="mt-2.5 flex flex-wrap items-center gap-2">
          <ConnectionStatusPill t={t} connection={connection} checking={checking} />
        </div>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-4">
        {connection && !checking ? <ConnectionNotice t={t} connection={connection} /> : null}
        {children}
      </div>
    </div>
  );
}
