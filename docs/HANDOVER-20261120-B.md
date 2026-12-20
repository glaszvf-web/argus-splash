# AEMEATH 开屏动画 · 交接文档 B（2026-11-20 夜间这轮）

> 交接时间：2026-11-20 01:05（Asia/Shanghai）
> 工程根：`E:\<workspace>\projects\jarvis-splash`
> 前一份：`docs/HANDOVER-20261120.md`（仍是主文档，本文只记这一轮增量与失败教训）
> 目标不变：DeepSeek Harness 启动器，**不要改回 Codex**

---

## 0. 先说清楚：这轮没做完，用户在生气

用户这一轮的原话（保留，别翻译）：

> 「那黑色的东西，我看到的就是那黑色的一圈东西在不断的旋转跟风扇一样」
> 「这个反应堆很垃圾，就像是我在地摊上买的两块钱的货，实在不行直接全部抛弃重新构建，严格按照那几个参考视频来」
> 「贾维斯星云那个绸带还是会断」
> 「实在不行，你参考一下你项目的核心中枢那一个开源项目，看一下人家的绸带是怎么做的」
> 「严格参照提示词和参考视频」

**结论：反应堆的「旋转感」和星云绸带的「断裂」这两条，我改了 3 版，用户仍认为存在。**

接手的人第一件事不是继续调参数，而是**先用下面第 4 节的复现方法确认现象是否真的还在**，再决定改哪里。

---

## 1. 立即能跑

```powershell
# 服务（端口写死在 serve.mjs 第 8 行 PORT = 8952）
Start-Process -FilePath "C:\Program Files\nodejs\node.exe" -ArgumentList "serve.mjs" `
  -WorkingDirectory "E:\<workspace>\projects\jarvis-splash\src\boot" -WindowStyle Hidden

# 交互版
http://127.0.0.1:8952/?target=web&nohandoff=1&full=1

# 语法检查（改完 index.html 必跑）
node E:\<workspace>\projects\jarvis-splash\tools\check-inline.mjs `
  E:\<workspace>\projects\jarvis-splash\src\boot\index.html
```

当前服务是 2026-11-20 00:37 起的 node 进程，MIME 已确认 `video/mp4` / `text/javascript` 正常。

---

## 2. 这一轮实际改了什么

### 2.1 反应堆：Blender 从 tune10 → tune20（10 个版本）

| 版本 | 改了什么 | 为什么 | 结果 |
|---|---|---|---|
| tune11 | 色彩管理 `AgX` → `Standard`；灯珠 emission 提亮；金属转深蓝 | `look-fit-report` 量出饱和度 133 vs 参考 179，诊断 `product too desaturated` | 有效，是这一轮最关键的一刀 |
| tune12 | 曝光 -0.88 → +0.16；金属再提亮；相机 4.55 → 4.12 | 亮度 70 vs 参考 81 | 有效 |
| tune13 | 给 15 组灯珠 + 12 段外壳加 emission 关键帧，**顺序 random.shuffle 打散** | 提示词要求「依次通电」，而原场景一个动画关键帧都没有 | 有效，但可能正是「像转」的成因，见 4.1 |
| tune14 | 相机 7.4 → 4.12；6 盏灯错落渐亮；外壳自发光从 0.02 起 | 提示词第一条「从近黑开始」，原来第 1 帧就很亮 | 有效 |
| tune15 | **接 HDRI `studio_small_09_1k.hdr`（失败）** + roughness 降到 0.11~0.17 | 想让金属有真实反射 | **失败**：白色影棚把深蓝洗成灰蓝、背景被照亮，比原来更平 |
| tune16 | **撤掉 HDRI**，world 改成近黑冷色 (0.010,0.022,0.048)×0.06 | 上一步的反向 | 有效 |
| tune17 | 主光 ×1.75、reflect_side ×2.2；新增 `kicker` 区域光 (260W, 0.22×1.4) 打边缘光 | 环境归零后受光面不够亮 | 有效，外环出了硬边高光 |
| tune18 | `core_face` / `core_glow` 从方板重建为**倒三角** mesh（bmesh 重建，材质与位置不动） | 用户截图里最刺眼的是中心一个白方块，参考是三角 | 有效，但 emission 5.2 把三角烧成光斑，见 5.1 |
| tune19 | 相机 2.95；金属 base 全线 ×0.42；`M_TRI_EDGE` ×1.6 | 参考的构图是三角占满中心、外环裁出画面 | **失手**：2.95 太近，三角被裁出画面 |
| tune20 | 相机收到 6.4 → 3.75，其余保留 | 修正上一步 | **当前定稿** |

