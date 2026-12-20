# -*- coding: utf-8 -*-
import cv2, numpy as np

SRC = r"E:\<workspace>\projects\jarvis-splash\research\new-videos\A07_18.46s.png"
img = cv2.imread(SRC)
h, w = img.shape[:2]
print("frame", w, h)
gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

def blocks(name, x0f, x1f, thr=24, min_area=2500):
    x0, x1 = int(w*x0f), int(w*x1f)
    roi = gray[:, x0:x1]
    _, th = cv2.threshold(roi, thr, 255, cv2.THRESH_BINARY)
    k = np.ones((9, 9), np.uint8)
    th = cv2.morphologyEx(th, cv2.MORPH_CLOSE, k)
    n, lab, stats, cent = cv2.connectedComponentsWithStats(th)
    out = []
    for i in range(1, n):
        x, y, ww, hh, area = stats[i]
        if area < min_area or ww < 40 or hh < 20:
            continue
        out.append((x + x0, y, ww, hh))
    out.sort(key=lambda b: b[1])
    print(name, len(out))
    for (x, y, ww, hh) in out:
        print("  x=%.3f y=%.3f w=%.3f h=%.3f   (px %d %d %d %d)" %
              (x / w, y / h, ww / w, hh / h, x, y, ww, hh))

blocks("RIGHT", 0.72, 1.0)
blocks("LEFT",  0.0, 0.24)
