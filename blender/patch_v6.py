# -*- coding: utf-8 -*-
# v6（2026-11-19 晚）：反应堆最后一公里
#
# 对比 rx17 与目标图，还差两处：
#   1. 三角里的晶体「碎」—— 目标图是十几块大面片铺满，我们有 34 块小片
#   2. 点阵还不够「一颗一颗」—— 强度与颗粒尺寸都要再上一档
# 另外顺手把外圈 144 个方块刻度压成细线（目标图那里是极细的白线）。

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
    d1 = _sign(pt, A, B); d2 = _sign(pt, B, C); d3 = _sign(pt, C, A)
    neg = d1 < 0 or d2 < 0 or d3 < 0
    pos = d1 > 0 or d2 > 0 or d3 > 0
    return not (neg and pos)

CENT = (A + B + C) / 3.0

def clamp_to_tri(pt):
    """越界顶点沿「指向重心」的方向二分收缩到边界上。
    直接丢弃越界面片会让三角里只剩七八块；目标图那些面片本来就贴着三角边走，
    所以「拉回来」比「丢掉」更接近参考。"""
    if in_tri(pt):
        return pt
    lo, hi = 0.0, 1.0
    for _ in range(14):
        mid = (lo + hi) * 0.5
        if in_tri(pt.lerp(CENT, mid)):
            hi = mid
        else:
            lo = mid
    return pt.lerp(CENT, hi)

# ------------------------------------------------ 重建晶体：少而大
for name in ('tri_facets', 'tri_facet_edges'):
    ob = bpy.data.objects.get(name)
    if ob:
        me_old = ob.data
        bpy.data.objects.remove(ob, do_unlink=True)
        if me_old.users == 0:
            bpy.data.meshes.remove(me_old)

bm = bmesh.new()
col = bm.loops.layers.color.new('facetv')
# 随机撒点铺不满：面片一大，越界的就被丢，三角上半会空一块。
# 改成「抖动网格」——先按网格铺满，再给每个点加抖动，覆盖率才接近 100%。
placed = 0
step = w * 0.155
yy = mn.y
while yy <= mx.y + step:
    xx = mn.x
    while xx <= mx.x + step:
        px = xx + random.uniform(-step * 0.32, step * 0.32)
        py = yy + random.uniform(-step * 0.32, step * 0.32)
        p = Vector((px, py, z0))
        if not in_tri(p):
            xx += step
            continue
        rad = step * random.uniform(0.62, 0.95)
        n = random.choice([3, 4, 5])
        ang0 = random.random() * math.tau
        zlift = random.uniform(0.0015, 0.0075)
        pts = []
        for i in range(n):
            a = ang0 + i * math.tau / n + random.uniform(-0.20, 0.20)
            r = rad * random.uniform(0.74, 1.26)
            pt = Vector((p.x + math.cos(a) * r, p.y + math.sin(a) * r, p.z + zlift))
            pts.append(clamp_to_tri(pt))
        if True:
            try:
                verts = [bm.verts.new(pt) for pt in pts]
                f = bm.faces.new(verts)
                g = random.uniform(0.24, 0.98)
                c = (g * 0.46, g * 0.86, g * 1.42, 1.0)
                for lp in f.loops:
                    lp[col] = c
                placed += 1
            except ValueError:
                pass
        xx += step
    yy += step

me = bpy.data.meshes.new('facet_mesh')
bm.to_mesh(me)
bm.free()
facet = bpy.data.objects.new('tri_facets', me)
bpy.context.collection.objects.link(facet)
mfac = bpy.data.materials.get('M_FACET')
if mfac:
    me.materials.append(mfac)

edge_me = me.copy()
edge_ob = bpy.data.objects.new('tri_facet_edges', edge_me)
bpy.context.collection.objects.link(edge_ob)
wf = edge_ob.modifiers.new('WF', 'WIREFRAME')
wf.thickness = w * 0.0028
wf.use_replace = True
wf.use_even_offset = True
edge_ob.location.z = 0.0034
medge = bpy.data.materials.get('M_FACET_EDGE')
if medge:
    edge_me.materials.append(medge)

# ------------------------------------------------ 点阵：加大加亮
dots_old = bpy.data.objects.get('tri_dots')
if dots_old:
    md = dots_old.data
    bpy.data.objects.remove(dots_old, do_unlink=True)
    if md.users == 0:
        bpy.data.meshes.remove(md)

bm2 = bmesh.new()
col2 = bm2.loops.layers.color.new('dotv')
ND = 96
ring_r = max(w, mx.y - mn.y) * 0.5 * 1.18
dw, dh = w * 0.019, w * 0.024
gap = w * 0.011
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
            vs.append(bm2.verts.new(Vector((x, y, z0 + 0.020))))
        try:
            f = bm2.faces.new(vs)
        except ValueError:
            continue
        g = random.uniform(0.80, 1.0)
        for lp in f.loops:
            lp[col2] = (g, g, g, 1.0)

me2 = bpy.data.meshes.new('dot_mesh')
bm2.to_mesh(me2)
bm2.free()
dots = bpy.data.objects.new('tri_dots', me2)
bpy.context.collection.objects.link(dots)
mdot = bpy.data.materials.get('M_DOT')
if mdot:
    me2.materials.append(mdot)
    for n in mdot.node_tree.nodes:
        if n.type == 'EMISSION':
            n.inputs['Strength'].default_value = 8.6

# ------------------------------------------------ 外圈刻度：方块 → 细线
# tk_* 是外圈那 144 个方块刻度，目标图那里是极细的白线。
# 逐个改几何代价大，直接改对象缩放：沿切向压到 22%，视觉上就是一条细线。
tick_cnt = 0
for ob in bpy.data.objects:
    if ob.name.startswith('tk_'):
        ob.scale.x *= 0.22
        tick_cnt += 1

print('FACETS %d  DOTS %d x2  TICKS %d' % (placed, ND, tick_cnt))
bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune8.blend')
print('SAVED tune8')
