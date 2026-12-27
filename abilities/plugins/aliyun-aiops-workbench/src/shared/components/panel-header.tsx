import type { ReactNode } from "react";

export interface PanelHeaderProps {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PanelHeader({ title, meta, actions, className = "" }: PanelHeaderProps) {
  return (
    <div className={`flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line px-4 ${className}`}>
      <div className="flex min-w-0 items-baseline gap-2.5">
        <h2 className="shrink-0 text-[14px] font-semibold text-ink">{title}</h2>
        {meta ? <span className="truncate text-[12px] text-muted-foreground">{meta}</span> : null}
      </div>
      {actions ? <div className="flex shrink-0 items-center gap-2">{actions}</div> : null}
    </div>
  );
}
