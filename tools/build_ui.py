#!/usr/bin/env python3
"""Découpe les visuels d'interface (médaillons, pièces, couverture, icônes).
Usage : python3 -I tools/build_ui.py <couverture.jpg> <page2.jpg> <assets>"""
import sys
from PIL import Image, ImageDraw, ImageFilter
cover, page2, out = sys.argv[1:4]

def disc(im, cx, cy, r, size, hole=0):
    S = 4
    c = im.convert("RGB").crop((cx - r, cy - r, cx + r, cy + r)).resize((size, size), Image.LANCZOS)
    m = Image.new("L", (size * S, size * S), 0)
    d = ImageDraw.Draw(m)
    d.ellipse((S, S, size * S - S, size * S - S), fill=255)
    if hole:
        h = hole / r * size * S / 2; k = size * S / 2
        d.ellipse((k - h, k - h, k + h, k + h), fill=0)
    c.putalpha(m.resize((size, size), Image.LANCZOS))
    return c

for e in ("terre", "eau", "air", "feu", "foudre", "sleeve"):
    disc(Image.open(f"{out}/cards/lg/element-{e}.webp"), 337, 518, 165, 160).save(f"{out}/ui/el-{e}.webp", quality=88)
p2 = Image.open(page2)
for n, x, y in (("bronze", 172, 169), ("argent", 692, 169), ("or", 1211, 167)):
    disc(p2, x + 330, y + 2360, 147, 128, 46).save(f"{out}/ui/coin-{n}.webp", quality=88)
cv = Image.open(cover).convert("RGB")
k = cv.width / 1195
box = lambda *b: tuple(round(v * k) for v in b)
cv.crop(box(60, 40, 1128, 1405)).resize((1080, 1380), Image.LANCZOS).save(f"{out}/ui/cover.webp", quality=80)
face = cv.crop(box(440, 60, 940, 560))
for s in (192, 512):
    face.resize((s, s), Image.LANCZOS).save(f"{out}/ui/icon-{s}.png")
face.resize((180, 180), Image.LANCZOS).save(f"{out}/ui/apple-touch-icon.png")
# version « maskable » : plus de marge autour du visage
cv.crop(box(400, 40, 1000, 640)).resize((512, 512), Image.LANCZOS).save(f"{out}/ui/icon-maskable-512.png")
