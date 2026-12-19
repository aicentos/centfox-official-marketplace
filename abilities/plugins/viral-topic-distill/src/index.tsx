import { definePlugin, type Disposable, type PluginContext } from "@astravia-org/plugin-sdk";
import { logger } from "@astravia-org/plugin-sdk/logger";
import { ViralWorkbench } from "./features/workbench/components/viral-workbench";
import { PanelBoundary } from "./features/workbench/components/panel-boundary";
import type { WorkspaceHostHeader } from "./features/workbench/components/workspace-header";
import { LogoMark } from "./shared/components/icons";
import { ACTIVITY_TAB_ID, PLUGIN_ID, WORKSPACE_VIEW_ID } from "./plugin-ids";
import { createAppDeps } from "./services/plugin-deps";
import { WorkbenchStore } from "./services/store";
import { registerTools } from "./tools/register-tools";
// Tailwind pipeline only — business CSS here would leak into the host page.
import "./style.css";

const log = logger.child("viral-topic-distill");

const REQUIRED = ["ui.slot.workspace-view", "ui.slot.activity-tab", "storage.read", "storage.write"] as const;
const OPTIONAL = ["network.fetch", "ai.complete", "media.generate", "agent.tools.register", "agent.tools.control", "shell.openExternal", "shell.open-external-app", "agent.session.write", "agent.session.read", "fs.read", "fs.write"] as const;

function tabIcon(ctx: PluginContext) {
  if (ctx.plugin.iconUrl) return <img src={ctx.plugin.iconUrl} alt="" className="size-4 shrink-0 object-contain" draggable={false} />;
  return <LogoMark className="size-4" />;
}

export default definePlugin({
  activate(ctx) {
    const t = (key: string, params?: Record<string, string | number>) => ctx.i18n.t(key, params);
    const missing = REQUIRED.filter((permission) => !ctx.permissions.has(permission));
    const notGranted = OPTIONAL.filter((permission) => !ctx.permissions.has(permission));
    if (notGranted.length) log.info("Optional permissions not granted; some capabilities stay off", { notGranted });
    if (missing.length) {
      log.warn("Required permissions missing", { missing });
      ctx.ui.notify({ variant: "warning", durationMs: 0, message: t("permissions.missing", { list: missing.join(", ") }) });
    }

    const deps = createAppDeps(ctx);
    const store = new WorkbenchStore(deps);
    const disposables: Disposable[] = [];
    const stopConversationEvents = deps.onConversationEvent?.((event) => store.handleConversationEvent(event));
    if (stopConversationEvents) disposables.push({ dispose: stopConversationEvents });
    if (deps.sidebar) {
      store.setHostSidebar(deps.sidebar.get());
      const stopSidebar = deps.sidebar.subscribe((state) => store.setHostSidebar(state));
      disposables.push({ dispose: stopSidebar });
    }
    const step = (label: string, run: () => void) => {
      try {
        run();
      } catch (error) {
        log.warn(`${label} registration failed`, { error });
      }
    };

    // 工作台整页视图：爆款选题蒸馏 + 复刻同款。
    // 顶部操作栏由插件自己渲染在 .vt-root 内，保证在任何宿主版本里都能显示、可点击、
    // 并使用插件自己的作用域样式；宿主页头只隐藏标题，不把插件 React 节点塞进宿主页头。
    step("workspace view", () => {
      const setHostHeader =
        typeof ctx.ui.setWorkspaceViewHeader === "function"
          ? (header: WorkspaceHostHeader | null) => ctx.ui.setWorkspaceViewHeader(WORKSPACE_VIEW_ID, header)
          : undefined;
      disposables.push(
        ctx.ui.registerWorkspaceView({
          id: WORKSPACE_VIEW_ID,
          label: "%view.label%",
          description: "%view.description%",
          // 保留官方彩色图标，不跟随主题前景色做单色 mask。
          iconTint: false,
          component: () => (
            <PanelBoundary>
              <ViralWorkbench store={store} headerInHost={Boolean(setHostHeader)} setWorkspaceHeader={setHostHeader} />
            </PanelBoundary>
          ),
        }),
      );
      if (setHostHeader) {
        setHostHeader({ hideTitle: true });
        disposables.push({ dispose: () => setHostHeader(null) });
      }
    });

    // 活动栏 tab：同一套工作台界面，紧凑布局嵌入活动面板。
    step("activity tab", () => {
      disposables.push(
        ctx.ui.registerActivityTab({
          id: ACTIVITY_TAB_ID,
          label: "%tab.label%",
          icon: tabIcon(ctx),
          order: 26,
          scope_use: ["conversation", "project"],
          // 活动栏 tab 按市场规范只入池不上栏；用户从「+」、侧栏工作台或工作台按钮打开。
          initiallyVisible: false,
          retention: "warm",
          component: () => (
            <PanelBoundary>
              <ViralWorkbench store={store} compact />
            </PanelBoundary>
          ),
        }),
      );
    });

    if (ctx.permissions.has("media.generate")) {
      try {
        disposables.push(ctx.media.onProvidersChanged(() => void store.refreshModels()));
      } catch (error) {
        log.warn("media provider subscription failed", { error });
      }
    }

    if (ctx.permissions.has("agent.tools.register")) {
      step("agent tools", () => {
        for (const tool of registerTools(ctx, deps, store)) disposables.push(tool);
      });
    }

    return () => {
      for (const disposable of disposables) disposable.dispose();
    };
  },
});
