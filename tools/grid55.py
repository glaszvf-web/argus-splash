import os
from PIL import Image, ImageDraw

src = r'E:\<workspace>\projects\jarvis-splash\build\live55\seq'
out = r'E:\<workspace>\projects\jarvis-splash\build\shot\live55_grid.jpg'
idx = [120, 260, 420, 510, 780, 810, 840, 870, 900, 945, 1020, 1120]
cols, cw = 3, 640
ims = []
for i in idx:
    p = os.path.join(src, 'f%05d.jpg' % i)
    if not os.path.exists(p):
        continue
    im = Image.open(p).convert('RGB')
    im = im.resize((cw, int(im.height * cw / im.width)), Image.LANCZOS)
    d = ImageDraw.Draw(im)
    d.rectangle([0, 0, 96, 34], fill=(0, 0, 0))
    d.text((8, 8), '%.1fs' % (i / 30.0), fill=(255, 190, 60))
    ims.append(im)
ch = ims[0].height
rows = (len(ims) + cols - 1) // cols
sheet = Image.new('RGB', (cw * cols, ch * rows), (4, 8, 14))
for k, im in enumerate(ims):
    sheet.paste(im, ((k % cols) * cw, (k // cols) * ch))
sheet.save(out, quality=90)
print(out, sheet.size)
