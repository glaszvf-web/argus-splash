# -*- coding: utf-8 -*-
"""
方舟反应炉 v28 —— 从「同心圆环贴图」改成「真正的立体机件」。

为什么 v23~v27 读起来像 2D 平面动画：
  1. 相机仰角只有 28 度，正圆几乎不压扁（cos28 = 0.88），视觉上没有透视；
  2. 所有部件都是「水平薄片 + 向下挤出」的同心环，从上往下看只剩顶面，
     侧壁全被自己盖住，表面没有一条能读书厚度的边；
  3. 中心三角是一张平的三角面片，没有厚度也没有斜面；
  4. 没有横向视差，只有推近拉远，本质上是缩放一张图。

参考片（build/ref/D2.png）实measure：
  · 外圈是明显的椭圆，上下压扁约 23~28%，也就是相机仰角 40 度上下；
  · 外壳扇块是「内低外高」的斜坡块，每段能看到顶面、内壁和两侧壁；
  · 内壳是一段真圆柱内壁，仰角下露出一圈内壁反光；
  · 中心三角是棱台：底宽、顶窄、中心凹，最前面还凸起一颗小白三角。

v28 的做法：
  · 相机抬到 41 度仰角 + 240 帧横向平移 1.6 个单位，产生真实视差；
  · 外壳 16 段改成封闭楔形块（内沿 z 0.16、外沿 z 0.44、厚 0.30），斜坡可见；
  · 内壳做成真圆柱壁（厚 0.30），仰角下露出内壁；
  · 中心三角改成立体棱台 + 凸起白芯；
  · 盘外加两圈大半径开口弧，是参考片里那层「仪表外框」。
"""

import bpy
import math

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

world = bpy.data.worlds.new("W_V40")
scene.world = world
world.use_nodes = True
nt = world.node_tree
for nd in list(nt.nodes):
    if nd.type != "OUTPUT_WORLD":
        nt.nodes.remove(nd)
out_node = [nd for nd in nt.nodes if nd.type == "OUTPUT_WORLD"][0]

bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[1].default_value = 0.30
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.18
ramp.color_ramp.elements[0].color = (0.0010, 0.0022, 0.0050, 1.0)
ramp.color_ramp.elements[1].position = 0.92
ramp.color_ramp.elements[1].color = (0.0900, 0.1450, 0.2150, 1.0)
mid = ramp.color_ramp.elements.new(0.55)
mid.color = (0.0200, 0.0430, 0.0780, 1.0)

grad = nt.nodes.new("ShaderNodeTexGradient")
grad.gradient_type = "LINEAR"
mapping = nt.nodes.new("ShaderNodeMapping")
mapping.inputs["Location"].default_value = (0, 0, 0)
mapping.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
mapping.inputs["Scale"].default_value = (1, 1, 1)
coord = nt.nodes.new("ShaderNodeTexCoord")

nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Color"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bg.inputs[0])
nt.links.new(bg.outputs["Background"], out_node.inputs["Surface"])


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


M_HULL = mk("M_HULL", (0.0330, 0.0480, 0.0720), rough=0.50, metallic=0.12)
M_HULL2 = mk("M_HULL2", (0.0080, 0.0130, 0.0225), rough=0.46)
M_HULL3 = mk("M_HULL3", (0.1900, 0.2400, 0.3000), rough=0.40, metallic=0.18)
M_RIM = mk("M_RIM", (0.24, 0.38, 0.54), rough=0.14,
           emis=(0.34, 0.60, 1.0), emis_str=0.0)
M_TICK = mk("M_TICK", (0.42, 0.55, 0.70), rough=0.30, metallic=0.0,
            emis=(0.62, 0.82, 1.0), emis_str=0.0)
M_GLASS = mk("M_GLASS", (0.0090, 0.0240, 0.0620), rough=0.16, metallic=0.22,
             emis=(0.12, 0.42, 0.90), emis_str=0.0)
M_GLASS2 = mk("M_GLASS2", (0.0140, 0.0450, 0.1050), rough=0.12, metallic=0.22,
              emis=(0.16, 0.52, 1.00), emis_str=0.0)
M_VEIN = mk("M_VEIN", (0.52, 0.74, 0.97), rough=0.16, metallic=0.0,
            emis=(0.58, 0.80, 1.0), emis_str=0.0)
M_TRI_EDGE = mk("M_TRI_EDGE", (0.62, 0.80, 0.98), rough=0.16, metallic=0.0,
                emis=(0.78, 0.92, 1.0), emis_str=0.0)
