# -*- coding: utf-8 -*-
"""v27 = v26 的最后两处收口：外壳看得见、穿镜头回稳提前。"""
import io

SRC = "blender/build_reactor_v26.py"
OUT = "blender/build_reactor_v27.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v26.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v27.blend"')
rep('reactor v26 built', 'reactor v27 built')

# 外壳板块在页面黑底上被吞成一圈黑，抬一点自发光让它读得出金属面
rep("key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.055), (384, 0.040)])",
    "key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.098), (384, 0.075)])")
rep('M_HULL = mk("M_HULL", (0.0150, 0.0245, 0.0400), rough=0.30)',
    'M_HULL = mk("M_HULL", (0.0180, 0.0300, 0.0500), rough=0.28)')

# 穿镜头提前到 196~222 帧，244 帧就回稳，6 秒不再是贴脸大盘
rep("""CAM_KEYS = [(1, -7.90, 14.60), (44, -7.62, 14.10), (206, -7.30, 13.40),
            (242, -4.70, 8.55), (262, -4.40, 8.05), (330, -4.62, 8.42),
            (384, -4.70, 8.56)]""",
    """CAM_KEYS = [(1, -7.90, 14.60), (44, -7.62, 14.05), (196, -7.30, 13.30),
            (222, -4.78, 8.68), (240, -4.58, 8.28), (252, -4.62, 8.36),
            (330, -4.68, 8.48), (384, -4.70, 8.56)]""")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v27", len(s))
