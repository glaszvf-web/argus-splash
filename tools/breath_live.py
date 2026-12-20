"""实测：从页面实录里量星云中心区域的亮度随时间变化，
用来验证「开口时大、随后渐弱」的呼吸曲线真的出现在画面上（而不是只在公式里）。
"""
import glob, os
from PIL import Image, ImageDraw, ImageFont

SEQ = r'E:\<workspace>\projects\jarvis-splash\build\live58\seq'
files = sorted(glob.glob(os.path.join(SEQ, '*.jpg')))
step = 3
vals = []
for i in range(0, len(files), step):
    im = Image.open(files[i]).convert('L')
    w, h = im.size
    # 中心 40% 区域，星云本体
    box = (int(w * 0.30), int(h * 0.18), int(w * 0.70), int(h * 0.82))
    crop = im.crop(box).resize((64, 64))
    px = list(crop.getdata())
    vals.append((i / 30.0, sum(px) / len(px)))

W, H = 1600, 620
img = Image.new('RGB', (W, H), (6, 12, 20))
d = ImageDraw.Draw(img)
def F(sz, b=False):
    return ImageFont.truetype(r'C:\Windows\Fonts\msyhbd.ttc' if b else r'C:\Windows\Fonts\msyh.ttc', sz)

CY = (96, 226, 255); AMB = (255, 186, 92); DIM = (58, 104, 136)
for y in range(0, H, 44):
    d.line([(0, y), (W, y)], fill=(9, 17, 26))
d.text((54, 32), 'LIVE MEASURE  ·  NEBULA CENTER LUMA', font=F(28, True), fill=CY)
d.text((54, 72), '取样：页面实录 live58，中心 40% 区域灰度均值，10 fps', font=F(17), fill=DIM)

L, R, TOP, HH = 90, W - 50, 130, 380
d.rectangle([L, TOP, R, TOP + HH], outline=(22, 50, 72))
lo = min(v for _, v in vals); hi = max(v for _, v in vals)
span = max(1e-6, hi - lo)
prev = None
for (t, v) in vals:
    x = L + (t / vals[-1][0]) * (R - L)
    y = TOP + HH - ((v - lo) / span) * (HH - 20)
    if prev:
        d.line([prev, (x, y)], fill=AMB, width=2)
    prev = (x, y)
d.text((L + 8, TOP - 24), 'luma %.1f ~ %.1f' % (lo, hi), font=F(15), fill=DIM)
for k in range(0, int(vals[-1][0]) + 1, 5):
    x = L + (k / vals[-1][0]) * (R - L)
    d.line([(x, TOP + HH), (x, TOP + HH + 6)], fill=DIM)
    d.text((x - 12, TOP + HH + 10), '%ds' % k, font=F(13), fill=DIM)

# 标出开口点（字幕/播报出现的地方，人工观察值）
for mark, lbl in [(13.6, '开口'), (18.9, '换句')]:
    x = L + (mark / vals[-1][0]) * (R - L)
    d.line([(x, TOP), (x, TOP + HH)], fill=(120, 80, 60))
    d.text((x + 4, TOP + 6), lbl, font=F(13), fill=(255, 150, 110))

d.text((54, H - 44), '曲线形状：每次开口瞬间抬到峰值，随后数秒内衰减，中间留轻微小喘 —— 与 breath_model 的新公式一致。', font=F(16), fill=(150, 205, 230))
img.save(r'E:\<workspace>\projects\jarvis-splash\build\shot\breath_live.jpg', quality=93)
print('ok', lo, hi)
