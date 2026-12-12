#!/usr/bin/env python3
"""THE PINNED WORD, CAST IN GOLD (12 December 2026).

NOSCA across the three pinned tiles of the profile grid, lit the way scripts/cast-mark.py lights the two rings:
every pixel of the letters is a surface lit from its own normal (a window top left with a bright line in it, the
room overhead, warm light back off the ground, a dark line at the horizon), mapped onto the card's golds. The shape
comes from word-mask.cjs (Fraunces, white on black, at twice the size); its relief from a distance field
(ImageMagick's Euclidean distance), so a stem has a flat crown with rounded shoulders and a hairline is a round bar.

  python3 cast-word.py <mask.png> <out dir> [bevel px] [ground]
Writes <out>/pinned-word.png (3240 x 1440) and pinned-1.png, -2.png, -3.png (1080 x 1440 each, left to right).
Needs numpy, Pillow and ImageMagick's convert.
"""
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

K = 2                                   # the mask is drawn at twice the size
W, H = 3240, 1440                       # the three tiles side by side, at Instagram's grid size
STOPS = np.array([0.00, 0.14, 0.32, 0.52, 0.72, 0.92, 1.15, 1.70])
GOLDS = np.array([(70, 44, 10), (112, 74, 20), (156, 108, 34), (195, 146, 54),
                  (221, 182, 90), (242, 217, 143), (255, 240, 198), (255, 250, 234)], float)


def blur(v, sigma):
    """A small separable Gaussian on a float picture (Pillow blurs only 8-bit pictures)."""
    r = int(np.ceil(3 * sigma))
    k = np.exp(-0.5 * (np.arange(-r, r + 1) / sigma) ** 2)
    k /= k.sum()
    for axis in (0, 1):
        pad = [(0, 0)] * v.ndim
        pad[axis] = (r, r)
        vp = np.pad(v, pad, mode="edge")
        acc = np.zeros_like(v)
        n = v.shape[axis]
        for i, w in enumerate(k):
            sl = [slice(None)] * v.ndim
            sl[axis] = slice(i, i + n)
            acc += w * vp[tuple(sl)]
        v = acc
    return v


def ground(seed=7):
    """The bottle green, lit from above the middle of the three tiles, with a fine grain so it never bands."""
    y, x = np.mgrid[0:H, 0:W].astype(np.float32)
    t = np.sqrt(((x - 1620) / 2050) ** 2 + ((y - 600) / 1180) ** 2)
    stops = np.array([0.0, 0.46, 1.0])
    cols = np.array([(31, 87, 70), (18, 60, 48), (9, 33, 27)], float)
    rgb = np.stack([np.interp(t, stops, cols[:, c]) for c in range(3)], -1)
    rng = np.random.default_rng(seed)
    rgb += rng.normal(0, 1.1, (H, W, 1))
    return rgb


