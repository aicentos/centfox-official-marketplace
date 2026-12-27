import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunConnection } from "../aliyun-runtime";

export interface ConnectionNoticeProps {
  t: PluginTranslate;
  connection: AliyunConnection;
}

export function ConnectionNotice({ t, connection }: ConnectionNoticeProps) {
  if (connection.installed && connection.configured) return null;
  const missingCli = !connection.installed;
  const steps = missingCli
    ? [t("connection.stepInstall"), t("connection.stepConfigure"), t("connection.stepRefresh")]
    : [t("connection.stepConfigure"), t("connection.stepRefresh")];
  return (
    <div className="mb-4 rounded-xl border border-brand/30 bg-brand-soft px-3.5 py-3 text-[12px]">
      <p className="font-medium text-foreground">{missingCli ? t("connection.cliMissingTitle") : t("connection.notConfiguredTitle")}</p>
      <p className="mt-1 text-[11px] leading-4 text-muted-foreground">
        {missingCli ? t("connection.cliMissingBody") : t("connection.notConfiguredBody")}
      </p>
      <ol className="mt-2 list-decimal space-y-1 pl-4 text-[11px] leading-4 text-foreground">
        {steps.map((step) => (
          <li key={step}>{step}</li>
        ))}
      </ol>
      <p className="mt-2 font-mono text-[11px] text-brand-strong">aliyun configure</p>
      {connection.error ? (
        <p className="mt-2 break-words text-[11px] leading-4 text-muted-foreground">{connection.error.message}</p>
      ) : null}
    </div>
  );
}
