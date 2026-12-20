# -*- coding: utf-8 -*-
import cv2, numpy as np, sys
p = r"E:\<workspace>\projects\jarvis-splash\src\nebula\assets\whale.png"
img = cv2.imread(p, cv2.IMREAD_UNCHANGED)
print("shape", img.shape, "dtype", img.dtype)
if img.shape[2] == 4:
    b = img[:,:,0].astype(np.float32); g = img[:,:,1].astype(np.float32); r = img[:,:,2].astype(np.float32); a = img[:,:,3].astype(np.float32)/255.0
else:
    b = img[:,:,0].astype(np.float32); g = img[:,:,1].astype(np.float32); r = img[:,:,2].astype(np.float32); a = np.ones(img.shape[:2], np.float32)
luma = (r*0.299 + g*0.587 + b*0.114)/255.0
print("alpha min/max/mean", a.min(), a.max(), round(float(a.mean()),3))
print("luma min/max/mean", round(float(luma.min()),3), round(float(luma.max()),3), round(float(luma.mean()),3))
for thr in (0.15, 0.20, 0.22, 0.30):
    m = (a > 0.3) & (luma > thr)
    ys, xs = np.where(m)
    if len(xs):
        print("thr", thr, "px", int(m.sum()), "ratio", round(float(m.mean()),3), "bbox", int(xs.min()), int(ys.min()), int(xs.max()), int(ys.max()))
    else:
        print("thr", thr, "empty")
