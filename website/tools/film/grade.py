"""The opening film's grade: deep bottle greens in the shadows, the card's gold in the light, the sun the one glowing
colour. A gradient map by luminance (near-black green -> the brand's green -> olive -> gold -> cream), blended with
the frame's own colour held to a quarter of its saturation, under an exposure that rises with the film (first light
arriving as the camera flies on).

grade(rgb, t): rgb float32 HxWx3 in 0..1, t in 0..1 (how far through the film). Returns float32 0..1.
"""
import numpy as np

# luminance stops of the map (sRGB hex), the card's colours
STOPS = [
    (0.00, '#040E0A'),
    (0.10, '#0A2219'),
    (0.24, '#143A2C'),
    (0.42, '#3E4A30'),
    (0.60, '#8C7A48'),
    (0.78, '#D2B06A'),
    (0.92, '#F0D896'),
    (1.00, '#FBF1D6'),
]


def _hex(h):
    h = h.lstrip('#')
    return np.array([int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)], np.float32)


_XS = np.array([s[0] for s in STOPS], np.float32)
_CS = np.stack([_hex(s[1]) for s in STOPS])


def _map(l):
    out = np.empty(l.shape + (3,), np.float32)
    for c in range(3):
        out[..., c] = np.interp(l, _XS, _CS[:, c])
    return out


def _smooth(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def grade(rgb, t, mix=0.72, sat=0.25):
    # exposure: the dark field at first, the light arriving as the camera rises (an S along the film)
    ev = 0.62 + 0.36 * float(_smooth(0.0, 0.85, np.float32(t)))
    x = np.clip(rgb * ev, 0, 1)
    # a gentle S-curve with lifted blacks
    x = x * x * (3 - 2 * x) * 0.55 + x * 0.45
    l = 0.2126 * x[..., 0] + 0.7152 * x[..., 1] + 0.0722 * x[..., 2]
    mapped = _map(l)
    # the frame's own colour, held to a quarter of its saturation
    grey = l[..., None]
    own = grey + (x - grey) * sat
    out = mapped * mix + own * (1 - mix)
    return np.clip(out, 0, 1)
