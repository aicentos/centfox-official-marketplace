import { useState } from "react";
import {
  buildDecodeDiagnosticMessageArgs,
  buildGetCallerIdentityArgs,
  buildListPoliciesForUserArgs,
  formatDecodedDiagnostic,
  parseCallerIdentity,
  parsePoliciesForUser,
  type RamIdentity,
  type RamPolicy,
} from "../../../domain/ram";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { DataTable, type DataTableColumn } from "../../../shared/components/data-table";
import { EmptyState } from "../../../shared/components/empty-state";
import { ErrorNotice } from "../../../shared/components/error-notice";
import { Field, controlClass, textareaClass } from "../../../shared/components/field";
import { JsonView } from "../../../shared/components/json-view";
import { KeyValueGrid } from "../../../shared/components/key-value-grid";
import { Panel } from "../../../shared/components/panel";
import { PanelHeader } from "../../../shared/components/panel-header";
import { Spinner } from "../../../shared/components/spinner";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function policyColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<RamPolicy>[] {
  return [
    { key: "policyName", header: t("ram.column.policy"), mono: true, render: (row) => <span className="font-medium text-ink">{row.policyName}</span> },
    { key: "policyType", header: t("ram.column.type") },
    { key: "defaultVersion", header: t("ram.column.version"), mono: true },
    { key: "description", header: t("ram.column.description") },
  ];
}

