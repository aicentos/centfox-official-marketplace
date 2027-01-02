import { Button, cn, Tooltip } from "@astravia-org/ui";
import type { ComponentProps, ReactElement } from "react";

export function IconButton({
	label,
	icon,
	...props
}: { readonly label: string; readonly icon: string } & ComponentProps<typeof Button>): ReactElement {
	return (
		<Tooltip content={label}>
			<Button variant="ghost" size="icon-sm" aria-label={label} {...props}>
				<span aria-hidden className={cn(icon, "size-4")} />
			</Button>
		</Tooltip>
	);
}
