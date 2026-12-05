#!/usr/bin/env python3
"""THE RINGS THAT LINK: the opening's frames, rendered once into pictures (5 December).

The founder's reference was a page whose picture plays with the scroll (a photoreal pour, frame by frame). Nosca's
own picture is its mark: two rings, and the name means linking. So the opening is the two cast-gold rings, a coach's
and a player's, turning as they come together and poured into one piece: the cast mark of scripts/cast-mark.py.

Two renderers, one gold:
  - WHILE THEY TURN each ring is a solid seen from straight above: the same band cast-mark draws (half a weight wide,
    a rounded face 0.84 of that high, a superellipse of power 2.3 in section), with a back as well as a face, turned
    about its own centre and found by marching a ray down each sample of the picture. Each sample is lit from its own
    normal by cast-mark's light, copied here number for number (the window top left with its bright line, the room
    overhead, the dark line at the horizon, warm light back off the ground) and mapped onto cast-mark's golds. Lying
    flat, a ring drawn this way is the ring cast-mark draws (--check measures it).
  - AS THEY MEET the frames are cast-mark's own piece() with the two centres moved (LX and RX are its module's
    numbers): the rings poured as one shape, the fillet growing where they touch, until they stand 12 apart: the mark.
    The shadow under the piece is cast-mark's too, brought up from nothing as the piece settles onto the page.

It writes into website/assets/rings/ (from RINGS below; change a number, run it, commit what it writes):
  ring-l.webp ring-r.webp        each ring turning from its first pose to flat, 40 frames in a grid of 8 by 5 (a desk)
  ring-l-s.webp ring-r-s.webp    the same at a phone's size
  ring-l-0.webp ring-r-0.webp    the first frame alone, sharp: what stands on the page before the scroll moves
  pair.webp pair-s.webp          the two flat rings meeting and pouring into the mark, 16 frames in a grid of 4 by 4
  mark.webp                      the finished piece with its shadow, sharp: what the page rests on
  manifest.json                  the grids, the boxes and the choreography, which build.mjs reads to write the keyframes
No sheet is over 4096 a side (a phone's texture), and a phone's four pictures weigh under a megabyte together.

Usage: python3 website/tools/rings.py                 (renders and writes everything; about four minutes)
       python3 website/tools/rings.py --preview DIR   (a look sheet into DIR and nothing else)
       python3 website/tools/rings.py --check         (a flat ring against cast-mark's own, and nothing else)
Needs numpy and Pillow.
"""
import importlib.util
import json
import math
import os
import sys
from concurrent.futures import ProcessPoolExecutor

import numpy as np
from PIL import Image

sys.dont_write_bytecode = True        # cast-mark is read as it stands; nothing is left beside it
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
OUT = os.path.join(HERE, "..", "assets", "rings")

_spec = importlib.util.spec_from_file_location("cast_mark", os.path.join(ROOT, "scripts", "cast-mark.py"))
cm = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cm)          # the one renderer: its golds, its numbers, its piece()

WEIGHT, FILLET, CROWN, POWER = 2.6, 0.6, 0.84, 2.3     # the splash's piece, the one the app shows large
A = WEIGHT / 2
B = CROWN * A
R, CY = cm.R, cm.CY

RINGS = dict(
    frames=40, cols=8, rows=5,            # each ring's turn
    pair_frames=16, pair_cols=4, pair_rows=4,
    half=11.2,                            # a ring's tile is 22.4 of the mark's units square, about its own centre
    box=(-4.0, -3.5, 44.0, 31.0),         # the stage the pair and the finished piece are drawn in: 48 by 34.5
    yaw=62.0, pitch=24.0,                 # the first pose, in degrees: each ring turned toward the other, tipped back
    apart=4.0,                            # how far each ring still stands from its place when it has turned flat
    tile=448, tile_s=288,                 # a ring's tile, a desk's and a phone's
    pair_ppu=16, pair_ppu_s=12,           # the pair's pixels a unit: 768 x 552 and 576 x 414
    first=560, mark_ppu=30,               # the first frame and the finished piece, sharp
)


