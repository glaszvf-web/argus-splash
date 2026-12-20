import bpy

cam = bpy.data.objects['Cam']

# 参考片 B07：外圈刻度环几乎贴边（占屏约九成），中心倒三角占屏宽约四成。
# 85mm / z=2.78 那版算下来只能看到模型 54%，外圈整个被裁在画面外。
# 55mm 配 z=4.00：视野宽度 ≈ 2.6，外圈 2.2 占 85%、三角 0.9 占 35% —— 对得上。
cam.data.lens = 55.0

ad = cam.animation_data
act = ad.action

fcurves = []
try:
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                fcurves.extend(list(cb.fcurves))
except Exception:
    fcurves = list(act.fcurves)

# 原曲线：1→6.25 / 120→6.18 / 252→6.05 / 300→5.75 / 340→4.10 / 384→2.78
# 只把后段压平（前段几乎没动），保留「先慢后快」的推进节奏，但不再推到穿模。
NEW = {1: 6.25, 120: 6.20, 252: 6.08, 300: 5.55, 340: 4.70, 384: 4.00}

for fc in fcurves:
    if fc.data_path == 'location' and fc.array_index == 2:
        for k in fc.keyframe_points:
            f = int(round(k.co[0]))
            if f in NEW:
                delta = NEW[f] - k.co[1]
                k.co[1] = NEW[f]
                # handle 整体平移：保留原来的缓动曲线形状，只挪位置
                k.handle_left[1] += delta
                k.handle_right[1] += delta
        fc.update()

bpy.ops.wm.save_as_mainfile(filepath=r'E:\<workspace>\projects\jarvis-splash\blender\reactor-tune2.blend')
print('SAVED lens=%.1f' % cam.data.lens)
