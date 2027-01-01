#!/usr/bin/env python3
"""Fabrique la matière de l'interface : pierre peinte, cadres et plaques de bronze, coups de pinceau.
Tout est calculé (relief -> éclairage -> lissage « peinture »), sans image externe.
Usage : python3 tools/build_board.py <assets/ui>"""
import sys
import cv2
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ni

out = sys.argv[1]
R = np.random.default_rng(12)
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
mix = lambda a, b, t: a * (1 - t) + b * t
rgb = lambda s: np.array([int(s[i:i + 2], 16) for i in (1, 3, 5)]) / 255


def noise(h, w, cell, oct=5, gain=0.55, stretch=1.0):
    r, amp, tot = np.zeros((h, w)), 1, 0
    for _ in range(oct):
        gh, gw = max(2, int(h / cell)) + 3, max(2, int(w / (cell * stretch))) + 3
        g = R.random((gh, gw)).astype("float32")
        big = cv2.resize(g, (int(gw * max(1, cell * stretch)) + 1, int(gh * max(1, cell)) + 1), interpolation=cv2.INTER_CUBIC)
        r += amp * cv2.resize(big, (max(w, big.shape[1]), max(h, big.shape[0])))[:h, :w]
        tot += amp; amp *= gain; cell = max(1, cell / 2)
    r /= tot
    return (r - r.min()) / (r.max() - r.min())


def paint(img, k=4):
    """Filtre de Kuwahara adouci : chaque pixel penche vers le voisinage le plus calme, d'où l'aspect « coup de pinceau »."""
    lum = img[..., :3].mean(2)
    sig = k / 2
    g = lambda c: cv2.GaussianBlur(c, (0, 0), sig)
    m, m2 = g(lum), g(lum * lum)
    var = np.maximum(m2 - m * m, 0) + 2e-5
    col = np.dstack([g(img[..., i]) for i in range(3)])
    num, den = np.zeros_like(col), np.zeros(lum.shape)
    for t in range(8):
        dx, dy = np.cos(t * np.pi / 4) * k * 0.9, np.sin(t * np.pi / 4) * k * 0.9
        M = np.float32([[1, 0, dx], [0, 1, dy]])
        sh = lambda c: cv2.warpAffine(c, M, (lum.shape[1], lum.shape[0]), borderMode=cv2.BORDER_REPLICATE)
        w = sh(var) ** -3.0
        num += sh(col) * w[..., None]; den += w
    return num / den[..., None]


def ramp(v, stops):
    xs = [s[0] for s in stops]; cs = np.array([rgb(s[1]) for s in stops])
    return np.dstack([np.interp(v, xs, cs[:, i]) for i in range(3)])


GOLD = [(0, "#120803"), (0.22, "#3d210c"), (0.45, "#8a5520"), (0.66, "#d09a45"), (0.84, "#f6d58a"), (1, "#fffbe6")]
BRONZE = [(0, "#090607"), (0.25, "#2a1a14"), (0.5, "#5f4026"), (0.72, "#a77a45"), (0.9, "#e0bd80"), (1, "#fff3d0")]
IRON = [(0, "#070406"), (0.25, "#260f14"), (0.5, "#5b1f26"), (0.72, "#a8453f"), (0.9, "#eb9a7e"), (1, "#ffe9d8")]
SLATE = [(0, "#04050b"), (0.3, "#10142a"), (0.55, "#232a4c"), (0.78, "#4a557f"), (0.93, "#95a3c8"), (1, "#eef3ff")]


def relief(hmap, stops, depth=5.0, base=0.44, grain=0.1, light=(-0.45, -0.75, 0.6)):
    """Éclaire une carte de hauteur comme un métal martelé."""
    h, w = hmap.shape
    hm = hmap + (noise(h, w, 14, 4) - 0.5) * grain
    gy, gx = np.gradient(cv2.GaussianBlur(hm, (0, 0), 0.8))
    n = np.dstack([-gx * depth, -gy * depth, np.ones_like(hm)]); n /= np.linalg.norm(n, axis=2, keepdims=True)
    L = np.array(light) / np.linalg.norm(light)
    dif = (n @ L)
    spec = np.clip(n @ (lambda v: v / np.linalg.norm(v))(L + [0, 0, 1]), 0, 1) ** 24
    ao = np.clip((hm - cv2.GaussianBlur(hm, (0, 0), 7)) * 1.5, -0.35, 0.2)
    v = base + (dif - L[2]) * 0.62 + spec * 0.28 - 0.18 + ao + (noise(h, w, 40, 4) - 0.5) * 0.22
    return ramp(np.clip(v, 0, 1), stops)


