import bpy, json

def dump():
    sc = bpy.context.scene
    out = {}
    out["engine"] = sc.render.engine
    out["res"] = [sc.render.resolution_x, sc.render.resolution_y, sc.render.resolution_percentage]
    out["fps"] = sc.render.fps
    out["frames"] = [sc.frame_start, sc.frame_end]
    out["film_transparent"] = sc.render.film_transparent
    try:
        out["view_transform"] = sc.view_settings.view_transform
        out["look"] = sc.view_settings.look
        out["exposure"] = sc.view_settings.exposure
    except Exception as e:
        out["view_err"] = str(e)
    try:
        out["eevee_samples"] = sc.eevee.taa_render_samples
    except Exception as e:
        out["eevee_err"] = str(e)
    out["world"] = {}
    try:
        w = sc.world
        if w and w.use_nodes:
            for n in w.node_tree.nodes:
                if n.type == "BACKGROUND":
                    out["world"]["color"] = list(n.inputs[0].default_value)
                    out["world"]["strength"] = n.inputs[1].default_value
    except Exception as e:
        out["world"]["err"] = str(e)
    out["objects"] = []
    for ob in bpy.data.objects:
        d = {"name": ob.name, "type": ob.type,
             "loc": [round(v,3) for v in ob.location], "rot": [round(v,3) for v in ob.rotation_euler],
             "scale": [round(v,3) for v in ob.scale],
             "parent": ob.parent.name if ob.parent else None,
             "mats": [s.material.name if s.material else None for s in ob.material_slots]}
        if ob.type == "MESH":
            d["verts"] = len(ob.data.vertices)
            d["polys"] = len(ob.data.polygons)
        if ob.animation_data and ob.animation_data.action:
            try:
                d["action"] = ob.animation_data.action.name
                d["frame_range"] = [round(v,1) for v in ob.animation_data.action.frame_range]
            except Exception:
                pass
        out["objects"].append(d)
    out["materials"] = []
    for m in bpy.data.materials:
        md = {"name": m.name}
        if m.use_nodes:
            for n in m.node_tree.nodes:
                if n.type == "BSDF_PRINCIPLED":
                    md["base"] = [round(v,3) for v in n.inputs["Base Color"].default_value]
                    md["metallic"] = round(n.inputs["Metallic"].default_value,3)
                    md["rough"] = round(n.inputs["Roughness"].default_value,3)
                    try:
                        md["emis"] = [round(v,3) for v in n.inputs["Emission Color"].default_value]
                        md["emis_str"] = round(n.inputs["Emission Strength"].default_value,3)
                    except Exception:
                        pass
        out["materials"].append(md)
    # compositor
    try:
        out["use_nodes"] = sc.use_nodes
        if sc.use_nodes:
            out["compositor"] = [n.type + ":" + n.name for n in sc.node_tree.nodes]
    except Exception as e:
        out["comp_err"] = str(e)
    cam = sc.camera
    if cam:
        out["camera"] = {"name": cam.name, "loc": [round(v,3) for v in cam.location],
                         "rot": [round(v,3) for v in cam.rotation_euler],
                         "lens": cam.data.lens, "type": cam.data.type}
        if cam.animation_data and cam.animation_data.action:
            act = cam.animation_data.action
            try:
                pts = []
                for fc in act.fcurves:
                    kp = [(round(k.co[0],1), round(k.co[1],3)) for k in fc.keyframe_points]
                    pts.append({"dp": fc.data_path, "idx": fc.array_index, "kp": kp})
                out["camera"]["curves"] = pts
            except Exception as e:
                out["camera"]["curve_err"] = str(e)
    return out

print("=== INSPECT START ===")
print(json.dumps(dump(), ensure_ascii=False, indent=1))
print("=== INSPECT END ===")
