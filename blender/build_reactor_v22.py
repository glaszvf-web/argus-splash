# -*- coding: utf-8 -*-
"""
reactor-v22 builder —— 按参考 B06 帧的像素比例重建（比例优先，材质其次）

量化依据（B06_03.53s.png, 1280x720）：
  三角盘高 ≈ 130px（画面高 18%）
  三角外接半径 ≈ 87px                        → 0.667 单位（三角高=1.0）
  深色内环          87 → 150px                0.67 → 1.15
  白色短刻度环      ≈ 190px                   1.46
  白色分段灯带      215 → 250px               1.65 → 1.92
  金属分块环        255 → 310px               1.96 → 2.38
  外圈金属带        340 → 430px               2.46 → 3.30
  外环半径          ≈ 460px                   3.54（会裁出画面）

层序（外→内）：
  A 外圈金属带 24 段（深缝 + 每块 3 条刻线 + 斜切亮边）
  B 细刻度环（亮线）
  C 金属分块环 24 段
  D 白色分段灯带 8 段（每段内 6 根小灯管，段间暗缝）
  E 白色短刻度环（144 根，方头短线）
  F 深色内环（带 12 道凹槽 + 金属托座）
  G 倒三角框（暗金属 + 白细边）
  H 三角盘：底层亮蓝 + 36 片碎玻璃（缝隙透光=棱线）+ 放射棱线
  I 中心小倒三角（白，小面积高亮，不烧白）

动画：分层通电（同帧）+ 相机连续推近；全场景零旋转。
"""
import bpy
import math
import random
from mathutils import Vector

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-tune23.blend"
RNG = random.Random(20261120)

# ---------------------------------------------------------------- reset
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
scene.view_settings.exposure = 0.0
try:
    scene.eevee.taa_render_samples = 14
except Exception:
    pass

world = bpy.data.worlds.new("W_DARK")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.0016, 0.0042, 0.0105, 1.0)
bg.inputs[1].default_value = 0.0035
try:
    nt = world.node_tree
    wout = nt.nodes["World Output"]
    vol = nt.nodes.new("ShaderNodeVolumeScatter")
    vol.inputs["Color"].default_value = (0.42, 0.68, 1.0, 1.0)
    vol.inputs["Density"].default_value = 0.0006
    nt.links.new(vol.outputs["Volume"], wout.inputs["Volume"])
except Exception as e:
    print("volume err", e)


