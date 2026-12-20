# -*- coding: utf-8 -*-
"""把 record-live 拍的原始帧按 manifest 时间戳重采样成 30fps 序列。

用法：python tools/resample.py build/live20 30
输出：build/live20/seq/f%05d.jpg
"""
import json
import os
import shutil
import sys

ROOT = sys.argv[1]
FPS = float(sys.argv[2]) if len(sys.argv) > 2 else 30.0
SRC = os.path.join(ROOT, "frames")
SEQ = os.path.join(ROOT, "seq")
os.makedirs(SEQ, exist_ok=True)
for f in os.listdir(SEQ):
    os.remove(os.path.join(SEQ, f))

man = json.loads(open(os.path.join(ROOT, "manifest.json"), encoding="utf-8").read())
man.sort(key=lambda r: r["i"])
t0 = man[0]["t"]
times = [(r["i"], r["t"] - t0) for r in man]
dur = times[-1][1]
total = int(dur * FPS)
print("frames", len(times), "dur", round(dur, 2), "->", total)

j = 0
for k in range(total):
    target = k / FPS
    while j + 1 < len(times) and times[j + 1][1] <= target:
        j += 1
    src = os.path.join(SRC, "f%05d.jpg" % times[j][0])
    dst = os.path.join(SEQ, "f%05d.jpg" % k)
    if os.path.exists(src):
        shutil.copyfile(src, dst)
print("seq", len(os.listdir(SEQ)))
