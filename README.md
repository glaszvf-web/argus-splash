# Aemeath Splash · 星辉开屏

一套科幻反应堆风格的启动开场：反应堆点火 → 白光穿越 → 星云与语音问候 → 可点读的 HUD 面板 → 战甲 HUD → 交接给宿主。最初为 DeepSeek Harness 制作，现有通用宿主（DSH/鲸鱼标）与 ChatGPT/Codex 两个外观分支。

## 仓库里有什么

| 路径 | 内容 |
|---|---|
| `src/` | 开屏主流程源码（boot / reactor / transition / nebula / panels / hud / emerge） |
| `plugin/` | DSH 插件版（同源 iframe + 首帧遮罩 + postMessage 交接） |
| `blender/` | 反应堆 / 战甲的 Blender 场景与可重放构建脚本，384 帧 60fps |
| `build/` | 渲染产物、交付视频、语法体检与最终导出 |
| `tools/` | 验证、探针、渲染、导出、打包工具 |
| `deploy/` | 桌面端 / 网页端启动脚本 |
| `docs/` | 设计记录、素材台账、交接与踩坑 |

## 快速开始

- 先看 `deploy/README.md`，里面有双端启动入口；或直接打开 `src/boot/` 下的启动脚本。
- 单页 HTML + 本地小服务，无构建步骤、不需联网；播放完自动交接宿主。
- 属性可在 `config.json` / 页面常量里改宿主程序路径、进程名、入口 URL 与品牌文案。

## 素材与许可

- 许可证：**MITNC-1.0**（MIT + No Claude；SPDX `LicenseRef-MITNC-1.0`），见 [LICENSE](./LICENSE)。
- 内嵌的 Three.js r160 保留原 MIT 许可与 LICENSE 文件。
- 美术资产来源、第三方依赖与公开版改动见 [NOTICE](./NOTICE) 与 `docs/ASSETS.md`。
- 公开版已把表面品牌字样统一改为原创的 AEMEATH 文案；`research/` 下的外部参考图（100MB+）不随仓库发布。

## 致谢

工程、建模、动画与打包由 Aemeath（爱弥斯）与 DeepSeek 模型协作完成；视觉资产部分来自豆包 / ComfyUI 生成与自制渲染。
