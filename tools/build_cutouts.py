#!/usr/bin/env python3
"""Détoure les personnages des cartes et prépare leurs décors vides (effet de profondeur).
Outil de préparation : les modèles IS-Net (Apache 2.0, dépôt danielgatis/rembg) ne sont pas livrés avec le jeu.
Usage : python3 tools/build_cutouts.py <dossier des .onnx> <assets> [filtre]"""
import glob, os, sys
import cv2
import numpy as np
import onnxruntime as ort
from PIL import Image
from scipy import ndimage as ni

models, out = sys.argv[1:3]
only = sys.argv[3] if len(sys.argv) > 3 else ""
BOX = (22, 8, 652, 648)  # zone illustrée de la carte, au-dessus du parchemin
NETS = [(ort.InferenceSession(f"{models}/{m}.onnx"), np.array(mean, "float32")) for m, mean in
        (("isnet-anime", (0.485, 0.456, 0.406)), ("isnet-general-use", (0.5, 0.5, 0.5)))]
step = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def matte(im):
    a = np.asarray(im.resize((1024, 1024), Image.LANCZOS)).astype("float32")
    a /= a.max()
    r = []
    for s, mean in NETS:
        o = s.run(None, {s.get_inputs()[0].name: (a - mean).transpose(2, 0, 1)[None]})[0][0, 0]
        r.append(np.asarray(Image.fromarray(o).resize(im.size, Image.BILINEAR)))
    return np.maximum(*r)


yy, xx = np.mgrid[BOX[1]:BOX[3], BOX[0]:BOX[2]]
chrome = np.zeros(xx.shape, bool)  # médaillons de coût, valeur et fanion
for cy in (70, 173, 275, 377, 480):
    chrome |= (xx - 62) ** 2 + (yy - cy) ** 2 < 47 ** 2
chrome |= (xx - 601) ** 2 + (yy - 68) ** 2 < 65 ** 2
chrome |= (xx > 553) & (xx < 650) & (yy > 60) & (yy < 284)

os.makedirs(f"{out}/cut", exist_ok=True)
for f in sorted(sum((glob.glob(f"{out}/cards/lg/{k}*.webp") for k in ("dieu", "titan", "heros", "creature", "evenement-kere")), [])):
    n = os.path.basename(f)[:-5]
    if only not in n or n == "heros-phoenix":  # plumes et flammes : aucun détourage propre
        continue
    im = Image.open(f).convert("RGB").crop(BOX)
    rgb = np.asarray(im)
    m = matte(im)
    # seuls les médaillons réellement dessinés sont retirés : le premier l'est toujours, les autres selon la détection du disque
    k = step(0.3, 0.72, m)
    k[chrome] = 0
    lab, c = ni.label(k > 0.5)
    if c:
        size = ni.sum(k > 0.5, lab, range(1, c + 1))
        keep = np.isin(lab, [i + 1 for i, s in enumerate(size) if s > max(900, size.max() * (0.5 if n == "creature-hydre" else 0.03))])
        k *= ni.binary_dilation(keep, iterations=4)
    k = ni.gaussian_filter(k, 0.6)
    k[-3:] *= np.array([[0.75], [0.4], [0.1]])
    cover = float((k > 0.5).mean())
    Image.fromarray(np.dstack([rgb, (k * 255).astype("uint8")])).save(f"{out}/cut/{n}.webp", quality=82, alpha_quality=85, method=6)
    # décor vide : seule une bande autour du personnage sera visible, un remplissage grossier suffit
    s = (rgb.shape[1] * 2 // 3, rgb.shape[0] * 2 // 3)
    small = cv2.resize(rgb, s, interpolation=cv2.INTER_AREA)
    hole = cv2.dilate((cv2.resize(k, s) > 0.08).astype("uint8"), np.ones((7, 7), "uint8"))
    bg = cv2.inpaint(small, hole, 4, cv2.INPAINT_TELEA)
    soft = cv2.GaussianBlur(bg, (0, 0), 5)
    h = cv2.GaussianBlur(hole.astype("float32"), (0, 0), 2)[..., None]
    Image.fromarray((bg * (1 - h) + soft * h).astype("uint8")).save(f"{out}/cut/{n}-bg.webp", quality=58, method=6)
    print(n, round(cover, 2), flush=True)
