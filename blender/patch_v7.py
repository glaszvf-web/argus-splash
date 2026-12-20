# -*- coding: utf-8 -*-
"""reactor-tune8 -> reactor-tune9：灯珠化 + 完整 Voronoi 晶体。

输入场景保持不变，所有修改写入 reactor-tune9.blend。
"""
import bpy
import bmesh
import math
import random
from mathutils import Vector

random.seed(2026111923)
OUT = r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune9.blend'


def emission_material(name, color, strength):
    old = bpy.data.materials.get(name)
    if old:
        return old
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1.0)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return mat


def add_power_keys(mat, sector, final_strength):
    em = next(n for n in mat.node_tree.nodes if n.type == 'EMISSION')
    start = 24 + sector * 24
    keys = [(1, 0.0), (start, 0.0), (start + 5, final_strength * 1.25),
            (start + 13, final_strength), (384, final_strength)]
    for frame, value in keys:
        em.inputs['Strength'].default_value = value
        em.inputs['Strength'].keyframe_insert('default_value', frame=frame)


# ------------------------------------------------------------ 灯板 -> 独立灯珠
led_mats = {}
for sector in range(3):
    mat = emission_material('M_LED_CELL_%d' % sector, (0.72, 0.91, 1.0), 4.2)
    # copy() 后重新建立独立关键帧，避免三个扇区同时亮。
    if sector:
        mat = mat.copy()
        mat.name = 'M_LED_CELL_%d' % sector
        mat.animation_data_clear()
        mat.node_tree.animation_data_clear()
    add_power_keys(mat, sector, 4.2)
    led_mats[sector] = mat

bm = bmesh.new()
led_count = 0
lamps = [o for o in bpy.data.objects if o.name.startswith('lamp_glow_') and o.type == 'MESH']
for ob in lamps:
    sector = int(ob.name.split('_')[2])
    # 原灯板只留深蓝金属底，亮纹全部由独立灯珠承担。
    for mat in ob.data.materials:
        if not mat or not mat.use_nodes:
            continue
        for node in mat.node_tree.nodes:
            if node.type == 'BSDF_PRINCIPLED':
                node.inputs['Base Color'].default_value = (0.008, 0.024, 0.050, 1)
                ec = node.inputs.get('Emission Color')
                if ec:
                    ec.default_value = (0.004, 0.020, 0.050, 1)
    for poly in ob.data.polygons:
        if len(poly.vertices) != 4:
            continue
        vs = [ob.matrix_world @ ob.data.vertices[i].co for i in poly.vertices]
        if max(v.z for v in vs) - min(v.z for v in vs) > 0.0001:
            continue
        if sum(v.z for v in vs) / 4 < 0.120:
            continue
        a, b, c, d = vs
        def bilinear(u, v):
            return a * ((1-u)*(1-v)) + b * (u*(1-v)) + c * (u*v) + d * ((1-u)*v)
        # 每块小灯板 3 x 2 灯珠，灯珠间留出真实暗缝。
        for row in range(2):
            for col in range(3):
                uc = (col + 0.5) / 3
                vc = (row + 0.5) / 2
                du, dv = 0.115, 0.28
                coords = [(uc-du, vc-dv), (uc+du, vc-dv),
                          (uc+du, vc+dv), (uc-du, vc+dv)]
                verts = []
                for u, v in coords:
                    p = bilinear(u, v)
                    p.z += 0.0018
                    verts.append(bm.verts.new(p))
                face = bm.faces.new(verts)
                face.material_index = sector
                led_count += 1
mesh = bpy.data.meshes.new('led_cells_mesh')
bm.to_mesh(mesh)
bm.free()
led_ob = bpy.data.objects.new('led_cells_270', mesh)
bpy.context.collection.objects.link(led_ob)
for sector in range(3):
    mesh.materials.append(led_mats[sector])

# ------------------------------------------------------------ Voronoi 晶体
tri = bpy.data.objects['tri_glass']
world = [tri.matrix_world @ v.co for v in tri.data.vertices]
mn = Vector((min(v.x for v in world), min(v.y for v in world), min(v.z for v in world)))
mx = Vector((max(v.x for v in world), max(v.y for v in world), max(v.z for v in world)))
A = Vector((mn.x + 0.010, mx.y - 0.012, mx.z + 0.003))
B = Vector((mx.x - 0.010, mx.y - 0.012, mx.z + 0.003))
C = Vector((0.0, mn.y + 0.012, mx.z + 0.003))
center = (A + B + C) / 3

# 抖动三角网格种子：覆盖完整，又没有随机撒点那种空洞。
seeds = []
N = 5
for i in range(N + 1):
    for j in range(N + 1 - i):
        u = i / N
        v = j / N
        w = 1 - u - v
        p = A*u + B*v + C*w
        p += (center - p) * 0.035
        p.x += random.uniform(-1, 1) * (mx.x-mn.x) * 0.022
        p.y += random.uniform(-1, 1) * (mx.y-mn.y) * 0.022
        seeds.append(p)