# ---------------------------------------------------------------- materials
def mk(name, base, rough=0.12, metallic=1.0, emis=(0.0, 0.0, 0.0), emis_str=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    if bsdf:
        bsdf.inputs["Base Color"].default_value = (*base, 1.0)
        bsdf.inputs["Metallic"].default_value = metallic
        bsdf.inputs["Roughness"].default_value = rough
        try:
            bsdf.inputs["Emission Color"].default_value = (*emis, 1.0)
        except Exception:
            pass
        try:
            bsdf.inputs["Emission Strength"].default_value = emis_str
        except Exception:
            pass
    return m


def key_emis(mat, keys):
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    sock = bsdf.inputs["Emission Strength"]
    for f, v in keys:
        sock.default_value = v
        sock.keyframe_insert(data_path="default_value", frame=f)


# 金属：中性冷钢灰（不带蓝调，蓝调会让整盘发「塑料蓝」）+ 极暗底 + 低粗糙度
M_HULL_A = mk("M_HULL_A", (0.0110, 0.0165, 0.0270), rough=0.40)
M_HULL_B = mk("M_HULL_B", (0.0165, 0.0245, 0.0390), rough=0.34)
M_HULL_C = mk("M_HULL_C", (0.0240, 0.0345, 0.0545), rough=0.28)
M_HULL_D = mk("M_HULL_D", (0.0360, 0.0500, 0.0760), rough=0.22)
M_GROOVE = mk("M_GROOVE", (0.0006, 0.0013, 0.0026), rough=0.45)
M_EDGE = mk("M_EDGE", (0.070, 0.105, 0.150), rough=0.12, emis=(0.34, 0.60, 1.0), emis_str=0.30)

M_TICK = mk("M_TICK", (0.80, 0.86, 0.95), rough=0.4, metallic=0.0,
            emis=(0.85, 0.93, 1.0), emis_str=0.0)
M_BAND = mk("M_BAND", (0.84, 0.90, 0.96), rough=0.45, metallic=0.0,
            emis=(0.80, 0.89, 1.0), emis_str=4.2)
M_BAND_HOT = mk("M_BAND_HOT", (0.90, 0.94, 0.99), rough=0.4, metallic=0.0,
                emis=(0.90, 0.95, 1.0), emis_str=8.0)

M_TRI_DECK = mk("M_TRI_DECK", (0.0080, 0.0260, 0.0600), rough=0.30, emis=(0.10, 0.34, 0.72), emis_str=0.0)
M_FACET = mk("M_FACET", (0.0130, 0.0340, 0.0640), rough=0.24, emis=(0.10, 0.30, 0.62), emis_str=0.0)
M_FACET_B = mk("M_FACET_B", (0.0190, 0.0470, 0.0890), rough=0.20, emis=(0.13, 0.38, 0.78), emis_str=0.0)
M_FACET_C = mk("M_FACET_C", (0.0055, 0.0145, 0.0310), rough=0.32, emis=(0.06, 0.19, 0.40), emis_str=0.0)
M_TRI_EDGE = mk("M_TRI_EDGE", (0.45, 0.60, 0.82), rough=0.25, metallic=0.0,
                emis=(0.72, 0.86, 1.0), emis_str=0.0)
M_CORE = mk("M_CORE", (0.100, 0.130, 0.180), rough=0.45, metallic=0.0,
            emis=(0.90, 0.96, 1.0), emis_str=0.0)
M_CORE_EDGE = mk("M_CORE_EDGE", (0.30, 0.42, 0.60), rough=0.35, metallic=0.0,
                 emis=(0.80, 0.92, 1.0), emis_str=0.0)

# 同帧点亮：每个材质一条曲线，环上不存在“逐段移动”
# 亮度全部收到参考片量级：灯带是细白线不是白砖，核心是一点白热不是白斑
key_emis(M_CORE, [[1, 0.02], [20, 0.55], [52, 1.70], [110, 2.10], [384, 2.30]])
key_emis(M_CORE_EDGE, [[1, 0.0], [16, 0.25], [50, 0.75], [384, 0.85]])
key_emis(M_TRI_EDGE, [[1, 0.0], [40, 0.12], [86, 0.50], [384, 0.58]])
key_emis(M_TRI_DECK, [[1, 0.0], [28, 0.15], [78, 0.55], [384, 0.68]])
key_emis(M_FACET, [[1, 0.0], [34, 0.12], [94, 0.46], [384, 0.56]])
key_emis(M_FACET_B, [[1, 0.0], [36, 0.16], [96, 0.62], [384, 0.75]])
key_emis(M_FACET_C, [[1, 0.0], [32, 0.05], [90, 0.22], [384, 0.28]])
key_emis(M_EDGE, [[1, 0.05], [250, 0.16], [330, 0.42], [384, 0.46]])
key_emis(M_BAND, [[1, 0.0], [116, 0.01], [156, 1.02], [384, 1.12]])
key_emis(M_BAND_HOT, [[1, 0.0], [118, 0.01], [158, 1.25], [384, 1.38]])
key_emis(M_TICK, [[1, 0.0], [192, 0.01], [230, 0.90], [384, 1.00]])


# ---------------------------------------------------------------- geo helpers
def mesh_obj(name, verts, faces, mat):
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    me.validate()
    ob = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(ob)
    ob.data.materials.append(mat)
    me.update()
    return ob


def seg_ring(name, r_in, r_out, count, gap_deg, z, mat, rot_deg=0.0, arc_steps=6,
             arc_deg=None, depth=0.0):
    """环带。count>1 均分整圈；count==1 且给 arc_deg 时只画一段弧（分块用）。
    depth>0 时沿 -Z 挤出侧壁，正视/俯视都能看到厚度与受光面。"""
    verts, faces = [], []
    if arc_deg is None:
        step = 360.0 / count
        spans = [(rot_deg + s * step + gap_deg / 2.0, rot_deg + (s + 1) * step - gap_deg / 2.0)
                 for s in range(count)]
    else:
        spans = [(rot_deg, rot_deg + arc_deg)]
    for (a0d, a1d) in spans:
        a0 = math.radians(a0d)
        a1 = math.radians(a1d)
        base = len(verts)
        # 顶面
        for i in range(arc_steps + 1):
            t = i / arc_steps
            a = a0 + (a1 - a0) * t
            verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z))
            verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z))
        for i in range(arc_steps):
            k = base + i * 2
            faces.append((k, k + 2, k + 3, k + 1))
        if depth > 0:
            zb = z - depth
            nb = len(verts)
            # 外壁
            for i in range(arc_steps + 1):
                t = i / arc_steps
                a = a0 + (a1 - a0) * t
                verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z))
                verts.append((math.cos(a) * r_out, math.sin(a) * r_out, zb))
            for i in range(arc_steps):
                k = nb + i * 2
                faces.append((k, k + 2, k + 3, k + 1))
            nb2 = len(verts)
            # 内壁
            for i in range(arc_steps + 1):
                t = i / arc_steps
                a = a0 + (a1 - a0) * t
                verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z))
                verts.append((math.cos(a) * r_in, math.sin(a) * r_in, zb))
            for i in range(arc_steps):
                k = nb2 + i * 2
                faces.append((k, k + 1, k + 3, k + 2))
            # 端面（弧的起止切面）
            for (ee, ss) in ((base, base + 1), ):
                pass
    return mesh_obj(name, verts, faces, mat)


def radial_ticks(name, r_in, r_out, count, tick_w_deg, z, mat, rot_deg=0.0):
    verts, faces = [], []
    for s in range(count):
        a0 = math.radians(rot_deg + s * (360.0 / count))
        a1 = math.radians(rot_deg + s * (360.0 / count) + tick_w_deg)
        base = len(verts)
        verts.append((math.cos(a0) * r_in, math.sin(a0) * r_in, z))
        verts.append((math.cos(a1) * r_in, math.sin(a1) * r_in, z))
        verts.append((math.cos(a1) * r_out, math.sin(a1) * r_out, z))
        verts.append((math.cos(a0) * r_out, math.sin(a0) * r_out, z))
        faces.append((base, base + 1, base + 2, base + 3))
    return mesh_obj(name, verts, faces, mat)


def tri_pts(R):
    return [Vector((0.0, -R, 0.0)),
            Vector((R * math.cos(math.radians(30)), R * 0.5, 0.0)),
            Vector((-R * math.cos(math.radians(30)), R * 0.5, 0.0))]


