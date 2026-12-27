import type { ReactNode } from "react";

export interface EmptyStateProps {
  title: string;
  description?: ReactNode;
  compact?: boolean;
}

export function EmptyState({ title, description, compact = false }: EmptyStateProps) {
  return (
    <div
      className={`flex flex-col items-center justify-center gap-1 rounded-xl border border-dashed border-border bg-muted/20 px-4 text-center ${
        compact ? "py-4" : "py-7"
      }`}
    >
      <p className="text-[12px] font-medium text-foreground">{title}</p>
      {description ? <p className="max-w-[320px] text-[11px] leading-4 text-muted-foreground">{description}</p> : null}
    </div>
  );
}