def ease(s):
    """0 to 1, slow at both ends."""
    return 0.5 - 0.5 * math.cos(math.pi * min(1.0, max(0.0, s)))


def pose(k, side):
    """Frame k of a ring's turn: (yaw, pitch) in radians. side is -1 for the left ring, +1 for the right."""
    n = RINGS["frames"]
    left = 1 - ease(k / (n - 1))                      # 1 at the first frame, 0 flat
    return math.radians(-side * RINGS["yaw"] * left), math.radians(RINGS["pitch"] * left)


MIST = dict(field=0.18, sky=0.15, sun=0.52, sun_at=(0.62, -0.50, -0.60), sun_p=5)


def light_of(nx, ny, nz, X, Y, turn=0.0):
    """cast-mark's light, number for number: the light a face with this normal shows, seen from straight above.
    turn (0 flat, 1 edge on) adds what only a turned face can mirror: the pale field the rings hang over, lighter
    toward the sky, and the low sun in the mist beyond them. Lying flat a ring sees none of it, and is cast-mark's."""
    rx, ry, rz = 2 * nz * nx, 2 * nz * ny, 2 * nz * nz - 1

    def lobe(L, p):
        L = np.array(L, float)
        L /= np.linalg.norm(L)
        return np.clip(rx * L[0] + ry * L[1] + rz * L[2], 0, 1) ** p

    up = np.clip(rz, -1, 1)
    sky = 0.27 + 0.30 * np.clip((up - 0.15) / 0.85, 0, 1) ** 1.2
    floor = 0.31 + 0.20 * lobe((0.55, 0.60, -0.58), 3)
    blend = np.clip(up / 0.12 * 0.5 + 0.5, 0, 1)
    room = (floor * (1 - blend) + sky * blend) * (1 - 0.40 * np.exp(-((up - 0.10) / 0.14) ** 2))
    key = (-0.36, -0.47, 0.80)
    light = room + 0.56 * lobe(key, 5) + 1.05 * lobe(key, 90) + 0.45 * lobe((0.34, -0.50, 0.80), 140) + 0.16 * lobe((0.50, 0.52, 0.69), 26)
    if turn > 0:
        away = np.clip((0.5 - rz) / 1.0, 0, 1) ** 1.1          # how far the mirrored way leans off the room, toward the field
        light = light + turn * away * (MIST["field"] + MIST["sky"] * np.clip(-ry, 0, 1) + MIST["sun"] * lobe(MIST["sun_at"], MIST["sun_p"]) + MIST["sun"] * lobe((-MIST["sun_at"][0],) + tuple(MIST["sun_at"][1:]), MIST["sun_p"]))
    across = np.clip(((X - 4) / 32 + (Y - 2) / 21) / 2, 0, 1)
    return light * (1.24 - 0.52 * across)


def turned(yaw, pitch):
    """The ring's own axes in the picture's: about the upright axis, then tipped back."""
    cy_, sy_ = math.cos(yaw), math.sin(yaw)
    cp, sp = math.cos(pitch), math.sin(pitch)
    ry = np.array([[cy_, 0, sy_], [0, 1, 0], [-sy_, 0, cy_]])
    rx = np.array([[1, 0, 0], [0, cp, -sp], [0, sp, cp]])
    return ry @ rx


