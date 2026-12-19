# 爆款选题工作台（viral-topic-distill）设计体系

本文件是插件 UI 的设计基线。整体沿用上一版（0.2.18）的简洁卡片设计：扁平、克制、信息密度高；**只有工作台顶部右侧的导航按钮**使用 Apple 风格毛玻璃。不得改变插件面板四角/容器的圆角形式，也不得把整个界面做成一整片毛玻璃。

## 1. 设计原则

1. **整体保持上一版简洁风格**：普通卡片使用宿主 `bg-card`、`border-border`、`rounded-xl / rounded-2xl` 与轻阴影；不要全局覆盖圆角、边框或背景为玻璃效果。
2. **毛玻璃只用于顶部右侧按钮**：工作台顶栏右侧的「首页 / 收藏 / 图文 / 历史记录 / 模型 / 模板库」使用 `.vt-glass-btn`（Apple 风格：半透明底 + `backdrop-filter: blur(24px) saturate(180%)` + 1px 内高光 + 胶囊圆角）；其他按钮、面板、输入框、弹层沿用普通样式。
3. **面板四角默认不变**：不在根容器、侧栏、工作区面板上设置或覆盖圆角；插件宿主面板四角保持宿主/原版形态。
4. **线条克制但整齐**：分隔线统一使用 `border-border` / `divide-*`，纵横交接保持同色同宽，避免半截错位线；不要为了去边框而全局重写 `border-color`。
5. **胶囊化交互**：标签页保持上一版下划线式切换；模版库操作按钮使用 `.vt-pill` 胶囊圆角；勾选逻辑统一为胶囊开关 `Switch`（`role="switch"`），不使用方形 checkbox。
6. **单一强调色**：品牌蓝 `#1638ff` 用于主操作、选中态、链接与进度；其余颜色只表达平台身份和成功/警告/错误语义。
7. **信息密度优先**：面板内部用左右分栏或自适应网格填满横向空间（如出封面面板左侧编辑、右侧图库）；首页平台徽章自动换行，不使用横向滚动条。
8. **不污染画布**：图文导出页/画布保持自身主题与内联样式，不受工作台顶栏玻璃样式影响。

## 2. 样式令牌与作用域

- 所有样式限定在 `.vt-root` 下，写入 `src/style.css`，不污染宿主。
- 基础令牌延续上一版：`--vt-blue: #1638ff`、`--vt-green`、`--vt-amber`；颜色优先使用宿主语义变量 `bg-card`、`text-foreground`、`text-muted-foreground`、`border-border`、`bg-muted/xx`、`bg-[#eef1ff]` / `dark:bg-[#161d45]` 等。
- 顶栏按钮毛玻璃类 `.vt-glass-btn`：
  - 圆角 999px（胶囊）；
  - `background: color-mix(in srgb, var(--card) 58%, transparent)`；
  - `backdrop-filter: blur(24px) saturate(180%)`；
  - 内高光 `inset 0 1px 0 rgba(255,255,255,.30)` + 柔和投影；
  - hover 提高不透明度；active 缩放 0.97；
  - 选中/主要状态 `[data-variant="primary"]` 使用半透明品牌蓝渐变玻璃。
- `@supports` 不支持 `backdrop-filter` 时自动保持普通按钮样式。

## 3. 组件规范

### 3.1 按钮（`src/shared/components/button.tsx`）
- 变体：`primary`（品牌蓝实底）、`secondary`（bg-card + border）、`ghost`（透明底）、`soft`（淡蓝底）、`dark`；圆角 8px（rounded-lg）。
- 尺寸：`sm` 高 28px，`md` 高 40px，`icon` 28×28。
- 纯图标按钮必须有 `aria-label` 或 `title`。
- 仅顶栏右侧导航按钮添加 `className="vt-glass-btn"`。
- 模版库等卡片操作使用 `.vt-pill`（圆角 999px），保持上一轮胶囊化要求。

### 3.2 表单（`src/shared/components/field.tsx`）
- 输入框：`rounded-lg border border-border bg-muted/40`，聚焦品牌蓝边框 + ring。
- 胶囊开关 `Switch`：轨道 40×22、圆角 999px；开启为 `#1638ff`，关闭为 `bg-muted/60`；滑块 16px 白色圆点，过渡 150ms；必须带 `role="switch"`、`aria-checked`、`aria-label`。
- 禁止直接使用可见的 `<input type="checkbox">` / `radio`。

### 3.3 标签页
- 工作台内容标签页保持上一版：底部下划线 + `border-[#1638ff]` 选中态，不使用胶囊分段条。

### 3.4 卡片与列表
- 沿用 `rounded-xl / rounded-2xl`、`border border-border`、`bg-card`、`shadow-sm`。
- 图像使用 `SmartImage`（本地占位封面立即显示 → 真实图加载后无缝替换）。
- 结果卡片（生成图片/视频）按原始比例展示，不强制 `aspect-video` 裁切竖屏内容；说明文字最多两行截断。
- 封面缩略图点击打开全屏灯箱，支持 Esc / 点击遮罩关闭与下载。

### 3.5 平台徽章与图标
- 平台图标走 `PlatformIcon`：YouTube / TikTok / Reddit / X / 小红书 / 抖音 / B 站 / 微信视频号。
- 首页平台徽章使用 `flex-wrap` 自动换行，不出现横向滚动条。
- 平台色：YouTube `#ff0033`、TikTok `#00c2c7`、Reddit `#ff4500`、小红书 `#ff2442`、抖音 `#e5197e`、B 站 `#00a1d6`、视频号 `#fa8c16`。

### 3.6 图文画布与编辑器
- 编辑器外壳沿用普通卡片/条状顶栏样式；画布保留自身配色与内联样式。
- 胶片栏底部为纯图标单行操作条，宽度不足时收纳进「三个粗圆点」菜单。
- 选中整页显示品牌蓝轮廓与 AI 修改面板；点击元素为局部选择。

## 4. 排版与间距

- 字体：`Inter, -apple-system, BlinkMacSystemFont, "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif`。
- 正文 12–13.5px，行高 1.5–1.6；标题 14–18px，字重 700–800。
- 间距阶梯：4 / 8 / 12 / 16 / 20 / 24px；面板内边距 12–16px。
- 数字指标使用等宽字体 `font-mono`。

## 5. 动效与可访问性

- 交互过渡 120–200ms；顶栏玻璃按钮 active 缩放 0.97；开关 150ms。
- 支持 `prefers-reduced-motion: reduce`。
- 焦点可见：`ring-2 ring-[#1638ff]/40` 或 outline。
- 灯箱 `role="dialog" aria-modal="true"`；图标按钮/菜单/开关均有可读标签。

## 6. 实现约束

- 样式只写在 `.vt-root` 作用域下；**不得再添加全局毛玻璃、全局无边框覆盖或全局圆角覆盖**。
- 不使用 Tailwind `@container`（宿主 `@scope` 下失效）；自适应布局使用 ResizeObserver、内联 Grid/Flex 或 `repeat(auto-fit, minmax(...))`。
- 新界面必须处理空态、加载态、错误态与重试，带真实进度（`FlowProgress`），并提供 UI 入口。
- 修改后执行：`npm run check`、`npm test`；发版前同步版本并跑仓库 `node scripts/marketplace.mjs check`、`build`、`node --test tests/*.test.mjs`。
