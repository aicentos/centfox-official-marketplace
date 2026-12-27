import { definePlugin, type PluginNotifyOptions } from "@astravia-org/plugin-sdk";
import { DmsPanel } from "./features/dms/components/dms-panel";
import { EcsPanel } from "./features/ecs/components/ecs-panel";
import { OssPanel } from "./features/oss/components/oss-panel";
import { RamPanel } from "./features/ram/components/ram-panel";
import { RdsPanel } from "./features/rds/components/rds-panel";
import { SlsPanel } from "./features/sls/components/sls-panel";
import { PRODUCT_TAB_IDS, tabLabelKey, type ProductTabId } from "./plugin-ids";
import { createAliyunRuntime, type AliyunRuntime, type PluginNotify } from "./shared/aliyun-runtime";
import "./style.css";

function renderProductTab(id: ProductTabId, runtime: AliyunRuntime, notify: PluginNotify) {
  switch (id) {
    case "dms":
      return <DmsPanel runtime={runtime} notify={notify} />;
    case "oss":
      return <OssPanel runtime={runtime} notify={notify} />;
    case "ecs":
      return <EcsPanel runtime={runtime} notify={notify} />;
    case "rds":
      return <RdsPanel runtime={runtime} notify={notify} />;
    case "sls":
      return <SlsPanel runtime={runtime} notify={notify} />;
    case "ram":
      return <RamPanel runtime={runtime} notify={notify} />;
  }
}

export default definePlugin({
  activate(ctx) {
    const runtime = createAliyunRuntime(ctx);
    const notify: PluginNotify = (options: PluginNotifyOptions) => ctx.ui.notify(options);
    const tabs = PRODUCT_TAB_IDS.map((id) =>
      ctx.ui.registerActivityTab({
        id,
        label: `%${tabLabelKey(id)}%`,
        scope_use: ["conversation", "project"],
        // 市场规范：新注册的活动面板只入池不上栏，由用户从面板「+」添加。
        initiallyVisible: false,
        retention: "warm",
        component: () => renderProductTab(id, runtime, notify),
      }),
    );
    return () => {
      for (const tab of tabs) tab.dispose();
    };
  },
});
