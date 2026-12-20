import bpy, json, os

sc = bpy.context.scene
d = {}
d["engine"] = sc.render.engine
d["res"] = [sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage]
d["fps"] = sc.render.fps
d["frames"] = [sc.frame_start, sc.frame_end]
d["film_transparent"] = sc.render.film_transparent
d["image_settings"] = [sc.render.image_settings.file_format, sc.render.image_settings.color_mode]
d["view"] = [sc.view_settings.view_transform, sc.view_settings.look, sc.view_settings.exposure, sc.view_settings.gamma]
try:
    d["eevee"] = {
        "samples": sc.eevee.taa_render_samples,
        "use_bloom": getattr(sc.eevee, "use_bloom", None),
        "bloom_intensity": getattr(sc.eevee, "bloom_intensity", None),
    }
except Exception as e:
    d["eevee_err"] = str(e)
w = sc.world
if w and w.use_nodes:
    for n in w.node_tree.nodes:
        if n.type == "BACKGROUND":
            d["world"] = [list(n.inputs[0].default_value), n.inputs[1].default_value]
else:
    d["world"] = "no nodes"

d["compositor_groups"] = []
try:
    d["scene_attrs_comp"] = [a for a in dir(sc) if "compo" in a.lower() or "node" in a.lower()]
except Exception:
    pass

cam = sc.camera
if cam:
    d["cam"] = {"loc": list(cam.location), "rot": list(cam.rotation_euler), "lens": cam.data.lens}
    ad = cam.animation_data
    if ad and ad.action:
        act = ad.action
        try:
            for layer in act.layers:
                for strip in layer.strips:
                    for cbag in strip.channelbags:
                        for fc in cbag.fcurves:
                            d.setdefault("cam_curves", []).append(
                                {"dp": fc.data_path, "idx": fc.array_index,
                                 "kp": [[round(k.co[0], 1), round(k.co[1], 4)] for k in fc.keyframe_points]})
        except Exception as e:
            d["cam_curve_err"] = str(e)

out = r"E:\<workspace>\projects\jarvis-splash\build\review-intake20261120\inspect2.json"
os.makedirs(os.path.dirname(out), exist_ok=True)
with open(out, "w", encoding="utf-8") as f:
    json.dump(d, f, ensure_ascii=False, indent=1)
print("WROTE", out)
