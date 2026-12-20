# -*- coding: utf-8 -*-
# v4 补丁（2026-11-19 05:0x）：按并排对比再补三处
#
#  1. 三角里的晶体整体提亮（对比图里参考那块是「发光的蓝」，我们是深蓝）
#  2. 三角外补一圈「带缝的分段金属块」—— 参考图那一层我们完全没有，缺了它整个环
#     就没有「机械结构感」，只剩几道光弧
#  3. 两侧的大白弧改成浅蓝（参考图那里是冷蓝，白的是最内层的核心）

import bpy, bmesh, math, random
from mathutils import Vector

random.seed(20261119)

# ---------------------------------------------------------------- 1. 晶体提亮
mf = bpy.data.materials.get('M_FACET')
if mf and mf.use_nodes:
    for n in mf.node_tree.nodes:
        if n.type == 'EMISSION':
            n.inputs['Strength'].default_value = 1.55
me = bpy.data.materials.get('M_FACET_EDGE')
if me and me.use_nodes:
    for n in me.node_tree.nodes:
        if n.type == 'EMISSION':
            n.inputs['Color'].default_value = (0.62, 0.88, 1.0, 1.0)
            n.inputs['Strength'].default_value = 2.6

# ------------------------------------------- 2. 分段金属块（带缝的一圈）
bm = bmesh.new()
NS = 12
r_in, r_out = 0.615, 0.795
z_top = 0.118
span = (math.tau / NS) * 0.84          # 每块占 84%，剩下的缝就是「分段」
STEPS = 5
for i in range(NS):
    a0 = i * math.tau / NS
    a1 = a0 + span
    ring = []
    for k in range(STEPS + 1):
        a = a0 + (a1 - a0) * k / STEPS
        ca, sa = math.cos(a), math.sin(a)
        ring.append((
            bm.verts.new(Vector((ca * r_in, sa * r_in, z_top))),
            bm.verts.new(Vector((ca * r_out, sa * r_out, z_top))),
        ))
    for k in range(STEPS):
        (i0, o0), (i1, o1) = ring[k], ring[k + 1]
        try:
            bm.faces.new((i0, o0, o1, i1))
        except ValueError:
            pass
    # 内侧壁：朝中心那一面，给块一点厚度感（相机正对，只看得到内侧壁）
    for k in range(STEPS):
        (i0, _), (i1, _) = ring[k], ring[k + 1]
        b0 = bm.verts.new(Vector((i0.co.x, i0.co.y, z_top - 0.055)))
        b1 = bm.verts.new(Vector((i1.co.x, i1.co.y, z_top - 0.055)))
        try:
            bm.faces.new((i0, i1, b1, b0))
        except ValueError:
            pass

mesh = bpy.data.meshes.new('seg_block_mesh')
bm.to_mesh(mesh)
bm.free()
blocks = bpy.data.objects.new('seg_blocks', mesh)
bpy.context.collection.objects.link(blocks)

mb = bpy.data.materials.new('M_SEGBLOCK')
mb.use_nodes = True
nt = mb.node_tree
for n in list(nt.nodes):
    nt.nodes.remove(n)
out = nt.nodes.new('ShaderNodeOutputMaterial'); out.location = (400, 0)
bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled'); bsdf.location = (120, 0)
bsdf.inputs['Base Color'].default_value = (0.020, 0.026, 0.036, 1.0)
bsdf.inputs['Metallic'].default_value = 1.0
bsdf.inputs['Roughness'].default_value = 0.40
ec = bsdf.inputs.get('Emission Color')
es = bsdf.inputs.get('Emission Strength')
# 极弱的冷底光：块本身是暗的，靠缝和高光分辨；给一点发光才不会被黑吃掉
if ec: ec.default_value = (0.055, 0.105, 0.190, 1.0)
if es: es.default_value = 0.62
nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
mesh.materials.append(mb)

# ------------------------------------------- 3. 两侧大弧：白 → 冷蓝
n_changed = 0
for m in bpy.data.materials:
    if not m.name.startswith('M_LAMP_anim'):
        continue
    if not m.use_nodes:
        continue
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Base Color'].default_value = (0.55, 0.80, 1.0, 1.0)
            ec = n.inputs.get('Emission Color')
            if ec:
                ec.default_value = (0.48, 0.78, 1.0, 1.0)
            n_changed += 1

print('SEG_BLOCKS %d  LAMP_MATS %d' % (NS, n_changed))
bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune6.blend')
print('SAVED tune6')
