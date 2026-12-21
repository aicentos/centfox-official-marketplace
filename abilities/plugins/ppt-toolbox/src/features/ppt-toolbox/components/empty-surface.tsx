import type { ReactNode } from "react";

interface EmptySurfaceProps {
	iconClass: string;
	title: string;
	hint: string;
	children?: ReactNode;
}

export function EmptySurface({ iconClass, title, hint, children }: EmptySurfaceProps) {
	return (
		<div className="flex min-h-0 flex-1 items-center justify-center p-8">
			<div className="flex max-w-md flex-col items-center gap-4 text-center">
				<div className="ppt-inset flex size-12 items-center justify-center rounded-[10px] text-[var(--ppt-ink-faint)]">
					<span className={`${iconClass} text-[22px]`} aria-hidden="true" />
				</div>
				<div className="space-y-2">
					<h2 className="text-[16px] font-bold tracking-tight text-[var(--ppt-ink)]">{title}</h2>
					<p className="text-[12.5px] leading-relaxed text-[var(--ppt-ink-faint)]">{hint}</p>
				</div>
				{children}
			</div>
		</div>
	);
}
