# -*- coding: utf-8 -*-
r"""
方舟反应炉 v41 —— 严格按 C:\Users\<user>\Desktop\arc-ref 的 Mark VI 三角晶体版重建。

v40 为什么仍然读起来像「2D 平面动画」（这次对着 01_front_triangle_2000.jpg 逐像素比对后的结论）：
  1. 结构错了。参考图是「一片冰蓝发光玻璃盘 + 粗金属分割条 + 砂面金属外圈 + 三层嵌套倒三角」，
     v40 做成的是「16 段金属扇块 + 8 段白灯环 + 96 颗灯珠」，视觉主体完全不同。
  2. 尺寸错了。参考图外径 101.3、全厚 15（厚径比 0.148），是一枚薄盘；
     v40 外壳推到 3.0R、外框再抬高 0.5，变成了厚铁饼。
  3. 构图错了。v40 相机推到 d≈10.9 时，盘半径 3.0 的环张开到画幅外，
     只剩几段弧横穿屏幕 —— 看不到完整圆形轮廓，正是「2D 感」的最大来源。
     参考片 D2 里整盘直径只占画幅高度 ~80%，是一个完整的椭圆。

v41 的做法（全部按 17_threeview_mark6_cad 的尺寸链换算，外径 = 2.0 单位）：
  · 外圈：Φ82.1→Φ101.3 砂面金属环（rough 0.68 + 噪波凹凸），12 个真钻孔（布尔差集），
    内缘形成 0.030 高的槽壁，外缘一圈薄倒角；
  · 内盘：冰蓝发光玻璃面（z 沉在槽里，中心发射更强、向外衰减 → 中心自然过曝），
    面上铺 46 条竖直导光细棱（参考图玻璃内部那些竖纹）；
  · 分割：倒三角框（顶点半径 0.615，框宽顶点 0.070 / 边中 0.061）压在玻璃面上，
    三个顶点各向 0.810 伸一根金属梁，把盘面切成「上弧 + 左弧 + 右弧 + 中央三角」四个分区；
  · 三角内部：三层嵌套细三角（0.442 / 0.322 / 0.118）+ 中心小亮芯；
  · 底部：0.98R 底座 + 8 片散热鳍片（仰角下能读到一截，破除「一张纸」）；
  · 相机：44° 仰角、lens 50、整盘占画幅高 72%→86% 缓慢推近 + 横向 1.3 单位视差，
    f/4 轻微景深让外环远端虚化（这是「像实拍」而不是「像图」的强信号）；
  · 光照：左侧大面光源斜插，让三角框在玻璃面上投出明确阴影 —— 仰角下这是最强的立体线索。
"""

import bpy
import math
import random

random.seed(41)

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
try:
    scene.eevee.use_raytracing = True
except Exception:
    pass

# ---------------------------------------------------------------- 世界：暗蓝天穹（给砂面金属一层反射）
world = bpy.data.worlds.new("W_V41")
scene.world = world
world.use_nodes = True
nt = world.node_tree
for nd in list(nt.nodes):
    if nd.type != "OUTPUT_WORLD":
        nt.nodes.remove(nd)
out_node = [nd for nd in nt.nodes if nd.type == "OUTPUT_WORLD"][0]

bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[1].default_value = 0.60
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.16
ramp.color_ramp.elements[0].color = (0.0020, 0.0040, 0.0080, 1.0)
ramp.color_ramp.elements[1].position = 0.94
ramp.color_ramp.elements[1].color = (0.0750, 0.1250, 0.1900, 1.0)
mid = ramp.color_ramp.elements.new(0.52)
mid.color = (0.0180, 0.0380, 0.0700, 1.0)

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
        # 砂面 / 铸铁颗粒：噪波驱动凹凸，resolution 180 在盘面上约 1.5px 一颗
        tc = t.nodes.new("ShaderNodeTexCoord")
        nz = t.nodes.new("ShaderNodeTexNoise")
        nz.inputs["Scale"].default_value = 145.0
        nz.inputs["Detail"].default_value = 6.0
        nz.inputs["Roughness"].default_value = 0.62
        bump = t.nodes.new("ShaderNodeBump")
        bump.inputs["Strength"].default_value = grain
        bump.inputs["Distance"].default_value = 0.028
        t.links.new(tc.outputs["Object"], nz.inputs["Vector"])
        t.links.new(nz.outputs["Fac"], bump.inputs["Height"])
        t.links.new(bump.outputs["Normal"], b.inputs["Normal"])
        # 粗糙度也轻微起伏，砂面才有「干」的感觉
        rmap = t.nodes.new("ShaderNodeMapRange")
        rmap.inputs["From Min"].default_value = 0.0
        rmap.inputs["From Max"].default_value = 1.0
        rmap.inputs["To Min"].default_value = rough - 0.10
        rmap.inputs["To Max"].default_value = rough + 0.10
        t.links.new(nz.outputs["Fac"], rmap.inputs["Value"])
        t.links.new(rmap.outputs["Result"], b.inputs["Roughness"])
    return m


