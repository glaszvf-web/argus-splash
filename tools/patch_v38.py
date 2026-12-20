# -*- coding: utf-8 -*-
"""v38：掠射硬光。让外壳斜坡面出现真正的明暗落差。"""
import io

SRC = "blender/build_reactor_v37.py"
OUT = "blender/build_reactor_v38.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v37.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v38.blend"')
rep('reactor v37 built', 'reactor v38 built')

# 掠射光：几乎贴着盘面从左侧射进来，斜坡面一侧受光一侧入影
rep('spot("key", (-6.2, -2.6, 6.4), 330, 58, 0.24, (0.88, 0.94, 1.0))',
    'spot("key", (-7.6, -1.6, 1.9), 900, 62, 0.22, (0.86, 0.93, 1.0))')

# 外壳底色抬到可读漫反射，同时把自发光压到近乎没有（自发光会抹掉明暗）
rep('m = mk("M_HULL_%02d" % i, (0.0210, 0.0340, 0.0560), rough=0.48, metallic=0.14,',
    'm = mk("M_HULL_%02d" % i, (0.0400, 0.0580, 0.0880), rough=0.52, metallic=0.10,')
rep("key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.052), (384, 0.040)])",
    "key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.020), (384, 0.014)])")
rep('M_HULL = mk("M_HULL", (0.0180, 0.0300, 0.0505), rough=0.48, metallic=0.15)',
    'M_HULL = mk("M_HULL", (0.0330, 0.0480, 0.0720), rough=0.50, metallic=0.12)')

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v38", len(s))
