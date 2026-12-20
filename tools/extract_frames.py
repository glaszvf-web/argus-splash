# -*- coding: utf-8 -*-
import cv2, os

SRC = r"C:\Users\<user>\.dsh\attachments\v1\files\16\16def8d4da47f0435ae41ff4b38fd37c230d88c45712839b0606f83c19e495c0\5988d2bca11eb7287e912956314d50ad.mp4"
OUT = r"E:\<workspace>\projects\jarvis-splash\research\frames"
os.makedirs(OUT, exist_ok=True)

cap = cv2.VideoCapture(SRC)
fps = cap.get(cv2.CAP_PROP_FPS) or 0
total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
dur = (total / fps) if fps else 0.0
print("fps=%.2f frames=%d size=%dx%d dur=%.2fs" % (fps, total, w, h, dur))

n = 24
made = 0
for i in range(n):
    t = dur * i / (n - 1) if n > 1 else 0.0
    cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0)
    ok, frame = cap.read()
    if not ok:
        continue
    p = os.path.join(OUT, "f%02d_%05.2fs.png" % (i, t))
    cv2.imwrite(p, frame)
    made += 1
cap.release()
print("wrote", made, "frames to", OUT)
