import sys
from PIL import Image, ImageDraw

CELL = (900, 506)


def fit(path, label):
    im = Image.open(path).convert("RGB")
    w, h = im.size
    s = min(CELL[0] / w, CELL[1] / h)
    im = im.resize((int(w * s), int(h * s)), Image.LANCZOS)
    c = Image.new("RGB", CELL, (4, 6, 10))
    c.paste(im, ((CELL[0] - im.size[0]) // 2, (CELL[1] - im.size[1]) // 2))
    d = ImageDraw.Draw(c)
    d.text((10, CELL[1] - 20), label, fill=(140, 215, 255))
    return c


def main(out, *pairs):
    cells = []
    for i in range(0, len(pairs), 2):
        cells.append(fit(pairs[i], pairs[i + 1]))
    cols = 2
    rows = (len(cells) + 1) // 2
    W = CELL[0] * cols + 16
    H = CELL[1] * rows + 16
    img = Image.new("RGB", (W, H), (3, 4, 7))
    for i, c in enumerate(cells):
        img.paste(c, (6 + (i % cols) * CELL[0], 6 + (i // cols) * CELL[1]))
    img.save(out, quality=95)
    print("ok", out, img.size)


if __name__ == "__main__":
    main(*sys.argv[1:])
