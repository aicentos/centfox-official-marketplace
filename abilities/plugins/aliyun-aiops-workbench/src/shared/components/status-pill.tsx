import { cx } from "../cn";

export type StatusTone = "ok" | "warn" | "error" | "loading";

export interface StatusPillProps {
  tone: StatusTone;
  label: string;
  detail?: string;
}

const DOT_CLASS: Record<StatusTone, string> = {
  ok: "bg-success",
  warn: "bg-warning",
  error: "bg-danger",
  loading: "bg-muted-foreground animate-pulse",
};

export function StatusPill({ tone, label, detail }: StatusPillProps) {
  return (
    <span className="inline-flex max-w-full min-w-0 items-center gap-1.5 rounded-full border border-line bg-panel-2 px-2.5 py-1 text-[11px] leading-4 text-muted-foreground">
      <span aria-hidden="true" className={cx("h-1.5 w-1.5 shrink-0 rounded-full", DOT_CLASS[tone])} />
      <span className="shrink-0">{label}</span>
      {detail ? (
        <>
          <span aria-hidden="true" className="text-faint">
            ·
          </span>
          <span className="truncate font-medium text-ink" title={detail}>
            {detail}
          </span>
        </>
      ) : null}
    </span>
  );
}
