# -*- coding: utf-8 -*-
"""v33 = v32 只改相机：之前距离算错了。

盘半径 3.14（含外弧 3.5），在 41 度仰角下投影高度 ≈ 7.0 * cos41 ≈ 5.28。
lens 42 的垂直视场约 26.9 度，画面高 = 0.478 * d。
    d = 10.85 → 画面高 5.19 → 盘溢出（这是穿镜头那一下，要的就是这个）
    d = 12.6  → 画面高 6.02 → 盘占 88%，满幅但不裁
    d = 16.5  → 画面高 7.90 → 盘占 67%，开局留呼吸
v32 把回稳距离写成了 8.3，画面高只有 3.97，盘当然被切掉。
"""
import io
import math

SRC = "blender/build_reactor_v32.py"
OUT = "blender/build_reactor_v33.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v32.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v33.blend"')
rep('reactor v32 built', 'reactor v33 built')


def cam(d, x):
    """按 41 度仰角把「距离 d」换成 (x, y, z)。"""
    return (x, -0.789 * d, 0.614 * d)


k = [(1, cam(16.6, -3.50)), (44, cam(16.1, -3.30)), (196, cam(15.0, -2.80)),
     (222, cam(10.9, -1.62)), (240, cam(11.6, -1.46)), (252, cam(12.0, -1.48)),
     (330, cam(12.5, -1.62)), (384, cam(12.62, -1.68))]
rows = ",\n            ".join("(%d, %.2f, %.2f, %.2f)" % (f, x, y, z) for f, (x, y, z) in k)
new_keys = "CAM_KEYS = [" + rows + "]"

old = """CAM_KEYS = [(1, -3.50, -9.40, 11.10), (44, -3.32, -9.15, 10.80),
            (196, -2.75, -8.70, 10.25), (222, -1.62, -5.90, 6.95),
            (240, -1.45, -5.72, 6.72), (252, -1.48, -5.76, 6.78),
            (330, -1.62, -5.94, 7.00), (384, -1.68, -6.02, 7.10)]"""
rep(old, new_keys)

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v33")
print(new_keys)
