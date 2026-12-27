import { useState } from "react";
import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AiAssist } from "../../../shared/ai-assist";
import type { AliyunSessionInfo } from "../../../shared/aliyun-runtime";
import { AiAssistBar } from "../../../shared/components/ai-assist-bar";
import { Button } from "../../../shared/components/button";
import { textareaClass } from "../../../shared/components/field";

export interface AiCollabPageProps {
  t: PluginTranslate;
  session: AliyunSessionInfo;
  ai?: AiAssist;
}

export function AiCollabPage({ t, session, ai }: AiCollabPageProps) {
  const [task, setTask] = useState("");
  const context = {
    profile: session.profile,
    region: session.region,
    account: session.accountId ?? "—",
    identity: session.identityType ?? "—",
  };

  const suggestions = [
    { id: "dms", title: t("ai.collab.dms.title"), prompt: t("ai.collab.dms.prompt", context) },
    { id: "ecs", title: t("ai.collab.ecs.title"), prompt: t("ai.collab.ecs.prompt", context) },
    { id: "oss", title: t("ai.collab.oss.title"), prompt: t("ai.collab.oss.prompt", context) },
    { id: "rds", title: t("ai.collab.rds.title"), prompt: t("ai.collab.rds.prompt", context) },
    { id: "sls", title: t("ai.collab.sls.title"), prompt: t("ai.collab.sls.prompt", context) },
    { id: "ram", title: t("ai.collab.ram.title"), prompt: t("ai.collab.ram.prompt", context) },
  ];

  return (
    <div className="@container/workbench mx-auto flex w-full max-w-[1120px] flex-col gap-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-[18px] font-semibold leading-6 tracking-tight text-foreground">{t("workspace.ai.title")}</h2>
          <p className="mt-1 max-w-[680px] text-[12px] leading-5 text-muted-foreground">{t("workspace.ai.subtitle")}</p>
        </div>
        <span className="rounded-full border border-emerald-400/30 bg-emerald-400/10 px-2.5 py-1 text-[11px] font-medium text-emerald-300">
          {t("ai.collab.context.boundaryValue")}
        </span>
      </div>

      <div className="grid grid-cols-1 gap-4 @[860px]/workbench:grid-cols-[minmax(0,1fr)_280px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="rounded-2xl border border-border bg-card p-4">
            <label htmlFor="acw-ai-task" className="text-[12px] font-medium text-foreground">
              {t("ai.collab.composer.label")}
            </label>
            <textarea
              id="acw-ai-task"
              value={task}
              onChange={(event) => setTask(event.target.value)}
              placeholder={t("ai.collab.composer.placeholder")}
              className={`${textareaClass} mt-2 min-h-[104px]`}
            />
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-muted-foreground">
                <span className="rounded-full border border-border bg-background px-2 py-0.5 font-mono">{session.profile}</span>
                <span className="rounded-full border border-border bg-background px-2 py-0.5 font-mono">{session.region}</span>
                {session.accountId ? (
                  <span className="rounded-full border border-border bg-background px-2 py-0.5 font-mono">{session.accountId}</span>
                ) : null}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={!task.trim() || !ai}
                  onClick={() => ai?.insertText(task.trim())}
                >
                  {t("ai.action.insert")}
                </Button>
                <Button
                  variant="primary"
                  size="sm"
                  disabled={!task.trim() || !ai}
                  onClick={() => void ai?.sendPrompt(task.trim())}
                >
                  {t("ai.action.send")}
                </Button>
              </div>
            </div>
          </section>

          <AiAssistBar
            t={t}
            ai={ai}
            testId="ai-collab-suggestions"
            heading={t("ai.collab.heading")}
            description={t("ai.collab.description")}
            suggestions={suggestions}
          />
        </div>

        <aside className="flex min-w-0 flex-col gap-3 rounded-2xl border border-border bg-card p-4">
          <div>
            <h3 className="text-[12px] font-semibold text-foreground">{t("ai.collab.context.title")}</h3>
            <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{t("ai.collab.context.note")}</p>
          </div>
          <dl className="flex flex-col divide-y divide-border/70 text-[11px]">
            <ContextRow label={t("ai.collab.context.profile")} value={session.profile} mono />
            <ContextRow label={t("ai.collab.context.region")} value={session.region} mono />
            <ContextRow label={t("ai.collab.context.account")} value={session.accountId ?? "—"} mono />
            <ContextRow label={t("ai.collab.context.identity")} value={session.identityType ?? "—"} />
            <ContextRow label={t("ai.collab.context.boundary")} value={t("ai.collab.context.boundaryValue")} />
            <ContextRow label={t("ai.collab.context.skills")} value={t("ai.collab.context.skillsValue")} />
          </dl>
        </aside>
      </div>
    </div>
  );
}

function ContextRow({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 py-2">
      <dt className="shrink-0 text-muted-foreground">{label}</dt>
      <dd className={`min-w-0 break-all text-right text-foreground ${mono ? "font-mono" : ""}`}>{value}</dd>
    </div>
  );
}