def save(name, c, a=None, size=None, q=86):
    im = np.clip(c, 0, 1)
    if a is not None:
        im = np.dstack([im, np.clip(a, 0, 1)])
    p = Image.fromarray((im * 255).astype("uint8"))
    if size:
        p = p.resize(size, Image.LANCZOS)
    p.save(f"{out}/{name}.webp", quality=q, alpha_quality=90, method=6)


def draw(w, h, f, S=3):
    im = Image.new("L", (w * S, h * S), 0); f(ImageDraw.Draw(im), S)
    return np.asarray(im.resize((w, h), Image.LANCZOS)) / 255


def chamfer(x0, y0, x1, y1, c):
    return [(x0 + c, y0), (x1 - c, y0), (x1, y0 + c), (x1, y1 - c), (x1 - c, y1), (x0 + c, y1), (x0, y1 - c), (x0, y0 + c)]


# ---------- Sol du temple : ardoise peinte, veines d'or ----------
def stone(name, tint, vein, glow):
    w, h = 820, 1640
    n1, n2 = noise(h, w, 190, 6), noise(h, w, 60, 5)
    wx, wy = (noise(h, w, 120, 4) - 0.5) * 150, (noise(h, w, 120, 4) - 0.5) * 150
    yy, xx = np.mgrid[0:h, 0:w].astype("float32")
    pts = np.column_stack([R.random(24) * (w + 300) - 150, R.random(24) * (h + 300) - 150])
    d = np.sort(np.stack([np.hypot(xx + wx - a, yy + wy - b) for a, b in pts]), 0)
    edge = d[1] - d[0]
    hm = n1 * 1.1 + n2 * 0.35 + step(0, 16, edge) * 0.5
    c = relief(hm, tint, depth=12, base=0.43, grain=0.34)
    c = paint(paint(c, 9), 5)
    # grand cercle gravé au centre, rappel du dos des cartes
    def circ(D, S):
        cx, cy = w / 2 * S, h * 0.47 * S
        for r, t in ((376, 5), (312, 4), (150, 4)):
            D.ellipse([cx - r * S, cy - r * S, cx + r * S, cy + r * S], outline=255, width=t * S)
        k = 30
        for i in range(k):  # frise grecque enroulée sur l'anneau
            a0 = i * 2 * np.pi / k; q = 2 * np.pi / k
            P = [(0, 0), (0, 1), (.82, 1), (.82, .28), (.34, .28), (.34, .62), (.56, .62)]
            D.line([(cx + (324 + 40 * v) * S * np.cos(a0 + u * q), cy + (324 + 40 * v) * S * np.sin(a0 + u * q)) for u, v in P], fill=255, width=5 * S, joint="curve")
    e = draw(w, h, circ, 2) * (0.3 + 0.7 * step(0.25, 0.6, n2))
    gy = np.gradient(cv2.GaussianBlur(e, (0, 0), 1.1), axis=0)
    c = c * (1 - 0.5 * e[..., None]) + np.clip(-gy, 0, 1)[..., None] * rgb(vein) * 0.55
    wide = 2.2 + 4.5 * noise(h, w, 90, 3) ** 2
    v = (1 - step(wide * 0.6, wide, edge)) * step(0.4, 0.6, noise(h, w, 170, 3))
    gold = GOLD if vein != "#ff5a3a" else [(0, "#4a0a06"), (0.5, "#ff4a1e"), (1, "#ffe08a")]
    c *= (1 - 0.5 * cv2.GaussianBlur(np.roll(v, 2, 0), (0, 0), 1.6))[..., None]
    c = mix(c, ramp(np.clip(0.62 + (noise(h, w, 22, 3) - 0.5) * 0.9, 0, 1), gold), v[..., None])
    c += cv2.GaussianBlur(v, (0, 0), 16)[..., None] * rgb(vein) * 0.5
    r = np.hypot((xx - w / 2) / (w * 0.72), (yy - h * 0.45) / (h * 0.56))
    c *= (1.2 - 0.85 * step(0.2, 1.15, r))[..., None]
    c += (rgb(glow) * 0.16)[None, None] * (1 - step(0, 0.95, r))[..., None]
    save(name, c, q=74)


SL2 = [(0, "#05060d"), (0.3, "#0f1430"), (0.55, "#1f2950"), (0.78, "#3c4c80"), (0.93, "#7f92c4"), (1, "#dfe8ff")]
BL2 = [(0, "#080205"), (0.3, "#220a14"), (0.55, "#431424"), (0.78, "#74283a"), (0.93, "#b86a6a"), (1, "#ffdccc")]
stone("stone", SL2, "#e3b45c", "#3a5ab0")
stone("stone-blood", BL2, "#ff5a3a", "#a01830")


