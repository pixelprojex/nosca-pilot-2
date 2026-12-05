#!/usr/bin/env python3
"""Make every photograph and every loop's poster load at once: for each photograph in assets/photo/MANIFEST.json an
AVIF beside each WebP width (the build offers both, the browser takes the smaller), and for every photograph and
every loop a tiny blurred placeholder (a few hundred bytes of WebP as a data URI, `lqip`), which the build paints as
the picture's own background so nothing is ever a blank box while the real one arrives.

The app's own screens have theirs too (5 December): every still a phone on the pages can hold (assets/*.webp, a
film's first frame included) gets the same placeholder, kept by file name in assets/lqip.json, and the build paints
it under the still. A phone whose picture has not arrived was a white screen in a black case.

    python3 website/tools/photos.py            (only what is missing)
    python3 website/tools/photos.py --force    (all of it again)

Needs Pillow with AVIF (Pillow 11.3 and later carry it)."""
import base64, glob, io, json, os, sys
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')
PHOTO = os.path.join(ASSETS, 'photo')
FORCE = '--force' in sys.argv
NOT_SCREENS = ('_kit-', 'grain.', 'mark-')        # the kit's cards, the paper's grain and the cast mark are not screens


def lqip(path):
    im = Image.open(path).convert('RGB')
    w = 28
    h = max(2, round(im.height * w / im.width))
    im = im.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.8))
    buf = io.BytesIO()
    im.save(buf, 'WEBP', quality=42, method=6)
    return 'data:image/webp;base64,' + base64.b64encode(buf.getvalue()).decode()


def main():
    mp = os.path.join(PHOTO, 'MANIFEST.json')
    m = json.load(open(mp))
    made = 0
    for p in m.get('photos', []):
        for f in p.get('files', []):
            src = os.path.join(PHOTO, f['file'])
            avif = src.rsplit('.', 1)[0] + '.avif'
            if os.path.exists(src) and (FORCE or not os.path.exists(avif)):
                Image.open(src).convert('RGB').save(avif, 'AVIF', quality=52, speed=4)
                made += 1
            if os.path.exists(avif):
                f['avif'] = os.path.basename(avif)
                f['avif_bytes'] = os.path.getsize(avif)
        small = min(p.get('files', []), key=lambda f: f['width'], default=None)
        if small and (FORCE or not p.get('lqip')):
            p['lqip'] = lqip(os.path.join(PHOTO, small['file']))
    for l in m.get('loops', []):
        poster = os.path.join(PHOTO, l['poster']['file'])
        if os.path.exists(poster) and (FORCE or not l.get('lqip')):
            l['lqip'] = lqip(poster)
    with open(mp, 'w') as fh:
        json.dump(m, fh, indent=1, ensure_ascii=False)
        fh.write('\n')
    print(f'{made} AVIF files written; placeholders for {len(m.get("photos", []))} photographs and {len(m.get("loops", []))} loops')
    # the app's screens: one placeholder a still, by file name (a still that has gone leaves the file with it)
    sp = os.path.join(ASSETS, 'lqip.json')
    old = json.load(open(sp)) if os.path.exists(sp) else {}
    new = {}
    for f in sorted(glob.glob(os.path.join(ASSETS, '*.webp'))):
        n = os.path.basename(f)
        if n.startswith(NOT_SCREENS) or n.endswith('-480.webp'):   # a small phone's copy stands on its 780's placeholder
            continue
        new[n] = old[n] if (n in old and not FORCE) else lqip(f)
    with open(sp, 'w') as fh:
        json.dump(new, fh, indent=1, sort_keys=True)
        fh.write('\n')
    print(f'placeholders for {len(new)} screens, {sum(len(v) for v in new.values()) / len(new):.0f} characters each on average')


if __name__ == '__main__':
    main()
