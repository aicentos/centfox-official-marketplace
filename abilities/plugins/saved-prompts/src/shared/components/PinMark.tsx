import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ReactElement } from "react";

export function PinMark(): ReactElement {
	const { t } = useTranslation();
	return (
		<span role="img" aria-label={t("group.pinned")} className="icon-[solar--pin-bold] size-3 shrink-0 text-primary" />
	);
}
