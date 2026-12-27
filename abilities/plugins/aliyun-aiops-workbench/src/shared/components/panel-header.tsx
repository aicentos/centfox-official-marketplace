import type { ReactNode } from "react";

export interface PanelHeaderProps {
  title: ReactNode;
  meta?: ReactNode;
  actions?: ReactNode;
  className?: string;
}

export function PanelHeader({ title, meta, actions, className = "" }: PanelHeaderProps) {
  return (
    <div className={`flex min-h-12 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-2 ${className}`}>
      <div className="flex min-w-0 items-baseline gap-2.5">
        <h2 className="shrink-0 whitespace-nowrap text-[14px] font-semibold text-ink">{title}</h2>
        {meta ? <span className="min-w-0 truncate text-[12px] text-muted-foreground">{meta}</span> : null}
      </div>
      {actions ? <div className="flex min-w-0 flex-wrap items-center gap-2">{actions}</div> : null}
    </div>
  );
}
