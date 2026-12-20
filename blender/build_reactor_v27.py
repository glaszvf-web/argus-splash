# -*- coding: utf-8 -*-
"""
方舟反应炉 v24 —— 在 v23 的五层结构上修四个硬伤。

v23 抽帧暴露的问题：
  1. 相机仰角只有 10 度，整盘近乎正对，厚度和内壁完全看不到，仍像一块饼；
  2. 「三段起亮」只做了自发光强度，物件本体一开始就全在场，没有生长感；
  3. 外壳 depth 0.085 太薄，金属底面太暗，棱线看不出受光；
  4. 8 段灯带共用一份材质，只能一起亮，做不出逐段点着。

v24 的处置：
  · 相机压到 28~30 度仰角，透视能读出圆柱内壁与扇块厚度；
  · 每层都用 object.scale 从 0.15 长到 1，由内向外分四段落位（核 → 灯环 → 内壳 → 外壳）；
  · 外壳 depth 0.28、外沿 0.30、内壳 0.20，金属底色抬亮，棱线单独一份受光材质；
  · 8 段灯带各生成独立材质，按顺时针每段错 6 帧点着；
  · 外壳 16 段也各自一份材质，每段错 4 帧通电，蓝色弱自发光；
  · 青弧从内壳上方移到大盘外沿上方，是画面唯一的冷青。
"""

import bpy
import math

# ---------------------------------------------------------------- 场景
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.fps = 60
scene.frame_start = 1
scene.frame_end = 384
scene.render.film_transparent = True
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
try:
    scene.eevee.taa_render_samples = 32
except Exception:
    pass

world = bpy.data.worlds.new("W_V24")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.0010, 0.0026, 0.0064, 1.0)
bg.inputs[1].default_value = 0.005


# ---------------------------------------------------------------- 材质
def mk(name, base, rough=0.34, metallic=0.9, emis=(0, 0, 0), emis_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes.get("Principled BSDF")
    if b:
        b.inputs["Base Color"].default_value = (*base, 1.0)
        b.inputs["Metallic"].default_value = metallic
        b.inputs["Roughness"].default_value = rough
        try:
            b.inputs["Emission Color"].default_value = (*emis, 1.0)
        except Exception:
            pass
        try:
            b.inputs["Emission Strength"].default_value = emis_str
        except Exception:
            pass
    return m


def key_emis(mat, keys):
    b = mat.node_tree.nodes.get("Principled BSDF")
    s = b.inputs["Emission Strength"]
    for f, v in keys:
        s.default_value = v
        s.keyframe_insert(data_path="default_value", frame=f)


# 金属底色整体抬亮一档：v23 那组 0.012 在低照度下几乎是纯黑，读不出金属
M_HULL = mk("M_HULL", (0.0180, 0.0300, 0.0500), rough=0.28)
M_HULL2 = mk("M_HULL2", (0.0110, 0.0180, 0.0300), rough=0.40)
M_HULL3 = mk("M_HULL3", (0.1050, 0.1450, 0.2000), rough=0.14)
M_RIM = mk("M_RIM", (0.22, 0.36, 0.52), rough=0.16,
           emis=(0.36, 0.62, 1.0), emis_str=0.0)
M_TICK = mk("M_TICK", (0.40, 0.52, 0.68), rough=0.32, metallic=0.0,
            emis=(0.62, 0.82, 1.0), emis_str=0.0)
M_GLASS = mk("M_GLASS", (0.0180, 0.0560, 0.1250), rough=0.14, metallic=0.32,
             emis=(0.12, 0.42, 0.90), emis_str=0.0)
M_GLASS2 = mk("M_GLASS2", (0.0300, 0.0920, 0.1850), rough=0.10, metallic=0.28,
              emis=(0.16, 0.52, 1.00), emis_str=0.0)
M_VEIN = mk("M_VEIN", (0.50, 0.72, 0.95), rough=0.18, metallic=0.0,
            emis=(0.58, 0.80, 1.0), emis_str=0.0)
M_TRI_EDGE = mk("M_TRI_EDGE", (0.60, 0.78, 0.96), rough=0.18, metallic=0.0,
                emis=(0.76, 0.90, 1.0), emis_str=0.0)
M_CORE = mk("M_CORE", (0.95, 0.98, 1.00), rough=0.28, metallic=0.0,
            emis=(0.96, 0.99, 1.0), emis_str=0.0)
M_ARC = mk("M_ARC", (0.16, 0.56, 0.86), rough=0.22, metallic=0.0,
           emis=(0.24, 0.74, 1.0), emis_str=0.0)

# 时间轴：核先立 → 灯环逐段 → 内壳抬升 → 外壳铺开 → 玻璃合盘
key_emis(M_ARC, [(1, 0.0), (70, 0.0), (150, 0.85), (230, 1.75), (384, 1.35)])
key_emis(M_RIM, [(1, 0.0), (60, 0.0), (150, 0.70), (240, 0.95), (384, 0.72)])
key_emis(M_TICK, [(1, 0.0), (85, 0.0), (170, 1.30), (384, 1.00)])
key_emis(M_TRI_EDGE, [(1, 0.0), (34, 0.25), (96, 2.10), (384, 1.70)])
key_emis(M_VEIN, [(1, 0.0), (150, 0.0), (250, 1.20), (384, 0.95)])
key_emis(M_GLASS, [(1, 0.0), (150, 0.0), (240, 0.34), (384, 0.26)])
key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.22), (384, 0.17)])
key_emis(M_CORE, [(1, 0.02), (10, 0.9), (60, 2.4), (140, 2.2), (210, 3.6), (384, 3.0)])

