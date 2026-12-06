"""THE OPENING'S FILM: one continuous camera move at first light, as two image sequences the home page scrubs with the
scroll (src/js/film.js draws them to a canvas on a stage that stays put).

The footage is Matthias Groeneveld's "A sunrise over a field with trees and fog" (Pexels, 18309548, Pexels Licence):
the drone low over a dark field, flying on towards a row of trees standing in the mist with the sun behind them,
rising over the trees, and out over the misty country with the sun up. Fetch its 4K file first:

  curl -o /tmp/fog-sunrise.mp4 https://videos.pexels.com/video-files/18309548/18309548-uhd_3840_2160_30fps.mp4
  /usr/bin/python3 website/tools/film/open-film.py /tmp/fog-sunrise.mp4        (numpy and Pillow; ffmpeg on the path)

It writes assets/film/open-l/ (landscape, 1600 x 900) and assets/film/open-p/ (portrait, 720 x 1280, the upright cut of
the 4K frame, the sun kept in it), fNNN.webp in each, and assets/film/manifest.json (the build reads it; it is not
shipped). Frame 0 of each is the page's first paint.

THE TIME: the film runs from 2 s to 28 s of the clip, slower through the approach to the trees and the pass over them
than through the long approach over the field and the drift at the end (REMAP). THE GRADE: grade() in this folder
(deep bottle greens, the card's gold, the sun the one glowing colour), the light rising along the film (first light
arriving as the camera flies on), a soft bloom round the sun and a quiet vignette. The first frames are darker still:
the screen the page opens on is near-black green, the sun's glow on the horizon and the trees only just there.
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from grade import grade  # noqa: E402

ROOT = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'film')
FPS = 30000 / 1001
SRC_FRAMES = 894

# the film's own clock (u, 0..1) against the clip's (seconds): long approach over the field quick, the trees slow,
# the drift at the end a little quicker again
REMAP = [(0.0, 2.0), (0.18, 7.6), (0.42, 13.2), (0.70, 19.6), (1.0, 28.0)]

SETS = {
    'open-l': dict(n=180, size=(1600, 900), crop=None, q=72),
    # the upright cut: 1215 x 2160 of the 3840 x 2160 frame, centred a little left of the middle, on the sun
    'open-p': dict(n=144, size=(720, 1280), crop=(1215, 2160, 3840 * 0.385), q=72),
}


def smooth_remap(u):
    """a monotone curve through REMAP (Fritsch-Carlson), so the camera never jolts where two stretches meet"""
    xs = np.array([p[0] for p in REMAP]); ys = np.array([p[1] for p in REMAP])
    d = np.diff(ys) / np.diff(xs)
    m = np.zeros_like(ys)
    m[0], m[-1] = d[0], d[-1]
    for i in range(1, len(xs) - 1):
        m[i] = 0 if d[i - 1] * d[i] <= 0 else 2 / (1 / d[i - 1] + 1 / d[i])
    i = min(np.searchsorted(xs, u, side='right') - 1, len(xs) - 2)
    h = xs[i + 1] - xs[i]; t = (u - xs[i]) / h
    h00 = 2 * t ** 3 - 3 * t ** 2 + 1; h10 = t ** 3 - 2 * t ** 2 + t; h01 = -2 * t ** 3 + 3 * t ** 2; h11 = t ** 3 - t ** 2
    return h00 * ys[i] + h10 * h * m[i] + h01 * ys[i + 1] + h11 * h * m[i + 1]


def frames_for(n):
    us = [k / (n - 1) for k in range(n)]
    idx = [min(SRC_FRAMES - 1, int(round(smooth_remap(u) * FPS))) for u in us]
    return us, idx


def extract(src, idx, size, crop, tmp):
    os.makedirs(tmp, exist_ok=True)
    for f in os.listdir(tmp):
        os.remove(os.path.join(tmp, f))
    sel = '+'.join(f'eq(n\\,{i})' for i in sorted(set(idx)))
    vf = f"select='{sel}'"
    if crop:
        cw, ch, cx = crop
        x0 = int(round(cx - cw / 2))
        vf += f',crop={cw}:{ch}:{x0}:0'
    vf += f',scale={size[0]}:{size[1]}:flags=lanczos'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', src, '-vf', vf, '-vsync', '0', os.path.join(tmp, 'x%04d.png')], check=True)
    got = sorted(os.listdir(tmp))
    return {i: os.path.join(tmp, got[k]) for k, i in enumerate(sorted(set(idx)))}


def smoothstep(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def finish(img, u):
    """the grade, then the light that arrives with the film, the glow round the sun and the vignette"""
    h, w, _ = img.shape
    g = grade(img, u)
    lum = 0.2126 * g[..., 0] + 0.7152 * g[..., 1] + 0.0722 * g[..., 2]
    # the glow: the brightest of the picture, blurred wide and laid back over it in the card's gold
    hi = smoothstep(0.62, 0.95, lum)
    small = Image.fromarray((hi * 255).astype(np.uint8)).resize((w // 4, h // 4), Image.BILINEAR)
    small = small.filter(ImageFilter.GaussianBlur(radius=max(w, h) / 4 * 0.035))
    glow = np.asarray(small.resize((w, h), Image.BILINEAR), np.float32)[..., None] / 255
    gold = np.array([0.95, 0.80, 0.50], np.float32)
    g = 1 - (1 - g) * (1 - glow * gold * 0.55)   # screen
    # first light: the opening frames darker still, all but the glow on the horizon
    night = 1 - smoothstep(0.0, 0.26, u)
    keep = smoothstep(0.45, 0.9, lum)[..., None]
    g = g * (1 - night * 0.5 * (1 - keep))
    # a quiet vignette
    yy, xx = np.mgrid[0:h, 0:w].astype(np.float32)
    r = np.sqrt(((xx / w - 0.5) * (w / max(w, h)) * 2) ** 2 + ((yy / h - 0.47) * (h / max(w, h)) * 2) ** 2)
    g = g * (1 - 0.32 * smoothstep(0.35, 1.05, r))[..., None]
    return np.clip(g, 0, 1)


def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(1)
    src = sys.argv[1]
    only = sys.argv[2:] or list(SETS)
    man = {}
    mpath = os.path.join(OUT, 'manifest.json')
    if os.path.exists(mpath):
        man = json.load(open(mpath))
    for name in only:
        cfg = SETS[name]
        us, idx = frames_for(cfg['n'])
        tmp = os.path.join('/tmp', 'nosca-film-' + name)
        files = extract(src, idx, cfg['size'], cfg['crop'], tmp)
        out = os.path.join(OUT, name)
        os.makedirs(out, exist_ok=True)
        for f in os.listdir(out):
            if f.endswith('.webp'):
                os.remove(os.path.join(out, f))
        total = 0; first = 0
        for k, (u, i) in enumerate(zip(us, idx)):
            im = np.asarray(Image.open(files[i]).convert('RGB'), np.float32) / 255
            g = finish(im, u)
            px = Image.fromarray((g * 255 + 0.5).astype(np.uint8))
            fn = os.path.join(out, 'f%03d.webp' % k)
            px.save(fn, 'WEBP', quality=cfg['q'], method=6)
            sz = os.path.getsize(fn); total += sz
            if k == 0:
                first = sz
        man[name] = {'frames': cfg['n'], 'w': cfg['size'][0], 'h': cfg['size'][1], 'pattern': 'f%03d.webp',
                     'kb': round(total / 1024, 1), 'first_kb': round(first / 1024, 1),
                     'source_frames': idx}
        print(f"{name}: {cfg['n']} frames {cfg['size'][0]}x{cfg['size'][1]}, {total / 1048576:.2f} MB, the first {first / 1024:.1f} KB")
    man['credit'] = {'title': 'A sunrise over a field with trees and fog', 'author': 'Matthias Groeneveld',
                     'source': 'https://www.pexels.com/video/a-sunrise-over-a-field-with-trees-and-fog-18309548/',
                     'licence': 'Pexels Licence'}
    os.makedirs(OUT, exist_ok=True)
    json.dump(man, open(mpath, 'w'), indent=1)


if __name__ == '__main__':
    main()
