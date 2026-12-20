#!/usr/bin/env python3
"""Préparation des photos SERIEUX?! : détourage et virage au bleu marine.

    python3 tools/grade.py cut   photo.jpg  cut.png  [--crop x,y,w,h]   # détoure (rembg isnet-general-use)
    python3 tools/grade.py subj  cut.png    g/01.png                    # personnage détouré, bleu
    python3 tools/grade.py obj   cut.png    g/08.png                    # objet détouré (valise, médaille…)
    python3 tools/grade.py plate photo.jpg  g/13.jpg [--x 0.5] [--crop x,y,w,h]   # photo plein cadre 1080x1920
    python3 tools/grade.py inset photo.jpg  g/20.jpg [--crop x,y,w,h]   # photo encadrée (format conservé)

Le virage : luminance normalisée (percentiles 1-99), puis dégradé à trois teintes.
"""
import argparse

import numpy as np
from PIL import Image, ImageFilter

RAMPS = {
    # sombre, milieu, clair
    "subj": ["#020716", "#2a4f9f", "#e6eeff"],
    "obj": ["#06112c", "#3b63b8", "#f1f5ff"],
    "plate": ["#02081c", "#1b387a", "#a9bdee"],
    "inset": ["#050f2a", "#3760b2", "#eef3ff"],
}


def hex2rgb(h):
    h = h.lstrip("#")
    return np.array([int(h[i : i + 2], 16) for i in (0, 2, 4)], dtype=float)


def tone(rgb, alpha, ramp, gamma=1.0, mid=0.5):
    lum = rgb[..., 0] * 0.299 + rgb[..., 1] * 0.587 + rgb[..., 2] * 0.114
    sel = lum[alpha > 0.5] if alpha is not None and (alpha > 0.5).any() else lum.ravel()
    lo, hi = np.percentile(sel, 1), np.percentile(sel, 99)
    x = np.clip((lum - lo) / max(1e-3, hi - lo), 0, 1) ** gamma
    c0, c1, c2 = (hex2rgb(c) for c in RAMPS[ramp])
    out = np.empty(lum.shape + (3,))
    for ch in range(3):
        out[..., ch] = np.interp(x, [0, mid, 1], [c0[ch], c1[ch], c2[ch]])
    return np.clip(out, 0, 255).astype(np.uint8)


def load(path, crop=None):
    im = Image.open(path)
    im = im.convert("RGBA") if im.mode in ("RGBA", "LA", "P") else im.convert("RGB")
    if crop:
        x, y, w, h = (int(v) for v in crop.split(","))
        im = im.crop((x, y, x + w, y + h))
    return im


def fit_height(im, lo=1100, hi=1600):
    h = im.height
    target = lo if h < lo else hi if h > hi else h
    if target != h:
        im = im.resize((round(im.width * target / h), target), Image.LANCZOS)
    return im


def cmd_cut(a):
    from rembg import new_session, remove

    im = load(a.src, a.crop).convert("RGB")
    out = remove(im, session=new_session("isnet-general-use"))
    bbox = out.getchannel("A").point(lambda v: 255 if v > 8 else 0).getbbox()
    if bbox:
        out = out.crop(bbox)
    fit_height(out).save(a.dst)
    print("détouré ->", a.dst, out.size)


def cmd_cutout_tone(a, ramp, gamma):
    im = load(a.src, a.crop).convert("RGBA")
    arr = np.asarray(im).astype(float)
    alpha = arr[..., 3] / 255
    rgb = tone(arr[..., :3], alpha, ramp, gamma=gamma)
    a_ch = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    out = Image.fromarray(rgb).convert("RGBA")
    out.putalpha(a_ch)
    out.save(a.dst)
    print(ramp, "->", a.dst, out.size)


def cmd_plate(a):
    im = load(a.src, a.crop).convert("RGB")
    W, H = 1080, 1920
    s = max(W / im.width, H / im.height)
    im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = round((im.width - W) * a.x)
    y = round((im.height - H) * a.y)
    im = im.crop((x, y, x + W, y + H))
    rgb = tone(np.asarray(im).astype(float), None, "plate", gamma=1.1)
    Image.fromarray(rgb).save(a.dst, quality=92)
    print("plate ->", a.dst)


def cmd_inset(a):
    im = load(a.src, a.crop).convert("RGB")
    if im.width > 1000:
        im = im.resize((1000, round(im.height * 1000 / im.width)), Image.LANCZOS)
    rgb = tone(np.asarray(im).astype(float), None, "inset", gamma=1.0)
    Image.fromarray(rgb).save(a.dst, quality=92)
    print("inset ->", a.dst, im.size)


p = argparse.ArgumentParser()
p.add_argument("mode", choices=["cut", "subj", "obj", "plate", "inset"])
p.add_argument("src")
p.add_argument("dst")
p.add_argument("--crop")
p.add_argument("--x", type=float, default=0.5, help="cadrage horizontal du plein cadre (0 = gauche, 1 = droite)")
p.add_argument("--y", type=float, default=0.5)
a = p.parse_args()
if a.mode == "cut":
    cmd_cut(a)
elif a.mode == "subj":
    cmd_cutout_tone(a, "subj", 0.95)
elif a.mode == "obj":
    cmd_cutout_tone(a, "obj", 0.9)
elif a.mode == "plate":
    cmd_plate(a)
else:
    cmd_inset(a)