LAMP_N = 8
LAMP_R0, LAMP_R1 = 1.010, 1.128
LAMP_MATS = []
for i in range(LAMP_N):
    m = mk("M_LAMP_%02d" % i, (0.92, 0.96, 1.0), rough=0.36, metallic=0.0,
           emis=(0.90, 0.96, 1.0), emis_str=0.0)
    t = 50 + i * 6
    key_emis(m, [(1, 0.0), (t, 0.40), (t + 22, 14.00), (200, 16.50), (384, 13.60)])
    LAMP_MATS.append(m)

HULL_N = 16
HULL_MATS = []
for i in range(HULL_N):
    m = mk("M_HULL_%02d" % i, (0.0125, 0.0215, 0.0370), rough=0.30,
           emis=(0.10, 0.26, 0.52), emis_str=0.0)
    t = 150 + i * 4
    key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.098), (384, 0.075)])
    HULL_MATS.append(m)


# ---------------------------------------------------------------- 几何工具
def mesh_obj(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    me.update()
    return ob


def band(name, r_in, r_out, z, mat, depth=0.0, segs=128, a0=0.0, a1=360.0):
    verts, faces = [], []
    a0r, a1r = math.radians(a0), math.radians(a1)
    n = max(2, segs)
    for i in range(n + 1):
        a = a0r + (a1r - a0r) * i / n
        verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z))
        verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z))
    for i in range(n):
        k = i * 2
        faces.append((k, k + 2, k + 3, k + 1))
    if depth > 0:
        zb = z - depth
        nb = len(verts)
        for i in range(n + 1):
            a = a0r + (a1r - a0r) * i / n
            verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z))
            verts.append((math.cos(a) * r_out, math.sin(a) * r_out, zb))
        for i in range(n):
            k = nb + i * 2
            faces.append((k, k + 2, k + 3, k + 1))
        nb2 = len(verts)
        for i in range(n + 1):
            a = a0r + (a1r - a0r) * i / n
            verts.append((math.cos(a) * r_in, math.sin(a) * r_in, zb))
            verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z))
        for i in range(n):
            k = nb2 + i * 2
            faces.append((k, k + 2, k + 3, k + 1))
        base = len(verts)
        verts.append((math.cos(a0r) * r_in, math.sin(a0r) * r_in, z))
        verts.append((math.cos(a0r) * r_out, math.sin(a0r) * r_out, z))
        verts.append((math.cos(a0r) * r_in, math.sin(a0r) * r_in, zb))
        verts.append((math.cos(a0r) * r_out, math.sin(a0r) * r_out, zb))
        faces.append((base, base + 1, base + 3, base + 2))
        base += 4
        verts.append((math.cos(a1r) * r_in, math.sin(a1r) * r_in, zb))
        verts.append((math.cos(a1r) * r_out, math.sin(a1r) * r_out, zb))
        verts.append((math.cos(a1r) * r_in, math.sin(a1r) * r_in, z))
        verts.append((math.cos(a1r) * r_out, math.sin(a1r) * r_out, z))
        faces.append((base, base + 1, base + 3, base + 2))
    return mesh_obj(name, verts, faces, mat)


def tri_pts(r, cz=0.0, cx=0.0):
    return [
        (cx - 0.866 * r, 0.5 * r, cz),
        (cx + 0.866 * r, 0.5 * r, cz),
        (cx, -1.0 * r, cz),
    ]


def tri_face(name, r, z, mat, inset=1.0, cx=0.0):
    p = tri_pts(r * inset, z, cx)
    return mesh_obj(name, p, [(0, 1, 2)], mat)


