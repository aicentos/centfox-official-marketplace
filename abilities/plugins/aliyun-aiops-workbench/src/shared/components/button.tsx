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
    "border border-transparent bg-solid text-solid-foreground font-semibold shadow-[0_0_0_1px_rgba(255,106,0,0.35),0_6px_18px_-8px_rgba(255,106,0,0.55)] hover:bg-primary-strong active:bg-[#e85f00] disabled:border-line disabled:bg-panel-2 disabled:text-faint disabled:shadow-none",
  secondary:
    "border border-line-strong bg-panel-2 text-ink hover:bg-panel-3 active:bg-panel-3 disabled:bg-panel-2/50 disabled:text-faint",
  ghost:
    "border border-transparent bg-transparent text-muted-foreground hover:bg-panel-2 hover:text-ink disabled:text-faint",
};

const SIZE_CLASS: Record<ButtonSize, string> = {
  sm: "h-7 gap-1.5 px-2.5 text-[11px]",
  md: "h-8 gap-1.5 px-3 text-[12px]",
  lg: "h-9 gap-2 px-4 text-[13px]",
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
        "inline-flex shrink-0 items-center justify-center whitespace-nowrap rounded-control font-medium outline-none transition-colors motion-reduce:transition-none",
        "focus-visible:ring-2 focus-visible:ring-primary/40 disabled:cursor-not-allowed",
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
