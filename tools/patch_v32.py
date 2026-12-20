# -*- coding: utf-8 -*-
"""v32：删掉三角内那三条跑到界外的短线；白芯放大并回到形心。"""
import io

SRC = "blender/build_reactor_v31.py"
OUT = "blender/build_reactor_v32.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v31.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v32.blend"')
rep('reactor v31 built', 'reactor v32 built')

# 三条短线落在三角内切圆之外（r=0.70 的三角内切圆只有 0.35R），读成划痕，整段删
start = s.index("# 三角内部不再放放射纹")
end = s.index('GROUPS["glass"] += VEINS') + len('GROUPS["glass"] += VEINS')
s = s[:start] + '# 三角内部只留玻璃本身，不再加细线（会被透视读出划痕感）\nGROUPS["glass"] += []' + s[end:]

# 白芯：放大，并用形心对齐（三角形心正好在世界原点，可直接居中）
rep('CORE_TIP = tri_prism("core_tip", 0.126 * R, 0.070 * R, Z_GLASS - 0.008, Z_CORE + 0.052, M_CORE)',
    'CORE_TIP = tri_prism("core_tip", 0.200 * R, 0.120 * R, Z_GLASS - 0.010, Z_CORE + 0.036, M_CORE)')

# 玻璃第二层提亮一点，让三角内部有层次而不是一整片
rep("key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.16), (384, 0.12)])",
    "key_emis(M_GLASS2, [(1, 0.0), (160, 0.0), (250, 0.26), (384, 0.20)])")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v32", len(s))
