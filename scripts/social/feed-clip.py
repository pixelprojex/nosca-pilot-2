# The app's real feed screen with another clip under it (12 December 2026). The website's feed still carries the
# Kampus golfer (ledger V27), which the founder has seen on every surface, so a cover lays a fresh photograph under the
# screen's own chrome: the clip is the photograph, and everything the app draws over a clip (the status band, the
# header's words and glyphs, the glass panel, the strip, the tab bar, the dark floor) is taken from the screenshot.
#   python3 feed-clip.py <screen.webp> <photo> <out.webp> <scale> <dx> <dy> [gain] [sat]
#     scale  the photograph is drawn at `scale` of its own size
#     dx dy  where the photograph's top-left lands on the 780 x 1688 screen (negative moves it up and left)
#     gain sat  its exposure and saturation, to sit as a phone's clip does under the feed's chrome (0.78, 0.86)
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
Image.MAX_IMAGE_PIXELS = None
screen, photo, out = sys.argv[1:4]
scale, dx, dy = float(sys.argv[4]), int(sys.argv[5]), int(sys.argv[6])
gain, sat = (float(sys.argv[7]), float(sys.argv[8])) if len(sys.argv) > 8 else (0.78, 0.86)
S = Image.open(screen).convert("RGB")
W, H = S.size                                                     # 780 x 1688, the app at 2x
P = Image.open(photo).convert("RGB")
P = P.resize((round(P.width * scale), round(P.height * scale)), Image.LANCZOS)
from PIL import ImageEnhance
P = ImageEnhance.Brightness(ImageEnhance.Color(P).enhance(sat)).enhance(gain)
clip = Image.new("RGB", (W, H), "black")
clip.paste(P, (dx, dy))
c = np.asarray(clip, np.float32)
# what the feed does to its clip: the status band is the clip blurred under the bar; the floor darkens from just above
# the panel to the tab bar (measured off the screenshot: grass at 80 over the panel, 25 under it, 12 at the foot)
band = np.asarray(clip.crop((0, 0, W, 106)).filter(ImageFilter.GaussianBlur(14)), np.float32)
c[:106] = band * 0.92 + 255 * 0.03
y = np.arange(H, dtype=np.float32)[:, None, None]
floor = np.interp(y, [0, 860, 990, 1360, 1520, H], [1, 1, 0.55, 0.24, 0.17, 0.10])
c *= floor
top = np.interp(y, [106, 180, 280, 420], [0.62, 0.52, 0.62, 1.0]); top[y < 106] = 1   # the feed's soft top scrim
c *= top
s = np.asarray(S, np.float32)
L = s.mean(2)
mask = np.zeros((H, W), np.float32)
def rrect(box, r):
    m = Image.new("L", (W, H), 0); ImageDraw.Draw(m).rounded_rectangle(box, r, fill=255)
    return np.asarray(m.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255
# the glass panel, the strip and the tab bar are the screenshot's own, whole
mask = np.maximum(mask, rrect((32, 981, 748, 1353), 32))
strip = np.zeros((H, W), np.float32); strip[1384:1402] = (L[1384:1402] > 70).astype(np.float32)
mask = np.maximum(mask, np.asarray(Image.fromarray(np.uint8(strip * 255)).filter(ImageFilter.GaussianBlur(0.7)), np.float32) / 255)
mask = np.maximum(mask, rrect((30, 1514, 750, 1644), 66))
# the header: its words and glyphs (white), Feed's gold bar and the face's disc, lifted off the old clip by their
# brightness, with a pixel of their own soft shadow kept so they read on any picture
hdr = np.zeros((H, W), np.float32)
band_h = slice(160, 290)
lum = L[band_h]
gold = (s[band_h, :, 0] > 120) & ((s[band_h, :, 0] - s[band_h, :, 2]) > 40) & ((s[band_h, :, 1] - s[band_h, :, 2]) > 20)
hdr[band_h] = np.clip((lum - 95) / 120, 0, 1)
hdr[band_h] = np.maximum(hdr[band_h], gold.astype(np.float32))
disc = Image.new("L", (W, H), 0); ImageDraw.Draw(disc).ellipse((538, 190, 610, 262), fill=255)
hdr = np.maximum(hdr, np.asarray(disc.filter(ImageFilter.GaussianBlur(0.8)), np.float32) / 255)
mask = np.maximum(mask, hdr)
shadow = np.asarray(Image.fromarray(np.uint8(hdr * 255)).filter(ImageFilter.GaussianBlur(3)), np.float32) / 255
c *= (1 - 0.55 * np.clip(shadow - hdr, 0, 1))[..., None]
o = c * (1 - mask[..., None]) + s * mask[..., None]
Image.fromarray(np.uint8(np.clip(np.round(o), 0, 255))).save(out, quality=94, method=6)
print("feed", out, (W, H))
