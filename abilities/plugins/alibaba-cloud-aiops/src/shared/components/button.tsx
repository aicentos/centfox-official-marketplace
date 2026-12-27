import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cx } from "../cn";
import { Spinner } from "./spinner";

type ButtonVariant = "primary" | "secondary" | "ghost";
type ButtonSize = "sm" | "md";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  children?: ReactNode;
}

const VARIANT_CLASS: Record<ButtonVariant, string> = {
  primary:
    "border border-brand-solid bg-brand-solid text-white hover:bg-brand-solid/90 disabled:border-border disabled:bg-muted disabled:text-muted-foreground",
  secondary:
    "border border-border bg-card text-foreground hover:bg-muted disabled:bg-muted/60 disabled:text-muted-foreground",
  ghost:
    "border border-transparent bg-transparent text-muted-foreground hover:bg-muted hover:text-foreground disabled:text-muted-foreground/60",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "h-7 gap-1.5 px-2.5 text-[11px]",
  md: "h-8 gap-1.5 px-3 text-[12px]",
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
        "inline-flex shrink-0 items-center justify-center rounded-lg font-medium outline-none transition-colors",
        "focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed",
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
