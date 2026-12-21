# 原帖解析、视频预览播放与 AI 推荐字段的所有权

- **状态：** 已接受
- **日期：** 2026-12-20
- **背景：** 插件 viral-topic-distill 的「复刻」面板要从链接解析原帖，并把解析结果渲染成预览与复刻方案；本次迭代需要解决视频号链接解析报错、支持预览播放原帖视频、并让生成方案时自动带出「我的内容」与「全片连贯性」的 AI 推荐值。
- **适用范围：** `src/services/post-parser.ts`、`src/services/store.ts`、`src/features/workbench/components/remake-pane.tsx`、`plugin.json#network.allowedHosts`

## 决定一：视频号解析是「主接口 + 浏览器渲染兜底」两级，而不是单一路径

- 视频号短链 `weixin.qq.com/sph/<id>` 301 到 `channels.weixin.qq.com/finder-preview/pages/sph?id=<id>`；预览页自身通过 `POST /finder-preview/api/feed/get_feed_info`（`{ baseReq: { generalToken: "" }, shortUri }`）取数据。
- 该接口**必须同时携带 `Origin` 与 `Referer`**（缺任一个返回 401 `permission verification failed`），且不返回视频文件直链，只给作者、描述、封面、`createtime` 与格式化后的互动数据（`likeCountFmt` 等，`万/亿` 需换算）。
- 宿主网络栈（Electron `net.request`）走系统代理，对 `channels.weixin.qq.com` 可能超时。因此解析顺序固定为：
  1. 主路径：`get_feed_info`，**10s 超时**；
  2. 兜底：调用宿主浏览器能力渲染预览页（页内 JS 会自行完成同一接口调用），从可见文本提取描述 / 作者 / 日期 / 互动数据（顺序对齐预览页 DOM：收藏 → 转发 → 点赞 → 评论）；
  3. 两级都失败时抛出可操作错误（提示链接可能过期或网络受限，并引导改用「我的内容是」+ 生成方案）。
- 解析结果为空（标题 / 正文 / 封面 / 视频 / 作者 / 数据全无）时，**不允许**继续交给 AI 生成方案——空帖只会得到「不可用」的假方案。

## 决定二：原帖视频预览播放按「直链优先、代理字节兜底、官方嵌入兜底」分层

- 保留「在原平台打开」入口不变，新增原帖预览播放：
  1. `RemakePost.videoUrl` 存在时直接 `<video controls>` 播放（抖音 `play_addr` 保留并规范化 `playwm → play`，不再因带水印域名把视频 URL 丢掉）；
  2. 直链播放失败（热链/跨域/Referer 限制）时，通过 `deps.fetchText(..., { responseType: "base64" })` 让宿主主进程取视频字节，转为 Blob URL 本地播放（受宿主 32MB 响应上限约束，失败即提示改用原平台打开）；
  3. 无直链但有官方嵌入播放器的平台（YouTube `embed/<id>`、Bilibili `player.bilibili.com/player.html?bvid=…`）渲染 iframe；
  4. 视频号预览接口本身不提供视频字节（只有封面），此平台降级为封面 + 明确说明 + 原平台打开。
- 封面仍遵循「原站封面 → 视频截帧 → 默认封面」的降级顺序。

## 决定三：AI 推荐字段（`briefSuggestion` / `continuity`）的所有权归用户

- 生成复刻方案时，AI 同时返回「我的内容」改写建议（`briefSuggestion`）与全片连贯性设定（`continuity`），存进 `RemakePlan` 以便追溯。
- 自动填充规则只覆盖「用户没有表达过选择」的情况：
  - 输入框为空 → 填入 AI 推荐；
  - 输入框内容仍等于上一轮 AI 推荐 → 用新推荐覆盖；
  - 用户手动改过 → **永远保留用户内容**，只在界面提供「恢复 AI 推荐」按钮。
- 该规则同时适用于「插件内生成」与「宿主 AI 返回结果」两条方案来源路径。

## 考虑过的替代方案

- **为视频号加后端代理 / 抓取真实视频直链**：需要微信登录态与签名，超出插件「复用宿主网络与模型」的边界，也容易随平台变更失效；放弃。
- **只保留原平台打开、不做页内播放**：用户明确要求新增预览播放；直链 + Blob 兜底已覆盖大部分可解析平台，视频号如实降级。
- **生成方案后直接覆盖用户已填写的内容**：会破坏用户自己的编辑；放弃，改为「空值/上轮推荐才覆盖」。

## 后果

- 视频号解析既能在正常网络下 0.5s 内完成，也能在宿主网络超时时自动切换浏览器兜底；但兜底依赖宿主 `browser.read` 运行时。
- 视频预览播放能力取决于解析源是否暴露直链；未暴露直链的平台表现为封面 + 提示，不会出现空白播放器。
- `RemakePlan` 新增两个可选字段，旧方案记录保持兼容（缺字段即视为无推荐）。
