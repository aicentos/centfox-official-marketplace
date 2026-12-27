import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunRuntime, AliyunSessionInfo, PluginNotify } from "./aliyun-runtime";

export interface ProductPanelProps {
  runtime: AliyunRuntime;
  notify?: PluginNotify;
  defaultRegion?: string;
  session?: AliyunSessionInfo | null;
}

export interface ProductWorkbenchProps extends ProductPanelProps {
  t: PluginTranslate;
}
