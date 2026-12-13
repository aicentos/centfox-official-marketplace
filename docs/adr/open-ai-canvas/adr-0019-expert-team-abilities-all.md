# ADR 0019：影策专家声明 abilities: all，而不是 own

- **状态：** 已接受
- **日期：** 2026-12-13
- **背景：** 插件 `open-ai-canvas` 0.1.62；Astravia Desktop 当前宿主；`@astravia-org/plugin-sdk` 0.3.13

## 问题

影策创作组的专家用 `abilities: "own"` 声明「只用本插件的能力」，这在文档里的含义是
「本插件的能力强制激活」。实际行为不是这样：宿主把 `own` 解析成

```json
{ "selectionMode": "custom", "skills": [], "mcpServers": [], "plugins": ["open-ai-canvas"] }
```

（证据：`~/.astravia/agent-teams/agents/影策导演--*/agent.json`，任何 `own` 专家都是同一形状。）

而宿主的资源筛选把**空数组当作「一个都不允许」**，`null` 才是「全部」：

- `createAgentToolSelection`：`mcpServers: []` → 任何 `serverName` 匹配的 MCP 工具都被拒绝，
  包括插件自己的画布 MCP；
- `selectAgentSkillSource`：`skills: []` → 技能列表被过滤为空。

结果是团队会话里点「影策导演」，本轮工具清单只有文件/终端/团队类，画布工具一个没有；
随包技能也读不到。提示词再怎么写都补不回「工具不在清单里」。

## 决定

1. **四位专家全部声明 `abilities: "all"`**（`plugin.json#agent.agents[].abilities`）。
   `all` 解析成 `selectionMode: "all"`，宿主把选择集当作 `null`，插件 MCP 与随包技能因此可见。
   `strix`、`preset-agent` 等插件专家本来就用 `all`，这是本宿主上经过验证的形状。
2. **不靠提示词打补丁解决问题本身**，但保留降级纪律：导演与团队流水线第一步做工具自检，
   清单里没有画布工具时停下来说明「插件 MCP 未接上」并给出启用路径，不允许声称已落到画布。
3. 把这条经验固化成构建期门禁（`scripts/check-agent-roster.mjs`）：提示词里出现画布工具名的
   专家，`abilities` 必须是 `all`；否则 `npm test` 直接失败。

## 代价

`all` 会让专家继承宿主全部已启用能力（其他插件的工具/MCP）。对「导演」这类要动手的队长，
这是必要的代价；对只交付文字的成员（编剧/分镜/电商视觉），也一并放开——团队纪律由提示词约束
「同一时刻只有队长改画布」，不靠收窄工具来保证。

若宿主后续把 `own` 修正为「plugins 选择集 + null 的 skills/mcpServers」，这里可以改回 `own`，
门禁会允许两种写法（它只要求「用到画布工具时不能用会屏蔽 MCP 的模式」）。

## 已安装用户

宿主在插件更新时不一定重写已落库的专家档案（`revision` 不自动递增）。升级到含本次改动的版本后，
若团队会话仍然看不到画布工具，需在专家设置里把能力改为「全部」，或删除后重新添加该专家。
