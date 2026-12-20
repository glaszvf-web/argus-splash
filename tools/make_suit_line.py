# -*- coding: utf-8 -*-
import cv2, numpy as np, os

SRC = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\hud\armor-hud.png"
DST = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\hud\suit-line.png"

img = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
print("src", img.shape)
if img.shape[2] == 4:
    rgb = img[..., :3].astype(np.float32)
    alpha = img[..., 3]
else:
    rgb = img.astype(np.float32)
    alpha = (rgb.max(axis=2) > 12).astype(np.uint8) * 255

gray = cv2.cvtColor(rgb.astype(np.uint8), cv2.COLOR_BGR2GRAY)
# 先把暗背景压掉，只留亮的甲片边缘
g = cv2.GaussianBlur(gray, (3, 3), 0)
edges = cv2.Canny(g, 18, 55)

# 膨胀一点点，让线在小尺寸下也看得见
k = np.ones((2, 2), np.uint8)
edges = cv2.dilate(edges, k, iterations=1)

h, w = edges.shape
out = np.zeros((h, w, 4), np.uint8)
out[..., 0] = 255     # B
out[..., 1] = 214     # G
out[..., 2] = 170     # R  -> 青白
out[..., 3] = np.where(edges > 0, 235, 0).astype(np.uint8)

cv2.imwrite(DST, out)
print("saved", DST, out.shape)
