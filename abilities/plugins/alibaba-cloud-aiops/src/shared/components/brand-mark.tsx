import { cx } from "../cn";

export interface BrandMarkProps {
  iconUrl?: string;
  size?: "sm" | "md" | "lg";
  className?: string;
}

const SIZE_CLASS = {
  sm: "h-8 w-8 text-[10px] rounded-lg",
  md: "h-9 w-9 text-[11px] rounded-xl",
  lg: "h-12 w-12 text-[13px] rounded-2xl",
} as const;

export function BrandMark({ iconUrl, size = "md", className }: BrandMarkProps) {
  const sizeClass = SIZE_CLASS[size];
  if (iconUrl) {
    return (
      <span
        className={cx(
          sizeClass,
          "flex shrink-0 items-center justify-center overflow-hidden border border-border bg-card shadow-sm",
          className,
        )}
      >
        <img src={iconUrl} alt="" aria-hidden="true" className="h-full w-full object-contain p-1" draggable={false} />
      </span>
    );
  }
  return (
    <span
      aria-hidden="true"
      className={cx(
        sizeClass,
        "flex shrink-0 items-center justify-center bg-[#ff6a00] font-semibold tracking-tight text-[#120b05] shadow-sm",
        className,
      )}
    >
      AC
    </span>
  );
}
