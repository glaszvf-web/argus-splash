# -*- coding: utf-8 -*-
"""v29 = v28 的收口：修金属反黑、灯环形状、缝宽、三角材质。"""
import io

SRC = "blender/build_reactor_v28.py"
OUT = "blender/build_reactor_v29.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v28.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v29.blend"')
rep('reactor v28 built', 'reactor v29 built')

# 1 金属反黑：M_HULL3 是全金属且没有环境贴图，反射到黑 = 一条条黑杠。
#   把 metallic 降下来、粗糙度抬上去，才是「受光的浅色金属棱」。
rep('M_HULL3 = mk("M_HULL3", (0.1250, 0.1700, 0.2300), rough=0.12)',
    'M_HULL3 = mk("M_HULL3", (0.1500, 0.1980, 0.2600), rough=0.34, metallic=0.25)')
rep('M_HULL = mk("M_HULL", (0.0210, 0.0340, 0.0560), rough=0.24)',
    'M_HULL = mk("M_HULL", (0.0180, 0.0300, 0.0505), rough=0.34, metallic=0.45)')

# 2 三角棱台改用外壳深蓝，不再是那条亮金属；描线贴回斜面而不是浮在半空
rep('tri_body = tri_prism("tri_body", 0.985 * R, 0.760 * R, Z_TRI_BASE, Z_GLASS - 0.010, M_HULL3)',
    'tri_body = tri_prism("tri_body", 0.985 * R, 0.760 * R, Z_TRI_BASE, Z_GLASS - 0.010, M_HULL)')
rep("GROUPS[\"core\"] += tri_edge(\"tri_edge\", 0.700 * R, 0.014, Z_GLASS + 0.022, M_TRI_EDGE)",
    "GROUPS[\"core\"] += tri_edge(\"tri_edge\", 0.702 * R, 0.013, Z_GLASS + 0.004, M_TRI_EDGE)")

# 3 灯环回到平整顶面的厚壁环段：楔形斜坡把 8 段灯做成了一圈怪梯形
rep("""    LAMP_OBJS.append(wedge("lamp_%02d" % i, 1.020 * R, 1.150 * R, Z_LAMP, Z_LAMP + 0.030,
                           0.075, LAMP_MATS[i], a0=a0, a1=a1))""",
    """    LAMP_OBJS.append(band("lamp_%02d" % i, 1.020 * R, 1.150 * R, Z_LAMP,
                          LAMP_MATS[i], depth=0.075, segs=24, a0=a0, a1=a1))""")

# 4 外壳缝拉宽到 3.0 度，凸棱收窄居中，读成一格一格而不是一整圈
rep("""    a0 = i * 22.5 + 1.1
    a1 = (i + 1) * 22.5 - 1.1""",
    """    a0 = i * 22.5 + 1.5
    a1 = (i + 1) * 22.5 - 1.5""")
rep("""    HULL_OBJS.append(wedge("hull_rib_%02d" % i, 1.900 * R, 2.880 * R,
                           Z_HULL_IN + 0.028, Z_HULL_OUT + 0.026, 0.045,
                           M_HULL3, a0=a0 + 4.0, a1=a0 + 7.0))""",
    """    HULL_OBJS.append(wedge("hull_rib_%02d" % i, 1.900 * R, 2.880 * R,
                           Z_HULL_IN + 0.030, Z_HULL_OUT + 0.028, 0.035,
                           M_HULL3, a0=a0 + 7.6, a1=a0 + 9.8))""")

# 5 外壳自发光再收一点，靠侧光读面
rep("key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.085), (384, 0.065)])",
    "key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.052), (384, 0.040)])")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v29", len(s))
