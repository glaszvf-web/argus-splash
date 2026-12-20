# AEMEATH 开屏动画 · 项目总册（2026-11-21）

> 这份文档是整条开发线的收口：从需求原点到最终插件包，把**每一段怎么做的、为什么这么做、
> 哪些路走错过、错在哪、怎么验证**全部写下来。目标是：任何人（包括未来的自己）
> 只拿这一个文件 + 一个包，就能把整段开屏重建出来，不必再踩一遍坑。
>
> 写作原则：只写真发生过的事与实测过的数；没验证的猜测一律标注「未验证」。

---

## 目录

1. 这是什么
2. 交付物与版本线
3. 三阶段时间轴（逐段拆解）
4. 子系统详解
5. 性能工程（卡顿是怎么消掉的）
6. 交互设计（为什么必须纯手动）
7. 错误清单与教训（按类别）
8. 从零复现（可执行步骤）
9. 打包与插件化（通用版 / ChatGPT 版）
10. 验收口径与运维
11. 附录：参数表 / 工具表 / 命令表

---

## 1. 这是什么

一个**三阶段开屏**，跑在本地网页上，演完把用户交给工作台（宿主）：

```
① 反应堆点火（Blender 预渲成视频）
        ↓ 推镜 + 纯白场穿越
② 丝带星云 + 「我在这儿」+ 手动点读八块全息屏
        ↓ ENTER / 八屏播完 → 交接
③ 战甲 HUD + 中央粒子标志（鲸鱼 / ChatGPT）+ 真窗口落点对位
```

技术形态：**单页 HTML（内联 CSS/JS，约 15 万字符）+ 一个 40 行的本地 Node 服务**。
没有构建步骤、没有外部依赖网络、不开源包管理器，双击就能跑。

它最初是为 DeepSeek Harness（DSH）做的启动皮，最后抽象成「任意宿主都能挂」的插件：
宿主名、进程名、可执行文件、入口 URL、品牌角标全部走 `config.json`。

---

## 2. 交付物与版本线

### 成片（`E:\Oh wow\`）

| 文件 | 内容 | 说明 |
|---|---|---|
| `贾维斯启动-v95-流畅版.mp4` | 1328 帧 / 30fps / 1528×900 / 22.7MB | 性能优化后的定版成片 |
| `贾维斯启动-v95-分镜验收图.jpg` | 12 格时间点 | 0.6/1.6/3.0/5.0/7.0/9.0/13/20/27.5/31/36/42s |
| `贾维斯启动-v84-反应堆重制.mp4` | 1338 帧 / 44.6s | 优化前基线（用于对比卡顿） |
| `贾维斯启动-v93-流畅版.mp4` | — | 中间版 |

历史版本：v49 / v50 / v51 / v52 / v56 / v48……全部保留在 `E:\Oh wow`，只作回溯，不再维护。

### 插件包（`E:\<assets>\通用AI插件技能资产包\packages\`）

| 包 | 版本 | 说明 |
|---|---|---|
| `jarvis-splash-generic` | 1.0.0 | 通用宿主版，中央粒子是鲸鱼（DSH 标识） |
| `jarvis-splash-chatgpt` | 1.0.0 | ChatGPT 专属版，中央粒子换成 ChatGPT 官方标志 |

两个包各约 6.8MB / 53 个文件，`boot/` 里 50 个文件逐字节相同，差异只有 4 个：
`chatgpt-mark.png`、`chatgpt-contour.json`、`chatgpt-mask.png`、`index.html` 的三处改动。

### 关键版本决策点

| 版本 | 改了什么 | 结果 |
|---|---|---|
| v56 | 五点整改：配色回退、砍星云黑团、反馈/脉搏、反应堆迭代、转场 | 验收通过但不流畅 |
| v84 | 反应堆重制 + 推近入场 + 慢呼吸 + 八屏逐块关 + HUD 绽开 | 方向认可，仍有明显顿挫 |
| v89–v95 | 全链路性能优化（见第 5 节） | longtask 19→0，最大断档 521ms→175ms |

---

## 3. 三阶段时间轴（逐段拆解）

时间轴的写法：页面用 `at(ms, fn)` 排绝对时间点，**不在上一段回调里递归**。
原因很直接 —— 递归写法在录屏高负载下逐级累计，实测能漂 8~10 秒，HUD 直接被挤出成片。

### 3.1 第一阶段：反应堆（0 → 约 6.4s）

| 时刻 | 动作 | 实现要点 |
|---|---|---|
| 0 | 反应堆视频起播 | `assets/reactor-ignite-50.mp4`（1.77MB，43 meshes 预渲） |
| 1167 + i*167（i<6） | 六扇区逐个通电 | `SFX.spark()`，与 Blender 关键帧 `f28+i*4` 对齐 |
| 3400 | 「先生，正在启动系统。」 | 时长 2.38s，说完到 5.78s |
| 5400 | 推镜 `classList.add('pass')` | 画面开始往里推 |
| 6250 | 闪白 `flash` | — |
| 6400 | 白场 `whiteout` + 星云画布提前挂层 | 见 5.4 的「预热」 |

**为什么 sir 挪到 3400**：这句原来播在 4200。但 5400 开始推镜、6400 全屏白场，
如果 2.38 秒的台词 4200 起播，尾巴会被白场盖掉半句 —— 用户听到的就是「只有『先生』，
后半句没声」。提前 800ms，5.78s 说完，留 0.6s 呼吸再进白场。

**反应堆资产的真相**：不是实时 3D，是 Blender 5.3 / EEVEE 渲的 384 帧 60fps，
再压成 1.77MB 的 MP4。`blender\build_reactor_v43.py` 是可重放脚本，
`reactor-tune10.blend` 是场景文件。**它是 0–0.6s 那一段近黑的根源**：
视频起播比时间轴慢约 1.8s，3.0s 那一帧播的其实是它自己的 1.2s 内容。

### 3.2 第二阶段：星云 + 八屏（8.2s → 用户按下 ENTER）

| 时刻 | 动作 | 实现要点 |
|---|---|---|
| 7200 | 丝带先出，散开态 | `NebulaRibbon3`，`setForm(0)` |
| 7500 | 星云淡入 | `fadeIn()`，Energy 慢呼吸 |
| 8200 | 「我在这儿」+ 八屏淡入 | 面板 `pointerEvents` **仍为 none** |
| ≈10000 | 八屏可点（`enablePanels`） | I'M HERE 念完（1.75s + 450ms 余量） |
| 用户点击 | 播该块简报 + 它自己点亮 | 同块正在念时再点 = 按空 |

**八屏的真相**：页面上有两套「八屏」。`#panels`（z=6）才是真正看得见的八块玻璃屏
（`Panel3.create` 生成，`stage.appendChild`）；`#modules`（z=21）是**从来没亮过**的空容器
（`opacity:0`，`.on` 从未被加）。`.p3` 这 8 个元素住在 `#panels` 里。

