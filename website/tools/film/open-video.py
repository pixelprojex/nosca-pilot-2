"""THE OPENING'S FILM, as a real film: one swipe plays it (js/index.js), the phone's own decoder runs it.

The footage is Matthias Groeneveld's "A sunrise over a field with trees and fog" (Pexels, 18309548, Pexels Licence).
Fetch its 4K file first, then:

  curl -o /tmp/fog-sunrise.mp4 https://videos.pexels.com/video-files/18309548/18309548-uhd_3840_2160_30fps.mp4
  /usr/bin/python3 website/tools/film/open-video.py /tmp/fog-sunrise.mp4 [p|l]      (numpy, Pillow, ffmpeg)

It writes, into assets/film/:
  open-p.mp4  1080 x 1920, the upright cut (1215 x 2160 of the 4K frame, a little left of centre, on the sun)
  open-l.mp4  1920 x 1080, the whole frame
  open-p.webp, open-l.webp      the first frame, the still the page opens on (and the still at rest)
  open-p-end.webp, open-l-end.webp   the last frame, which stands once the film has played
H.264 High, 30 fps, yuv420p, bt709, +faststart, no sound.

THE TIME: 4 s to 27 s of the clip in DURATION seconds: the camera low over the dark field, on through the mist to the
row of trees with the sun behind them, up over the trees and out over the misty country as the sun clears the horizon.
It leaves its first frame gently and comes to rest gently (SPEED: a quarter of its pace at each end), and in between
runs at about two and a half times the drone's own pace, which still reads as a slow, calm flight. Each frame is the
average of the clip's frames it spans (a half shutter), so the faster pace reads as motion, not as steps.
THE SKY: the plane's vapour trail, which crosses the sky above the sun from the top of the frame, is taken out of
every frame (TRAIL: found in each frame near where it always runs, and filled across from the sky either side).
THE GRADE: grade.py's finish(): the card's deep bottle green, its gold, the sun the one glow, the light
arriving as the film plays; a whisper of dither so the dark gradients never band.
"""
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from grade import finish  # noqa: E402

ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
OUT = os.path.join(ROOT, 'assets', 'film')
SRC_FPS = 30000 / 1001
FPS = 30
T0, T1 = 4.0, 27.0
DURATION = 9.3
CUTS = {
    'l': dict(size=(1920, 1080), crop=None, crf=19, trail=(720.0, -0.63), w=11),
    # the upright cut: 1215 x 2160 of the 3840 x 2160 frame, from x = 871 (centred at .385 of the width, on the sun)
    'p': dict(size=(1080, 1920), crop=(1215, 2160, 871), crf=19, trail=(505.8, -0.63), w=18),
}


def smoothstep(a, b, x):
    x = np.clip((x - a) / (b - a), 0, 1)
    return x * x * (3 - 2 * x)


def source_times(n):
    """the clip's time for each of the film's n frames: a quarter pace at each end, easing to full pace by a tenth in
    and from four fifths on, scaled so the film runs T0 to T1"""
    u = np.linspace(0, 1, 4001)
    v = 0.25 + 0.75 * smoothstep(0.0, 0.12, u) - 0.75 * smoothstep(0.78, 1.0, u)
    s = np.concatenate([[0], np.cumsum((v[1:] + v[:-1]) / 2 * np.diff(u))]); s /= s[-1]
    uk = np.linspace(0, 1, n)
    return T0 + (T1 - T0) * np.interp(uk, u, s), uk


