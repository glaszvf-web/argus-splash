# -*- coding: utf-8 -*-
"""
reactor-v21 builder
按参考 B 片（1280x720 / 4.7s）重建方舟反应堆：

层（外→内）：
  1 外圈厚金属 18 段分块（深蓝近黑，深缝）
  2 内圈金属 12 段（略亮，带刻线）
  3 白色短刻度环（约 120 根，方头短线）
  4 白色分段灯带（8 段，最亮环）
  5 内圈细金属环 + 6 根支撑臂
  6 倒三角厚边框（双层：暗框 + 白细线）
  7 三角盘：底层亮蓝 + 36 片碎玻璃（缝隙透亮 = 棱线）
  8 中心小倒三角（白，不烧白）
动画只做：分层通电（同帧）+ 相机连续推近。没有任何旋转。

用法：
  blender -b -P build_reactor_v21.py
产出：blender/reactor-tune21.blend
"""
import bpy
import bmesh
import math
import random
from mathutils import Vector

OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-tune21.blend"

RNG = random.Random(20261120)

# ---------------------------------------------------------------- scene reset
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
scene.view_settings.exposure = 0.16
try:
    scene.eevee.taa_render_samples = 32
except Exception:
    pass

# world：近黑冷色，金属只靠边缘光
world = bpy.data.worlds.new("W_DARK")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.010, 0.022, 0.048, 1.0)
bg.inputs[1].default_value = 0.03


# ---------------------------------------------------------------- materials
def mk(name, base, rough=0.2, metallic=1.0, emis=(0.0, 0.0, 0.0), emis_str=0.0, spec=0.5):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get("Principled BSDF")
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
    m.use_backface_culling = False
    return m


def key_emis(mat, keys):
    """对 Principled 的 Emission Strength 打关键帧；keys=[[frame, value], ...]"""
    bsdf = mat.node_tree.nodes.get("Principled BSDF")
    sock = bsdf.inputs["Emission Strength"]
    for f, v in keys:
        sock.default_value = v
        sock.keyframe_insert(data_path="default_value", frame=f)


M_HULL_DEEP = mk("M_HULL_DEEP", (0.0028, 0.0062, 0.0135), rough=0.12, emis=(0.06, 0.14, 0.30), emis_str=0.01)
M_HULL_MID = mk("M_HULL_MID", (0.0055, 0.0125, 0.0275), rough=0.10, emis=(0.08, 0.18, 0.36), emis_str=0.015)
M_HULL_LIGHT = mk("M_HULL_LIGHT", (0.0095, 0.0215, 0.0455), rough=0.09, emis=(0.10, 0.22, 0.44), emis_str=0.02)
M_RIM_LINE = mk("M_RIM_LINE", (0.02, 0.045, 0.09), rough=0.10, emis=(0.45, 0.72, 1.0), emis_str=0.16)
M_TICK_WHITE = mk("M_TICK_WHITE", (0.55, 0.72, 0.9), rough=0.35, metallic=0.0,
                  emis=(0.82, 0.91, 1.0), emis_str=0.0)
M_BAND_WHITE = mk("M_BAND_WHITE", (0.75, 0.85, 1.0), rough=0.3, metallic=0.0,
                  emis=(0.90, 0.96, 1.0), emis_str=0.0)
M_TRI_DECK = mk("M_TRI_DECK", (0.010, 0.030, 0.070), rough=0.35, emis=(0.10, 0.34, 0.72), emis_str=0.0)
M_FACET = mk("M_FACET", (0.014, 0.040, 0.085), rough=0.28, emis=(0.10, 0.30, 0.66), emis_str=0.0)
M_FACET_B = mk("M_FACET_B", (0.020, 0.055, 0.115), rough=0.22, emis=(0.14, 0.40, 0.86), emis_str=0.0)
M_FACET_C = mk("M_FACET_C", (0.008, 0.024, 0.055), rough=0.34, emis=(0.08, 0.24, 0.52), emis_str=0.0)
M_TRI_EDGE = mk("M_TRI_EDGE", (0.45, 0.62, 0.85), rough=0.3, metallic=0.0,
                emis=(0.72, 0.86, 1.0), emis_str=0.0)
M_CORE = mk("M_CORE", (0.9, 0.95, 1.0), rough=0.4, metallic=0.0,
            emis=(0.93, 0.97, 1.0), emis_str=0.0)
M_CORE_EDGE = mk("M_CORE_EDGE", (0.6, 0.78, 1.0), rough=0.35, metallic=0.0,
                 emis=(0.80, 0.92, 1.0), emis_str=0.0)
M_SUPPORT = mk("M_SUPPORT", (0.016, 0.036, 0.074), rough=0.28, emis=(0.10, 0.20, 0.40), emis_str=0.02)