M_CORE = mk("M_CORE", (0.95, 0.98, 1.00), rough=0.26, metallic=0.0,
            emis=(0.96, 0.99, 1.0), emis_str=0.0)
M_ARC = mk("M_ARC", (0.14, 0.52, 0.84), rough=0.20, metallic=0.0,
           emis=(0.22, 0.72, 1.0), emis_str=0.0)
M_ARC2 = mk("M_ARC2", (0.16, 0.40, 0.62), rough=0.30, metallic=0.4,
            emis=(0.10, 0.34, 0.62), emis_str=0.0)

key_emis(M_ARC, [(1, 0.0), (70, 0.0), (150, 0.90), (230, 1.80), (384, 1.35)])
key_emis(M_ARC2, [(1, 0.0), (60, 0.0), (140, 0.35), (384, 0.26)])
key_emis(M_RIM, [(1, 0.0), (60, 0.0), (150, 0.75), (240, 1.00), (384, 0.72)])
key_emis(M_TICK, [(1, 0.0), (85, 0.0), (170, 1.35), (384, 1.00)])
key_emis(M_TRI_EDGE, [(1, 0.0), (34, 0.30), (96, 2.20), (384, 1.75)])
key_emis(M_VEIN, [(1, 0.0), (150, 0.0), (250, 1.25), (384, 0.95)])
key_emis(M_GLASS, [(1, 0.0), (150, 0.0), (240, 0.20), (384, 0.15)])
key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.26), (384, 0.20)])
key_emis(M_CORE, [(1, 0.02), (10, 1.1), (60, 2.8), (140, 2.4), (210, 4.2), (384, 3.4)])

LAMP_N = 8
LAMP_MATS = []
for i in range(LAMP_N):
    m = mk("M_LAMP_%02d" % i, (0.93, 0.97, 1.0), rough=0.34, metallic=0.0,
           emis=(0.90, 0.96, 1.0), emis_str=0.0)
    t = 50 + i * 6
    key_emis(m, [(1, 0.0), (t, 0.40), (t + 22, 15.00), (200, 17.50), (384, 14.20)])
    LAMP_MATS.append(m)

HULL_N = 16
HULL_MATS = []
for i in range(HULL_N):
    m = mk("M_HULL_%02d" % i, (0.0400, 0.0580, 0.0880), rough=0.52, metallic=0.10,
           emis=(0.10, 0.26, 0.50), emis_str=0.0)
    t = 150 + i * 4
    key_emis(m, [(1, 0.0), (t, 0.0), (t + 30, 0.020), (384, 0.014)])
    HULL_MATS.append(m)


# ---------------------------------------------------------------- 几何工具
def mesh_obj(name, verts, faces, mat):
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


def wedge(name, r_in, r_out, z_in, z_out, depth, mat, a0=0.0, a1=360.0):
    """内低外高的封闭楔形块：顶面是斜坡，仰角下能同时看到顶面、内壁、两侧壁。"""
    a0r, a1r = math.radians(a0), math.radians(a1)
    cs = [(math.cos(a0r), math.sin(a0r)), (math.cos(a1r), math.sin(a1r))]
    verts = []
    # 0-3 顶面：内沿两点（低）、外沿两点（高）
    verts.append((cs[0][0] * r_in, cs[0][1] * r_in, z_in))
    verts.append((cs[1][0] * r_in, cs[1][1] * r_in, z_in))
    verts.append((cs[1][0] * r_out, cs[1][1] * r_out, z_out))
    verts.append((cs[0][0] * r_out, cs[0][1] * r_out, z_out))
    # 4-7 底面
    verts.append((cs[0][0] * r_in, cs[0][1] * r_in, z_in - depth))
    verts.append((cs[1][0] * r_in, cs[1][1] * r_in, z_in - depth))
    verts.append((cs[1][0] * r_out, cs[1][1] * r_out, z_out - depth))
    verts.append((cs[0][0] * r_out, cs[0][1] * r_out, z_out - depth))
    faces = [(0, 1, 2, 3),           # 顶面（斜坡）
             (7, 6, 5, 4),           # 底面
             (4, 5, 1, 0),           # 内壁
             (6, 7, 3, 2),           # 外壁
             (5, 6, 2, 1),           # 侧壁 a1
             (7, 4, 0, 3)]           # 侧壁 a0
    return mesh_obj(name, verts, faces, mat)


