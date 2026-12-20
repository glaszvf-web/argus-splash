import sys
import numpy as np
from PIL import Image


def profile(path, cx=None, cy=None, bins=120):
    im = Image.open(path).convert("RGB")
    a = np.asarray(im).astype(np.float32) / 255.0
    h, w, _ = a.shape
    v = a[..., 0] * 0.299 + a[..., 1] * 0.587 + a[..., 2] * 0.114
    if cx is None:
        # 用高光质心找装置中心
        m = v > (v.max() * 0.55)
        ys, xs = np.nonzero(m)
        cx, cy = int(xs.mean()), int(ys.mean())
    pix = min(w, h)
    maxr = int(pix * 0.46)
    rows = []
    for r in range(6, maxr, 2):
        vals = []
        for deg in range(0, 360, 4):
            t = np.radians(deg)
            x = int(cx + r * np.cos(t))
            y = int(cy + r * np.sin(t))
            if 0 <= x < w and 0 <= y < h:
                vals.append(v[y, x])
        if vals:
            rows.append((r, float(np.mean(vals)), float(np.percentile(vals, 90))))
    return (w, h, cx, cy), rows


def main():
    for p in sys.argv[1:]:
        meta, rows = profile(p)
        w, h, cx, cy = meta
        print("=" * 60)
        print(p, "size", w, h, "center", cx, cy)
        rs = [r for r, _, _ in rows]
        r0 = rs[0]
        print("radius_pct  r_px   mean   p90")
        for r, m, p9 in rows:
            if r % 10 < 2:
                print("%6.1f%%  %4d  %.3f  %.3f  %s" % (
                    100.0 * r / (min(w, h) / 2.0), r, m, p9, "#" * int(m * 60)))
        # 找亮峰（灯带环）
        peaks = []
        for i in range(2, len(rows) - 2):
            if rows[i][1] > rows[i - 1][1] and rows[i][1] >= rows[i + 1][1] and rows[i][1] > 0.35:
                peaks.append(rows[i])
        print("peaks (r_px, mean, p90, pct_of_half):")
        for r, m, p9 in peaks:
            print("   %4d  %.3f  %.3f   %.1f%%" % (r, m, p9, 100.0 * r / (min(w, h) / 2.0)))


if __name__ == "__main__":
    main()
