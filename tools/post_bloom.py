# -*- coding: utf-8 -*-
"""
reactor 帧序列后期：光晕（两级 bloom）+ 暗角 + 冷色微调
用法：
  python tools/post_bloom.py <src_dir> <dst_dir> [start] [end]
文件名按 *_####.png 连号读取；输出同名 PNG。
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

SRC = sys.argv[1]
DST = sys.argv[2]
START = int(sys.argv[3]) if len(sys.argv) > 3 else None
END = int(sys.argv[4]) if len(sys.argv) > 4 else None

os.makedirs(DST, exist_ok=True)


def build_vignette(w, h, strength=0.34, power=2.0):
    ys, xs = np.mgrid[0:h, 0:w]
    cx, cy = (w - 1) / 2.0, (h - 1) / 2.0
    r = np.sqrt(((xs - cx) / cx) ** 2 + ((ys - cy) / cy) ** 2) / 1.4142
    v = 1.0 - strength * (r ** power)
    return np.clip(v, 0, 1)[..., None].astype(np.float32)


def blur(arr, radius):
    u8 = (np.clip(arr, 0, 1) * 255.0).astype(np.uint8)
    img = Image.fromarray(u8)
    img = img.filter(ImageFilter.GaussianBlur(radius=radius))
    return np.asarray(img).astype(np.float32) / 255.0


def process(path, out_path, W=1600, H=900):
    im = Image.open(path).convert("RGBA")
    if im.size != (W, H):
        im = im.resize((W, H), Image.LANCZOS)
    a = np.asarray(im).astype(np.float32) / 255.0
    rgb = a[..., :3]
    alpha = a[..., 3:4]

    # 玻璃盘压暗：raw 渲出来是一片中间调的灰蓝金属，像磨砂铁盘。
    # 参考片的盘子是「深靛玻璃」—— 中间调很深，只有灯带和齿环跳出来。
    # 所以先把整体走一遍 gamma，把 0.3~0.7 这段压下去，再叠 bloom，
    # 亮的部分因为已经接近 1 掉得很少，暗的玻璃被压成近黑蓝。
    rgb = np.clip(rgb, 0, 1) ** 1.26

    lum = rgb.max(axis=2, keepdims=True)
    # 高亮提取：只有超过阈值才发光，暗部不糊
    hot = np.clip((lum - 0.44) / 0.56, 0, 1) ** 1.28
    hot_rgb = rgb * hot

    b1 = blur(hot_rgb, 6)
    b2 = blur(hot_rgb, 30)
    glow = 0.55 * b1 + 0.45 * b2

    out = rgb + glow * 0.56
    out = out * VIGNETTE
    # 冷蓝倾向：蓝通道保留，红绿略压
    out[..., 0] *= 0.985
    out[..., 2] *= 1.020
    # 色彩分级：参考片是高饱和青蓝 + 抬起来的黑位（暗部不是死黑，是蓝雾）
    # 只靠材质调不出这个饱和度，必须在后期做一次统一的 sat/lift。
    gray = (out[..., 0] * 0.299 + out[..., 1] * 0.587 + out[..., 2] * 0.114)[..., None]
    out = gray + (out - gray) * 1.56
    out = out + np.array([0.0010, 0.0032, 0.0105], dtype=np.float32)
    out = out * 1.00
    # 高光软压缩：参考片灯带是亮，但不是一片死白（hot 占比要压住）
    hi = out > 0.86
    out[hi] = 0.86 + (out[hi] - 0.86) * 0.55
    out = np.clip(out, 0, 1)

    res = np.concatenate([out, alpha], axis=2)
    Image.fromarray((res * 255.0).astype(np.uint8)).save(out_path)


VIGNETTE = build_vignette(1600, 900)

files = sorted(f for f in os.listdir(SRC) if f.lower().endswith(".png"))
if START is not None:
    files = [f for f in files if START <= int(f.split("_")[-1].split(".")[0]) <= (END or 999999)]

for i, f in enumerate(files):
    process(os.path.join(SRC, f), os.path.join(DST, f))
    if i % 40 == 0:
        print("processed", i, f, flush=True)

print("DONE", len(files))





