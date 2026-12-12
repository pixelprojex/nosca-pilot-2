# Writes a cover for Instagram: a fine luminance grain (sigma ~1.3 levels) so a smooth ground never bands after
# Instagram re-compresses it, then JPEG at 95 with full colour (4:4:4). Also writes the grid's crop (the middle
# 1080 x 1440; a 4:5 picture's middle 3:4) beside it.   python3 finish.py <in.png> <cover.jpg> [<tile.jpg>]
import sys
import numpy as np
from PIL import Image
src, cover = sys.argv[1], sys.argv[2]
im = np.asarray(Image.open(src).convert("RGB"), np.float32)
seed = sum(map(ord, src)) % (2 ** 32)
noise = np.random.default_rng(seed).normal(0, 1.3, im.shape[:2])[..., None]
out = Image.fromarray(np.uint8(np.clip(np.round(im + noise), 0, 255)), "RGB")
out.save(cover, quality=95, subsampling=0, optimize=True)
if len(sys.argv) > 3:
    w, h = out.size
    if w * 5 == h * 4:   # a carousel's 4:5 first picture: the grid shows its middle 3:4, the whole height
        cw = h * 3 // 4
        tile = out.crop(((w - cw) // 2, 0, (w - cw) // 2 + cw, h))
    else:
        top = (h - 1440) // 2 if h > 1440 else 0
        tile = out.crop((0, top, 1080, top + 1440))
    tile.save(sys.argv[3], quality=92, optimize=True)
