import sys
from PIL import Image, ImageDraw

CELL = (860, 500)
LAB = 34


def fit(path):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    s = min(CELL[0] / w, CELL[1] / h)
    im = im.resize((int(w * s), int(h * s)), Image.LANCZOS)
    canvas = Image.new("RGB", CELL, (6, 8, 12))
    canvas.paste(im, ((CELL[0] - im.size[0]) // 2, (CELL[1] - im.size[1]) // 2))
    return canvas


def main(ref1, mine1, ref2, mine2, out):
    a, b = fit(ref1), fit(mine1)
    c, d = fit(ref2), fit(mine2)
    W = CELL[0] * 2 + 24
    H = (CELL[1] + LAB) * 2 + 36
    img = Image.new("RGB", (W, H), (4, 5, 8))
    img.paste(a, (8, LAB + 8))
    img.paste(b, (CELL[0] + 16, LAB + 8))
    img.paste(c, (8, LAB * 2 + CELL[1] + 20))
    img.paste(d, (CELL[0] + 16, LAB * 2 + CELL[1] + 20))
    dr = ImageDraw.Draw(img)
    dr.text((10, 10), "REFERENCE A-5s", fill=(120, 220, 255))
    dr.text((CELL[0] + 18, 10), "MINE wide", fill=(255, 190, 90))
    dr.text((10, LAB + CELL[1] + 22), "REFERENCE D-2s", fill=(120, 220, 255))
    dr.text((CELL[0] + 18, LAB + CELL[1] + 22), "MINE close", fill=(255, 190, 90))
    img.save(out, quality=94)
    print("ok", out, img.size)


if __name__ == "__main__":
    main(*sys.argv[1:6])
