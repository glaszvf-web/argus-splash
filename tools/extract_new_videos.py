# -*- coding: utf-8 -*-
import cv2, os, sys

JOBS = [
    ("A", r"C:\Users\<user>\.dsh\attachments\v1\files\80\80e3bd3c98ea3dd36bab937a5cbbfcd9d6f4c684642f01f6359d822a3fbbb64c\7a807e658383d72d94dbc9166a2e4aef.mp4"),
    ("B", r"C:\Users\<user>\.dsh\attachments\v1\files\e7\e7ae34aacb2a878a312c352b63d85c18fb36790f1d5c8de2a486456d73aa80cb\42959e692f270d36d6561d4d4399aeba.mp4"),
    ("C", r"C:\Users\<user>\.dsh\attachments\v1\files\bd\bd1b836f5c2fec6b22c14f1203b10a9beef9f90524b17d30388a387efeb8f976\a5217e5b1c9d5d1aa711728e0396299a.mp4"),
]
OUT = r"E:\<workspace>\projects\jarvis-splash\research\new-videos"
os.makedirs(OUT, exist_ok=True)

N = 9
for tag, src in JOBS:
    if not os.path.exists(src):
        print("MISSING", tag, src); continue
    cap = cv2.VideoCapture(src)
    fps = cap.get(cv2.CAP_PROP_FPS) or 0
    total = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
    w = int(cap.get(cv2.CAP_PROP_FRAME_WIDTH) or 0)
    h = int(cap.get(cv2.CAP_PROP_FRAME_HEIGHT) or 0)
    dur = (total / fps) if fps else 0.0
    print("%s fps=%.2f frames=%d %dx%d dur=%.2fs" % (tag, fps, total, w, h, dur))
    for i in range(N):
        t = dur * i / (N - 1.0) if N > 1 else 0.0
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000.0)
        ok, frame = cap.read()
        if not ok:
            print("  fail at", t); continue
        p = os.path.join(OUT, "%s%02d_%05.2fs.png" % (tag, i, t))
        cv2.imwrite(p, frame)
    cap.release()
print("done ->", OUT)
