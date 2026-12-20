# -*- coding: utf-8 -*-
"""v26 = v25 的收口版：灯带分段更清楚、青弧拆散、外壳压回深蓝。"""
import io

SRC = "blender/build_reactor_v25.py"
OUT = "blender/build_reactor_v26.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v25.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v26.blend"')
rep('reactor v25 built', 'reactor v26 built')

# 1 灯带缝 3.2 度太窄，8 段连成一只粗白环；拉开到 5.8 度，能一格格读出来
rep("""    a0 = i * 45.0 + 3.2
    a1 = (i + 1) * 45.0 - 3.2""",
    """    a0 = i * 45.0 + 5.8
    a1 = (i + 1) * 45.0 - 5.8""")

# 2 青弧原来四条挤在 2.04~2.16，视觉上糊成两根粗青环。改成三条拉开、更细
rep("""for i, (a0, a1, rr) in enumerate((
        (-150, -30, 2.08), (-30, 90, 2.16), (90, 200, 2.12), (200, 330, 2.04))):
    ARC_OBJS.append(band("arc_%d" % i, rr * R, (rr + 0.038) * R, Z_ARC,
                         M_ARC, segs=64, a0=a0, a1=a1))""",
    """for i, (a0, a1, rr) in enumerate((
        (196, 334, 1.905), (-24, 96, 2.290), (108, 176, 2.055))):
    ARC_OBJS.append(band("arc_%d" % i, rr * R, (rr + 0.019) * R, Z_ARC,
                         M_ARC, segs=64, a0=a0, a1=a1))""")

# 3 外壳自发光再压一半：后期 sat 一拉，蓝灰会翻上来
rep("key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.12), (384, 0.08)])",
    "key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.055), (384, 0.040)])")

# 4 主灯稍减，让外壳靠边缘光而不靠平照
rep('area_light("key", (0.0, -2.6, 5.4), (math.radians(24), 0, 0), 4.6, 150, (0.80, 0.90, 1.0))',
    'area_light("key", (0.0, -2.6, 5.4), (math.radians(24), 0, 0), 4.6, 108, (0.80, 0.90, 1.0))')
rep('area_light("fill", (-3.8, 1.6, 3.4), (math.radians(30), math.radians(-40), 0), 5.0, 70, (0.62, 0.82, 1.0))',
    'area_light("fill", (-3.8, 1.6, 3.4), (math.radians(30), math.radians(-40), 0), 5.0, 52, (0.62, 0.82, 1.0))')

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v26", len(s))
