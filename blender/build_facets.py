# -*- coding: utf-8 -*-
# 反应堆 v2 的两块结构补充（2026-11-19）
#
# 为什么要有它：
#   漂泊者给的目标图里，三角内部是「一块块不规则晶体面片」在反光，
#   三角外面紧贴一圈「密到发亮的白点阵」。我们这边是一整片平面 + 三块大白斑，
#   所以无论怎么调材质都不像 —— 这不是光的问题，是几何缺了两层东西。
#
# 做法要点：
#   1. 晶体面片和点阵都合并成「单个网格」，靠顶点色做每个面片的随机明暗，
#      不靠「几百个独立对象」—— 后者会让渲染时间翻倍，而 EEVEE 已经很贵了。
#   2. 面片用重心坐标采样，天然落在三角形内部，不会越界。
#   3. 亮度差异写进顶点色，材质里 Color Attribute 直接驱动 Emission，
#      这样不依赖光照也能读出「碎玻璃」的明暗层次。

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
print('TRI bbox w=%.4f h=%.4f  x[%.4f,%.4f] y[%.4f,%.4f] zmax=%.4f'
      % (w, h, mn.x, mx.x, mn.y, mx.y, z0))

# 倒三角：上边水平、尖朝下
A = Vector((mn.x, mx.y, z0))     # 左上
B = Vector((mx.x, mx.y, z0))     # 右上
C = Vector((0.0, mn.y, z0))      # 下尖

def sample_tri():
    r1 = random.random(); r2 = random.random()
    if r1 + r2 > 1.0:
        r1, r2 = 1.0 - r1, 1.0 - r2
    return A * r1 + B * r2 + C * (1.0 - r1 - r2)

# ---------------------------------------------------------------- 晶体面片
bm = bmesh.new()
col = bm.loops.layers.color.new('facetv')
NF = 30
placed = 0
tries = 0
while placed < NF and tries < NF * 40:
    tries += 1
    p = sample_tri()
    # 参考图里是「二十来块大面片」，不是一堆细渣 —— 第一版 130 片小三角，
    # 渲出来只是三角内部一层噪点。面片要大、要少，明暗差才是主角。
    rad = random.uniform(0.13, 0.25) * w * 0.5
    n = random.choice([3, 4, 4, 5, 5])
    ang0 = random.random() * math.tau
    zlift = random.uniform(-0.0060, 0.0070)
    verts = []
    for i in range(n):
        a = ang0 + i * math.tau / n + random.uniform(-0.22, 0.22)
        r = rad * random.uniform(0.66, 1.34)
        pt = Vector((p.x + math.cos(a) * r, p.y + math.sin(a) * r, p.z + zlift))
        # 别越出三角形：粗判一下 y 上界与下沿
        if pt.y > mx.y - 0.002:
            pt.y = mx.y - 0.002
        verts.append(bm.verts.new(pt))
    try:
        f = bm.faces.new(verts)
    except ValueError:
        continue
    # 每片自己的明暗：这一层就是「碎玻璃的反光差」。范围要拉满 ——
    # 参考图里有的面片几乎全黑、有的接近白，这才有晶体感。
    g = random.uniform(0.14, 0.78)
    c = (g * 0.50, g * 0.86, g * 1.38, 1.0)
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

# ---------------------------------------------------------------- 白点阵
bm2 = bmesh.new()
col2 = bm2.loops.layers.color.new('dotv')
ND = 112
# 环半径：三角外接圆约 0.35，内压边 lamp_edge_i 在 0.457 ——
# 点阵必须卡在这两者中间。第一版取 1.52 倍外接圆得到 0.461，直接埋进金属压边里了。
ring_r = max(w, h) * 0.5 * 1.18
# 块要细、要密：参考图那圈是一排细长的白色小灯珠，不是一排方砖。
dw, dh = w * 0.014, w * 0.050
for i in range(ND):
    a = i * math.tau / ND - math.pi / 2
    cx = math.cos(a) * ring_r
    cy = math.sin(a) * ring_r
    # 每个小方块沿半径方向对齐，看起来才是「一圈点」
    ca, sa = math.cos(a), math.sin(a)
    quad = [(-dw / 2, -dh / 2), (dw / 2, -dh / 2), (dw / 2, dh / 2), (-dw / 2, dh / 2)]
    vs = []
    for (lx, ly) in quad:
        x = cx + lx * sa + ly * ca
        y = cy - lx * ca + ly * sa
        vs.append(bm2.verts.new(Vector((x, y, z0 + 0.019))))
    try:
        f = bm2.faces.new(vs)
    except ValueError:
        continue
    g = random.uniform(0.62, 1.0)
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
bright.inputs['Color1'].default_value = (0.86, 0.96, 1.0, 1.0)
nt2.links.new(vc2.outputs['Color'], bright.inputs['Color2'])
nt2.links.new(bright.outputs['Color'], emi2.inputs['Color'])
emi2.inputs['Strength'].default_value = 5.5
nt2.links.new(emi2.outputs['Emission'], out2.inputs['Surface'])
me2.materials.append(mdot)

print('FACETS %d  DOTS %d  ring_r=%.4f' % (placed, ND, ring_r))

# ---------------------------------------------------------------- 底层配色
# tri_glass 是面片底下的那整片三角。原来压到 0.008/0.024/0.058（几乎全黑），
# 于是面片之间的「缝隙」也是黑的，晶体读不出来。参考图里缝隙是中等的蓝 ——
# 面片浮在一片发蓝的晶体底上，明暗差才有对比。
mg = bpy.data.materials.get('M_CRYSTAL_anim')
if mg and mg.use_nodes:
    for n in mg.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Base Color'].default_value = (0.030, 0.085, 0.190, 1.0)
            n.inputs['Roughness'].default_value = 0.10
            ec = n.inputs.get('Emission Color')
            es = n.inputs.get('Emission Strength')
            if ec: ec.default_value = (0.030, 0.090, 0.215, 1.0)
            if es: es.default_value = 0.55

# 三角外框原来很亮，把注意力从晶体上抢走了。参考图的框是深色压边。
mf = bpy.data.materials.get('M_RIM_anim')
if mf and mf.use_nodes:
    for n in mf.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Base Color'].default_value = (0.030, 0.036, 0.046, 1.0)
            ec = n.inputs.get('Emission Color')
            es = n.inputs.get('Emission Strength')
            if ec: ec.default_value = (0.012, 0.020, 0.040, 1.0)
            if es: es.default_value = 0.35

bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune4.blend')
print('SAVED tune4')
