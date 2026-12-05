# Nosca's website

Two pages. **The home page** (`index.html`) is for shareholders, partners and any coach meeting Nosca for the first
time, each part answering one question: **what it is, and when** (sport in motion from the air, a clay rally, a rowing eight, a putt and two riders
on a beach, one into the next, and over it only the name, "Coaching, linked.", one line and, in its corner, the month
Nosca opens to every coach), **what the coach does** (on the deep green under the card's band), **what
the player keeps** (the app's feed in use, played in a phone at a person's pace), **for which sports** (the six names as large as the page allows, lighting
one by one over a course from the air), **who made it and why** (the name on the card's white back, what we stand for on the olive under its
wedges, and the player's record, the player's own) and **how to start** (the pilot, one Open Nosca with Add to Home Screen as a quiet link beside it, and the two printed
cards laid on the ivory paper). **Features** (`features.html`) is its companion: every function
for the coach, the player and the parent, each in a line saying what it does, beside the app's own screen. Its grounds
are ivory paper, the warmer ivory, the deep green under the first card's band and the olive under the second card's
wedges; its headlines are the app's own title face; gold is a fine line, the seal and a few small capitals. The
header's Features · Story reach them; the footer is the seal, one row of links and one small line.
`product.html`, `story.html` and `partners.html` only send their old addresses on to the page (Partners is gone).

It is launched with the app, as a folder of the same deploy: `https://nosca.netlify.app/about/` (the old address, `nosca-pilot-2.netlify.app`, builds the same and hands a visitor on to the new one). `npm run build` builds the app and then runs `node website/build.mjs --out dist/about`. Every link is relative, and the two app links (`../`, `../install`) reach the app beside it.

## To change it

| Path | What it is |
|---|---|
| `BRIEF.md` | The founder's words and the rules the site is held to. Read it first. |
| `API.md` | The shared foundation: the classes, the motion attributes, how a page is built. |
| `src/pages/*.html` | One file a page (no `<html>` or `<head>`; `src/partials/shell.html` adds them). |
| `src/css/site.css`, `src/js/live.js` | The foundation every page shares. `live.js` is the whole engine and no library: it only says WHEN (a piece arriving, a loop playing, the header's ground), and every movement is CSS on the compositor. `src/css/<page>.css` and `src/js/<page>.js` are a page's own. `src/js/site.js` is the old GSAP engine, kept for the kit page alone (`engine: gsap`); a release ships neither it nor `vendor/`. |
| `src/css/palette.css` | The app's club colours and their lighter half. Written by `scripts/club-palette.py` from the same numbers the app uses; never edit it by hand. |
| `assets/` | Screenshots of the app at 780 × 1688 (WebP, shot from the app's own build: `tools/shoot.cjs`), the feed film (`feed-demo.mp4` and its poster), the mark, `seq/` (frames of the app in use, for the kit page only) and `photo/` (the photographs and the loops, with their credits). `MANIFEST.json` says what each still shows. |
| `vendor/`, `fonts/` | GSAP, SplitText, ScrollTrigger and Lenis, for the kit page alone (no page of the site loads them); Nosca Serif (the app's title face, Noto Serif Display extra-condensed bold: the same files as `src/fonts/`) for every headline, Instrument Sans (the business card's face) for every other word, and Instrument Serif's italic for the Irish word, the one quotation and the card's caption; all under the Open Font Licence (`OFL-*.txt`). All served from the site itself. Nothing loads from another domain. |
| `tools/` | `glide-check.cjs` and `frames.cjs` hold the motion (above); `shoot.cjs` photographs every app screen the site uses from a mock build of the app, the app under the phone's 54-point status bar, which every still and the feed film carry blank (the website draws the visitor's own time, the signal, the Wi-Fi and the battery over it as HTML, and no control of the app may come within the island's box and its margin, `lib.cjs`), and `stills.py` turns the shots into `assets/*.webp` (`make.cjs` runs both) and `screens-small.py` writes the 480 and 600 copies a small phone takes on a phone (any phone include with `sizes`); `feed-demo.cjs` films the app's feed in use, at a person's pace (two quick flicks, a long watch at half speed, a star); `lib.cjs` and `fixtures/db.cjs` are the harness they stand on (a mock build of the app, the e2e mock seeded with believable people, every lesson carrying the real coaching clips in `fixtures/`: a full swing, a chip, a putt, a forehand, a rider over a pole); `markup-plan.json` is where Mark it up's marks are drawn; `photos.py` writes every photograph's AVIF and every picture's blurred placeholder; `cap.cjs` photographs the built pages; `speed.cjs` measures a first visit from an iPhone on a mobile line (the bytes before the first paint, by the load and after a scroll, every request over 200 KB, FCP and LCP, the first film playing and its stalls, long tasks and layout shift); `seq/` makes the image sequences. |
| `site.config.json` | The app's address, the install guide's address and the contact email. |

```
node website/tools/make.cjs stills  # after the app's look changes: a mock build of the app, every still from it (--only home,diary)
node website/tools/feed-demo.cjs    # the feed in use into assets/feed-demo.mp4 (--dist <build> reuses one; --sport tennis|equestrian)
python3 website/tools/photos.py   # AVIF and placeholders for a photograph or loop added to assets/photo/MANIFEST.json
node website/build.mjs            # builds website/dist/, with the kit page, for working on it
node website/build.mjs --watch    # the same, rebuilding on change
WIDTHS=320,390,1440 node website/tools/glide-check.cjs http://localhost:5800 <out>   # the motion, an iPhone's scroll, the clocks
node website/tools/frames.cjs http://localhost:5800 [label] [rate=4]                 # a phone at a quarter speed, scrolled and measured
node website/tools/speed.cjs http://localhost:5800 index.html [label]              # a first visit on an iPhone over fast 4G: bytes, LCP, films, long tasks
cd website/dist && python3 -m http.server 5800
```

Every URL the build writes is relative, so the site works at a domain's root or in a folder.

## Its own address

To give the site a domain of its own, add a second site in Netlify from this same repository with **Base directory** `website`, **Build command** `node build.mjs --out dist --release` and **Publish directory** `website/dist`, then point the domain at it. Nothing else changes.

## Rules it keeps

- **True or absent.** Every fact is from the repository or the founder: six sports, four roles, the development cycles and their dates, the checks that run before a release. A fact we do not have is left out; nothing on a page is a placeholder.
- **The name.** Nosca is an anglicised spelling of the Irish word *nascadh*, which means linking (the founder, 23 November). On a page: "From the Irish *nascadh*, linking." Never "nasc" alone, and no other origin.
- **Colour.** The two printed cards are the art direction: the deep bottle green and the olive, ivory paper (`#FAF7F0`) and a warmer ivory for rest (`#F2ECE0`) in place of white and grey, warm greys for quiet words, and gold only as a line, the seal, a numeral or a few small capitals. Every pair of words and ground reads 4.5:1 or more, on a loop at its brightest too. A sport's colour shows inside its own screen and as the dot beside its name.
- **Type and grid.** Headlines in the sport face (`--title`: Instrument Sans at its narrow width, bold, in capitals; `fonts/InstrumentSans-Var.woff2`, OFL), since the founder asked for the site "more bold … less kind of elegant … because it is still a sporting app"; every other word Instrument Sans; the italic serif for a caption; labels in small capitals tracked wide. One scale, one measure (1240) for the header and every part, and on a desk one grid of twelve columns: the words in the first five, the app, the card and the list's second column from the seventh.
- **Loading.** Everything is on the site itself, and nothing is ever a blank box: each picture stands on its own blurred placeholder (a few hundred bytes inline), photographs come as AVIF or WebP at three widths, each loop's poster is its own first frame (the opening's preloaded and playing from the first frame), and a film is asked for while it is a screen and a half away and set playing within two thirds of a screen, so it is moving before it is seen, and rests once it is further off than that; a film that is only a screen and a half away waits until the page's pictures are in (or the visitor scrolls), and those that wait are asked for one at a time, so on a phone's line they never hold the opening and the pictures back (`live.js`). A phone drawn small on a phone takes its screens at 480 or 600 rather than 780 (`sizes`, `screens-small.py`); from 600 wide up every phone keeps the 780. Every picture's box is reserved (its width and height, or the box it fills), so nothing shifts as it loads.
- **Motion, and nothing waiting.** One mode on every device: the visitor's own scroll, untouched. Nothing is pinned, no script runs on the scroll, nothing takes the scroll over, and **nothing on a page waits for a script to be seen**: every piece stands whole in its place from the first paint (on an iPhone a script's observers and frames can wait until a flick has stopped, and whatever waited on them jumped into the frame then: the founder saw it, 28 November). What moves with the scroll, the browser moves itself (CSS scroll-driven animation, transform and opacity, inside `@supports`): a headline's lines rise out of their own line, a phone comes up tilted back and stands square and rises a little as it passes, the band lays its gold and its stripes drift along it, the printed cards turn over, the pictures behind the parts drift and settle; and three statements light word by word as the page passes through them, as Apple's pages light a paragraph, never under 3:1 when dim (`data-light`). Every clipping part clips with `overflow: clip`, never `hidden`, or the timelines inside it would follow it instead of the page. Where the browser cannot tie an animation to the scroll, nothing moves. The opening alone has an entrance as the page loads. `tools/glide-check.cjs` holds it (an iPhone's momentum scroll: the callbacks held through each fling and let go at its stop, and nothing may change then), and `tools/frames.cjs` measures a phone held to a quarter of its speed. With Reduce Motion on or JavaScript off the page shows whole and still.
- **No pricing anywhere public.** The founder took it off the site on 28 November ("it just reveals too much, and the pricing has not been decided yet"): no part, no header link, no menu or footer link; DECISIONS.md says the same.
- **The import in its own terms, on Features alone.** Since 28 November (the founder, of the About page: off the home page entirely, kept on Features quietly, one feature among the others) the WhatsApp import is one card among the coach's on Features, and it says only what `docs/import/SPEC.md` says the import does: a chat with a player comes in as dated lessons, ticked before anything is added. Never "entire history", email, group chats, WhatsApp's share button or the background (the spec's "What it cannot do"). The import is off until the founder switches it on (CLAUDE.md), so the card goes live with it.
- **The screenshots are the app.** They are shot from the real build against demo data (the names are fictional), every lesson carrying real side-on coaching clips, never a drone shot, and re-shot when the app's look changes (last: 28 November, from the second release, under the phone's status bar). Each phone on the site is an iPhone's screen: the status bar across its top (the visitor's own time, in the iPhone's form for their locale, from one timer a minute for the page; 9:41 with no script), the island in it, the app below it.

## What the founder can add

- A contact email (`site.config.json`, `contactEmail`): the pilot carries it once it is there. While it is empty no address shows anywhere.
- The story's first beat in his own words: when and where Nosca began, and why.
- A real swing or forehand of his own, filmed with consent, for the clips inside the app's screens. They carry licensed side-on clips today (`tools/fixtures/CREDITS.md`); a clip of his own goes in `tools/fixtures/` under the same name and the stills and the film are taken again.
- His own photographs, if he would rather than the licensed ones (`assets/photo/`, the manifest says which picture stands where).