八块屏既是装饰也是按钮，`defs` 数组定义 8 个模块（简报/反应堆/温度/日志/雷达/航向/通信/工作台），
每块尺寸 270~360 × 124~205，横坐标四档跳，**刻意不齐** —— 齐了就成仪表盘。

配色是硬约束：八块靠**色相**彼此可辨识（c2 深褐金底暖金边、c3 青绿、c4 靛紫、c5 主屏最亮…），
`--h` 分别 0/16/-17/26/0/0/-9/0 度，`filter:hue-rotate(var(--h)) saturate(1.02)`。
**「统一成一色系」被用户明确否决过一次**，属于不可自作主张项。

### 3.3 第三阶段：HUD + 粒子标志 + 交接

| 时刻 | 动作 | 实现要点 |
|---|---|---|
| 按下 ENTER | 8 块屏 `p3Out` 错峰关机 | `closeOrder=[0,5,3,6,1,4,2,7]`，每块 118ms |
| +1800ms | HUD 层点亮 | `hudFrame.classList.add('on')` |
| +2600ms | `runSealAlign()` | 粒子对位推进 |
| handoff 2200ms | 星云塌缩 → 粒子 0.62→1.00 | 交叉溶解，不留跳变 |
| 交接后 | 粒子缩向落点 + 波纹 | 落点从 `dsh-target` 挪回视口中心（见 7.3） |

---

## 4. 子系统详解

### 4.1 反应堆

- 来源：拆参考片（`42959e69…mp4`）结构抽帧 → Blender 重建 → 迭代 v53→v60。
- 形状语言：宽黑井 + 白核 + 三阶晶体 + 亮框 + 外侧刻度，34 段小方灯 + 细缝。
- 视频化：43 meshes、384 帧、60fps → 压成 `reactor-ignite-50.mp4`。
- **被否决的方向**：中心白球/白三角过曝、铁饼/铁片、三角外侧整片发光玻璃、三视图线稿式对称感。

### 4.2 白光穿越

- `warp-streaks.js` 画速度线（1.45 秒真实播放窗口）。
- `?warp=0.45` 可把进度钉死，供调参与截图取证 —— 因为页面加载要 2 秒，靠 `wait` 猜时机对不准。
- `flash`（6250）与 `whiteout`（6400）分两步：先推成三角特写，再纯白，最后才是星云。

### 4.3 丝带星云（`render-nebula12.js`）

形态已定稿（用户原话「整体来说还不错」）：

| 参数 | 值 |
|---|---|
| ribbons | 28 |
| 内外两层半径 | `i%3===0` 收进 `0.50~0.72R`，其余 `0.78~1.10R` |
| 金带 | `i%9===4` |
| 主骨架带 | `i%6===0` |
| 中心球团 | `CB_FIB 40` / `CB_N 12` / `CB_SEG 56` / `CB_R = radius*0.285` |
| fibers | 6200 |
| segv | 84 |
| dust | 21000 |
| 线宽 | `uLine 1.44` |

**「黑成一团」的根因**（试过才知道）：不是几何、不是 bloom、不是暗角，
是 WebGL **premultiplied alpha** 把 alpha 堆到 1 —— 于是越叠越黑。

- 修法：常量 `ADD_OPAQUE`，CustomBlending 全 `AddEquation / OneFactor / OneFactor`，
  fragment 里 alpha 改成 `max(max(c.r,c.g),c.b)` 跟随亮度。
- **反向死路**：alpha 完全不写（`blendSrcAlpha:ZeroFactor, blendDstAlpha:OneFactor`）
  → 整张画布全透明、星云直接消失（`build/neb1` 第 #4~#11 帧验证）。

**说话反馈（像真人说话）**：音节包络

- 频率：`2.95 + 0.45*sin(0.73t) + speakEnv*0.35` Hz
- 波形：`sin^2.1` 取瓣
- 每 6.8s 插一次 0.3s 逗号短停（降到 0.12）
- 平滑：`dt*14`；不说话时 `0.86^dt/60` 衰减
- 接到 `uBright / uExpand / bloom / vortex / spin`

**性能参数**：`setPixelRatio(min(dpr,1.0))`；`BLOOM_SCALE = 0.65`（泛光 RT 降到 0.65 倍）；
未激活跳帧 `fade<0.06 → idleN%(fade<0.015?6:3)`。

### 4.4 八屏面板（`panel-v3.js` / `panel-v3.css`）

- 五种实时仪表：`line`（波形）/ `meter`（量程）/ `table`（遥测行）/ `bars`（日志条）/ `radar`（雷达）。
- 每块 78ms 重绘一次，**按块错开 11ms** —— 否则八块同帧到期，一起清画布 + 传纹理，
  就是一次整齐的卡顿。
- dpr 上限 `1.5`（原 2）。八块画布总面积 ×2.25 → ×2.25 的 GPU 内存与上传时间。
- 退场用 `p3Out` 动画（`opacity: var(--op) → 0; transform: scale(.94)`），
  **不能**用 `style.opacity='0'` —— CSS 动画 `fill-mode: both` 对 opacity 的控制权高于 inline style，
  写 inline 完全无效，八块屏会一直亮到 HUD 整层盖上来，那一帧逐帧差 14，就是硬切。

### 4.5 战甲 HUD（`hud-polish.js` + 内联层）

- 中心环 `#core`、刻度环（`repeating-conic-gradient` + radial mask）、
- 引线网 `#hud-web`：8 条「先水平走一段 → 折 90° → 斜接到面板边缘」的曲线，拐点带小圆点。
- 扫描扇 `#core-sweep`：140% 宽锥形光。`runSealAlign` 开头把它 `transition opacity .9s` 淡到 0，
  并在 `p>.45` 时 `core.style.opacity = 1 - .70*((p-.45)/.55)` —— 否则粒子缩到 0.34 倍时
  **糊成一片「雾」**。
- 绽开不再用 `scale(1.03) → 1`，改纯 `opacity 1.05s ease`（少一次重新栅格化）。

### 4.6 中央粒子标志

这是整个项目技术最绕的一段。目标：中央浮着一团**会呼吸的粒子标志**，从星云塌缩里凝聚出来。

| 环节 | 做法 | 为什么 |
|---|---|---|
| 形状源 | `assets/<name>-contour.json`：480 点外轮廓 | 从 PNG 用 cv2 `findContours` + 等弧长重采样 |
| 外圈 | 沿轮廓铺 2600 点（±3.2% 内缩 + 抖动） | 顺序铺，不随机抽样 —— 抽样会把轮廓打散成雾 |
| 内部 | 向内缩 4.5%~38.5% 撒 1800 点 | 形成「外亮内暗」的体积感 |
| 烘焙 | 一次性画进 1024×1024 离屏位图，之后每帧一次 `drawImage` | 逐点 `arc+fill` 单帧 15~28ms，是「图标一缩就卡」的元凶 |
| 动态 | 180 颗高光点继续每帧走位 | 保住「活的」 |
| 浮动 | `whaleFloat 7.5s`：±7px + 1.025 缩放 | 别钉死在中心 |
| 对位 | `coreAlign.p` 0→1，`0.62 → 1.00` 跟进星云塌缩 | 交叉溶解 |

