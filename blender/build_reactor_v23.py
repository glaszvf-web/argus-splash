# -*- coding: utf-8 -*-
"""
方舟反应炉 v23 —— 彻底重做。

旧版（v22 及以前）被判「一堆铁片 / 铁饼」，根因有三：
  1. 外圈是 18~48 片同高的扇形块平铺，没有高低层次，远看就是一块带纹路的饼；
  2. 灯带只在最外圈，中心三角太薄，整台机器没有「由内向外一层层抬起来」的落差；
  3. 相机俯角 / 透视把盘面压扁。

D 片（build/ref/D2.png）逐层拆出来的真实结构，就五层，从内到外：
  ① 核心：一个小的白色倒三角，最亮的一点
  ② 玻璃盘：大的倒三角蓝玻璃，往里凹，边上有一圈细白描边
  ③ 灯环：紧贴三角外接圆的 8 段白色灯带（段间有暗缝），整台机器最亮的一圈
  ④ 内壳：一段圆柱内壁（能看到厚度和内壁反光），顶面一圈细刻度
  ⑤ 外壳：16 段深蓝金属扇块，每段有凸起的棱线，段与段之间留缝
  外加 4 条青色细弧跨在外壳上方，是整幅画面唯一的冷青色。

点亮次序（D 片实测）：核先立住 → 灯环亮 → 内壳抬起来 → 外壳才铺开。
本脚本按三段关键帧做：外壳 1→60，内壳与灯环 60→150，核与玻璃 150→300。
中段 210~262 帧插一次快速推近（穿镜头感），再缓缓退回稳定构图。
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
    scene.eevee.taa_render_samples = 24
except Exception:
    pass

world = bpy.data.worlds.new("W_V23")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.0012, 0.0030, 0.0072, 1.0)
bg.inputs[1].default_value = 0.006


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


M_HULL = mk("M_HULL", (0.0125, 0.0210, 0.0360), rough=0.30)          # 外壳主金属
M_HULL2 = mk("M_HULL2", (0.0060, 0.0110, 0.0195), rough=0.42)        # 缝隙里的暗金属
M_HULL3 = mk("M_HULL3", (0.0260, 0.0410, 0.0640), rough=0.22)        # 凸棱受光面
M_RIM = mk("M_RIM", (0.20, 0.34, 0.50), rough=0.18, emis=(0.36, 0.62, 1.0), emis_str=0.0)
M_LAMP = mk("M_LAMP", (0.92, 0.96, 1.0), rough=0.40, metallic=0.0,
            emis=(0.90, 0.96, 1.0), emis_str=0.0)
M_TICK = mk("M_TICK", (0.40, 0.52, 0.68), rough=0.35, metallic=0.0,
            emis=(0.62, 0.82, 1.0), emis_str=0.0)
M_GLASS = mk("M_GLASS", (0.0160, 0.0520, 0.1150), rough=0.16, metallic=0.35,
             emis=(0.12, 0.42, 0.90), emis_str=0.0)
M_GLASS2 = mk("M_GLASS2", (0.0240, 0.0780, 0.1650), rough=0.12, metallic=0.30,
              emis=(0.16, 0.52, 1.00), emis_str=0.0)
M_TRI_EDGE = mk("M_TRI_EDGE", (0.60, 0.78, 0.96), rough=0.20, metallic=0.0,
                emis=(0.76, 0.90, 1.0), emis_str=0.0)
M_CORE = mk("M_CORE", (0.95, 0.98, 1.00), rough=0.30, metallic=0.0,
            emis=(0.96, 0.99, 1.0), emis_str=0.0)
M_ARC = mk("M_ARC", (0.20, 0.62, 0.90), rough=0.25, metallic=0.0,
           emis=(0.24, 0.74, 1.0), emis_str=0.0)

# 三段起亮
key_emis(M_ARC, [(1, 0.0), (26, 0.55), (60, 1.35), (210, 1.55), (384, 1.15)])
key_emis(M_RIM, [(1, 0.0), (24, 0.30), (70, 0.75), (384, 0.62)])
key_emis(M_TICK, [(1, 0.0), (66, 0.35), (150, 1.35), (384, 1.05)])
key_emis(M_LAMP, [(1, 0.0), (62, 0.25), (110, 4.20), (190, 5.60), (384, 4.60)])
key_emis(M_TRI_EDGE, [(1, 0.0), (146, 0.30), (210, 1.50), (384, 1.20)])
key_emis(M_GLASS, [(1, 0.0), (150, 0.30), (240, 0.95), (384, 0.80)])
key_emis(M_GLASS2, [(1, 0.0), (152, 0.20), (238, 0.75), (384, 0.60)])
key_emis(M_CORE, [(1, 0.0), (140, 0.40), (200, 2.60), (250, 3.40), (384, 2.80)])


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
    """一整段扇环（可只画一段弧）。depth>0 时向下挤出内外侧壁，能看出厚度。"""
    verts, faces = [], []
    a0r, a1r = math.radians(a0), math.radians(a1)
    n = max(2, segs)
    # 顶面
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
        # 两端的封口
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
    """倒三角三个顶点：左上、右上、正下。"""
    return [
        (cx - 0.866 * r, 0.5 * r, cz),
        (cx + 0.866 * r, 0.5 * r, cz),
        (cx, -1.0 * r, cz),
    ]


def tri_face(name, r, z, mat, inset=1.0, cx=0.0):
    p = tri_pts(r * inset, z, cx)
    return mesh_obj(name, p, [(0, 1, 2)], mat)


# ---------------------------------------------------------------- 尺寸
R = 1.0                     # 三角外接半径
Z_CORE = 0.055
Z_GLASS = 0.022
Z_FRAME = 0.040
Z_LAMP = 0.075
Z_INNER = 0.105
Z_TICK = 0.120
Z_HULL = 0.135
Z_ARC = 0.185

# ---------------------------------------------------------------- ① 核
tri_face("core_tri", 0.165, Z_CORE, M_CORE)

# ---------------------------------------------------------------- ② 玻璃盘（内凹，三片拼）
gl_pts = tri_pts(0.86 * R, Z_GLASS + 0.010)
mid = (0.0, 0.0, Z_GLASS - 0.030)      # 中心凹下去
mesh_obj("glass_a", [gl_pts[0], gl_pts[1], gl_pts[2], mid],
         [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M_GLASS)
# 玻璃盘上再叠一层更窄的亮面，做参考片里那几道竖向折线
gl2 = tri_pts(0.62 * R, Z_GLASS + 0.004)
mesh_obj("glass_b", gl2, [(0, 1, 2)], M_GLASS2)

# 三角描边（三段细条，贴着三角三条边）
def tri_edge(name, r, width, z, mat):
    p = tri_pts(r, z)
    objs = []
    cx, cy = 0.0, 0.0
    for i in range(3):
        a = p[i]
        b = p[(i + 1) % 3]
        # 沿边做一条细长四边形，法向朝内外各半个宽
        ex, ey = b[0] - a[0], b[1] - a[1]
        L = math.hypot(ex, ey)
        nx, ny = -ey / L * width, ex / L * width
        v = [(a[0] - nx, a[1] - ny, z), (a[0] + nx, a[1] + ny, z),
             (b[0] + nx, b[1] + ny, z), (b[0] - nx, b[1] - ny, z)]
        objs.append(mesh_obj("%s_%d" % (name, i), v, [(0, 1, 2, 3)], mat))
    return objs


tri_edge("tri_edge", 0.88 * R, 0.016, Z_FRAME + 0.010, M_TRI_EDGE)
tri_edge("tri_frame", 0.925 * R, 0.026, Z_FRAME, M_HULL3)

# ---------------------------------------------------------------- ③ 8 段灯环
LAMP_N = 8
LAMP_R0, LAMP_R1 = 1.030 * R, 1.085 * R
for i in range(LAMP_N):
    a0 = i * 45.0 + 3.2
    a1 = (i + 1) * 45.0 - 3.2
    band("lamp_%02d" % i, LAMP_R0, LAMP_R1, Z_LAMP, M_LAMP, depth=0.012,
         segs=24, a0=a0, a1=a1)
    # 灯带座（灯下面那条暗槽）
band("lamp_seat", 0.980 * R, 1.115 * R, Z_LAMP - 0.014, M_HULL2, depth=0.02)

# ---------------------------------------------------------------- ④ 内壳
band("inner_drum", 1.120 * R, 1.620 * R, Z_INNER, M_HULL, depth=0.055, segs=160)
# 内壁亮线（从外侧看是立柱反光）
band("inner_lip", 1.120 * R, 1.150 * R, Z_INNER + 0.004, M_RIM)
band("inner_lip2", 1.590 * R, 1.620 * R, Z_INNER + 0.004, M_RIM)
# 内壳上的 96 根细刻度
for i in range(96):
    a = i * (360.0 / 96.0)
    band("tick_%03d" % i, 1.230 * R, 1.262 * R, Z_TICK, M_TICK, segs=2,
         a0=a, a1=a + 0.55)
# 一圈更长的刻度（每 8 根一次）
for i in range(12):
    a = i * 30.0
    band("tickbig_%02d" % i, 1.215 * R, 1.275 * R, Z_TICK + 0.002, M_TICK,
         segs=2, a0=a, a1=a + 1.5)

# ---------------------------------------------------------------- ⑤ 外壳 16 段
HULL_N = 16
for i in range(HULL_N):
    a0 = i * 22.5 + 0.9
    a1 = (i + 1) * 22.5 - 0.9
    band("hull_%02d" % i, 1.700 * R, 3.020 * R, Z_HULL, M_HULL, depth=0.085,
         segs=10, a0=a0, a1=a1)
    # 每段两条凸棱（参考片扇块上有受光的竖向棱线）
    for f, rr in ((0.10, 1.72), (0.62, 2.28)):
        band("hull_rib_%02d_%d" % (i, int(f * 100)), rr * R, (rr + 0.055) * R,
             Z_HULL + 0.012, M_HULL3, segs=6, a0=a0 + 1.0, a1=a0 + 2.2)
    # 段内沿一条细亮边
    band("hull_edge_%02d" % i, 2.985 * R, 3.020 * R, Z_HULL + 0.006, M_RIM,
         segs=8, a0=a0, a1=a1)

# 外沿深环
band("outer_ring", 3.020 * R, 3.120 * R, Z_HULL, M_HULL2, depth=0.10, segs=180)
band("outer_lip", 3.100 * R, 3.120 * R, Z_HULL + 0.008, M_RIM, segs=180)

# ---------------------------------------------------------------- 青弧
for i, (a0, a1, rr) in enumerate((
        (-150, -30, 1.34), (-30, 90, 1.30), (90, 200, 1.36), (200, 330, 1.28))):
    band("arc_%d" % i, rr * R, (rr + 0.035) * R, Z_ARC, M_ARC, segs=64,
         a0=a0, a1=a1)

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


area_light("key", (0.0, -2.0, 5.2), (math.radians(20), 0, 0), 4.6, 120, (0.80, 0.90, 1.0))
area_light("fill", (-3.4, 1.4, 3.6), (math.radians(28), math.radians(-38), 0), 5.0, 60, (0.62, 0.82, 1.0))
area_light("rim", (2.8, -3.2, 2.2), (math.radians(58), math.radians(40), 0), 4.0, 55, (0.90, 0.95, 1.0))

# ---------------------------------------------------------------- 相机
cd = bpy.data.cameras.new("Cam")
cd.lens = 35
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, 0.06)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")

# 一路推近：15.4 → 14.6，210~262 帧快速穿过，之后稳定
CAM_KEYS = [(1, 15.60, -2.85), (44, 15.10, -2.75), (206, 14.55, -2.60),
            (238, 10.60, -1.90), (262, 9.90, -1.78), (330, 10.20, -1.84),
            (384, 10.35, -1.88)]
for f, z, y in CAM_KEYS:
    cam.location = (0.0, y, z)
    cam.keyframe_insert(data_path="location", frame=f, index=2)
    cam.keyframe_insert(data_path="location", frame=f, index=1)
try:
    for fc in cam.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "EASE_IN_OUT"
except Exception as e:
    print("curve style err", e)

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v23.blend"
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("reactor v23 built:", len([o for o in scene.objects if o.type == 'MESH']), "meshes")
