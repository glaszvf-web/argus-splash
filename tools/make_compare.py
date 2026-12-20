# -*- coding: utf-8 -*-
from PIL import Image, ImageDraw
import os

B = r"E:\<workspace>\projects\jarvis-splash\build"
items = [
    ("seq-204.png",  "BEFORE / flat ring, 8fps frames + CSS scale push"),
    ("anim-f030.png","AFTER / ignition  f030"),
    ("anim-f150.png","AFTER / lit up    f150"),
    ("anim-f300.png","AFTER / push-in   f300"),
]
W = 960
pad, cap_h = 14, 32
imgs = []
for name, cap in items:
    p = os.path.join(B, name)
    if not os.path.exists(p): continue
    im = Image.open(p).convert("RGB")
    h = int(im.height * W / im.width)
    imgs.append((im.resize((W, h), Image.LANCZOS), cap))

cols, rows = 2, (len(imgs) + 1) // 2
hh = imgs[0][0].height
canvas = Image.new("RGB", (pad + cols*(W+pad), pad + rows*(hh+cap_h+pad)), (8, 10, 14))
d = ImageDraw.Draw(canvas)
for i, (im, cap) in enumerate(imgs):
    x = pad + (i % cols) * (W + pad)
    y = pad + (i // cols) * (hh + cap_h + pad)
    canvas.paste(im, (x, y))
    d.text((x+8, y+hh+9), cap, fill=(150, 195, 225))
out = os.path.join(B, "reactor-compare.png")
canvas.save(out)
print("saved", out, canvas.size)