def key_emis(mat, keys):
    b = mat.node_tree.nodes.get("Principled BSDF")
    s = b.inputs["Emission Strength"]
    for f, v in keys:
        s.default_value = v
        s.keyframe_insert(data_path="default_value", frame=f)


def radial_emis(mat, r_end, s_center, s_edge, power=1.0):
    """把 emission strength 换成「按到中心的距离衰减」：中心最亮，边缘收敛。
    这是 01 参考图上那个中心过曝、向外渐暗的唯一来源（不打灯也能读出来）。"""
    t = mat.node_tree
    b = t.nodes.get("Principled BSDF")
    s = b.inputs["Emission Strength"]
    # 断开常量，接一个 Map Range
    tc = t.nodes.new("ShaderNodeTexCoord")
    vm = t.nodes.new("ShaderNodeVectorMath")
    vm.operation = "LENGTH"
    t.links.new(tc.outputs["Object"], vm.inputs[0])
    pw = t.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = power
    t.links.new(vm.outputs["Value"], pw.inputs[0])
    mr = t.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.0
    mr.inputs["From Max"].default_value = r_end ** power
    mr.inputs["To Min"].default_value = 1.0
    mr.inputs["To Max"].default_value = 0.0
    mr.clamp = True
    mr.interpolation_type = "SMOOTHSTEP"
    t.links.new(pw.outputs["Value"], mr.inputs["Value"])
    # 用 MapRange 结果当衰减系数，再乘基准强度
    mul = t.nodes.new("ShaderNodeMath")
    mul.operation = "MULTIPLY_ADD"
    t.links.new(mr.outputs["Result"], mul.inputs[0])
    mul.inputs[1].default_value = (s_center - s_edge)
    mul.inputs[2].default_value = s_edge
    # gain 是给 keyframe 用的总倍率：动画统一从 0 抬到 1，
    # 中心的绝对亮度由 s_center 决定，改一处不会牵动动画曲线
    gain = t.nodes.new("ShaderNodeMath")
    gain.operation = "MULTIPLY"
    gain.inputs[1].default_value = 1.0
    t.links.new(mul.outputs["Value"], gain.inputs[0])
    t.links.new(gain.outputs["Value"], s)
    return gain


def radial_color(mat, r_end, c_center, c_edge, power=1.0):
    """发射颜色也做径向过渡：中心是白热，向外抽成冷蓝 ——
    参考图 01 那个「中间一片白、边上变蓝」的层次就是这么来的，单靠强度衰减做不出。"""
    t = mat.node_tree
    b = t.nodes.get("Principled BSDF")
    tc = t.nodes.new("ShaderNodeTexCoord")
    vm = t.nodes.new("ShaderNodeVectorMath")
    vm.operation = "LENGTH"
    t.links.new(tc.outputs["Object"], vm.inputs[0])
    pw = t.nodes.new("ShaderNodeMath")
    pw.operation = "POWER"
    pw.inputs[1].default_value = power
    t.links.new(vm.outputs["Value"], pw.inputs[0])
    mr = t.nodes.new("ShaderNodeMapRange")
    mr.inputs["From Min"].default_value = 0.0
    mr.inputs["From Max"].default_value = r_end ** power
    mr.inputs["To Min"].default_value = 0.0
    mr.inputs["To Max"].default_value = 1.0
    mr.clamp = True
    mr.interpolation_type = "SMOOTHSTEP"
    t.links.new(pw.outputs["Value"], mr.inputs["Value"])
    ramp = t.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].position = 0.0
    ramp.color_ramp.elements[0].color = (*c_center, 1.0)
    ramp.color_ramp.elements[1].position = 1.0
    ramp.color_ramp.elements[1].color = (*c_edge, 1.0)
    midc = ramp.color_ramp.elements.new(0.52)
    midc.color = ((c_center[0] * 0.55 + c_edge[0] * 0.45),
                  (c_center[1] * 0.62 + c_edge[1] * 0.38),
                  (c_center[2] * 0.55 + c_edge[2] * 0.45), 1.0)
    t.links.new(mr.outputs["Result"], ramp.inputs["Fac"])
    t.links.new(ramp.outputs["Color"], b.inputs["Emission Color"])
    return ramp