def ring(cx, yaw, pitch, px, ss=3, half=None):
    """One ring about (cx, CY), turned, in a tile of px pixels: an RGBA picture (floats, 0 to 255)."""
    half = half or RINGS["half"]
    n = px * ss
    step = 2 * half / n
    off = -half + (np.arange(n, dtype=np.float64) + 0.5) * step
    DX, DY = np.meshgrid(off, off)                        # from the ring's centre
    M = turned(yaw, pitch)
    Mt = M.T
    T0 = 13.0
    keep = (np.hypot(DX, DY) < R + A + B + 0.2).ravel()   # nothing of the ring lies further out than this
    idx = np.nonzero(keep)[0]
    dx, dy = DX.ravel()[idx], DY.ravel()[idx]
    # the ray of each sample, in the ring's own axes: it starts above the ring and falls straight down the picture
    ox = Mt[0, 0] * dx + Mt[0, 1] * dy + Mt[0, 2] * T0
    oy = Mt[1, 0] * dx + Mt[1, 1] * dy + Mt[1, 2] * T0
    oz = Mt[2, 0] * dx + Mt[2, 1] * dy + Mt[2, 2] * T0
    rdx, rdy, rdz = -Mt[0, 2], -Mt[1, 2], -Mt[2, 2]
    t = np.zeros(idx.size)
    live = np.arange(idx.size)
    hit = np.zeros(idx.size, bool)
    for _ in range(160):
        if not live.size:
            break
        qx, qy, qz = ox[live] + t[live] * rdx, oy[live] + t[live] * rdy, oz[live] + t[live] * rdz
        u = np.abs(np.hypot(qx, qy) - R) / A
        w = np.abs(qz) / B
        d = ((u ** POWER + w ** POWER) ** (1 / POWER) - 1) * B      # never more than the true distance to the band
        got = d < 1e-3
        hit[live[got]] = True
        t[live] += np.maximum(d, 5e-4)
        live = live[~got & (t[live] < 2 * T0)]
    h = np.nonzero(hit)[0]
    qx, qy, qz = ox[h] + t[h] * rdx, oy[h] + t[h] * rdy, oz[h] + t[h] * rdz
    rho = np.maximum(np.hypot(qx, qy), 1e-9)
    u = np.abs(rho - R) / A
    w = np.abs(qz) / B
    gu = POWER * u ** (POWER - 1) / A * np.sign(rho - R)
    nxl, nyl = gu * qx / rho, gu * qy / rho
    nzl = POWER * w ** (POWER - 1) / B
    # cast-mark keeps the wall at the very edge a clean line: no face leans more than 4 in 1 from the ring's own plane
    lean = np.maximum(nzl, 1e-9)
    nxl, nyl = np.clip(nxl / lean, -4, 4), np.clip(nyl / lean, -4, 4)
    nzl = np.where(qz >= 0, 1.0, -1.0)
    inv = 1 / np.sqrt(nxl * nxl + nyl * nyl + 1)
    nxl, nyl, nzl = nxl * inv, nyl * inv, nzl * inv
    nx = M[0, 0] * nxl + M[0, 1] * nyl + M[0, 2] * nzl
    ny = M[1, 0] * nxl + M[1, 1] * nyl + M[1, 2] * nzl
    nz = M[2, 0] * nxl + M[2, 1] * nyl + M[2, 2] * nzl
    light = light_of(nx, ny, nz, cx + dx[h], CY + dy[h], 1 - M[2, 2] ** 2)
    rgb = np.zeros((n * n, 3))
    al = np.zeros(n * n)
    for c in range(3):
        rgb[idx[h], c] = np.interp(light, cm.STOPS, cm.GOLDS[:, c])
    al[idx[h]] = 1.0
    al = al.reshape(px, ss, px, ss).mean(axis=(1, 3))
    pm = rgb.reshape(px, ss, px, ss, 3).mean(axis=(1, 3))
    col = np.where(al[..., None] > 1e-6, pm / np.maximum(al[..., None], 1e-6), 0)
    return np.dstack([col, al * 255])


def to_image(a):
    return Image.fromarray(np.uint8(np.clip(np.round(a), 0, 255)), "RGBA")


def shadowed(pic, ppu, k):
    """cast-mark's shadow under a piece (its own offsets, blurs and strengths), at k of its strength."""
    from PIL import ImageFilter
    a = np.asarray(pic, float)
    col, al = a[..., :3], a[..., 3] / 255
    base = Image.fromarray(np.uint8(np.round(al * 255)), "L")

    def cast(dx, dy, blur, strength):
        sh = Image.new("L", base.size, 0)
        sh.paste(base, (round(dx * ppu), round(dy * ppu)))
        return np.asarray(sh.filter(ImageFilter.GaussianBlur(blur * ppu)), float) / 255 * strength

    sa = (1 - (1 - cast(0.50, 1.00, 1.00, 0.46)) * (1 - cast(0.12, 0.28, 0.26, 0.40))) * k
    oa = al + sa * (1 - al)
    shade = np.array((4, 10, 8), float)
    orgb = (col * al[..., None] + shade * (sa * (1 - al))[..., None]) / np.maximum(oa[..., None], 1e-6)
    return to_image(np.dstack([orgb, oa * 255]))


