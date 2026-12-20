# -*- coding: utf-8 -*-
import cv2, numpy as np, json, os

SRC = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\whale.png"
OUT = r"E:\<workspace>\projects\jarvis-splash\src\boot\assets\whale-contour.json"

img = cv2.imread(SRC, cv2.IMREAD_UNCHANGED)
print("shape", img.shape)
if img.shape[2] == 4:
    rgb = img[:, :, :3]
    alpha = img[:, :, 3].astype(np.float32) / 255.0
else:
    rgb = img
    alpha = np.ones(img.shape[:2], np.float32)

gray = cv2.cvtColor(rgb, cv2.COLOR_BGR2GRAY).astype(np.float32) / 255.0
mask = ((gray > 0.22) & (alpha > 0.3)).astype(np.uint8) * 255

contours, _ = cv2.findContours(mask, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
contours = sorted(contours, key=cv2.contourArea, reverse=True)
print("contours", len(contours))

def resample(contour, n):
    pts = contour.reshape(-1, 2).astype(np.float64)
    if len(pts) < 4:
        return pts
    # 闭合
    pts = np.vstack([pts, pts[0]])
    d = np.sqrt(((pts[1:] - pts[:-1]) ** 2).sum(axis=1))
    s = np.concatenate([[0], np.cumsum(d)])
    total = s[-1]
    if total <= 0:
        return pts[:-1]
    targets = np.linspace(0, total, n, endpoint=False)
    out = []
    for t in targets:
        i = np.searchsorted(s, t, side='right') - 1
        i = max(0, min(i, len(pts) - 2))
        seg = s[i + 1] - s[i]
        f = 0.0 if seg <= 0 else (t - s[i]) / seg
        p = pts[i] + (pts[i + 1] - pts[i]) * f
        out.append([float(p[0]), float(p[1])])
    return np.array(out)

result = {"w": int(img.shape[1]), "h": int(img.shape[0]), "loops": []}

# 主轮廓 480 点，再做一条内部轮廓（眼睛/嘴的洞）
main_n = 480
res = resample(contours[0], main_n)
result["loops"].append({"name": "outer", "points": res.tolist()})

if len(contours) > 1:
    for idx, c in enumerate(contours[1:4]):
        if cv2.contourArea(c) < 500:
            continue
        r2 = resample(c, 200)
        result["loops"].append({"name": "inner" + str(idx), "points": r2.tolist()})

with open(OUT, "w", encoding="utf-8") as f:
    json.dump(result, f)
print("loops", len(result["loops"]), "pts", [len(l["points"]) for l in result["loops"]])
print("saved", OUT, os.path.getsize(OUT))