def tri_frame(name, R_out, width, z, mat):
    a = tri_pts(R_out)
    b = tri_pts(R_out - width)
    verts = [(p.x, p.y, z) for p in a] + [(p.x, p.y, z) for p in b]
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    return mesh_obj(name, verts, faces, mat)


def point_in_tri(p, tri):
    a, b, c = tri
    v0 = b - a
    v1 = c - a
    v2 = p - a
    d00 = v0.dot(v0); d01 = v0.dot(v1); d02 = v0.dot(v2)
    d11 = v1.dot(v1); d12 = v1.dot(v2)
    den = d00 * d11 - d01 * d01
    if abs(den) < 1e-9:
        return False
    u = (d11 * d02 - d01 * d12) / den
    v = (d00 * d12 - d01 * d02) / den
    return (u >= 0) and (v >= 0) and (u + v <= 1)


def clamp_to_tri(p, tri, inset=0.006):
    cen = (tri[0] + tri[1] + tri[2]) / 3.0
    if point_in_tri(p, tri):
        return p.lerp(cen, inset)
    lo, hi = 0.0, 1.0
    q = p
    for _ in range(26):
        mid = (lo + hi) * 0.5
        qm = p.lerp(cen, mid)
        if point_in_tri(qm, tri):
            hi = mid
            q = qm
        else:
            lo = mid
    return q.lerp(cen, inset)


# ---------------------------------------------------------------- 尺寸表（三角高 = 1.0 单位）
R_TRI = 0.855          # 三角外接半径（参考片三角占内环大半，0.79 偏小）
R_FRAME = 0.955        # 三角框外沿
R_INNER = 1.16         # 深色内环外沿
R_TICK0, R_TICK1 = 1.418, 1.482
R_BAND0, R_BAND1 = 1.706, 1.782
R_SEAT0, R_SEAT1 = 1.618, 1.948
R_M1_0, R_M1_1 = 1.955, 2.380
R_T2_0, R_T2_1 = 2.386, 2.412
R_M2_0, R_M2_1 = 2.420, 3.300
R_OUTLINE = (3.300, 3.335)

Z_BASE = 0.0
Z_PLATE = 0.045
Z_MID = 0.075
Z_TICK = 0.095
Z_BAND = 0.108
Z_DECK = 0.118

# ---------------------------------------------------------------- A 外圈金属带（18 段）
# 外圈从 18 片大扇块改成 48 片细鳞。
# 18 片时每片约 20°，一眼就是「几个大扇形拼起来的轮毂」，这正是铁饼感的来源；
# 参考片外盘是连续玻璃环，只在细缝处断开，光沿着细缝走，才透得出来。
for i in range(48):
    mat = (M_HULL_A, M_HULL_C, M_HULL_A, M_HULL_B)[i % 4]
    seg_ring("hull_outer_%02d" % i, R_M2_0 + 0.01, R_M2_1, 1, 0.0,
             Z_BASE, mat, rot_deg=i * 7.5 + 0.4, arc_steps=4, arc_deg=6.9, depth=0.075)
    # A2 斜切亮边
    seg_ring("hull_cut_%02d" % i, R_M2_0 + 0.01, R_M2_0 + 0.085, 1, 0.0,
             Z_BASE + 0.004, M_HULL_D, rot_deg=i * 7.5 + 0.4, arc_steps=4, arc_deg=6.9, depth=0.075)
# A2b 每块的内外沿亮线：参考片每一块金属都有细亮边，
# 少了这两条，18 段看上去就是「黑扇形拼一圈」——铁片感的另一半根因。
for i in range(48):
    a0 = i * 7.5 + 0.4
    for (r0, r1) in ((R_M2_0 + 0.012, R_M2_0 + 0.040), (R_M2_1 - 0.040, R_M2_1 - 0.012)):
        seg_ring("hull_rim_%02d_%d" % (i, int(round(r0 * 100)), ), r0, r1, 1, 0.0,
                 Z_BASE + 0.002, M_EDGE, rot_deg=a0, arc_steps=4, arc_deg=6.9)

# A3 每块 3 条刻线
for i in range(18):
    a0 = math.radians(i * 20.0 + 2.6)
    for k in (1, 2, 3):
        a = a0 + math.radians(k * 4.2)
        w = math.radians(0.55)
        verts = [(math.cos(a - w) * 2.44, math.sin(a - w) * 2.44, 0.004),
                 (math.cos(a + w) * 2.44, math.sin(a + w) * 2.44, 0.004),
                 (math.cos(a + w) * 2.70, math.sin(a + w) * 2.70, 0.004),
                 (math.cos(a - w) * 2.70, math.sin(a - w) * 2.70, 0.004)]
        mesh_obj("outer_groove_%02d_%d" % (i, k), verts, [(0, 1, 2, 3)], M_GROOVE)
# A3b 台阶环壁：参考片是「外高内低」的碗状结构，各层之间有真实落差与投影。
# 全部共面时，无论加多少细节都还是一张平贴图。
for (rr, zz, dd) in ((2.402, 0.010, 0.080), (2.342, 0.008, 0.055), (1.948, 0.012, 0.040), (1.604, 0.010, 0.036)):
    seg_ring("wall_%d" % int(rr * 100), rr, rr + 0.022, 1, 0.0, zz, M_HULL_A, arc_steps=96, depth=dd)

# A4 外沿细亮线
seg_ring("rim_out", R_OUTLINE[0], R_OUTLINE[1], 1, 0.0, 0.002, M_EDGE, arc_steps=96)

