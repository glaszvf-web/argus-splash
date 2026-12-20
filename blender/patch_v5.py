# -*- coding: utf-8 -*-
# v5 补丁：结构已经齐了（晶体 / 点阵 / 细框 / 分段块），这一轮只调「量」。
# 对比图里最刺眼的差别是整体亮度与对比：参考图的三角区是「自己在发光」，
# 我们像一块深色玻璃泡在暗底里。

import bpy

sc = bpy.context.scene

# 1) 曝光：-1.00 是配「几乎全黑」那版定的，加上新结构之后压得太死
sc.view_settings.exposure = -0.72

# 2) 晶体：从「能看出块」到「整片在发光」
for name, strength in (('M_FACET', 2.25), ('M_FACET_EDGE', 3.30)):
    m = bpy.data.materials.get(name)
    if m and m.use_nodes:
        for n in m.node_tree.nodes:
            if n.type == 'EMISSION':
                n.inputs['Strength'].default_value = strength

# 3) 点阵：颗粒要亮到「一颗一颗看得见」
m = bpy.data.materials.get('M_DOT')
if m and m.use_nodes:
    for n in m.node_tree.nodes:
        if n.type == 'EMISSION':
            n.inputs['Strength'].default_value = 7.8

# 4) 分段金属块：缝靠亮度差才看得出来，块本身太暗就糊成一片黑
m = bpy.data.materials.get('M_SEGBLOCK')
if m and m.use_nodes:
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            bs = n.inputs.get('Emission Strength')
            ec = n.inputs.get('Emission Color')
            if bs: bs.default_value = 0.95
            if ec: ec.default_value = (0.075, 0.135, 0.235, 1.0)

# 5) 三角细框再亮一点，压住晶体的边缘
m = bpy.data.materials.get('M_TRI_EDGE')
if m and m.use_nodes:
    for n in m.node_tree.nodes:
        if n.type == 'EMISSION':
            n.inputs['Strength'].default_value = 1.75

bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune7.blend')
print('SAVED tune7 exposure=%.2f' % sc.view_settings.exposure)
