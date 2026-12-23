import type { ButtonHTMLAttributes } from "react";

type ButtonVariant = "primary" | "secondary" | "ghost" | "bare" | "selector" | "aiSelector";
type ButtonSize = "compact" | "sm" | "md" | "icon" | "iconMd" | "iconLg" | "circle" | "pill" | "auto";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
	variant?: ButtonVariant;
	size?: ButtonSize;
}

const BASE =
	"inline-flex shrink-0 items-center justify-center gap-1.5 whitespace-nowrap font-semibold leading-none outline-none transition-colors focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-primary disabled:cursor-not-allowed disabled:opacity-40";

const VARIANTS: Record<ButtonVariant, string> = {
	primary: "bg-primary text-primary-foreground hover:bg-primary-hover",
	secondary: "bg-panel-2 text-ink hover:bg-panel-3",
	ghost: "bg-transparent text-muted hover:bg-panel-2 hover:text-ink",
	bare: "bg-transparent text-ink",
	selector:
		"bg-transparent text-muted hover:bg-panel-2 hover:text-ink aria-pressed:bg-panel-2 aria-pressed:text-ink",
	aiSelector:
		"bg-transparent text-muted hover:bg-panel-2 hover:text-ink aria-pressed:bg-ai aria-pressed:text-ai-foreground",
};

const SIZES: Record<ButtonSize, string> = {
	compact: "h-7 rounded-control px-2 text-[12px]",
	sm: "h-8 rounded-control px-3 text-[12px]",
	md: "h-9 rounded-control px-3.5 text-[12.5px]",
	icon: "size-7 rounded-control p-0 text-[12px]",
	iconMd: "size-8 rounded-control p-0 text-[12px]",
	iconLg: "size-9 rounded-control p-0 text-[12px]",
	circle: "size-7 rounded-full p-0 text-[12px]",
	pill: "h-7 rounded-full px-2.5 text-[11px]",
	auto: "text-[12px]",
};

export function Button({
	variant = "secondary",
	size = "sm",
	type = "button",
	className = "",
	...rest
}: ButtonProps) {
	return (
		<button
			type={type}
			className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`.trim()}
			{...rest}
		/>
	);
}
