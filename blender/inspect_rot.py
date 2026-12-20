import bpy

print('=== 带旋转动画的对象 ===')
n = 0
for ob in bpy.data.objects:
    ad = ob.animation_data
    if not ad or not ad.action:
        continue
    act = ad.action
    fcs = []
    try:
        for layer in act.layers:
            for strip in layer.strips:
                for cb in strip.channelbags:
                    fcs.extend(list(cb.fcurves))
    except Exception:
        fcs = list(act.fcurves)
    rot = [fc for fc in fcs if 'rotation_euler' in fc.data_path or 'rotation_quaternion' in fc.data_path]
    if not rot:
        continue
    n += 1
    if n <= 14:
        parts = []
        for fc in rot:
            k = fc.keyframe_points
            if len(k) >= 2:
                parts.append('%s[%d] %.3f->%.3f' % (fc.data_path.split('.')[-1], fc.array_index,
                                                     k[0].co[1], k[-1].co[1]))
            elif len(k) == 1:
                parts.append('%s[%d] %.3f(1k)' % (fc.data_path.split('.')[-1], fc.array_index, k[0].co[1]))
        print('%-16s %s' % (ob.name, ' | '.join(parts)))
print('TOTAL_WITH_ROT', n)
