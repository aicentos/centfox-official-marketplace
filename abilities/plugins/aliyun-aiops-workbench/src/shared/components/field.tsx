import type { ReactNode } from "react";
import { cx } from "../cn";

export const controlClass =
  "h-9 w-full rounded-control border border-line-strong bg-code-2 px-3 text-[13px] text-ink outline-none transition-colors placeholder:text-faint hover:border-line-strong focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:bg-panel-2/60 disabled:opacity-60";

export const selectClass = cx(controlClass, "cursor-pointer pr-8");

export const textareaClass =
  "min-h-[120px] w-full resize-y rounded-control border border-line-strong bg-code-2 px-3 py-2.5 font-mono text-[12px] leading-relaxed text-ink outline-none transition-colors placeholder:text-faint focus-visible:border-primary focus-visible:ring-2 focus-visible:ring-primary/25 disabled:cursor-not-allowed disabled:bg-panel-2/60 disabled:opacity-60";

export interface FieldProps {
  label: string;
  htmlFor: string;
  hint?: ReactNode;
  error?: ReactNode;
  className?: string;
  children: ReactNode;
}

export function Field({ label, htmlFor, hint, error, className, children }: FieldProps) {
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[12px] font-medium text-muted-foreground">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] leading-4 text-danger" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
