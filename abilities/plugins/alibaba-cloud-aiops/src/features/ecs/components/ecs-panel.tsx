import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ProductPanelProps } from "../../../shared/workbench-props";
import { EcsWorkbench } from "./ecs-workbench";

export function EcsPanel({ runtime, notify }: ProductPanelProps) {
  const { t } = useTranslation();
  return <EcsWorkbench runtime={runtime} notify={notify} t={t} />;
}
