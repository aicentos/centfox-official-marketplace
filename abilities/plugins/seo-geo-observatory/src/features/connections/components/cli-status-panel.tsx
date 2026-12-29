import { useTranslation } from "@astravia-org/plugin-sdk";
import { SettingRow, SettingSection } from "@astravia-org/theme-ui/plugin-ui";
import { Button } from "@astravia-org/ui";
import type { CliToolStatus } from "../../../domain/observatory-types";
import { StatusDot } from "../../../shared/components/status-dot";

export interface CliStatusPanelProps {
  statuses: CliToolStatus[];
  busy: boolean;
  onRescan: () => void;
}

const CLI_ROLES: Record<CliToolStatus["command"], string> = {
  lighthouse: "Local Chrome Lighthouse audits (install manually with npm install -g lighthouse)",
  gcloud: "Reuse local Google Cloud ADC token for GSC (install manually with the Google Cloud SDK)",
  curl: "Sends text/plain payloads to Baidu Normal Push API (system curl)",
};

const CLI_ORDER: CliToolStatus["command"][] = ["lighthouse", "gcloud", "curl"];

function statusLabel(item: CliToolStatus, t: (key: string) => string): string {
  if (item.available) return t("connections.cliReady");
  if (item.reason === "not-installed") return t("connections.cliMissing");
  if (item.reason === "disabled") return t("connections.cliDisabled");
  if (item.reason === "error") return t("connections.cliFailed");
  return item.checkedAt ? t("connections.cliMissing") : "—";
}

export function CliStatusPanel({ statuses, busy, onRescan }: CliStatusPanelProps) {
  const { t } = useTranslation();
  const byCommand = new Map(statuses.map((s) => [s.command, s]));
  const displayList: CliToolStatus[] = CLI_ORDER.map(
    (command) => byCommand.get(command) ?? { command, available: false, checkedAt: "" },
  );

  return (
    <SettingSection
      section={{ id: "local-cli" }}
      title={
        <div className="flex items-center justify-between gap-2">
          <span>{t("connections.cliTitle")}</span>
          <Button type="button" variant="ghost" size="xs" disabled={busy} onClick={onRescan}>
            {busy ? t("connections.scanning") : t("connections.probeCli")}
          </Button>
        </div>
      }
      description={t("connections.cliDesc")}
    >
      {displayList.map((item, idx) => {
        const detail =
          item.available
            ? (item.version ?? CLI_ROLES[item.command])
            : item.reason === "not-installed"
              ? `${t("connections.cliMissing")} — ${t("connections.cliInstallHint")}`
              : (item.detail ?? CLI_ROLES[item.command]);
        return (
          <SettingRow
            key={item.command}
            title={item.command}
            description={detail}
            border={idx < displayList.length - 1}
          >
            <div className="flex items-center gap-2">
              <StatusDot label={statusLabel(item, t)} tone={item.available ? "success" : "neutral"} />
            </div>
          </SettingRow>
        );
      })}
    </SettingSection>
  );
}
