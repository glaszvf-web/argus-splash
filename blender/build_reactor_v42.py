# -*- coding: utf-8 -*-
r"""
方舟反应炉 v42 —— 按 build/ref/A5.png（A 片第 5 秒）的真实结构重建。

v41 的结构判断错了：我照 01_front_triangle_2000.jpg 做了「一整片冰蓝发光玻璃 + 三角框」，
但参考视频里三角外面根本不是发光面，而是一圈暗的机械结构。A5 这一帧逐层拆开是这样的：

  ① 外圈 16 段楔形扇块（0.760~1.000R）：每段顶面比邻段略高或略低，段间 1.5° 暗缝，
     块上有细刻线与编号，外壁一直到 z=-0.12 —— 仰角下每块都能读到顶面 + 两块侧壁；
  ② 一圈细齿（0.735~0.760R）：96 根极短刻度，是扇块与内环之间的过渡；
  ③ 薄片绕组环（0.585~0.735R）：8 组 × 12 片竖立的薄板，组间有 4.5° 宽的隔条压住。
     这一圈是整台装置最暗的部分，但每片都有顶面、两面侧壁，仰角下形成「书脊」，
     是立体感最强的一层 —— v40/v41 完全没有这层；
  ④ 三角框（Rv 0.575 / 0.520）：三条宽厚的金属带，比分段扇块更高，压在绕组环上；
  ⑤ 三角晶体（Rv 0.520）：深蓝晶体面，被「中心 → 三个顶点」的放射面切成三块斜面，
     三个面朝向不同，各自吃到不同光量 —— 参考图里那块蓝宝石的层次就是这么来的；
     面上再套两道细同心三角线，中心一颗亮白小三角（唯一强发光的地方）；
  ⑥ 三根粗梁：三角三个顶点各向绕组环伸一根，下顶点那根最长最明显。

色调也改了：整机是深蓝黑金属（base 0.02/0.03/0.055），不是中灰；
发光只留在三角中心与几道细线，靠环境青色反射读出轮廓。
"""

import bpy
import math
import random

random.seed(42)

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
    scene.eevee.taa_render_samples = 40
except Exception:
    pass

# ---------------------------------------------------------------- 世界
world = bpy.data.worlds.new("W_V42")
scene.world = world
world.use_nodes = True
nt = world.node_tree
for nd in list(nt.nodes):
    if nd.type != "OUTPUT_WORLD":
        nt.nodes.remove(nd)
out_node = [nd for nd in nt.nodes if nd.type == "OUTPUT_WORLD"][0]

bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[1].default_value = 0.95
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.12
ramp.color_ramp.elements[0].color = (0.0025, 0.0060, 0.0140, 1.0)
ramp.color_ramp.elements[1].position = 0.92
ramp.color_ramp.elements[1].color = (0.0700, 0.1300, 0.2000, 1.0)
mid = ramp.color_ramp.elements.new(0.50)
mid.color = (0.0140, 0.0330, 0.0620, 1.0)

grad = nt.nodes.new("ShaderNodeTexGradient")
grad.gradient_type = "LINEAR"
mapping = nt.nodes.new("ShaderNodeMapping")
mapping.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
coord = nt.nodes.new("ShaderNodeTexCoord")
nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Color"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bg.inputs[0])
nt.links.new(bg.outputs["Background"], out_node.inputs["Surface"])