**尺寸坑**：`#core-p` 这块画布以前没有尺寸定义，浏览器给默认 300×150，
粒子按这比例画出来就是一条压扁的带状物 —— 这就是「简陋图标」的根。

**渲染循环坑**：旧版连着 `setTimeout` 又调两次 `bootCoreParticles`，等于三条 rAF 并行、
每帧把标志画三遍 —— 「图标缩小时卡」的直接原因。

### 4.7 ChatGPT 变体（中央标志替换）

只改形状来源，流程一行不动。三件资产：

| 文件 | 生成方式 |
|---|---|
| `chatgpt-mark.png` | 官方描边标志 → 白字形 + alpha，1024×1024，四周留 26px |
| `chatgpt-contour.json` | 同一张图的 `findContours` 最大外轮廓 → 480 点 |
| `chatgpt-mask.png` | 同一张图的灰度掩膜（笔画=255） |

**关键差异**：ChatGPT 标志的笔画只占 36% 面积（鲸鱼实心占 65%），
且内部是**互锁的 S 形描线**。沿用「外轮廓内缩」会把六瓣花填成一整块实心，
那个「结」完全丢失。所以内部点改成：

```
在外接框里均匀撒候选（±0.49）
        ↓ 映射回原图坐标
掩膜该像素亮度 < 96 → 丢弃重撒
        ↓
收进粒子数组（dim 0.58~0.92）
```

并相应把点数从 2600/1800 提到 3000/3400（笔画细，同点数会稀掉一半）。
掩膜加载失败时自动退回老的内缩逻辑 —— 宁可实心一点，也不能整片空着。
离线模拟（`build/chatgpt/sim_particles.py`）验证过：6400 点、内部 3400 填满，
预览图能读出六瓣外形 + 中心六边形结。

**第二批补齐（11-22，用户实机反馈「下面的那还是鱼」）**：
中央那团换了，但另外三处还是鲸鱼 —— 都藏在别的文件里，只搜 `index.html` 会漏。

| 位置 | 原状 | 改法 |
|---|---|---|
| `boot-polish.css` `#enter .ico` | 24px，mask = `dsh-mark.png` | mask 改 `chatgpt-mark.png`，尺寸提到 26px（24px 下互锁线糊成灰团） |
| `boot-polish.css` `#dsh-target` | 32px，交接时左上角对位图标 | mask 改 `chatgpt-mark.png` |
| `core-idle.js` 默认采样图 | `assets/dsh-icon.png` | 新增 `assets/chatgpt-icon.png` 并替换 |

**`chatgpt-icon.png` 为什么要单独做一张**：`core-idle` 的筛点条件是
「alpha > 180 且亮度 < 36%」——它要的是**暗色图形**。`chatgpt-mark.png` 是白字形，
喂进去一个点都取不到；`chatgpt-mask.png` 虽是黑白但背景占 64%，会把整块背景填成方块。
所以拿 mask 取反（`ImageOps.invert`），做成**白底 + 黑字形 + 全不透明**的 1024 方图，
36% 的笔画区域正好被筛出来。

> 教训：换一套标志 = 换「所有出现标志的地方」，不是换「中央那一个」。
> 图标类资源至少要搜四类引用：`index.html` 内联 CSS、外部 css 的 `mask`、js 的采样图路径、
> 以及进入交接时对位用的固定定位元素。

### 4.8 语音链

- 生成：`edge-tts`，音色 `en-GB-RyanNeural`，`rate -8%`，`pitch -2Hz`。
- 九句 + 一句 `miss`；全部预载为 `<Audio>`，`preload='auto'`。
- 电音链（`wireVoiceChain`，**全局唯一一条**）：
  lowshelf 240Hz / +5.0dB → peaking 2600Hz / Q0.9 / +2.5dB → WaveShaper `tanh(x*1.9)` → 
  ring gain 0.86 + 47Hz LFO ±0.06 → master 0.88 → analyser → destination。
  - 为什么每条都要走这条链：八句简报如果干声，跟 AEMEATH 的腔体割裂。
  - 为什么低频从 6.5dB 收到 5.0：太狠会在人声底下垫一层闷响，长句糊成一团。
- 字幕：`subtitles-data.js` 九句，`dur` 是**实测时长**（用 faster-whisper 转写 + 计时），
  字幕停留 = `dur + 500ms`，不写死。
- 自动播放策略：页面无手势时 `play()` 被静默拒绝 → 一次性 `pointerdown/keydown/touchstart`
  里 `AudioContext.resume()`；**不做**静音空放（这批 `<Audio>` 都接进 MediaElementSource，
  muted/volume 绕过 source 节点，空放会九句同时炸出来）。

### 4.9 交接（`serve.mjs` 五个接口）

| 接口 | 作用 |
|---|---|
| `POST /prewarm` `/launch` | 起宿主（开屏还在放反应堆时就先拉起，交接不用干等） |
| `GET /status` | `{ready,title}`，PowerShell 查 `MainWindowHandle` |
| `POST /focus` | `focus.ps1` 把窗口提到前台 |
| `GET /web-url` | 宿主入口 URL（urlFile 最后一行 → webUrl 兜底） |

---

## 5. 性能工程（卡顿是怎么消掉的）

用户最强的诉求只有一句：**整段过场有明显卡顿/顿挫**。定位靠三层证据：

### 5.1 证据链

| 探针 | 输出 | 结论 |
|---|---|---|
| `tools/longtask.mjs`（不开录制的纯净探针） | `{lt:[{t,d}], gaps:[{t,d}]}` | 直接指出「哪一秒、卡多久」 |
| `tools/record-live.mjs`（Page.startScreencast 实时采集） | 每帧 CDP 时间戳 manifest | 逐秒 fps + 断档 |
| `tools/jitter.py` | 相邻帧差均值/尖峰 | 判断「画面是不是突然跳了一档」 |

- 优化前（v84 / longtask87）：**1 个 537ms longtask（28.5s）+ 19 个 rAF 断档**
  （3–4s 一段密集 125–388ms、4.5s 388ms、7.6s 450ms、28.5s 521ms）
- 优化后（longtask88）：**0 longtask + 3 个断档**（2.86s 175ms、26.84s 75ms、31.88s 58ms）
- 成片（v95）：3019 帧，median 8.4ms / p90 20.8 / p99 45.9 / max 1162；
  8–28 秒段 53–70fps

### 5.2 改动清单（按收益排序）

