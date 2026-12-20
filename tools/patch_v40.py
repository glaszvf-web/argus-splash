# -*- coding: utf-8 -*-
"""v40：加环境天穹渐变。

金属表面读不出实体感，很大原因是环境只有一片死黑 —— 反射不到任何东西。
真实金属的立体感，其一半来自「上亮下暗」的环境反射层次。
这里用 World 的线性渐变（不是贴图，不需要 HDRI 文件）做一个暗蓝天穹，
只参与反射与间接光，背景仍是透明的。
"""
import io

SRC = "blender/build_reactor_v39.py"
OUT = "blender/build_reactor_v40.py"
s = io.open(SRC, encoding="utf-8").read()


def rep(a, b):
    global s
    assert a in s, "MISS: " + a[:70]
    s = s.replace(a, b, 1)


rep(r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v39.blend"',
    r'OUT_BLEND = r"E:\<workspace>\projects\jarvis-splash\blender\reactor-v40.blend"')
rep('reactor v39 built', 'reactor v40 built')

old_world = """world = bpy.data.worlds.new("W_V28")
scene.world = world
world.use_nodes = True
bg = world.node_tree.nodes["Background"]
bg.inputs[0].default_value = (0.0010, 0.0026, 0.0064, 1.0)
bg.inputs[1].default_value = 0.0045"""

new_world = """world = bpy.data.worlds.new("W_V40")
scene.world = world
world.use_nodes = True
nt = world.node_tree
for nd in list(nt.nodes):
    if nd.type != "OUTPUT_WORLD":
        nt.nodes.remove(nd)
out_node = [nd for nd in nt.nodes if nd.type == "OUTPUT_WORLD"][0]

bg = nt.nodes.new("ShaderNodeBackground")
bg.inputs[1].default_value = 0.30
ramp = nt.nodes.new("ShaderNodeValToRGB")
ramp.color_ramp.elements[0].position = 0.18
ramp.color_ramp.elements[0].color = (0.0010, 0.0022, 0.0050, 1.0)
ramp.color_ramp.elements[1].position = 0.92
ramp.color_ramp.elements[1].color = (0.0900, 0.1450, 0.2150, 1.0)
mid = ramp.color_ramp.elements.new(0.55)
mid.color = (0.0200, 0.0430, 0.0780, 1.0)

grad = nt.nodes.new("ShaderNodeTexGradient")
grad.gradient_type = "LINEAR"
mapping = nt.nodes.new("ShaderNodeMapping")
mapping.inputs["Location"].default_value = (0, 0, 0)
mapping.inputs["Rotation"].default_value = (math.radians(90), 0, 0)
mapping.inputs["Scale"].default_value = (1, 1, 1)
coord = nt.nodes.new("ShaderNodeTexCoord")

nt.links.new(coord.outputs["Generated"], mapping.inputs["Vector"])
nt.links.new(mapping.outputs["Vector"], grad.inputs["Vector"])
nt.links.new(grad.outputs["Color"], ramp.inputs["Fac"])
nt.links.new(ramp.outputs["Color"], bg.inputs[0])
nt.links.new(bg.outputs["Background"], out_node.inputs["Surface"])"""

rep(old_world, new_world)

# 扇块刻线加粗，段内机械感更清楚
rep("""    for off, w0, w1 in ((4.4, 4.7, 5.4), (13.2, 13.5, 14.2)):""",
    """    for off, w0, w1 in ((3.8, 4.4, 5.6), (12.6, 13.2, 14.4)):""")

io.open(OUT, "w", encoding="utf-8").write(s)
print("wrote v40", len(s))