def clip_halfplane(poly, normal, limit):
    if not poly:
        return []
    out = []
    for i, p in enumerate(poly):
        q = poly[(i + 1) % len(poly)]
        dp = p.x*normal.x + p.y*normal.y - limit
        dq = q.x*normal.x + q.y*normal.y - limit
        pin, qin = dp <= 1e-8, dq <= 1e-8
        if pin:
            out.append(p)
        if pin != qin:
            den = dp - dq
            t = dp / den if abs(den) > 1e-12 else 0.0
            out.append(p.lerp(q, t))
    return out


cells = []
for p in seeds:
    poly = [A.copy(), B.copy(), C.copy()]
    for q in seeds:
        if p is q:
            continue
        n = Vector((q.x-p.x, q.y-p.y, 0))
        mid = (p + q) * 0.5
        limit = mid.x*n.x + mid.y*n.y
        poly = clip_halfplane(poly, n, limit)
        if len(poly) < 3:
            break
    if len(poly) >= 3:
        cells.append(poly)

for name in ('tri_facets', 'tri_facet_edges'):
    old = bpy.data.objects.get(name)
    if old:
        bpy.data.objects.remove(old, do_unlink=True)

facet_mat = bpy.data.materials.get('M_FACET') or emission_material('M_FACET', (0.2, 0.6, 1.0), 1.4)
edge_mat = bpy.data.materials.get('M_FACET_EDGE') or emission_material('M_FACET_EDGE', (0.45, 0.82, 1.0), 2.1)
for mat, strength in ((facet_mat, 1.4), (edge_mat, 2.1)):
    for node in mat.node_tree.nodes:
        if node.type == 'EMISSION':
            node.inputs['Strength'].default_value = strength

bm = bmesh.new()
try:
    color_layer = bm.loops.layers.color.new('facetv')
except ValueError:
    color_layer = bm.loops.layers.color.get('facetv')
for poly in cells:
    lift = random.uniform(0.0005, 0.0060)
    verts = [bm.verts.new(Vector((p.x, p.y, p.z + lift))) for p in poly]
    face = bm.faces.new(verts)
    g = random.uniform(0.20, 1.05)
    if random.random() < 0.16:
        g *= 1.35
    for loop in face.loops:
        local = random.uniform(0.88, 1.12)
        loop[color_layer] = (g*0.24*local, g*0.66*local, g*1.22*local, 1)
mesh = bpy.data.meshes.new('crystal_voronoi_mesh')
bm.to_mesh(mesh)
bm.free()
facet = bpy.data.objects.new('tri_facets', mesh)
bpy.context.collection.objects.link(facet)
mesh.materials.append(facet_mat)

edge_mesh = mesh.copy()
edge_ob = bpy.data.objects.new('tri_facet_edges', edge_mesh)
bpy.context.collection.objects.link(edge_ob)
edge_mesh.materials.clear()
edge_mesh.materials.append(edge_mat)
for p in edge_mesh.polygons:
    p.material_index = 0
wf = edge_ob.modifiers.new('Crystal hairline', 'WIREFRAME')
wf.thickness = (mx.x - mn.x) * 0.0018
wf.use_replace = True
wf.use_even_offset = True
edge_ob.location.z = 0.0025

# 深蓝底只负责填缝，不能抢晶体的明暗。
for mat in tri.data.materials:
    if not mat or not mat.use_nodes:
        continue
    for node in mat.node_tree.nodes:
        if node.type == 'BSDF_PRINCIPLED':
            node.inputs['Base Color'].default_value = (0.012, 0.045, 0.12, 1)
            ec = node.inputs.get('Emission Color')
            es = node.inputs.get('Emission Strength')
            if ec:
                ec.default_value = (0.012, 0.055, 0.16, 1)
            if es:
                es.default_value = 0.32

# 外圈分块重新压回深暗金属，保留冷蓝边缘而不是整块发灰。
mat = bpy.data.materials.get('M_SEGBLOCK')
if mat and mat.use_nodes:
    for node in mat.node_tree.nodes:
        if node.type == 'BSDF_PRINCIPLED':
            node.inputs['Base Color'].default_value = (0.010, 0.016, 0.026, 1)
            node.inputs['Roughness'].default_value = 0.32
            ec = node.inputs.get('Emission Color')
            es = node.inputs.get('Emission Strength')
            if ec:
                ec.default_value = (0.012, 0.030, 0.060, 1)
            if es:
                es.default_value = 0.45
blocks = bpy.data.objects.get('seg_blocks')
if blocks and not blocks.modifiers.get('Machined bevel'):
    bevel = blocks.modifiers.new('Machined bevel', 'BEVEL')
    bevel.width = 0.006
    bevel.segments = 2

# 点阵保留 tune8 的 96 组双段灯珠，仅收一点辉光，避免与新增灯板糊在一起。
mat = bpy.data.materials.get('M_DOT')
if mat:
    for node in mat.node_tree.nodes:
        if node.type == 'EMISSION':
            node.inputs['Strength'].default_value = 6.2

bpy.context.scene.frame_set(384)
bpy.context.scene.view_settings.exposure = -0.82
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('TUNE9_SAVED lamps=%d led_cells=%d voronoi_cells=%d' % (len(lamps), led_count, len(cells)))