| # | 改动 | 文件 | 收益 |
|---|---|---|---|
| 1 | 泛光 RT 降到 0.65 倍（`BLOOM_SCALE`） | `render-nebula12.js` | 8–28s 从 36–45fps → 53–70fps |
| 2 | 录屏 JPEG quality 94 → 86 | `tools/record-live.mjs` | 采集上限从 35fps 顶到 60fps |
| 3 | 粒子本体一次性烘焙成位图 | `index.html` | 单帧 15–28ms → ~1/7 |
| 4 | 两条并行 rAF 合并成一条 | `index.html` | 去掉三份重复绘制 |
| 5 | 预热 `warmRaster()`（modules / hudFrame / 星云画布） | `index.html` | 消除首帧建层 450ms |
| 6 | 八屏重绘错峰 11ms + 78ms 间隔 | `panel-v3.js` | 去掉「八块同帧到期」的整齐卡顿 |
| 7 | 面板 dpr 2 → 1.5 | `panel-v3.js` | 画布内存/上传时间 ×0.56 |
| 8 | 未激活跳帧扩到 `fade<0.06` | `render-nebula12.js` | 开屏前 3s 少一半 GPU |
| 9 | 八屏退场改 `p3Out` 动画 | `index.html` | 修掉「硬切一帧差 14」 |
| 10 | 扫描扇淡出 + 粒子褪色 | `index.html` | 修掉收尾那团「雾」 |
| 11 | `#scanlines` 加 `scanDrift/scanBreath` | `index.html` | 暗场每帧有像素变化，录制端不判成静止 |
| 12 | HUD 绽开去 `scale` | `index.html` | 少一次重新栅格化 |

### 5.3 剩下的那一处「停」

成片 30s 前后有 0.36–0.5s 采集空洞。页面侧 longtask 判为 0 ——
这是 **screencast 在暗场/合成器重排时采不到帧**，不是页面卡。
实机观看是连续的 0.92s 渐显。这个限制已在交付说明里写明。

### 5.4 预热的三处

```js
warmRaster(el)          // transition:none → opacity .004 → 420ms 后恢复
at(300)   modulesHost   // 画面还是反应堆时先光栅化一次，肉眼无差
at(21000) hudFrame      // 建完 HUD 后 300ms
at(6400)  nebulaCanvas  // 全屏白场时把 WebGL 画布挂进合成树，opacity 压 0
```

星云那张画布第一次「上屏」要新建一层、登记 1600×900 纹理，实测顶出 450ms ——
正好是它该淡入的一刻，观众看到的就是「星云出现时卡一下」。趁白场挂层，观感完全不变。

---

## 6. 交互设计（为什么必须纯手动）

这一节是收工前最后一轮的用户反馈直接换来的，三条铁律。

### 6.1 铁律一：八屏只认手动

**曾经的 bug**：用户点了第一块面板，它播了一遍；8.2 秒之后，它**自己从头又念了一遍第一块**，
然后 02、03……一路念下去。

根因不是逻辑写错，而是**开关接错了线**：

```js
// 旧
var autoMode = /[?&](auto|export)=1/.test(location.search);   // ← export 也算
if (autoMode) startAutoTour();
```

`export=1` 本来只是「录制导出模式」的标记（不弹声音补丁、可降星云密度），
但实机观察时为了那几个开关也带着它 —— 于是自动巡览被误开。
用户看到的一切「自动播放 / 重复播放」，都是这条线接错。

**修法**：拆成两个语义，自动巡览只认显式 `auto=1`：

```js
var tourMode = /[?&](auto|tour)=1/.test(location.search);
```

录制脚本同步改成 `?export=1&auto=1`（`tools/record-live.mjs`），
成片的自动巡览不受影响；实机永远纯手动。

**验证**（`tools/probe-manual.mjs`，窗口推到屏幕外避免人误点）：

```
T+12s  tour=false  live=auto×8  active=0  sirDur=2.35
T+20s  active=0    playing=(none)          ← 没有任何自动巡览
点 01  active=1    brief_01 currentTime=0.46
连点  1.68 → 1.99                          ← 未从头重播
```

### 6.2 铁律二：不抢话

**曾经的 bug**：8.2 秒一到就 `pointerEvents = auto`，但「我在这儿」还要念 1.75 秒。
手指快一点，新点那块立刻把这句话**拦腰掐断**（`stopOthers`），听感就是插话。

**修法**：分两步

```
8200ms  revealPanels()   ← 只是视觉淡入（八块玻璃屏开始显影）
imhere 播完 enablePanels() ← 才给 pointerEvents + 状态栏 + ENTER
```

`playWait` 的兜底窗口也从「时长 + 2500」收到「时长 + 450」：
音频被拦时 ended 永远不来，旧版要白等 4~7.5 秒，这段白等直接决定「多久能点」。

### 6.3 铁律三：连点不重播

同一块正在念的时候再点它，只当按了个空：

```js
var cur = VOICE[d.key];
if (cur && !cur.paused && cur.currentTime > 0.05) { SFX.ping(); return; }
```

---

## 7. 错误清单与教训

按类别整理，每条都注明「现象 → 根因 → 修法」，能直接当避坑手册用。

### 7.1 定位类（最容易白干半天）

| 现象 | 根因 | 修法 / 教训 |
|---|---|---|
| 八屏「逐块关机」完全没生效 | ① 代码打的是**不可见**的 `#modules`；② CSS 动画 `fill-mode:both` 压过 inline `opacity` | 打 `#panels`；改用同源 `p3Out` 动画（`animation` 属性写进去） |
| 改了页面刷新没变化 | serve 早期没有缓存头，浏览器启发式缓存把 `index.html` 存了 | 一律 `Cache-Control: no-store`（现在两个 `serve.mjs` 都默认 no-store） |
| 界面「特别简陋」，中央只有静态图 | `#core-p` 没有尺寸 → 浏览器默认 300×150，粒子被压成带状 | 显式 `width/height:min(46vh,46vw)` |
| 中央粒子层根本没创建 | 挂在 `initHud` 里，某些路径 `undefined` | 抽独立函数 + 定时兜底 |
| 星云加载后整团黑 | premultiplied alpha 堆积 | `ADD_OPAQUE` + alpha 跟亮度走（见 4.3） |

**通用教训**：先证明「这段代码真的被执行了」再改观感。
探针（`window.__xxx` 出口）比肉眼靠谱十倍。

### 7.2 渲染 / CSS 类

| 现象 | 根因 | 修法 |
|---|---|---|
| 环「看着没对齐」 | `@keyframes spinSlow{to{transform:rotate(360deg)}}` 覆盖了元素的 `translate(-50%,-50%)` | 关键帧里把 translate 一起写 |
| 八块屏一起闪一下 | 八个 Panel 同帧到期，一起清画布 + 传纹理 | 相位错开 11ms |
| HUD 出现时跳一帧 | `scale(1.03) → 1` 触发重新栅格化 | 只改 `opacity` |
| 3D 图标缩小时卡 | 每帧重设 `cv.width`（销毁重建整张画布） | 只在真实尺寸变化时重分配 |

