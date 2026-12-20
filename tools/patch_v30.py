# -*- coding: utf-8 -*-
"""v30：把中心三角做成真正的立体构造，补一圈灯珠，外壳分块拉开。"""
import io

SRC = "blender/build_reactor_v29.py"
OUT = "blender/build_reactor_v30.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v29.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v30.blend"')
rep('reactor v29 built', 'reactor v30 built')

# ---- 1 立体三角框（原来是三条浮在面上的平贴片，读不出厚度）
rep("""GROUPS["core"] += tri_edge("tri_edge", 0.702 * R, 0.013, Z_GLASS + 0.004, M_TRI_EDGE)""",
    """def tri_bar(name, r, width, z_lo, z_hi, mat):
    \"\"\"沿三角三条边立起来的实体框条：有内外两个侧面，仰角下读得出厚度。\"\"\"
    p = tri_pts(r, 0.0)
    objs = []
    for i in range(3):
        a = p[i]
        b = p[(i + 1) % 3]
        ex, ey = b[0] - a[0], b[1] - a[1]
        L = math.hypot(ex, ey) or 1.0
        nx, ny = -ey / L * width, ex / L * width
        verts = [
            (a[0] - nx, a[1] - ny, z_lo), (a[0] + nx, a[1] + ny, z_lo),
            (b[0] + nx, b[1] + ny, z_lo), (b[0] - nx, b[1] - ny, z_lo),
            (a[0] - nx, a[1] - ny, z_hi), (a[0] + nx, a[1] + ny, z_hi),
            (b[0] + nx, b[1] + ny, z_hi), (b[0] - nx, b[1] - ny, z_hi),
        ]
        faces = [(4, 5, 6, 7), (3, 2, 1, 0),
                 (0, 1, 5, 4), (2, 3, 7, 6),
                 (1, 2, 6, 5), (3, 0, 4, 7)]
        objs.append(mesh_obj("%s_%d" % (name, i), verts, faces, mat))
    return objs


GROUPS["core"] += tri_bar("tri_bar", 0.720 * R, 0.036, Z_GLASS - 0.004,
                          Z_GLASS + 0.048, M_HULL3)
GROUPS["core"] += tri_bar("tri_glow", 0.748 * R, 0.010, Z_GLASS + 0.030,
                          Z_GLASS + 0.034, M_TRI_EDGE)""")

# ---- 2 玻璃盘做成往里凹的三片：中心下沉，边缘高，读得出内凹
rep('glass_top = tri_prism("glass_top", 0.755 * R, 0.700 * R, Z_GLASS - 0.012, Z_GLASS + 0.020, M_GLASS)',
    """_gp = tri_pts(0.700 * R, Z_GLASS + 0.026)
_mid = (0.0, 0.0, Z_GLASS - 0.020)
glass_top = mesh_obj("glass_top", [_gp[0], _gp[1], _gp[2], _mid],
                     [(0, 1, 3), (1, 2, 3), (2, 0, 3)], M_GLASS)""")

# ---- 3 中心白芯：小正棱台往外凸，不再压成一张扁片
rep('CORE_TIP = tri_prism("core_tip", 0.190 * R, 0.135 * R, Z_GLASS + 0.010, Z_CORE, M_CORE)',
    'CORE_TIP = tri_prism("core_tip", 0.165 * R, 0.105 * R, Z_GLASS - 0.006, Z_CORE + 0.045, M_CORE)')
rep('Z_CORE = 0.250', 'Z_CORE = 0.236')

# ---- 4 补一圈灯珠（参考片灯环内侧那条极密的亮点带）
rep("""seat = band("lamp_seat", 0.995 * R, 1.175 * R, Z_LAMP - 0.020, M_HULL2, depth=0.10)""",
    """seat = band("lamp_seat", 0.995 * R, 1.175 * R, Z_LAMP - 0.020, M_HULL2, depth=0.10)
M_BEAD = mk("M_BEAD", (0.95, 0.98, 1.0), rough=0.30, metallic=0.0,
            emis=(0.88, 0.95, 1.0), emis_str=0.0)
key_emis(M_BEAD, [(1, 0.0), (58, 0.0), (104, 9.0), (200, 11.0), (384, 9.0)])
for i in range(96):
    a = i * 3.75
    LAMP_OBJS.append(band("bead_%02d" % i, 1.158 * R, 1.176 * R, Z_LAMP + 0.034,
                          M_BEAD, segs=2, a0=a, a1=a + 1.7))""")

# ---- 5 外壳缝拉到 3.4 度、外沿亮边加宽，分块能一格格读出来
rep("""    a0 = i * 22.5 + 1.5
    a1 = (i + 1) * 22.5 - 1.5""",
    """    a0 = i * 22.5 + 1.7
    a1 = (i + 1) * 22.5 - 1.7""")
rep('HULL_OBJS.append(band("hull_edge_%02d" % i, 2.975 * R, 3.010 * R,',
    'HULL_OBJS.append(band("hull_edge_%02d" % i, 2.930 * R, 3.010 * R,')

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v30", len(s))
