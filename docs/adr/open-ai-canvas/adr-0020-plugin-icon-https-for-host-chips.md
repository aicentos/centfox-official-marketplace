# ADR 0020：插件图标给宿主用 https 直链，包内图标留给市场和自绘表面

- **状态：** 已接受
- **日期：** 2026-12-13
- **背景：** 插件 `open-ai-canvas` 0.1.63；Astravia Desktop 当前宿主

## 问题

会话里被 `@` 引用后，消息气泡中的「影策」标签显示为破图占位符。宿主的 token 芯片是这么渲染插件的
（`renderer/assets/renderApp-*.js`，`astravia-inline-token`）：

```js
if (kind === "plugin") {
  const info = getPlugin(name);                       // 来自 usePluginTokenMeta
  const url = info?.icon && !info.icon.startsWith("solar:") ? info.icon : undefined;
  return <Token icon={url ? undefined : "icon-[solar--widget-2-linear]"} iconUrl={url} … />
}
```

`iconUrl` 直接进 `<img src>`。若它是包内相对路径（`assets/icon.png`），浏览器按**应用自身 origin**
解析，必然 404——不会报错，只显示破图。`astravia-plugin://` 也不在 manifest 的 `passthrough` 白名单里：
`isPluginPassthroughIconRef` 只认 `http(s)://` 与 `set:name`，其余一律当包内路径校验，所以
`astravia-plugin://…` 或 `data:` 写进 manifest 会在安装期被当成缺失资源。

## 决定

1. `plugin.json#icon` 使用 **https 直链**：
   `https://cdn.jsdelivr.net/gh/maomaochong-ai/astravia-official-marketplace@main/abilities/plugins/open-ai-canvas/assets/icon.png`
   （jsDelivr 在本地实测 200，raw.githubusercontent 在当前网络超时）。
2. `ability.json#icon` 仍是包内 `assets/icon.png`：市场卡片、详情页由市场客户端解析包内路径，本来就正常。
3. 插件自己绘制的表面（侧栏、活动标签、顶栏、输入栏）继续用内联 data URL，不依赖 manifest。
4. 包内 `assets/icon.png` 保留，作为前两项与自绘表面的唯一真源。

## 代价

- 断网时宿主那张 token 芯片会退回破图（在线时正常）。这是宿主解析方式的限制，插件侧没有
  「既包内又绝对」的写法。
- 图标经由第三方 CDN。选择 `@main` 而不是固定 commit，是因为图标属于展示资源、且提交时会换哈希；
  真要彻底锁定，发布后把 `@main` 改成发布提交的 SHA 即可。

## 后续（宿主侧建议）

token 芯片在拿不到可用 `iconUrl` 时应回落到 `solar:` 类，而不是渲染 `<img src="assets/icon.png">`；
或者把 `usePluginTokenMeta` 的 icon 统一投影成 `installedPluginResourceUrl`（别处已经这么做）。
