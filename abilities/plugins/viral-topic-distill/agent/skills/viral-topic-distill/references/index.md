# 参考文档索引（Popost references 适配对照）

本目录把参考项目 `Popost/skills/popost/references/` 的全部主题按本插件能力（`viral_collect` / `viral_topics` / `viral_templates` / `viral_remake_plan` / `viral_generate_media` / `viral_history` + 工作台 UI）改写为可直接执行的手册。「Popost 原文档」列是上游文件，便于追溯；无遗漏。

| 本插件参考文档 | 内容 | Popost 原文档 |
| --- | --- | --- |
| [remake-methodology.md](./remake-methodology.md) | 复刻拆解顺序、目标平台规格、声音处理、连贯性锁、交付自检 | video-replication.md / video-continuity.md / platform-adaptation.md 摘要 |
| [video-replication-playbook.md](./video-replication-playbook.md) | 视频复刻八步流程（检查 → 阅读 → 结构 → 内容 → 台词 → 场景 → 声音 → 交付）与可编辑时间线说明 | video.md、video-step-0-machine.md、video-step-1-read.md、video-step-2-structure.md、video-step-3-content.md、video-step-4-lines.md、video-step-5-scenes.md、video-step-6-voice.md、video-step-7-deliver.md、video-replication.md、video-continuity.md、video-project.md、video-draft-export.md、video-editing.md |
| [video-shot-craft.md](./video-shot-craft.md) | 运镜、场景元素、叠加层特效、音效声音、产品与人物、示例与模板 | video-motion.md、video-scenes.md、video-elements.md、video-overlays.md、video-effects.md、video-sfx.md、video-sound.md、video-product.md、video-performers.md、video-examples.md、video-native-observation.md、video-templates.md |
| [image-post-playbook.md](./image-post-playbook.md) | 图文帖复刻/创作、版式层级、画布编辑约定、系列与通用结构 | create.md、reproduce.md、image-workflow.md、editor-contract.md、imagery.md、social-series.md、scene-templates.md、generic-scenes.md |
| [design-and-platform.md](./design-and-platform.md) | 设计系统、素材架构、字体、各平台规格与安全区 | design-system.md、asset-architecture.md、fonts.md、platform-adaptation.md |
| [quality-review.md](./quality-review.md) | 交付前审查清单与评审口径 | quality-review.md |
| [workflow-and-tooling.md](./workflow-and-tooling.md) | 执行契约、上手引导、模型提供方、画布宿主、项目数据包、视频工具映射 | execution-contract.md、onboarding.md、providers.md、own-services.md、host-editor.md、project-manifest.md、post-bundle.md、video-tools.md |
| [template-catalog.md](./template-catalog.md) | 199 套 Popost 社区模板的单文件目录（由脚本生成） | templates/community/README.md（由 build-template-catalog.mjs 生成） |

> 与 Popost 的差异：本插件不运行 Popost CLI / 云端付费服务，所有解析、方案与媒体生成都复用 Astravia 宿主已配置的能力；上游的渲染管线（Hyperframes、Native Studio）以本插件「图文画布 + 浏览器/FFmpeg 合成 + 剪映草稿」替代。
