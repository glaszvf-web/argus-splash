# -*- coding: utf-8 -*-
import io

SRC = "blender/build_reactor_v24.py"
OUT = "blender/build_reactor_v25.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v24.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v25.blend"')
rep('reactor v24 built', 'reactor v25 built')

rep("""Z_CORE = 0.075
Z_GLASS = 0.030
Z_FRAME = 0.052
Z_LAMP = 0.092
Z_INNER = 0.125
Z_TICK = 0.145
Z_HULL = 0.165
Z_ARC = 0.240""",
    """Z_CORE = 0.120
Z_GLASS = 0.062
Z_FRAME = 0.090
Z_LAMP = 0.104
Z_INNER = 0.118
Z_TICK = 0.138
Z_HULL = 0.340
Z_ARC = 0.410""")

rep("LAMP_R0, LAMP_R1 = 1.030, 1.085", "LAMP_R0, LAMP_R1 = 1.010, 1.128")
rep("key_emis(m, [(1, 0.0), (t, 0.30), (t + 22, 9.50), (200, 11.50), (384, 9.20)])",
    "key_emis(m, [(1, 0.0), (t, 0.40), (t + 22, 14.00), (200, 16.50), (384, 13.60)])")
rep("depth=0.016, segs=24, a0=a0, a1=a1", "depth=0.024, segs=24, a0=a0, a1=a1")

rep('m = mk("M_HULL_%02d" % i, (0.0340, 0.0520, 0.0780), rough=0.26,',
    'm = mk("M_HULL_%02d" % i, (0.0125, 0.0215, 0.0370), rough=0.30,')
rep("key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.42), (384, 0.30)])",
    "key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.12), (384, 0.08)])")
rep('M_HULL = mk("M_HULL", (0.0340, 0.0520, 0.0780), rough=0.26)',
    'M_HULL = mk("M_HULL", (0.0150, 0.0245, 0.0400), rough=0.30)')
rep('M_HULL3 = mk("M_HULL3", (0.0700, 0.1050, 0.1550), rough=0.16)',
    'M_HULL3 = mk("M_HULL3", (0.1050, 0.1450, 0.2000), rough=0.14)')

rep("key_emis(M_GLASS, [(1, 0.0), (150, 0.0), (240, 1.05), (384, 0.82)])",
    "key_emis(M_GLASS, [(1, 0.0), (150, 0.0), (240, 0.34), (384, 0.26)])")
rep("key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.85), (384, 0.66)])",
    "key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.22), (384, 0.17)])")
rep("key_emis(M_TRI_EDGE, [(1, 0.0), (34, 0.20), (96, 1.45), (384, 1.15)])",
    "key_emis(M_TRI_EDGE, [(1, 0.0), (34, 0.25), (96, 2.10), (384, 1.70)])")

rep('key_scale(GROUPS["hull"], 148, 0.62, 228, 1.0)',
    'key_scale(GROUPS["hull"], 148, 0.22, 232, 1.0)')

rep("""CAM_KEYS = [(1, -8.90, 16.40), (44, -8.60, 15.90), (206, -8.20, 15.10),
            (240, -5.90, 10.90), (264, -5.55, 10.30), (330, -5.70, 10.55),
            (384, -5.80, 10.72)]""",
    """CAM_KEYS = [(1, -7.90, 14.60), (44, -7.62, 14.10), (206, -7.30, 13.40),
            (242, -4.70, 8.55), (262, -4.40, 8.05), (330, -4.62, 8.42),
            (384, -4.70, 8.56)]""")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v25", len(s))