def tri_pts(r, cz=0.0, cx=0.0):
    return [
        (cx - 0.866 * r, 0.5 * r, cz),
        (cx + 0.866 * r, 0.5 * r, cz),
        (cx, -1.0 * r, cz),
    ]


def tri_prism(name, r_bot, r_top, z_bot, z_top, mat):
    """立体三角棱台：底面大、顶面小，收出斜面。"""
    pb = tri_pts(r_bot, z_bot)
    pt = tri_pts(r_top, z_top)
    verts = pb + pt
    faces = [(3, 4, 5),           # 顶面
             (2, 1, 0),           # 底面
             (0, 1, 4, 3),
             (1, 2, 5, 4),
             (2, 0, 3, 5)]
    return mesh_obj(name, verts, faces, mat)


def key_scale(objs, f0, s0, f1, s1):
    for ob in objs:
        ob.scale = (s0, s0, s0)
        ob.keyframe_insert(data_path="scale", frame=f0)
        ob.scale = (s1, s1, s1)
        ob.keyframe_insert(data_path="scale", frame=f1)


R = 1.0
Z_CORE = 0.236
Z_GLASS = 0.148
Z_TRI_BASE = 0.040
Z_LAMP = 0.132
Z_INNER = 0.150
Z_TICK = 0.172
Z_HULL_IN = 0.160
Z_HULL_OUT = 0.500
Z_ARC = 0.500

GROUPS = {"core": [], "lamp": [], "inner": [], "hull": [], "arc": [], "glass": []}

# ---------------------------------------------------------------- ① 中心：立体三角棱台 + 凸起白芯
tri_body = tri_prism("tri_body", 0.985 * R, 0.760 * R, Z_TRI_BASE, Z_GLASS - 0.010, M_HULL)
GROUPS["inner"].append(tri_body)

