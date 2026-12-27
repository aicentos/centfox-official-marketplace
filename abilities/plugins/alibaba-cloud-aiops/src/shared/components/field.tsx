import type { ReactNode } from "react";
import { cx } from "../cn";

export const controlClass =
  "h-9 w-full rounded-lg border border-border bg-background px-3 text-[13px] text-foreground shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-foreground/30 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:bg-muted/40 disabled:opacity-60";

export const selectClass = cx(controlClass, "cursor-pointer pr-8");

export const textareaClass =
  "min-h-[120px] w-full resize-y rounded-lg border border-border bg-background px-3 py-2.5 font-mono text-[12px] leading-relaxed text-foreground shadow-[0_1px_0_rgba(255,255,255,0.03)_inset] outline-none transition-colors placeholder:text-muted-foreground/60 hover:border-foreground/30 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/25 disabled:cursor-not-allowed disabled:bg-muted/40 disabled:opacity-60";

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
      <label htmlFor={htmlFor} className="text-[12px] font-medium text-foreground/80">
        {label}
      </label>
      {children}
      {error ? (
        <p className="text-[11px] leading-4 text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-[11px] leading-4 text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  );
}
