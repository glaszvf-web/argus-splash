# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageDraw

BASE = r"E:\<workspace>\projects\jarvis-splash\build"
FILES = ["v3-0.png","v3-1.png","v3-2.png","v3-3.png","v3-4.png","v3-5.png"]
LABELS = ["0.9s 点火","2.3s 屏逐块亮","4.9s 推镜","6.6s 白光","8.7s 星云","12.7s 点读"]

imgs = [Image.open(os.path.join(BASE,f)).convert("RGB") for f in FILES if os.path.exists(os.path.join(BASE,f))]
TW, TH = 933, 501
COLS, ROWS = 2, 3
canvas = Image.new("RGB", (TW*COLS, TH*ROWS), (4,8,14))
for i, im in enumerate(imgs):
    canvas.paste(im.resize((TW,TH), Image.LANCZOS), ((i%COLS)*TW, (i//COLS)*TH))
d = ImageDraw.Draw(canvas)
for i, lb in enumerate(LABELS[:len(imgs)]):
    x = (i%COLS)*TW + 14
    y = (i//COLS)*TH + 12
    d.rectangle([x-6, y-6, x+130, y+20], fill=(4,12,20))
    d.text((x, y), lb, fill=(160,230,255))
out = os.path.join(BASE, "final-flow.png")
canvas.save(out, quality=92)
print("saved", out, canvas.size, os.path.getsize(out))
