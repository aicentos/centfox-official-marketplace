# ADR 0024：媒体桥需要 media.generate，且重启走宿主原语

- **状态：** 已接受
- **日期：** 2026-12-13
- **背景：** 插件 `open-ai-canvas`；桥面板截图里出现 `Plugin permission denied: media.generate`

## 问题一：宿主图片模型同步失败被读成「0 个可用」

桥面板「你的图片模型 → 画布」一栏显示 `0 个图片模型可用` 并附带
`Plugin permission denied: media.generate`。

宿主的 `ctx.media` 是三段权限，不是一个：

| API | 需要的权限 |
| --- | --- |
| `registerProvider` / `listProviders` / `onProvidersChanged` | `media.provider.register` |
| `submit` | **`media.generate`** |

插件只声明了前者。同步时 `listProviders()` 能过，但画布真正发起出图、执行器调用
`ctx.media.submit` 时被拒；错误经 `imageError` 回显，用户看到的是「同步不了」。

决定：声明 `media.generate`；`scripts/check-permissions.mjs` 把 `ctx.media` 拆成
`submit → media.generate` 与其余 → `media.provider.register` 两条规则。

## 问题二：重启时右下角报错

`restart()` 原来是 `stop()` 再 `ensureRunning()`：

- 服务已经停止时，宿主的 `stop()` 会 reject，`stop()` 把它当成 `error.stopFailed` 弹 toast；
- 进程僵死时 `stop()` 等不到退出确认，随后 `start()` 也会失败；
- 失败文案只有「启动失败」，没有原因。

决定：

1. `stop()` 先读状态；已经是 `stopped` 就直接落 idle，不再调用 `stop()`。
2. `restart()` 优先用宿主的 `services.restart(id)`（宿主负责确认旧进程退出），失败才回退
   `stop().catch(ignore)` + `start()`；未安装则回到完整安装路径。
3. 失败用 `error.startFailed` 并带 `describeError`（`code: message`），与「安装失败」区分开。

## 代价

- `media.generate` 与「这个插件能替你花钱出图」是同一条授权；用户会看到它出现在权限清单里。
  这是准确描述，不该藏。
- 重启依赖宿主的 `restart` 语义；旧宿主没有该方法时回退路径仍可用。
