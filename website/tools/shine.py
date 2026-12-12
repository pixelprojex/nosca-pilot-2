#!/usr/bin/env python3
"""THE LIGHT PASSING OVER THE CAST GOLD (12 December): the story's mark, and a light drawn across it.

The founder, 11 December: "the dynamics are just not there whatsoever on the About page". On 10 December the cast gold in
the story turned with the scroll and the finger and redrew its shadow every frame, which an iPhone could not keep up
with ("jumpy and jittery"). So the life in it now is made here once: the piece as scripts/cast-mark.py lights it, lifted
off the deep green on its own shadow, and every few seconds a light passes over it from left to right, as a jeweller's
lamp passes over a ring in its case, catching each ring's face in turn.

The light is drawn as NINE PICTURES OF ITSELF at nine places on its way across, each nothing but the light (the colour of
a warm lamp and how strongly it shows over the gold at each pixel: the piece lit with the lamp there, less the piece
without it), laid over the still piece and brought up and down one after another by their opacity alone (index.css,
.nm__glint). So the page does nothing but fade nine small layers on the compositor: no film (a film's flat green never
quite matched the page's, and showed its box), nothing redrawn, nothing decoded while it plays, the gold's own colours
exact. Between passes it is the still exactly.

It writes website/assets/shine/:
  mark-shine.webp  the piece and its shadow on nothing (518 x 360: the mark's 40 x 25 and room for its shadow, at 11.25
                   pixels a unit, so three pixels a point at 150)
  glint.webp       the nine lights side by side, each the size of the still, mostly nothing
  shine.json       the sizes and the places, for the record
Usage: /usr/bin/python3 website/tools/shine.py [--preview DIR]     (numpy and Pillow)
"""
import importlib.util, json, os, sys
import numpy as np
from PIL import Image

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..")
sys.dont_write_bytecode = True       # no __pycache__ left beside the app's script
spec = importlib.util.spec_from_file_location("cast_mark", os.path.join(ROOT, "scripts", "cast-mark.py"))
cast = importlib.util.module_from_spec(spec); spec.loader.exec_module(cast)

BOX = (-3.0, -3.0, 43.0, 29.0)       # the mark's 40 x 25, and room round it for its shadow
PPU = 11.25                          # 518 x 360
WEIGHT = 2.9                         # the small mark's weight, as the seal has always been drawn
GREEN = (18, 60, 48)
N = 9                                # the places the light is drawn at on its way across
LAMP = np.array((255, 247, 222), float)   # a warm lamp


def ease(t):
    return t * t * (3 - 2 * t)


def light_at(k):
    """The passing light at k (0 to 1 across): a lamp above and a little in front, drawn from left to right; a bright line
    and a soft halo round it, strongest in the middle of its pass."""
    x = -1.05 + 2.1 * ease(k)
    d = (x, -0.34, 0.86)
    swell = np.sin(np.pi * min(1.0, max(0.0, k))) ** 0.7
    return [(d, 80, 1.25 * swell), (d, 12, 0.32 * swell)]


def piece(k=None):
    return cast.piece(box=BOX, ppu=PPU, weight=WEIGHT, shadow=True, glints=light_at(k) if k is not None else ())


def on_green(pic):
    bg = Image.new("RGBA", pic.size, GREEN + (255,))
    bg.alpha_composite(pic)
    return np.asarray(bg.convert("RGB"), float)


def lum(a):
    return a[..., 0] * 0.2126 + a[..., 1] * 0.7152 + a[..., 2] * 0.0722


def glint(base, lit):
    """the lamp's colour, and how strongly it is laid over the still at each pixel so that the still under it reads as
    the lit piece: alpha = (lit - still) / (lamp - still), by brightness"""
    lb, ll, lc = lum(base), lum(lit), lum(LAMP)
    a = np.clip((ll - lb) / np.maximum(lc - lb, 1.0), 0, 1)
    a[a < 1.5 / 255] = 0
    rgba = np.dstack([np.broadcast_to(LAMP, base.shape), a * 255])
    return Image.fromarray(np.uint8(np.round(rgba)), "RGBA")


def main():
    out = os.path.join(ROOT, "website", "assets", "shine")
    still = piece(None)
    W, H = still.size
    base = on_green(still)
    ks = [(i + 0.5) / N for i in range(N)]
    lights = [glint(base, on_green(piece(k))) for k in ks]
    if len(sys.argv) > 2 and sys.argv[1] == "--preview":
        d = sys.argv[2]; os.makedirs(d, exist_ok=True)
        tiles = []
        for g in [None] + lights[::2]:
            t = Image.new("RGBA", (W, H), GREEN + (255,)); t.alpha_composite(still)
            if g is not None: t.alpha_composite(g)
            tiles.append(t.convert("RGB"))
        sheet = Image.new("RGB", (W * len(tiles), H), GREEN)
        for i, t in enumerate(tiles): sheet.paste(t, (i * W, 0))
        sheet.save(os.path.join(d, "shine-sheet.png")); print("sheet", sheet.size); return
    os.makedirs(out, exist_ok=True)
    still.save(os.path.join(out, "mark-shine.webp"), "WEBP", quality=92, method=6)
    strip = Image.new("RGBA", (W * N, H), (0, 0, 0, 0))
    for i, g in enumerate(lights): strip.paste(g, (i * W, 0))
    strip.save(os.path.join(out, "glint.webp"), "WEBP", quality=80, alpha_quality=80, method=6)
    meta = {"w": W, "h": H, "box": BOX, "ppu": PPU, "n": N, "at": [round(k, 4) for k in ks], "lamp": LAMP.tolist(),
            "bytes": {f: os.path.getsize(os.path.join(out, f)) for f in ("mark-shine.webp", "glint.webp")}}
    with open(os.path.join(out, "shine.json"), "w") as f:
        json.dump(meta, f, indent=1)
    print(json.dumps(meta))


if __name__ == "__main__":
    main()
