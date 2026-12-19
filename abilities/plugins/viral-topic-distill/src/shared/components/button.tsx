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
    "inline-flex items-center justify-center gap-1.5 rounded-lg border text-[12.5px] font-bold whitespace-nowrap transition-colors disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1638ff]/40";
  const styles: Record<Variant, string> = {
    primary: "border-[#1638ff] bg-[#1638ff] text-white hover:bg-[#0e2be6]",
    secondary: "border-border bg-card text-foreground hover:bg-muted/70",
    ghost: "border-transparent bg-transparent text-muted-foreground hover:bg-muted/70 hover:text-foreground",
    soft: "border-transparent bg-[#eef1ff] text-[#1638ff] hover:bg-[#dfe5ff] dark:bg-[#161d45] dark:text-[#8fa2ff]",
    dark: "border-foreground bg-foreground text-background hover:opacity-90",
  };
  const sizing = size === "md" ? "h-10 px-4 text-[13.5px]" : size === "icon" ? "size-7 p-0" : "h-7 px-2.5";
  return (
    <button type="button" data-variant={variant} {...props} disabled={props.disabled || busy} className={`${base} ${sizing} ${styles[variant]} ${className}`}>
      {busy ? <span className="size-3.5 animate-spin rounded-full border-2 border-current border-r-transparent" aria-hidden="true" /> : icon ? <Icon name={icon} className="size-3.5" /> : null}
      {children}
    </button>
  );
}