### 7.3 动画 / 交互类

| 现象 | 根因 | 修法 |
|---|---|---|
| 粒子「飞到落点」实机变一圈环 | 落点 `dsh-target` 在真窗口左上角，粒子飞过去会和图标错位 | 落点挪回视口中心，波纹也落中心 |
| 八屏播完自动跳第三阶段 | 某版把推进挂在 `playWait` 上 | 推进只在 `handleEnter` 里发生 |
| 图标缩小糊成「雾」 | 粒子缩到 0.34 倍时扫描扇仍在画面中间 | 扫描扇提前淡出 + `p>.45` 粒子褪色 |
| 白光还没退就恢复面板 | 同一帧硬切 | 挪到 8.6s（白光 <0.05 后） |

### 7.4 语音类

| 现象 | 根因 | 修法 |
|---|---|---|
| 点屏没声音 | 只预载了 3 句，`play('brief_0x')` 拿不到对象直接 return | 九句全预载 |
| **「只有先生，后半句没声」** | `sir.mp3` 本体只录了 `"Sir."` 一个词（实测发声 0.1–0.85s），字幕却写了整句 | 同音色重生成 `"Sir, starting up the system."`（2.38s），提前到 3400 起播 |
| 字幕和听到的对不上 | 八屏字幕显示模块名（「近距雷达」），念的是英文简报 | 字幕统一取 `subtitles-data.js` 的真实台词 |
| 九句同时炸出来 | 「静音空放」解锁 —— MediaElementSource 绕过 muted | 只 `resume()`，不空放 |
| 点屏「点了没反应」 | `playWait` guard 兜底 7.5s | 收紧到 `dur + 450` |

### 7.5 录制 / 工具链类

| 现象 | 根因 | 修法 |
|---|---|---|
| 录制脚本直接崩（errno -4058） | 脚本末尾 `spawn taskkill`，PATH 缺 `System32` | 先 `$env:PATH="C:\Windows\System32;C:\Windows;"+$env:PATH` |
| 成片 97fps 但画面崩 | 那次录制 CSS 未加载（不是代码问题），`shot.mjs` 定点截图同页正常 | 高帧率先查「是不是画面错了」 |
| 采集卡在 35fps + 300–500ms 空洞 | JPEG quality 94 一帧编码 25–35ms | 降到 86 |
| 暗场采不到帧 | screencast 对静止画面不发帧 | `#scanlines` 加极缓慢的像素变化 |
| `ffmpeg` 找不到命令 | 不在 PATH | 写全路径 `C:\Program Files\ffmpeg\bin\ffmpeg.exe` |
| 裸 `python` 无 PIL / cv2 | 系统 python 不带库 | 用 `C:\Users\<user>\AppData\Local\Python\pythoncore-3.14-64\python.exe` |
| `ffprobe` 不存在 | 这套 ffmpeg 只带了 `ffmpeg.exe` | 用 `ffmpeg -i ... -f null -` 读 Duration |

### 7.6 环境类

| 现象 | 根因 | 修法 |
|---|---|---|
| Edge 窗口「起不来」 | 新实例被已有实例吞掉 / 窗口被 UAC 安全桌面遮住 | `Start-Process "<url>"` 走默认浏览器；UAC 弹窗要真的关掉 |
| `cu.activate_app` 报 `CU_UNKNOWN_API` | 该 API 不存在 | 用 `EnumWindows` / `Get-Process` 找句柄 |
| `MainWindowHandle` 为空 | 窗口是 0 尺寸的辅助 widget | 枚举找真正窗口，或直接把窗口 `--window-position` 推到屏幕外 |
| 写文件 `No space left on device` | **E 盘 0 字节** | 清 `build/final/_chrome-*` 临时 profile（82 个，释放 80+GB） |
| `Copy-Item vendor -Destination boot\vendor -Recurse` 变成 `vendor\vendor` | 目标目录已存在时的默认行为 | 复制后校验关键路径（这次靠 `vendor/three/build/three.module.js` 404 抓到） |

### 7.7 审美类（用户明确否决，不要再试）

- 中心白球 / 白三角过曝
- 细丝网、绸带乱团、过度纠缠的繁杂形态
- 放大缩小断裂、夸张胀缩
- 面板大块蓝底卡片感、八屏统一成单一色系
- 未点 ENTER 就跳第三阶段
- 铁饼 / 铁片、像 2D 平面动画、三视图线稿式对称感
- 整屏纯白闪、转场卡顿/闪烁
- **任何旋转**
- 星云外围黑成一团

**已接受**：星云当前形态、八屏分色配色、反应堆推近入场方向。

### 7.8 流程类（对自己）

- 用户给观看 URL 带 `export=1` 时，必须意识到这是录制模式标记 ——
  它可能顺带打开别的东西（这次就是它打开了自动巡览）。
- 「拉服务」等于只拉起，不要自己去截图、点击、操作窗口：
  会和用户的实操抢窗口，还会把探针数据污染（`brief_08` 自己播起来就是这么来的）。
### 7.9 布局 / 视口类（2026-11-22 全屏错位）

| 现象 | 根因 | 修法 |
|---|---|---|
| 窗口开播 → 按 F11 全屏，第二阶段八块屏全挤在中左，右侧空出一大片 | `defs` 的 `x/y` 是模块初始化时用 `innerWidth/innerHeight` 算死的绝对值，只算一次，没有 resize 重排 | 补 `ANC` 锚点表（左列认左边距、右列认距右边多少、纵向认屏高百分比）+ `relayout()`；`resize` / `orientationchange` / `fullscreenchange` / `visualViewport.resize` / `ResizeObserver(#app)` 五个入口都挂上 |
| 缩到 1024×700 时同列两块互相压住 | 面板宽高是死的（270~360px），按屏高百分比排 y，屏不够高就必然重叠 | 只缩不放的 `k = min(1, W/900, H/820)`，布局跑虚拟坐标 `(W/k, H/k)`，整层 `scale(k)`；k 恒 ≤1，1920/2560 下不动观感 |
| 探针读到的数据全是旧的：viewport 报 500×320、`__relayoutPanels` 是 undefined | Edge 会散出独立子进程，`browser.kill()` 只杀主进程，孤儿继续占着 9372/9373 调试端口；下一次探针连到旧实例，测的是上一次的页面 | 退出时 `taskkill /PID <主进程> /T /F`，只杀自己这棵树（**绝不能用 `/IM msedge.exe`**，会连用户正在用的浏览器一起关） |
| HUD 探针误报 `orbital` 越界 | `#orbital` 是左下角装饰环，`left:-64px;bottom:-46px` 本来就是故意溢出画面 | 探针把 `orbital` / `orb-canvas` 排除，只查真实容器 |