# ---------------------------------------------------------------- A5 外圈再切三层窄环（v26）
# 参考片外圈不是一整片大板，而是层叠的窄带：2.43-2.70 / 2.75-3.01 / 3.05-3.29，
# 每层 36 段、相邻层转半格错开、每段带一条内沿亮线。少了这一层，
# 外圈就退化成「黑扇形拼一圈」——这是细节密度差一个量级的主因。
RINGS = ((2.430, 2.705, 36, 0.009, -1.0),
         (2.748, 3.010, 36, 0.013, 0.4),
         (3.048, 3.288, 36, 0.017, 1.9))
for (r0, r1, cnt, zz, off) in RINGS:
    step = 360.0 / cnt
    rid = int(round(r0 * 100))
    for i in range(cnt):
        m = (M_HULL_B, M_HULL_C, M_HULL_B, M_HULL_C)[i % 4]
        seg_ring("ring_%d_%02d" % (rid, i), r0, r1, 1, 0.0, zz, m,
                 rot_deg=i * step + off + 0.9, arc_steps=5, arc_deg=step - 1.9, depth=0.028)
        seg_ring("ringe_%d_%02d" % (rid, i), r1 - 0.017, r1 - 0.005, 1, 0.0, zz + 0.003,
                 M_EDGE, rot_deg=i * step + off + 0.9, arc_steps=5, arc_deg=step - 1.9)

# A6 铆钉：外两层的段中位置各点一颗小凸台（参考片每一块板都有定位点）
for (rr, cnt, zz, off) in ((2.568, 36, 0.040, -1.0), (2.880, 36, 0.044, 0.4)):
    for i in range(cnt):
        a = math.radians(i * (360.0 / cnt) + off + 6.4)
        w = math.radians(0.30)
        r_in, r_out = rr - 0.022, rr + 0.022
        p = [(math.cos(a - w) * r_in, math.sin(a - w) * r_in, zz),
             (math.cos(a + w) * r_in, math.sin(a + w) * r_in, zz),
             (math.cos(a + w) * r_out, math.sin(a + w) * r_out, zz),
             (math.cos(a - w) * r_out, math.sin(a - w) * r_out, zz)]
        mesh_obj("rivet_%d_%02d" % (int(rr * 100), i), p, [(0, 1, 2, 3)], M_EDGE)

# ---------------------------------------------------------------- A7 外圈装甲块（v33）
# 参考片外圈不是几圈平贴窄环，而是一圈「带厚度的分块装甲」，每块之间有缝、
# 内端抬一条亮棱。少了这一层，外圈无论叠多少窄带都还是贴纸。
for i in range(36):
    step = 360.0 / 36.0
    seg_ring("wedge_%02d" % i, 2.655, 3.298, 1, 0.0, 0.005,
             (M_HULL_B, M_HULL_C, M_HULL_D)[i % 3],
             rot_deg=i * step + 1.6, arc_steps=5, arc_deg=step - 2.2, depth=0.052)
    seg_ring("wedge_e_%02d" % i, 2.664, 2.700, 1, 0.0, 0.052,
             M_EDGE, rot_deg=i * step + 1.6, arc_steps=5, arc_deg=step - 2.2)

# ---------------------------------------------------------------- B 细刻度环
radial_ticks("tick2", R_T2_0, R_T2_1, 240, 0.5, Z_PLATE, M_EDGE)

# ---------------------------------------------------------------- C 金属分块环 40 段（原 24 段 / 15°，一眼全是「扇形拼盘」）
for i in range(40):
    mat = (M_HULL_C, M_HULL_B, M_HULL_D, M_HULL_B)[i % 4]
    seg_ring("hull_mid_%02d" % i, R_M1_0, R_M1_1 - 0.012, 1, 0.0,
             Z_PLATE, mat, rot_deg=i * 9.0 + 0.6, arc_steps=4, arc_deg=8.1, depth=0.05)
# C2 分块内侧托座（更暗，做出深缝）
seg_ring("hull_mid_seat", R_M1_0 - 0.02, R_M1_1, 1, 0.0, 0.008, M_HULL_A, arc_steps=96)

# ---------------------------------------------------------------- D 白色分段灯带（8 段连续弧条 + 段内暗缝）
LAMP_SEG = 72
for s in range(LAMP_SEG):
    base_a = s * 5.0 + 1.5
    a0 = math.radians(base_a)
    a1 = math.radians(base_a + 3.5)
    # 细纹灯条：4 根细管，段与段之间留 3.5° 暗缝
    NTUBE = 2
    for tube in range(NTUBE):
        t0 = a0 + (a1 - a0) * (tube / NTUBE)
        t1 = t0 + (a1 - a0) * (1.0 / NTUBE) * 0.94
        vv = [(math.cos(t0) * R_BAND0, math.sin(t0) * R_BAND0, Z_BAND),
              (math.cos(t1) * R_BAND0, math.sin(t1) * R_BAND0, Z_BAND),
              (math.cos(t1) * R_BAND1, math.sin(t1) * R_BAND1, Z_BAND),
              (math.cos(t0) * R_BAND1, math.sin(t0) * R_BAND1, Z_BAND)]
        mesh_obj("lamp_t_%d_%02d" % (s, tube), vv, [(0, 3, 2, 1)],
                 M_BAND if tube % 3 == 0 else M_BAND_HOT)

# 段侧边暗框
seg_ring("lamp_seat", R_SEAT0, R_SEAT1, 12, 2.5, 0.014, M_HULL_B, rot_deg=2.0, arc_steps=8)