# 发光关键帧：全部同一帧点亮，杜绝“沿环移动”
key_emis(M_CORE, [[1, 0.02], [22, 0.9], [58, 3.4], [120, 4.2], [384, 4.6]])
key_emis(M_CORE_EDGE, [[1, 0.0], [18, 0.6], [54, 2.4], [384, 2.6]])
key_emis(M_TRI_DECK, [[1, 0.0], [30, 0.10], [80, 0.30], [384, 0.34]])
key_emis(M_FACET, [[1, 0.0], [36, 0.05], [96, 0.55], [384, 0.62]])
key_emis(M_FACET_B, [[1, 0.0], [40, 0.06], [100, 0.75], [384, 0.82]])
key_emis(M_FACET_C, [[1, 0.0], [34, 0.02], [92, 0.22], [384, 0.26]])
key_emis(M_TRI_EDGE, [[1, 0.0], [44, 0.25], [88, 1.35], [384, 1.45]])
key_emis(M_BAND_WHITE, [[1, 0.0], [112, 0.03], [150, 7.2], [384, 7.6]])
key_emis(M_TICK_WHITE, [[1, 0.0], [188, 0.02], [226, 4.2], [384, 4.5]])
key_emis(M_RIM_LINE, [[1, 0.02], [250, 0.10], [330, 0.34], [384, 0.36]])
key_emis(M_HULL_DEEP, [[1, 0.01], [260, 0.04], [384, 0.06]])
key_emis(M_HULL_MID, [[1, 0.02], [260, 0.06], [384, 0.09]])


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


def seg_ring(name, r_in, r_out, count, gap_deg, z, mat, rot_deg=0.0, arc_steps=5):
    """沿圆周均分 count 段环带，每段两侧留 gap_deg 缝隙"""
    verts, faces = [], []
    step = 360.0 / count
    for s in range(count):
        a0 = math.radians(rot_deg + s * step + gap_deg / 2.0)
        a1 = math.radians(rot_deg + (s + 1) * step - gap_deg / 2.0)
        base = len(verts)
        for i in range(arc_steps + 1):
            t = i / arc_steps
            a = a0 + (a1 - a0) * t
            verts.append((math.cos(a) * r_in, math.sin(a) * r_in, z))
            verts.append((math.cos(a) * r_out, math.sin(a) * r_out, z))
        for i in range(arc_steps):
            k = base + i * 2
            faces.append((k, k + 1, k + 3, k + 2))
    return mesh_obj(name, verts, faces, mat)


def radial_ticks(name, r_in, r_out, count, tick_w_deg, z, mat, rot_deg=0.0):
    """一圈短刻度条（方头），tick_w_deg 是每根的角度宽度"""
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


def tri_pts(R, apex_down=True):
    """倒三角（顶点朝下）：A 下顶点, B 右上, C 左上"""
    if apex_down:
        return [Vector((0.0, -R, 0.0)),
                Vector((R * math.cos(math.radians(30)), R * 0.5, 0.0)),
                Vector((-R * math.cos(math.radians(30)), R * 0.5, 0.0))]
    return [Vector((0.0, R, 0.0)),
            Vector((R * math.cos(math.radians(-30)), -R * 0.5, 0.0)),
            Vector((-R * math.cos(math.radians(-30)), -R * 0.5, 0.0))]


