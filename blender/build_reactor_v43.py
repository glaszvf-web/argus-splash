# -*- coding: utf-8 -*-
r"""
方舟反应炉 v43 —— 正视版本。

v23 到 v42 全部错在同一个地方：视角。
我一直用 28°~44° 的俯角去拍，盘就变成一个躺着的椭圆、一堆铁的侧面，
所以无论怎么加结构都读成「2D 平面 / 铁饼 / 三视图」。

A 片第 5 秒那一帧（build/ref/A5.png）是**正圆**：外径水平 530px、垂直 530px，
一比一。它是从正面几乎垂直看进去的一个圆形舱口，纵深不是靠俯角给的，
是靠「同心环的层间落差 + 每层一圈亮棱一圈暗缝 + 材质亮度梯度」读出来的。

所以 v43 只做三件事：
  ① 相机抬到 84°（sin84 = 0.995，椭圆短长轴比 0.995，读成正圆），长焦压缩，几乎正交感；
  ② 结构按 A5 的真实比例重排：外齿圈 0.94~1.00 / 外壳环 0.78~0.94 / 放射辐条区 0.58~0.78 /
     中央倒三角 Rv 0.58。辐条是这一版的主角 —— A5 里读起来最"立体"的就是那圈
     向内俯冲的梯形薄片，正视时每根都有亮顶面、暗侧壁、下方黑洞；
  ③ 亮度梯度照 A5 排：辐条最亮（浅蓝白金属）、外壳环中等、外环带最暗、三角晶体深蓝、
     只有中心一颗淡青三角发光。正视的纵深就是靠这个梯度立起来的。
"""

import bpy
import math
import random

random.seed(7)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
scene.render.engine = "BLENDER_EEVEE"
scene.render.resolution_x = 1600
scene.render.resolution_y = 900
scene.render.resolution_percentage = 100
scene.render.fps = 60
scene.frame_start = 1
scene.frame_end = 384
scene.render.film_transparent = False
scene.render.image_settings.file_format = "PNG"
scene.render.image_settings.color_mode = "RGB"
scene.view_settings.view_transform = "Standard"
scene.view_settings.look = "None"
try:
    scene.eevee.taa_render_samples = 16
except Exception:
    pass

# ---------------------------------------------------------------- 世界：深蓝穹顶，给金属一点可反射的内容
world = bpy.data.worlds.new("W_V43")
scene.world = world
world.use_nodes = True
nt = world.node_tree
for nd in list(nt.nodes):
    if nd.type != "OUTPUT_WORLD":
        nt.nodes.remove(nd)
out_node = [nd for nd in nt.nodes if nd.type == "OUTPUT_WORLD"][0]

bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[1].default_value = 0.62
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.00
ramp.color_ramp.elements[0].color = (0.0010, 0.0026, 0.0060, 1.0)
ramp.color_ramp.elements[1].position = 0.62
ramp.color_ramp.elements[1].color = (0.0110, 0.0260, 0.0470, 1.0)
mid = ramp.color_ramp.elements.new(0.30)
mid.color = (0.0032, 0.0078, 0.0160, 1.0)

grad = nt.nodes.new("ShaderNodeTexGradient")
grad.gradient_type = "SPHERICAL"
mapping = nt.nodes.new("ShaderNodeMapping")
mapping.inputs["Rotation"].default_value = (0, 0, 0)
coord = nt.nodes.new("ShaderNodeTexCoord")
nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Color"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bg.inputs[0])
nt.links.new(bg.outputs["Background"], out_node.inputs["Surface"])


# ---------------------------------------------------------------- 材质
def mk(name, base, rough=0.34, metallic=0.9, emis=(0, 0, 0), emis_str=0.0, grain=0.0, aniso=0.0):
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
        nz.inputs["Scale"].default_value = 260.0
        nz.inputs["Detail"].default_value = 5.0
        nz.inputs["Roughness"].default_value = 0.55
        bump = t.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = 0.006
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


