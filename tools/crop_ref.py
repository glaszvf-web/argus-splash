# -*- coding: utf-8 -*-
from PIL import Image
import os
SRC = r"C:\Users\<user>\.dsh\attachments\v1\objects\6f\6f64220bf1e3a49859e46a376c6e357b5963f532909a3c5d264471e89eac7c97"
OUT = r"E:\<workspace>\projects\jarvis-splash\build\ref-crop"
os.makedirs(OUT, exist_ok=True)
im = Image.open(SRC).convert("RGB")
print("size", im.size)

# 反应堆圆心 / 半径（先粗定，再微调）
cx, cy, R = 1685, 690, 610

def crop(name, half, scale=2):
    box = (max(0, cx-half), max(0, cy-half), min(im.width, cx+half), min(im.height, cy+half))
    part = im.crop(box)
    part = part.resize((part.width*scale, part.height*scale), Image.LANCZOS)
    p = os.path.join(OUT, name)
    part.save(p)
    print(name, part.size)

crop("A_center.png", 330, 3)     # 中心三角盘 + 灯带
crop("B_core.png", 150, 5)       # 核心
crop("C_ring.png", 610, 1)       # 整圈