export function RamWorkbench({ runtime, notify, t, session, ai, width }: ProductWorkbenchProps) {
  const wide = (width ?? 0) >= 780;
  const ready = true;
  const { error, report, clear } = useWorkbenchError(notify, t);

  const [identity, setIdentity] = useState<RamIdentity | null>(null);
  const [identityLoading, setIdentityLoading] = useState(false);

  const [encoded, setEncoded] = useState("");
  const [decoded, setDecoded] = useState("");
  const [decoding, setDecoding] = useState(false);

  const [userName, setUserName] = useState("");
  const [policies, setPolicies] = useState<RamPolicy[] | null>(null);
  const [policiesLoading, setPoliciesLoading] = useState(false);

  async function handleIdentity() {
    if (!ready || identityLoading) return;
    clear();
    setIdentityLoading(true);
    const args = buildGetCallerIdentityArgs({ profile: session?.profile });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 20_000 });
    setIdentityLoading(false);
    if (!response.ok) {
      setIdentity(null);
      report(response.error, "ram.error.identity");
      return;
    }
    setIdentity(parseCallerIdentity(response.data));
  }

  async function handleDecode() {
    if (!ready || !encoded.trim() || decoding) return;
    clear();
    setDecoding(true);
    const args = buildDecodeDiagnosticMessageArgs({ encodedMessage: encoded.trim() });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 20_000 });
    setDecoding(false);
    if (!response.ok) {
      setDecoded("");
      report(response.error, "ram.error.decode");
      return;
    }
    setDecoded(formatDecodedDiagnostic(response.data));
  }

  async function handlePolicies() {
    if (!ready || !userName.trim() || policiesLoading) return;
    clear();
    setPoliciesLoading(true);
    const args = buildListPoliciesForUserArgs({ userName: userName.trim() });
    const response = await runtime.runJson<unknown>(args, { timeoutMs: 20_000 });
    setPoliciesLoading(false);
    if (!response.ok) {
      setPolicies(null);
      report(response.error, "ram.error.policies");
      return;
    }
    setPolicies(parsePoliciesForUser(response.data));
  }

  const identityItems = [
    { label: t("ram.identity.accountId"), value: identity?.accountId ?? "—", mono: true },
    { label: t("ram.identity.userId"), value: identity?.userId ?? "—", mono: true },
    { label: t("ram.identity.identityType"), value: identity?.identityType ?? "—" },
    { label: t("ram.identity.arn"), value: identity?.arn ?? "—", mono: true },
    { label: t("ram.identity.principalId"), value: identity?.principalId ?? "—", mono: true },
    { label: t("ram.identity.roleId"), value: identity?.roleId ?? "—", mono: true },
  ];

  const profileItems = [
    {
      label: t("ram.profile.mode"),
      value: session ? t(session.mode === "oauth" ? "workspace.mode.oauth" : "workspace.mode.cliProfile") : "—",
    },
    { label: t("ram.profile.current"), value: session?.profile ?? "—", mono: true },
    { label: t("ram.profile.region"), value: session?.region ?? "—", mono: true },
    {
      label: t("ram.profile.site"),
      value: session?.siteType ? t(session.siteType === "INTL" ? "workspace.site.INTL" : "workspace.site.CN") : "—",
    },
  ];

  return (
    <div className="@container/workbench flex min-h-0 flex-col gap-3">
      {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

      <div className="grid min-h-0 gap-3" style={{ gridTemplateColumns: wide ? "repeat(12, minmax(0, 1fr))" : "1fr" }}>
        <div style={{ gridColumn: wide ? "span 5" : undefined }} className="flex min-w-0 flex-col gap-3">
          <Panel className="shrink-0">
            <PanelHeader
              title={t("ram.profile.title")}
              meta={t("ram.profile.subtitle")}
              actions={
                <span className="inline-flex h-5 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-success-wash px-2 text-[10px] font-medium text-success">
                  <span className="h-1.5 w-1.5 rounded-full bg-success" />
                  {t("ram.profile.valid")}
                </span>
              }
            />
            <div className="px-4 pt-2">
              <KeyValueGrid items={profileItems} cols={2} />
            </div>
          </Panel>

          <Panel className="shrink-0">
            <PanelHeader
              title={t("ram.identity.title")}
              meta="STS GetCallerIdentity"
              actions={
                <Button variant="primary" size="sm" loading={identityLoading} disabled={!ready} onClick={() => void handleIdentity()}>
                  {t("ram.identity.action")}
                </Button>
              }
            />
            <div className="px-4 pt-2">
              {identityLoading && !identity ? (
                <div className="flex items-center gap-2 py-3 text-[12px] text-muted-foreground">
                  <Spinner />
                  <span>{t("ram.identity.loading")}</span>
                </div>
              ) : identity ? (
                <KeyValueGrid items={identityItems} cols={1} />
              ) : (
                <div className="py-3">
                  <EmptyState title={t("ram.identity.idleTitle")} description={t("ram.identity.idleBody")} compact />
                </div>
              )}
            </div>
            <p className="flex shrink-0 items-center gap-2 px-4 py-2.5 text-[11px] text-muted-foreground">
              {t("ram.identity.boundary")}
            </p>
          </Panel>

          <AiAssistBar
            t={t}
            ai={ai}
            compact
            testId="ram-ai-bar"
            heading={t("ram.ai.heading")}
            context={[session?.profile ?? "—", session?.region ?? "—", identity?.identityType ?? session?.identityType ?? "—"]}
            suggestions={[
              {
                id: "diagnose",
                title: t("ram.ai.diagnose.title"),
                prompt: t("ram.ai.diagnose.prompt", {
                  profile: session?.profile ?? "—",
                  region: session?.region ?? "—",
                  account: identity?.accountId ?? session?.accountId ?? "—",
                  identity: identity?.identityType ?? session?.identityType ?? "—",
                }),
              },
            ]}
          />
        </div>

        <div style={{ gridColumn: wide ? "span 7" : undefined }} className="flex min-w-0 flex-col gap-3">
          <Panel className="flex min-h-0 flex-1 flex-col">
            <PanelHeader
              title={t("ram.decode.title")}
              meta={t("ram.decode.subtitle")}
              actions={<span className="font-mono text-[11px] text-muted-foreground">DecodeDiagnosticMessage</span>}
            />
            <div className="flex flex-col gap-3 px-4 py-3.5">
              <Field label={t("ram.decode.label")} htmlFor="acw-ram-encoded" hint={t("ram.decode.hint")}>
                <textarea
                  id="acw-ram-encoded"
                  value={encoded}
                  onChange={(event) => setEncoded(event.target.value)}
                  placeholder={t("ram.decode.placeholder")}
                  spellCheck={false}
                  rows={4}
                  disabled={false}
                  className={`${textareaClass} min-h-[96px]`}
                />
              </Field>
              <div className="flex justify-end">
                <Button
                  variant="primary"
                  loading={decoding}
                  disabled={!ready || !encoded.trim()}
                  onClick={() => void handleDecode()}
                >
                  {t("ram.decode.action")}
                </Button>
              </div>
              {decoding ? (
                <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
                  <Spinner />
                  <span>{t("ram.decode.loading")}</span>
                </div>
              ) : decoded ? (
                <JsonView value={decoded} emptyLabel={t("ram.decode.empty")} maxHeightClass="max-h-[300px]" />
              ) : (
                <EmptyState title={t("ram.decode.idleTitle")} description={t("ram.decode.idleBody")} compact />
              )}
            </div>
          </Panel>

          <Panel className="shrink-0">
            <PanelHeader
              title={t("ram.policies.title")}
              meta={t("ram.policies.subtitle")}
              actions={<span className="font-mono text-[11px] text-muted-foreground">ListPoliciesForUser</span>}
            />
            <div className="flex flex-wrap items-end gap-2 px-4 py-3">
              <Field label={t("ram.policies.label")} htmlFor="acw-ram-user" className="min-w-[160px] flex-1">
                <input
                  id="acw-ram-user"
                  type="text"
                  value={userName}
                  onChange={(event) => setUserName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") void handlePolicies();
                  }}
                  placeholder={t("ram.policies.placeholder")}
                  autoComplete="off"
                  spellCheck={false}
                  disabled={false}
                  className={`${controlClass} h-9 font-mono text-[12px]`}
                />
              </Field>
              <Button
                variant="secondary"
                loading={policiesLoading}
                disabled={!ready || !userName.trim()}
                onClick={() => void handlePolicies()}
                className="h-9"
              >
                {t("ram.policies.action")}
              </Button>
            </div>
            <div className="p-3">
              {policiesLoading && !policies ? (
                <DataTable
                  columns={policyColumns(t)}
                  rows={[]}
                  rowKey={(row) => row.policyName}
                  loading
                  loadingLabel={t("ram.policies.loading")}
                />
              ) : policies ? (
                policies.length > 0 ? (
                  <DataTable
                    columns={policyColumns(t)}
                    rows={policies}
                    rowKey={(row) => `${row.policyName}-${row.policyType}`}
                    caption={t("ram.policies.title")}
                    loading={policiesLoading}
                    loadingLabel={t("ram.policies.loading")}
                    emptyLabel={t("ram.policies.empty")}
                    maxHeightClass="max-h-[300px]"
                  />
                ) : (
                  <EmptyState title={t("ram.policies.empty")} description={t("ram.policies.emptyBody")} compact />
                )
              ) : (
                <EmptyState title={t("ram.policies.idleTitle")} description={t("ram.policies.idleBody")} compact />
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
