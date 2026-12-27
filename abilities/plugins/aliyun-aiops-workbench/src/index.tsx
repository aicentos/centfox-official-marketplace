import { definePlugin, useTranslation, type PluginNotifyOptions } from "@astravia-org/plugin-sdk";
import { WorkbenchApp } from "./features/workbench/components/workbench-app";
import { WORKBENCH_TAB_ID } from "./plugin-ids";
import { createAiAssist, type AiAssist } from "./shared/ai-assist";
import { createAliyunRuntime, type AliyunRuntime, type PluginNotify } from "./shared/aliyun-runtime";
import { createDmsGatewayClient, type DmsGatewayClient } from "./shared/dms-gateway";
import "./style.css";

function WorkbenchTab({
  runtime,
  notify,
  ai,
  dmsGateway,
  iconUrl,
}: {
  runtime: AliyunRuntime;
  notify: PluginNotify;
  ai: AiAssist;
  dmsGateway: DmsGatewayClient;
  iconUrl?: string;
}) {
  const { t, locale } = useTranslation();
  return (
    <WorkbenchApp
      t={t}
      runtime={runtime}
      notify={notify}
      ai={ai}
      dmsGateway={dmsGateway}
      iconUrl={iconUrl}
      locale={locale}
    />
  );
}

export default definePlugin({
  activate(ctx) {
    const runtime = createAliyunRuntime(ctx);
    const dmsGateway = createDmsGatewayClient(ctx);
    const notify: PluginNotify = (options: PluginNotifyOptions) => ctx.ui.notify(options);
    const ai = createAiAssist({
      conversation: ctx.conversation,
      notify,
      t: ctx.i18n?.t,
    });
    const iconUrl = ctx.plugin?.iconUrl;
    const tab = ctx.ui.registerActivityTab({
      id: WORKBENCH_TAB_ID,
      label: "%tab.workbench.label%",
      scope_use: ["conversation", "project"],
      // 市场规范：新注册的活动面板只入池不上栏，由用户从面板「+」添加。
      initiallyVisible: false,
      retention: "warm",
      component: () => <WorkbenchTab runtime={runtime} notify={notify} ai={ai} dmsGateway={dmsGateway} iconUrl={iconUrl} />,
    });
    return () => tab.dispose();
  },
});
