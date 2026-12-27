import { cx } from "../cn";

export interface BrandMarkProps {
  iconUrl?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASS = {
  sm: "h-7 w-7 text-[10px]",
  md: "h-9 w-9 text-[11px]",
  lg: "h-11 w-11 text-[13px]",
} as const;

export function BrandMark({ iconUrl, size = "md", className }: BrandMarkProps) {
  const sizeClass = SIZE_CLASS[size];
  if (iconUrl) {
    return (
      <img
        src={iconUrl}
        alt=""
        aria-hidden="true"
        className={cx(sizeClass, "shrink-0 rounded-lg border border-border bg-card object-contain p-0.5", className)}
      />
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cx(
        sizeClass,
        "flex shrink-0 items-center justify-center rounded-lg border border-brand/25 bg-brand-soft font-mono font-semibold tracking-tight text-brand-strong",
        className,
      )}
    >
      AC
    </span>
  );
}