M_RING = mk("M_RING", (0.058, 0.063, 0.072), rough=0.77, metallic=0.13, grain=0.95)
M_RING_DK = mk("M_RING_DK", (0.028, 0.031, 0.037), rough=0.80, metallic=0.14, grain=0.34)
M_BEAM = mk("M_BEAM", (0.052, 0.057, 0.065), rough=0.34, metallic=0.38, grain=0.12)
M_BEAM_DK = mk("M_BEAM_DK", (0.018, 0.021, 0.026), rough=0.58, metallic=0.30)
M_HOLE = mk("M_HOLE", (0.003, 0.004, 0.006), rough=0.95, metallic=0.0)
# 发光体一律「底黑 + 纯自发光」：底压到极暗，正面那盏 200W 打上去也不会被照成白纸
M_GLASS = mk("M_GLASS", (0.028, 0.055, 0.095), rough=0.45, metallic=0.0,
             emis=(0.82, 0.94, 1.00), emis_str=0.0)
GLASS_MUL = radial_emis(M_GLASS, 0.78, 1.24, 0.075, power=1.0)
radial_color(M_GLASS, 0.78, (1.00, 1.00, 1.00), (0.44, 0.68, 1.00), power=1.0)
M_PRISM = mk("M_PRISM", (0.030, 0.058, 0.100), rough=0.42, metallic=0.0,
             emis=(0.86, 0.95, 1.00), emis_str=0.0)
PRISM_MUL = radial_emis(M_PRISM, 0.60, 1.72, 0.95, power=1.4)
M_VEIN = mk("M_VEIN", (0.045, 0.070, 0.108), rough=0.45, metallic=0.0,
            emis=(0.58, 0.76, 0.98), emis_str=0.0)
VEIN_MUL = radial_emis(M_VEIN, 0.807, 0.17, 0.004, power=2.6)
# 接触阴影：自发光面不接收阴影（EEVEE 里 emission 完全无视光照与阴影），
# 所以三角框、梁压在玻璃上会「浮」着。用一圈低发光度的暗带充当投影，立体感才成立。
M_SHADOW = mk("M_SHADOW", (0.010, 0.020, 0.042), rough=0.60, metallic=0.0,
              emis=(0.22, 0.42, 0.78), emis_str=0.30)
M_CORE = mk("M_CORE", (0.96, 0.985, 1.0), rough=0.24, metallic=0.0,
            emis=(0.94, 0.98, 1.00), emis_str=0.0)
M_SLOT = mk("M_SLOT", (0.005, 0.011, 0.024), rough=0.42, metallic=0.30,
            emis=(0.10, 0.30, 0.62), emis_str=0.0)

key_emis(M_CORE, [(1, 0.0), (8, 0.35), (30, 2.6), (70, 4.2), (140, 5.0), (300, 4.6), (384, 4.2)])



def key_glass(mul_node, keys):
    for f, v in keys:
        mul_node.inputs[1].default_value = v
        mul_node.inputs[1].keyframe_insert(data_path="default_value", frame=f)


# 玻璃面：gain 0→1 抬起，中心最终 ≈0.9（白热），边缘 0.02（收进暗蓝）
key_glass(GLASS_MUL, [(1, 0.0), (34, 0.0), (96, 0.62), (164, 0.94), (250, 1.10), (384, 1.04)])
# 三角晶体比玻璃更亮一档（中心 1.35）
key_glass(PRISM_MUL, [(1, 0.0), (58, 0.0), (108, 0.82), (170, 1.00), (384, 0.94)])
# 导光细棱：比玻璃暗一档，若隐若现地嵌在玻璃里，不能读成「白条码」
key_glass(VEIN_MUL, [(1, 0.0), (40, 0.0), (96, 0.58), (160, 0.92), (384, 0.84)])


# ---------------------------------------------------------------- 几何工具
def new_obj(name, verts, faces, mat, smooth=False):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    if smooth:
        for p in me.polygons:
            p.use_smooth = True
    me.update()
    return ob


