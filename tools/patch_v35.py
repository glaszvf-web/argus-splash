# -*- coding: utf-8 -*-
"""v35：治「一眼 2D」。

v33/v34 已经有椭圆、有台阶，为什么还是像平面动画？三个原因，按权重排：
  1. 三盏大面积柔光把每个面照得一样亮。真实立体的第一特征是「同一个面上
     有明暗渐变」，而匀光把渐变抹平了，剩下的只是一个被压扁的圆 —— 也就是
     「把圆形贴图整体压扁」的观感。
  2. 所有构件都是水平薄环，最高的差只有 0.3，仰角下侧面太矮，读不出纵深。
  3. 盘面太干净：真实的反应炉外壳是分段、带刻槽、带凸台的，纯同心圆环
     本身就像矢量图标。

这一版：
  · 主光换成 46 度窄角聚光，从左上斜插进来，明暗过渡拉开；补光压到很小；
  · 外围加一圈独立的「外框」：比盘面高 0.3，形成一条 0.2 高的侧壁，
    仰角下是一条明确的高差阴影带；
  · 外壳每段补两道细凸棱，段内出现机械刻度；
  · 相机仰角抬到 46 度，侧移加大到 -4.2，透视与视差都更明确。
"""
import io

SRC = "blender/build_reactor_v34.py"
OUT = "blender/build_reactor_v35.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v34.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v35.blend"')
rep('reactor v34 built', 'reactor v35 built')

# --- 1 更高的外框：盘面 0.44 之上再起一圈 0.74，侧壁高 0.30
rep('Z_HULL_OUT = 0.440', 'Z_HULL_OUT = 0.500')
rep("""outer = band("outer_ring", 3.010 * R, 3.135 * R, Z_HULL_OUT, M_HULL2, depth=0.34, segs=180)
outerlip = band("outer_lip", 3.115 * R, 3.135 * R, Z_HULL_OUT + 0.010, M_RIM, segs=180)""",
    """outer = band("outer_ring", 3.010 * R, 3.135 * R, Z_HULL_OUT, M_HULL2, depth=0.44, segs=180)
outerlip = band("outer_lip", 3.115 * R, 3.135 * R, Z_HULL_OUT + 0.010, M_RIM, segs=180)
# 真正拔起来的外框：比盘面高 0.30，仰角下露出一条明确的侧壁阴影
FRAME_Z = Z_HULL_OUT + 0.30
frame_ring = band("frame_ring", 3.010 * R, 3.100 * R, FRAME_Z, M_HULL, depth=0.30, segs=200)
frame_lip = band("frame_lip", 3.088 * R, 3.100 * R, FRAME_Z + 0.008, M_HULL3, segs=200)
frame_lip_in = band("frame_lip_in", 3.010 * R, 3.022 * R, FRAME_Z + 0.008, M_RIM, segs=200)
outerlip_top = outerlip

GROUPS["hull"] += [frame_ring, frame_lip, frame_lip_in]""")

# --- 2 外壳每段补两道细凸棱，段内有机械刻度
rep("""    HULL_OBJS.append(wedge("hull_rib_%02d" % i, 1.900 * R, 2.880 * R,
                           Z_HULL_IN + 0.030, Z_HULL_OUT + 0.028, 0.035,
                           M_HULL3, a0=a0 + 8.6, a1=a0 + 10.4))""",
    """    HULL_OBJS.append(wedge("hull_rib_%02d" % i, 1.900 * R, 2.880 * R,
                           Z_HULL_IN + 0.030, Z_HULL_OUT + 0.028, 0.035,
                           M_HULL3, a0=a0 + 8.2, a1=a0 + 10.6))
    for off, w0, w1 in ((4.4, 4.7, 5.4), (13.2, 13.5, 14.2)):
        HULL_OBJS.append(wedge("hull_rib2_%02d_%d" % (i, int(off * 10)),
                               2.150 * R, 2.720 * R,
                               Z_HULL_IN + 0.012, Z_HULL_OUT + 0.012, 0.018,
                               M_HULL3, a0=a0 + w0, a1=a0 + w1))""")

# --- 3 光照：窄角聚光取代大面积柔光
rep("""area_light("key", (-3.6, -3.4, 4.8), (math.radians(42), math.radians(-26), 0),
           4.0, 190, (0.82, 0.90, 1.0))
area_light("fill", (4.2, 2.6, 3.0), (math.radians(52), math.radians(46), 0),
           5.0, 55, (0.60, 0.80, 1.0))
area_light("rim", (1.6, -4.6, 5.6), (math.radians(30), math.radians(16), 0),
           3.4, 95, (0.90, 0.95, 1.0))""",
    """light_tgt = bpy.data.objects.new("LightTarget", None)
bpy.context.collection.objects.link(light_tgt)
light_tgt.location = (0.0, 0.0, 0.25)


def spot(name, loc, energy, size_deg, blend, color):
    ld = bpy.data.lights.new(name, type="SPOT")
    ld.energy = energy
    ld.spot_size = math.radians(size_deg)
    ld.spot_blend = blend
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    c = ob.constraints.new("TRACK_TO")
    c.target = light_tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    return ob


# 主光：46 度窄角，从左上斜插。斜面、侧壁、内壁各自吃到不同光量，
# 盘面因此出现从左到右的明暗过渡 —— 这是立体感的来源。
spot("key", (-4.6, -3.0, 6.2), 900, 46, 0.35, (0.86, 0.93, 1.0))
spot("kick", (3.8, 1.2, 2.2), 90, 34, 0.55, (0.55, 0.78, 1.0))
area_light("rim", (1.2, -5.2, 4.4), (math.radians(20), math.radians(12), 0),
           2.2, 60, (0.92, 0.96, 1.0))""")

# --- 4 相机仰角 46 度、侧移 -4.2（按新距离换算）
rep("""CAM_KEYS = [(1, -3.50, -11.68, 9.09),
            (44, -3.30, -11.35, 8.84),
            (196, -2.80, -11.84, 9.21),
            (222, -1.62, -8.60, 6.69),
            (240, -1.46, -9.15, 7.12),
            (252, -1.48, -9.47, 7.37),
            (330, -1.62, -9.86, 7.67),
            (384, -1.68, -9.96, 7.75)]""",
    """# 仰角 46 度：y/z = tan(46) = 1.036，|v| 即距离
CAM_KEYS = [(1, -4.20, -11.60, 11.20),
            (44, -4.00, -11.30, 10.92),
            (196, -3.30, -10.95, 10.58),
            (222, -2.00, -8.05, 7.78),
            (240, -1.80, -8.55, 8.26),
            (252, -1.82, -8.85, 8.55),
            (330, -1.95, -9.25, 8.94),
            (384, -2.00, -9.36, 9.04)]""")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v35", len(s))
