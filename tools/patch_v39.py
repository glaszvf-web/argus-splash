# -*- coding: utf-8 -*-
"""v39：用「非对称 + 真转动」而不是继续调光。

判断依据：这个物体的面几乎全是水平面。掠射光对水平面贡献趋近于零，
所以再怎么调灯，盘面都是一片同色 —— 这正是「2D 图标」的观感来源。

平面图标永远不会产生的一件事是「转动带来的视差」：真实机械一转起来，
每段扇块的边缘会相互滑过、侧面高度不断变化，眼睛立刻就认它是立体的。
所以这一版做两件：
  1. 外壳 16 段绕盘心整体自转 13 度（384 帧内），内壳反向 -7 度，差速转动；
  2. 每段扇块给一个固定的高度错位（±0.035），打破旋转对称，光下有明暗差。
  3. 主光回到 40 度入射，能量适中，让顶面有可读的漫反射。
"""
import io

SRC = "blender/build_reactor_v38.py"
OUT = "blender/build_reactor_v39.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v38.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v39.blend"')
rep('reactor v38 built', 'reactor v39 built')

# 主光回到 40 度入射
rep('spot("key", (-7.6, -1.6, 1.9), 900, 62, 0.22, (0.86, 0.93, 1.0))',
    'spot("key", (-5.6, -4.0, 4.9), 760, 56, 0.28, (0.86, 0.93, 1.0))')

# 外壳每段一个固定高度错位，打破旋转对称
rep("""    HULL_OBJS.append(wedge("hull_%02d" % i, 1.760 * R, 3.010 * R,
                           Z_HULL_IN, Z_HULL_OUT, 0.30,
                           HULL_MATS[i], a0=a0, a1=a1))""",
    """    # 每段给一个固定高度错位：旋转对称一破，光下的明暗差就出来了
    dz = (((i * 7) % 5) - 2) * 0.018
    HULL_OBJS.append(wedge("hull_%02d" % i, 1.760 * R, 3.010 * R,
                           Z_HULL_IN + dz, Z_HULL_OUT + dz, 0.30,
                           HULL_MATS[i], a0=a0, a1=a1))""")

# 真转动：外壳 +13 度、内壳 -7 度。顶点是绝对坐标、物体原点在盘心，
# 所以直接给 rotation_euler.z 关键帧就是绕盘心转。
rep("""# ---------------------------------------------------------------- 落位关键帧""",
    """# ---------------------------------------------------------------- 真转动（视差）
def spin_z(objs, deg0, deg1, f0=1, f1=384):
    for ob in objs:
        ob.rotation_mode = "XYZ"
        ob.rotation_euler = (0, 0, math.radians(deg0))
        ob.keyframe_insert(data_path="rotation_euler", frame=f0, index=2)
        ob.rotation_euler = (0, 0, math.radians(deg1))
        ob.keyframe_insert(data_path="rotation_euler", frame=f1, index=2)


spin_z(GROUPS["hull"], 0, 13)
spin_z(GROUPS["inner"], 0, -7)

# ---------------------------------------------------------------- 落位关键帧""")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v39", len(s))
