"""逐帧突变检测：相邻帧平均绝对差，尖峰就是「闪一下 / 跳一下」。
用来定位第一→二、二→三衔接里到底是哪一帧不顺。
"""
import glob, os, sys
from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

SEQ = sys.argv[1] if len(sys.argv) > 1 else r'E:\<workspace>\projects\jarvis-splash\build\live58\seq'
OUT = sys.argv[2] if len(sys.argv) > 2 else r'E:\<workspace>\projects\jarvis-splash\build\shot\jitter58.jpg'
FPS = 30

files = sorted(glob.glob(os.path.join(SEQ, '*.jpg')))
prev = None
vals = []
for i, f in enumerate(files):
    im = Image.open(f).convert('L').resize((240, 135), Image.BILINEAR)
    if prev is not None:
        d = ImageChops.difference(im, prev)
        vals.append((i / FPS, ImageStat.Stat(d).mean[0]))
    prev = im

W, H = 1600, 600
img = Image.new('RGB', (W, H), (6, 12, 20))
dr = ImageDraw.Draw(img)
def F(sz, b=False):
    return ImageFont.truetype(r'C:\Windows\Fonts\msyhbd.ttc' if b else r'C:\Windows\Fonts\msyh.ttc', sz)
CY = (96, 226, 255); AMB = (255, 186, 92); HOT = (255, 120, 90); DIM = (58, 104, 136)
for y in range(0, H, 44):
    dr.line([(0, y), (W, y)], fill=(9, 17, 26))
dr.text((52, 28), 'FRAME-TO-FRAME DIFF  ·  jitter scan', font=F(26, True), fill=CY)
dr.text((52, 66), '每帧与前一帧的灰度平均差；尖峰 = 跳变 / 闪。', font=F(16), fill=DIM)

L, R, TOP, HH = 92, W - 56, 120, 400
dr.rectangle([L, TOP, R, TOP + HH], outline=(22, 50, 72))
tmax = vals[-1][0] or 1
mx = max(v for _, v in vals) or 1
mean = sum(v for _, v in vals) / len(vals)

prevpt = None
for (t, v) in vals:
    x = L + (t / tmax) * (R - L)
    y = TOP + HH - (v / mx) * (HH - 16)
    if prevpt:
        dr.line([prevpt, (x, y)], fill=AMB, width=1)
    prevpt = (x, y)

# 标出超过均值 3 倍的尖峰
for (t, v) in vals:
    if v > mean * 3.0:
        x = L + (t / tmax) * (R - L)
        y = TOP + HH - (v / mx) * (HH - 16)
        dr.line([(x, TOP), (x, TOP + HH)], fill=(90, 40, 34))
        dr.ellipse([x - 3, y - 3, x + 3, y + 3], fill=HOT)

for k in range(0, int(tmax) + 1, 4):
    x = L + (k / tmax) * (R - L)
    dr.line([(x, TOP + HH), (x, TOP + HH + 6)], fill=DIM)
    dr.text((x - 12, TOP + HH + 10), '%ds' % k, font=F(13), fill=DIM)

tops = sorted(vals, key=lambda a: -a[1])[:5]
txt = 'mean %.2f  max %.2f  ·  尖峰 %s' % (
    mean, mx,
    ' / '.join('%.1fs(%.1f)' % (t, v) for t, v in tops))
dr.text((52, H - 44), txt, font=F(16), fill=(150, 205, 230))
img.save(OUT, quality=93)
print('ok', txt)