# ---------------------------------------------------------------- 材质
def mk(name, base, rough=0.34, metallic=0.9, emis=(0, 0, 0), emis_str=0.0, grain=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    t = m.node_tree
    b = t.nodes.get("Principled BSDF")
    b.inputs["Base Color"].default_value = (*base, 1.0)
    b.inputs["Metallic"].default_value = metallic
    b.inputs["Roughness"].default_value = rough
    try:
        b.inputs["Emission Color"].default_value = (*emis, 1.0)
        b.inputs["Emission Strength"].default_value = emis_str
    except Exception:
        pass
    if grain > 0.0:
        tc = t.nodes.new("ShaderNodeTexCoord")
        nz = t.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = 120.0
        nz.inputs["Detail"].default_value = 6.0
        nz.inputs["Roughness"].default_value = 0.62
        bump = t.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = 0.022
        t.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        t.links.new(nz.outputs["Fac"], bump.inputs["Height"])
        t.links.new(bump.outputs["Normal"], b.inputs["Normal"])
    return m


def key_emis(mat, keys):
    b = mat.node_tree.nodes.get("Principled BSDF")
    s = b.inputs["Emission Strength"]
    for f, v in keys:
        s.default_value = v
        s.keyframe_insert(data_path="default_value", frame=f)


# 深蓝黑金属：metallic 高、rough 低，靠环境与青色主光在棱上出亮边
M_BLOCK = mk("M_BLOCK", (0.013, 0.021, 0.040), rough=0.30, metallic=0.78, grain=0.22)
M_BLOCK2 = mk("M_BLOCK2", (0.007, 0.012, 0.024), rough=0.38, metallic=0.72, grain=0.20)
M_BLOCK3 = mk("M_BLOCK3", (0.030, 0.048, 0.082), rough=0.24, metallic=0.85, grain=0.20)
M_FIN = mk("M_FIN", (0.026, 0.042, 0.074), rough=0.36, metallic=0.55, grain=0.15)
M_SPINE = mk("M_SPINE", (0.020, 0.032, 0.058), rough=0.26, metallic=0.82)
M_BEAM = mk("M_BEAM", (0.028, 0.042, 0.072), rough=0.26, metallic=0.86, grain=0.12)
M_EDGE = mk("M_EDGE", (0.070, 0.120, 0.190), rough=0.22, metallic=0.55,
            emis=(0.10, 0.34, 0.62), emis_str=0.0)
# 晶体：深蓝、半透明的观感用「低 emission + 强菲涅尔级别的高光」近似
M_CRYSTAL = mk("M_CRYSTAL", (0.007, 0.024, 0.058), rough=0.15, metallic=0.28,
               emis=(0.10, 0.42, 0.95), emis_str=0.0)
M_CRYSTAL2 = mk("M_CRYSTAL2", (0.012, 0.040, 0.090), rough=0.12, metallic=0.24,
                emis=(0.16, 0.55, 1.10), emis_str=0.0)
M_CORE = mk("M_CORE", (0.94, 0.97, 1.0), rough=0.22, metallic=0.0,
            emis=(0.90, 0.96, 1.00), emis_str=0.0)
M_TICK = mk("M_TICK", (0.20, 0.40, 0.62), rough=0.30, metallic=0.20,
            emis=(0.30, 0.68, 1.00), emis_str=0.0)

key_emis(M_CORE, [(1, 0.0), (10, 0.6), (34, 2.4), (90, 4.6), (160, 5.4), (300, 5.0), (384, 4.6)])
key_emis(M_EDGE, [(1, 0.0), (46, 0.0), (120, 0.16), (220, 0.26), (384, 0.22)])
key_emis(M_TICK, [(1, 0.0), (70, 0.0), (150, 0.30), (250, 0.46), (384, 0.40)])
key_emis(M_CRYSTAL, [(1, 0.0), (24, 0.0), (84, 0.09), (150, 0.15), (384, 0.12)])
key_emis(M_CRYSTAL2, [(1, 0.0), (34, 0.0), (96, 0.16), (170, 0.26), (384, 0.22)])


# ---------------------------------------------------------------- 几何工具
def new_obj(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    me.update()
    return ob


def ring_pts(r, z, n, a0=0.0):
    return [(math.cos(a0 + 2 * math.pi * i / n) * r, math.sin(a0 + 2 * math.pi * i / n) * r, z)
            for i in range(n)]


def solid_ring(name, r_in, r_out, z_top, z_bot, mat, segs=192):
    n = segs
    verts, faces = [], []
    verts += ring_pts(r_in, z_top, n)
    verts += ring_pts(r_out, z_top, n)
    verts += ring_pts(r_out, z_bot, n)
    verts += ring_pts(r_in, z_bot, n)
    A, B, C, D = 0, n, 2 * n, 3 * n
    for i in range(n):
        j = (i + 1) % n
        faces.append((A + i, B + i, B + j, A + j))
        faces.append((B + i, C + i, C + j, B + j))
        faces.append((C + i, D + i, D + j, C + j))
        faces.append((D + i, A + i, A + j, D + j))
    return new_obj(name, verts, faces, mat)


def wedge_geo(r_in, r_out, z_in, z_out, depth, a0, a1, segs=8):
    """一段楔形扇块：内缘 z_in、外缘 z_out，向下挤出 depth。
    返回 (verts, faces)；用于把 16 段扇块与 96 片绕组拼进同一个 mesh。"""
    n = segs
    verts, faces = [], []
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z_in))
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z_out))
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z_in - depth))
    for i in range(n + 1):
        a = math.radians(a0 + (a1 - a0) * i / n)
        verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z_out - depth))
    N = n + 1
    T_in, T_out, B_in, B_out = 0, N, 2 * N, 3 * N
    for i in range(n):
        faces.append((T_in + i, T_in + i + 1, T_out + i + 1, T_out + i))
        faces.append((B_in + i, B_out + i, B_out + i + 1, B_in + i + 1))
        faces.append((T_out + i, T_out + i + 1, B_out + i + 1, B_out + i))
        faces.append((T_in + i, B_in + i, B_in + i + 1, T_in + i + 1))
    faces.append((T_in, T_out, B_out, B_in))
    faces.append((T_in + n, B_in + n, B_out + n, T_out + n))
    return verts, faces