# 亮度梯度按 A5 排：辐条最亮 → 外壳环 → 外齿 → 外环带最暗
M_FIN = mk("M_FIN", (0.022, 0.034, 0.055), rough=0.17, metallic=0.90, grain=0.12)
M_FIN2 = mk("M_FIN2", (0.028, 0.044, 0.072), rough=0.13, metallic=0.94, grain=0.08)
M_SHELL = mk("M_SHELL", (0.014, 0.022, 0.040), rough=0.21, metallic=0.84, grain=0.16)
M_SHELL2 = mk("M_SHELL2", (0.026, 0.040, 0.068), rough=0.18, metallic=0.88, grain=0.10)
M_OUTER = mk("M_OUTER", (0.007, 0.011, 0.020), rough=0.25, metallic=0.78, grain=0.18)
M_OUTER_C = mk("M_OUTER_C", (0.030, 0.046, 0.078), rough=0.22, metallic=0.82, grain=0.14)
M_DARK = mk("M_DARK", (0.006, 0.010, 0.020), rough=0.55, metallic=0.40, grain=0.10)
M_BEAM = mk("M_BEAM", (0.018, 0.028, 0.048), rough=0.19, metallic=0.90, grain=0.10)
M_LIP = mk("M_LIP", (0.055, 0.090, 0.150), rough=0.20, metallic=0.62,
           emis=(0.28, 0.62, 0.95), emis_str=0.0)
M_TICK = mk("M_TICK", (0.020, 0.048, 0.090), rough=0.28, metallic=0.34,
            emis=(0.24, 0.62, 1.00), emis_str=0.0)
M_CRY = mk("M_CRY", (0.005, 0.015, 0.038), rough=0.10, metallic=0.48,
           emis=(0.10, 0.38, 0.85), emis_str=0.0)
M_CRY2 = mk("M_CRY2", (0.010, 0.030, 0.070), rough=0.08, metallic=0.44,
            emis=(0.16, 0.52, 1.05), emis_str=0.0)
M_CORE = mk("M_CORE", (0.55, 0.72, 0.88), rough=0.20, metallic=0.0,
            emis=(0.78, 0.93, 1.00), emis_str=0.0)

key_emis(M_CORE, [(1, 0.95), (5, 0.55), (9, 2.60), (16, 0.50), (40, 0.90), (90, 1.10),
                  (160, 1.22), (300, 1.24), (344, 1.62), (384, 3.10)])
key_emis(M_LIP, [(1, 0.0), (24, 0.0), (52, 0.24), (120, 0.34), (230, 0.40), (384, 0.34)])
key_emis(M_TICK, [(1, 0.0), (20, 0.0), (42, 0.14), (110, 0.20), (250, 0.25), (384, 0.22)])
key_emis(M_CRY, [(1, 0.0), (14, 0.0), (44, 0.075), (88, 0.100), (160, 0.115), (384, 0.100)])
key_emis(M_CRY2, [(1, 0.0), (18, 0.0), (52, 0.150), (100, 0.230), (175, 0.300), (384, 0.250)])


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


def tri_band_geo(Rv_out, Rv_in, z_top, z_bot, m=24, z_in_off=0.0):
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


def tri_band(name, Rv_out, Rv_in, z_top, z_bot, mat, m=24, z_in_off=0.0):
    v, f = tri_band_geo(Rv_out, Rv_in, z_top, z_bot, m, z_in_off=z_in_off)
    return new_obj(name, v, f, mat)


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


# ================================================================
# 结构（半径按 A5 量出来的比例）
#   1.000 外缘
#   0.940 外齿圈内缘
#   0.780 外壳环内缘
#   0.580 三角外框
#   0.520 三角内框 / 晶体区
# ================================================================
R = 1.0
R_TICK_IN = 0.940
R_SHELL_IN = 0.780
RV_O = 0.566
RV_I = 0.524

Z_TICK = 0.048
Z_OUTER = 0.104
Z_OUTER_IN = 0.052
Z_SHELL = 0.150
Z_SHELL_IN = 0.062

# ---------------------------------------------------------------- ① 外环带（0.94~1.00 内，实际占用 0.955~1.000 的窄带）
# A5 里最外是一条很窄的、带无数小刻度和箭头的环带，然后才是 40 段编号的外壳。
# 最外圈：不再挂"半圈大块"。参考片的最外圈只有一条极细的轮廓环，外面什么都没有；
# 之前那 12 段短弧贴着刻度环放，正视时和里面 34 段外壳叠成"双层齿轮"，
# 这是整枚装置读起来"像轮毂"的直接原因。改成一条连续的暗环带 + 两条细棱。
OUTER_SEG = 34
solid_ring("outer_band", 0.946, 0.998, Z_OUTER + 0.006, Z_OUTER - 0.024, M_OUTER, segs=224)