def key_scale(objs, f0, s0, f1, s1, f2=None, s2=None):
    """以世界中心为缩放中心，从 s0 长到 s1，做「由一点长出来」的落位。"""
    for ob in objs:
        ob.scale = (s0, s0, s0)
        ob.keyframe_insert(data_path="scale", frame=f0)
        ob.scale = (s1, s1, s1)
        ob.keyframe_insert(data_path="scale", frame=f1)
        if f2 is not None:
            ob.scale = (s2, s2, s2)
            ob.keyframe_insert(data_path="scale", frame=f2)


# ---------------------------------------------------------------- 尺寸
R = 1.0
Z_CORE = 0.120
Z_GLASS = 0.062
Z_FRAME = 0.090
Z_LAMP = 0.104
Z_INNER = 0.118
Z_TICK = 0.138
Z_HULL = 0.340
Z_ARC = 0.410

GROUPS = {"core": [], "lamp": [], "inner": [], "hull": [], "arc": [], "glass": []}

# ---------------------------------------------------------------- ① 核
CORE = tri_face("core_tri", 0.165, Z_CORE, M_CORE)
GROUPS["core"].append(CORE)

# ---------------------------------------------------------------- ② 玻璃盘（内凹，三片拼）
gl_pts = tri_pts(0.86 * R, Z_GLASS + 0.010)
mid = (0.0, 0.0, Z_GLASS - 0.038)
glass_a = mesh_obj("glass_a", [gl_pts[0], gl_pts[1], gl_pts[2], mid],
                   [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M_GLASS)
glass_b = mesh_obj("glass_b", tri_pts(0.62 * R, Z_GLASS + 0.004),
                   [(0, 1, 2)], M_GLASS2)
GROUPS["glass"] += [glass_a, glass_b]

# 玻璃里的几道细折线（参考 D2 三角内部有纹路）
VEIN = []
for k, (px, py) in enumerate(((-0.30, 0.16), (0.0, -0.55), (0.30, 0.16))):
    q = tri_pts(0.86 * R, Z_GLASS + 0.012)
    vx, vy = px * R, py * R
    w = 0.011
    ex, ey = q[2][0] - vx, q[2][1] - vy
    L = math.hypot(ex, ey) or 1.0
    nx, ny = -ey / L * w, ex / L * w
    VEIN.append(mesh_obj("vein_%d" % k,
                [(vx - nx, vy - ny, Z_GLASS + 0.012),
                 (vx + nx, vy + ny, Z_GLASS + 0.012),
                 (q[2][0] + nx, q[2][1] + ny, Z_GLASS + 0.012),
                 (q[2][0] - nx, q[2][1] - ny, Z_GLASS + 0.012)],
                [(0, 1, 2, 3)], M_VEIN))
GROUPS["glass"] += VEIN


def tri_edge(name, r, width, z, mat):
    p = tri_pts(r, z)
    objs = []
    for i in range(3):
        a = p[i]
        b = p[(i + 1) % 3]
        ex, ey = b[0] - a[0], b[1] - a[1]
        L = math.hypot(ex, ey)
        nx, ny = -ey / L * width, ex / L * width
        v = [(a[0] - nx, a[1] - ny, z), (a[0] + nx, a[1] + ny, z),
             (b[0] + nx, b[1] + ny, z), (b[0] - nx, b[1] - ny, z)]
        objs.append(mesh_obj("%s_%d" % (name, i), v, [(0, 1, 2, 3)], mat))
    return objs


GROUPS["core"] += tri_edge("tri_edge", 0.88 * R, 0.016, Z_FRAME + 0.010, M_TRI_EDGE)
GROUPS["inner"] += tri_edge("tri_frame", 0.925 * R, 0.026, Z_FRAME, M_HULL3)

# ---------------------------------------------------------------- ③ 8 段灯环（各自一份材质，逐段点着）
LAMP_OBJS = []
for i in range(LAMP_N):
    a0 = i * 45.0 + 5.8
    a1 = (i + 1) * 45.0 - 5.8
    LAMP_OBJS.append(band("lamp_%02d" % i, LAMP_R0, LAMP_R1, Z_LAMP,
                          LAMP_MATS[i], depth=0.024, segs=24, a0=a0, a1=a1))
seat = band("lamp_seat", 0.980 * R, 1.115 * R, Z_LAMP - 0.016, M_HULL2, depth=0.030)
GROUPS["lamp"] += LAMP_OBJS + [seat]

# ---------------------------------------------------------------- ④ 内壳（加厚到 0.20，能读出圆柱内壁）
inner = band("inner_drum", 1.120 * R, 1.620 * R, Z_INNER, M_HULL, depth=0.20, segs=160)
lip1 = band("inner_lip", 1.120 * R, 1.150 * R, Z_INNER + 0.004, M_RIM)
lip2 = band("inner_lip2", 1.590 * R, 1.620 * R, Z_INNER + 0.004, M_RIM)
TICKS = []
for i in range(96):
    a = i * (360.0 / 96.0)
    TICKS.append(band("tick_%03d" % i, 1.230 * R, 1.262 * R, Z_TICK, M_TICK,
                      segs=2, a0=a, a1=a + 0.55))
for i in range(12):
    a = i * 30.0
    TICKS.append(band("tickbig_%02d" % i, 1.215 * R, 1.275 * R, Z_TICK + 0.002,
                      M_TICK, segs=2, a0=a, a1=a + 1.5))
GROUPS["inner"] += [inner, lip1, lip2] + TICKS

# ---------------------------------------------------------------- ⑤ 外壳 16 段（加厚到 0.28）
HULL_OBJS = []
for i in range(HULL_N):
    a0 = i * 22.5 + 0.9
    a1 = (i + 1) * 22.5 - 0.9
    HULL_OBJS.append(band("hull_%02d" % i, 1.700 * R, 3.020 * R, Z_HULL,
                          HULL_MATS[i], depth=0.28, segs=10, a0=a0, a1=a1))
    for f, rr in ((0.10, 1.72), (0.58, 2.26)):
        HULL_OBJS.append(band("hull_rib_%02d_%d" % (i, int(f * 100)),
                              rr * R, (rr + 0.055) * R, Z_HULL + 0.030,
                              M_HULL3, segs=6, a0=a0 + 1.0, a1=a0 + 2.4))
    HULL_OBJS.append(band("hull_edge_%02d" % i, 2.985 * R, 3.020 * R,
                          Z_HULL + 0.008, M_RIM, segs=8, a0=a0, a1=a1))

outer = band("outer_ring", 3.020 * R, 3.120 * R, Z_HULL, M_HULL2, depth=0.30, segs=180)
outerlip = band("outer_lip", 3.100 * R, 3.120 * R, Z_HULL + 0.010, M_RIM, segs=180)
GROUPS["hull"] += HULL_OBJS + [outer, outerlip]

# ---------------------------------------------------------------- 青弧（移到大盘外沿上方）
ARC_OBJS = []
for i, (a0, a1, rr) in enumerate((
        (196, 334, 1.905), (-24, 96, 2.290), (108, 176, 2.055))):
    ARC_OBJS.append(band("arc_%d" % i, rr * R, (rr + 0.019) * R, Z_ARC,
                         M_ARC, segs=64, a0=a0, a1=a1))
GROUPS["arc"] += ARC_OBJS

# ---------------------------------------------------------------- 落位关键帧：由内向外一层层长
key_scale(GROUPS["core"], 1, 0.16, 44, 1.0)
key_scale(GROUPS["lamp"], 46, 0.42, 96, 1.0)
key_scale(GROUPS["inner"], 88, 0.55, 158, 1.0)
key_scale(GROUPS["hull"], 148, 0.22, 232, 1.0)
key_scale(GROUPS["arc"], 150, 0.70, 226, 1.0)
key_scale(GROUPS["glass"], 196, 0.80, 268, 1.0)

# ---------------------------------------------------------------- 灯光
def area_light(name, loc, rot, size, energy, color):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.size = size
    ld.energy = energy
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    ob.rotation_euler = rot
    return ob


area_light("key", (0.0, -2.6, 5.4), (math.radians(24), 0, 0), 4.6, 108, (0.80, 0.90, 1.0))
area_light("fill", (-3.8, 1.6, 3.4), (math.radians(30), math.radians(-40), 0), 5.0, 52, (0.62, 0.82, 1.0))
area_light("rim", (3.2, -3.6, 2.0), (math.radians(62), math.radians(42), 0), 4.0, 70, (0.90, 0.95, 1.0))

# ---------------------------------------------------------------- 相机（28~30 度仰角，能读出内壁与厚度）
cd = bpy.data.cameras.new("Cam")
cd.lens = 38
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, 0.10)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")

# (帧, y 后退, z 高度)：y/z ≈ 0.53 即 28 度仰角
CAM_KEYS = [(1, -7.90, 14.60), (44, -7.62, 14.05), (196, -7.30, 13.30),
            (222, -4.78, 8.68), (240, -4.58, 8.28), (252, -4.62, 8.36),
            (330, -4.68, 8.48), (384, -4.70, 8.56)]
for f, y, z in CAM_KEYS:
    cam.location = (0.0, y, z)
    cam.keyframe_insert(data_path="location", frame=f, index=1)
    cam.keyframe_insert(data_path="location", frame=f, index=2)
try:
    for fc in cam.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "EASE_IN_OUT"
except Exception as e:
    print("curve style err", e)

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v27.blend"
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("reactor v27 built:", len([o for o in scene.objects if o.type == 'MESH']), "meshes")
