# -*- coding: utf-8 -*-
"""v37：删掉 3D 青弧（在 46 度仰角下必然叠在盘面上），光斑放宽做渐变。

为什么删：盘与弧同处一个平面，透视投影会把远端的大半径环压回盘面范围，
45 度以上的仰角怎么调都会得到「三条青色横杠穿过盘」。参考片里的青线
其实是屏幕层的仪表连线（HUD 里已经有），不是盘里的实体。
"""
import io

SRC = "blender/build_reactor_v36.py"
OUT = "blender/build_reactor_v37.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v36.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v37.blend"')
rep('reactor v36 built', 'reactor v37 built')

# 青弧整组去掉：盘外只由外框与灯环负责轮廓
rep("""for i, (a0, a1, rr) in enumerate((
        (198, 332, 3.560), (-16, 92, 3.680), (106, 176, 3.610))):
    ARC_OBJS.append(wedge("arc_%d" % i, rr * R, (rr + 0.034) * R,
                          Z_ARC, Z_ARC + 0.016, 0.22, M_ARC, a0=a0, a1=a1))""",
    """# 盘内只留几条短青刻度（在外壳扇块的外半段），不再做大半径弧
for i in range(0, HULL_N, 2):
    aa = i * 22.5 + 6.2
    ARC_OBJS.append(band("arcmark_%02d" % i, 2.930 * R, 2.986 * R,
                         Z_HULL_OUT + 0.014, M_ARC, segs=3, a0=aa, a1=aa + 1.9))""")
rep('ARC_OBJS.append(band("arc2_%d" % i, 3.790 * R, 3.820 * R, 0.500, M_ARC2,',
    'ARC_OBJS.append(band("arc2_%d" % i, 3.150 * R, 3.178 * R, 0.500, M_ARC2,')

# 光斑放宽：30 度只照亮中心一块，盘面其余全黑，反而更平
rep('spot("key", (-5.4, -3.4, 6.8), 620, 30, 0.30, (0.88, 0.94, 1.0))',
    'spot("key", (-6.2, -2.6, 6.4), 330, 58, 0.24, (0.88, 0.94, 1.0))')

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v37", len(s))
