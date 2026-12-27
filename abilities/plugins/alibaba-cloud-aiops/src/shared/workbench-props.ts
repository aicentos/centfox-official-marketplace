import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AliyunRuntime, PluginNotify } from "./aliyun-runtime";

export interface ProductPanelProps {
  runtime: AliyunRuntime;
  notify?: PluginNotify;
}

export interface ProductWorkbenchProps extends ProductPanelProps {
  t: PluginTranslate;
}
