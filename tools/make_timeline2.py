# -*- coding: utf-8 -*-
import os
from PIL import Image, ImageDraw

BASE = r"E:\<workspace>\projects\jarvis-splash\build"
FILES = ["f2-00.png","f2-01.png","f2-02.png","f2-03.png","f2-04.png","f2-05.png","f2-06.png","hud-orb.png"]
LABELS = ["0.9s 点火","2.3s 屏亮一半","3.7s 全亮","5.1s 推镜","6.6s 白光","8.6s 星云","12.6s 点读","HUD"]

imgs = []
for f in FILES:
    p = os.path.join(BASE, f)
    if os.path.exists(p):
        imgs.append(Image.open(p).convert("RGB"))

TW, TH = 700, 376
COLS, ROWS = 4, 2
canvas = Image.new("RGB", (TW*COLS, TH*ROWS), (4,8,14))
for i, im in enumerate(imgs):
    canvas.paste(im.resize((TW,TH), Image.LANCZOS), ((i%COLS)*TW, (i//COLS)*TH))

d = ImageDraw.Draw(canvas)
for i, lb in enumerate(LABELS[:len(imgs)]):
    x = (i%COLS)*TW + 10
    y = (i//COLS)*TH + 8
    d.rectangle([x-4, y-4, x+108, y+15], fill=(4,12,20))
    d.text((x, y), lb, fill=(150,225,255))

out = os.path.join(BASE, "timeline2.png")
canvas.save(out, quality=92)
print("saved", out, canvas.size, os.path.getsize(out))
