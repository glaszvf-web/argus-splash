# -*- coding: utf-8 -*-
# 反应堆 v3：按目标图逐项补「晶体亮边 / 细亮框 / 双段灯珠 / 分段金属」
#
# 为什么要重做（2026-11-19 04:0x）：
#   漂泊者并排对比后判定「还是雏形」。逐项对照目标图，差距是：
#     1. 目标图每块晶体都有**亮边**（像切了一刀、切口味发亮）；
#        我们只有明暗差，看着是色块不是晶体。
#     2. 三角外框目标图是**细亮线**；我们上一轮压成了深色粗框（方向错了）。
#     3. 点阵目标图每颗是「两小段」的小灯，中间留缝；我们是实心方块，连成白线。
#
# 做法：
#   - 晶体面片另存一份，加 Wireframe modifier 出亮边（发光材质 M_FACET_EDGE）
#   - tri_frame 从深色改回「细 + 亮」（发光冷青）
#   - 点阵每颗拆成上下两小段，段间留缝
#   - 相机再拉远一档，占比从 74% 收到 ~63%

import bpy, bmesh, math, random
from mathutils import Vector

random.seed(20261119)

def world_bbox(ob):
    vs = [ob.matrix_world @ v.co for v in ob.data.vertices]
    return (Vector((min(v.x for v in vs), min(v.y for v in vs), min(v.z for v in vs))),
            Vector((max(v.x for v in vs), max(v.y for v in vs), max(v.z for v in vs))))

tri = bpy.data.objects['tri_glass']
mn, mx = world_bbox(tri)
w = mx.x - mn.x
h = mx.y - mn.y
z0 = mx.z

A = Vector((mn.x, mx.y, z0))
B = Vector((mx.x, mx.y, z0))
C = Vector((0.0, mn.y, z0))

def sample_tri():
    r1 = random.random(); r2 = random.random()
    if r1 + r2 > 1.0:
        r1, r2 = 1.0 - r1, 1.0 - r2
    return A * r1 + B * r2 + C * (1.0 - r1 - r2)

def _sign(p1, p2, p3):
    return (p1.x - p3.x) * (p2.y - p3.y) - (p2.x - p3.x) * (p1.y - p3.y)

def in_tri(pt):
    """倒三角内部判定。上一版用的是「顶点 y 超界就钳回边线」，
    结果上排面片的顶点全被压在 mx.y-0.002 上、退化成细条 —— 三角上半看起来是空的。
    改成严格判定 + 重试：越界就整片丢掉重来，不许把顶点拽回去。"""
    d1 = _sign(pt, A, B); d2 = _sign(pt, B, C); d3 = _sign(pt, C, A)
    neg = d1 < 0 or d2 < 0 or d3 < 0
    pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (neg and pos)

# ------------------------------------------------ 晶体面片（面 + 亮边）
bm = bmesh.new()
col = bm.loops.layers.color.new('facetv')
NF = 34
placed = 0
tries = 0
while placed < NF and tries < NF * 60:
    tries += 1
    p = sample_tri()
    rad = random.uniform(0.12, 0.22) * w * 0.5
    n = random.choice([3, 4, 4, 5])
    ang0 = random.random() * math.tau
    # 面片必须全部落在玻璃表面**之上**（tri_glass 的 zmax 就是基准）。
    # 上一版 zlift 是 -0.005~+0.006，一半面片跑到玻璃下面被挡 —— 看着就是「三角里漆黑一片」。
    zlift = random.uniform(0.0015, 0.0080)
    pts = []
    ok = True
    for i in range(n):
        a = ang0 + i * math.tau / n + random.uniform(-0.22, 0.22)
        r = rad * random.uniform(0.70, 1.30)
        pt = Vector((p.x + math.cos(a) * r, p.y + math.sin(a) * r, p.z + zlift))
        if not in_tri(pt):
            ok = False
            break
        pts.append(pt)
    if not ok:
        continue
    try:
        verts = [bm.verts.new(pt) for pt in pts]
        f = bm.faces.new(verts)
    except ValueError:
        continue
    g = random.uniform(0.22, 0.95)
    c = (g * 0.48, g * 0.86, g * 1.40, 1.0)
    for lp in f.loops:
        lp[col] = c
    placed += 1

