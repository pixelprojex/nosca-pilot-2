"""A smaller copy of each app screen a small phone on the pages holds: assets/<name>-480.webp (480 x 1039) or
assets/<name>-600.webp (600 x 1298) beside assets/<name>.webp (780 x 1688). A phone include that carries sizes="…"
(the width its screen is drawn at) and small="480|600" (480 if not said) is offered both by the build, and the
browser takes the small copy wherever it covers the screen's own pixels:
- the three phones that fan on the home page and Features' further functions (small="480"): a phone's 93 to 148 px
  at two or three pixels a point;
- the six sports' two phones (small="600"): a phone's 139 to 200 px at two or three.
A screen drawn larger still takes the 780, and so does every phone from 600 wide up (the pages' sizes say 780px
there): at a desk's one or two pixels a point the 780 drawn small is a touch crisper than a small copy, and the
founder judges the site on a desk too; at a phone's three the two cannot be told apart.
Made from the 780, Lanczos, WebP at the still's own quality (stills.py: the dark screens 94, the openings 91, the rest
86). Run it after stills.py has written the screens again.
    python3 website/tools/screens-small.py            (only what is missing)
    python3 website/tools/screens-small.py --force    (all of it again)"""
import glob, os, re, sys
from PIL import Image

HERE = os.path.dirname(os.path.abspath(__file__))
ASSETS = os.path.join(HERE, '..', 'assets')
PAGES = os.path.join(HERE, '..', 'src', 'pages')
sys.path.insert(0, HERE)
sys.dont_write_bytecode = True
from stills import STILLS  # noqa: E402  (the name of each still and its quality)

QUALITY = {name: q for name, _, q in STILLS}


def small_screens():
    """(screen, width) for every screen named in a phone include that carries sizes="…" on a page"""
    out = set()
    for page in glob.glob(os.path.join(PAGES, '*.html')):
        for inc in re.findall(r'<!--\s*@include\s+phone\b([^>]*?)-->', open(page).read()):
            if not re.search(r'\bsizes="', inc): continue
            w = 600 if re.search(r'\bsmall="600"', inc) else 480
            m = re.search(r'\bscreens="([^"]*)"', inc)
            if m: out.update((n.strip(), w) for n in m.group(1).split(',') if n.strip())
    return sorted(out)


def main():
    force = '--force' in sys.argv
    made = 0
    for name, w in small_screens():
        src = os.path.join(ASSETS, name + '.webp')
        out = os.path.join(ASSETS, f'{name}-{w}.webp')
        if not os.path.exists(src) or (os.path.exists(out) and not force): continue
        im = Image.open(src).convert('RGB')
        im.resize((w, round(im.height * w / im.width)), Image.LANCZOS).save(out, 'WEBP', quality=QUALITY.get(name, 86), method=6)
        made += 1
        print(f'{name}: {os.path.getsize(src) // 1024} KB -> {w}: {os.path.getsize(out) // 1024} KB')
    print(f'{made} written')


if __name__ == '__main__':
    main()
