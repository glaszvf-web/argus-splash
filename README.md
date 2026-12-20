# ARGUS Splash

给自己的 DeepSeek Harness 写的一张开机画面。

按下去那一下，先是反应堆的灯一圈圈亮起来，光从屏幕正中漫开，然后是星云、语音里那句 I'M HERE、八屏能自己点着的 HUD，最后把窗口交还给 DSH。说到底，就是想让自己每次开机的时候，先看见点好看的。

后来顺手把它抽象成了不挑宿主的版本，又多做了一张 ChatGPT（Codex）的脸。同一套内核，改 `config.json` 就行。

![反应堆渲染图](docs/preview/reactor-render.png)

![反应堆核心](docs/preview/reactor-core.png)

![HUD 战甲（公开版做过模糊）](docs/preview/armor-hud.png)

![HUD 面罩（公开版做过模糊）](docs/preview/visor-hud.png)

## 里面有什么

- 反应堆、战甲、HUD 都是 Blender 5.3 + EEVEE 现做的，384 帧、60fps，源文件和可重放的脚本都在 `blender/`。
- 星云是 Three.js 光带加贴弧星尘，再叠一层很淡的纤维雾团；仪表盘用 Canvas 手写。
- 语音用 edge-tts 合成，之后走了一道 Web Audio 的电音链。
- 整个页面就一张 HTML 加一个本地小服务，不用构建，也不用联网。

## 怎么跑

`src/boot/` 里有桌面端和网页端两个启动脚本，双击就能看。想把它挂到别的程序前面，读 `deploy/README.md`，改 `config.json` 里的宿主进程名、入口地址和品牌文案。DSH 的插件版在 `plugin/`，带同源 iframe、首帧遮罩和 postMessage 交接。

渲染的结果和几段交付视频在 `build/`，折腾过程中的记录、踩过的坑都在 `docs/`。

## 名字从哪来，以及得说清的一件事

ARGUS 取自古希腊神话里的百眼巨人阿耳戈斯。据说他睡着的时候也总睁着一半眼睛，派去看门、看人、看东西最合适不过。开机画面里盯仪表、报状态的那位，就叫这个名字了。

至于画面里的方舟反应堆、头盔和全息 HUD，那份心动来自钢铁侠系列电影，这点不瞒人。但 **Iron Man、J.A.R.V.I.S.、Stark Industries 这些名称、角色和形象的权利归漫威（Marvel）和迪士尼（The Walt Disney Company）**，这个项目跟两家都没有关系，也不是获得授权的衍生作品。写出来不是为了沾光，是怕有人误会它是从官方或某个盗版资源里扒来的。

所以公开版本做了这些处理：

- 画面里的品牌字样都换成了 ARGUS，不再出现 Stark 之类的名字；
- 两张角色辨识度太高的 HUD 素材做了轻度模糊，文件名也改成了中性的 `armor-hud.png`、`visor-hud.png`；
- 仓库里没有影视截图，也没有官方美术文件，剩下的代码、建模和渲染都是自己重做的。视觉上大概还是能看出是在向那段科幻致敬，但版权上希望跟漫威划清楚。你要是打算公开传播或拿去做商业项目，最好再把剩下的那点影子也换成完全原创的设定。

## 许可与素材

代码、渲染脚本和文档用的是 **MITNC-1.0**（MIT + No Claude，源码可得的非 OSI 许可），全文在 [LICENSE](./LICENSE)。内嵌的 Three.js r160 保持原 MIT，许可文件没动。素材来源、第三方依赖，以及公开版做过哪些删改，都记在 [NOTICE](./NOTICE) 和 `docs/ASSETS.md` 里；`research/` 下那堆从网上收集的参考图没放进仓库。

## 谢谢

工程、建模、动画和打包，是 Aemeath（爱弥斯）和 DeepSeek 一起熬出来的；一部分画面素材来自豆包与 ComfyUI 的生成。