# ---------- Cadres (découpe en neuf) ----------
def frame(name, stops, n=216, m=7, K=2):
    N = n * K
    dr = lambda f: draw(N, N, lambda D, S: f(D, S * K), 2)
    pol = lambda k, c: [(k + x, k + y) for x, y in chamfer(0, 0, n - 2 * k, n - 2 * k, c)]
    sc = lambda P, S: [(x * S, y * S) for x, y in P]
    def body(D, S):
        D.polygon(sc(pol(m, 4), S), fill=255); D.polygon(sc(pol(m + 10, 4), S), fill=0)
    def groove(D, S):
        P = pol(m + 5, 4); D.line(sc(P + P[:2], S), fill=255, width=int(1.6 * S))
    def inner(D, S):
        P = pol(m + 15, 3); D.line(sc(P + P[:2], S), fill=255, width=2 * S)
    def each(D, S, f):
        for fx in (0, 1):
            for fy in (0, 1):
                f(lambda x, y: ((n - x if fx else x) * S, (n - y if fy else y) * S))
    def plate(D, S):  # équerre pleine
        each(D, S, lambda q: D.polygon([q(*p) for p in [(2, 2), (52, 2), (58, 8), (58, 14), (50, 22), (30, 22), (22, 30), (22, 50), (14, 58), (8, 58), (2, 52)]], fill=255))
    def key(D, S):  # grecque gravée dans l'équerre
        def one(q):
            D.line([q(*p) for p in [(50, 12), (12, 12), (12, 50)]], fill=255, width=int(2.4 * S), joint="curve")
            x, y = q(15, 15); r = 5.5 * S; D.ellipse([x - r, y - r, x + r, y + r], fill=255)
        each(D, S, one)
    a, b, c, g, k = map(dr, (body, inner, plate, groove, key))
    B = lambda x, s: cv2.GaussianBlur(x, (0, 0), s * K)
    hm = np.maximum.reduce([B(a, 1.1) * 0.8, B(b, 0.6) * 0.5, B(c, 1.1) * 1.05]) - B(g, 0.6) * 0.4 * (1 - c) - B(k, 0.7) * 0.5
    alpha = np.maximum.reduce([a, b * 0.85, c])
    col = paint(relief(hm * K, stops, depth=4.6, base=0.5, grain=0.16), 3)
    sh = B(alpha, 3) * 0.8
    A = alpha + sh * (1 - alpha)
    save(name, col * (alpha / np.maximum(A, 1e-4))[..., None], A, (n, n), q=90)


frame("frame-gold", GOLD); frame("frame-iron", IRON); frame("frame-bronze", BRONZE)


# ---------- Plaques des boutons ----------
def plaque(name, rim, face, n=240, h=120, base=0.5):
    def sil(k, c):
        return draw(n, h, lambda D, S: D.polygon([(x * S, y * S) for x, y in chamfer(k, k, n - k, h - k, c)], fill=255))
    o, i1, i2, i3 = sil(5, 20), sil(13, 15), sil(18, 12), sil(21, 11)
    yy = np.mgrid[0:h, 0:n][0] / h
    hr = cv2.GaussianBlur(o * 0.9 - i1 * 0.5 + i2 * 0.25 - i3 * 0.25, (0, 0), 1.5)
    c = relief(hr, rim, depth=7)
    f = relief(cv2.GaussianBlur(i1, (0, 0), 4) * 0.5, face, depth=5, base=base, grain=0.16) * (1.18 - 0.42 * yy)[..., None]
    c = mix(c, f, cv2.GaussianBlur(i1, (0, 0), 0.7)[..., None])
    line = np.clip(i2 - i3, 0, 1)
    c = mix(c, c * 0.45 + ramp(np.full((h, n), 0.8), rim) * 0.35, (line * 0.9)[..., None])
    sh = np.roll(cv2.GaussianBlur(o, (0, 0), 3), 3, 0) * 0.8
    A = o + sh * (1 - o)
    save(name, paint(c, 2) * (o / np.maximum(A, 1e-4))[..., None], A)


plaque("btn-gold", GOLD, GOLD, base=0.66)
plaque("btn-dark", BRONZE, SLATE, base=0.34)
plaque("btn-red", IRON, IRON, base=0.42)


# ---------- Anneaux et jetons ----------
def disc(n, r):
    yy, xx = np.mgrid[0:n, 0:n] + 0.5
    return 1 - step(r - 0.9, r + 0.9, np.hypot(xx - n / 2, yy - n / 2))