# 8 个大块内部各再加 3 条细刻线：块要读得出是"大块"，但块面不能是空的
# 外带上的小刻线也一起撤了：它和外带大块本来是配套的"编号刻度"，外带变成连续暗环之后，
# 这圈刻线再留着就成了"环上的一圈碎屑"。
okb = []
merge("outer_ticks", okb, M_OUTER_C)

# 外缘一簿亮棱：正视时这是整个装置最外一圈轮廓线，必须亮才能"浮"在黑底上
solid_ring("outer_rim", 0.9925, 1.0010, Z_OUTER + 0.020, Z_OUTER - 0.004, M_SHELL2, segs=256)
# 外缘下方的一圈暗颈（读厚度）
solid_ring("outer_neck", 0.986, 1.004, Z_OUTER - 0.010, Z_OUTER - 0.070, M_DARK, segs=256)

# ---------------------------------------------------------------- ② 外齿圈：96 根细刻度（0.940~0.958）
teeth = []
for i in range(96):
    a = i * 3.75
    w = 0.42 if (i % 6) else 1.15
    teeth.append(wedge_geo(0.9375, 0.9620, Z_TICK + 0.018, Z_TICK + 0.018, 0.026,
                           a, a + w, segs=1))
merge("ticks", teeth, M_TICK)
# 齿圈底（暗，把刻度衬出来）
solid_ring("tick_base", 0.930, 0.9660, Z_TICK + 0.008, Z_TICK - 0.020, M_DARK, segs=192)
# 齿圈外沿亮棱
solid_ring("tick_lip", 0.964, 0.9720, Z_TICK + 0.026, Z_TICK + 0.006, M_LIP, segs=192)

# ---------------------------------------------------------------- ③ 外壳环：34 段均匀亮块（0.780~0.940）
# 参考片这一圈不是 8 刀切出来的"铁饼"大扇块，而是一圈**等分的小亮块**：
# 每块都短、缝都窄、亮度一致，整圈读成"一圈灯泡"，而不是"一块圆盘上开了 8 道槽"。
# 块数从 18 提到 34，块高从 0.080 压到 0.050，Z 抖动幅度收到 ±0.004 —— 这三条一起
# 才把"厚重铁片"变成"分段亮块"。
SHELL_SEG = 34
sparts = []
z_off = [0.000, 0.003, -0.002, 0.002, 0.004, -0.003, 0.001, 0.003, -0.001,
         0.004, -0.002, 0.002, 0.000, 0.003, -0.002, 0.004, -0.001, 0.002,
         0.000, 0.002, -0.003, 0.003, 0.004, -0.002, 0.001, 0.003, -0.001,
         0.002, -0.002, 0.004, 0.000, 0.002, -0.003, 0.003]
for i in range(SHELL_SEG):
    span = 360.0 / SHELL_SEG
    a0 = i * span + 0.40
    a1 = (i + 1) * span - 0.40
    dz = z_off[i]
    # 主块：外高内低，正视时能看到一条向内的斜面
    sparts.append(wedge_geo(R_SHELL_IN, 0.938, Z_SHELL - 0.018 + dz, Z_SHELL + dz,
                            Z_SHELL + dz + 0.050, a0, a1, segs=4))
    # 每块内部一圈浅槽（break 掉块面的单一感）
    sparts.append(wedge_geo(R_SHELL_IN + 0.026, 0.910, Z_SHELL + dz - 0.014,
                            Z_SHELL + dz - 0.008, 0.010, a0 + 1.2, a1 - 1.2, segs=3))
merge("shell_ring", sparts, M_SHELL)

# 一圈小方灯：灯做成"小方块"而不是横条 —— 横条会被读成砖块的白边，
# 小方块的径向只占 0.028、角度占块宽的 46%，正视时是一颗一颗的点，才是"灯"。
shelllamps = []
for i in range(SHELL_SEG):
    span = 360.0 / SHELL_SEG
    a0 = i * span + 2.85
    a1 = (i + 1) * span - 2.85
    shelllamps.append(wedge_geo(0.896, 0.924, Z_SHELL + 0.0485, Z_SHELL + 0.0485, 0.004,
                                a0, a1, segs=1))