def fix_normals(ob):
    try:
        bpy.ops.object.select_all(action="DESELECT")
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.mesh.normals_make_consistent(inside=False)
        bpy.ops.object.mode_set(mode="OBJECT")
    except Exception as e:
        print("normals err", ob.name, e)


def ring_pts(r, z, n, a0=0.0):
    return [(math.cos(a0 + 2 * math.pi * i / n) * r,
             math.sin(a0 + 2 * math.pi * i / n) * r, z) for i in range(n)]


def solid_ring(name, r_in, r_out, z_top, z_bot, mat, segs=192):
    """闭合环体：顶面 / 外壁 / 底面 / 内壁。仰角下四条边各自读得出厚度。"""
    n = segs
    verts, faces = [], []
    A, B, C, D = 0, n, 2 * n, 3 * n
    verts += ring_pts(r_in, z_top, n)
    verts += ring_pts(r_out, z_top, n)
    verts += ring_pts(r_out, z_bot, n)
    verts += ring_pts(r_in, z_bot, n)
    for i in range(n):
        j = (i + 1) % n
        faces.append((A + i, B + i, B + j, A + j))
        faces.append((B + i, C + i, C + j, B + j))
        faces.append((C + i, D + i, D + j, C + j))
        faces.append((D + i, A + i, A + j, D + j))
    ob = new_obj(name, verts, faces, mat)
    return ob


def cylinder(name, r, z_top, z_bot, mat, segs=24):
    verts, faces = [], []
    top = ring_pts(r, z_top, segs)
    bot = ring_pts(r, z_bot, segs)
    verts = top + bot
    faces.append(tuple(range(segs))[::-1])              # 顶面
    faces.append(tuple(range(segs, 2 * segs)))          # 底面
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((i, segs + i, segs + j, j))
    return new_obj(name, verts, faces, mat)


def flat_ring_at(name, cx, cy, r_in, r_out, z, mat, segs=24):
    """某个孔位的一圈薄环（用来做孔口倒角亮边）。"""
    verts, faces = [], []
    for i in range(segs):
        a = 2 * math.pi * i / segs
        verts.append((cx + math.cos(a) * r_in, cy + math.sin(a) * r_in, z))
        verts.append((cx + math.cos(a) * r_out, cy + math.sin(a) * r_out, z))
    for i in range(segs):
        j = (i + 1) % segs
        faces.append((2 * i, 2 * j, 2 * j + 1, 2 * i + 1))
    return new_obj(name, verts, faces, mat)


def tri_pts(Rv, deg0=-90.0):
    return [(Rv * math.cos(math.radians(deg0 + 120 * k)),
             Rv * math.sin(math.radians(deg0 + 120 * k))) for k in range(3)]


def lerp2(a, b, t):
    return (a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t)


def tri_ring_perimeter(Rv, m):
    """沿倒三角周长取 3m 个点（不含重复端点），顺序连续。"""
    p = tri_pts(Rv)
    out = []
    for e in range(3):
        a, b = p[e], p[(e + 1) % 3]
        for i in range(m):
            out.append(lerp2(a, b, i / m))
    return out


def tri_band(name, Rv_out, Rv_in, z_top, z_bot, mat, m=18):
    """倒三角环带实体。顶点处框宽 = Ro-Ri，边中点 = 0.866*(Ro-Ri)，
    所以三个角天然比边身更粗 —— 正是参考图三角框的样子。"""
    o = tri_ring_perimeter(Rv_out, m)
    i_ = tri_ring_perimeter(Rv_in, m)
    N = len(o)
    verts = []
    for (x, y) in o:
        verts.append((x, y, z_top))
    for (x, y) in i_:
        verts.append((x, y, z_top))
    for (x, y) in i_:
        verts.append((x, y, z_bot))
    for (x, y) in o:
        verts.append((x, y, z_bot))
    faces = []
    for k in range(N):
        n2 = (k + 1) % N
        faces.append((k, N + k, N + n2, n2))                       # 顶面
        faces.append((N + k, 2 * N + k, 2 * N + n2, N + n2))       # 内壁
        faces.append((2 * N + k, 3 * N + k, 3 * N + n2, 2 * N + n2))  # 底面
        faces.append((3 * N + k, k, n2, 3 * N + n2))               # 外壁
    ob = new_obj(name, verts, faces, mat)
    return ob


