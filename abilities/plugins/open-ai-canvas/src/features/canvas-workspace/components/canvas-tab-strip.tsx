import { useTranslation } from "@astravia-org/plugin-sdk";
import { ButtonGroup, ButtonGroupItem } from "@astravia-org/ui";
import type { JSX } from "react";

export const CANVAS_TABS = ["overview", "models", "tools", "diagnostics"] as const;
export type CanvasTab = (typeof CANVAS_TABS)[number];

/**
 * 分段控件，只交出控件本体，位置由页头那一行决定。
 *
 * 用宿主的 ButtonGroup 保持与设置页、其它工作区视图同一套胶囊样式；
 * 位置仍由页头那一行决定，自己不带通栏留白。
 */
export function CanvasTabStrip({
	active,
	onChange,
}: {
	active: CanvasTab;
	onChange: (tab: CanvasTab) => void;
}): JSX.Element {
	const { t } = useTranslation();
	return (
		<ButtonGroup
			role="tablist"
			aria-label={t("view.label")}
			variant="flat"
			shape="pill"
			className="shrink-0"
		>
			{CANVAS_TABS.map((tab) => {
				const on = tab === active;
				return (
					<ButtonGroupItem
						key={tab}
						role="tab"
						aria-selected={on}
						active={on}
						label={t(`tab.${tab}`)}
						onClick={() => onChange(tab)}
					/>
				);
			})}
		</ButtonGroup>
	);
}
