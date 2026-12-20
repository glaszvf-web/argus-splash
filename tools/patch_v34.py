# -*- coding: utf-8 -*-
"""v34：外弧抬到盘面上方，开局距离收近。"""
import io

SRC = "blender/build_reactor_v33.py"
OUT = "blender/build_reactor_v34.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v33.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v34.blend"')
rep('reactor v33 built', 'reactor v34 built')

# 外弧原来贴在 z=0.03，低于盘面（盘外沿 0.44），仰角下被盘挡住一半，
# 露出来的那段读成「一条斜杠穿过盘面」。抬到 0.52，浮在盘面外圈之上。
rep("Z_ARC = 0.030", "Z_ARC = 0.520")
rep('ARC_OBJS.append(band("arc2_%d" % i, 3.470 * R, 3.500 * R, 0.012, M_ARC2,',
    'ARC_OBJS.append(band("arc2_%d" % i, 3.470 * R, 3.500 * R, 0.500, M_ARC2,')

# 开局再近一点，盘占七成半，弧不会显得比盘还大
rep("(1, -3.50, -13.10, 10.19)", "(1, -3.50, -11.68, 9.09)")
rep("(44, -3.30, -12.70, 9.89)", "(44, -3.30, -11.35, 8.84)")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v34", len(s))
