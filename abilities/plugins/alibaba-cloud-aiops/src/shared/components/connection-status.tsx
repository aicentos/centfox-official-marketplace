import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunConnection } from "../aliyun-runtime";
import { StatusPill, type StatusTone } from "./status-pill";

export interface ConnectionStatusPillProps {
  t: PluginTranslate;
  connection: AliyunConnection | null;
  checking: boolean;
}

export function connectionPillState(
  t: PluginTranslate,
  connection: AliyunConnection | null,
  checking: boolean,
): { tone: StatusTone; label: string; detail?: string } {
  if (checking) {
    return { tone: "loading", label: t("connection.checking") };
  }
  if (!connection) {
    return { tone: "error", label: t("connection.cliMissing") };
  }
  if (!connection.installed) {
    return { tone: "error", label: t("connection.cliMissing") };
  }
  if (!connection.configured) {
    return { tone: "warn", label: t("connection.notConfigured") };
  }
  const parts = [connection.profile ?? "default", connection.region ?? "—"];
  if (connection.version) parts.push(`v${connection.version}`);
  return { tone: "ok", label: t("connection.connected"), detail: parts.join(" · ") };
}

export function ConnectionStatusPill({ t, connection, checking }: ConnectionStatusPillProps) {
  const state = connectionPillState(t, connection, checking);
  return <StatusPill tone={state.tone} label={state.label} detail={state.detail} />;
}