def tri_plate(name, Rv, z_top, z_bot, mat):
    """实心倒三角棱柱。"""
    p = tri_pts(Rv)
    verts = [(p[0][0], p[0][1], z_top), (p[1][0], p[1][1], z_top),
             (p[2][0], p[2][1], z_top), (p[0][0], p[0][1], z_bot),
             (p[1][0], p[1][1], z_bot), (p[2][0], p[2][1], z_bot)]
    faces = [(0, 1, 2), (5, 4, 3), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    return new_obj(name, verts, faces, mat)


def bar_radial(name, a_deg, r0, r1, w0, w1, z_top, z_bot, mat):
    """从半径 r0 伸到 r1 的一根径向梁（顶点处 w0 宽，外端 w1 宽）。"""
    a = math.radians(a_deg)
    ca, sa = math.cos(a), math.sin(a)
    px, py = -sa, ca          # 切向
    verts = []
    for (r, w, z) in ((r0, w0, z_top), (r1, w1, z_top), (r1, w1, z_bot), (r0, w0, z_bot)):
        for s in (-0.5, 0.5):
            verts.append((ca * r + px * w * s, sa * r + py * w * s, z))
    faces = [(0, 2, 6, 4), (1, 5, 7, 3), (4, 6, 7, 5), (0, 1, 3, 2),
             (0, 4, 5, 1), (2, 3, 7, 6)]
    return new_obj(name, verts, faces, mat)


# ---------------------------------------------------------------- ① 外圈：砂面金属环（Φ82.1~Φ101.3）
R = 1.0
R_RING_IN = 0.810
Z_RING_TOP = 0.100
Z_RING_BOT = -0.085
Z_GLASS = 0.070

ring = solid_ring("ring", R_RING_IN, 1.000, Z_RING_TOP, Z_RING_BOT, M_RING, segs=256)

# 12 个真钻孔（布尔差集）—— 01 参考图外环上那圈孔
cutter_mat = M_HOLE
cutters = []
for i in range(12):
    a = math.radians(i * 30.0 + 6.0)
    x, y = math.cos(a) * 0.905, math.sin(a) * 0.905
    c = cylinder("cut_%02d" % i, 0.0246, Z_RING_TOP + 0.030, Z_RING_TOP - 0.072, cutter_mat, segs=20)
    c.location = (x, y, 0.0)
    cutters.append(c)

for c in cutters:
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ring
    ring.select_set(True)
    md = ring.modifiers.new("hole", "BOOLEAN")
    md.operation = "DIFFERENCE"
    md.object = c
    try:
        md.solver = "EXACT"
    except Exception:
        pass
    try:
        bpy.ops.object.modifier_apply(modifier=md.name)
    except Exception as e:
        print("bool err", c.name, e)
    bpy.data.objects.remove(c, do_unlink=True)

# 每个孔口一圈倒角亮边：真钻孔切出来的边是刀口，参考图上每个孔都有一圈受光的亮环
hole_rings = []
for i in range(12):
    a = math.radians(i * 30.0 + 6.0)
    hole_rings.append(flat_ring_at("hole_rim_%02d" % i, math.cos(a) * 0.905, math.sin(a) * 0.905,
                                   0.0250, 0.0306, Z_RING_TOP + 0.0016, M_BEAM, segs=28))

# 外缘一圈薄倒角（略亮的边，读出外径）
edge_out = solid_ring("edge_out", 0.986, 1.000, Z_RING_TOP + 0.006, Z_RING_TOP - 0.020,
                      M_BEAM, segs=256)
# 内缘一圈暗槽（玻璃面沉降形成的槽壁顶端，一条硬边）
edge_in = solid_ring("edge_in", R_RING_IN - 0.006, R_RING_IN + 0.010, Z_RING_TOP + 0.004,
                     Z_GLASS - 0.004, M_BEAM_DK, segs=256)
# 外壁做成一条连续斜面：上沿略微内收，往下微外扩 —— 只靠这一条斜坡读厚度，
# 不再叠那些横凹槽（叠三道横纹会读成「三个盘子摞起来」）
solid_ring("wall_collar", 0.9950, 1.0035, Z_RING_TOP - 0.012, Z_RING_BOT + 0.030,
           M_RING_DK, segs=256)

# ---------------------------------------------------------------- ② 内盘：冰蓝发光玻璃 + 竖直导光棱
glass = solid_ring("glass", 0.030, R_RING_IN - 0.004, Z_GLASS, Z_GLASS - 0.055,
                   M_GLASS, segs=192)

# 面上不再铺那一排竖直细棱。
# 46 条等距细线在 1600x900 的成片尺寸下只会读成「百叶窗 / 条形码」，
# 无论做成亮线还是暗线都假 —— 参考图里那层棱是靠玻璃厚度与折射自然出来的，
# 平面几何硬画反而破坏「一片整玻璃」的观感。质感交给径向渐变 + 后期辉光。
print("veins: disabled (flat glass kept clean)")

# 玻璃外缘一圈亮环（把槽口的边缘提亮，读得出「玻璃嵌在金属槽里」）
solid_ring("glass_lip", R_RING_IN - 0.014, R_RING_IN - 0.004, Z_GLASS + 0.0022,
           Z_GLASS - 0.010, M_VEIN, segs=192)

# ---------------------------------------------------------------- ③ 中心：三层嵌套倒三角 + 亮芯
RV_FRAME_O = 0.618
RV_FRAME_I = 0.572
frame = tri_band("tri_frame", RV_FRAME_O, RV_FRAME_I, Z_GLASS + 0.040, Z_GLASS - 0.010,
                 M_BEAM, m=22)
# 框顶面一条更窄的亮棱（金属倒角受光面）
tri_band("tri_frame_lip", RV_FRAME_O - 0.004, RV_FRAME_O - 0.020, Z_GLASS + 0.043,
         Z_GLASS + 0.036, M_RING, m=22)

prism = tri_plate("tri_prism", RV_FRAME_I - 0.004, Z_GLASS + 0.016, Z_GLASS - 0.050, M_PRISM)

# 三角框外侧一圈接触阴影（框被斜光压出的那道暗边）
shadows = [tri_band("shadow_frame", RV_FRAME_O + 0.028, RV_FRAME_O + 0.001,
                    Z_GLASS + 0.0045, Z_GLASS + 0.0010, M_SHADOW, m=22)]

# 三层嵌套细三角（压在晶体上）
nested = []
for idx, (ro, ri) in enumerate(((0.442, 0.433), (0.322, 0.314), (0.150, 0.134))):
    nested.append(tri_band("tri_line_%d" % idx, ro, ri, Z_GLASS + 0.020, Z_GLASS + 0.012,
                           M_BEAM_DK, m=16))
# 中心亮芯：一根极短的三棱柱，正面看就是一颗小白三角
core = tri_plate("tri_core", 0.088, Z_GLASS + 0.030, Z_GLASS + 0.008, M_CORE)

# 三角晶体内部三条短辐射分隔线（01 参考图里从中心射向三条边的暗线，只是一小截）
for a_deg in (90, -30, 210):
    nested.append(bar_radial("tri_rad_%d" % (a_deg + 90), a_deg, 0.062, 0.168,
                             0.010, 0.014, Z_GLASS + 0.019, Z_GLASS + 0.013, M_BEAM_DK))

# ---------------------------------------------------------------- ④ 分割梁：三角三顶点 → 外环（切出四个分区）
beams = []
for a_deg in (-90, 30, 150):
    # 先铺一条更宽的暗带当投影，梁压在上面只留两侧各一条暗边
    shadows.append(bar_radial("shadow_beam_%d" % (a_deg + 90), a_deg, RV_FRAME_O - 0.010,
                              R_RING_IN + 0.004, 0.092, 0.074,
                              Z_GLASS + 0.0035, Z_GLASS + 0.0006, M_SHADOW))
    beams.append(bar_radial("beam_%d" % (a_deg + 90), a_deg, RV_FRAME_O - 0.012, R_RING_IN + 0.004,
                            0.058, 0.046, Z_GLASS + 0.038, Z_GLASS - 0.012, M_BEAM))
# 梁根部的垫片（一小段更宽的底板，让梁不是「一根贴纸」）
for a_deg in (-90, 30, 150):
    beams.append(bar_radial("beam_pad_%d" % (a_deg + 90), a_deg, RV_FRAME_O - 0.030,
                            RV_FRAME_O + 0.075, 0.090, 0.068, Z_GLASS + 0.004,
                            Z_GLASS - 0.016, M_BEAM_DK))

# ---------------------------------------------------------------- ⑤ 底部：只留一圈薄托盘
# 参考图侧剖全厚只有 15/101.3，是一枚嵌在胸甲里的薄盘。
# 之前挂的散热鳍片和中心柱在仰角 44° 下会从盘底戳出来一小截，
# 读成「盘下面拖了根尾巴」，所以整组删掉，只留一圈 0.06 厚的托盘。
base = solid_ring("base", 0.150, 0.860, Z_RING_BOT, Z_RING_BOT - 0.060, M_RING_DK, segs=192)

# ---------------------------------------------------------------- 灯光：左侧大面光斜插（投影是关键）
light_tgt = bpy.data.objects.new("LightTarget", None)
bpy.context.collection.objects.link(light_tgt)
light_tgt.location = (0.0, 0.0, 0.02)


def area_light(name, loc, size, energy, color, energy_keys=None):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = "RECTANGLE"
    ld.size = size
    ld.size_y = size * 0.62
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


# 主光：左上斜插 55°，三角框与分割梁会在玻璃面上投出明确阴影 → 立体感的根
key_l, key_ld = area_light("key", (-2.05, -3.05, 3.65), 3.4, 0, (0.88, 0.94, 1.0),
                           [(1, 0.0), (34, 0.0), (110, 190.0), (240, 220.0), (384, 205.0)])
# 顶部柔光：给砂面外环一层宽顶光，读出环体的圆润
top_l, top_ld = area_light("top", (0.35, -0.55, 4.30), 2.9, 0, (0.80, 0.88, 1.0),
                           [(1, 0.0), (46, 0.0), (140, 92.0), (384, 84.0)])
# 右下侧逆光：只擦亮外环右缘与三角框的一侧，避免左右同亮（同亮就是 2D）
rim_l, rim_ld = area_light("rim", (2.55, 1.85, 1.55), 1.9, 0, (0.62, 0.82, 1.0),
                           [(1, 0.0), (70, 0.0), (170, 74.0), (384, 64.0)])
# 低位正面补光：只为了不让三角框的下缘死黑成一块剪影，强度压得很低
fill_l, fill_ld = area_light("fill", (0.50, -2.60, -0.18), 1.9, 0, (0.46, 0.64, 0.90),
                             [(1, 0.0), (80, 0.0), (180, 62.0), (384, 54.0)])

# ---------------------------------------------------------------- 相机：44° 仰角、整盘入画、轻微景深
cd = bpy.data.cameras.new("Cam")
cd.lens = 50
cd.sensor_width = 36
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, -0.020)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")

