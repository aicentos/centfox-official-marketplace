import { cn } from "@astravia-org/ui";
import type { JSX, ReactNode } from "react";

/**
 * 分区标题：标题一行，读到的现状说明放**标题下方**（右侧只留极短的状态词）。
 *
 * 上一版把说明塞在标题右侧并 `truncate`——中文一段话进去必然被截成「…」，用户只能看到
 * 半句。标题下方有整行宽度，两行足够把「这是什么/为什么是这样」说完。
 */
export function SectionHeading({
	title,
	hint,
	status,
}: {
	title: string;
	hint?: ReactNode;
	/** 极短状态词（桥在线 / 还没登记到宿主），右对齐单行。 */
	status?: ReactNode;
}): JSX.Element {
	return (
		<div className="mb-2 flex min-w-0 items-start gap-2 px-0.5">
			<div className="min-w-0 flex-1">
				<h2 className="m-0 text-[13.5px] font-semibold text-foreground">{title}</h2>
				{hint ? (
					<div className="mt-1 line-clamp-2 text-[11.5px] leading-[1.5] text-muted-foreground">{hint}</div>
				) : null}
			</div>
			{status ? (
				<span className="mt-0.5 shrink-0 text-[11.5px] text-muted-foreground">{status}</span>
			) : null}
		</div>
	);
}

/**
 * 一行设置 / 读数：左标题（+ 最多两行说明），右动作或读数。
 *
 * 行间保留分割线：卡片本身是圆角容器，行与行之间没有线时，多行读数会糊成一整块，
 * 用户分不清哪一行是哪一项（截图里"已停止/地址/浏览器会话"连成一片就是这个原因）。
 * 线画在容器上（`divide-y`），不画在行上——行自己画线会与圆角边缘对不齐。
 * 说明限制两行：超出部分收成省略号，宁可少说一句，也不让卡片被一行十几个字挤扁。
 */
export function SettingRow({
	title,
	description,
	children,
	className,
}: {
	title: ReactNode;
	description?: ReactNode;
	children?: ReactNode;
	className?: string;
}): JSX.Element {
	return (
		<div className={cn("relative flex items-start justify-between gap-4 px-3.5 py-2.5", className)}>
			<div className="min-w-0 flex-1">
				<div className="line-clamp-2 text-[13px] font-medium leading-[1.45] text-foreground">{title}</div>
				{description ? (
					<div className="mt-1 line-clamp-2 text-[11.5px] leading-[1.55] text-muted-foreground">{description}</div>
				) : null}
			</div>
			{children ? (
				<div className="flex shrink-0 items-center gap-1.5 pt-0.5">{children}</div>
			) : null}
		</div>
	);
}

/**
 * 数值胶囊：等宽数字 + 弱化单位。
 *
 * 单独一个数字浮在行尾时，位数变化会让整行左右跳；装进胶囊并统一等宽之后位置稳定。
 */
export function MetricPill({ value, unit, tone = "default" }: { value: ReactNode; unit?: string; tone?: "default" | "success" | "warning" | "danger" | "muted" }): JSX.Element {
	const TONE = {
		default: "bg-secondary text-foreground",
		success: "bg-emerald-500/12 text-emerald-600 dark:text-emerald-400",
		warning: "bg-amber-500/14 text-amber-700 dark:text-amber-400",
		danger: "bg-destructive/12 text-destructive",
		muted: "bg-secondary text-muted-foreground",
	} as const;
	return (
		<span className={cn("inline-flex h-[22px] items-baseline gap-1 rounded-md px-2", TONE[tone])}>
			<b className="font-mono text-[12.5px] font-semibold tabular-nums">{value}</b>
			{unit ? <i className="text-[10.5px] font-normal not-italic text-muted-foreground">{unit}</i> : null}
		</span>
	);
}
