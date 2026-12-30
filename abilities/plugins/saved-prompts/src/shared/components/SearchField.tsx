import { useTranslation } from "@astravia-org/plugin-sdk";
import { cn, INPUT_FILL_CLASS, Input } from "@astravia-org/ui";
import type { KeyboardEvent, ReactElement } from "react";

export function SearchField({
	className,
	value,
	onChange,
	autoFocus,
	role,
	ariaExpanded,
	ariaControls,
	ariaActiveDescendant,
	onKeyDown,
}: {
	readonly className?: string;
	readonly value: string;
	readonly onChange: (value: string) => void;
	readonly autoFocus?: boolean;
	readonly role?: string;
	readonly ariaExpanded?: boolean;
	readonly ariaControls?: string;
	readonly ariaActiveDescendant?: string;
	readonly onKeyDown?: (event: KeyboardEvent<HTMLInputElement>) => void;
}): ReactElement {
	const { t } = useTranslation();
	return (
		<div className={cn("relative", className)}>
			<span
				aria-hidden
				className="icon-[solar--magnifer-linear] pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted-foreground/50"
			/>
			<Input
				type="text"
				placeholder={t("search.placeholder")}
				aria-label={t("search.placeholder")}
				className={cn(INPUT_FILL_CLASS, "pr-3 pl-8")}
				value={value}
				onChange={(event) => onChange(event.target.value)}
				autoFocus={autoFocus}
				role={role}
				aria-expanded={ariaExpanded}
				aria-controls={ariaControls}
				aria-activedescendant={ariaActiveDescendant}
				onKeyDown={onKeyDown ? (event) => onKeyDown(event as unknown as KeyboardEvent<HTMLInputElement>) : undefined}
			/>
		</div>
	);
}
