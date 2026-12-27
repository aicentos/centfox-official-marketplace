import { cx } from "../cn";

export interface ResultSummaryItem {
  label: string;
  value: string;
  mono?: boolean;
}

export interface ResultSummaryProps {
  items: ResultSummaryItem[];
}

export function ResultSummary({ items }: ResultSummaryProps) {
  if (items.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {items.map((item) => (
        <div
          key={item.label}
          className="inline-flex min-w-0 items-baseline gap-1.5 rounded-lg border border-border bg-card px-2.5 py-1"
        >
          <span className="text-[11px] text-muted-foreground">{item.label}</span>
          <span className={cx("text-[12px] font-medium tabular-nums text-foreground", item.mono && "font-mono text-[11px]")}>
            {item.value}
          </span>
        </div>
      ))}
    </div>
  );
}
