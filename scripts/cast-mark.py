#!/usr/bin/env python3
"""THE CAST-GOLD MARK, RENDERED ONCE INTO PICTURES (28 November, the logos' sprint).

The founder, of every logo but the splash's: "very, very tacky, very, very flat … the one on the splash … actually
does look 3D now. So I would like to implement that across all of the logos", and of the splash's own piece: "for a
while it looked very, very much 3D. Now it's like a hybrid." So the piece is no longer a filter over an 8-bit
silhouette (which banded past two and a half times, and so was drawn soft): it is a surface. The two rings are one
poured shape (their edges run into each other on a fillet), the face is rounded, and every pixel is lit from its own
normal: a broad window top left with a bright line in it, the room overhead, warm light back off the ground bottom
right, and the far edges a deep old gold, never black. The light is mapped onto the card's own golds.

It writes, from the mark's own numbers (MARK in src/lib/brandmark.jsx: two rings of 8.6 about 14 and 26 on 12.5):
  src/assets/splash-cast.webp   the piece on a dark ground, its shadow under it, in a box 3 units wider than the
                                mark all round, at three times the 192 the splash shows it at
  src/assets/mark-cast.webp     the piece alone in the mark's own box (0 0 40 25), a touch heavier so it reads
                                small, for a light page: the header, the sign-up bar, an empty list, /install
  website/assets/mark-cast.webp the same picture, for the website's header and seals
  public/email/mark.png         the same piece cropped to the rings, for the sign-in emails (supabase/email/), at
  public/email/mark@2x.png      two and four times the 64 by 40 they show it at
Usage: python3 scripts/cast-mark.py            (writes the three pictures)
       python3 scripts/cast-mark.py --preview DIR   (writes a look sheet into DIR and nothing else)
Needs numpy and Pillow. Change a number here, run it, commit what it writes.
"""
import os
import sys
import numpy as np
from PIL import Image, ImageFilter

LX, RX, CY, R = 14.0, 26.0, 12.5, 8.6
ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")

# the light, mapped onto the card's golds: deep old gold in the far edges, the foil in the middle, pale in the light
STOPS = np.array([0.00, 0.14, 0.32, 0.52, 0.72, 0.92, 1.15, 1.70])
GOLDS = np.array([(70, 44, 10), (112, 74, 20), (156, 108, 34), (195, 146, 54),
                  (221, 182, 90), (242, 217, 143), (255, 240, 198), (255, 250, 234)], float)


def piece(box, ppu, weight, ss=3, fillet=0.6, crown=0.84, power=2.3, shadow=False, glints=()):
    """The piece over box = (x0, y0, x1, y1) in the mark's units, at ppu pixels a unit: an RGBA picture.
    glints: further lights, each (direction, power, strength), added to the window's (the website's light passing over
    the piece, website/tools/shine.py); none by default, so every picture this file writes is as it was."""
    x0, y0, x1, y1 = box
    W, H = round((x1 - x0) * ppu), round((y1 - y0) * ppu)
    w, h = W * ss, H * ss
    X, Y = np.meshgrid(x0 + (np.arange(w) + 0.5) / (ppu * ss), y0 + (np.arange(h) + 0.5) / (ppu * ss))
    a = weight / 2
    s1 = np.abs(np.hypot(X - LX, Y - CY) - R) - a
    s2 = np.abs(np.hypot(X - RX, Y - CY) - R) - a
    m = np.clip(0.5 + 0.5 * (s2 - s1) / fillet, 0, 1)
    s = s2 * (1 - m) + s1 * m - fillet * m * (1 - m)     # the two rings poured as one: a fillet where they meet
    u = (a - np.clip(-s, 0, a)) / a                      # 0 on the crest, 1 at the edge
    z = crown * a * (1 - u ** power) ** (1 / power)      # the rounded face
    zy, zx = np.gradient(z, 1 / (ppu * ss))
    zx, zy = np.clip(zx, -4, 4), np.clip(zy, -4, 4)      # the wall at the very edge stays a clean line
    inv = 1 / np.sqrt(zx * zx + zy * zy + 1)
    nx, ny, nz = -zx * inv, -zy * inv, inv
    rx, ry, rz = 2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1   # what the face mirrors, seen from straight above

    def lobe(L, p):
        L = np.array(L, float)
        L /= np.linalg.norm(L)
        return np.clip(rx * L[0] + ry * L[1] + rz * L[2], 0, 1) ** p

    up = np.clip(rz, -1, 1)
    sky = 0.27 + 0.30 * np.clip((up - 0.15) / 0.85, 0, 1) ** 1.2          # the room: brighter overhead
    floor = 0.31 + 0.20 * lobe((0.55, 0.60, -0.58), 3)                     # under the horizon: warm light off the ground
    blend = np.clip(up / 0.12 * 0.5 + 0.5, 0, 1)
    room = (floor * (1 - blend) + sky * blend) * (1 - 0.40 * np.exp(-((up - 0.10) / 0.14) ** 2))   # and a dark line at the horizon: polish
    key = (-0.36, -0.47, 0.80)
    light = room + 0.56 * lobe(key, 5) + 1.05 * lobe(key, 90) + 0.45 * lobe((0.34, -0.50, 0.80), 140) + 0.16 * lobe((0.50, 0.52, 0.69), 26)   # the window top left, its bright line, a small light bottom right
    for direction, p, strength in glints:
        light = light + strength * lobe(direction, p)
    across = np.clip(((X - 4) / 32 + (Y - 2) / 21) / 2, 0, 1)
    light = light * (1.24 - 0.52 * across)               # pale to the top left, deeper to the bottom right
    rgb = np.stack([np.interp(light, STOPS, GOLDS[:, c]) for c in range(3)], -1)
    alpha = np.clip(0.5 - s * ppu * ss, 0, 1)

    def down(v):                                         # ss x ss samples to one pixel
        return v.reshape(H, ss, W, ss, *v.shape[2:]).mean(axis=(1, 3))

    al = down(alpha)
    pm = down(rgb * alpha[..., None])                    # premultiplied, so an edge keeps its colour
    col = np.where(al[..., None] > 1e-6, pm / np.maximum(al[..., None], 1e-6), 0)
    out = np.dstack([col, al * 255])
    if shadow:                                           # on a dark ground: lifted off it, and touching it
        base = Image.fromarray(np.uint8(np.round(al * 255)), "L")

        def cast(dx, dy, blur, strength):
            sh = Image.new("L", base.size, 0)
            sh.paste(base, (round(dx * ppu), round(dy * ppu)))
            return np.asarray(sh.filter(ImageFilter.GaussianBlur(blur * ppu)), float) / 255 * strength

        sa = 1 - (1 - cast(0.50, 1.00, 1.00, 0.46)) * (1 - cast(0.12, 0.28, 0.26, 0.40))
        oa = al + sa * (1 - al)                          # the piece over its shadow
        shade = np.array((4, 10, 8), float)
        orgb = (col * al[..., None] + shade * (sa * (1 - al))[..., None]) / np.maximum(oa[..., None], 1e-6)
        out = np.dstack([orgb, oa * 255])
    return Image.fromarray(np.uint8(np.clip(np.round(out), 0, 255)), "RGBA")


