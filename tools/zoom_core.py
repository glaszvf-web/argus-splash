# -*- coding: utf-8 -*-
from PIL import Image
src = r"E:\<workspace>\projects\jarvis-splash\build\hud-whale5.png"
im = Image.open(src)
w, h = im.size
cx, cy = int(w*0.5), int(h*0.47)
box = (cx-190, cy-150, cx+190, cy+150)
part = im.crop(box)
part = part.resize((part.width*3, part.height*3), Image.LANCZOS)
out = r"E:\<workspace>\projects\jarvis-splash\build\hud-core-zoom.png"
part.save(out)
print("saved", out, part.size)