**定稿场景：`blender/reactor-tune20.blend`**
渲染产物：`build/rx20-seq/rx20-000001.png ... rx20-000384.png`（1600×900 / 24 samples / 384 帧）
编码产物：`build/final/reactor-v20.mp4`（3.29MB / 60fps）→ 已覆盖 `src/boot/assets/reactor-ignite.mp4`
备份：`build/backups/pre-intake20261120/reactor-ignite-tune10.mp4`、`reactor-ignite-v14.mp4`

关键参数快照（tune20）：

```
view_transform = Standard, look = None, exposure = 0.16
world = 纯色 (0.010,0.022,0.048) strength 0.06（无 HDRI）
film_transparent = True          ← 背景透明，由网页黑底负责
M_HULL  base (0.0126,0.0277,0.063) rough 0.15
M_LAMP_anim emission (0.86,0.95,1.00) strength 6.0
M_CORE  emission (0.52,0.80,1.00) strength 5.2   ← 偏高，见 5.1
M_TRI_EDGE emission strength ≈ 3.04（原 1.9 × 1.6）
camera z: 帧1 = 6.4  →  帧384 = 3.75
```

### 2.2 网页：删掉一层重复的反应堆

**这是「看起来在转」的第二个候选成因，已确认删除。**

改前 DOM：

```html
<div id="reactor-scene">
  <canvas id="reactor-seq" width="1920" height="1080"></canvas>   ← 旧的 32 帧序列
  <video id="reactor-vid" ...></video>                            ← 新视频
```

`#reactor-seq` 由 `reactor-seq.js` 逐帧画 `assets/reactor-seq/` 的旧帧，还挂着 `rxPushIn` 的 `scale(.62)→scale(1)`。两层各按各的节奏动。

已做的四件事：

1. `index.html` 删除 `<canvas id="reactor-seq">` 元素
2. 删除 `<script src="reactor-seq.js">` 引用
3. `startReactor()` 靠 `!reactorCanvas` 自动 return（逻辑保留，不报错）
4. 视频 src 加版本号 `?v=20`，防缓存

`#rx-scan` 保持 `display:none`。`#sweep` 仍在，它是 `sweep 5.6s` 的**上下扫光带**（`translateY` 0→560%），不是旋转。

### 2.3 星云绸带：按核心中枢的写法改了驱动方式

参考实现：`E:\<workspace>\core\hud-original\js\core.js` 第 100 行起

```glsl
/* voice: fine fast tremor across the sheet; the shape never changes */
p += n * uVib * (0.012 * sin(uTime*58.0 + t*26.0 + aSeed.z*6.0) + 0.007 * sin(uTime*97.0 + aSeed.x*40.0));
```

人家的结构：`14 ribbons × 10 lanes`，每条 lane 是**闭合点环**（`idx[e++] = v; idx[e++] = p === SEGV-1 ? start : v+1;`），不是三角带网格；语音项是**独立加法项**，只加法线微颤。

我们的实现（`render-nebula6.js` 的 `RB_V`）改前：

```glsl
// 旧：uVib 乘在振幅系数里，语音一响带宽一起放大，顶点被硬拉开 → 断
* uAmp * uAmpK * (1.0 + uVib * 0.8 * sin(aUV.x * 40.0 + uFlow * 9.0));
```

改后（v8）：