# 景深：f/4.2 轻微虚化外环远端，focal 落在盘心
cd.dof.use_dof = True
cd.dof.aperture_fstop = 9.0
cd.dof.focus_object = tgt

ELEV = math.radians(44.0)
# (帧, 横向偏移 x, 到盘心的距离 d)：y = -d*cos44, z = d*sin44
# 整盘必须完整入画：d=4.54 时盘高投影已经顶到画幅下缘被裁，
# 所以全程后撤到 6.2→4.95，末段盘仍占画幅约 80%，但四边都留着黑场
CAM_KEYS = [(1, -1.02, 6.20),
            (72, -0.90, 5.86),
            (188, -0.36, 5.28),
            (300, 0.22, 4.99),
            (384, 0.36, 4.95)]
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

# ---------------------------------------------------------------- 落位：核心 → 三角框 → 玻璃 → 外环 → 底座
def key_scale(objs, f0, s0, f1, s1):
    for ob in objs:
        for i in range(3):
            ob.scale[i] = s0
            ob.keyframe_insert(data_path="scale", frame=f0, index=i)
        for i in range(3):
            ob.scale[i] = s1
            ob.keyframe_insert(data_path="scale", frame=f1, index=i)


key_scale([core], 1, 0.30, 40, 1.0)
key_scale(nested, 30, 0.55, 84, 1.0)
key_scale([frame], 46, 0.72, 108, 1.0)
key_scale([prism], 52, 0.80, 116, 1.0)
key_scale([glass] + [o for o in scene.objects if o.name.startswith("glass")] + beams + shadows,
          70, 0.86, 150, 1.0)
key_scale([ring, edge_out, edge_in] + [o for o in scene.objects if o.name.startswith("wall_collar")] + hole_rings,
          96, 0.94, 186, 1.0)
key_scale([base], 120, 0.90, 210, 1.0)

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v41.blend"
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("reactor v41 built:", len([o for o in scene.objects if o.type == "MESH"]), "meshes")











