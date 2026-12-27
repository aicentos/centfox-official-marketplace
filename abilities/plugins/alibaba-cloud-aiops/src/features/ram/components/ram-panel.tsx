import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ProductPanelProps } from "../../../shared/workbench-props";
import { RamWorkbench } from "./ram-workbench";

export function RamPanel({ runtime, notify }: ProductPanelProps) {
  const { t } = useTranslation();
  return <RamWorkbench runtime={runtime} notify={notify} t={t} />;
}