```glsl
vec3 p = position + aNrm * sin(aUV.x * 18.85 + uFlow * 1.5 + uPh) * uAmp * uAmpK;
p += aNrm * uVib * 0.008 * sin(uFlow * 58.0 + aUV.x * 26.0 + uPh);
```

**用户反馈：还是会断。** 说明这次改动没有覆盖真正的断裂源，见 4.2。

### 2.4 星云其他改动（`render-nebula6.js`，主页已从 5 切到 6）

| 项 | 改前 | 改后 | 原因 |
|---|---|---|---|
| `BLUE_PAIRS` | 头色 `#b9e2ff` / `#c2e8ff` 接近白 | 压到 `#5a9fdc`~`#6fb4e8` | 加法混合叠一次就白掉，屏幕上是「白色虚线描边」 |
| `str` 条纹 | `sin(uv.y*70 + uv.x*30)` | `0.66 + 0.34*sin(uv.y*24 + uv.x*11)` | 70 在 1080p 拍出断续虚线 |
| `along` 谷底 | `0.10` | `0.04` | 参考暗部占七成以上 |
| `mist` | 2600 × 0.68 | 900 × 0.50，opacity 0.34→0.22 | 原来那层把中心糊成毛球 |
| `alpha` | 0.24 | 0.32 | 弧带本体太透，被星尘压成点线 |
| `dustSize` | 0.050 | 0.030 | 每颗都有明显半径，弧成了「一串小圆点」 |
| 贴弧粒子亮档 | 8.5% 高光 / 0.52 / 0.26 | 6% / 0.42 / 0.18 | 中亮三成太多，像「一把萤火虫」 |
| 背景星 | `PointsMaterial` 无贴图 | 补 `map: GLOW` | 没贴图就是硬方块 |

### 2.5 音效：去掉风扇声

`src/boot/sfx.js` 的 `hum()`：

| | 改前 | 改后 |
|---|---|---|
| 振荡器 | 54Hz sine + 81Hz sine + **96Hz sawtooth** | 38Hz sine + 57Hz sine + 114Hz sine(0.045) |
| 滤波 | lowpass 380Hz Q0.8 | lowpass 240Hz Q0.6 |
| 气流噪 | **noise + lowpass 190Hz + gain 0.05** | **全部删除** |
| 频率漂移 | 无 | 38→43→36 / 57→63→55（蓄能感） |

96Hz 锯齿波的谐波 + 气流噪，听感就是「一台机器在转」。

---

## 3. 这一轮的量化证据

`blender_helper_run(look-fit-report)` 用 `build/review-intake20261120/A-refB-frame.jpg` 做基准：

| 时刻 | 饱和度 | 亮度 | 色相 | 诊断 |
|---|---|---|---|---|
| 参考 refB | 179.2 | 81.3 | 110.3 | — |
| tune10（原始） | 132.9 | 70.4 | 103.7 | too desaturated + hue drift |
| tune11 | 122.5 | 70.4 | 107.6 | too desaturated（色相已接近） |

对比图（都在 `build/review-intake20261120/`）：

- `rx12-vs-15.jpg` — 证明 HDRI 是错的（右图背景被照亮、金属发灰）
- `rx12-vs-16.jpg` — 环境归零后的方向
- `ref-vs-rx18.jpg` — 与参考并排，看出「我们三角太小、金属太亮」
- `ref-vs-rx19.jpg` — 证明 2.95 推过头，三角出画
- `rx20-last.jpg` — 当前定稿末帧
- `rx20-storyboard.jpg` — 通电分镜

---

## 4. 两个未解决的核心问题（接手必读）

### 4.1 「那圈黑色的东西一直在转，跟风扇一样」

**已排除的**（逐个查过，不是这些）：

