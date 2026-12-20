# -*- coding: utf-8 -*-
import glob
import os
import sys
from PIL import Image, ImageDraw

d = sys.argv[1] if len(sys.argv) > 1 else "build/rx42"
out = sys.argv[2] if len(sys.argv) > 2 else "build/shot/rx25_timeline.jpg"
files = sorted(glob.glob(os.path.join(d, sys.argv[3] if len(sys.argv) > 3 else "tk*.png")))
cw = 520
cols = 4
im0 = Image.open(files[0]).convert("RGB")
ch = int(im0.size[1] * cw / im0.size[0])
rows = (len(files) + cols - 1) // cols
W = cols * (cw + 3) + 3
H = rows * (ch + 17) + 3
c = Image.new("RGB", (W, H), (12, 14, 18))
dr = ImageDraw.Draw(c)
for i, f in enumerate(files):
    r, cc = divmod(i, cols)
    x = 3 + cc * (cw + 3)
    y = 3 + r * (ch + 17)
    c.paste(Image.open(f).convert("RGB").resize((cw, ch), Image.LANCZOS), (x, y))
    dr.text((x + 3, y + ch + 2), os.path.basename(f)[2:6], fill=(150, 175, 200))
c.save(out, quality=90)
print("ok", out, c.size, len(files))
