import type { ReactNode } from "react";

export interface PanelProps {
  children: ReactNode;
  className?: string;
}

export function Panel({ children, className = "" }: PanelProps) {
  return (
    <section className={`overflow-hidden rounded-sheet border border-line bg-panel ${className}`}>{children}</section>
  );
}