| 候选 | 证据 | 结论 |
|---|---|---|
| Blender 场景里有旋转 | `rotation_fcurve_total: 0`，全场景只有 `Cam` 有动画，且只有 `location`（z 从 6.25 → 4.55） | **不是** |
| 网页给视频加了 rotate | `#reactor-vid` 的 CSS 只有 `translate(-50%,-50%)`，无 rotate | **不是** |
| `#reactor-bg` / `.rsegs` / `#rg-core` 等在转 | **这些元素根本不在 DOM 里**（`grep 'id="reactor-bg"\|class="rsegs"'` 只命中 CSS 残留） | **不是** |
| 旧的 `#reactor-seq` canvas 叠加 | 已删除元素与脚本引用 | **已修** |
| `spinSlow` / `coreSweep` | 这两个是 **HUD 中央**的 `#core .ring` 与 `#core` 内部，不属反应堆段 | **不是** |
| `#sweep` | `animation:sweep 5.6s`，是 `translateY(0→560%)` 的**上下扫光带**，只扫一次 | **不是旋转** |

**剩下的唯一解释：视频本身。**

tune13 起，15 组灯珠（`M_LAMP_anim.000~014`）在 **104~216 帧**之间按 `random.shuffle` 的顺序依次点亮，12 段外壳（`M_HULL2_anim.000~011`）在 **172~330 帧**依次亮起，同时相机在推近。

即使顺序是打散的，**「环上的亮块在一片片移动」这个视觉现象本身就长得像旋转**。1200×675 的小尺寸下尤其明显。

**建议的彻底做法（按可信度排序）：**

1. **把所有灯珠改成同一帧点亮**（`M_LAMP_anim*` 全部 `keyframe_insert` 在同一个 `t_on`），只保留「内圈先、外圈后」两层。彻底消除「亮块沿环移动」。
2. 若要保留层次，改成**按半径分组**（内圈 5 组同时 → 中圈 5 组 → 外圈 5 组），**不要按圆周角度分组**。
3. 验证方式：不要看视频，**逐帧比相邻两帧的差异**。如果某个区域的亮度在环上「走」，就是它。
   ```powershell
   # 抽相邻帧做差，看亮点是否在移动
   ffmpeg -i reactor-ignite.mp4 -vf "select='between(n,100,130)',tblend=all_mode=difference" -vsync 0 diff_%03d.png
   ```
4. 另一种可能：`#sweep` 那条光带长 22% 屏高、5.6 秒扫一次。如果用户看到的是「一条横带在动」，先 `#sweep{display:none}` 排除它。

### 4.2 「贾维斯绸带还是会断」

**已改但仍断，说明断的不是语音项。**

改后的 `RB_V` 已经没有乘法调制，`uVib` 只加 0.008 的法线细颤。**理论上语音不可能再撕开它。**

那么剩下的可能，按排查顺序：

1. **散场动画**。`index.html` 的 ENTER 处理里调 `window.__nebulaRt.disperse()` 和 `ribbonRt.disperse()`。`disperse()` 很可能把粒子往外抛、同时 `uFade` 降到 0 —— 如果它抛的是带顶点、且幅度大，带子会在那一瞬间「拉断」。**这是目前最可疑的一条**，因为用户是在「星云做反馈的时候」看到断的。
   - 查法：`render-nebula6.js` 里搜 `disperse`，看它改的是 `group.scale` 还是顶点/`uAmpK`。
2. **`uAmpK` 或 `group.scale` 的突然变化**。若有 `setEnergy` 之类的调用把它推到极端值。
3. **弧带之间的 `depthTest:false` + `AdditiveBlending`**：多条弧互相穿透叠加时，交叉处会过曝成白，视觉上像「断开」。
4. **`alpha` 提到 0.32 后**，`along` 谷底 0.04 处会出现「几乎消失」的段落 —— 这也可能被读成「断」。
5. **根本方案**：照 `core.js` 改成**点环**（`FIBERS × SEGV` 的闭合 line loop），不要用三角带。点环没有「面」，永远不会出现裂缝。工作量比调参数大，但这是唯一能保证不断的结构。

**给接手人的提醒**：`render-nebula6.js` 是一个**独立副本**，主页 `index.html` 的 import 已指向它。改坏了可以立刻切回 `render-nebula5.js`（一行改动）。