# ---------------------------------------------------------------- E 白色短刻度环（72 根，短细线）
radial_ticks("tick_ring", R_TICK0, R_TICK1, 192, 0.52, Z_TICK, M_TICK)

# ---------------------------------------------------------------- E2 内圈白灯带
# 参考 A 片：三角框外紧贴着一圈 8 段白色短弧，这是整台机器最亮的一层
for s in range(8):
    a0 = math.radians(s * 45.0 + 2.0)
    a1 = math.radians(s * 45.0 + 25.0)
    verts, faces = [], []
    steps = 12
    for i in range(steps + 1):
        a = a0 + (a1 - a0) * (i / steps)
        verts.append((math.cos(a) * 0.795, math.sin(a) * 0.795, 0.0315))
        verts.append((math.cos(a) * 0.868, math.sin(a) * 0.868, 0.0315))
    for i in range(steps):
        k = i * 2
        faces.append((k, k + 1, k + 3, k + 2))
    mesh_obj("lamp_in_%d" % s, verts, faces, M_BAND_HOT)

# ---------------------------------------------------------------- F 深色内环（三层同心 + 24 分块 + 12 道凹槽）
# 第一层 0.80-0.88：最暗，紧贴三角
seg_ring("drum_l1", 0.885, 0.945, 24, 0.8, Z_PLATE, M_HULL_A, arc_steps=6)
# 第二层 0.88-1.02：中暗，斜切亮边
seg_ring("drum_l2", 0.945, 1.050, 24, 1.0, Z_PLATE + 0.004, M_HULL_B, rot_deg=7.5, arc_steps=6)
# 第三层 1.02-1.16：最亮，带刻线
seg_ring("drum_l3", 1.050, R_INNER - 0.006, 24, 1.2, Z_PLATE + 0.008, M_HULL_C, rot_deg=3.0, arc_steps=6)
seg_ring("drum_l3_rim", R_INNER - 0.014, R_INNER, 1, 0.0, 0.026, M_HULL_D, arc_steps=96)
for i in range(24):
    a = math.radians(i * 15 + 1.2)
    w = math.radians(0.45)
    verts = [(math.cos(a - w) * 1.03, math.sin(a - w) * 1.03, 0.0245),
             (math.cos(a + w) * 1.03, math.sin(a + w) * 1.03, 0.0245),
             (math.cos(a + w) * 1.14, math.sin(a + w) * 1.14, 0.0245),
             (math.cos(a - w) * 1.14, math.sin(a - w) * 1.14, 0.0245)]
    mesh_obj("drum_tick_%02d" % i, verts, [(0, 1, 2, 3)], M_GROOVE)
for i in range(12):
    a = math.radians(i * 30 + 5)
    w = math.radians(3.2)
    verts = [(math.cos(a - w) * 0.84, math.sin(a - w) * 0.84, 0.016),
             (math.cos(a + w) * 0.84, math.sin(a + w) * 0.84, 0.016),
             (math.cos(a + w) * 1.14, math.sin(a + w) * 1.14, 0.016),
             (math.cos(a - w) * 1.14, math.sin(a - w) * 1.14, 0.016)]
    mesh_obj("inner_slot_%02d" % i, verts, [(0, 1, 2, 3)], M_GROOVE)
# F2 内环外沿亮线
seg_ring("inner_rim", 1.158, 1.172, 1, 0.0, 0.018, M_EDGE, arc_steps=96)

# ---------------------------------------------------------------- F4 三角周围扇叶骨架（v26）
# 参考片三角外面不是空环，而是一圈「叶片」：24 片梯形挡板，斜向内收，
# 每片带一条内沿亮线。没有这一圈，三角就像贴在一块铁皮上。
for i in range(24):
    a0 = math.radians(i * 15.0 + 2.2)
    a1 = math.radians(i * 15.0 + 12.2)
    m = (M_HULL_C, M_HULL_D, M_HULL_B)[i % 3]
    p = [(math.cos(a0) * 0.800, math.sin(a0) * 0.800, 0.030),
         (math.cos(a1) * 0.800, math.sin(a1) * 0.800, 0.030),
         (math.cos(a1) * 1.130, math.sin(a1) * 1.130, 0.020),
         (math.cos(a0) * 1.130, math.sin(a0) * 1.130, 0.020)]
    mesh_obj("vane_%02d" % i, p, [(0, 1, 2, 3)], m)
    p2 = [(math.cos(a0 + math.radians(0.35)) * 0.822, math.sin(a0 + math.radians(0.35)) * 0.822, 0.0335),
          (math.cos(a1 - math.radians(0.35)) * 0.822, math.sin(a1 - math.radians(0.35)) * 0.822, 0.0335),
          (math.cos(a1 - math.radians(0.35)) * 0.856, math.sin(a1 - math.radians(0.35)) * 0.856, 0.0335),
          (math.cos(a0 + math.radians(0.35)) * 0.856, math.sin(a0 + math.radians(0.35)) * 0.856, 0.0335)]
    mesh_obj("vane_edge_%02d" % i, p2, [(0, 1, 2, 3)], M_EDGE)

