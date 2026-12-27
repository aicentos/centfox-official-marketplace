import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ProductPanelProps } from "../../../shared/workbench-props";
import { RdsWorkbench } from "./rds-workbench";

export function RdsPanel({ runtime, notify }: ProductPanelProps) {
  const { t } = useTranslation();
  return <RdsWorkbench runtime={runtime} notify={notify} t={t} />;
}
