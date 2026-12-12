#!/usr/bin/env python3
"""THE PICTURE BESIDE "NOSCA" IN AN INBOX (12 December).

The founder, of the reset email in the Gmail app: Gmail drew a pink circle with an N beside "Nosca" ("How do I change
it to the Nosca logo?"). Gmail shows the profile picture of the Google Account that owns the sending address
(info@nosca.ie), so this is that picture: the cast gold piece, rendered by scripts/cast-mark.py's own renderer with
the splash's shadow, on the brand's bottle green (BRAND in src/lib/brandmark.jsx), square, for a mail app that cuts
it to a circle. The rings take two thirds of the width: wide enough to read in Gmail's 40-point circle, with the
corners of their box well inside the circle. supabase/email/README.md (Part 17) is where it is uploaded and why.

It writes docs/brand/nosca-sender-picture.png, 1024 square, rendered at that size (never scaled up).
Usage: python3 scripts/sender-picture.py      Needs numpy and Pillow, as cast-mark.py does.
"""
import importlib.util
import os

from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..")
spec = importlib.util.spec_from_file_location("cast", os.path.join(ROOT, "scripts", "cast-mark.py"))
cast = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cast)

BRAND = (0x12, 0x3C, 0x30, 255)          # BRAND, #123C30
SIZE = 1024
FRAC = 0.66                              # the rings' width, as a share of the square
WEIGHT = 2.9                             # the small piece's weight in cast-mark.py: it reads small
OUTER = cast.R + WEIGHT / 2
SPAN = (cast.RX - cast.LX) + 2 * OUTER   # the left ring's left edge to the right ring's right edge, in mark units


def picture(size, ss=4):
    ppu = FRAC * size / SPAN
    half = size / ppu / 2
    cx, cy = (cast.LX + cast.RX) / 2, cast.CY
    pad = 3.0                            # room for the shadow, which falls a little below the rings
    box = (cx - SPAN / 2 - pad, cy - OUTER - pad, cx + SPAN / 2 + pad, cy + OUTER + pad + 1.2)
    piece = cast.piece(box=box, ppu=ppu, weight=WEIGHT, ss=ss, shadow=True)
    canvas = Image.new("RGBA", (size, size), BRAND)
    canvas.alpha_composite(piece, (round((box[0] - (cx - half)) * ppu), round((box[1] - (cy - half)) * ppu)))
    return canvas.convert("RGB")


if __name__ == "__main__":
    out = os.path.join(ROOT, "docs", "brand", "nosca-sender-picture.png")
    picture(SIZE).save(out, "PNG", optimize=True)
    print("wrote", os.path.relpath(out, ROOT), SIZE, "square")