SPLASH = dict(box=(-3, -3, 43, 30), ppu=192 / 40 * 3, weight=2.6, shadow=True)    # 662 x 475
SMALL = dict(box=(0, 0, 40, 25), ppu=6, weight=2.9)                               # 240 x 150
# THE EMAILS' MARK (12 December): the small piece, cropped close round the rings (a box of 8:5, so it is shown at 64
# by 40), on no ground: it stands on the emails' green band, and on a light ground where a mail app turns that band
# pale. public/email/mark.png is twice the size it is shown, so it is sharp on any phone; mark@2x.png, twice that
# again, is for the mail apps that read srcset (Apple Mail on the sharpest screens). Rendered here, never scaled up.
EMAIL_BOX = (20 - 16.72, 12.5 - 10.45, 20 + 16.72, 12.5 + 10.45)                  # 33.44 x 20.9 units
EMAIL = dict(box=EMAIL_BOX, ppu=128 / 33.44, weight=2.9, ss=6)                    # 128 x 80
EMAIL2 = dict(box=EMAIL_BOX, ppu=256 / 33.44, weight=2.9, ss=4)                   # 256 x 160


def on(ground, pic, pad=0):
    bg = Image.new("RGBA", (pic.width + 2 * pad, pic.height + 2 * pad), ground)
    bg.alpha_composite(pic, (pad, pad))
    return bg


def main():
    if len(sys.argv) > 2 and sys.argv[1] == "--preview":
        out = sys.argv[2]
        os.makedirs(out, exist_ok=True)
        big, small = piece(**SPLASH), piece(**SMALL)
        green, white, olive = (18, 60, 48, 255), (255, 255, 255, 255), (79, 91, 41, 255)
        tiles = [on(green, big, 20), on(olive, big, 20),
                 on(white, small, 30), on(green, small, 30),
                 on(white, small.resize((132, 82), Image.LANCZOS), 30),       # the header at three times
                 on(white, small.resize((44, 28), Image.LANCZOS).resize((132, 84), Image.NEAREST), 30)]  # at one
        sheet = Image.new("RGBA", (sum(t.width for t in tiles[:2]) + 10, tiles[0].height + 10 + max(t.height for t in tiles[2:])), (60, 60, 60, 255))
        x = 0
        for t in tiles[:2]:
            sheet.paste(t, (x, 0)); x += t.width + 10
        x = 0
        for t in tiles[2:]:
            sheet.paste(t, (x, tiles[0].height + 10)); x += t.width + 10
        sheet.convert("RGB").save(os.path.join(out, "cast-sheet.png"))
        print("sheet", sheet.size, "splash", big.size, "small", small.size)
        return
    piece(**SPLASH).save(os.path.join(ROOT, "src", "assets", "splash-cast.webp"), "WEBP", quality=93, method=6)
    small = piece(**SMALL)
    small.save(os.path.join(ROOT, "src", "assets", "mark-cast.webp"), "WEBP", quality=95, method=6)
    small.save(os.path.join(ROOT, "website", "assets", "mark-cast.webp"), "WEBP", quality=95, method=6)
    piece(**EMAIL).save(os.path.join(ROOT, "public", "email", "mark.png"), "PNG", optimize=True)
    piece(**EMAIL2).save(os.path.join(ROOT, "public", "email", "mark@2x.png"), "PNG", optimize=True)
    for f in ("src/assets/splash-cast.webp", "src/assets/mark-cast.webp", "website/assets/mark-cast.webp",
              "public/email/mark.png", "public/email/mark@2x.png"):
        print("wrote", f, os.path.getsize(os.path.join(ROOT, f)), "bytes")


if __name__ == "__main__":
    main()