---

## 8. 从零复现（可执行步骤）

```
1) 起服务
   Start-Process node -ArgumentList "src\boot\serve.mjs" -WorkingDirectory <项目根> -WindowStyle Hidden
   自检：curl http://127.0.0.1:8952/ 应 200

2) 只看开屏、不交接
   http://127.0.0.1:8952/?target=web&nohandoff=1

3) 改完代码做语法校验（三件套）
   node tools/extract-html-js.js
   node --check build/syntax/chunk_03.mjs        # HTML_OK
   node --check src/boot/render-nebula12.js      # 星云
   node --check src/boot/panel-v3.js             # 面板

4) 不开录制的纯净探针（判断卡顿到底在哪）
   node tools/longtask.mjs --sec 30 --click-at 24 --out build/longtaskXX.json

5) 定点截图（不录整段）
   node tools/shot.mjs 12,20,26 diagXX

6) 录成片
   $env:PATH = "C:\Windows\System32;C:\Windows;" + $env:PATH
   Get-CimInstance Win32_Process -Filter "Name='msedge.exe'" | ? { $_.CommandLine -like "*remote-debugging-port=*" } | Stop-Process -Force
   node tools/record-live.mjs --out build/liveNN/frames --sec 43 --click-at 27

7) 重采样到 30fps + 编码
   python tools/resample.py build/liveNN 30
   ffmpeg -y -framerate 30 -i build/liveNN/seq/f%05d.jpg -vf format=yuv420p ^
          -c:v libx264 -crf 18 -preset veryfast -movflags +faststart out.mp4

8) 帧差体检
   python tools/jitter.py build/liveNN/seq build/shot/jitterNN.jpg
```

**注意**：`record-live.mjs` / `shot.mjs` / `longtask.mjs` 结束都会 `spawn taskkill`，
PATH 缺 `System32` 会 ENOENT 崩（帧已写完可用）。

---

## 9. 打包与插件化

### 9.1 通用宿主化做了哪些改动

| 位置 | 改动 |
|---|---|
| `boot/serve.mjs` | 宿主路径/进程名/URL 全部改读 `config.json`；新增 `target` 注入 |
| 注入 | 返回 `index.html` 时在 `</head>` 前插 `window.__BOOT_CFG={brand,host,target}` |
| `boot/index.html` | `TARGET` 支持 `?target=` → `__BOOT_CFG.target` → `'desktop'` 三级回退；`HOST_NAME` 与品牌角标从 `__BOOT_CFG` 取；`#brand-channel` / `#brand-vendor` 加 id |
| `boot/focus.ps1` | 加 `-ProcName` 参数，默认仍是 `DeepSeek Harness` |
| `launcher/start.mjs` | 一条命令：起服务 → 等端口 → 默认浏览器打开 → 撒手（不等播完） |

**通用性的验收标准**：换宿主只改 `config.json` 的 `host` 段，`boot/` 里 0 行改动。

### 9.2 ChatGPT 版差异（7 处）

```
assets/chatgpt-mark.png        白色官方标志 1024，透明底（CSS mask 用）
assets/chatgpt-contour.json    外轮廓 480 点
assets/chatgpt-mask.png        黑白掩膜（笔画=白，内部采样用）
assets/chatgpt-icon.png        反相版：白底黑字形，专给 core-idle 采样
boot/index.html                ① fetch 改 chatgpt-contour
                              ② 内部点改「均匀撒 + 掩膜筛」
                              ③ 中央徽记 CSS mask 改 chatgpt-mark
boot/boot-polish.css           #enter .ico（26px）与 #dsh-target（32px）mask 换 chatgpt-mark
boot/core-idle.js              默认采样图改 chatgpt-icon
config.json                    target:web / brand.channel:CHATGPT / CLOUD / webUrl:chatgpt.com
```

**端口 8953**，与通用版（8952）可同时运行。

**两包共有（不算差异）**：`boot/index.html` 的布局补丁（`ANC` 锚点表 / `relayout` / `fitStage`）两包一字不差，见 7.9。
所以**别拿 `src/boot/index.html` 直接覆盖包内文件**——包里还有 `__BOOT_CFG` 读取、品牌注入和 ChatGPT 掩膜采样段，一覆盖全丢。

### 9.3 包里有什么

```
config.json          宿主与品牌（唯一要改的）
package.json         描述 + meta.diff（变体差异）
启动开屏.cmd          双击
launcher/start.mjs   起服务 + 开窗口
boot/                index.html / panel-v3 / render-nebula12 / hud / sfx /
                     subtitles-data / serve.mjs / focus.ps1 /
                     assets（反应堆视频、HUD 图、语音、粒子轮廓）/ vendor/three
README.md            安装、配置、参数、接口、边界
docs/PROJECT-BOOK…   本文件
```

---

## 10. 验收口径与运维

### 10.1 页面验收（每次改完必跑）

| 项 | 合格线 |
|---|---|
| 语法 | 内联脚本逐段 `node --check` 通过（importmap 那段是 JSON，跳过） |
| 资源 | 页面引用的 24 个 URL 全 200（CSS/JS/图/视频/语音/vendor） |
| 卡顿 | longtask 探针：`lt` 空或 ≤2 且 <100ms；`gaps` ≤3 |
| 交互 | `probe-manual`：T+20s `active=0`；点 01 出声；连点不重播 |
| 语音 | 十句全部有字幕，且字幕与音频实际内容一致 |

### 10.2 运维备忘

- 服务挂了：`Start-Process node -ArgumentList "boot\serve.mjs" -WorkingDirectory <包根> -WindowStyle Hidden`
- 端口占用：通用版 8952、ChatGPT 版 8953；改 `config.json` 即可
- 浏览器拦自动播放：右上角"点击启用声音"，点一次即可（`?export=1` 下不显示）
- **不要删**：`assets/voice/*.mp3`（九句台词）、`reactor-ignite-50.mp4`、`subtitle-data.js`
- **可以删**：`build/` 下所有 `liveNN` / `rxNN` / `nebNN` 帧目录、`_chrome-*` 临时 profile

---

## 11. 附录

### 11.1 台词与实测时长

| key | 中文 | 时长 |
|---|---|---|
| sir | 先生，正在启动系统。 | 2.38 |
| imhere | 我在这儿。 | 1.75 |
| enter | 正在进入工作台。 | 2.47 |
| brief_01 | 史塔克工业简报。各分部状态正常。 | 5.52 |
| brief_02 | 反应堆输出稳定，冷却回路保持中。 | 5.14 |
| brief_03 | 温度遥测在容差内，核心温度正常。 | 5.57 |
| brief_04 | 启动序列完成，所有子系统在线。 | 5.14 |
| brief_05 | 近距扫描无异常，无敌意信号。 | 5.18 |
| brief_06 | 航向已锁定，航线保持稳定。 | 4.15 |
| brief_07 | 通讯阵列已上线，信号强度最佳。 | 5.38 |
| brief_08 | 工作台链路已建立，听候你的指令。 | 5.23 |

