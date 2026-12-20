# 采集稳定性与流水线关键词推断

- **状态：** 已接受
- **日期：** 2026-12-20
- **背景：** 0.2.72 宿主对话一句话流水线在真实环境中出现两类问题：
  1. 左侧「赛道关键词」被填成整句请求（例如 `讲解兵马俑历史的视频搜集素材出选题完成流水线`），导致 YouTube / TikTok / B 站返回无关结果或直接触发平台风控；
  2. 采集日志大量失败：B 站搜索 HTTP 412、小红书 / 抖音页面不返回笔记或视频、YouTube / TikTok / X 报 `Error invoking remote method 'astravia:plugins:network.request'`（本机无法连接海外平台）。
- **适用范围：** `src/tools/pipeline-tool.ts`、`src/features/workbench/services/collectors.ts`

## 根因

1. **关键词提取缺失**：`compactGoal()` 只去掉少量前后缀并按标点切分，对「我需要做一个讲解…的视频，请你搜集素材开始选题完成流水线」这类句子会保留整句，既拉长搜索 URL 又污染平台搜索结果。
2. **B 站匿名搜索缺少 `buvid3` Cookie**：`api.bilibili.com/x/web-interface/search/type` 在没有有效 `buvid3/buvid4` 时对匿名请求返回 HTTP 412（风控），原实现直接失败并只打一行 HTTP 412。
3. **国内平台页面依赖登录/JS 渲染**：小红书 `search_result`、抖音 `/search/` 直接 GET 通常返回登录墙或空壳 HTML；原实现只有「页面解析 → 宿主浏览器」两级，且遇到非 200 直接抛错，浏览器和公开索引兜底来不及执行。
4. **海外平台网络失败信息不可读**：宿主 `ctx.network.request` 在无代理/VPN 时抛出的 `Error invoking remote method 'astravia:plugins:n…'` 被原样写进日志，用户看不出是网络问题还是插件 bug。
5. **流水线默认填入无关账号**：未知赛道下自动填入 `X @OpenAI`、`Reddit r/ContentCreation` 等与主题无关的来源，产生噪声失败日志。

## 决定

### 1. 关键词清洗（流水线表单推断）

- `extractTopicKeywords(goal)`：循环剥离客套/请求词（请、帮我、我需要、用…）→ 按标点取第一句 → 剥离动作词（做一条、生成、讲解、介绍…）→ 剥离平台与交付后缀（的小红书图文、视频、复刻同款、搜集素材、开始选题、完成流水线…）→ 限制 24 字。
- 例：`我需要做一个讲解兵马俑历史的视频，请你搜集素材开始选题完成流水线` → `兵马俑历史`。
- 表单推断：关键词、小红书/抖音/视频号关键词优先取清洗后的主题；已知赛道（AI 视频、美食、旅行、穿搭、健身、数码、学习、历史、家居）用预设补齐频道/社区/X 账号；新增历史/文化/博物馆预设（`@history`、`history,AskHistorians`、`Historyinmemes`）。

### 2. 国内平台多级采集（不把单点失败当终局）

每个平台按「直连解析 → 宿主浏览器渲染文本 → Bing 公开索引」三级兜底，直连非 2xx 不立即抛错，而是继续尝试后续级别：

- **B 站**：先请求 `api.bilibili.com/x/frontend/finger/spi` 获取匿名 `buvid3/buvid4` 并带 Cookie 请求搜索 API（补 `Referer/Origin/UA/Accept`）；失败时尝试搜索 HTML 内嵌 JSON（`__INITIAL_STATE__` 或 `"bvid":"BV…"` 邻近标题），再走宿主浏览器 `search.bilibili.com`，最后 Bing `site:bilibili.com/video <kw>`。全部失败时给出区分 HTTP 412 风控的可操作错误。
- **小红书**：直连带 `Referer` 与桌面 UA 请求 `search_result?keyword=…&source=web_search_result_notes`，解析 `__INITIAL_STATE__` 与通用卡片；失败走宿主浏览器，再走 Bing `site:xiaohongshu.com/explore OR site:xiaohongshu.com/discovery/item <kw>`。
- **抖音**：直连 `douyin.com/search/<kw>?type=video` 解析 `RENDER_DATA` / `_ROUTER_DATA` 与通用卡片；失败走宿主浏览器，再走 Bing `site:douyin.com/video <kw>`。
- **微信视频号**：统一走 `bingPlatformSearch`（`www.bing.com` → `cn.bing.com`），再回退宽泛查询 `微信视频号 <kw>`。
- 新增共享解析：`parseBingPlatformResults`（小红书/抖音/B 站/视频号通用 Bing 结果解析）、`bingPlatformSearch`、`fetchBilibiliCookie`、`parseBilibiliHtmlSearch`；`parseBrowserText` 增加 B 站、视频号与小红书 `discovery/item`、抖音 `note` URL 形态。

### 3. 海外平台网络失败可读化

- `friendlyNetworkError()` 把 `Error invoking remote method` / `ECONNREFUSED` / `ENOTFOUND` / `fetch failed` / `timeout` 等统一映射为「网络连接失败：无法连通该平台（海外平台通常需要开启 VPN/代理后重试；国内平台可稍后重试或改用链接解析）」。
- 重试判定加入 `Error invoking remote method` / `Failed to connect` / `socket` / `aborted`，瞬时失败重试一次再记录日志。
- 结论：YouTube / TikTok / X / Reddit 等海外平台在无代理网络下失败属于网络环境问题，不是采集逻辑 bug；插件已给出明确提示，用户开启 VPN/代理后即可正常采集。国内平台通过多级兜底在无 VPN 条件下也能拿到数据。

## 考虑过的替代方案

- **内嵌无头浏览器或签名算法**：维护成本高、易随平台改版失效，且宿主已提供 `browser.read` 渲染能力；继续复用宿主浏览器 + Bing 公开索引兜底更稳妥。
- **失败后自动加载示例数据**：会给用户造成「已搜集到真实素材」的错觉，违反只用真实数据的约定；继续保持失败可见并保留已填表单。

## 后果

- 搜索词更短更准确，B 站不因缺少 Cookie 直接 412；小红书/抖音在直连失败时仍可通过浏览器或公开索引拿到候选条目；海外平台失败日志可读且建议开启 VPN。
- 第三方公开索引结果只有标题/链接/摘要，缺少播放/点赞等统计，界面会如实显示为无数据，不编造数字。
- B 站匿名 Cookie 接口与 Bing 页面结构可能随平台调整，解析器需要随平台改版维护；失败时仍会退回到可操作的错误提示。