merge("shell_lamps", shelllamps, M_TICK)

# 块与块之间的缝里透出来的一道细光：整条竖直贯穿外壳环，宽 0.55°。
# 暗块 + 细缝 = 参考片那种"精密的环"，而不是"砖"。
shellslit = []
for i in range(SHELL_SEG):
    span = 360.0 / SHELL_SEG
    ac = (i + 1) * span
    shellslit.append(wedge_geo(0.784, 0.934, Z_SHELL + 0.002, Z_SHELL + 0.002, 0.040,
                               ac - 0.30, ac + 0.30, segs=1))
merge("shell_slit", shellslit, M_LIP)

# 外壳环内缘一圈亮棱（A5 里这一圈很亮，是"环 → 辐条区"的分界）
solid_ring("shell_lip_in", R_SHELL_IN - 0.001, R_SHELL_IN + 0.017,
           Z_SHELL_IN + 0.030, Z_SHELL_IN + 0.004, M_LIP, segs=224)
# 外壳环内壁（向下到辐条区底，读成"筒")
solid_ring("shell_wall", R_SHELL_IN - 0.004, R_SHELL_IN + 0.020,
           Z_SHELL_IN + 0.010, -0.180, M_SHELL, segs=224)

# ---------------------------------------------------------------- ④ 放射区 0.58~0.78
# 参考 a05~a08 里，三角外面读起来不是一圈均匀的风扇叶，而是「六芒星骨架」：
# 三角的三个顶点、三条边的中点，各向外伸一根粗梁，把这一圈切成六块，
# 每块里再填两三根细齿当背景纹理。所以这里是 6 根粗梁 + 18 根细齿。
MAJOR = (-90, -30, 30, 90, 150, 210)
deep_pan = solid_ring("deep_pan", 0.240, R_SHELL_IN + 0.010, -0.180, -0.230, M_DARK, segs=192)

# 六根粗梁
# 梁宽 0.300 → 0.235：之前 0.300 的梁加一条 0.018 宽的镜面顶棱，在 84° 俯角下
# 正对着 key light，被照成三根又长又直的亮条横穿三角 —— 就是少爷说的"筷子"。
# 顶棱整条删掉，梁本身沉到 z_in -0.004、只比辐条底高一点点，读成"沉在缝里的结构"。
beams6 = []
for a_mid in MAJOR:
    zt_out = Z_SHELL_IN + 0.002
    zt_in = -0.004
    steps = [(0.578, 0.645, 8.4, 10.6),
             (0.645, 0.706, 9.4, 9.6),
             (0.706, R_SHELL_IN - 0.002, 10.4, 8.6)]
    for (r0, r1, wig_in, wig_out) in steps:
        z_in = zt_in + (zt_out - zt_in) * ((r0 - 0.578) / (R_SHELL_IN - 0.578))
        z_out = zt_in + (zt_out - zt_in) * ((r1 - 0.578) / (R_SHELL_IN - 0.578))
        beams6.append(wedge_geo(r0, r1, z_in, z_out, 0.235,
                                a_mid - wig_in * 0.5, a_mid + wig_in * 0.5, segs=2))
merge("spokes6", beams6, M_FIN)

# 十八条细齿，填在六块里（避开粗梁方向）
thin = []
for k in range(18):
    a_mid = k * 20.0 + 10.0
    if min(abs(((a_mid - m + 180) % 360) - 180) for m in MAJOR) < 9.0:
        continue
    thin.append(wedge_geo(0.606, 0.762, -0.014, 0.038, 0.200,
                          a_mid - 1.30, a_mid + 1.30, segs=1))
merge("thin_fins", thin, M_SHELL)

# 细齿顶部一点点反光
hi = []
for k in range(18):
    a_mid = k * 20.0 + 10.0
    if min(abs(((a_mid - m + 180) % 360) - 180) for m in MAJOR) < 9.0:
        continue
    hi.append(wedge_geo(0.700, 0.750, 0.040, 0.044, 0.012,
                        a_mid - 0.45, a_mid + 0.45, segs=1))
merge("fin_hi", hi, M_FIN2)

