import type { ButtonHTMLAttributes, ReactElement } from "react";
import { Icon, type IconName } from "./icons";

type Variant = "primary" | "secondary" | "ghost" | "soft" | "dark";

export function Button({
  variant = "secondary",
  icon,
  busy = false,
  size = "sm",
  className = "",
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; icon?: IconName; busy?: boolean; size?: "sm" | "md" | "icon" }): ReactElement {
  const base =
    "vt-btn inline-flex items-center justify-center gap-1.5 rounded-xl border text-[12.5px] font-bold whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#2f55ff]/40";
  const styles: Record<Variant, string> = {
    primary: "vt-btn-primary border-transparent text-white",
    secondary: "vt-btn-secondary border-border text-foreground",
    ghost: "vt-btn-ghost border-transparent text-muted-foreground",
    soft: "vt-btn-soft border-transparent text-[#2f55ff]",
    dark: "vt-btn-dark border-transparent",
  };
  const sizing = size === "md" ? "h-10 px-4 text-[13.5px]" : size === "icon" ? "size-8 p-0" : "h-8 px-3";
  return (
    <button type="button" {...props} disabled={props.disabled || busy} className={`${base} ${sizing} ${styles[variant]} ${className}`}>
      {busy ? <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : icon ? <Icon name={icon} className="size-3.5" /> : null}
      {children}
    </button>
  );
}
