# -*- coding: utf-8 -*-
"""v36：青弧搬到盘外、金属改漫反射让聚光出渐变、外框再拔高。

v35 的教训：
  · 青弧 z 抬到 0.52、半径只有 3.2，46 度仰角下投影正落在盘面上 ——
    变成了三条粗青杠横穿盘，比原来更糟。弧必须在半径上真正离开盘沿。
  · 金属 metallic 0.45 时聚光只出几个高光斑，不产生明暗过渡；
    降到 0.15、粗糙度 0.45 走漫反射，光才有方向。
"""
import io

SRC = "blender/build_reactor_v35.py"
OUT = "blender/build_reactor_v36.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v35.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v36.blend"')
rep('reactor v35 built', 'reactor v36 built')

# --- 青弧：半径拉到盘外（盘沿 3.135），z 与盘面齐平
rep("""for i, (a0, a1, rr) in enumerate((
        (198, 332, 3.230), (-16, 92, 3.330), (106, 176, 3.270))):
    ARC_OBJS.append(wedge("arc_%d" % i, rr * R, (rr + 0.030) * R,
                          Z_ARC, Z_ARC + 0.014, 0.20, M_ARC, a0=a0, a1=a1))""",
    """for i, (a0, a1, rr) in enumerate((
        (198, 332, 3.560), (-16, 92, 3.680), (106, 176, 3.610))):
    ARC_OBJS.append(wedge("arc_%d" % i, rr * R, (rr + 0.034) * R,
                          Z_ARC, Z_ARC + 0.016, 0.22, M_ARC, a0=a0, a1=a1))""")
rep('ARC_OBJS.append(band("arc2_%d" % i, 3.470 * R, 3.500 * R, 0.500, M_ARC2,',
    'ARC_OBJS.append(band("arc2_%d" % i, 3.790 * R, 3.820 * R, 0.500, M_ARC2,')
rep("Z_ARC = 0.520", "Z_ARC = 0.500")

# --- 金属改漫反射，硬光才能读出从亮到暗的过渡
rep('M_HULL = mk("M_HULL", (0.0180, 0.0300, 0.0505), rough=0.34, metallic=0.45)',
    'M_HULL = mk("M_HULL", (0.0180, 0.0300, 0.0505), rough=0.48, metallic=0.15)')
rep('m = mk("M_HULL_%02d" % i, (0.0210, 0.0340, 0.0560), rough=0.24,',
    'm = mk("M_HULL_%02d" % i, (0.0210, 0.0340, 0.0560), rough=0.48, metallic=0.14,')
rep('M_HULL3 = mk("M_HULL3", (0.1500, 0.1980, 0.2600), rough=0.34, metallic=0.25)',
    'M_HULL3 = mk("M_HULL3", (0.1900, 0.2400, 0.3000), rough=0.40, metallic=0.18)')

# --- 外框再拔高，侧壁阴影带更明确
rep('FRAME_Z = Z_HULL_OUT + 0.30', 'FRAME_Z = Z_HULL_OUT + 0.38')

# --- 聚光收窄、加能量，从左上打进来
rep('spot("key", (-4.6, -3.0, 6.2), 900, 46, 0.35, (0.86, 0.93, 1.0))',
    'spot("key", (-5.4, -3.4, 6.8), 620, 30, 0.30, (0.88, 0.94, 1.0))')
rep('spot("kick", (3.8, 1.2, 2.2), 90, 34, 0.55, (0.55, 0.78, 1.0))',
    'spot("kick", (4.2, 1.4, 2.4), 120, 30, 0.50, (0.55, 0.78, 1.0))')

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v36", len(s))
