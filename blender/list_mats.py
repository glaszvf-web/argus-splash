import bpy
from collections import defaultdict

by_mat = defaultdict(list)
for ob in bpy.data.objects:
    if ob.type != 'MESH':
        continue
    mats = [s.material.name if s.material else '(none)' for s in ob.material_slots]
    key = mats[0] if mats else '(none)'
    # 去掉 .001 这类副本后缀，按基础名归并
    base = key.split('.')[0]
    by_mat[base].append(ob.name)

for m in sorted(by_mat):
    names = sorted(by_mat[m])
    print('MAT %-18s n=%3d  sample=%s' % (m, len(names), ', '.join(names[:6])))

print('---- 三角区对象（按 z 高度和包围盒中心半径分组）----')
import math
for ob in bpy.data.objects:
    if ob.type != 'MESH':
        continue
    if not ob.name.startswith(('tri', 'crys', 'core', 'seg', 'rg', 'lamp', 'glow')):
        continue
    bb = [ob.matrix_world @ v.co for v in ob.data.vertices]
    if not bb:
        continue
    cx = sum(v.x for v in bb) / len(bb)
    cy = sum(v.y for v in bb) / len(bb)
    cz = sum(v.z for v in bb) / len(bb)
    r = math.hypot(cx, cy)
    print('OBJ %-14s r=%.3f z=%.3f  mats=%s' % (
        ob.name, r, cz, [s.material.name if s.material else '-' for s in ob.material_slots]))
print('DONE')
