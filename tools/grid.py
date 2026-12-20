import sys, os, glob
from PIL import Image, ImageDraw

# usage: grid.py out.jpg cols cellw dir1 dir2 ...
out = sys.argv[1]
cols = int(sys.argv[2])
cw = int(sys.argv[3])
dirs = sys.argv[4:]

items = []
for d in dirs:
    for f in sorted(glob.glob(os.path.join(d, '*.jpg'))):
        items.append((os.path.basename(f), f))

if not items:
    print('empty'); sys.exit()

im0 = Image.open(items[0][1])
ch = int(im0.size[1] * cw / im0.size[0])
rows = (len(items) + cols - 1) // cols
pad = 3
W = cols * (cw + pad) + pad
H = rows * (ch + pad + 14) + pad
canvas = Image.new('RGB', (W, H), (14, 16, 20))
dr = ImageDraw.Draw(canvas)
for i, (name, path) in enumerate(items):
    r, c = divmod(i, cols)
    x = pad + c * (cw + pad)
    y = pad + r * (ch + pad + 14)
    im = Image.open(path).convert('RGB').resize((cw, ch), Image.LANCZOS)
    canvas.paste(im, (x, y))
    dr.text((x + 2, y + ch + 1), name.replace('.jpg', ''), fill=(150, 170, 190))
canvas.save(out, quality=88)
print('ok', out, canvas.size, len(items))
