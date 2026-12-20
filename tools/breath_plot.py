import json, os
from PIL import Image, ImageDraw, ImageFont

rows = json.load(open(r'E:\<workspace>\projects\jarvis-splash\build\breath_trace.json', encoding='utf-8'))
W, H = 1600, 660
img = Image.new('RGB', (W, H), (6, 12, 20))
d = ImageDraw.Draw(img)
def F(sz, b=False):
    return ImageFont.truetype(r'C:\Windows\Fonts\msyhbd.ttc' if b else r'C:\Windows\Fonts\msyh.ttc', sz)
CY = (96, 226, 255); AMB = (255, 186, 92); DIM = (58, 104, 136)
for y in range(0, H, 44):
    d.line([(0, y), (W, y)], fill=(9, 17, 26))

d.text((52, 30), 'LIVE TELEMETRY  ·  uBreath / uBright', font=F(28, True), fill=CY)
d.text((52, 70), '真机取值：每 100ms 读一次页面内部 uBreath，24 秒采样', font=F(17), fill=DIM)

L, R, TOP, HH = 92, W - 56, 128, 400
d.rectangle([L, TOP, R, TOP + HH], outline=(22, 50, 72))
tmax = rows[-1]['wall'] or 1

# 说话区间底色
run = None
for r in rows:
    if r['speaking'] == 1 and run is None:
        run = r['wall']
    elif r['speaking'] == 0 and run is not None:
        d.rectangle([L + run / tmax * (R - L), TOP, L + r['wall'] / tmax * (R - L), TOP + HH], fill=(14, 34, 48))
        run = None
if run is not None:
    d.rectangle([L + run / tmax * (R - L), TOP, R, TOP + HH], fill=(14, 34, 48))

def line(key, color, wdt, scale_hi):
    prev = None
    for r in rows:
        v = min(1.0, r[key] / scale_hi)
        x = L + (r['wall'] / tmax) * (R - L)
        y = TOP + HH - v * (HH - 18)
        if prev:
            d.line([prev, (x, y)], fill=color, width=wdt)
        prev = (x, y)

line('breath', AMB, 2, 0.95)
line('bright', CY, 1, 1.32)

d.text((L + 10, TOP - 24), '琥珀 = uBreath（呼吸包络）　青 = uBright（亮度）　底色 = 正在说话', font=F(15), fill=DIM)
for k in range(0, int(tmax) + 1, 4):
    x = L + (k / tmax) * (R - L)
    d.line([(x, TOP + HH), (x, TOP + HH + 6)], fill=DIM)
    d.text((x - 12, TOP + HH + 10), '%ds' % k, font=F(13), fill=DIM)

peaks = sorted(rows, key=lambda r: -r['breath'])[:3]
for p in peaks:
    d.text((L + 10, TOP + 12), '', font=F(12), fill=DIM)
txt = '峰值 %.2f ／ 说话区间峰值逐次 %s' % (
    peaks[0]['breath'],
    ' > '.join('%.2f' % p['breath'] for p in sorted(peaks, key=lambda r: r['wall'])))
d.text((52, H - 46), txt + '　—— 每次开口冲高、随后衰减，就是「吸一口再慢慢呼」。', font=F(16), fill=(150, 205, 230))
img.save(r'E:\<workspace>\projects\jarvis-splash\build\shot\breath_telemetry.jpg', quality=93)
print('ok', txt)
