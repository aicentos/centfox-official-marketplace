import { useTranslation } from "@astravia-org/plugin-sdk";
import type { ProductPanelProps } from "../../../shared/workbench-props";
import { OssWorkbench } from "./oss-workbench";

export function OssPanel({ runtime, notify }: ProductPanelProps) {
  const { t } = useTranslation();
  return <OssWorkbench runtime={runtime} notify={notify} t={t} />;
}
