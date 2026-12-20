# -*- coding: utf-8 -*-
"""
反应堆专用后期：比星云那套更克制。
星云是发光的丝，需要能把丝提起来的 bloom；反应堆是深蓝金属盘，
同样参数会把外壳提成一片蓝灰糊。这里单独一套：

  gamma 1.46  中间调压得更狠，盘面读成深靛玻璃
  hot 0.52    只有灯带/内沿/青弧发光
  glow 0.40   光晕收一圈，不糊到盘面上
  sat 1.30    饱和度只抬一点，避免蓝灰翻白

用法：python tools/post_rx.py <src_dir> <dst_dir>
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1]
DST = sys.argv[2]
os.makedirs(DST, exist_ok=True)

W, H = 1600, 900


def build_vignette(w, h, strength=0.30, power=2.0):
    ys, xs = np.mgrid[0:h, 0:w]
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    r = np.sqrt(((xs - cx) / cx) ** 2 + ((ys - cy) / cy) ** 2) / 1.4142
    v = 1.0 - strength * (r ** power)
    return np.clip(v, 0, 1)[..., None].astype(np.float32)


def blur(arr, radius):
    u8 = (np.clip(arr, 0, 1) * 255.0).astype(np.uint8)
    img = Image.fromarray(u8).filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(img).astype(np.float32) / 255.0


VIG = build_vignette(W, H, 0.20)


def process(path, out_path):
    im = Image.open(path).convert("RGBA")
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255.0
    rgb = np.clip(a[..., :3], 0, 1) ** 1.04
    alpha = a[..., 3:4]

    lum = rgb.max(axis=2, keepdims=True)
    hot = np.clip((lum - 0.42) / 0.40, 0, 1) ** 1.12
    hot_rgb = rgb * hot

    glow = 0.55 * blur(hot_rgb, 5) + 0.45 * blur(hot_rgb, 26)
    out = rgb * 1.42 + glow * 0.70
    out = out * VIG

    out[..., 0] *= 0.985
    out[..., 2] *= 1.012
    gray = (out[..., 0] * 0.299 + out[..., 1] * 0.587 + out[..., 2] * 0.114)[..., None]
    out = gray + (out - gray) * 1.26
    out = out + np.array([0.0006, 0.0020, 0.0068], dtype=np.float32)

    hi = out > 0.90
    out[hi] = 0.90 + (out[hi] - 0.90) * 0.62
    out = np.clip(out, 0, 1)

    res = np.concatenate([out, alpha], axis=2)
    Image.fromarray((res * 255.0).astype(np.uint8)).save(out_path)


files = sorted(f for f in os.listdir(SRC) if f.lower().endswith(".png"))
for i, f in enumerate(files):
    process(os.path.join(SRC, f), os.path.join(DST, f))
    if i % 48 == 0:
        print("processed", i, f, flush=True)
print("DONE", len(files))


