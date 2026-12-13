# ADR 0021：宿主图片模型写进画布的独立图片渠道

- **状态：** 已接受
- **日期：** 2026-12-13
- **背景：** 插件 `open-ai-canvas`；画布上游 1.9.0；`@astravia-org/plugin-sdk` 0.3.13

## 问题

侧栏「模型桥」只有文本方向能用：文本模型写进画布的 chat 渠道，画布的图片/视频模型登记成宿主
媒体 Provider；**宿主已配置的图片模型进不了画布**，界面写着「未支持」。用户的实际配置里有可用的
图片服务，画布里却只能选画布自己的模型。

## 事实核对（先看代码，不按旧注释）

- `server/src/bridge/host-model-bridge.ts` 早就实现了
  `POST /bridge/v1/images|videos/generations`：挂起一个作业，插件侧的 `MediaJobExecutor` 取走，
  用 `ctx.media.submit` 真正生成，再把 URL 回给画布。
- 真正缺的只有两件事：**画布侧没有任何渠道指向这条路由**，以及执行侧只会把回传的 `model`
  当 providerId 用。
- 旧注释（`canvas-channel-projection.ts`）写着「501 host-media-not-exposed」——那是 ADR-0006
  时代的事实，代码已经前进，注释没跟上。

## 决定

1. **单独一条图片渠道**：`astravia-bridge-host-image`，协议 `openai-image`，baseUrl 仍指向
   `…/bridge/v1`。不与文本渠道合并——渠道协议不同，混在一起上游会按 chat 协议发请求。
2. **模型身份用 `providerId::modelId`**：画布只能回一个字符串，执行侧靠分隔符还原成
   `ctx.media.submit({ providerId, modelId })`。没有分隔符时按旧约定整串当 providerId，
   画布自己的模型注册走的就是那条路，不能破坏。
3. **能力配置取最小合规形状**：`size.parameter=aspect_ratio`、默认比例来自模型声明的
   `aspectRatios`（无则 `1:1`）、`maxOutputs=1`、其余维度声明 `supported:false`。
   未声明的能力让画布隐藏控件，比写一个点不动的开关诚实。
4. **写完读回目录**：与文本方向同一套 `classifyProjection`，按 `capability` 分类，只把
   「画布创作页真的看得见」的模型算 usable；文本与图片的结果分开报（`imageProjection` /
   `imageError`），一个方向失败不掩盖另一个方向。
5. **视频暂不投影**：时长/分辨率/操作集合的校验面比图片大，没验证过就写进去只会造出
   「点了必然失败」的条目。等能实测再单独开一条。

## 后果

- 宿主有图片 Provider 时，点一次「让画布用上 Astravia 的模型」即可在画布的 Astravia 分组里
  看到这些模型；没有图片 Provider 时一个都不写，不产生空渠道。
- 图片生成走插件执行器，因此**插件必须在线**（`bridgeExecutorOnline`），否则画布那侧收到
  503 `host-executor-offline`——这与「宿主模型只活在宿主里」的事实一致。
- 参考图（图生图）仍未打通入参：画布的请求只带 prompt/size，这是上游协议面，不在本次范围。

## 顺带修正：tool-call 卡一张都没出现

宿主给插件 MCP 的 serverName 是 `plugin-<pluginId>-<localName>`，工具真实名字是
`mcp__plugin-open-ai-canvas-open-ai-canvas__add_node`；我们按 `mcp__open-ai-canvas__…` 注册，
永远匹配不到。现在两种前缀都登记，解析只看 `__` 最后一段。
