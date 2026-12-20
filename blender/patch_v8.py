# -*- coding: utf-8 -*-
"""tune9 -> tune10：反应堆“机械血统”补丁。

重点：核心不再纯白过曝；外圈分块获得独立暗金属色、螺栓、刻线和编号。
输入 tune9 保持不变，输出 reactor-tune10.blend。
"""
import bpy
import bmesh
import math
from mathutils import Vector

TAU = math.tau
OUT = r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune10.blend'

# ------------------------------------------------------------ 材质
def principled_material(name, base, metallic, roughness, emission, strength):
    m = bpy.data.materials.get(name)
    if not m:
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
        bs.inputs['Base Color'].default_value = (*base, 1)
        bs.inputs['Metallic'].default_value = metallic
        bs.inputs['Roughness'].default_value = roughness
        ec = bs.inputs.get('Emission Color')
        es = bs.inputs.get('Emission Strength')
        if ec: ec.default_value = (*emission, 1)
        if es: es.default_value = strength
        nt.links.new(bs.outputs['BSDF'], out.inputs['Surface'])
    return m

# 中心：保留白芯，但把发光压回“芯片”而不是“白色板子”。
core = bpy.data.materials.get('M_CORE')
if core and core.use_nodes:
    for n in core.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Base Color'].default_value = (0.22, 0.48, 0.82, 1)
            ec = n.inputs.get('Emission Color')
            es = n.inputs.get('Emission Strength')
            if ec: ec.default_value = (0.48, 0.78, 1.0, 1)
            if es: es.default_value = 6.8

# 三段暗金属分块：每段不是同一块复制出来的贴片。
segmats = [
    principled_material('M_SEG_A', (0.010, 0.014, 0.020), 1, .34, (0.008, 0.022, 0.046), .40),
    principled_material('M_SEG_B', (0.018, 0.026, 0.035), 1, .29, (0.012, 0.034, 0.065), .46),
    principled_material('M_SEG_C', (0.006, 0.010, 0.016), 1, .42, (0.006, 0.014, 0.030), .34),
]
segmesh = bpy.data.objects.get('seg_blocks')
if segmesh and segmesh.type == 'MESH':
    me = segmesh.data
    for i in range(3):
        if i < len(me.materials):
            me.materials[i] = segmats[i]
        else:
            me.materials.append(segmats[i])
    for i, p in enumerate(me.polygons):
        p.material_index = i % 3

# 发丝环：外圈用两条极细冷蓝线表达精密，不再靠大面积发光。
def emission_material(name, color, strength):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    em = nt.nodes.new('ShaderNodeEmission')
    em.inputs['Color'].default_value = (*color, 1)
    em.inputs['Strength'].default_value = strength
    nt.links.new(em.outputs[0], out.inputs['Surface'])
    return m

hair = emission_material('M_HAIR_BLUE', (0.22, 0.58, 1.0), 1.15)
for old in ('hairline_i', 'hairline_o'):
    ob = bpy.data.objects.get(old)
    if ob:
        bpy.data.objects.remove(ob, do_unlink=True)
for name, r in (('hairline_i', .800), ('hairline_o', .884)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=.0013,
                                    major_segments=128, minor_segments=6,
                                    location=(0, 0, .123))
    ob = bpy.context.object
    ob.name = name
    if not ob.data.materials:
        ob.data.materials.append(hair)

# ------------------------------------------------------------ 径向刻槽
# 这些槽压在分段边界上，宽度极窄；电影感来自“缝隙有深度”，不是靠亮线。
bm = bmesh.new()
ztop = .124
for i in range(12):
    a = i * TAU / 12
    half = .0018
    r0, r1 = .606, .803
    p0 = Vector((math.cos(a-half)*r0, math.sin(a-half)*r0, ztop))
    p1 = Vector((math.cos(a+half)*r0, math.sin(a+half)*r0, ztop))
    p2 = Vector((math.cos(a+half)*r1, math.sin(a+half)*r1, ztop))
    p3 = Vector((math.cos(a-half)*r1, math.sin(a-half)*r1, ztop))
    bm.faces.new([bm.verts.new(p0), bm.verts.new(p1), bm.verts.new(p2), bm.verts.new(p3)])
me = bpy.data.meshes.new('ring_groove_mesh')
bm.to_mesh(me); bm.free()
groovemat = principled_material('M_GROOVE', (0.002, 0.006, 0.012), 1, .48, (0.001, .004, .010), .12)
me.materials.append(groovemat)
grooves = bpy.data.objects.new('ring_grooves_12', me)
bpy.context.collection.objects.link(grooves)

# ------------------------------------------------------------ 螺栓 + 刻线
boltmat = principled_material('M_BOLT', (.055, .070, .085), 1, .25, (.010, .025, .048), .35)
slotmat = emission_material('M_BOLT_SLOT', (.25, .56, .92), .55)
bolts = []
for i in range(24):
    a = i * TAU / 24 + TAU / 48
    r = .842
    bpy.ops.mesh.primitive_cylinder_add(vertices=12, radius=.0105, depth=.012,
                                        location=(math.cos(a)*r, math.sin(a)*r, .125))
    ob = bpy.context.object
    ob.name = 'bolt_%02d' % (i + 1)
    if not ob.data.materials:
        ob.data.materials.append(boltmat)
    bolts.append(ob)

# 每颗螺栓上一道极短切线刻线，统一一个网格，避免 24 个动画对象。
bm2 = bmesh.new()
for i in range(24):
    a = i * TAU / 24 + TAU / 48
    r = .842
    tangent = Vector((-math.sin(a), math.cos(a), 0))
    center = Vector((math.cos(a)*r, math.sin(a)*r, .132))
    half = tangent * .0065
    width = Vector((math.cos(a), math.sin(a), 0)) * .0012
    vs = [bm2.verts.new(center-half-width), bm2.verts.new(center+half-width),
          bm2.verts.new(center+half+width), bm2.verts.new(center-half+width)]
    bm2.faces.new(vs)
me2 = bpy.data.meshes.new('bolt_slot_mesh')
bm2.to_mesh(me2); bm2.free()
me2.materials.append(slotmat)
bpy.data.objects.new('bolt_slots_24', me2)
bpy.context.collection.objects.link(bpy.data.objects.get('bolt_slots_24') or bpy.data.objects.new('bolt_slots_24', me2))

# 四个主要分段编号。文字太小会糊，所以只放 4 个机械标签。
labelmat = emission_material('M_RING_LABEL', (.50, .73, .92), .72)
labels = [('01 ARC', 0), ('04 MAG', 3), ('07 OPT', 6), ('10 PWR', 9)]
for body, idx in labels:
    a = (idx + .5) * TAU / 12
    r = .714
    bpy.ops.object.text_add(location=(math.cos(a)*r, math.sin(a)*r, .128),
                            rotation=(0, 0, a + math.pi/2))
    ob = bpy.context.object
    ob.name = 'ring_label_' + body.split()[0]
    ob.data.body = body
    ob.data.align_x = 'CENTER'
    ob.data.align_y = 'CENTER'
    ob.data.size = .022
    ob.data.extrude = .0004
    ob.data.materials.append(labelmat)

# 曝光略收，避免新增灯珠与发丝环叠出白圈。
bpy.context.scene.view_settings.exposure = -0.88
bpy.context.scene.frame_set(384)
bpy.ops.wm.save_as_mainfile(filepath=OUT)
print('TUNE10_SAVED bolts=24 grooves=12 labels=4')