# F5 中环大梁：12 根粗梁横跨刻度环（参考片这一层有明显的机械臂穿过刻度）
for i in range(12):
    a = math.radians(i * 30.0 + 4.0)
    w = math.radians(3.6)
    z = 0.062
    r0, r1 = 1.150, 1.640
    p = [(math.cos(a - w) * r0, math.sin(a - w) * r0, z),
         (math.cos(a + w) * r0, math.sin(a + w) * r0, z),
         (math.cos(a + w) * r1, math.sin(a + w) * r1, z),
         (math.cos(a - w) * r1, math.sin(a - w) * r1, z)]
    mesh_obj("beam_%02d" % i, p, [(0, 1, 2, 3)], M_HULL_C)
    for sgn in (-1.0, 1.0):
        aw = a + sgn * (w - math.radians(0.30))
        p2 = [(math.cos(aw - math.radians(0.22)) * r0, math.sin(aw - math.radians(0.22)) * r0, z + 0.003),
              (math.cos(aw + math.radians(0.22)) * r0, math.sin(aw + math.radians(0.22)) * r0, z + 0.003),
              (math.cos(aw + math.radians(0.22)) * r1, math.sin(aw + math.radians(0.22)) * r1, z + 0.003),
              (math.cos(aw - math.radians(0.22)) * r1, math.sin(aw - math.radians(0.22)) * r1, z + 0.003)]
        mesh_obj("beam_e_%02d_%d" % (i, int(sgn)), p2, [(0, 1, 2, 3)], M_EDGE)

# F0 三角与内环之间的台阶（补掉中间的“洞”）
seg_ring("step_in", 0.760, 0.800, 12, 1.4, 0.022, M_HULL_D, arc_steps=6)
seg_ring("step_mid", 0.760, 0.880, 24, 1.2, 0.010, M_HULL_A, arc_steps=4)

# F3 6 根斜撑：三角框外角 → 内环（参考片三角四周的斜向机械臂）
for i in range(3):
    a = math.radians(i * 120 + 90)
    w0, w1 = math.radians(2.6), math.radians(1.2)
    r0, r1 = 0.76, 1.10
    verts = [
        (math.cos(a - w0) * r0, math.sin(a - w0) * r0, 0.014),
        (math.cos(a - w1) * r1, math.sin(a - w1) * r1, 0.014),
        (math.cos(a + w1) * r1, math.sin(a + w1) * r1, 0.014),
        (math.cos(a + w0) * r0, math.sin(a + w0) * r0, 0.014),
    ]
    mesh_obj("brace_%d" % i, verts, [(0, 1, 2, 3)], M_HULL_D)
for i in range(3):
    a = math.radians(i * 120 + 270)
    w0, w1 = math.radians(2.6), math.radians(1.2)
    r0, r1 = 0.76, 1.10
    verts = [
        (math.cos(a - w0) * r0, math.sin(a - w0) * r0, 0.014),
        (math.cos(a - w1) * r1, math.sin(a - w1) * r1, 0.014),
        (math.cos(a + w1) * r1, math.sin(a + w1) * r1, 0.014),
        (math.cos(a + w0) * r0, math.sin(a + w0) * r0, 0.014),
    ]
    mesh_obj("brace_b%d" % i, verts, [(0, 1, 2, 3)], M_HULL_D)

# ---------------------------------------------------------------- G 倒三角框
tri_frame("tri_frame", R_FRAME, 0.095, 0.024, M_HULL_C)
tri_frame("tri_edge_in", R_TRI + 0.006, 0.006, 0.028, M_TRI_EDGE)
tri_frame("tri_edge_out", R_FRAME - 0.004, 0.008, 0.028, M_EDGE)
# G2 内层暗框：参考片三角壳体是「外框-凹槽-内框」三层，单层框看着就是一片铁
tri_frame("tri_inner_slot", R_TRI - 0.088, 0.030, 0.020, M_HULL_A)
tri_frame("tri_inner_frame", R_TRI - 0.150, 0.014, 0.022, M_HULL_D)

# ---------------------------------------------------------------- H 三角盘 + 碎玻璃
tri = tri_pts(R_TRI - 0.010)
mesh_obj("tri_deck", [(p.x, p.y, Z_DECK) for p in tri], [(0, 1, 2)], M_TRI_DECK)

# H1b 三角壳体侧壁：参考片三角是「一块有厚度的壳」，边缘能看到金属侧壁与投影；
# 只铺一个平面三角，永远是一张贴纸。
tri_top = tri_pts(R_TRI - 0.010)
for i in range(3):
    p0 = tri_top[i]
    p1 = tri_top[(i + 1) % 3]
    f = [(p0.x, p0.y, Z_DECK), (p1.x, p1.y, Z_DECK),
         (p1.x, p1.y, Z_DECK + 0.026), (p0.x, p0.y, Z_DECK + 0.026)]
    mesh_obj("tri_wall_%d" % i, f, [(0, 1, 2, 3)], M_HULL_D)

RINGS = [(0.0, 0.175), (0.175, 0.655)]
frag = 0
for ri, (r0, r1) in enumerate(RINGS):
    n = 12
    for si in range(n):
        a0 = math.radians(si * 30.0 + (9.0 if ri else 0.0))
        a1 = math.radians((si + 1) * 30.0 + (9.0 if ri else 0.0))
        gap = math.radians(0.85)
        pts = []
        for rr, aa in ((r0, a0 + gap), (r0, a1 - gap), (r1, a1 - gap), (r1, a0 + gap)):
            x = math.cos(aa) * rr
            y = math.sin(aa) * rr
            if ri > 0:
                x += RNG.uniform(-0.012, 0.012)
                y += RNG.uniform(-0.012, 0.012)
            p = clamp_to_tri(Vector((x, y, 0.0)), tri)
            pts.append((p.x, p.y, Z_DECK + 0.0035))
        faces = [(0, 1, 2, 3)] if ri > 0 else [(0, 1, 2)]
        mat = (M_FACET, M_FACET_B, M_FACET_C)[(si + ri) % 3]
        mesh_obj("facet_%02d" % frag, pts, faces, mat)
        frag += 1

