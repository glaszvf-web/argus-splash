"""
把抽出来的参考帧拼成一张总览（contact sheet）。

为什么要这个：三段原版参考动画共 60 帧，逐张翻既慢又记不住顺序；
拼成一张能一眼看出「这一段的视觉语言怎么变」—— 点火是亮的、星云是暗的、
HUD 是满的，都靠横向对比才看得出来。

用法：
    python contact-sheet.py <帧目录> <前缀> <输出图> <列数>
例：
    python contact-sheet.py research/ref-videos v1 build/sheet-v1.jpg 7
"""

import glob
import os
import sys

from PIL import Image, ImageDraw

if len(sys.argv) < 5:
    raise SystemExit("用法: contact-sheet.py <帧目录> <前缀> <输出图> <列数>")

src_dir, prefix, out_path, cols = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])

files = sorted(glob.glob(os.path.join(src_dir, prefix + "-*.png")))
if not files:
    raise SystemExit("没有找到帧: " + os.path.join(src_dir, prefix + "-*.png"))

THUMB_W = 360
thumbs = []
for f in files:
    im = Image.open(f).convert("RGB")
    h = round(im.height * THUMB_W / im.width)
    thumbs.append((os.path.basename(f), im.resize((THUMB_W, h), Image.LANCZOS)))

tw, th = thumbs[0][1].size
rows = (len(thumbs) + cols - 1) // cols
pad = 6
label_h = 15
sheet = Image.new(
    "RGB",
    (cols * (tw + pad) + pad, rows * (th + label_h + pad) + pad),
    (12, 14, 18),
)
draw = ImageDraw.Draw(sheet)

for i, (name, im) in enumerate(thumbs):
    r, c = divmod(i, cols)
    x = pad + c * (tw + pad)
    y = pad + r * (th + label_h + pad)
    sheet.paste(im, (x, y))
    draw.text((x + 2, y + th + 2), name.replace(".png", ""), fill=(150, 220, 255))

os.makedirs(os.path.dirname(out_path) or ".", exist_ok=True)
sheet.save(out_path, quality=88)
print("{} {} frames {}x{}".format(out_path, len(thumbs), sheet.width, sheet.height))