# 辐条区上横穿的两道支架箍。
# 参考片这一圈不是一块纯平板，上面有两条细箍把辐条"箍住"，
# 正视时表现为两道很细的同心底环 —— 缺了这两条，外环读起来就是
# 一圈铁片；有了它们，结构才有"装配出来的"机械感。
solid_ring("spoke_hoop_a", 0.652, 0.660, 0.044, 0.030, M_SHELL2, segs=192)
solid_ring("spoke_hoop_b", 0.716, 0.724, 0.052, 0.038, M_SHELL2, segs=192)
# 放射区外端一圈连通亮带（参考里这圈是"辐条区与外壳环"的分界，很亮）
solid_ring("fin_top_ring", 0.750, 0.779, 0.062, 0.040, M_FIN2, segs=192)

# 细齿之间的暗槽底（避免从缝里看穿到背景）
solid_ring("fin_floor", 0.560, R_SHELL_IN + 0.006, -0.150, -0.200, M_DARK, segs=192)

# ---------------------------------------------------------------- ⑤ 三角框 + 晶体
# 框：三条厚带，比分段块更高，压在辐条区上
frame = tri_band("tri_frame", RV_O + 0.022, 0.512, 0.128, 0.030, M_BEAM, m=30, z_in_off=0.010)
# 框顶一条亮棱（A5 里三角的三条边都有很清楚的亮棱）
# 材质从 M_SHELL2（暗金属）换成 M_LIP：参考片三角三条边是装置上最清楚的一条亮线，
# 之前用暗金属，正视时三角像是"印在铁板上"，没有边。
tri_band("tri_frame_lip", RV_O + 0.024, RV_O + 0.008, 0.136, 0.122, M_LIP, m=30)
# 框内侧一圈暗台阶
tri_band("tri_frame_step", RV_I + 0.004, RV_I - 0.014, 0.100, 0.040, M_DARK, m=30)
# 框与晶体之间的一线光：以前这里是一条纯黑的缝，三角像一枚贴在铁板上的徽章。
# 加这条 6 毫米宽的自发光带，光是「从缝里透出来的」，三角才有嵌进去的感觉。
tri_band("tri_glow_seam", RV_I - 0.004, RV_I - 0.020, 0.122, 0.106, M_LIP, m=30)

# 晶体：外高内低的同心三角阶梯，四层，深浅交替 —— 正视时的"纵深"全靠这个
STEPS = [(0.508, 0.400, 0.052, M_CRY2),
         (0.400, 0.318, 0.044, M_CRY),
         (0.318, 0.238, 0.036, M_CRY2)]
for i, (ro, ri, zt, mm) in enumerate(STEPS):
    tri_band("tri_step_%d" % i, ro, ri, zt, zt - 0.030, mm, m=28, z_in_off=-0.004)
    # 层与层之间先压一道 4 毫米的暗缝，再在内边沿点一道细亮棱。
    # 只有亮棱没有暗缝，四层会糊成一片同色的斜面；只有暗缝没有亮棱，四层又读成"被切开"。
    tri_band("tri_seam_%d" % i, ri + 0.0015, ri - 0.0045, zt + 0.0010, zt - 0.012, M_DARK, m=26)
    tri_band("tri_edge_%d" % i, ri + 0.0065, ri + 0.0010, zt + 0.0025, zt - 0.011, M_LIP, m=26)
# 层间暗缝（旧版在这里又跑了一遍 tri_seam 循环，和上面循环里的 tri_seam_%d 重名，
# 生成了 3 个 .001 后缀的重复 mesh，删掉）

# 白核外面这一圈宽黑台阶，是参考片最不像"徽章"的一处细节：
# 白三角外面不是直接接晶体面，而是让出一圈很宽、很深的黑，白才亮得干净。
# 有了这圈黑，正视时读到的是"核心嵌在一口井里"，而不是"白三角贴在蓝板上"。
tri_band("tri_darkset", 0.238, 0.134, 0.070, 0.024, M_DARK, m=26)

# 中心 → 三顶点的放射暗条（把晶体切成三块，A5 最明显的结构线）
rad = []
for a_deg in (-90, 30, 150):
    a = math.radians(a_deg)
    ca, sa = math.cos(a), math.sin(a)
    px, py = -sa, ca
    W = 0.0115
    r1 = RV_I - 0.016
    v = []
    for (r, z) in ((0.016, 0.022), (r1, 0.064)):
        for sgn in (-0.5, 0.5):
            v.append((ca * r + px * W * sgn, sa * r + py * W * sgn, z))
    rad.append((v, [(0, 1, 3, 2)]))
