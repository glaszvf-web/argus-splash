# AEMEATH Splash

一个给自己用的开机仪式：屏幕先亮起反应堆，白光一闪，星云铺开，HUD 一屏一屏亮起，最后把窗口交还给 DeepSeek Harness。

最早只是给 DSH 做的开屏，后来顺手抽象成了一套通用宿主版，又多做了一个 ChatGPT（Codex）版。同一个内核，换个 config 就换一张脸。

![反应堆渲染图](docs/preview/reactor-render.png)

![反应堆核心](docs/preview/reactor-core.png)

![HUD 战甲（公开版已做模糊处理）](docs/preview/armor-hud.png)

![HUD 面罩（公开版已做模糊处理）](docs/preview/visor-hud.png)

## 它长什么样

流程大概是这样：反应堆点火 → 白光穿越 → 丝带星云 + 一句 I'M HERE → 八屏手动点读 → 战甲 HUD → 交接宿主。

- 反应堆、战甲、HUD 用 Blender 5.3 + EEVEE 做的，384 帧 60fps。
- 星云是 Three.js 光带 + 贴弧星尘 + 低频暗纤维雾团，Canvas 手写仪表。
- 语音用 edge-tts 合成后再走 Web Audio 电音链。
- 单页 HTML + 本地小服务，没有构建步骤，也不用联网。

## 怎么跑起来

- 工程本体看 `src/boot/`，里面有桌面端和网页端两个启动脚本。
- 想接到别的宿主前面：看 `deploy/README.md` 与 `config.json`，改宿主进程名、入口地址和品牌文案就行。
- 插件化的 DSH 版本在 `plugin/`，带同源 iframe、首帧遮罩与 postMessage 交接。
- 全部源码在 `src/`、`plugin/`、`tools/`，Blender 工程与可重放脚本在 `blender/`，渲染产物和交付视频在 `build/`。

## 关于致敬，也说清楚一件事

这套开屏的视觉语言，确实是从钢铁侠系列里那种「方舟反应堆 + 全息 HUD」的场面得到的灵感——那种科技感真的很难不喜欢。但 Iron Man、J.A.R.V.I.S.、Stark Industries 这些角色、名称与形象的权利属于迪士尼 / 漫威（Marvel / The Walt Disney Company），和这个仓库没有关系。

所以有几件事要提前讲明：

- 这是一个**非官方、未获授权、纯个人兴趣**的作品，不是漫威的衍生商品，也不该被当成某个官方或盗版仿制开屏的替代品。
- 公开版里，字面的品牌名已经统一换成原创的 `AEMEATH`，两张角色味太重的 HUD 图也做了模糊处理。代码、渲染、动画与其余素材都是自己重做的，没有打包影视截图或任何官方美术文件进这个仓库。
- 如果你要拿它做公开或商用项目，建议把剩下的那点“钢铁侠味”也换成你自己的原创设定，免得撞上别人的版权或商标。

## 素材与许可

- 项目代码、渲染脚本与文档：**MITNC-1.0**（MIT + No Claude，source-available），见 [LICENSE](./LICENSE)。
- 内嵌的 Three.js r160 保留原 MIT 许可与 LICENSE 文件。
- 美术素材来源与第三方依赖见 [NOTICE](./NOTICE) 与 `docs/ASSETS.md`；`research/` 里的网上参考图不随仓库发布。

## 致谢

工程、建模、动画和打包是 Aemeath（爱弥斯）和 DeepSeek 一起磨出来的；部分画面素材来自豆包与 ComfyUI 的生成。没有他们，这件事得再拖两周。
