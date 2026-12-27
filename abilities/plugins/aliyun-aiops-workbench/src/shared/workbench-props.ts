import type { PluginTranslate } from "@astravia-org/plugin-sdk";
import type { AiAssist } from "./ai-assist";
import type { AliyunRuntime, AliyunSessionInfo, PluginNotify } from "./aliyun-runtime";
import type { DmsGatewayClient } from "./dms-gateway";

export interface ProductPanelProps {
  runtime: AliyunRuntime;
  notify?: PluginNotify;
  defaultRegion?: string;
  session?: AliyunSessionInfo | null;
  ai?: AiAssist;
  dmsGateway?: DmsGatewayClient;
  width?: number;
}

export interface ProductWorkbenchProps extends ProductPanelProps {
  t: PluginTranslate;
}
