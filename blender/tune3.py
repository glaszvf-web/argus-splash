import bpy

sc = bpy.context.scene

# 1) 环境光再压：参考片外圈是「接近纯黑」，我们还有一层灰蓝底。
#    0.10 那档仍然会让 metallic 面整体发灰，收到 0.035。
w = sc.world
if w and w.use_nodes:
    for n in w.node_tree.nodes:
        if n.type == 'BACKGROUND':
            n.inputs['Color'].default_value = (0.14, 0.22, 0.42, 1.0)
            n.inputs['Strength'].default_value = 0.035

# 2) 曝光
sc.view_settings.exposure = -1.00

# 3) 三角盘从「亮蓝」压到「深蓝」：参考片 B07 那一块是 0.02~0.06 的深蓝，
#    只有放射棱线和边缘是亮的。我们的 base 0.095 的蓝分量太高，整体发亮。
m = bpy.data.materials.get('M_CRYSTAL_anim')
if m and m.use_nodes:
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            n.inputs['Base Color'].default_value = (0.008, 0.024, 0.058, 1.0)
            n.inputs['Roughness'].default_value = 0.06
            ec = n.inputs.get('Emission Color')
            es = n.inputs.get('Emission Strength')
            if ec: ec.default_value = (0.010, 0.045, 0.13, 1.0)

# 4) 刻度：参考片那圈是「极细的白线」，我们是粗白方块。
#    形状改不了（几何摆在那），但可以把自发光压成冷青并降亮度，
#    视觉上就不会连成一片白。
m = bpy.data.materials.get('M_TICK')
if m and m.use_nodes:
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            ec = n.inputs.get('Emission Color')
            es = n.inputs.get('Emission Strength')
            if ec: ec.default_value = (0.32, 0.62, 1.0, 1.0)
            if es: es.default_value = 0.55

# 5) Glare 阈值抬高：0.72 会把三角盘和刻度一起晕成雾，抬高后只有核心与灯带溢光。
try:
    ng = getattr(sc, 'compositing_node_group', None)
    if ng:
        for n in ng.nodes:
            if n.type == 'GLARE':
                for key, val in (('Threshold', 1.05), ('Strength', 0.45), ('Size', 0.52)):
                    s = n.inputs.get(key)
                    if s is not None:
                        try: s.default_value = val
                        except Exception: pass
except Exception as e:
    print('GLARE_ERR', e)

bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune3.blend')
print('SAVED exposure=%.2f' % sc.view_settings.exposure)