### 11.2 工具表（`tools/`）

| 工具 | 用途 |
|---|---|
| `serve.mjs` | 本地服务 + 宿主接口 |
| `record-live.mjs` | 实时录屏（CDP `Page.startScreencast`，quality 86） |
| `longtask.mjs` | 纯净长任务/断档探针 |
| `shot.mjs` | 定点截图 |
| `probe-tr.mjs` | 八屏关机 / 转场探针（读 computed opacity） |
| `probe-manual.mjs` | 纯手动交互探针（自动巡览 / 可点时机 / 连点） |
| `probe-fullscreen.mjs` | 视口三档布局探针（1280×800 / 2560×1440 / 1024×700），读 `#panels` 每块 rect 判贴边/重叠/越界，并对照「事件自动 vs 手动 `__relayoutPanels`」 |
| `probe-stages.mjs` | 阶段 1 反应堆视频是否居中铺满、阶段 3 HUD 容器是否越界 |
| `patch-layout-autofit.mjs` | 把布局补丁定点打进两个插件包的 `boot/index.html`（幂等，CRLF 归一） |
| `probe-links.mjs` | 查引线是否真的摘干净：`#links` 的 display、path / circle 数量、八屏是否还在 |
| `patch-remove-links.mjs` | 摘掉八屏到中心的虚线引线，同步 src 与两包（幂等） |
| `extract-html-js.js` | 内联脚本切块做语法检查 |
| `resample.py` / `jitter.py` | 帧序列重采样 / 帧差体检 |
| `gen_voice.py` | edge-tts 生成台词 |
| `extract_contour.py` | PNG → 480 点外轮廓 json |
| `make_final.py` / `mux_voice.py` | 成片拼接 / 贴音轨 |

### 11.3 关键常量速查

```
# 时间轴（ms）
sir 3400 · pushIn 5400 · flash 6250 · whiteout 6400 · nebula 7200 · imhere 8200
hud +1800 · sealAlign +2600 · handoff 2200

# 星云
BLOOM_SCALE 0.65 · pixelRatio ≤1.0 · ribbons 28 · fibers 6200 · dust 21000
idle: fade<0.06 → 每 3 帧；fade<0.015 → 每 6 帧

# 面板
redraw 78ms · 相位 11ms/块 · dpr 1.5 · p3Out 580ms · closeOrder [0,5,3,6,1,4,2,7] · 间隔 118ms

# 粒子
edge 2600 / inner 1800（鲸鱼）  ·  edge 3000 / inner 3400（ChatGPT）
bake 1024×1024 · 高光点 180 · float 7.5s ±7px
```

---

## 12. 收工交付（2026-11-21 晚）

### 12.1 两包 + 两个 zip

| 包 | 端口 | 中央标志 | 文件数 | 体积 | zip 条目 |
|---|---|---|---|---|---|
| `jarvis-splash-generic` | 8952 | DSH 鲸鱼 | 62 | 7.01 MB | 64 |
| `jarvis-splash-chatgpt` | 8953 | ChatGPT 六瓣标志 | 64 | 6.93 MB | 66 |

zip 与包同目录：`jarvis-splash-generic-20261122.zip`（60 文件 / 62 条目，约 5.0 MB）/ `jarvis-splash-chatgpt-20261122.zip`（64 文件 / 66 条目，约 5.1 MB）；两份 zip 的 SHA256 与校验命令见同目录 `CHECKSUMS-20261122.txt`。
zip 内顶层是包名目录，解压即用，不覆盖任何宿主文件。

### 12.2 AEMEATH-ORIGIN 印记规范

每包 19 个文本文件已打印记（`vendor/` 第三方 MIT 代码与二进制资产不打）：

| 类型 | 形态 | 位置 |
|---|---|---|
| `.js` / `.mjs` / `.css` | `/* AEMEATH-ORIGIN · … */` | 第 1 行 |
| `.html` | `<!-- AEMEATH-ORIGIN · … -->` | 第 2 行（doctype 必须在第 1 行） |
| `.md` | `<!-- … -->` | 第 1 行 |
| `.cmd` | `REM …` | `@echo off` 之后 |
| `.ps1` | `# …` | 第 1 行 |
| `.json` | `"AEMEATH-ORIGIN"` 字段 | 不能写注释，用字段 |

印记本身是注释，不影响加载；`serve.mjs` / `start.mjs` 头注释里的版本名（通用宿主版 / ChatGPT 专属版）随包不同。

### 12.3 收工复核（实际跑过的）

| 项 | 结果 |
|---|---|
| `node --check`（两包 34 个脚本，排除 vendor） | 34 通过 / 0 失败 |
| 内联脚本切块校验（`check-inline-file.js`） | 两包均 exit 0 |
| 页面 | `GET /?target=web` → 200，156,750 B |
| 静态引用 | 14 条全 200（含 `chatgpt-mark.png` 18KB、`reactor-ignite-50.mp4` 1.81MB、`vendor/three.min.js` 594KB） |
| 动态资源 | `chatgpt-contour.json` 16KB、`chatgpt-mask.png` 12KB、`chatgpt-icon.png` 18KB、`chatgpt-mark.png` 18KB、`whale-contour.json` 16KB、九句语音 mp3 全 200 |
| 接口 | `GET /status` → `{"ready":false,"title":""}`；`GET /web-url` → `{"url":"https://chatgpt.com/"}` |
| zip | 条目齐全（config / package / README / launcher / boot/index.html / docs） |
| 端口 | 验完 8953 已停，只留项目的 8952 |

### 12.4 清理口径（哪些能删、哪些别碰）

**删掉**（`build/` 顶层 845 项，逐个走 `Remove-Item -Recurse`）：
- 历次录屏帧序列：`live2…live94`、`rx*`、`neb*`、`v7/v8/v9/v10frames`、`reactor-seq`、`stage3*`、`t12`、`show`
- 截图与美术图：`hud-*.png`、`reactor-v*.png`、`nebula-*.png`、`now-*.png`、`test-*.png`、`sheet-*.jpg`、`quad-*.jpg`、`timeline*.jpg` 等数百张
- 中间视频：`jarvis-boot-v*.mp4`、`reactor-v*.mp4`、`*.mp4.bak`
- 日志/探针：`*.log` / `*.err` / `tst*.log` / `probe` / `chk*` / `_chk*.mjs`
- 临时浏览器 profile：`final/_chrome-profile-*`（82 个，正是当初 E 盘写满 0.00GB 的元凶）

