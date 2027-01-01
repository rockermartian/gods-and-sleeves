"""Découpe les symboles imprimés sur les cartes pour les expliquer dans les règles (assets/sym/).

Usage : python tools/build_symbols.py   (numpy et opencv-python)
Le parchemin est uni : on le remplit depuis les bords, ce qui reste est le symbole.
"""
import os
import cv2
import numpy as np

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets')
OUT = os.path.join(ROOT, 'sym')
BAND = (66, 712, 608, 862)  # bande des pictogrammes


def load(name):
    im = cv2.imread(os.path.join(ROOT, 'cards', 'lg', name + '.webp'), cv2.IMREAD_UNCHANGED)
    return im[..., :3]


def parts(name, tol=5, box=BAND):
    x0, y0, x1, y1 = box
    c = load(name)[y0:y1, x0:x1].copy()
    h, w = c.shape[:2]
    g, m = cv2.bilateralFilter(c, 7, 22, 5), np.zeros((h + 2, w + 2), np.uint8)
    seeds = [(x, y) for x in range(0, w, 6) for y in (0, h - 1)] + [(x, y) for y in range(0, h, 6) for x in (0, w - 1)]
    for x, y in seeds:
        if not m[y + 1, x + 1]:
            cv2.floodFill(g.copy(), m, (x, y), 0, (tol,) * 3, (tol,) * 3, 4 | cv2.FLOODFILL_MASK_ONLY | (255 << 8))
    fg = cv2.morphologyEx((m[1:-1, 1:-1] == 0).astype(np.uint8), cv2.MORPH_OPEN, np.ones((5, 5)))
    k, lab, st, _ = cv2.connectedComponentsWithStats(fg, connectivity=8)
    out = []
    for i in range(1, k):
        x, y, a, b, s = st[i]
        if s > 350 and b > 24 and x > 2 and y > 2 and x + a < w - 2 and y + b < h - 2:
            out.append((x, (lab == i).astype(np.uint8)))
    return c, [q for _, q in sorted(out, key=lambda t: t[0])]


def save(key, c, mask, height=120, x0=None):
    if x0 is not None:
        mask = mask.copy()
        mask[:, :x0] = 0
    ys, xs = np.nonzero(mask)
    t, b, l, r = max(0, ys.min() - 1), ys.max() + 2, max(0, xs.min() - 1), xs.max() + 2
    a = cv2.GaussianBlur(mask.astype(np.float32), (3, 3), 0)[t:b, l:r]
    rgba = np.dstack([c[t:b, l:r], (a * 255).astype(np.uint8)])
    if rgba.shape[0] > height:
        k = height / rgba.shape[0]
        rgba = cv2.resize(rgba, None, fx=k, fy=k, interpolation=cv2.INTER_AREA)
    cv2.imwrite(os.path.join(OUT, key + '.webp'), rgba, [cv2.IMWRITE_WEBP_QUALITY, 88])


def disc(key, name, cx, cy, r):
    im = load(name)
    m = np.zeros(im.shape[:2], np.uint8)
    cv2.circle(m, (cx, cy), r, 1, -1)
    save(key, im, m)


def main():
    os.makedirs(OUT, exist_ok=True)
    take = {  # clé : (carte, numéros des morceaux, tolérance)
        'moi': ('dieu-rhea', [0], 5), 'lui': ('dieu-ares', [0], 5), 'tous': ('dieu-zeus', [0], 5),
        'pioche-element': ('dieu-hestia', [1], 5), 'pioche-allie': ('dieu-hestia', [3], 5),
        'visible-allie': ('dieu-hephaistos', [1], 5), 'visible-element': ('dieu-hephaistos', [3], 5),
        'vol': ('dieu-ares', [1], 5), 'main-perdue': ('dieu-zeus', [1], 5), 'echange-mains': ('dieu-poseidon', [1], 2.5),
        'reprendre': ('creature-chimere', [1], 5), 'ressusciter': ('resurrection-1', [0], 5),
        'riviere-element': ('creature-dragon', [0], 5), 'riviere-mythologie': ('creature-lion', [0], 5),
        'echange-allie': ('legende-nymphe-1', [1], 5), 'rejouez': ('dieu-rhea', [1], 5),
        'perd': ('dieu-ares', [3], 5), 'poison': ('poison-terre', [0, 1, 2, 3], 5), 'sleevez': ('site-terre', [1], 5),
        'domaine': ('domaine-terre', [0], 5), 'garde-heros': ('creature-cerbere', [1], 5), 'garde-creature': ('heros-sirene', [1], 5),
        'garde-double': ('heros-ulysse', [0], 5), 'defausse-heros': ('creature-lycaon', [0], 5),
        'defausse-legende': ('creature-typhon', [1], 5), 'defausse-tous': ('titan-japet', [1], 5),
    }
    for key, (card, idx, tol) in take.items():
        c, p = parts(card, tol)
        save(key, c, np.clip(sum(p[i] for i in idx), 0, 1).astype(np.uint8))
    c, p = parts('creature-cerbere')
    save('brule', c, p[0], x0=173)
    # le losange violet se confond avec le parchemin sombre : on lui prête le contour du losange bleu
    _, q = parts('creature-lycaon')
    c = load('heros-griffon')[712:900, 66:608]
    ys, xs = np.nonzero(q[0])
    m = np.zeros(c.shape[:2], np.uint8)
    dx, dy = 178 - xs.min(), 46 - ys.min()
    m[ys + dy, xs + dx] = 1
    save('defausse-creature', c, m)
    c = load('dieu-cronos')[776:868, 331:408]  # le sablier est blanc et turquoise : la couleur suffit
    b, g, r = [c[..., i].astype(int) for i in range(3)]
    save('sablier', c, cv2.morphologyEx(((np.minimum(np.minimum(b, g), r) > 165) | (g > r + 30)).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3))))
    c, p = parts('sleeve-divine-ares', 4, (290, 800, 598, 930))
    save('sleeve-divine', c, p[0])
    for fam, card in {'dieu': 'dieu-ares', 'creature': 'creature-cerbere', 'heros': 'heros-griffon', 'legende': 'legende-satyre-1', 'titan': 'titan-japet',
                      'lieu': 'domaine-feu', 'divin': 'element-divin-feu', 'event': 'evenement-midas'}.items():
        im = load(card)
        m = np.zeros(im.shape[:2], np.uint8)
        cv2.fillPoly(m, [np.array([[561, 122], [643, 122], [643, 246], [604, 272], [561, 246]])], 1)
        save('ruban-' + fam, im, m)
    for col, card in {'or': 'dieu-ares', 'violet': 'creature-cerbere', 'vert': 'legende-satyre-1', 'rouge': 'titan-japet', 'gris': 'evenement-midas'}.items():
        im = load(card)
        disc('pastille-' + col, card, 620, 983, 31)
    disc('identique', 'evenement-midas', 65, 67, 45)
    disc('valeur', 'dieu-zeus', 601, 70, 60)
    disc('valeur-x', 'legende-outre-tombe-1', 601, 70, 60)


if __name__ == '__main__':
    main()
