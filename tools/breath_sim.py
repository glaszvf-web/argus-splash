"""对照模拟：旧的「匀称一拍」vs 新的「吸一大口、余波递减」。
不改页面，只把两套公式按 60fps 跑一遍，画成曲线，用来确认新曲线的形状真的更像喘气。
"""
import math
from PIL import Image, ImageDraw, ImageFont

DT = 1 / 60.0
DUR = 12.0
SPEAK_ON, SPEAK_OFF = 2.0, 7.0
N = int(DUR / DT)

def run(new):
    t = 0.0
    beatT = 0.0
    speakEnv = 0.0
    breathEnv = 0.0
    gaspT = 0.0
    speakDur = 0.0
    wasSpeaking = False
    lastGasp = -99.0
    out = []
    for i in range(N):
        t += DT
        speaking = SPEAK_ON <= t < SPEAK_OFF
        speakEnv += ((1 if speaking else 0) - speakEnv) * min(1, DT * 3.4)
        beatT += DT
        beatFreq = 1.05 + speakEnv * 0.55
        beatWave9 = max(0.0, math.sin(beatT * math.pi * 2 * beatFreq)) ** 9.0
        wave4 = max(0.0, math.sin(beatT * math.pi * 2 * beatFreq)) ** 4.0

        if new:
            if speaking and not wasSpeaking and t - lastGasp > 0.6:
                gaspT = 1.0; speakDur = 0.0; lastGasp = t
            if speaking:
                speakDur += DT
            else:
                speakDur = max(0.0, speakDur - DT * 1.6)
            wasSpeaking = speaking
            if gaspT > 0:
                gaspT = max(0.0, gaspT - DT / 2.6)
            gRaw = (1 - gaspT) / 0.20 if gaspT > 0.80 else (gaspT / 0.80) ** 1.75
            gTail = 0.0
            if 0 < gaspT < 0.42:
                gTail = 0.14 * math.sin((0.42 - gaspT) * 11.0) * math.exp(-(0.42 - gaspT) * 3.6)
            gasp = gRaw + gTail
            talkDecay = max(0.18, 1 - speakDur / 5.0)
            target = wave4 * (0.10 + speakEnv * 0.28 * talkDecay) + gasp * 0.86
            attack = 24 if gaspT > 0.80 else 4.6
            breathEnv += (target - breathEnv) * min(1, DT * (attack + speakEnv * 1.6))
            out.append((t, breathEnv, gasp, speakEnv))
        else:
            target = wave4 * (0.10 + speakEnv * 0.95)
            breathEnv += (target - breathEnv) * min(1, DT * (4.5 + speakEnv * 5.0))
            out.append((t, breathEnv, 0.0, speakEnv))
    return out

old = run(False)
new = run(True)

W, H = 1600, 690
img = Image.new('RGB', (W, H), (6, 12, 20))
d = ImageDraw.Draw(img)
def F(sz, b=False):
    return ImageFont.truetype(r'C:\Windows\Fonts\msyhbd.ttc' if b else r'C:\Windows\Fonts\msyh.ttc', sz)

CY = (96, 226, 255)
AMB = (255, 186, 92)
DIM = (58, 104, 136)

for y in range(0, H, 48):
    d.line([(0, y), (W, y)], fill=(9, 17, 26))
for x in range(0, W, 48):
    d.line([(x, 0), (x, H)], fill=(9, 17, 26))

d.text((54, 34), 'NEBULA BREATH  ·  MODEL CHECK', font=F(30, True), fill=CY)
d.text((54, 76), '上：旧曲线（匀称连续抽）　下：新曲线（吸一大口气 → 余波递减）', font=F(18), fill=DIM)

L, R = 100, W - 60
TOP1, H1 = 120, 210
TOP2, H2 = 400, 210

def xmap(t):
    return L + (t / DUR) * (R - L)

def draw_curve(pts, top, h, color, idx, label):
    d.rectangle([L, top, R, top + h], outline=(22, 50, 72))
    # 说话区间底色
    x1, x2 = xmap(SPEAK_ON), xmap(SPEAK_OFF)
    d.rectangle([x1, top, x2, top + h], fill=(14, 32, 46))
    d.text((L + 8, top - 22), label, font=F(16), fill=color)
    mx = max(p[idx] for p in pts) or 1.0
    prev = None
    for (t, *rest) in pts:
        v = rest[idx - 1]
        x = xmap(t)
        y = top + h - (v / max(mx, 0.001)) * (h - 14)
        if prev:
            d.line([prev, (x, y)], fill=color, width=2)
        prev = (x, y)
    d.text((L + 6, top + h - 20), 'peak %.2f' % mx, font=F(14), fill=DIM)
    for k in range(6):
        tt = k * 2
        d.line([(xmap(tt), top + h), (xmap(tt), top + h + 6)], fill=DIM)
        d.text((xmap(tt) - 10, top + h + 9), '%ds' % tt, font=F(13), fill=DIM)

draw_curve([(t, b, g, s) for (t, b, g, s) in old], TOP1, H1, (96, 160, 200), 1, 'OLD  · breathEnv')
draw_curve([(t, b, g, s) for (t, b, g, s) in new], TOP2, H2, AMB, 1, 'NEW  · breathEnv + gasp')

# 新曲线再叠一条 gasp 细线
mx = max(p[2] for p in new) or 1
prev = None
for (t, b, g, s) in new:
    x = xmap(t); y = TOP2 + H2 - (g / mx) * (H2 - 14)
    if prev:
        d.line([prev, (x, y)], fill=(255, 120, 80), width=1)
    prev = (x, y)
d.text((R - 210, TOP2 + 10), '橙细线 = gasp 这一口的包络', font=F(14), fill=(255, 140, 100))

d.text((54, H - 46), '判定：旧曲在整段说话里保持同一档幅度；新曲在第 0.5 秒冲到峰值，之后 2.6 秒内衰减到零，再靠小喘收尾。', font=F(16), fill=(150, 205, 230))

img.save(r'E:\<workspace>\projects\jarvis-splash\build\shot\breath_model.jpg', quality=93)
print('ok')
