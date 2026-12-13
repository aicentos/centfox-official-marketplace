# ADR 0023：窄宽下面板内画布顶栏的精确防换行

- **状态：** 已接受
- **日期：** 2026-12-13
- **背景：** 活动面板可拖动改宽；画布本体是上游 web-dist 的页面，插件没有它的构建钩子

## 问题

把活动面板拖窄后，画布顶栏的「创作 / 时间线」折成两行并互相挤压。展开面板又恢复正常。

## 为什么不能靠「给画布加响应式 class」

画布页面来自上游载荷（`web-dist`），升级会整体覆盖；插件只能在 shim 侧注入资源
（`agent-overlay-script.ts`，与虚拟光标同一注入点）。全局写 `* { white-space: nowrap }`
会把正文段落一并毁掉——那只是把挤压换成了溢出。

## 决定

在 overlay 里做**按行数判定的最小干预**：

1. 视口 `innerWidth >= 1000` 时不做任何事，并撤回上一次的覆盖。
2. 只看视口顶部 180px 内的 `header / [role=tablist] / nav` 后代——顶栏高度有限，正文标题区不在其中。
3. 用 `Range.getClientRects()` 统计一段文字实际渲染的行数（按 `top` 去重）。`scrollWidth`
   判断不了换行，行数才能；`rects.length > 1` 也可能是水平并排片段，所以按 top 计数。
4. 只有行数 ≥ 2 的元素才加 `white-space: nowrap`，并打 `data-oac-nowrap` 标记；
   下一次判定开始时先全部撤回，再重新计算——面板拖回去就恢复上游原样。
5. 触发：`ResizeObserver(documentElement)`（面板宽度变化）、`MutationObserver(body)`（SPA 路由重建顶栏）、
   180ms 节流。
6. `window.__openAiCanvasAgentState()` 增加 `compact` 计数，便于现场确认真接管了几个元素。

## 代价

- 这是一个 DOM 层补丁，不是上游修复。上游若改变结构（顶栏放到 180px 以下、或改成 canvas 绘制），
  补丁会自动失效（不换行也不会误伤）——失效是安全方向。
- 极窄（< 360px）时 nowrap 会让顶栏横向溢出；这是刻意选择：溢出可滚动，换行会挤压。

## 验证

`scripts/verify-agent-overlay.mjs` 增加 4 条断言：按行数判定、只看顶部、可撤回、跟随宽度变化。
本地实测脚本语法与注入路径都通过（71/71）。
