# -*- coding: utf-8 -*-
"""离线复现 ChatGPT 版中央粒子的撒点逻辑（参数与页面一致），输出预览图。
   画法改成"亮度累加"：真实渲染是上千个点反复叠，叠加出来才亮。"""
import json, random
from PIL import Image

PKG = r"E:\<assets>\通用AI插件技能资产包\packages\jarvis-splash-chatgpt\boot\assets"

contour = json.load(open(PKG + r"\chatgpt-contour.json", encoding="utf-8"))
ring = contour["loops"][0]["points"]
xs = [p[0] for p in ring]; ys = [p[1] for p in ring]
minx, maxx = min(xs), max(xs)
miny, maxy = min(ys), max(ys)
ox, oy = (minx + maxx) / 2, (miny + maxy) / 2
sc = max(maxx - minx, maxy - miny) or 1
norm = [((p[0] - ox) / sc, (p[1] - oy) / sc) for p in ring]

mask = Image.open(PKG + r"\chatgpt-mask.png").convert("L")
MW, MH = mask.size
mp = mask.load()

random.seed(11)
pts = []
EDGE_N, INNER_N = 3000, 3400

for i in range(EDGE_N):
    bi = norm[int(i / EDGE_N * len(norm))]
    ek = random.random() * .032
    pts.append((bi[0] * (1 - ek) + (random.random() - .5) * .018,
                bi[1] * (1 - ek) + (random.random() - .5) * .018,
                .92 + random.random() * .20))

ii, guard = 0, 0
while ii < INNER_N and guard < INNER_N * 20:
    guard += 1
    ib = ((random.random()-.5)*.98, (random.random()-.5)*.98)
    inset = 0
    cx = ib[0] * (1 - inset) + (random.random() - .5) * .020
    cy = ib[1] * (1 - inset) + (random.random() - .5) * .020
    px, py = int(round(cx * sc + ox)), int(round(cy * sc + oy))
    if px < 0 or py < 0 or px >= MW or py >= MH:
        continue
    if mp[px, py] < 96:
        continue
    pts.append((cx, cy, .58 + random.random() * .34))
    ii += 1

print("pts", len(pts), "inner", ii, "guard", guard)

SIZE = 512
im = Image.new("RGB", (SIZE, SIZE), (7, 11, 20))
pix = im.load()
# 累加光：每个点把周围 2x2 抬一点，叠出来的密度就是屏幕上看到的亮度
for (x, y, dim) in pts:
    px = int((x + .5) * SIZE)
    py = int((y + .5) * SIZE)
    a = (0.42 if dim > .8 else 0.26) * dim
    for dx in (0, 1):
        for dy in (0, 1):
            qx, qy = px + dx, py + dy
            if not (0 <= qx < SIZE and 0 <= qy < SIZE):
                continue
            r0, g0, b0 = pix[qx, qy]
            pix[qx, qy] = (min(255, int(r0 + 150 * a * 0.55)),
                           min(255, int(g0 + 235 * a * 0.55)),
                           min(255, int(b0 + 255 * a * 0.55)))
im.save(r"E:\<workspace>\projects\jarvis-splash\build\chatgpt\particles-preview.png")
print("saved")
