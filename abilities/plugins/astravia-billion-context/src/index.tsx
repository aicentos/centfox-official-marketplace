import { definePlugin } from "@astravia-org/plugin-sdk";
import { createElement } from "react";
import { createBillionContext } from "./billion-context";
import { DASHBOARD_VIEW_ID, PLUGIN_ID, WORKSPACE_VIEW_ID } from "./constants";
import { BillionContextTurnCard } from "./features/conversation/components/billion-context-turn-card";
import { BillionContextSetupSlot } from "./features/service/components/billion-context-setup-slot";
import { BillionContextDashboardView } from "./features/dashboard/components/billion-context-dashboard-view";
import { BillionContextWorkspaceView } from "./features/workspace/components/billion-context-workspace-view";
import "./style.css";

export default definePlugin({
  activate(ctx) {
    const billionContext = createBillionContext(ctx);
    void billionContext.resume().catch((error: unknown) => billionContext.reportError("error.resume", error));
    const view = ctx.ui.registerWorkspaceView({
      id: WORKSPACE_VIEW_ID,
      label: "%view.label%",
      description: "%view.description%",
      // The plugin icon is billion-context's full-bleed colour tile. The host's default
      // tint uses the image as a mask, and at 16px this one is a solid rounded square,
      // so the glyph would disappear. Shown in its own colours it reads on any theme.
      iconTint: false,
      component: () => createElement(BillionContextWorkspaceView, { billionContext })
    });
    const dashboard = ctx.ui.registerWorkspaceView({
      id: DASHBOARD_VIEW_ID,
      label: "%dashboard.label%",
      description: "%dashboard.description%",
      icon: "icon-[solar--presentation-graph-linear]",
      sidebar: false,
      component: () => createElement(BillionContextDashboardView, { billionContext })
    });
    const slot = ctx.ui.registerAbilityDetailSlot({
      id: "setup",
      abilityId: PLUGIN_ID,
      component: () => createElement(BillionContextSetupSlot, { billionContext })
    });
    const turnCard = ctx.permissions.has("ui.slot.turn-card")
      ? ctx.ui.registerTurnCard({
        id: "billion-context-summary",
        component: () => createElement(BillionContextTurnCard, { billionContext }),
        scope_use: ["conversation", "project"]
      })
      : undefined;
    return async () => {
      turnCard?.dispose();
      dashboard.dispose();
      view.dispose();
      slot.dispose();
      await billionContext.dispose();
    };
  }
});