merge("tri_radial", rad, M_DARK)

# 中心亮三角（唯一强发光点，A5 里是一枚淡青的扁平三角）
_p = tri_pts(0.114)
_cv = [(_p[0][0], _p[0][1], 0.078), (_p[1][0], _p[1][1], 0.078), (_p[2][0], _p[2][1], 0.078),
       (_p[0][0], _p[0][1], 0.052), (_p[1][0], _p[1][1], 0.052), (_p[2][0], _p[2][1], 0.052)]
_cf = [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
core = new_obj("tri_core", _cv, _cf, M_CORE)

# ---------------------------------------------------------------- ⑥ 三根粗梁：顶点 → 外壳环内缘
beams = []
for a_deg in (-90, 30, 150):
    beams.append(bar_radial("beam_%d" % (a_deg + 90), a_deg, RV_O + 0.004, R_SHELL_IN + 0.006,
                            0.052, 0.044, 0.130, 0.010, M_BEAM))
    beams.append(bar_radial("beam_lip_%d" % (a_deg + 90), a_deg, RV_O + 0.008, R_SHELL_IN,
                            0.014, 0.012, 0.136, 0.124, M_SHELL2))

# ---------------------------------------------------------------- ⑦ 底板（防止穿帮）
solid_ring("backplate", 0.200, 1.010, -0.250, -0.300, M_DARK, segs=192)

# ---------------------------------------------------------------- 光照：正视时靠"角度化"的顶光分层
light_tgt = bpy.data.objects.new("LT", None)
bpy.context.collection.objects.link(light_tgt)
light_tgt.location = (0.0, 0.0, 0.06)


def area_light(name, loc, size, energy, color, energy_keys=None, sizefac=0.55, shape="RECTANGLE"):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = shape
    ld.size = size
    if shape == "RECTANGLE":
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


# 左上一束硬一点的键光：辐条顶面被它点亮，侧壁留黑 → 正视也能读出每根的厚度
area_light("key", (-2.35, -2.60, 1.05), 1.7, 0, (0.68, 0.87, 1.0),
           [(1, 0.0), (40, 0.0), (118, 175.0), (240, 228.0), (384, 205.0)])
# 正上方大柔光：给外壳环顶面一层均匀的蓝
area_light("top", (0.05, -0.55, 4.05), 3.4, 0, (0.55, 0.79, 1.0),
           [(1, 0.0), (54, 0.0), (150, 30.0), (384, 26.0)], sizefac=0.85, shape="DISK")
# 右侧低角度侧逆：只擦右半圈棱线，左右不同亮 → 不呆板
area_light("rim", (2.55, 0.55, 0.85), 1.5, 0, (0.34, 0.72, 1.0),
           [(1, 0.0), (76, 0.0), (185, 48.0), (384, 42.0)])
# 中心补光（弱）：把三角晶体的深处提一点，不然正视时中心是黑的
area_light("core_fill", (0.10, -0.35, 1.55), 0.9, 0, (0.30, 0.62, 1.0),
           [(1, 0.0), (60, 0.0), (170, 13.0), (384, 12.0)])

# ---------------------------------------------------------------- 相机：84°，长焦，读成正圆
cd = bpy.data.cameras.new("Cam")
cd.lens = 52
cd.sensor_width = 36
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, 0.010)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamA")

cd.dof.use_dof = True
cd.dof.aperture_fstop = 12.0
cd.dof.focus_object = tgt