**保留**：
- `build/chatgpt/` —— ChatGPT 标志加工链（`make_mark.py` / `sim_particles.py` / `check-inline-file.js`），文档要复现就靠它；`build/live95` 的 0.6GB 源帧在成片验过之后也删了
- `research/assets`（美术参考 22.6MB）、`research/ref-videos`（参考片 74.1MB）—— 参考源，删了就没法再校形态
- `E:\Oh wow\` 全部成片与分镜图 —— 交付物，永久保留

**结果**：`build` 由 95.4 GB → **0.19 MB**（只剩 `chatgpt/` 的 9 个加工文件；`live95` 源帧在用户确认成片无误后也删了）；`research` 由 189.5 MB → 96.7 MB；E 盘空闲由 83.4 GB → **210.5 GB**（NTFS 延迟回收，删除当时只看到 100 GB 出头，隔一段时间才真正落定）。

> 清理踩坑：`Remove-Item -Recurse` 删这种上万个碎文件的帧序列极慢（4 分钟只走 10 项）。
> 换成 `robocopy <空目录> <目标> /MIR /NFL /NDL /NJH /NJS /NC /NS /NP /R:0 /W:0` 再 `Remove-Item` 目录，
> 一个 150 目录 + 624 散文件的批次几十秒走完。注意 **robocopy 不在 sandbox PATH 里时要写绝对路径**
> `C:\Windows\System32\robocopy.exe`，否则 `The term 'robocopy' is not recognized`。

### 12.5 交接提示（给下一个接手的人）

- 起服务：`Start-Process node -ArgumentList "boot\serve.mjs" -WorkingDirectory <包根> -WindowStyle Hidden`，然后开 `http://127.0.0.1:<port>/?target=web&nohandoff=1`
- **不要带 `export=1`**：那是录制标记，会藏掉"点击启用声音"，历史上还误开过自动巡览
- 换宿主只动 `config.json`；动 `boot/` 就失去"通用"这个卖点
- 改粒子标志：通用版换 `whale-contour.json` + 内缩撒点；ChatGPT 版必须走 `loadMask()` 掩膜筛点（它的笔画是描线不是实心，内缩会糊成实心花）
- 觉得"卡"先跑 `longtask.mjs` 拿数据，不要凭感觉加 `will-change` 或删 bloom

### 12.6 v2 增补：徽记全面收网（11-22）

用户拿实机截图复看，指出 `ENTER WORKSPACE` 左边那颗仍是鲸鱼。这说明「换标志」漏了分散引用 ——
中央那团在 `index.html` 里改过，但小图标在外部 CSS、常驻粒子在独立 js 里。

改动（细节见 4.7 第二批表）：

| 文件 | 改动 |
|---|---|
| `boot/boot-polish.css` | `#enter .ico` mask → `chatgpt-mark.png`，尺寸 24→26px；`#dsh-target` mask 同步替换 |
| `boot/core-idle.js` | 默认采样图 `dsh-icon.png` → 新增的 `chatgpt-icon.png` |
| `boot/assets/chatgpt-icon.png` | 掩膜取反产物：白底黑笔画、全不透明 1024（`core-idle` 的筛点是「不透明且亮度<36%」，喂白字形取不到点，喂掩膜会把 64% 底色填成方块） |
| `boot/index.html` | `boot-polish.css?v=20261122a`、`core-idle.js?v=20261122a` 推版本号破缓存 |

复检：内联脚本 `exit 0`；`boot-polish.css` 12,325 B、`core-idle.js` 11,015 B、`chatgpt-icon.png` 18,761 B 全 200；页面 156,750 B。

**最终包态**：generic 60 文件 / zip 62 条目；chatgpt 64 文件 / zip 66 条目。
**build 收尾**：0.19 MB，只剩 `chatgpt/` 里的 9 个加工文件（`make_mark.py`、`sim_particles.py`、`check-inline-file.js` 与源图/预览）。

### 12.7 全屏错位修复（11-22，用户实机报障）

用户拿 2560×1600 全屏截图报障：第二阶段八块屏「直接变成这样，还固定在他一开始弹出窗口时的位置」。
根因与两层修法见 7.9，两包都已打上补丁（`tools/patch-layout-autofit.mjs`，定点替换三个锚点，不动包里的 `__BOOT_CFG` / `applyBrand` / ChatGPT 掩膜改造）。

**验证矩阵**（两包各跑一遍，只看 rect，不截图）：

| 视口 | 阶段 1 反应堆 | 阶段 2 八屏 | 阶段 3 HUD |
|---|---|---|---|
| 1280×800（窗口） | 居中，`w=1292` 与 `min(100vw,177.78vh)` 一致 | ✓ 左右分列无重叠 | ✓ 容器全在视口内 |
| 2560×1440（全屏） | 居中铺满，`w=2560` | ✓ 右列 `x≈2170`，左列 `x≈34~66` | ✓ `seal-canvas` 100vw/100vh，无越界 |
| 1024×700（压窄） | 居中 | ✓ 整体缩放 `k=0.854` 后仍不重叠 | ✓ |

`node tools/probe-fullscreen.mjs` → PASS（两包）；`node tools/probe-stages.mjs` → PASS。
顺带验证了「事件链路」：`resize` 自动触发后的 rect 与手动 `__relayoutPanels()` 完全一致。

### 12.8 移除八屏引线（11-22，用户要求）

八块屏原本各自向画面中心拉一条虚线（`#links` 里的 SVG `path`，`stroke-dasharray:3 5`，外加端点小圆点），
用户要求第一阶段、第二阶段都不再出现这八条线。

改动（`tools/patch-remove-links.mjs` 对 src 主页面与两包 `boot/index.html` 同步，三处锚点）：

| 位置 | 改动 |
|---|---|
| `#links` CSS | 原 `inset:0` + 中心挖空 `mask-image` 整条规则 → 换成 `#links{display:none}` |
| 建屏循环 | 删掉 `path` / `dot` 的创建与 `d.path` / `d.dot` 赋值，只留面板本身 |
| `relayout()` | 删掉「按新圆心重画 path / 移动 dot」的整段（引线没了就没有重画对象） |

复检：三份 html 内联脚本 `exit 0`；`#links` 计算样式 `display:none`、`path` 0 个、`circle` 0 个、
`#panels` 仍是 8 块、`__relayoutPanels` 仍在（`tools/probe-links.mjs`，两包 PASS）；
`probe-fullscreen` 两包三视口仍 PASS，`probe-stages` 阶段 1 / 3 仍 PASS —— 摘线没有连带伤到布局。

> 注意：`probe-stages.mjs` 原先写死 8952，本次一并改成读 `PROBE_URL`（与 `probe-fullscreen` 一致），
> 否则只能对着用户自己那个 8952 服务测。

---

AEMEATH-ORIGIN · Aemeath 自产资产 · 2026-11-21 / 11-22 · 由「白鸢尾花」的 AEMEATH 开屏项目整理

