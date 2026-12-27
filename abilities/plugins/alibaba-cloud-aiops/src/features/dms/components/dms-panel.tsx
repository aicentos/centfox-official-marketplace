import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ProductPanelProps } from "../../../shared/workbench-props";
import { DmsWorkbench } from "./dms-workbench";

export function DmsPanel({ runtime, notify }: ProductPanelProps) {
  const { t } = useTranslation();
  return <DmsWorkbench runtime={runtime} notify={notify} t={t} />;
}
