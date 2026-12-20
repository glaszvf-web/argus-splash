import bpy, sys

cam = bpy.data.objects.get('Cam')
ad = cam.animation_data
act = ad.action

fcurves = []
try:
    for layer in act.layers:
        for strip in layer.strips:
            for cb in strip.channelbags:
                fcurves.extend(list(cb.fcurves))
except Exception as e:
    print('LAYERED_ERR', e)
    fcurves = list(act.fcurves)

print('FCURVE_COUNT', len(fcurves))
for fc in fcurves:
    if 'location' in fc.data_path:
        pts = [(int(round(k.co[0])), round(k.co[1], 3)) for k in fc.keyframe_points]
        print('PATH', fc.data_path, 'IDX', fc.array_index, 'KPS', pts)
    elif 'rotation' in fc.data_path or 'lens' in fc.data_path:
        pts = [(int(round(k.co[0])), round(k.co[1], 3)) for k in fc.keyframe_points]
        print('PATH', fc.data_path, 'IDX', fc.array_index, 'KPS', pts)
print('DONE')
