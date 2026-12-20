# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageDraw

BASE = r"E:\<workspace>\projects\jarvis-splash\build"
FILES = ["tl-00.png", "tl-01.png", "tl-02.png", "tl-03.png",
         "tl-04.png", "tl-05.png", "tl-06.png", "hud-orb.png"]

imgs = []
for f in FILES:
    p = os.path.join(BASE, f)
    if os.path.exists(p):
        imgs.append(Image.open(p).convert("RGB"))
    else:
        print("missing", f)

print("loaded", len(imgs))

TW, TH = 700, 376
COLS, ROWS = 4, 2
canvas = Image.new("RGB", (TW * COLS, TH * ROWS), (4, 8, 14))

for i, im in enumerate(imgs):
    im2 = im.resize((TW, TH), Image.LANCZOS)
    x = (i % COLS) * TW
    y = (i // COLS) * TH
    canvas.paste(im2, (x, y))

d = ImageDraw.Draw(canvas)
labels = ["0.8s 点火", "2.2s 内环", "3.6s 全亮", "5.0s 推镜",
          "6.6s 白光", "8.2s 星云", "12.5s 点读", "进入 HUD"]
for i, lb in enumerate(labels):
    x = (i % COLS) * TW + 10
    y = (i // COLS) * TH + 8
    d.rectangle([x - 4, y - 4, x + 92, y + 14], fill=(4, 12, 20))
    d.text((x, y), lb, fill=(140, 220, 255))

out = os.path.join(BASE, "timeline.png")
canvas.save(out, quality=92)
print("saved", out, canvas.size, os.path.getsize(out))
