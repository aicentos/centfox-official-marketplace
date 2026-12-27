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
import { Spinner } from "../../../shared/components/spinner";
import { useWorkbenchError } from "../../../shared/hooks/use-workbench-error";
import type { ProductWorkbenchProps } from "../../../shared/workbench-props";

function policyColumns(t: ProductWorkbenchProps["t"]): DataTableColumn<RamPolicy>[] {
  return [
    { key: "policyName", header: t("ram.column.policy"), mono: true, render: (row) => <span className="font-medium text-foreground">{row.policyName}</span> },
    { key: "policyType", header: t("ram.column.type") },
    { key: "defaultVersion", header: t("ram.column.version"), mono: true },
    { key: "description", header: t("ram.column.description") },
  ];
}

export function RamWorkbench({ runtime, notify, t, session, ai }: ProductWorkbenchProps) {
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
    { label: t("ram.profile.account"), value: session?.accountId ?? "—", mono: true },
    { label: t("ram.profile.identityType"), value: session?.identityType ?? "—", mono: true },
  ];

  return (
    <div className="@container/workbench flex flex-col gap-4">
      <div className="flex flex-col gap-4">
        {error ? <ErrorNotice error={error} t={t} onDismiss={clear} /> : null}

        <AiAssistBar
          t={t}
          ai={ai}
          compact
          testId="ram-ai-bar"
          heading={t("ram.ai.heading")}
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

        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="min-w-0">
            <h3 className="text-[12px] font-semibold text-foreground">{t("ram.profile.title")}</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t("ram.profile.subtitle")}</p>
          </div>
          <KeyValueGrid items={profileItems} />
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <h3 className="text-[12px] font-semibold text-foreground">{t("ram.identity.title")}</h3>
              <p className="mt-0.5 text-[11px] text-muted-foreground">{t("ram.identity.subtitle")}</p>
            </div>
            <Button variant="primary" loading={identityLoading} disabled={!ready} onClick={() => void handleIdentity()}>
              {t("ram.identity.action")}
            </Button>
          </div>
          {identityLoading && !identity ? (
            <div className="flex items-center gap-2 text-[12px] text-muted-foreground">
              <Spinner />
              <span>{t("ram.identity.loading")}</span>
            </div>
          ) : identity ? (
            <KeyValueGrid items={identityItems} />
          ) : (
            <EmptyState title={t("ram.identity.idleTitle")} description={t("ram.identity.idleBody")} compact />
          )}
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="min-w-0">
            <h3 className="text-[12px] font-semibold text-foreground">{t("ram.decode.title")}</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t("ram.decode.subtitle")}</p>
          </div>
          <Field label={t("ram.decode.label")} htmlFor="acw-ram-encoded" hint={t("ram.decode.hint")}>
            <textarea
              id="acw-ram-encoded"
              value={encoded}
              onChange={(event) => setEncoded(event.target.value)}
              placeholder={t("ram.decode.placeholder")}
              spellCheck={false}
              rows={4}
              disabled={false}
              className={textareaClass}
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
        </section>

        <section className="flex flex-col gap-3 rounded-xl border border-border bg-card p-4">
          <div className="min-w-0">
            <h3 className="text-[12px] font-semibold text-foreground">{t("ram.policies.title")}</h3>
            <p className="mt-0.5 text-[11px] text-muted-foreground">{t("ram.policies.subtitle")}</p>
          </div>
          <div className="flex flex-wrap items-end gap-2">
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
                className={controlClass}
              />
            </Field>
            <Button
              variant="secondary"
              loading={policiesLoading}
              disabled={!ready || !userName.trim()}
              onClick={() => void handlePolicies()}
            >
              {t("ram.policies.action")}
            </Button>
          </div>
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
              />
            ) : (
              <EmptyState title={t("ram.policies.empty")} description={t("ram.policies.emptyBody")} compact />
            )
          ) : (
            <EmptyState title={t("ram.policies.idleTitle")} description={t("ram.policies.idleBody")} compact />
          )}
        </section>
      </div>
    </div>
  );
}