me = bpy.data.meshes.new('facet_mesh')
bm.to_mesh(me)
bm.free()
facet = bpy.data.objects.new('tri_facets', me)
bpy.context.collection.objects.link(facet)

mfac = bpy.data.materials.new('M_FACET')
mfac.use_nodes = True
nt = mfac.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (420, 0)
emi = nt.nodes.new('ShaderNodeEmission'); emi.location = (180, 0)
vc = nt.nodes.new('ShaderNodeVertexColor'); vc.location = (-120, 0)
vc.layer_name = 'facetv'
nt.links.new(vc.outputs['Color'], emi.inputs['Color'])
emi.inputs['Strength'].default_value = 1.0
nt.links.new(emi.outputs['Emission'], out.inputs['Surface'])
me.materials.append(mfac)

# 亮边：同一个网格复制一份，加 Wireframe modifier，用发光材质。
# 这是「晶体感」的核心 —— 目标图上认得出的不是面片的色块，是每一刀的切口。
edge_me = me.copy()
edge_ob = bpy.data.objects.new('tri_facet_edges', edge_me)
bpy.context.collection.objects.link(edge_ob)
wf = edge_ob.modifiers.new('WF', 'WIREFRAME')
# 0.0042 太粗：亮边比面片还宽，等于把晶体盖住了。目标图上那些切口是发丝级的亮线。
wf.thickness = w * 0.0026
wf.use_replace = True
wf.use_even_offset = True
# 亮边要略高于面片，否则会被面片挡（EEVEE 下 z-fighting），但也别太高，太高就从侧面看出浮空
edge_ob.location.z = 0.0032

medge = bpy.data.materials.new('M_FACET_EDGE')
medge.use_nodes = True
nt3 = medge.node_tree
for n in list(nt3.nodes):
    nt3.nodes.remove(n)
out3 = nt3.nodes.new('ShaderNodeOutputMaterial'); out3.location = (420, 0)
emi3 = nt3.nodes.new('ShaderNodeEmission'); emi3.location = (180, 0)
emi3.inputs['Color'].default_value = (0.55, 0.85, 1.0, 1.0)
emi3.inputs['Strength'].default_value = 2.2
nt3.links.new(emi3.outputs['Emission'], out3.inputs['Surface'])
edge_me.materials.append(medge)

# ------------------------------------------------ 双段灯珠
bm2 = bmesh.new()
col2 = bm2.loops.layers.color.new('dotv')
ND = 104
ring_r = max(w, h) * 0.5 * 1.18
dw, dh = w * 0.015, w * 0.019      # 每段的宽高（细长条）
gap = w * 0.010                     # 两段之间的缝
for i in range(ND):
    a = i * math.tau / ND - math.pi / 2
    cx = math.cos(a) * ring_r
    cy = math.sin(a) * ring_r
    ca, sa = math.cos(a), math.sin(a)
    for seg in (-1, 1):
        off = seg * (dh * 0.5 + gap * 0.5)
        quad = [(-dw / 2, -dh / 2), (dw / 2, -dh / 2), (dw / 2, dh / 2), (-dw / 2, dh / 2)]
        vs = []
        for (lx, ly) in quad:
            x = cx + lx * sa + (ly + off) * ca
            y = cy - lx * ca + (ly + off) * sa
            vs.append(bm2.verts.new(Vector((x, y, z0 + 0.019))))
        try:
            f = bm2.faces.new(vs)
        except ValueError:
            continue
        g = random.uniform(0.72, 1.0)
        for lp in f.loops:
            lp[col2] = (g, g, g, 1.0)

me2 = bpy.data.meshes.new('dot_mesh')
bm2.to_mesh(me2)
bm2.free()
dots = bpy.data.objects.new('tri_dots', me2)
bpy.context.collection.objects.link(dots)

mdot = bpy.data.materials.new('M_DOT')
mdot.use_nodes = True
nt2 = mdot.node_tree
for n in list(nt2.nodes):
    nt2.nodes.remove(n)