def tri_frame(name, R_out, width, z, mat, apex_down=True):
    """三角环框：外三角与内三角之间的环带"""
    a = tri_pts(R_out, apex_down)
    b = tri_pts(R_out - width, apex_down)
    verts = [tuple(p) for p in a] + [tuple(p) for p in b]
    zverts = [(x, y, z) for (x, y, _) in verts]
    verts = zverts
    faces = [(0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    return mesh_obj(name, verts, faces, mat)


def point_in_tri(p, tri):
    """重心坐标判断点是否在三角形内"""
    a, b, c = tri
    v0 = b - a
    v1 = c - a
    v2 = p - a
    dot00 = v0.dot(v0)
    dot01 = v0.dot(v1)
    dot02 = v0.dot(v2)
    dot11 = v1.dot(v1)
    dot12 = v1.dot(v2)
    den = dot00 * dot11 - dot01 * dot01
    if abs(den) < 1e-9:
        return False
    u = (dot11 * dot02 - dot01 * dot12) / den
    v = (dot00 * dot12 - dot01 * dot02) / den
    return (u >= 0) and (v >= 0) and (u + v <= 1)


def clamp_to_tri(p, tri, shrink=0.985):
    """把三角形外的点沿重心方向拉回边界内（二分）"""
    cen = (tri[0] + tri[1] + tri[2]) / 3.0
    if point_in_tri(p, tri):
        return p
    lo, hi = 0.0, 1.0
    q = p.lerp(cen, hi)
    for _ in range(24):
        mid = (lo + hi) * 0.5
        qm = p.lerp(cen, mid)
        if point_in_tri(qm, tri):
            hi = mid
            q = qm
        else:
            lo = mid
    q = p.lerp(cen, hi)
    # 再往内收一点，避免共用边界
    return q.lerp(cen, 1.0 - shrink) if False else q.lerp(cen, 0.004)


# ---------------------------------------------------------------- 1 外圈厚金属 18 段
seg_ring("hull_outer", 1.02, 1.34, 18, 1.6, 0.0, M_HULL_DEEP)
# 厚度侧面（沿 z 挤出的一圈窄带，制造立体块感）
seg_ring("hull_outer_edge", 1.315, 1.34, 18, 1.6, 0.018, M_HULL_MID)

# ---------------------------------------------------------------- 2 内圈金属 12 段
seg_ring("hull_inner", 0.795, 1.005, 12, 2.2, 0.012, M_HULL_MID, rot_deg=15.0)
# 每段的细刻线（3 条）
for i in range(12):
    a = math.radians(i * 30 + 15)
    for k in (-1, 0, 1):
        da = math.radians(k * 4.0)
        a0, a1 = a + da, a + da + math.radians(0.7)
        verts = [
            (math.cos(a0) * 0.82, math.sin(a0) * 0.82, 0.02),
            (math.cos(a1) * 0.82, math.sin(a1) * 0.82, 0.02),
            (math.cos(a1) * 0.985, math.sin(a1) * 0.985, 0.02),
            (math.cos(a0) * 0.985, math.sin(a0) * 0.985, 0.02),
        ]
        mesh_obj("hull_groove_%d_%d" % (i, k + 1), verts, [(0, 1, 2, 3)], M_HULL_LIGHT)

# 内外两条细亮线（金属边缘反光）
seg_ring("rim_line_out", 1.002, 1.014, 1, 0.0, 0.026, M_RIM_LINE, arc_steps=64)
seg_ring("rim_line_in", 0.786, 0.797, 1, 0.0, 0.026, M_RIM_LINE, arc_steps=64)

# ---------------------------------------------------------------- 3 白色短刻度环
radial_ticks("tick_ring", 0.955, 0.995, 120, 1.15, 0.028, M_TICK_WHITE)

# ---------------------------------------------------------------- 4 白色分段灯带 8 段
seg_ring("band_8", 0.845, 0.935, 8, 9.0, 0.030, M_BAND_WHITE, rot_deg=22.5)
# 灯带的金属托座（比灯带略大，暗）
seg_ring("band_seat", 0.832, 0.950, 8, 7.4, 0.018, M_HULL_MID, rot_deg=22.5)

# ---------------------------------------------------------------- 5 内圈细金属环 + 支撑臂
seg_ring("core_ring", 0.640, 0.700, 1, 0.0, 0.02, M_HULL_LIGHT, arc_steps=72)
# 6 根支撑臂：从 core_ring(0.67) 连到三角框
for i in range(6):
    a = math.radians(i * 60 + 30)
    w = math.radians(1.6)
    verts = [
        (math.cos(a - w) * 0.66, math.sin(a - w) * 0.66, 0.018),
        (math.cos(a - w) * 0.82, math.sin(a - w) * 0.82, 0.018),
        (math.cos(a + w) * 0.82, math.sin(a + w) * 0.82, 0.018),
        (math.cos(a + w) * 0.66, math.sin(a + w) * 0.66, 0.018),
    ]
    mesh_obj("support_%d" % i, verts, [(0, 1, 2, 3)], M_SUPPORT)

# ---------------------------------------------------------------- 6 倒三角厚框
tri_frame("tri_frame_dark", 0.760, 0.062, 0.026, M_HULL_MID)
tri_frame("tri_edge_white", 0.700, 0.011, 0.030, M_TRI_EDGE)

# ---------------------------------------------------------------- 7 三角盘 + 碎玻璃
TRI_R = 0.688
tri = tri_pts(TRI_R - 0.012, True)
deck_verts = [(p.x, p.y, 0.020) for p in tri]
mesh_obj("tri_deck", deck_verts, [(0, 1, 2)], M_TRI_DECK)

# 36 片碎玻璃：3 环 × 12 扇区，极点抖动 + 边界拉回
frag_index = 0
RINGS = [(0.0, 0.155), (0.155, 0.395), (0.395, 0.676)]
for ri, (r0, r1) in enumerate(RINGS):
    n = 12
    for si in range(n):
        a0 = math.radians(si * 360.0 / n + (7.0 if ri else 0.0))
        a1 = math.radians((si + 1) * 360.0 / n + (7.0 if ri else 0.0))
        gap = math.radians(0.9)
        pts = []
        for rr, aa in ((r0, a0 + gap), (r0, a1 - gap), (r1, a1 - gap), (r1, a0 + gap)):
            x = math.cos(aa) * rr
            y = math.sin(aa) * rr
            if ri > 0:
                x += RNG.uniform(-0.012, 0.012)
                y += RNG.uniform(-0.012, 0.012)
            p = Vector((x, y, 0.0))
            p = clamp_to_tri(p, tri)
            pts.append((p.x, p.y, 0.0235))
        # 中心小三角扇区退化为三角形
        faces = [(0, 1, 2, 3)] if ri > 0 else [(0, 1, 2)]
        mat = (M_FACET, M_FACET_B, M_FACET_C)[(si + ri) % 3]
        mesh_obj("facet_%02d" % frag_index, pts, faces, mat)
        frag_index += 1

# 三角盘内部放射棱线（从中心到三角各边中点，细亮线）
for i in range(12):
    a = math.radians(i * 30)
    r_end = 0.66
    a0 = a
    x1, y1 = math.cos(a0) * 0.02, math.sin(a0) * 0.02
    # 沿角度找到三角边界
    ray_hit = None
    for t in [x / 100.0 for x in range(1, 101)]:
        p = Vector((math.cos(a0) * r_end * t, math.sin(a0) * r_end * t, 0))
        if not point_in_tri(p, tri):
            ray_hit = t * r_end
            break
    r_lim = ray_hit if ray_hit else 0.60
    w = math.radians(0.5)
    verts = [
        (x1, y1, 0.0215),
        (math.cos(a0) * r_lim, math.sin(a0) * r_lim, 0.0215),
        (math.cos(a0 + w) * r_lim, math.sin(a0 + w) * r_lim, 0.0215),
    ]
    mesh_obj("deck_line_%02d" % i, verts, [(0, 1, 2)], M_TRI_EDGE)

# ---------------------------------------------------------------- 8 中心小白三角
CORE_R = 0.190
core_tri = tri_pts(CORE_R, True)
mesh_obj("core_face", [(p.x, p.y, 0.045) for p in core_tri], [(0, 1, 2)], M_CORE)
# 外一圈亮边
tri_frame("core_edge", CORE_R + 0.016, 0.016, 0.043, M_CORE_EDGE)

# ---------------------------------------------------------------- 灯光
def area_light(name, loc, rot, size, energy, color=(1.0, 1.0, 1.0), shape="RECTANGLE"):
    ld = bpy.data.lights.new(name, type="AREA")
    ld.shape = shape
    ld.size = size if shape == "RECTANGLE" else size
    ld.energy = energy
    ld.color = color
    ob = bpy.data.objects.new(name, ld)
    ob.location = loc
    ob.rotation_euler = rot
    bpy.context.collection.objects.link(ob)
    return ob


# 顶部柔光：压金属受光面，不照背景
area_light("soft_top", (0.0, 0.6, 3.6), (math.radians(-20), 0, 0), 6.0, 260, (0.85, 0.92, 1.0))
# 侧向边缘光（从左侧打，制造金属硬边）
area_light("kicker", (-2.6, 0.5, 1.4), (math.radians(60), 0, math.radians(-70)), 2.2, 150, (0.55, 0.78, 1.0))
# 反光补光
area_light("reflect", (2.4, -1.2, 1.0), (math.radians(70), 0, math.radians(70)), 2.0, 70, (0.6, 0.8, 1.0))
# 核心点光：只照亮核心周边
pd = bpy.data.lights.new("core_light", type="POINT")
pd.energy = 60
pd.color = (0.75, 0.88, 1.0)
pd.shadow_soft_size = 0.12
ob = bpy.data.objects.new("core_light", pd)
ob.location = (0.0, 0.0, 0.55)
bpy.context.collection.objects.link(ob)

# ---------------------------------------------------------------- 相机：纯推近
cd = bpy.data.cameras.new("Cam")
cd.lens = 55
cam = bpy.data.objects.new("Cam", cd)
bpy.context.collection.objects.link(cam)
scene.camera = cam
cam.location = (0.0, -0.98, 6.4)
cam.rotation_euler = (math.radians(9.0), 0.0, 0.0)
cam.animation_data_create()
cam.animation_data.action = bpy.data.actions.new("CamAction")
cam.location = (0.0, -0.98, 6.4)
cam.keyframe_insert(data_path="location", frame=1, index=2)
cam.location = (0.0, -0.98, 3.72)
cam.keyframe_insert(data_path="location", frame=384, index=2)
# 缓入缓出
for fc in cam.animation_data.action.layers[0].strips[0].channelbags[0].fcurves:
    for kp in fc.keyframe_points:
        kp.interpolation = "BEZIER"
        kp.easing = "EASE_IN_OUT"

# ---------------------------------------------------------------- save
bpy.ops.wm.save_as_mainfile(filepath=OUT_BLEND)
print("SAVED", OUT_BLEND)