# H2 放射棱线（12 条，细）
for i in range(12):
    a = math.radians(i * 30.0)
    r_lim = 0.62
    for t in [x / 200.0 for x in range(1, 201)]:
        p = Vector((math.cos(a) * 0.66 * t, math.sin(a) * 0.66 * t, 0.0))
        if not point_in_tri(p, tri):
            r_lim = 0.66 * (t - 0.005)
            break
    w = math.radians(0.75)
    verts = [(math.cos(a) * 0.018, math.sin(a) * 0.018, Z_DECK + 0.001),
             (math.cos(a) * r_lim, math.sin(a) * r_lim, Z_DECK + 0.001),
             (math.cos(a + w) * r_lim, math.sin(a + w) * r_lim, Z_DECK + 0.001)]
    mesh_obj("deck_line_%02d" % i, verts, [(0, 1, 2)], M_TRI_EDGE)

# ---------------------------------------------------------------- I 中心小白三角
CORE_R = 0.215
ct = tri_pts(CORE_R)
mesh_obj("core_face", [(p.x, p.y, Z_DECK + 0.016) for p in ct], [(0, 1, 2)], M_CORE)
tri_frame("core_edge", CORE_R + 0.020, 0.020, Z_DECK + 0.013, M_CORE_EDGE)

# ---------------------------------------------------------------- lights
def area_light(name, loc, rot, size, energy, color, shape="RECTANGLE"):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = shape
    ld.size = size
    ld.energy = energy
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = rot
    bpy.context.collection.objects.link(ob)
    return ob


area_light("soft_top", (0.0, 4.5, 10.0), (math.radians(-16), 0, 0), 8.0, 430, (0.85, 0.92, 1.0))
area_light("kicker_l", (-8.0, 2.0, 4.0), (math.radians(62), 0, math.radians(-68)), 3.0, 900, (0.55, 0.78, 1.0))
area_light("kicker_r", (8.0, -1.5, 3.0), (math.radians(70), 0, math.radians(66)), 3.0, 420, (0.6, 0.8, 1.0))
area_light("reflect_b", (0.0, -6.0, 3.0), (math.radians(72), 0, 0), 5.0, 260, (0.5, 0.72, 1.0))
# 外圈局部补光：参考片外圈金属不是死黑，是被灯带余光照出的微弱明暗梯度
for lname, ly, le in (("hz_a", 2.9, 40), ("hz_b", -2.9, 34), ("hz_c", 0.0, 48)):
    ld2 = bpy.data.lights.new(lname, type="POINT")
    ld2.energy = le
    ld2.color = (0.62, 0.78, 1.0)
    ld2.shadow_soft_size = 0.6
    ob2 = bpy.data.objects.new(lname, ld2)
    ob2.location = (0.0 if ly else 2.9, ly, 1.5)
    bpy.context.collection.objects.link(ob2)

pd = bpy.data.lights.new("core_light", type="POINT")
pd.energy = 32
pd.color = (0.78, 0.90, 1.0)
pd.shadow_soft_size = 0.3
ob = bpy.data.objects.new("core_light", pd)
ob.location = (0.0, 0.0, 1.4)
bpy.context.collection.objects.link(ob)

# 顶部柔光：只够把内环三层同心金属的斜切边勾出来（参考片这一段是有结构的，不是黑洞）
area_light("mid_soft", (0.0, 1.2, 6.2), (math.radians(11), 0, 0), 5.2, 165, (0.72, 0.86, 1.0))

# ---------------------------------------------------------------- camera：前段几乎不动，末段猛推（参考片节奏）
cd = bpy.data.cameras.new("Cam")
cd.lens = 35          # 55 太窄：为了装下整个盘就得把相机拉远，透视把外圈压成椭圆
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
cam.rotation_euler = (0.0, 0.0, 0.0)
# 用 TRACK_TO 对准盘心：手动算欧拉角在带 y 偏移时会把装置推出画面（已经踩过）
tgt = bpy.data.objects.new("CamTarget", None)
bpy.context.collection.objects.link(tgt)
tgt.location = (0.0, 0.0, 0.12)
tk = cam.constraints.new("TRACK_TO")
tk.target = tgt
tk.track_axis = "TRACK_NEGATIVE_Z"
tk.up_axis = "UP_Y"
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")
# 俯角必须接近正面。旧参数 z=17.5 / y=-8.5 相当于从上往下 64° 看一个躺平的盘，
# cos 压到 0.44 —— 这就是「一块铁饼」的来源。参考片几乎是正对盘面（约 80°）。
# d≈19、俯角 80°：z = 19·sin80 ≈ 18.7，y = -19·cos80 ≈ -3.30
# 占比：用户对比参考片后指出盘占画面太大。d 11.0 → 13.2（直径从 70% 收到约 52%），
# 给左右两列 HUD 面板让出呼吸位。前 60 帧不推，先让「部件渐显」把戏做完。
CAM_KEYS = [(1, 13.22, -2.33), (60, 13.22, -2.33), (300, 12.70, -2.24),
            (372, 8.20, -1.45), (384, 8.20, -1.45)]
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

bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

# ---------------------------------------------------------------- 入场：部件按层渐显（v35）
# 又推翻了 v34。以前是把所有网格挂到一个空物体下、整体从 9% 缩放到 100%，
# 那样整台机器是「一起变大」，参考片里完全不是这回事。
# D 片逐帧看过（每 0.1 秒一帧）的真实次序：
#   0.2s  画面正中先出现一个很小的白色三角（只有核，别的什么都没有）
#   0.5s  三角变蓝玻璃，周围开始浮出一圈细点阵环
#   0.8s  内圈八段白色刻度环出现，向外拉出放射细线
#   1.2s  外盘的大面积深蓝玻璃出现，HUD 细线才开始探头
# 也就是说：核先立住，然后环一层层由内向外生出来。整体不缩放。
# 这里按五层给每个部件自己的生长窗 —— 每个件都从自身中心长到最终尺寸。
ROOT = bpy.data.objects.new("ReactorRoot", None)
bpy.context.collection.objects.link(ROOT)
for ob in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    ob.parent = ROOT
    ob.matrix_parent_inverse = ROOT.matrix_world.inverted()

LAYERS = [
    # 核自己也要长：参考片开头那颗三角只有屏宽 1~2%，是后来才长到十五个点的。
    # 名字里有几个不带下划线的单件（rim、tick），以前按 "rim_" 匹配不上，
    # 会落到默认分支、从第 1 帧就露出来 —— 那就是画面上那个大细圆圈的来源。
    ("core", ("core", "facet", "deck"), 1, 15, 0.26),
    ("tri", ("tri",), 4, 19, 0.62),
    ("vane", ("vane", "brace", "step"), 7, 21, 0.80),
    ("drum", ("drum", "inner", "beam"), 11, 27, 0.82),
    ("lamp", ("lamp",), 13, 31, 0.84),
    ("outline", ("outer", "rivet", "wall", "tick"), 18, 37, 0.86),
    ("ring", ("ringe", "ring", "wedge"), 24, 49, 0.88),
    ("hull", ("hull", "rim"), 29, 57, 0.90),
]
def layer_of(name):
    for key, pfxs, a, b, s0 in LAYERS:
        if name.startswith(pfxs):
            return a, b, s0
    return 1, 10, 0.6

for ob in [o for o in bpy.context.scene.objects if o.type == 'MESH']:
    a, b, s0 = layer_of(ob.name)
    base = tuple(ob.scale)
    if a > 1:
        ob.hide_render = True
        ob.keyframe_insert(data_path='hide_render', frame=1)
        ob.hide_render = False
        ob.keyframe_insert(data_path='hide_render', frame=a)
    ob.scale = (base[0] * s0, base[1] * s0, base[2] * s0)
    ob.keyframe_insert(data_path='scale', frame=a)
    ob.scale = base
    ob.keyframe_insert(data_path='scale', frame=b)

# 核先白后蓝：参考片第一秒那颗是白热的，蓝玻璃是后来才凝出来的
try:
    m = bpy.data.materials.get('M_CORE')
    if m and m.node_tree:
        for n in m.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED' and 'Emission Strength' in n.inputs:
                # 原来 (1,60) 已经不弱，但整片没辉光（Glare 节点在 5.3 上挂了），
                # 白热在成片里只剩一颗深蓝小三角，开头就是「一片黑」。
                # 强度直接翻倍，并且把颜色在前十几帧钉成纯白，蓝要等玻璃凝出来再上。
                for (f, v) in ((1, 120.0), (6, 95.0), (14, 42.0), (26, 16.0), (384, 9.0)):
                    n.inputs['Emission Strength'].default_value = v
                    n.inputs['Emission Strength'].keyframe_insert(data_path='default_value', frame=f)
            if n.type == 'BSDF_PRINCIPLED' and 'Emission Color' in n.inputs:
                sock = n.inputs['Emission Color']
                for (f, c) in ((1, (1.0, 1.0, 1.0)), (10, (0.94, 0.97, 1.0)),
                               (22, (0.74, 0.88, 1.0)), (46, (0.52, 0.70, 0.94))):
                    sock.default_value = (c[0], c[1], c[2], 1.0)
                    sock.keyframe_insert(data_path='default_value', frame=f)
except Exception as e:
    print('core heat err', e)


print("ENTRANCE OK")
# 入场关键帧必须在这一步之后再存盘：上面那次 save 发生在父级/关键帧之前
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)

# ---------------------------------------------------------------- 辉光合成
# 参考片的灯带不是硬边白条，而是被一圈蓝色光晕包着。EEVEE 的 bloom 在 5.x 已移除，
# 只能用合成器 Glare(FOG_GLOW) 补这一层——这是「氛围」和「铁片」的分界线。
try:
    scene.use_nodes = True
    nt = scene.node_tree
    nt.nodes.clear()
    rl = nt.nodes.new("CompositorNodeRLayers")
    gl = nt.nodes.new("CompositorNodeGlare")
    gl.glare_type = "FOG_GLOW"
    gl.quality = "HIGH"
    gl.threshold = 0.80
    gl.size = 8
    gl.mix = 0.0
    cm = nt.nodes.new("CompositorNodeComposite")
    nt.links.new(rl.outputs["Image"], gl.inputs["Image"])
    nt.links.new(gl.outputs["Image"], cm.inputs["Image"])
    print("GLARE OK")
except Exception as e:
    print("glare err", e)

print("SAVED", OUT_BLEND)























