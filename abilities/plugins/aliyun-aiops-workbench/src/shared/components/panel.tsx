import type { ReactNode } from "react";

export interface PanelProps {
  children: ReactNode;
  className?: string;
}

export function Panel({ children, className = "" }: PanelProps) {
  return (
    <section className={`min-w-0 overflow-hidden rounded-sheet bg-panel ${className}`}>{children}</section>
  );
}