def merge(name, parts, mat):
    allv, allf = [], []
    for (v, f) in parts:
        base = len(allv)
        allv += v
        allf += [tuple(i + base for i in face) for face in f]
    return new_obj(name, allv, allf, mat)


def tri_pts(Rv, deg0=-90.0):
    return [(Rv * math.cos(math.radians(deg0 + 120 * k)),
             Rv * math.sin(math.radians(deg0 + 120 * k))) for k in range(3)]


def lerp2(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def tri_perim(Rv, m):
    p = tri_pts(Rv)
    out = []
    for e in range(3):
        a, b = p[e], p[(e + 1) % 3]
        for i in range(m):
            out.append(lerp2(a, b, i / m))
    return out


def tri_band_geo(Rv_out, Rv_in, z_top, z_bot, m=22, off=0.0, z_in_off=0.0):
    o = tri_perim(Rv_out, m)
    i_ = tri_perim(Rv_in, m)
    N = len(o)
    verts = []
    for (x, y) in o:
        verts.append((x, y, z_top))
    for (x, y) in i_:
        verts.append((x, y, z_top + z_in_off))
    for (x, y) in i_:
        verts.append((x, y, z_bot))
    for (x, y) in o:
        verts.append((x, y, z_bot))
    faces = []
    for k in range(N):
        n2 = (k + 1) % N
        faces.append((k, N + k, N + n2, n2))
        faces.append((N + k, 2 * N + k, 2 * N + n2, N + n2))
        faces.append((2 * N + k, 3 * N + k, 3 * N + n2, 2 * N + n2))
        faces.append((3 * N + k, k, n2, 3 * N + n2))
    return verts, faces


def tri_band(name, Rv_out, Rv_in, z_top, z_bot, mat, m=22, z_in_off=0.0):
    v, f = tri_band_geo(Rv_out, Rv_in, z_top, z_bot, m, z_in_off=z_in_off)
    return new_obj(name, v, f, mat)


def tri_fan(name, Rv, z_center, zs, mat):
    """三角内被「中心 → 三个顶点」切开的三块斜面。
    中心 z_center 略高、三个顶点 z 各不相同 —— 不对称才出明暗差。"""
    p = tri_pts(Rv)
    verts = [(0.0, 0.0, z_center)]
    for k in range(3):
        verts.append((p[k][0], p[k][1], zs[k]))
    faces = [(0, 2, 1), (0, 3, 2), (0, 1, 3)]
    return new_obj(name, verts, faces, mat)


def bar_radial(name, a_deg, r0, r1, w0, w1, z_top, z_bot, mat):
    a = math.radians(a_deg)
    ca, sa = math.cos(a), math.sin(a)
    px, py = -sa, ca
    verts = []
    for (r, w, z) in ((r0, w0, z_top), (r1, w1, z_top), (r1, w1, z_bot), (r0, w0, z_bot)):
        for s in (-0.5, 0.5):
            verts.append((ca * r + px * w * s, sa * r + py * w * s, z))
    faces = [(0, 2, 6, 4), (1, 5, 7, 3), (4, 6, 7, 5), (0, 1, 3, 2),
             (0, 4, 5, 1), (2, 3, 7, 6)]
    return new_obj(name, verts, faces, mat)


# ---------------------------------------------------------------- ① 外圈 16 段楔形扇块
R = 1.0
R_OUT = 1.000
R_IN = 0.802
Z_TOP = 0.115
Z_BOT = -0.120
BLK_N = 16
GAP = 1.6          # 段缝（度）

Z_BLK = 0.114
blocks = []
z_offsets = [0.000, 0.014, -0.008, 0.006, 0.020, -0.004, 0.010, -0.012,
             0.004, 0.018, -0.006, 0.008, -0.014, 0.002, 0.016, -0.002]

for i in range(BLK_N):
    a0 = i * (360.0 / BLK_N) + GAP * 0.5
    a1 = (i + 1) * (360.0 / BLK_N) - GAP * 0.5
    dz = z_offsets[i]
    # 每段再沿半径错开一点点，破掉旋转对称
    dr = (((i * 11) % 5) - 2) * 0.004
    blocks.append(wedge_geo(R_IN + dr, R_OUT, Z_TOP + dz, Z_TOP + dz + 0.012,
                            Z_TOP + dz - Z_BOT, a0, a1, segs=7))
    # 每段顶面靠外的一条凸棱（受光的一条亮边，仰角下把 16 段一块块分开）
    blocks.append(wedge_geo(R_OUT - 0.085, R_OUT - 0.010, Z_TOP + dz + 0.020,
                            Z_TOP + dz + 0.024, 0.014, a0 + 1.0, a1 - 1.0, segs=5))
    # 每段内侧一条凹槽带（暗，读成沟）
    blocks.append(wedge_geo(R_IN + 0.030, R_IN + 0.062, Z_TOP + dz - 0.014,
                            Z_TOP + dz - 0.012, 0.012, a0 + 2.2, a1 - 2.2, segs=5))
    # 外壁一条竖棱
    blocks.append(wedge_geo(R_OUT - 0.008, R_OUT + 0.002, Z_TOP + dz + 0.004,
                            Z_TOP + dz + 0.004, 0.088, a0 + 3.2, a0 + 3.8, segs=1))
    # 段内 3 条放射刻线
    for kk in range(3):
        aa = a0 + 4.0 + kk * 5.6
        bb = aa + 0.85
        if bb < a1 - 1.0:
            blocks.append(wedge_geo(R_IN + 0.020, R_OUT - 0.030, Z_TOP + dz + 0.009,
                                    Z_TOP + dz + 0.009, 0.013, aa, bb, segs=1))

merge("blocks", blocks, M_BLOCK)

# 外缘一圈薄边（比扇块亮，把外轮廓卡出来）
solid_ring("outer_edge", 0.988, 1.000, Z_TOP + 0.026, Z_TOP - 0.010, M_BLOCK3, segs=256)
# 外壁一圈收口（读厚度）
solid_ring("outer_wall", 0.996, 1.004, Z_TOP - 0.020, Z_BOT + 0.030, M_BLOCK2, segs=256)

# ---------------------------------------------------------------- ② 96 根细齿（0.735~0.762）
teeth = []
for i in range(96):
    a = i * 3.75
    w = 0.55 if (i % 8) else 1.35
    teeth.append(wedge_geo(0.778, 0.806, 0.126, 0.128, 0.030,
                           a, a + w, segs=1))
merge("teeth", teeth, M_TICK)

# ---------------------------------------------------------------- ③ 薄片绕组环：8 组 × 12 片
FIN_N = 8
FIN_PER = 12
FIN_W = 0.0118
FIN_GAP = 0.0070
R_FIN_IN = 0.556
R_FIN_OUT = 0.778
fin_parts = []
for g in range(FIN_N):
    span = 360.0 / FIN_N
    base_a = g * span + 3.0
    inner_w = span - 8.5
    step = (FIN_W + FIN_GAP) / R_FIN_OUT * 57.2958
    for k in range(FIN_PER):
        a = base_a + k * step
        if a > base_a + inner_w:
            break
        dz = ((k % 3) - 1) * 0.0055
        fin_parts.append(wedge_geo(R_FIN_IN, R_FIN_OUT, 0.164 + dz, 0.182 + dz, 0.116,
                                   a, a + FIN_W / R_FIN_OUT * 57.2958, segs=1))
merge("fins", fin_parts, M_FIN)

# 组间隔条：8 根宽的实心块，压在薄片环两端
spines = []
for g in range(FIN_N):
    span = 360.0 / FIN_N
    a0 = g * span + 1.2
    a1 = g * span + 5.2
    a2 = g * span + span - 5.2
    a3 = g * span + span - 1.2
    for (aa, bb) in ((a0, a1), (a2, a3)):
        spines.append(wedge_geo(R_FIN_IN - 0.004, R_FIN_OUT + 0.006, 0.200, 0.210, 0.212,
                                aa, bb, segs=3))
merge("spines", spines, M_SPINE)

# 薄片环的内沿一圈亮边（青色反光，把内圈和外圈分开）
solid_ring("fin_lip", 0.554, 0.569, 0.170, 0.146, M_EDGE, segs=192)
# 薄片环的底托（避免从缝里看穿）
solid_ring("fin_base", 0.545, 0.790, 0.100, 0.076, M_BLOCK2, segs=192)

# ---------------------------------------------------------------- ④ 三角框
RV_O = 0.534
RV_I = 0.478
frame = tri_band("tri_frame", RV_O, RV_I, 0.148, 0.040, M_BEAM, m=26, z_in_off=-0.010)
# 框顶面一条窄亮棱（倒角受光面）
tri_band("tri_frame_lip", RV_O - 0.006, RV_O - 0.022, 0.152, 0.144, M_BLOCK3, m=26)

# ---------------------------------------------------------------- ⑤ 三角晶体：三块斜面 + 同心线 + 中心亮三角
# 晶体做成「同心三角阶梯塔」：向内一层比一层高，仰角下每层都露出侧壁 → 有纵深，
# 而不是一块贴上去的蓝三角面。交替两块材质，形成明暗节奏。
STEPS = [(0.470, 0.396, 0.144, M_CRYSTAL),
         (0.396, 0.320, 0.138, M_CRYSTAL2),
         (0.320, 0.246, 0.132, M_CRYSTAL),
         (0.246, 0.160, 0.126, M_CRYSTAL2)]
for i, (ro, ri, zt, mm) in enumerate(STEPS):
    tri_band("tri_step_%d" % i, ro, ri, zt, zt - 0.048, mm, m=26, z_in_off=-0.005)
# 每层之间一条暗缝（读成台阶）
for i, rv in enumerate((0.396, 0.320, 0.246)):
    tri_band("tri_seam_%d" % i, rv + 0.006, rv - 0.006, 0.140 - i * 0.006,
             0.108 - i * 0.006, M_EDGE, m=26)

# 中心 → 三个顶点的放射暗条：把晶体切成三块（参考图最明显的结构线）
_rad = []
for a_deg in (-90, 30, 150):
    a = math.radians(a_deg)
    ca, sa = math.cos(a), math.sin(a)
    px, py = -sa, ca
    W = 0.0125
    r1 = RV_I - 0.012
    v = []
    for (r, z) in ((0.014, 0.096), (r1, 0.146)):
        for sgn in (-0.5, 0.5):
            v.append((ca * r + px * W * sgn, sa * r + py * W * sgn, z))
    _rad.append((v, [(0, 1, 3, 2)]))

merge("tri_radial_lines", _rad, M_BLOCK3)
# 晶体外圈一圈较亮的边（晶体厚度）
tri_band("tri_crystal_lip", RV_I - 0.004, RV_I - 0.026, 0.110, 0.096, M_CRYSTAL2, m=24)

# 晶体面上的两道细同心三角线
for idx, rv in enumerate((0.372, 0.268)):
    v, f = tri_band_geo(rv, rv - 0.010, 0.106 - idx * 0.002, 0.098 - idx * 0.002, 24)
    new_obj("tri_line_%d" % idx, v, f, M_BLOCK3)

# 中心亮芯：一颗小倒三角棱台

_p = tri_pts(0.158)
_cv = [(_p[0][0], _p[0][1], 0.190), (_p[1][0], _p[1][1], 0.190), (_p[2][0], _p[2][1], 0.190),
       (_p[0][0], _p[0][1], 0.150), (_p[1][0], _p[1][1], 0.150), (_p[2][0], _p[2][1], 0.150)]
_cf = [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
core = new_obj("tri_core", _cv, _cf, M_CORE)

# ---------------------------------------------------------------- ⑥ 三根粗梁（顶点 → 绕组环）
beams = []
for a_deg in (-90, 30, 150):
    beams.append(bar_radial("beam_%d" % (a_deg + 90), a_deg, RV_O - 0.010, R_FIN_OUT + 0.004,
                            0.060, 0.050, 0.146, 0.086, M_BEAM))
    # 梁脚下的垫块
    beams.append(bar_radial("beam_pad_%d" % (a_deg + 90), a_deg, RV_O - 0.024, RV_O + 0.070,
                            0.098, 0.076, 0.112, 0.074, M_BLOCK2))

# ---------------------------------------------------------------- 底部：一圈薄托盘
solid_ring("base", 0.150, 0.900, Z_BOT, Z_BOT - 0.070, M_BLOCK2, segs=192)

# ---------------------------------------------------------------- 灯光：左上青色主光 + 右下侧逆
light_tgt = bpy.data.objects.new("LightTarget", None)
bpy.context.collection.objects.link(light_tgt)
light_tgt.location = (0.0, 0.0, 0.03)


def area_light(name, loc, size, energy, color, energy_keys=None, sizefac=0.62):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = "RECTANGLE"
    ld.size = size
    ld.size_y = size * sizefac
    ld.energy = energy
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    bpy.context.collection.objects.link(ob)
    ob.location = loc
    c = ob.constraints.new("TRACK_TO")
    c.target = light_tgt
    c.track_axis = "TRACK_NEGATIVE_Z"
    c.up_axis = "UP_Y"
    if energy_keys:
        for f, v in energy_keys:
            ld.energy = v
            ld.keyframe_insert(data_path="energy", frame=f)
    return ob, ld


# 主光：左上 55°，青白色。扇块之间的高差、薄片的侧壁全靠这盏分出来
area_light("key", (-2.15, -3.10, 3.85), 3.0, 0, (0.72, 0.90, 1.0),
           [(1, 0.0), (36, 0.0), (112, 520.0), (240, 620.0), (384, 570.0)])
# 顶光：补扇块顶面，压小尺寸避免把缝隙填平
area_light("top", (0.30, -0.85, 4.10), 2.2, 0, (0.62, 0.84, 1.0),
           [(1, 0.0), (52, 0.0), (150, 230.0), (384, 205.0)], sizefac=0.50)
# 右下侧逆：只擦薄片环的右半与外侧壁，左右不同亮才不是 2D
area_light("rim", (2.60, 1.60, 1.30), 1.6, 0, (0.40, 0.78, 1.0),
           [(1, 0.0), (74, 0.0), (180, 300.0), (384, 265.0)])

# ---------------------------------------------------------------- 相机：44° 仰角、整盘入画
cd = bpy.data.cameras.new("Cam")
cd.lens = 50
cd.sensor_width = 36
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, -0.010)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")

cd.dof.use_dof = True
cd.dof.aperture_fstop = 11.0
cd.dof.focus_object = tgt

ELEV = math.radians(31.0)
CAM_KEYS = [(1, -1.32, 6.05),
            (72, -1.02, 5.55),
            (188, -0.30, 4.90),
            (300, 0.28, 4.58),
            (384, 0.40, 4.56)]
for f, x, d in CAM_KEYS:
    cam.location = (x, -d * math.cos(ELEV), 0.055 + d * math.sin(ELEV))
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

# ---------------------------------------------------------------- 外壳缓慢自转（视差）
def spin_z(objs, deg0, deg1, f0=1, f1=384):
    for ob in objs:
        ob.rotation_mode = "XYZ"
        ob.rotation_euler = (0, 0, math.radians(deg0))
        ob.keyframe_insert(data_path="rotation_euler", frame=f0, index=2)
        ob.rotation_euler = (0, 0, math.radians(deg1))
        ob.keyframe_insert(data_path="rotation_euler", frame=f1, index=2)


blocks_ob = bpy.data.objects.get("blocks")
teeth_ob = bpy.data.objects.get("teeth")
fins_ob = bpy.data.objects.get("fins")
outer_edge_ob = bpy.data.objects.get("outer_edge")
spin_z([blocks_ob, teeth_ob, outer_edge_ob], 0, 11)
spin_z([fins_ob], 0, -6)

# ---------------------------------------------------------------- 落位：核心 → 三角 → 绕组 → 扇块
def key_scale(objs, f0, s0, f1, s1):
    for ob in objs:
        if ob is None:
            continue
        # 第 1 帧统一 0：不写这一帧的话，f0 之前会一直保持默认 1.0，等于没组装
        for i in range(3):
            ob.scale[i] = 0.0
            ob.keyframe_insert(data_path="scale", frame=1, index=i)
        for i in range(3):
            ob.scale[i] = s0
            ob.keyframe_insert(data_path="scale", frame=f0, index=i)
        for i in range(3):
            ob.scale[i] = s1
            ob.keyframe_insert(data_path="scale", frame=f1, index=i)


key_scale([core], 1, 0.28, 40, 1.0)
key_scale([frame] + [o for o in scene.objects if o.name.startswith("tri_step") or o.name.startswith("tri_seam") or o.name.startswith("tri_radial")], 26, 0.62, 92, 1.0)
key_scale([bpy.data.objects.get("tri_crystal_lip")] +
          [o for o in scene.objects if o.name.startswith("tri_line")], 40, 0.70, 104, 1.0)
key_scale(beams, 62, 0.82, 130, 1.0)
key_scale([fins_ob, bpy.data.objects.get("spines"), bpy.data.objects.get("fin_lip"),
           bpy.data.objects.get("fin_base")], 88, 0.86, 168, 1.0)
key_scale([blocks_ob, teeth_ob, outer_edge_ob, bpy.data.objects.get("outer_wall"),
           bpy.data.objects.get("base")], 126, 0.90, 216, 1.0)

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v42.blend"
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("reactor v42 built:", len([o for o in scene.objects if o.type == "MESH"]), "meshes")












