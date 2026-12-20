# -*- coding: utf-8 -*-
from PIL import Image
import os
SRC = r"E:\<workspace>\projects\jarvis-splash\research\new-videos\A07_18.46s.png"
OUT = r"E:\<workspace>\projects\jarvis-splash\build\ref-hud"
os.makedirs(OUT, exist_ok=True)
im = Image.open(SRC).convert("RGB")
W, H = im.size
print("size", im.size)

# 右侧仪表（参考片最密的一块）
part = im.crop((int(W*0.62), 0, W, H)).resize((int(W*0.38*2), H*2), Image.LANCZOS)
part.save(os.path.join(OUT, "right.png"))
print("right", part.size)

# 左侧（战甲线稿 + 大圆盘）
part = im.crop((0, 0, int(W*0.30), H)).resize((int(W*0.30*2), H*2), Image.LANCZOS)
part.save(os.path.join(OUT, "left.png"))
print("left", part.size)
