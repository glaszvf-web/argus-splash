# -*- coding: utf-8 -*-
"""v31：三角收干净——玻璃压暗、去掉乱纹、框条收窄、白芯缩小。"""
import io

SRC = "blender/build_reactor_v30.py"
OUT = "blender/build_reactor_v31.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v30.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v31.blend"')
rep('reactor v30 built', 'reactor v31 built')

# 玻璃底色压深：现在整片三角是一块亮蓝，参考片是深靛玻璃，只有芯是亮的
rep('M_GLASS = mk("M_GLASS", (0.0200, 0.0600, 0.1350), rough=0.12, metallic=0.30,',
    'M_GLASS = mk("M_GLASS", (0.0090, 0.0240, 0.0620), rough=0.16, metallic=0.22,')
rep('M_GLASS2 = mk("M_GLASS2", (0.0340, 0.1000, 0.2000), rough=0.09, metallic=0.26,',
    'M_GLASS2 = mk("M_GLASS2", (0.0140, 0.0450, 0.1050), rough=0.12, metallic=0.22,')
rep("key_emis(M_GLASS, [(1, 0.0), (150, 0.0), (240, 0.40), (384, 0.30)])",
    "key_emis(M_GLASS, [(1, 0.0), (150, 0.0), (240, 0.20), (384, 0.15)])")
rep("key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.26), (384, 0.20)])",
    "key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.16), (384, 0.12)])")

# 三角内部那三条斜纹线本身是错的（从中心乱射，穿出边界），整段去掉
rep("""VEINS = []
for k, (px, py) in enumerate(((-0.26, 0.30), (0.0, -0.42), (0.26, 0.30))):
    qx, qy = px * R, py * R
    ex, ey = 0.0 - qx, -0.62 * R - qy
    L = math.hypot(ex, ey) or 1.0
    w = 0.012
    nx, ny = -ey / L * w, ex / L * w
    VEINS.append(mesh_obj("vein_%d" % k,
                 [(qx - nx, qy - ny, Z_GLASS + 0.008),
                  (qx + nx, qy + ny, Z_GLASS + 0.008),
                  (nx, -0.62 * R + ny, Z_GLASS + 0.008),
                  (-nx, -0.62 * R - ny, Z_GLASS + 0.008)],
                 [(0, 1, 2, 3)], M_VEIN))
GROUPS["glass"] += VEINS""",
    """# 三角内部不再放放射纹：那三条线会穿出三角边界，读成划痕。
# 只沿内缩的一圈留三道极短的反光，贴着玻璃内缘。
VEINS = []
for k, ang in enumerate((90, 210, 330)):
    arad = math.radians(ang)
    cx, cy = 0.34 * R * math.cos(arad), 0.34 * R * math.sin(arad)
    tx, ty = 0.60 * R * math.cos(arad), 0.60 * R * math.sin(arad)
    ex, ey = tx - cx, ty - cy
    L = math.hypot(ex, ey) or 1.0
    w = 0.008
    nx, ny = -ey / L * w, ex / L * w
    VEINS.append(mesh_obj("vein_%d" % k,
                 [(cx - nx, cy - ny, Z_GLASS + 0.010),
                  (cx + nx, cy + ny, Z_GLASS + 0.010),
                  (tx + nx, ty + ny, Z_GLASS + 0.010),
                  (tx - nx, ty - ny, Z_GLASS + 0.010)],
                 [(0, 1, 2, 3)], M_VEIN))
GROUPS["glass"] += VEINS""")

# 框条收窄，别把玻璃挤成一条缝
rep('GROUPS["core"] += tri_bar("tri_bar", 0.720 * R, 0.036, Z_GLASS - 0.004,',
    'GROUPS["core"] += tri_bar("tri_bar", 0.722 * R, 0.026, Z_GLASS - 0.004,')

# 白芯缩小：原来宽到像一张嘴
rep('CORE_TIP = tri_prism("core_tip", 0.165 * R, 0.105 * R, Z_GLASS - 0.006, Z_CORE + 0.045, M_CORE)',
    'CORE_TIP = tri_prism("core_tip", 0.126 * R, 0.070 * R, Z_GLASS - 0.008, Z_CORE + 0.052, M_CORE)')

# 外壳凸棱居中
rep('M_HULL3, a0=a0 + 7.6, a1=a0 + 9.8))', 'M_HULL3, a0=a0 + 8.6, a1=a0 + 10.4))')

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v31", len(s))
