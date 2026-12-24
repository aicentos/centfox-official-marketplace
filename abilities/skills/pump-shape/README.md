# 离心泵设计工作台（Pump Studio V19.2）

本地离心泵研发工作台技能：DWG 试建、STEP 精确测量、叶轮/泵盖联动改型、水力 CFD、结构试算、选型报价与工程出图。仅作研发草案，不能用于生产放行。

## 安装

- **在线安装**：Centfox 能力市场直接安装精简包（核心脚本 + studio + CAD wasm，归档约 18MB），无需再下 238MB 完整包。
- **启动**：`node check-env.cjs` 检测本机环境，`node start.cjs` 启动本地工作台，浏览器打开输出的 127.0.0.1 链接。

## 环境

必需本机 Node.js >= 18（不再随包运行时）。可选：Python3 建模依赖、OpenFOAM、FreeCAD、libredwg；`check-env.cjs` 逐项检测并给安装提示，缺失只影响对应模块。

## 输入 / 输出

输入：毫米 DWG/DXF、参数 JSON、可选台架 CSV。输出：STEP/DWG、三维 HTML、仿真/结构报告、报价 CSV、版本 ID 与工作台链接。