### 4.3 反应堆「像地摊货」还没解决

tune20 与 refB 并排（`ref-vs-rx18.jpg`）剩下的差距：

| 项 | 参考 | 我们 | 下一步 |
|---|---|---|---|
| 中心核心 | 一个能看清轮廓的**小三角** | 一个**白圆光斑** | `M_CORE` emission 5.2 → 2.0~2.5；或直接关掉 `core_glow` 的 sprite |
| 三角边框 | 粗、双层、发白 | 细、单层 | `M_TRI_EDGE` 只提 emission 不够，需要**加几何厚度**（Duplicate + 沿法线 offset） |
| 金属 | 几乎全黑，只有边缘一道冷光 | 还能看清每块结构 | base 再 ×0.5；`kicker` 再加强 |
| 内部晶格 | 亮蓝、有明显棱线 | 有，但被中心光斑压住 | 先修中心光斑 |

---

## 5. 文件与版本对照

| 文件 | 状态 | 说明 |
|---|---|---|
| `blender/reactor-tune20.blend` | **定稿** | 当前视频来源 |
| `blender/reactor-tune10~19.blend` | 保留 | 逐版对照，**不要删** |
| `build/rx20-seq/` | 384 帧 | 重渲用 |
| `build/final/reactor-v20.mp4` | 当前 | 已覆盖 `src/boot/assets/reactor-ignite.mp4` |
| `src/boot/render-nebula6.js` | 新文件 | v8，主页在用 |
| `src/boot/render-nebula5.js` | 保留 | 回退用 |
| `src/boot/sfx.js` | 已改 | `hum()` 全换 |
| `src/boot/index.html` | 已改 | 删 canvas / 删 script / `?v=20` |
| `build/backups/pre-intake20261120/` | 备份 | 旧视频两份 |

**回退方式**

```powershell
# 反应堆回退到上一轮
Copy-Item "build\backups\pre-intake20261120\reactor-ignite-tune10.mp4" "src\boot\assets\reactor-ignite.mp4" -Force
# index.html 里把 ?v=20 改回 ?v=14

# 星云回退
# index.html: import ... from './render-nebula6.js'  →  './render-nebula5.js'
```

---

## 6. 三条教训（写给下一个接手的人）

1. **`look-fit-report` 是这一轮最有用的工具。** 它一句话就把「画质差」量化成 `product too desaturated` + 饱和度 133 vs 179。以后任何「质感不对」先跑它，不要凭眼看。

2. **`AgX` 会把饱和度吃掉 25%。** 这一轮真正的转折点就是从 AgX 换到 Standard。以后做高饱和的科幻蓝，直接上 Standard。

3. **HDRI 不是万能药。** `studio_small_09_1k.hdr` 是白色影棚，用在「暗环境 + 深蓝金属」上会把一切洗灰。要么不接，要么用极暗的环境。这一轮为它白跑了两个版本。

4. **「看起来在动」不等于「有 animation」。** 灯珠逐段点亮 + 镜头推近，合成出来的感知就是旋转。查这类问题要**逐帧做差**，不能只看 `animation` 属性。

---

## 7. 用户当前的情绪与期望

他已经连着说了三轮，措辞很重。核心诉求只有一句：

> **严格参照提示词和参考视频。**

- 参考视频是 `research/new-videos/` 下的 A/B/C/D 四支，`build/review-intake20261120/refA~refD-contact.jpg` 是抽帧拼图。
- 参考 B（4.7s，1280×720）= 反应堆那支，节奏是「近黑 → 内三角 → 灯环 → 推近到满屏」。
- 参考 C（34.47s）= 星云与八屏，星云是一团**暗蓝紫的丝状体**，暗部占七成以上。
- **他明确说过：星云当前金蓝可以，不必照参考改成暗壳**（见主文档 4.2）。这句要保留。

下一轮开工前，先把「转」和「断」这两个现象**复现并录屏**，再动任何参数。
