import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../cn";
import { Spinner } from "./spinner";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md" | "lg";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    "border border-transparent bg-brand-solid text-[#120b05] font-semibold shadow-[0_1px_0_rgba(255,255,255,0.18)_inset,0_6px_16px_-10px_rgba(255,106,0,0.8)] hover:bg-[#ff8124] active:bg-[#e85f00] disabled:border-border disabled:bg-muted disabled:text-muted-foreground disabled:shadow-none",
  secondary:
    "border border-border bg-secondary text-secondary-foreground hover:border-foreground/25 hover:bg-accent active:bg-muted disabled:bg-muted/50 disabled:text-muted-foreground",
  ghost:
    "border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground disabled:text-muted-foreground/40",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "h-7 gap-1.5 px-2.5 text-[11px]",
  md: "h-8 gap-1.5 px-3 text-[12px]",
  lg: "h-10 gap-2 px-4 text-[13px]",
};

export function Button({
  variant = "secondary",
  size = "md",
  loading = false,
  disabled,
  className,
  children,
  type = "button",
  ...rest
}: ButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx(
        "inline-flex shrink-0 items-center justify-center rounded-lg font-medium outline-none transition-colors motion-reduce:transition-none",
        "focus-visible:ring-2 focus-visible:ring-ring/50 focus-visible:ring-offset-1 focus-visible:ring-offset-background disabled:cursor-not-allowed",
        VARIANT_CLASS[variant],
        SIZE_CLASS[size],
        className,
      )}
      {...rest}
    >
      {loading ? <Spinner /> : null}
      {children}
    </button>
  );
}