def untrail(f, c0, m, w):
    """take the vapour trail out: find the thin bright line near x = c0 + m*y in this frame and fill each row across it
    from the sky either side"""
    h, wd, _ = f.shape
    L = f.astype(np.float32) @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    ymax = int(h * 0.44)
    band = L[:ymax]
    blur = np.asarray(Image.fromarray(np.clip(band, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(w * 1.1)), np.float32)
    r = band - blur
    ys, xs = np.nonzero(r > 2.5)
    pred = c0 + m * ys
    sel = np.abs(xs - pred) < w * 4
    c, mm = c0, m
    if sel.sum() > 40:
        for tol in (w * 3, w * 1.5, w * 0.8):
            A = np.vstack([ys[sel], np.ones(sel.sum())]).T
            mm, c = np.linalg.lstsq(A, xs[sel], rcond=None)[0]
            sel = np.abs(xs - (c + mm * ys)) < tol
            if sel.sum() < 30:
                break
        if abs(mm - m) > 0.15 or abs(c - c0) > w * 6:
            c, mm = c0, m
    out = f.astype(np.float32)
    soft = np.asarray(Image.fromarray(f).filter(ImageFilter.GaussianBlur(2)), np.float32)
    Ls = soft @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    for y in range(ymax):
        xc = c + mm * y
        # the trail's own place in this row: the brightest thin thing near the line (it bends a little)
        s0, s1 = int(max(0, xc - 3 * w)), int(min(wd - 1, xc + 3 * w))
        if s1 - s0 > 2:
            row = r[y, s0:s1 + 1]; j = int(np.argmax(row))
            if row[j] > 2.0:
                xc = s0 + j
        a, b = int(np.floor(xc - w)), int(np.ceil(xc + w))
        if b <= 0 or a >= wd - 1:
            continue
        a2, b2 = max(a, 0), min(b, wd - 1)
        la, lb = soft[y, a2], soft[y, b2]
        # only over sky: both sides light and alike, and nothing darker (a tree) between them
        A, B = Ls[y, a2], Ls[y, b2]
        if min(A, B) < 60 or abs(A - B) > 14 or Ls[y, a2:b2 + 1].min() < min(A, B) - 8:
            continue
        xs_ = np.arange(a2, b2 + 1)
        t = ((xs_ - a2) / max(1, (b2 - a2)))[:, None]
        fill = la * (1 - t) + lb * t
        # feather the edges of the fill into the frame
        edge = np.minimum(xs_ - a2, b2 - xs_) / (w * 0.35)
        k = np.clip(edge, 0, 1)[:, None]
        out[y, a2:b2 + 1] = out[y, a2:b2 + 1] * (1 - k) + fill * k
    return np.clip(out, 0, 255).astype(np.uint8)


def render(src, key):
    cfg = CUTS[key]
    W, H = cfg['size']
    n = int(round(DURATION * FPS))
    times, us = source_times(n)
    step = (T1 - T0) / (n - 1)
    lo_f = int(np.floor((T0 - step) * SRC_FPS)); hi_f = int(np.ceil((T1 + step) * SRC_FPS))
    vf = []
    if cfg['crop']:
        cw, ch, x0 = cfg['crop']; vf.append(f'crop={cw}:{ch}:{x0}:0')
    vf.append(f'scale={W}:{H}:flags=lanczos')
    dec = subprocess.Popen(['ffmpeg', '-v', 'error', '-ss', f'{lo_f / SRC_FPS:.4f}', '-i', src, '-frames:v', str(hi_f - lo_f + 1),
                            '-vf', ','.join(vf), '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
    mp4 = os.path.join(OUT, f'open-{key}.mp4')
    enc = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                            '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
                            '-c:v', 'libx264', '-profile:v', 'high', '-preset', 'slow', '-crf', str(cfg['crf']), '-tune', 'film', '-aq-mode', '3',
                            '-g', '30', '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv',
                            '-movflags', '+faststart', '-an', mp4], stdin=subprocess.PIPE)
    size = W * H * 3
    buf = {}
    nxt = lo_f
    rng = np.random.default_rng(7)

    def frame_at(i):
        nonlocal nxt
        while nxt <= i:
            raw = dec.stdout.read(size)
            if len(raw) < size:
                break
            f = np.frombuffer(raw, np.uint8).reshape(H, W, 3)
            buf[nxt] = untrail(f, cfg['trail'][0], cfg['trail'][1], cfg['w'])
            nxt += 1
        return buf.get(i) if i in buf else buf[max(buf)]

    first = last = None
    for k in range(n):
        t = times[k]
        # a half shutter: the clip's frames within a quarter of a step either side of this frame's time
        a = int(np.floor((t - step * 0.25) * SRC_FPS)); b = int(np.ceil((t + step * 0.25) * SRC_FPS))
        a = max(a, lo_f); b = max(a, min(b, hi_f))
        acc = np.zeros((H, W, 3), np.float32)
        for i in range(a, b + 1):
            acc += frame_at(i).astype(np.float32)
        img = acc / (b - a + 1) / 255
        for i in [j for j in buf if j < a - 2]:
            del buf[i]
        g = finish(img, float(us[k]))
        q = np.clip(g * 255 + (rng.random(g.shape, np.float32) - rng.random(g.shape, np.float32)) * 0.8, 0, 255).astype(np.uint8)
        enc.stdin.write(q.tobytes())
        if k == 0:
            first = np.clip(g * 255 + 0.5, 0, 255).astype(np.uint8)
        if k == n - 1:
            last = np.clip(g * 255 + 0.5, 0, 255).astype(np.uint8)
        if k % 30 == 0:
            print(f'{key}: {k}/{n}', flush=True)
    enc.stdin.close(); enc.wait(); dec.stdout.close(); dec.wait()
    Image.fromarray(first).save(os.path.join(OUT, f'open-{key}.webp'), 'WEBP', quality=90, method=6)
    Image.fromarray(last).save(os.path.join(OUT, f'open-{key}-end.webp'), 'WEBP', quality=88, method=6)
    kb = {f: round(os.path.getsize(os.path.join(OUT, f)) / 1024, 1) for f in (f'open-{key}.mp4', f'open-{key}.webp', f'open-{key}-end.webp')}
    print(key, kb)
    return {'w': W, 'h': H, 'frames': n, 'fps': FPS, 'duration': round(n / FPS, 3), 'kb': kb}


def main():
    if len(sys.argv) < 2:
        print(__doc__); sys.exit(1)
    keys = sys.argv[2:] or ['p', 'l']
    os.makedirs(OUT, exist_ok=True)
    mpath = os.path.join(OUT, 'video.json')
    man = json.load(open(mpath)) if os.path.exists(mpath) else {}
    for key in keys:
        man[key] = render(sys.argv[1], key)
    man['credit'] = {'title': 'A sunrise over a field with trees and fog', 'author': 'Matthias Groeneveld',
                     'source': 'https://www.pexels.com/video/a-sunrise-over-a-field-with-trees-and-fog-18309548/', 'licence': 'Pexels Licence'}
    json.dump(man, open(mpath, 'w'), indent=1)


if __name__ == '__main__':
    main()
