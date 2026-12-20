import os
from PIL import Image, ImageDraw, ImageFont, ImageFilter

W, H = 1600, 900
BG = (5, 10, 18)
CY = (96, 226, 255)
AMB = (255, 186, 92)
DIM = (58, 104, 136)

img = Image.new('RGB', (W, H), BG)
d = ImageDraw.Draw(img)

# 网格底纹
for x in range(0, W, 64):
    d.line([(x, 0), (x, H)], fill=(9, 17, 26))
for y in range(0, H, 64):
    d.line([(0, y), (W, y)], fill=(9, 17, 26))

def F(sz, bold=False):
    p = r'C:\Windows\Fonts\msyhbd.ttc' if bold else r'C:\Windows\Fonts\msyh.ttc'
    return ImageFont.truetype(p, sz)

def Fm(sz):
    return ImageFont.truetype(r'C:\Windows\Fonts\consola.ttf', sz)

# 外框四角括号
m = 26
for (cx, cy, sx, sy) in [(m, m, 1, 1), (W-m, m, -1, 1), (m, H-m, 1, -1), (W-m, H-m, -1, -1)]:
    d.line([(cx, cy), (cx + sx*46, cy)], fill=DIM, width=2)
    d.line([(cx, cy), (cx, cy + sy*46)], fill=DIM, width=2)

d.text((64, 54), 'AEMEATH  BOOT SEQUENCE', font=F(34, True), fill=CY)
d.text((64, 100), 'REACTOR v46  /  HANDOFF v3  ·  三阶段开屏 52s', font=F(18), fill=DIM)
d.text((W-330, 60), '2026-11-21  ·  LIVE FEED', font=Fm(18), fill=AMB)

# ---- 左上环形仪表 ----
gx, gy, gr = 250, 330, 132
for r, wdt, col in [(gr, 2, (20, 46, 66)), (gr-16, 1, (16, 36, 52))]:
    d.ellipse([gx-r, gy-r, gx+r, gy+r], outline=col, width=wdt)
# 主弧：84 段刻度
for i in range(84):
    a = i * 4.2857 + 180
    import math
    r1 = gr - 10 if i % 7 else gr - 4
    r2 = gr + 2
    x1 = gx + math.cos(math.radians(a)) * r1
    y1 = gy + math.sin(math.radians(a)) * r1
    x2 = gx + math.cos(math.radians(a)) * r2
    y2 = gy + math.sin(math.radians(a)) * r2
    d.line([(x1, y1), (x2, y2)], fill=(40, 96, 128) if i % 7 else CY, width=1)
cent = F(30, True)
d.text((gx-52, gy-34), '84.0', font=cent, fill=(18, 34, 48))
d.text((gx-52, gy-34), '84.0', font=cent, fill=CY)
d.text((gx-26, gy+8), 'DEG VIEW', font=Fm(15), fill=DIM)
d.text((gx-72, gy+74), '正圆正视 · 无自转', font=F(17), fill=(148, 214, 236))

# ---- 中上：三阶段矩阵卡 ----
cards = [
    ('STAGE 01  REACTOR', '六芒星骨架 · 8 大扇块 · 静止', 'ANGLE Δ 0.00°', CY),
    ('STAGE 02  NEBULA', '32 带轴绸带 · 8400 纤维 · 全量', 'SCALE 1.000', CY),
    ('STAGE 03  HANDOFF', '收拢 1→0.54 · 亮度 1→0.58 · 2.2s', 'PARTICLES 450→156', AMB),
]
cw, ch = 352, 150
for k, (t1, t2, t3, col) in enumerate(cards):
    x = 452 + k * (cw + 26)
    y = 262
    d.rectangle([x, y, x + cw, y + ch], outline=(26, 58, 82), width=1)
    d.rectangle([x, y, x + 4, y + ch], fill=col)
    d.text((x + 20, y + 16), t1, font=Fm(16), fill=col)
    d.text((x + 20, y + 52), t2, font=F(19), fill=(178, 226, 244))
    d.text((x + 20, y + 96), t3, font=Fm(17), fill=(120, 176, 206))

# ---- 左下终端日志 ----
lx, ly = 64, 470
d.text((lx, ly), 'ENGINE LOG', font=Fm(17), fill=DIM)
logs = [
    ('[reactor]', 'cam drift removed  ->  0 azimuth change'),
    ('[render]', '384 frames  1600x900  16 samples  OK'),
    ('[layout]', 'cam locked d=6.0  ->  device ~85% frame height'),
    ('[handoff]', 'star nebula: scale 1->0.54  brightness 1->0.58'),
    ('[handoff]', 'whale enters at 2.4x  ->  crossfade, no pop'),
    ('[perf]', 'hud DOM prebuilt before blend (no 1-frame stall)'),
    ('[perf]', 'shell particles 450 -> 156 as scale shrinks'),
]
for i, (tag, msg) in enumerate(logs):
    yy = ly + 34 + i * 27
    d.text((lx, yy), tag, font=Fm(15), fill=AMB)
    d.text((lx + 108, yy), msg, font=Fm(15), fill=(126, 186, 214))

# ---- 右下数据轨道 ----
tx, ty, tw = 1030, 500, 516
d.text((tx, ty), 'HANDOFF CURVE', font=Fm(17), fill=DIM)
pts = []
import math as M
for i in range(0, tw + 1, 4):
    p = i / tw
    sq = p / 0.45 if p < 0.45 else 1.0
    sq = sq * sq * (3 - 2 * sq)
    fq = 0 if p < 0.35 else (p - 0.35) / 0.65
    fq = fq * fq * (3 - 2 * fq)
    sx = tx + i
    sy = ty + 130 - (1 - 0.46 * sq) * 90
    pts.append((sx, sy))
d.line(pts, fill=CY, width=3)
ptsB = []
for i in range(0, tw + 1, 4):
    p = i / tw
    fq = 0 if p < 0.35 else (p - 0.35) / 0.65
    fq = fq * fq * (3 - 2 * fq)
    ptsB.append((tx + i, ty + 130 - (1 - fq) * 90))
d.line(ptsB, fill=AMB, width=2)
d.text((tx, ty + 150), '/ 青 星云尺度   / 琥珀 星云不透明度', font=F(15), fill=DIM)

# 右下四角小十字
for (px, py) in [(tx - 14, ty + 128), (tx + tw + 4, ty + 128)]:
    d.line([(px - 6, py), (px + 6, py)], fill=DIM, width=1)
    d.line([(px, py - 6), (px, py + 6)], fill=DIM, width=1)

# ---- 底部状态条 ----
by = H - 62
d.line([(64, by), (W - 64, by)], fill=(26, 58, 82), width=1)
d.text((64, by + 14), 'STATUS  NOMINAL   ·   0 ROTATION   ·   FACE-ON   84°   ·   HANDOFF 2.2s', font=Fm(16), fill=(140, 200, 228))
d.text((W - 380, by + 14), 'FRAME 1528×900  ·  60 FPS', font=Fm(16), fill=AMB)

# 发光层
glow = img.filter(ImageFilter.GaussianBlur(11))
img = Image.blend(img, glow, 0.22)
out = r'E:\<workspace>\projects\jarvis-splash\build\shot\hud_v46.jpg'
img.save(out, quality=92)
print(out)