_gp = tri_pts(0.700 * R, Z_GLASS + 0.026)
_mid = (0.0, 0.0, Z_GLASS - 0.020)
glass_top = mesh_obj("glass_top", [_gp[0], _gp[1], _gp[2], _mid],
                     [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M_GLASS)
GROUPS["glass"].append(glass_top)

glass_in = tri_prism("glass_in", 0.520 * R, 0.470 * R, Z_GLASS + 0.004, Z_GLASS + 0.006, M_GLASS2)
GROUPS["glass"].append(glass_in)

# 三角内纹：从中心向三角底点的三道细折线（贴在玻璃面上）
# 三角内部只留玻璃本身，不再加细线（会被透视读出划痕感）
GROUPS["glass"] += []

# 三角边描线（浮在棱台的斜边上）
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


def tri_bar(name, r, width, z_lo, z_hi, mat):
    """沿三角三条边立起来的实体框条：有内外两个侧面，仰角下读得出厚度。"""
    p = tri_pts(r, 0.0)
    objs = []
    for i in range(3):
        a = p[i]
        b = p[(i + 1) % 3]
        ex, ey = b[0] - a[0], b[1] - a[1]
        L = math.hypot(ex, ey) or 1.0
        nx, ny = -ey / L * width, ex / L * width
        verts = [
            (a[0] - nx, a[1] - ny, z_lo), (a[0] + nx, a[1] + ny, z_lo),
            (b[0] + nx, b[1] + ny, z_lo), (b[0] - nx, b[1] - ny, z_lo),
            (a[0] - nx, a[1] - ny, z_hi), (a[0] + nx, a[1] + ny, z_hi),
            (b[0] + nx, b[1] + ny, z_hi), (b[0] - nx, b[1] - ny, z_hi),
        ]
        faces = [(4, 5, 6, 7), (3, 2, 1, 0),
                 (0, 1, 5, 4), (2, 3, 7, 6),
                 (1, 2, 6, 5), (3, 0, 4, 7)]
        objs.append(mesh_obj("%s_%d" % (name, i), verts, faces, mat))
    return objs


GROUPS["core"] += tri_bar("tri_bar", 0.722 * R, 0.026, Z_GLASS - 0.004,
                          Z_GLASS + 0.048, M_HULL3)
GROUPS["core"] += tri_bar("tri_glow", 0.748 * R, 0.010, Z_GLASS + 0.030,
                          Z_GLASS + 0.034, M_TRI_EDGE)

CORE_TIP = tri_prism("core_tip", 0.200 * R, 0.120 * R, Z_GLASS - 0.010, Z_CORE + 0.036, M_CORE)
GROUPS["core"].append(CORE_TIP)

# ---------------------------------------------------------------- ② 8 段灯环（厚壁楔形）
LAMP_OBJS = []
for i in range(LAMP_N):
    a0 = i * 45.0 + 5.0
    a1 = (i + 1) * 45.0 - 5.0
    LAMP_OBJS.append(band("lamp_%02d" % i, 1.020 * R, 1.150 * R, Z_LAMP,
                          LAMP_MATS[i], depth=0.075, segs=24, a0=a0, a1=a1))
seat = band("lamp_seat", 0.995 * R, 1.175 * R, Z_LAMP - 0.020, M_HULL2, depth=0.10)
M_BEAD = mk("M_BEAD", (0.95, 0.98, 1.0), rough=0.30, metallic=0.0,
            emis=(0.88, 0.95, 1.0), emis_str=0.0)
key_emis(M_BEAD, [(1, 0.0), (58, 0.0), (104, 9.0), (200, 11.0), (384, 9.0)])
for i in range(96):
    a = i * 3.75
    LAMP_OBJS.append(band("bead_%02d" % i, 1.158 * R, 1.176 * R, Z_LAMP + 0.034,
                          M_BEAD, segs=2, a0=a, a1=a + 1.7))
GROUPS["lamp"] += LAMP_OBJS + [seat]

# ---------------------------------------------------------------- ③ 内壳：真圆柱内壁（厚 0.34）
inner = band("inner_drum", 1.175 * R, 1.700 * R, Z_INNER, M_HULL, depth=0.34, segs=160)
GROUPS["inner"].append(inner)
lip_in = band("inner_lip", 1.175 * R, 1.205 * R, Z_INNER + 0.006, M_RIM)
lip_out = band("inner_lip2", 1.672 * R, 1.700 * R, Z_INNER + 0.006, M_RIM)
GROUPS["inner"] += [lip_in, lip_out]

TICKS = []
for i in range(96):
    a = i * (360.0 / 96.0)
    TICKS.append(band("tick_%03d" % i, 1.300 * R, 1.335 * R, Z_TICK, M_TICK,
                      segs=2, a0=a, a1=a + 0.55))
for i in range(12):
    a = i * 30.0
    TICKS.append(band("tickbig_%02d" % i, 1.282 * R, 1.352 * R, Z_TICK + 0.004,
                      M_TICK, segs=2, a0=a, a1=a + 1.5))
GROUPS["inner"] += TICKS

# ---------------------------------------------------------------- ④ 外壳 16 段：内低外高斜坡块
HULL_OBJS = []
for i in range(HULL_N):
    a0 = i * 22.5 + 1.7
    a1 = (i + 1) * 22.5 - 1.7
    # 每段给一个固定高度错位：旋转对称一破，光下的明暗差就出来了
    dz = (((i * 7) % 5) - 2) * 0.018
    HULL_OBJS.append(wedge("hull_%02d" % i, 1.760 * R, 3.010 * R,
                           Z_HULL_IN + dz, Z_HULL_OUT + dz, 0.30,
                           HULL_MATS[i], a0=a0, a1=a1))
    # 段中央一条凸棱（顺着斜坡走，仰角下是受光的一条亮棱）
    HULL_OBJS.append(wedge("hull_rib_%02d" % i, 1.900 * R, 2.880 * R,
                           Z_HULL_IN + 0.030, Z_HULL_OUT + 0.028, 0.035,
                           M_HULL3, a0=a0 + 8.2, a1=a0 + 10.6))
    for off, w0, w1 in ((3.8, 4.4, 5.6), (12.6, 13.2, 14.4)):
        HULL_OBJS.append(wedge("hull_rib2_%02d_%d" % (i, int(off * 10)),
                               2.150 * R, 2.720 * R,
                               Z_HULL_IN + 0.012, Z_HULL_OUT + 0.012, 0.018,
                               M_HULL3, a0=a0 + w0, a1=a0 + w1))
    # 外沿亮边
    HULL_OBJS.append(band("hull_edge_%02d" % i, 2.930 * R, 3.010 * R,
                          Z_HULL_OUT + 0.004, M_RIM, segs=8, a0=a0, a1=a1))

outer = band("outer_ring", 3.010 * R, 3.135 * R, Z_HULL_OUT, M_HULL2, depth=0.44, segs=180)
outerlip = band("outer_lip", 3.115 * R, 3.135 * R, Z_HULL_OUT + 0.010, M_RIM, segs=180)
# 真正拔起来的外框：比盘面高 0.30，仰角下露出一条明确的侧壁阴影
FRAME_Z = Z_HULL_OUT + 0.38
frame_ring = band("frame_ring", 3.010 * R, 3.100 * R, FRAME_Z, M_HULL, depth=0.30, segs=200)
frame_lip = band("frame_lip", 3.088 * R, 3.100 * R, FRAME_Z + 0.008, M_HULL3, segs=200)
frame_lip_in = band("frame_lip_in", 3.010 * R, 3.022 * R, FRAME_Z + 0.008, M_RIM, segs=200)
outerlip_top = outerlip

GROUPS["hull"] += [frame_ring, frame_lip, frame_lip_in]
GROUPS["hull"] += HULL_OBJS + [outer, outerlip]

# ---------------------------------------------------------------- ⑤ 盘外装饰弧（参考片那层仪表外框）
ARC_OBJS = []
# 盘内只留几条短青刻度（在外壳扇块的外半段），不再做大半径弧
for i in range(0, HULL_N, 2):
    aa = i * 22.5 + 6.2
    ARC_OBJS.append(band("arcmark_%02d" % i, 2.930 * R, 2.986 * R,
                         Z_HULL_OUT + 0.014, M_ARC, segs=3, a0=aa, a1=aa + 1.9))
for i, (a0, a1) in enumerate(((20, 150), (168, 300))):
    ARC_OBJS.append(band("arc2_%d" % i, 3.150 * R, 3.178 * R, 0.500, M_ARC2,
                         segs=80, a0=a0, a1=a1))
GROUPS["arc"] += ARC_OBJS

# ---------------------------------------------------------------- 真转动（视差）
def spin_z(objs, deg0, deg1, f0=1, f1=384):
    for ob in objs:
        ob.rotation_mode = "XYZ"
        ob.rotation_euler = (0, 0, math.radians(deg0))
        ob.keyframe_insert(data_path="rotation_euler", frame=f0, index=2)
        ob.rotation_euler = (0, 0, math.radians(deg1))
        ob.keyframe_insert(data_path="rotation_euler", frame=f1, index=2)


spin_z(GROUPS["hull"], 0, 13)
spin_z(GROUPS["inner"], 0, -7)

# ---------------------------------------------------------------- 落位关键帧
key_scale(GROUPS["core"], 1, 0.16, 44, 1.0)
key_scale(GROUPS["lamp"], 46, 0.42, 96, 1.0)
key_scale(GROUPS["inner"], 88, 0.55, 158, 1.0)
key_scale(GROUPS["hull"], 148, 0.22, 232, 1.0)
key_scale(GROUPS["arc"], 150, 0.70, 226, 1.0)
key_scale(GROUPS["glass"], 196, 0.80, 268, 1.0)

# ---------------------------------------------------------------- 灯光（侧向硬光，打出棱线阴影）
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


light_tgt = bpy.data.objects.new("LightTarget", None)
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
spot("key", (-5.6, -4.0, 4.9), 760, 56, 0.28, (0.86, 0.93, 1.0))
spot("kick", (4.2, 1.4, 2.4), 120, 30, 0.50, (0.55, 0.78, 1.0))
area_light("rim", (1.2, -5.2, 4.4), (math.radians(20), math.radians(12), 0),
           2.2, 60, (0.92, 0.96, 1.0))

# ---------------------------------------------------------------- 相机：41 度仰角 + 横向视差
cd = bpy.data.cameras.new("Cam")
cd.lens = 42
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, 0.16)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")

# (帧, x 横移, y 后退, z 高度)：x 从 -3.5 走到 -1.7，产生 3/4 视角与视差
# 仰角 46 度：y/z = tan(46) = 1.036，|v| 即距离
CAM_KEYS = [(1, -4.20, -11.60, 11.20),
            (44, -4.00, -11.30, 10.92),
            (196, -3.30, -10.95, 10.58),
            (222, -2.00, -8.05, 7.78),
            (240, -1.80, -8.55, 8.26),
            (252, -1.82, -8.85, 8.55),
            (330, -1.95, -9.25, 8.94),
            (384, -2.00, -9.36, 9.04)]
for f, x, y, z in CAM_KEYS:
    cam.location = (x, y, z)
    cam.keyframe_insert(data_path="location", frame=f, index=0)
    cam.keyframe_insert(data_path="location", frame=f, index=1)
    cam.keyframe_insert(data_path="location", frame=f, index=2)
try:
    for fc in cam.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "EASE_IN_OUT"
except Exception as e:
    print("curve style err", e)

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v40.blend"
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("reactor v40 built:", len([o for o in scene.objects if o.type == 'MESH']), "meshes")
