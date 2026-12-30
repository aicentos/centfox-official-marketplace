import { useTranslation } from "@astravia-org/plugin-sdk";
import { Button } from "@astravia-org/ui";
import type { ReactElement } from "react";
import { runtime } from "../../runtime";

export function LoadFailed(): ReactElement {
	const { t } = useTranslation();
	return (
		<div
			role="alert"
			className="flex flex-col items-center gap-3 px-6 py-10 text-center text-[12px] text-muted-foreground"
		>
			<p>{t("load.failed")}</p>
			<Button variant="secondary" size="sm" onClick={() => void runtime().store.load()}>
				{t("load.retry")}
			</Button>
		</div>
	);
}
