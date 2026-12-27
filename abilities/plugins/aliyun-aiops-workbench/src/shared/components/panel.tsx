import type { CSSProperties, ReactNode } from "react";

export interface PanelProps {
  children: ReactNode;
  className?: string;
  style?: CSSProperties;
}

export function Panel({ children, className = "", style }: PanelProps) {
  return (
    <section style={style} className={`min-w-0 overflow-hidden rounded-sheet bg-panel ${className}`}>
      {children}
    </section>
  );
}