def pair(k, ppu):
    """Frame k of the meeting: cast-mark's own piece with its two centres moved, the shadow coming up under it."""
    n = RINGS["pair_frames"]
    s = k / (n - 1)
    gap = RINGS["apart"] * (1 - ease(s) ** 0.9)          # each ring's distance from its place: apart at first, none at last
    cm.LX, cm.RX = 14.0 - gap, 26.0 + gap
    try:
        gold = cm.piece(RINGS["box"], ppu, WEIGHT, fillet=FILLET, crown=CROWN, power=POWER, shadow=False)
    finally:
        cm.LX, cm.RX = 14.0, 26.0
    return shadowed(gold, ppu, ease(s))


def ring_frame(args):
    side, k, px = args
    yaw, pitch = pose(k, side)
    cx = (14.0 - RINGS["apart"]) if side < 0 else (26.0 + RINGS["apart"])     # lit as it stands when it has turned flat
    return to_image(ring(cx, yaw, pitch, px))


def sheet(tiles, cols, rows):
    w, h = tiles[0].size
    out = Image.new("RGBA", (cols * w, rows * h), (0, 0, 0, 0))
    for i, t in enumerate(tiles):
        out.paste(t, ((i % cols) * w, (i // cols) * h))
    return out


def smaller(pic, size):
    """A tile at a phone's size, scaled with its colour held under its edge (premultiplied), so no fringe is made."""
    return pic.convert("RGBa").resize((size, size), Image.BICUBIC).convert("RGBA")


def save(pic, name, q=82, aq=92):
    f = os.path.join(OUT, name)
    pic.save(f, "WEBP", quality=q, method=6, alpha_quality=aq)
    print("wrote", name, pic.size, os.path.getsize(f), "bytes")
    return os.path.getsize(f)


def check():
    """A ring lying flat, drawn by the march, against cast-mark's own drawing of the same ring."""
    ppu = 20
    half = RINGS["half"]
    px = round(2 * half * ppu)
    mine = np.asarray(to_image(ring(14.0, 0.0, 0.0, px)), float)
    cm.RX = 500.0                                         # the other ring far out of the picture
    try:
        theirs = np.asarray(cm.piece((14 - half, CY - half, 14 + half, CY + half), ppu, WEIGHT, fillet=FILLET, crown=CROWN, power=POWER), float)
    finally:
        cm.RX = 26.0
    inside = (mine[..., 3] > 250) & (theirs[..., 3] > 250)
    d = np.abs(mine[..., :3] - theirs[..., :3])[inside]
    da = np.abs(mine[..., 3] - theirs[..., 3])
    print("a flat ring against cast-mark's: colour differs by %.2f of 255 on average inside the band (worst %.0f, 99th centile %.1f); "
          "the edge differs by %.2f of 255 on average" % (d.mean(), d.max(), np.percentile(d, 99), da.mean()))
    return d.mean() < 2.5


def preview(out):
    os.makedirs(out, exist_ok=True)
    green = (18, 60, 48, 255)
    ppu = 8
    x0, y0, x1, y1 = RINGS["box"]
    wide = 30                                              # the rings start this far from their places, for the look sheet
    W, H = round((x1 - x0 + 2 * wide) * ppu), round((y1 - y0) * ppu)
    rows = []
    n = RINGS["frames"]
    px = round(2 * RINGS["half"] * ppu)
    for k in (0, 8, 16, 24, 32, n - 1):
        s = k / (n - 1)
        bg = Image.new("RGBA", (W, H), green)
        for side in (-1, 1):
            t = ring_frame((side, k, px))
            d = RINGS["apart"] + (wide - RINGS["apart"]) * (1 - s)
            cx = (14 - d) if side < 0 else (26 + d)
            bg.alpha_composite(t, (round((cx - RINGS["half"] - x0 + wide) * ppu), round((CY - RINGS["half"] - y0) * ppu)))
        rows.append(bg)
    for k in (0, 4, 8, 12, RINGS["pair_frames"] - 1):
        bg = Image.new("RGBA", (W, H), green)
        bg.alpha_composite(pair(k, ppu), (wide * ppu, 0))
        rows.append(bg)
    sh = Image.new("RGBA", (W * 2 + 10, (H + 10) * math.ceil(len(rows) / 2)), (60, 60, 60, 255))
    for i, r in enumerate(rows):
        sh.paste(r, ((i % 2) * (W + 10), (i // 2) * (H + 10)))
    sh.convert("RGB").save(os.path.join(out, "rings-sheet.png"))
    print("sheet", sh.size)


def main():
    if len(sys.argv) > 1 and sys.argv[1] == "--check":
        sys.exit(0 if check() else 1)
    if len(sys.argv) > 2 and sys.argv[1] == "--preview":
        return preview(sys.argv[2])
    os.makedirs(OUT, exist_ok=True)
    if not check():
        sys.exit("the turning ring no longer matches cast-mark's flat ring")
    n, cols, rows = RINGS["frames"], RINGS["cols"], RINGS["rows"]
    jobs = [(side, k, RINGS["tile"]) for side in (-1, 1) for k in range(n)]
    with ProcessPoolExecutor(max_workers=3) as ex:
        tiles = list(ex.map(ring_frame, jobs, chunksize=4))
        firsts = list(ex.map(ring_frame, [(-1, 0, RINGS["first"]), (1, 0, RINGS["first"])]))
    total = small = 0
    for name, part in (("l", tiles[:n]), ("r", tiles[n:])):
        total += save(sheet(part, cols, rows), "ring-%s.webp" % name)
        ts = RINGS["tile_s"]
        small += save(sheet([smaller(t, ts) for t in part], cols, rows), "ring-%s-s.webp" % name, 78, 88)
    for name, pic in zip("lr", firsts):
        f = save(pic, "ring-%s-0.webp" % name, 90)
        total += f
        small += f
    pn, pc, pr = RINGS["pair_frames"], RINGS["pair_cols"], RINGS["pair_rows"]
    total += save(sheet([pair(k, RINGS["pair_ppu"]) for k in range(pn)], pc, pr), "pair.webp")
    small += save(sheet([pair(k, RINGS["pair_ppu_s"]) for k in range(pn)], pc, pr), "pair-s.webp", 74, 84)
    f = save(cm.piece(RINGS["box"], RINGS["mark_ppu"], WEIGHT, fillet=FILLET, crown=CROWN, power=POWER, shadow=True), "mark.webp", 92)
    total += f
    small += f
    x0, y0, x1, y1 = RINGS["box"]
    man = dict(RINGS, box=list(RINGS["box"]), units=[x1 - x0, y1 - y0], left=[14.0, CY], right=[26.0, CY],
               pair_tile=[round((x1 - x0) * RINGS["pair_ppu"]), round((y1 - y0) * RINGS["pair_ppu"])],
               pair_tile_s=[round((x1 - x0) * RINGS["pair_ppu_s"]), round((y1 - y0) * RINGS["pair_ppu_s"])],
               mark=[round((x1 - x0) * RINGS["mark_ppu"]), round((y1 - y0) * RINGS["mark_ppu"])],
               bytes=dict(desk=total, phone=small))
    with open(os.path.join(OUT, "manifest.json"), "w") as fh:
        json.dump(man, fh, indent=1)
        fh.write("\n")
    print("a desk's pictures %.0f KB, a phone's %.0f KB" % (total / 1024, small / 1024))


if __name__ == "__main__":
    main()
