# 美术素材台账

> 工程：jarvis-splash · 建：2026-11-18
> 规则：真实素材优先，AI 生成只补缺位。每批都记来源、分辨率、用途，别再用「我记得有张图」这种说法。

## 一、已经到手的

### 1. 反应堆 / 装甲（豆包第一批 · 19 张）

- 落盘：`research/assets/doubao/`
- 清单：`research/assets/doubao/manifest.json`（标题 / 分辨率 / 来源页 / 豆包点评）
- 来源：WallpaperAccess、Inspired Pencil、ArtStation、TurboSquid、HDQWalls、GeekReplicas、StarCine Collectible
- 索引页原件：`C:\Users\<user>\Doubao\chats\2026-11-18\new-chat\星辉战甲方舟反应堆与装甲素材库.html`

命中的关键张：

| 文件 | 分辨率 | 用途 |
|---|---|---|
| `01-MK-VI-三角反应堆-电影级复刻实物正视.jpg` | 4752 × 3168 | 反应堆正视结构基准 |
| `04-高模-PBR-精修渲染-多层机械环.jpg` | 2560 × 1440 | 多层环 + 分段亮块建模参考 |
| `05-同模型线框版-分层解剖.jpg` | 2560 × 1438 | **线框解剖，拆结构用** |
| `06-MK-VI-胸口反应堆-4K-装甲态.jpg` | 3840 × 2160 | 4K 胸口反应堆实拍/剧照 |
| `10-侧立面渲染-看纵深层数.jpg` | 1920 × 1038 | 侧视深层数（做厚度用） |
| `11-Aemeath-Industries-蓝图-含反应堆剖面.jpg` | 1920 × 1080 | **MK6 PROTOTYPE 蓝图 + CG3 ARC GENERATOR 剖面** |
| `13-Iron-Man-Turnaround-正-侧-背-三视图.jpg` | 2500 × 1618 | 全身 Turnaround |
| `15-Mark-III-纯线稿-三视图.jpg` | 1900 × 1342 | **纯线稿三视图（HUD 左侧线稿可直接用）** |
| `19-四视图线稿矢量原件.jpg` | 1024 × 726 | 四视图线稿（有水印，备选） |

### 2. 全息界面 / HUD（豆包第二批 · 10 张）

- 落盘：`research/assets/doubao-hud/`
- 清单：`research/assets/doubao-hud/manifest.json`
- 索引页原件：`C:\Users\<user>\Doubao\chats\2026-11-18\new-chat\AEMEATH全息界面与HUD素材库.html`

| 文件 | 分辨率 | 用途 |
|---|---|---|
| `01-MK42-装甲扫描-HUD-手臂近距.jpg` | 3840 × 2160 | 4K HUD 参考，扫描环 + 数据面板 |
| `02-头盔内环控台-半透明面板全开.jpg` | 2735 × 1864 | 半透明全息面板质感 |
| `03-头盔内人脸-多面板叠加.jpg` | 2048 × 1536 | 多面板叠层关系 |
| `04-AEMEATH-主控台-全要素版.jpg` | 1943 × 1103 | **完整 HUD 设计图：装甲线稿 + 雷达 + 温度盘 + 侧栏** |
| `05-AEMEATH-线框装甲--环形雷达净黑底.jpg` | 1920 × 1080 | 净黑底线稿 + 环形雷达 |
| `08-头盔内视角-左右圆环仪表--中央扫描盘.jpg` | 2735 × 1864 | **跟参考片 HUD 布局最接近的一张** |
| `09-第一人称飞行-城市夜景--透明地球仪.jpg` | 1920 × 816 | 第一人称视角构图 |

### 3. AI 补位（ComfyUI · qwen_image_2.1）

| 文件 | 尺寸 | 用途 | 评价 |
|---|---|---|---|
| `draw-20261118-001210.png` | 1280 × 720 | 三层三角反应堆正视图 | 结构对得上参考，可作补位素材 |
| `draw-20261118-001549.png` | 1280 × 720 | 装甲头盔内视角背景板 | 中间干净、四角青光，细节偏空，需再叠 |
| `draw-20261118-001726.png` | 720 × 1024 | 装甲全身线稿 | 待评 |

### 4. 星云参考（千问 · 10 条 768px）

- 落盘：`research/assets/qianwen/`（由千问写 `fetch_nebula_refs.ps1` 抓取）
- 已知限制：图片搜索只返回 768px 预览，当「密度 / 轨迹 / 色调」参考够用，不能当最终贴图。

## 二、总览图（方便一眼扫）

- `research/assets/overview-doubao.png` —— 反应堆实物 / 线框 / 4K 剧照 / Turnaround
- `research/assets/overview-lineart.png` —— 蓝图 / 纯线稿三视图 / 四视图 / 高模渲染
- `research/assets/overview-hud.png` —— 4K HUD / 头盔内视 / 主控台 / 环仪表

## 三、下载与解析脚本

- `tools/fetch-doubao-assets.mjs` —— 解析豆包素材索引页 HTML，批量拉图并生成 `manifest.json`
  - 用法：`node tools/fetch-doubao-assets.mjs <索引页.html> <输出目录>`
  - 为什么要有它：豆包给的 `aka.doubaocdn.com` 是快照链接会过期，图必须落到工程里

## 四、还缺什么

| 缺口 | 现状 | 计划 |
|---|---|---|
| 反应堆侧视图 / 顶视图 | 只有 `10-侧立面渲染` 一张偏薄 | 让豆包或 ZCode 补；不行就用 Blender 自己建完转视图 |
| 星云高清（2K+） | 千问只拿到 768px | ComfyUI 生成 + 参考片抽帧对密度 |
| 全息屏单元素（雷达/折线/柱状/表格） | 混在整体 HUD 图里 | 从 `04-AEMEATH-主控台` 与 `01-MK42` 裁切提纯 |
| 装甲内视角 | ComfyUI 版偏空 | 参考片 v3 第 9 帧可提取，或用 `08-头盔内视角` 改 |

## 五、下一步

1. 用 `11-Aemeath-Industries-蓝图` 的剖面 + `01` 的正视 + `04` 的环结构，在 Blender 里建反应堆（三层三角 + 多层环 + 分段亮块）。
2. 星云按参考片的亮度/密度曲线调参，并把 768px 参考当目标而非素材。
3. HUD 左侧线稿换 `15-Mark-III-纯线稿` 或从 `05-AEMEATH-线框装甲` 提纯。
