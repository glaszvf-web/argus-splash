# -*- coding: utf-8 -*-
"""把 ChatGPT 官方图标的 PNG 处理成开屏粒子要用的三件资产：
   mark.png      白色图形 + 透明底（给 CSS mask / 中央徽记用）
   mask.png      黑白掩膜（给粒子内部采样用，保留互锁缝）
   contour.json  外轮廓 480 点（给粒子外圈铺边用，和 whale-contour.json 同格式）
"""
import json
import cv2
import numpy as np
from PIL import Image

SRC = r"E:\<workspace>\projects\jarvis-splash\build\chatgpt\src.png"
OUT = r"E:\<workspace>\projects\jarvis-splash\build\chatgpt"
SIZE = 1024
PAD = 26          # 四周留白，跟 whale.png 的构图口径一致


def resample(contour, n):
    pts = contour.reshape(-1, 2).astype(np.float64)
    if len(pts) < 4:
        return pts
    pts = np.vstack([pts, pts[0]])
    d = np.sqrt(((pts[1:] - pts[:-1]) ** 2).sum(axis=1))
    s = np.concatenate([[0], np.cumsum(d)])
    total = s[-1]
    if total <= 0:
        return pts[:-1]
    targets = np.linspace(0, total, n, endpoint=False)
    out = []
    for t in targets:
        i = np.searchsorted(s, t, side='right') - 1
        i = max(0, min(i, len(pts) - 2))
        seg = s[i + 1] - s[i]
        f = 0.0 if seg <= 0 else (t - s[i]) / seg
        p = pts[i] + (pts[i + 1] - pts[i]) * f
        out.append([float(p[0]), float(p[1])])
    return np.array(out)


im = Image.open(SRC).convert('RGBA')
rgb = np.array(im)[:, :, :3]
gray = rgb.mean(axis=2)
# 原图是白底黑线：低于 128 的像素算图形
mask = (gray < 128).astype(np.uint8)

ys, xs = np.where(mask > 0)
if len(xs) == 0:
    raise SystemExit('empty mask')
x0, x1, y0, y1 = xs.min(), xs.max(), ys.min(), ys.max()
w = x1 - x0 + 1
h = y1 - y0 + 1
side = max(w, h)
print('bbox', w, h)

# 正方形画布居中 + 等比缩放
canvas = np.zeros((side, side), np.uint8)
ox = (side - w) // 2
oy = (side - h) // 2
canvas[oy:oy + h, ox:ox + w] = mask[y0:y1 + 1, x0:x1 + 1]

inner = SIZE - PAD * 2
canvas = cv2.resize(canvas, (inner, inner), interpolation=cv2.INTER_AREA)

full = np.zeros((SIZE, SIZE), np.uint8)
full[PAD:PAD + inner, PAD:PAD + inner] = canvas

# 1) mark.png：白色图形 + alpha
alpha = (full * 255).astype(np.uint8)
white = np.full((SIZE, SIZE, 3), 255, np.uint8)
Image.fromarray(np.dstack([white, alpha]), 'RGBA').save(OUT + r'\mark.png')

# 2) mask.png：黑白
Image.fromarray(full * 255).convert('L').save(OUT + r'\mask.png')

# 3) contour.json：最大外轮廓 480 点
contours, _ = cv2.findContours(full, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
contours = sorted(contours, key=cv2.contourArea, reverse=True)
print('contours', len(contours), 'area0', int(cv2.contourArea(contours[0])))
res = resample(contours[0], 480)
doc = {'w': SIZE, 'h': SIZE, 'loops': [{'name': 'outer', 'points': res.tolist()}]}
with open(OUT + r'\contour.json', 'w', encoding='utf-8') as f:
    json.dump(doc, f)
print('loops', len(doc['loops']), 'pts', [len(l['points']) for l in doc['loops']])
