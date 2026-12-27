import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ProductPanelProps } from "../../../shared/workbench-props";
import { SlsWorkbench } from "./sls-workbench";

export function SlsPanel({ runtime, notify }: ProductPanelProps) {
  const { t } = useTranslation();
  return <SlsWorkbench runtime={runtime} notify={notify} t={t} />;
}
