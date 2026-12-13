# ADR 0022：侧栏视图图标只接受 iconify class

- **状态：** 已接受
- **日期：** 2026-12-13
- **背景：** 插件 `open-ai-canvas`；宿主 `PluginWorkspaceViewContribution`

## 问题

插件安装、权限勾选 `ui.slot.workspace-view` 之后，侧栏里没有这一项。

## 根因

宿主契约（`plugin-sdk/src/ui.ts`，`PluginWorkspaceViewContribution.icon` 注释原文）：

> Sidebar entry icon as an **iconify class string** (e.g. `"icon-[solar--widget-5-linear]"`) —
> **NOT a React node**, because the host renders it inside its own nav button.

我们传的是 `BRAND_MARK_DATA_URL`（`data:image/svg+xml;base64,…`）。宿主把它当 class 名拼进
`<span class="data:image/svg+xml;base64,…">`：这既不是合法工具类也没有内联样式，渲染结果是
**空图形**；侧栏收起时只剩图标，于是整项看起来「不存在」。注册本身没有抛错，`safely` 的
`console.error` 是唯一痕迹。

## 决定

1. 侧栏图标改成 iconify class：`icon-[solar--videocamera-record-bold]`（Solar 集里确实存在，
   与团队「导演」头像同一图形，语义一致）。
2. **不再把 data URL / ReactNode 传给任何「class 字符串」契约**。需要彩色品牌图时走
   `iconTint: false` + manifest 图标（宿主会自己投影成 `iconUrl`），而不是把 URL 塞进 `icon`。
3. `safely()` 注册失败从「只写控制台」改为**同时弹宿主 toast**（带 `error` 堆栈）。
   静默失败正是这类问题最难查的原因：用户不知道是权限没给、参数不被接受，还是插件没加载。
4. 新增门禁 `scripts/check-workspace-view.mjs`（接进 `npm test` / `npm run verify`）：
   解析 `registerWorkspaceView({…})` 的 `icon`，必须是 `icon-[<set>--<name>]` 形状。

## 代价

侧栏图标不再是品牌图形，而是 Solar 的摄像机图标。这是宿主当前契约下的正确选择：16px 单色、
跟随主题、与内置导航一致。品牌识别由活动标签（彩色 `icon.svg`）、顶栏按钮和专家头像承担。

## 后续（宿主侧建议）

`icon` 收到非 class 字符串时应回落到默认图标并告警，而不是渲染成一个空 `<span>`；文档层面也
值得把「iconTint + manifest 图标」写成彩色图标的唯一路径。