# 84°：sin84 = 0.995。椭圆短长轴比 0.995 —— 这就是 A5 的正圆。
# 相机彻底锁死：x 恒为 0、距离恒定。之前那 0.46 的横向漂移等于绕着装置横走 4.4°，
# 视线的方位角一变，正视的外环就会"转一点"——少爷每次看到的转动就是这个，不是模型在转。
# 参考片 5~8 秒四帧几乎一模一样，装置本来就是完全不动的，点亮全靠自发光关键帧。
ELEV = math.radians(84.0)
CAM_D = 6.00
# 入场不再是"原地渐亮"，而是参考片那种"从远处一个小点推上来"：
# 机位距离从 60 收到 6.0（10 倍推近），x 恒为 0、俯角恒 84° —— 只有沿视线的推进，
# 没有横向漂移，所以外环的正圆不会被牵成椭圆。
# 占比 ≈ 反比于距离：d=26 直径约 20% 视口 → d=8.0 约 64% → d=6.0 满幅。
# 起点 26 而不是 34/60：34 的时候白核只有十来个像素、前 1.9 秒整块画面近乎全黑，
# 打开一开就停两秒黑屏，太冷。26 的时候第一帧就能看到一个完整的小圆盘 + 一点白，
# 像参考片 0.33s 那一格；随后 1.2 秒推到 50%，正好是参考片"一节一节长出来"的坡度。
CAM_KEYS = [(1, 0.0, 26.0),
            (16, 0.0, 21.0),
            (34, 0.0, 16.0),
            (60, 0.0, 12.0),
            (95, 0.0, 9.20),
            (120, 0.0, 8.00),
            (165, 0.0, 6.80),
            (235, 0.0, 6.05),
            (300, 0.0, CAM_D),
            (384, 0.0, CAM_D)]
for f, x, d in CAM_KEYS:
    cam.location = (x, -d * math.cos(ELEV), d * math.sin(ELEV))
    cam.keyframe_insert(data_path="location", frame=f, index=0)
    cam.keyframe_insert(data_path="location", frame=f, index=1)
    cam.keyframe_insert(data_path="location", frame=f, index=2)
try:
    for fc in cam.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
        for kp in fc.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "EASE_IN_OUT"
except Exception as e:
    print("curve err", e)

# ---------------------------------------------------------------- 自转（正视下这圈辐条的转动是最好的"活"的证据）
def spin_z(objs, deg0, deg1, f0=1, f1=384):
    for ob in objs:
        if ob is None:
            continue
        ob.rotation_mode = "XYZ"
        ob.rotation_euler = (0, 0, math.radians(deg0))
        ob.keyframe_insert(data_path="rotation_euler", frame=f0, index=2)
        ob.rotation_euler = (0, 0, math.radians(deg1))
        ob.keyframe_insert(data_path="rotation_euler", frame=f1, index=2)



# ---------------------------------------------------------------- 落位
def key_scale(objs, f0, s0, f1, s1):
    for ob in objs:
        if ob is None:
            continue
        for i in range(3):
            ob.scale[i] = 0.0
            ob.keyframe_insert(data_path="scale", frame=1, index=i)
        for i in range(3):
            ob.scale[i] = s0
            ob.keyframe_insert(data_path="scale", frame=f0, index=i)
        for i in range(3):
            ob.scale[i] = s1
            ob.keyframe_insert(data_path="scale", frame=f1, index=i)


key_scale([core], 1, 0.25, 38, 1.0)
key_scale([frame, bpy.data.objects.get("tri_frame_lip"), bpy.data.objects.get("tri_frame_step")],
          24, 0.60, 90, 1.0)
key_scale([o for o in scene.objects if o.name.startswith("tri_step") or
           o.name.startswith("tri_seam") or o.name.startswith("tri_radial")], 40, 0.66, 100, 1.0)
key_scale(beams, 58, 0.78, 126, 1.0)
key_scale([bpy.data.objects.get("spokes6"), bpy.data.objects.get("thin_fins"), bpy.data.objects.get("fin_hi"),
           bpy.data.objects.get("fin_floor"), bpy.data.objects.get("shell_wall"),
           bpy.data.objects.get("shell_lip_in"), bpy.data.objects.get("deep_pan")],
          84, 0.84, 166, 1.0)
key_scale([bpy.data.objects.get("shell_ring")], 104, 0.86, 190, 1.0)
key_scale([bpy.data.objects.get("ticks"), bpy.data.objects.get("tick_base"),
           bpy.data.objects.get("tick_lip")], 128, 0.90, 208, 1.0)
key_scale([bpy.data.objects.get("outer_band"), bpy.data.objects.get("outer_rim"),
           bpy.data.objects.get("outer_neck"), bpy.data.objects.get("backplate")],
          150, 0.92, 230, 1.0)

OUT = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v43.blend"
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print("reactor v43 built:", len([o for o in scene.objects if o.type == "MESH"]), "meshes")














