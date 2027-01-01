#!/usr/bin/env python3
"""Convertit les PNG sources en WebP pour le jeu.
Usage : python3 -I tools/build_assets.py <dossier Cartes PNG> <dossier assets>"""
import os, re, sys, unicodedata
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

src, out = sys.argv[1], sys.argv[2]
RENAME = {
    "creature-hydre": "creature-hydre", "dieux-ephaistos": "dieu-hephaistos", "dieux-reha": "dieu-rhea",
    "domaineterre": "site-terre", "evenement-kere-de-chaos": "evenement-kere", "evenement-lune-de-sang": "evenement-lune",
    "titan-thetys": "titan-tethys", "4-element-sleeves": "element-sleeve", "sabliers": "sablier",
}

def slug(name):
    s = unicodedata.normalize("NFD", name[:-4])
    s = "".join(c for c in s if not unicodedata.combining(c)).lower()
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    s = re.sub(r"([a-z])(\d)$", r"\1-\2", s)
    if s in RENAME:
        return RENAME[s]
    s = re.sub(r"^\d+-", "", s)
    for a, b in (("dieux-", "dieu-"), ("carte-verso-", "verso-"), ("climat-", "domaine-"), ("sleeve-neutres-", "sleeve-"),
                 ("resurection-", "resurrection-")):
        if s.startswith(a):
            return b + s[len(a):]
    return re.sub(r"^domaine-", "site-", s)

def conv(f):
    im = Image.open(os.path.join(src, f)).convert("RGBA")
    a = im.getchannel("A")
    w, h = im.size
    if "leeve" in f and "Verso" not in f and "Element" not in f:
        # la pochette est un calque transparent : on cadre sur son liseré, pas sur l'ombre portée
        px = a.load()
        col = lambda x: sum(px[x, y] > 40 for y in range(h)) / h
        row = lambda y: sum(px[x, y] > 40 for x in range(w)) / w
        x0 = next(x for x in range(w) if col(x) > .75)
        x1 = next(x for x in range(w - 1, 0, -1) if col(x) > .75)
        y0 = next(y for y in range(h) if row(y) > .75)
        y1 = min(h, y0 + round((x1 - x0) * 1040 / 674))
        im = im.crop((x0, y0, x1 + 1, y1))
    else:
        im = im.crop(a.point(lambda v: 255 if v > 20 else 0).getbbox())
    s = slug(f)
    im.resize((674, 1040), Image.LANCZOS).save(f"{out}/cards/lg/{s}.webp", quality=80, method=5)
    im.resize((292, 450), Image.LANCZOS).save(f"{out}/cards/sm/{s}.webp", quality=78, method=5)
    return s

files = sorted(f for f in os.listdir(src) if f.lower().endswith(".png"))
with ThreadPoolExecutor(8) as ex:
    names = list(ex.map(conv, files))
assert len(set(names)) == len(files)
print(" ".join(names))
