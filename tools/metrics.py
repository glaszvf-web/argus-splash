# -*- coding: utf-8 -*-
"""把参考帧和自渲帧的「观感」量成数字，别再靠眼睛猜。"""
import sys
import numpy as np
from PIL import Image, ImageFilter

def load(path, crop=0.42):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    side = int(min(w, h) * crop)
    box = ((w - side) // 2, (h - side) // 2, (w + side) // 2, (h + side) // 2)
    im = im.crop(box).resize((512, 512), Image.LANCZOS)
    return np.asarray(im).astype(np.float32) / 255.0

def metrics(path, crop=0.42):
    rgb = load(path, crop)
    mx = rgb.max(axis=2); mn = rgb.min(axis=2)
    v = mx
    s = np.where(mx > 1e-6, (mx - mn) / np.maximum(mx, 1e-6), 0)
    gray = rgb.mean(axis=2)
    edges = np.asarray(Image.fromarray((gray * 255).astype(np.uint8)).filter(ImageFilter.FIND_EDGES)).astype(np.float32) / 255.0
    hue = np.zeros_like(v)
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    blueness = (b - (r + g) / 2)
    return {
        "V_mean": float(v.mean()),
        "V_p90": float(np.percentile(v, 90)),
        "dark_ratio": float((v < 0.16).mean()),
        "hot_ratio": float((v > 0.82).mean()),
        "S_mean": float(s.mean()),
        "blueness": float(blueness.mean()),
        "edge_mean": float(edges.mean()),
        "edge_p99": float(np.percentile(edges, 99)),
    }

if __name__ == "__main__":
    for p in sys.argv[1:]:
        m = metrics(p)
        print(p)
        for k, val in m.items():
            print("   %-10s %.4f" % (k, val))