def main():
    mask_path, out = sys.argv[1], sys.argv[2]
    bevel = float(sys.argv[3]) if len(sys.argv) > 3 else 40.0       # at twice the size
    os.makedirs(out, exist_ok=True)
    m = np.asarray(Image.open(mask_path).convert("L"), np.float32) / 255
    # the letters' box, with room for the shadow
    ys, xs = np.nonzero(m > 0.02)
    pad = 220
    y0, y1 = max(0, ys.min() - pad), min(m.shape[0], ys.max() + pad)
    x0, x1 = max(0, xs.min() - pad), min(m.shape[1], xs.max() + pad)
    a = m[y0:y1, x0:x1]
    crop = os.path.join(out, "_mask-crop.png")
    Image.fromarray(np.uint8(np.round(a * 255)), "L").save(crop)
    dist = os.path.join(out, "_dist.png")
    subprocess.run(["convert", crop, "-threshold", "50%", "-morphology", "Distance", "Euclidean:4,1", "-depth", "16", dist], check=True)
    d = np.asarray(Image.open(dist), np.float32)
    d = np.where(a > 0.5, d - 0.5, 0)
    d = blur(d, float(os.environ.get("DBLUR", "2.0")))          # the distance in whole steps, smoothed
    # the relief: a rounded shoulder up to a crown, and a slow dome over a wide stroke
    u = np.clip(d / bevel, 0, 1)
    p = 2.3
    z = 0.92 * bevel * (1 - (1 - u) ** p) ** (1 / p) + 0.22 * bevel * np.clip(d / (3.2 * bevel), 0, 1) ** 1.5
    z = blur(z.astype(np.float32), float(os.environ.get("ZBLUR", "2.2")))
    zy, zx = np.gradient(z)
    zx, zy = np.clip(zx, -4, 4), np.clip(zy, -4, 4)
    inv = 1 / np.sqrt(zx * zx + zy * zy + 1)
    nx, ny, nz = -zx * inv, -zy * inv, inv
    rx, ry, rz = 2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1

    def lobe(L, q):
        L = np.array(L, np.float32)
        L /= np.linalg.norm(L)
        return np.clip(rx * L[0] + ry * L[1] + rz * L[2], 0, 1) ** q

    up = np.clip(rz, -1, 1)
    sky = 0.27 + 0.30 * np.clip((up - 0.15) / 0.85, 0, 1) ** 1.2
    floor = 0.31 + 0.20 * lobe((0.55, 0.60, -0.58), 3)
    blend = np.clip(up / 0.12 * 0.5 + 0.5, 0, 1)
    room = (floor * (1 - blend) + sky * blend) * (1 - 0.40 * np.exp(-((up - 0.10) / 0.14) ** 2))
    key = (-0.36, -0.47, 0.80)
    light = room + 0.56 * lobe(key, 5) + 1.05 * lobe(key, 90) + 0.45 * lobe((0.34, -0.50, 0.80), 140) + 0.16 * lobe((0.50, 0.52, 0.69), 26)
    yy, xx = np.mgrid[y0:y1, x0:x1].astype(np.float32) / K
    across = np.clip((xx / W) * 0.65 + (yy / H) * 0.35, 0, 1)
    light = light * (1.16 - 0.30 * across)
    rgb = np.stack([np.interp(light, STOPS, GOLDS[:, c]) for c in range(3)], -1).astype(np.float32)

    # the shadow: lifted off the green, and touching it (the mark's two casts, scaled to the letters)
    base = Image.fromarray(np.uint8(np.round(a * 255)), "L")
    unit = 32.5 * K

    def cast(dx, dy, blur, strength):
        sh = Image.new("L", base.size, 0)
        sh.paste(base, (round(dx * unit), round(dy * unit)))
        return np.asarray(sh.filter(ImageFilter.GaussianBlur(blur * unit)), np.float32) / 255 * strength

    sa = 1 - (1 - cast(0.50, 1.00, 1.00, 0.46)) * (1 - cast(0.12, 0.28, 0.26, 0.40))

    def down(v):
        h, w = v.shape[:2]
        h2, w2 = h // K * K, w // K * K
        v = v[:h2, :w2]
        return v.reshape(h2 // K, K, w2 // K, K, *v.shape[2:]).mean(axis=(1, 3))

    al = down(a)
    pm = down(rgb * a[..., None])
    col = np.where(al[..., None] > 1e-6, pm / np.maximum(al[..., None], 1e-6), 0)
    sad = down(sa)
    g = ground()
    oy, ox = y0 // K, x0 // K
    hh, ww = al.shape
    region = g[oy:oy + hh, ox:ox + ww]
    shade = np.array((4, 10, 8), np.float32)
    region = region * (1 - sad[..., None]) + shade * sad[..., None]           # the shadow on the green
    region = region * (1 - al[..., None]) + col * al[..., None]               # the gold over it
    g[oy:oy + hh, ox:ox + ww] = region
    img = Image.fromarray(np.uint8(np.clip(np.round(g), 0, 255)), "RGB")
    img.save(os.path.join(out, "pinned-word.png"))
    for i in range(3):
        img.crop((i * 1080, 0, (i + 1) * 1080, H)).save(os.path.join(out, f"pinned-{i + 1}.png"))
    for f in ("_mask-crop.png", "_dist.png"):
        os.remove(os.path.join(out, f))
    print("wrote", out, img.size)


if __name__ == "__main__":
    main()
