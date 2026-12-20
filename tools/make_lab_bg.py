"""生成第二阶段实验室背景图（2026-11-21）

原图是那间 Aemeath Industries 工坊的正面透视图：天花板环、左右屏、地面发光环。
直接当背景会出两个问题：
  1. 太亮太花，星云压不住它 —— 观众的注意力会被一排排屏和纽约夜景吃掉；
  2. 全屏挂 filter 每帧都要走一次合成，blend 阶段必然掉帧。
所以一律在烘焙阶段做完：压暗、轻微虚化做景深、加暗角把四周吞掉、整体向青蓝偏一点。
运行时只是一张静态位图，零滤镜成本。

用法：python tools/make_lab_bg.py
输出：src/boot/assets/stage2-lab.jpg
"""
from PIL import Image, ImageEnhance, ImageFilter
import os

SRC = r"E:\<assets>\Pictures\微信图片_20261121013632_675_1.jpg"
DST = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\stage2-lab.jpg"

im = Image.open(SRC).convert("RGB")
W, H = im.size

# 2.2px：比 2.6 回一点清晰度 —— 地面环和窗框要能读出来，但左右那两排全息屏
# 必须还是「环境」，不能清晰到跟画面上那八块面板抢注意力。
im = im.filter(ImageFilter.GaussianBlur(2.2))

# 整体压暗 + 收一点对比，避免天花板的灯带比星云还白
im = ImageEnhance.Brightness(im).enhance(0.50)
im = ImageEnhance.Contrast(im).enhance(0.94)

# 向青蓝偏：只动一点点，偏多了会像夜视仪
r, g, b = im.split()
r = r.point(lambda v: int(v * 0.93))
g = g.point(lambda v: int(v * 0.985))
b = b.point(lambda v: min(255, int(v * 1.045)))
im = Image.merge("RGB", (r, g, b))

px = im.load()

# 暗角：以画面中央偏上（星云所在位置）为圆心，向外线性吃掉
cx, cy = W * 0.5, H * 0.44
maxd = (W * W * 0.25 + H * H * 0.25) ** 0.5
r0 = maxd * 0.34      # 这个半径以内完全不压
r1 = maxd * 1.02      # 到这里只剩 0.30
for y in range(H):
    dy = y - cy
    dy2 = dy * dy
    # 竖向分区：上半（天花板、窗框上部）当暗场，下半（地面与那圈发光环）当「基座」。
    # 星云落在下半的环上方，所以地面必须有一点点亮，否则读成了「悬在黑里」。
    fy = y / H
    if fy < 0.34:
        seg = 0.45 + 0.55 * (fy / 0.34)
    elif fy < 0.58:
        seg = 1.0
    elif fy < 0.86:
        # 地面段：从 1.0 缓升到 1.34，把反射与地面环找回来
        seg = 1.0 + 0.34 * ((fy - 0.58) / 0.28) ** 1.4
    else:
        # 最下面是被裁掉的前景桌面，不需要存在感
        seg = 1.34 - 0.42 * ((fy - 0.86) / 0.14)
    for x in range(W):
        dx = x - cx
        d = (dx * dx + dy2) ** 0.5
        if d <= r0:
            k = 1.0
        else:
            p = min(1.0, (d - r0) / (r1 - r0))
            k = 1.0 - 0.86 * (p ** 1.15)
        k *= seg
        pv = px[x, y]
        px[x, y] = (min(255, int(pv[0] * k)), min(255, int(pv[1] * k)), min(255, int(pv[2] * k)))

im.save(DST, quality=88, optimize=True)
print("stage2-lab.jpg", im.size, round(os.path.getsize(DST) / 1024), "KB")
