"""The stills shoot.cjs wrote (PNG, 1170 x 2370: the app under the phone's status bar) -> website/assets/<name>.webp at
780 x 1688, the phone's whole screen: the status bar's 54 points laid above the app in the app's own ground, blank (the
website draws the time, the signal, the Wi-Fi and the battery over it as HTML, so they are never in a picture).
   python3 website/tools/stills.py <rawDir> <assetsDir> [name,name,...] [--present]
Each still is its raw shot at two thirds, Lanczos, WebP at the quality below (method 6). The qualities hold each
picture near the weight the site budgets for it: the dark screens (a clip) carry the higher quality their gradients
need, the opening (its rings grew on 23 November) a step under it, Partners' screens the lower one they were first
shot at."""
import os, sys
from PIL import Image, ImageFilter

DARK, SPLASH, LIGHT, PARTNERS = 94, 91, 86, 80
BAR, PAPER = 54 * 3, (0xFF, 0xFF, 0xFF)   # the status bar at 3x, in the app's own ground (its theme-color, #FFFFFF)
SPORTS = ["golf", "tennis", "rowing", "squash", "padel", "equestrian"]
# the still, the raw shot it is made from, its quality
STILLS = [
    ("coach-today-golf", "coach-today-golf", LIGHT), ("coach-today-actions", "coach-today-actions", LIGHT),
    ("coach-plus-golf", "coach-plus-golf", LIGHT), ("coach-peek", "coach-peek", LIGHT),
    ("coach-log-who", "coach-log-who", LIGHT), ("coach-log-golf", "coach-log-golf", LIGHT),
    ("coach-register", "coach-register", LIGHT), ("coach-calloff", "coach-calloff", LIGHT),
    ("coach-diary-list", "coach-diary-list", LIGHT), ("coach-diary-calendar", "coach-diary-calendar", LIGHT),
    ("coach-chat", "coach-chat", LIGHT), ("coach-thread", "coach-thread", LIGHT),
    ("coach-thread-junior", "coach-thread-junior", LIGHT), ("coach-settings", "coach-settings", LIGHT),
    ("coach-player-file", "coach-player-file", LIGHT), ("coach-markup", "coach-markup", DARK),
    ("coach-compare", "coach-compare", DARK),
    ("player-feed", "player-feed", DARK), ("player-lesson", "player-lesson", DARK), ("player-drills", "player-drills", LIGHT),
    ("player-progress", "player-progress", LIGHT), ("player-progress-attendance", "player-progress-attendance", LIGHT),
    ("player-feed-tennis", "player-feed-tennis", DARK), ("player-drills-tennis", "player-drills-tennis", LIGHT),
    ("parent-family", "parent-family", LIGHT), ("junior-home", "junior-home", DARK), ("junior-drills", "junior-drills", LIGHT),
    # the WhatsApp import, as the coach: the Review list, A day, the List · Feed preview
    ("coach-import-review", "coach-import-review", LIGHT), ("coach-import-day", "coach-import-day", LIGHT),
    ("coach-import-feed", "coach-import-feed", DARK),
    # the Product page's (kept by name): the same screens, on the same real clips
    ("product-feed", "product-feed", LIGHT), ("product-lesson", "product-lesson", LIGHT), ("product-markup", "product-markup", LIGHT),
    ("product-compare", "product-compare", LIGHT), ("product-junior-home", "product-junior-home", LIGHT),
    ("product-diary-list", "product-diary-list", LIGHT),
    # the Partners page's: the same screens as the family's and the coach's, at Partners' weight
    ("partners-family", "parent-family", PARTNERS), ("partners-thread", "coach-thread-junior", PARTNERS),
    ("partners-chat", "coach-chat", PARTNERS), ("partners-junior", "junior-drills", PARTNERS),
] + [(f"coach-today-{s}", f"coach-today-{s}", LIGHT) for s in SPORTS[1:]] \
  + [(f"coach-log-{s}", f"coach-log-{s}", LIGHT) for s in SPORTS[1:]] \
  + [(f"splash-{s}", f"splash-{s}", SPLASH) for s in SPORTS]

# the feed is full-bleed in the app: on these the strip under the status bar is never left in the paper, it is the
# picture just below the header row turned over, blurred and darkened a little (the website draws the clock in white)
FULL_BLEED = {"player-feed", "player-feed-tennis", "junior-home", "product-feed", "product-junior-home", "coach-import-feed"}

# a sheet over the app: the bar is the app's own top row carried up (the scrim's grey), as demos.cjs lays its films'
# bar, so a phone never shows a white band over a dimmed screen (10 December; the 5 December retake did it by hand)
SMEAR = {"coach-plus-golf", "coach-peek", "coach-register", "coach-calloff"}

# taken only when their shot is there: the import's opening page waits for feat/import-launch's redesign
# (shoot.cjs … import-start, then this with the name)
OPTIONAL = [("coach-import-start", "coach-import-start", LIGHT)]

def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    present = "--present" in sys.argv   # only the stills whose raw shot is there (a shoot of some steps)
    raw, out = args[0], args[1]
    only = set(args[2].split(",")) if len(args) > 2 else None
    done, missing = [], []
    for name, src, q in STILLS + OPTIONAL:
        if only and name not in only: continue
        f = os.path.join(raw, src + ".png")
        if not os.path.exists(f):
            if not present and (name, src, q) not in OPTIONAL: missing.append(src)
            continue
        im = Image.open(f).convert("RGB")
        # a shot of the whole screen (the splash, shoot.cjs): taken as it is
        if im.size == (1170, 2532):
            p = os.path.join(out, name + ".webp")
            im.resize((780, 1688), Image.LANCZOS).save(p, "WEBP", quality=q, method=6)
            done.append((name, round(os.path.getsize(p) / 1024, 1)))
            continue
        if im.size != (1170, 2532 - BAR): raise SystemExit(f"{src}.png is {im.size[0]} x {im.size[1]}, not 1170 x {2532 - BAR} (shot at 3x, under the bar?)")
        whole = Image.new("RGB", (1170, 2532), PAPER)
        whole.paste(im, (0, BAR))
        if src in SMEAR:
            whole.paste(im.crop((0, 0, 1170, 1)).resize((1170, BAR)), (0, 0))
        if src in FULL_BLEED:
            piece = im.crop((0, 300, 1170, 300 + BAR)).transpose(Image.FLIP_TOP_BOTTOM).filter(ImageFilter.GaussianBlur(21))
            shade = Image.linear_gradient("L").resize(piece.size).transpose(Image.FLIP_TOP_BOTTOM).point(lambda v: int(v * 0.32))
            whole.paste(Image.composite(Image.new("RGB", piece.size, (0, 0, 0)), piece, shade), (0, 0))
        im = whole
        p = os.path.join(out, name + ".webp")
        im.resize((780, 1688), Image.LANCZOS).save(p, "WEBP", quality=q, method=6)
        done.append((name, round(os.path.getsize(p) / 1024, 1)))
    for name, kb in done: print(f"{name:28} {kb:6} KB")
    print(len(done), "stills written to", out, "· missing raw:", ", ".join(sorted(set(missing))) or "none")
    if missing: sys.exit(1)

if __name__ == "__main__":
    main()
