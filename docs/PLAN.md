# AEMEATH 开屏启动器 · 工程计划

> 建：2026-11-17 · 工程根：E:\<workspace>\projects\jarvis-splash

## 目标
双击入口 → 反应堆点火 → 白光穿越 → 星云唤醒 → 战甲 HUD → 真实 DSH 工作台。
视觉参考：research/frames/（创作者成品 24 帧）+ 需求原文 docs/brief.md。

## 技术栈（初定）
| 层 | 选型 | 理由 |
|---|---|---|
| 反应堆 / 战甲 HUD | Blender 5.3 场景渲染 | 提示词明确要求，D:\SteamLibrary\...\blender.exe |
| 星云 / 电子屏 | Three.js + WebGL2 | 需要可拖拽、实时语音驱动 |
| 启动器壳 | 待定（Electron / WebView2 / 本地服务+kiosk） | P0 验证后再定 |
| 交接 | 并行启动 DSH → 等窗口可操作 → 淡出交焦点 | 参考 E:\<other>\tools\DragonCodexBoot 的做法 |

## 阶段
- **P0 占位交接**：黑底占位开屏 + ENTER WORKSPACE + 真实拉起 DSH 桌面端 + 淡出。四种情况验收。
- **P1 星云原型**：Three.js 粒子星云，可拖拽旋转/滚轮缩放，形状与渲染分离。浏览器里直接能拖。
- **P2 反应堆**：Blender 场景，三角核心 + 多层机械环 + 分段亮块，从近黑到点亮。
- **P3 电子屏**：八块可点读模块 + 简报语音 + 顶部状态条。
- **P4 战甲 HUD**：左右仪表 + 线稿扫描 + 中央粒子标对位。
- **P5 纯享版**：11 段 4K 60fps 逐帧渲染，1/60 秒时间步。
- **P6 打包**：入口、图标、Esc 跳过、慢加载提示、超时重试。

## 验收（四种情况）
1. DSH 没启动 → 自动拉起并交接
2. DSH 已打开 → 直接衔接现有窗口
3. 加载较慢 → 显示等待提示，不黑屏
4. 用户 Esc → 立刻跳过动画，直接给工作台

## 纪律
- 素材、播放设置、语音、交接逻辑分开维护
- 每阶段先出可看的产物，再往下走
- 视觉审计低于 75 分打回（E:\<assets>\DSH\tools\taste.mjs）
- 工程源码完整落盘，不留只有 exe 的交付

## 参考
- 需求原文：docs/brief.md
- 抽帧：research/frames/
- 可复用参考：E:\<other>\tools\DragonCodexBoot（MIT，窗口交接手感）
- 本地可视化家底：E:\<workspace>\kit\viz、E:\<workspace>\core（hud-bridge v2）
