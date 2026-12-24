# 离心泵设计工作台（Pump Studio V19.2）

本地离心泵研发工作台技能：DWG 试建、STEP 精确测量、叶轮/泵盖联动改型、水力 CFD、结构试算、选型报价与工程出图。仅作研发草案，不能用于生产放行。

## 安装

- **在线安装**：在 Centfox 能力市场安装本技能，得到技能说明与操作规程（SKILL.md）。
- **安装包**：完整离线包 `Pump-V19.2.zip`（约 238MB）单独下载分发，不进 git 仓库。解压到可写目录后双击 `Check` 自检、`Start` 启动本地工作台，浏览器打开启动输出的 127.0.0.1 链接。

## 环境

macOS Apple 芯片已测试，Windows 未验证。随包 Node 运行时免安装；FreeCAD（原生 FCStd）、Python 建模依赖（参数重建）、OpenFOAM（CFD）为可选环境，自检失败的模块不可宣称可用。

## 输入 / 输出

输入：毫米 DWG/DXF、参数 JSON、可选台架 CSV。输出：STEP/DWG、三维 HTML、仿真/结构报告、报价 CSV、版本 ID 与工作台链接。
