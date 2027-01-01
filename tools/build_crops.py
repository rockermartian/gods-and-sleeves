"""Calcule le cadrage des cartes recadrées (js/crops.js) : hauteur du visage pour les bandeaux, visage pour les jetons.

Usage : python tools/build_crops.py   (numpy et pillow)
Unités : pixels de la carte de 674 x 1040. Les exceptions ci-dessous ont été réglées à l'œil.
"""
import glob
import json
import os
import sys
import numpy as np
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_symbols import parts  # noqa: E402

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
TILE = (440, 110)   # largeur et bord gauche du bandeau : entre les médaillons et la valeur
TOKEN = 300         # largeur du jeton
FIX = {
    'creature-harpie': [190, 340, 180], 'creature-dragon': [90, 260, 80], 'creature-lion': [80, 260, 70], 'creature-typhon': [55, 300, 50],
    'dieu-hermes': [34, 300, 34], 'heros-achille': [44, 300, 40], 'titan-themis': [48, 302, 44], 'dieu-athena': [44, 350, 40],
    'evenement-ceos-1': [50, 300, 44], 'evenement-ceos-2': [50, 330, 44], 'evenement-mnemosyne-1': [60, 330, 50], 'evenement-mnemosyne-2': [60, 330, 50],
    'resurrection-1': [60, 330, 50], 'resurrection-2': [60, 330, 50], 'resurrection-3': [50, 330, 44], 'resurrection-4': [50, 330, 44],
    'legende-damnation-1': [210, 337, 180], 'legende-damnation-2': [200, 320, 170], 'legende-damnation-3': [240, 395, 220],
    'legende-nymphe-1': [270, 395, 260], 'legende-nymphe-2': [230, 380, 210], 'legende-nymphe-3': [260, 280, 240],
    'legende-outre-tombe-1': [200, 337, 180], 'legende-outre-tombe-2': [200, 337, 180], 'legende-outre-tombe-3': [190, 337, 170],
    'legende-satyre-1': [230, 320, 220], 'legende-satyre-2': [200, 360, 180], 'legende-satyre-3': [160, 395, 150],
    'domaine-feu': [200, 300, 180], 'domaine-air': [200, 337, 180],
    'poison-terre': [180, 337, 130], 'poison-eau': [180, 337, 130], 'poison-air': [180, 337, 130], 'poison-feu': [180, 337, 130], 'poison-foudre': [180, 337, 130],
}  # id : [haut du bandeau, centre x du jeton, haut du jeton]
BAND_FIX = {'heros-centaure': 730, 'heros-heracles': 741, 'heros-persee': 749, 'heros-sirene': 725, 'dieu-demeter': 746, 'dieu-apollon': 722}
SKIP = ('element-air', 'element-eau', 'element-feu', 'element-foudre', 'element-terre', 'element-sleeve', 'sleeve', 'verso', 'sablier')


def head(path):
    a = np.asarray(Image.open(path).convert('RGBA'))[..., 3] > 128
    rows = a.sum(1)
    top = int(np.argmax(rows > 34))
    band = a[top:top + 90]
    xs = np.nonzero(band.sum(0) > 12)[0]
    w = band.sum(0)[xs]
    return int((xs * w).sum() / w.sum()) + 22, top + 8


def band(k):
    """Haut de la bande de pictogrammes (112 px de haut), centrée sur les symboles."""
    if k in BAND_FIX:
        return BAND_FIX[k]
    _, p = parts(k)
    rows = [np.nonzero(m)[0] for m in p if 24 < np.nonzero(m)[1].mean() < 505]
    if not rows:
        return 730
    lo, hi = min(r.min() for r in rows), max(r.max() for r in rows)
    return int(max(712, min(790, 712 + (lo + hi) / 2 - 56)))


def main():
    out = {}
    for f in sorted(glob.glob(os.path.join(ROOT, 'assets/cards/lg/*.webp'))):
        k = os.path.basename(f)[:-5]
        if k.startswith(SKIP) and not k.startswith('element-divin'):
            continue
        cut = os.path.join(ROOT, 'assets/cut', k + '.webp')
        x, y = head(cut) if os.path.exists(cut) else (337, 150)
        v = [max(8, min(390, y - 26)), max(262, min(394, x)), max(8, y - 34)]
        out[k] = FIX.get(k, v) + [band(k)]
    with open(os.path.join(ROOT, 'js/crops.js'), 'w') as o:
        o.write('// Fichier généré par tools/build_crops.py. id : [haut du bandeau, centre x du jeton, haut du jeton, haut des pictogrammes]\n')
        o.write('export const CROP = ' + json.dumps(out, separators=(',', ':')) + ';\n')


if __name__ == '__main__':
    main()