out2 = nt2.nodes.new('ShaderNodeOutputMaterial'); out2.location = (420, 0)
emi2 = nt2.nodes.new('ShaderNodeEmission'); emi2.location = (180, 0)
vc2 = nt2.nodes.new('ShaderNodeVertexColor'); vc2.location = (-120, 0)
vc2.layer_name = 'dotv'
bright = nt2.nodes.new('ShaderNodeMixRGB'); bright.location = (0, 120)
bright.blend_type = 'MULTIPLY'
bright.inputs['Fac'].default_value = 1.0
bright.inputs['Color1'].default_value = (0.88, 0.97, 1.0, 1.0)
nt2.links.new(vc2.outputs['Color'], bright.inputs['Color2'])
nt2.links.new(bright.outputs['Color'], emi2.inputs['Color'])
emi2.inputs['Strength'].default_value = 6.0
nt2.links.new(emi2.outputs['Emission'], out2.inputs['Surface'])
me2.materials.append(mdot)

# ------------------------------------------------ 三角框：换成「细亮线」
# 目标图三角外面那圈是发光的细线。原来那个 tri_frame 几何本来就粗，
# 靠材质改不细 —— 直接藏掉，改用 tri_edgeline（本来就在三角内沿的一圈细线）
# 提亮成白色，这才是「细框」。
old_frame = bpy.data.objects.get('tri_frame')
if old_frame:
    old_frame.hide_render = True
    old_frame.hide_viewport = True

mline = bpy.data.materials.new('M_TRI_EDGE')
mline.use_nodes = True
nt4 = mline.node_tree
for n in list(nt4.nodes):
    nt4.nodes.remove(n)
out4 = nt4.nodes.new('ShaderNodeOutputMaterial'); out4.location = (420, 0)
emi4 = nt4.nodes.new('ShaderNodeEmission'); emi4.location = (180, 0)
emi4.inputs['Color'].default_value = (0.62, 0.86, 1.0, 1.0)
emi4.inputs['Strength'].default_value = 1.35
nt4.links.new(emi4.outputs['Emission'], out4.inputs['Surface'])

edgeline = bpy.data.objects.get('tri_edgeline')
if edgeline:
    edgeline.data.materials.clear()
    edgeline.data.materials.append(mline)

# ------------------------------------------------ 相机再拉远一档
# 目标图反应堆占画面约 62%，我们 74%。推镜终点从 4.00 抬到 4.55。
cam = bpy.data.objects.get('Cam')
ad = cam.animation_data
act = ad.action
fcs = []
try:
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                fcs.extend(list(cb.fcurves))
except Exception:
    fcs = list(act.fcurves)
NEW = {384: 4.55, 340: 5.05}
for fc in fcs:
    if fc.data_path == 'location' and fc.array_index == 2:
        for k in fc.keyframe_points:
            f = int(round(k.co[0]))
            if f in NEW:
                d = NEW[f] - k.co[1]
                k.co[1] = NEW[f]
                k.handle_left[1] += d
                k.handle_right[1] += d
        fc.update()

# 玻璃底色略降：它是面片之间的「缝」，亮度不能盖过面片本身
mgl = bpy.data.materials.get('M_CRYSTAL_anim')
if mgl and mgl.use_nodes:
    for n in mgl.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            ec = n.inputs.get('Emission Color')
            es = n.inputs.get('Emission Strength')
            if ec: ec.default_value = (0.026, 0.078, 0.185, 1.0)
            if es: es.default_value = 0.45

# ------------------------------------------------ 辉光：让三角区浮出来
# 目标图整块反应堆是「包在一层柔和光晕里」的，我们这边硬边太利、周围漆黑。
# 阈值从 1.05 降到 0.86，强度提到 0.56 —— 只把三角与点阵那圈晕开，不让整屏发灰。
try:
    sc = bpy.context.scene
    ng = getattr(sc, 'compositing_node_group', None)
    if ng:
        for n in ng.nodes:
            if n.type == 'GLARE':
                for key, val in (('Threshold', 0.86), ('Strength', 0.56), ('Size', 0.58)):
                    s = n.inputs.get(key)
                    if s is not None:
                        try: s.default_value = val
                        except Exception: pass
except Exception as e:
    print('GLARE_ERR', e)

print('FACETS %d + edges  DOTS %d x2  ring_r=%.4f' % (placed, ND, ring_r))
bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune5.blend')
print('SAVED tune5')