def ring(name, stops, n=440, face=None, motif=None):
    c0 = n / 2
    def key(D, S):
        k = 14
        for i in range(k):
            a0, q = i * 2 * np.pi / k, 2 * np.pi / k
            P = [(0, 0), (0, 1), (.8, 1), (.8, .25), (.34, .25), (.34, .64), (.5, .64)]
            D.line([((c0 + (163 + 26 * v) * np.cos(a0 + u * q)) * S, (c0 + (163 + 26 * v) * np.sin(a0 + u * q)) * S) for u, v in P], fill=255, width=7 * S, joint="curve")
    o, i = disc(n, 212), disc(n, 150)
    hm = cv2.GaussianBlur(o * 0.9 - disc(n, 200) * 0.3 + disc(n, 158) * 0.3, (0, 0), 2.4) + cv2.GaussianBlur(draw(n, n, key, 2), (0, 0), 1.5) * 0.45
    c = relief(hm * 2, stops, depth=4.6, base=0.52, grain=0.12)
    a = o - i if face is None else o
    if face is not None:
        yy, xx = np.mgrid[0:n, 0:n]
        dome = np.clip(1 - np.hypot(xx - c0, yy - c0) / 156, 0, 1) ** 0.5
        m = cv2.GaussianBlur(draw(n, n, lambda D, S: motif(D, S * 2), 2), (0, 0), 1.6)
        f = relief(dome * 1.2, face, depth=7, base=0.52) * (1 - 0.6 * np.roll(cv2.GaussianBlur(m, (0, 0), 7), 5, 0))[..., None]
        f = mix(f, relief(m * 2.4, GOLD, depth=5, base=0.74), step(0.3, 0.6, m)[..., None])
        c = mix(c, f, i[..., None])
    save(name, paint(c, 2.5), a, (n // 2, n // 2))


BOLT = [(124, 46), (78, 118), (106, 118), (92, 176), (146, 96), (116, 96), (136, 46)]
HOUR = [(74, 52), (146, 52), (146, 64), (117, 110), (146, 156), (146, 168), (74, 168), (74, 156), (103, 110), (74, 64)]
ring("ring", GOLD); ring("ring-iron", IRON)
ring("token-me", GOLD, face=SL2, motif=lambda D, S: D.polygon([(x * S, y * S) for x, y in BOLT], fill=255))
ring("token-foe", IRON, face=BL2, motif=lambda D, S: D.polygon([(x * S, y * S) for x, y in HOUR], fill=255))


# ---------- Coups de pinceau (masques) ----------
def brush(name, w, h, seed):
    global R
    R = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:h, 0:w].astype("float32")
    u, v = xx / w, yy / h
    hair = noise(h, w, 7, 3, stretch=46)
    rough = noise(h, w, 26, 4, stretch=3)
    bend = (noise(h, w, 260, 2, stretch=2) - 0.5) * 0.14
    body = 1 - np.abs((v + bend - 0.5) * 2) ** 1.5 * 1.18
    ends = step(0.0, 0.16, u - (hair - 0.5) * 0.16) * (1 - step(0.72, 1.02, u + (hair - 0.5) * 0.34))
    f = body * 0.9 + (rough - 0.5) * 0.5 - (1 - ends) * 1.5 - step(0.5, 1, u) * np.clip(hair - 0.45, 0, 1) * 1.5 + 0.12
    a = step(0.27, 0.34, f)
    for _ in range(26):  # éclaboussures
        x, y, r = w * R.random(), h * (0.5 + (R.random() - 0.5) * 0.96), 1 + R.random() ** 4 * 7
        a = np.maximum(a, 1 - step(r - 0.8, r + 0.8, np.hypot((xx - x) * 0.7, yy - y)))
    a[:2] = a[-2:] = 0; a[:, :2] = a[:, -2:] = 0
    save(name, np.ones((h, w, 3)), a)


brush("brush-1", 960, 210, 3); brush("brush-2", 960, 210, 8); brush("brush-3", 720, 120, 21)
# ---------- Repères de la fin des temps, découpés dans les cartes ----------
for nm, card, x, y, r in (("moon", "evenement-lune", 344, 301, 199), ("kere", "evenement-kere", 292, 296, 74)):
    im = np.asarray(Image.open(f"{out}/../cards/lg/{card}.webp").convert("RGB").crop((x - r, y - r, x + r, y + r)).resize((320, 320), Image.LANCZOS)) / 255
    save(nm, im, disc(320, 158))
print("ok")
