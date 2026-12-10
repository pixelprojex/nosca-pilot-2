# The website — detail

10 December 2026 · branch `claude/signup-signin-bugs-yj2jn2` at `46c9b30`, which includes the gold-rings preview `14f42f4` · read-only. Part of the design audit (`docs/design/AUDIT-2026-12-10.md`).

Method: built with `node website/build.mjs --out …/audit/web/site`, served locally, shot in Chrome at 1440×900 and 390×844 as a touch device (`html.tap` on). Full-page "at rest" shots with Reduce Motion on; live viewport shots of the film, the pinned scenes, the phone films and the menu; computed styles read from every visible text element (case, size, weight, tracking, line length, contrast). Only `index.html` and `features.html` are real pages; `product.html`, `story.html`, `partners.html` redirect to anchors on the home page.

## 1. Summary: the 10 most important findings

1. **Stock imagery leads the site** (§3.20, §9). High. CONFLICT. The opening film above the fold is Pexels footage (Groeneveld, 18309548), graded with an added sun glow and vignette. The six-sports grounds and the sculler photograph are also Pexels.
2. **The type is Instrument Sans + Instrument Serif** (§3.12). High. The app uses SF Pro and Fraunces and appears inside every phone on the page, so one brand speaks with two type systems.
3. **Every headline is condensed bold capitals** (§6). High. CONFLICT. 29 elements on home, 22 on Features; leading 0.86–0.96.
4. **Eyebrows and tracked capitals everywhere** (§3.3, §6). High. "OPEN TO ALL COACHES" above the fold plus 9 more eyebrow-style labels; nav, footer, menu, SCROLL cue and beat names tracked 0.15–0.5em.
5. **Cream and beige grounds with a grain texture** (§3.4, §5, §3.19). High. #FAF7F0 and #F2ECE0 (darker than the directive's own example to avoid); paper-grain filter imitating craft.
6. **Ordinary content animates in with the scroll** (§3.18, §10). High. CONFLICT. Desk: scroll-tied motion (headlines rise line by line, phones tilt up, photos settle, a statement lights word by word, hairlines draw, parallax). Phone: each piece fades and rises once on arrival.
7. **Many "living" moments instead of one** (§4.6, §10). High. Opening film, app film, six-sports cycle (infinite 15.6 s loop), looping drone grounds, live gold preview; on phones the gold also tilts with the scroll.
8. **Decorative numbering** (§3.9). Medium. Rolling "01 / 04" and "01 / 06" counters (the second over six sports, which are not a sequence); steps "01 02 03" with leading zeros.
9. **Hard ledges, heavy shadows, arrows** (§8, §3.11). Medium. CONFLICT. Keys on solid 3–4px ledges; phone mock-up shadows 18–42%, card shadows 22–30% (directive 4–10%); 3 of 5 keys carry arrows, inconsistently.
10. **Vanity and borrowed statistics** (§3.16, §12). Medium. CONFLICT. "More than 1,500 automated checks" is a developer metric and stale (2,575 checks in 71 suites, `docs/cycles/2026-12-10.md:61`); research tiles show external studies; "2×" drops "and aloud" from what the study compared; "Januario" lacks its accent (Januário).

## 2. Per page (paths under `website/`; H/M/L)

### Home (`src/pages/index.html`)

| Section | Rule | What | Where | Sev | Fix | Conflict? |
|---|---|---|---|---|---|---|
| Opening | §3.20, §9 | Pexels drone film with added glow and vignette | index.html:29; assets/film/CREDITS.md | H | Nosca's own footage of a real lesson, or the app itself; no added glow | CONFLICT 6 Dec |
| Opening | §10, §4.6 | One swipe holds the page ~8.5 s and swallows wheel, touch and key scrolling with no way out on screen; first screen has no words until that swipe | src/js/index.js:151–184; src/css/index.css:126–131 | M | Headline on first paint; let scrolling pass through; film ambient or brief | CONFLICT 6–7 Dec |
| Opening | §3.3, §6 | "OPEN TO ALL COACHES" eyebrow (12px, 0.3em) over a date in capitals; "SCROLL" cue 11.5px, 0.34em | index.html:37, 39; index.css:93, 135 | H | One sentence-case line: "Open to every coach from February 2027." Drop the cue | — |
| All headlines | §6 | Condensed capitals weight 650, leading 0.86–0.96, tracking −0.3% | index.css:35, 177, 243, 550, 627 | H | Sentence case, leading 1.05–1.1, tracking ~−1.5% | CONFLICT 28 Nov |
| Opening headline | §11 | Noun-phrase fragment "Lessons, video and bookings in one app" | index.html:34 | L | One sentence | — |
| App scene | §3.9 | Rolling "01 / 04" counter; beat names tracked caps | index.html:53; index.css:151–166 | M | Remove, or a plain progress line | — |
| App scene | §11 | "Booking without the back-and-forth" idiom | index.html:80 | L | "Players ask for a time from your hours; you confirm it in one tap." | — |
| Six sports | §3.20, §10 | Pexels loops behind the names; on phones the cycle repeats indefinitely | index.html:100–105; index.css:352 | H | Flat green ground or one still; play the cycle once | CONFLICT 6 Dec |
| Six sports | §3.9 | "01 / 06" over sports that are not a sequence | index.html:109 | M | Remove | — |
| Six sports | §3.8 | "Built for six sports" | index.html:113 | L | "Golf, tennis, rowing, squash, padel and equestrian, each in its own terms." | — |
| Research | §3.16, §12, §3.3 | Stat tiles 57%, 2×, 87% under tracked eyebrows; external studies; "2×" mis-states; "Januario" accent | index.html:145–160; index.css:632–633 | M | At most one finding as a sourced sentence, or remove; correct wording and name | CONFLICT 7 Dec |
| Research (phone) | §3.18 | Tiles fade and rise one after another | index.css:641–642 | M | Remove the animation | CONFLICT 6 Dec |
| Roles | §3.3 | COACH / PLAYER / PARENT gold labels tracked 0.26em | index.css:372 | M | Sentence-case labels, body size, 600 | — |
| Roles | §3.18 | Three phones fan open on arrival | index.css:390–399, 537–543 | L | Show the fan open | CONFLICT 6 Dec |
| WhatsApp, Pilot | §3.9 | Steps "01 02 03" gold, tracked, leading zeros | index.css:554–556 | L | Plain "1. 2. 3." in text colour | — |
| Name | §3.5, §3.12, §6 | "nascadh," in Instrument Serif italic inside a sans headline; comma italic | index.html:220; index.css:417; src/css/site.css:189 | M | One face; `lang="ga"` or quotation marks; comma roman | — |
| Name | §3.18 | Statement lights word by word on scroll | index.html:220; site.css:704–711, 843–848 | M | Static, full ink | CONFLICT 28 Nov |
| Name | §3.16 | "…more than 1,500 automated checks" (true: 2,575) | index.html:222 | M | Remove, or true figure dated | CONFLICT 7 Dec |
| Name: gold preview `14f42f4` | §4.6, §10 | WebGL gold rings follow the pointer; on phones they tilt with the scroll (index.js:486–491, 542), breaking the 6 Dec phone rule | src/js/index.js:342–544 | M | One signature moment; if gold kept, one pass of light, no phone tracking | Preview awaiting the founder.s yes |
| Privacy | §3.20, §3.18 | Pexels sculler photo with parallax | index.html:230; site.css:713–717 | M | Own photograph or none; static | CONFLICT 28 Nov |
| Pilot | §3.11 | "Message @noscasports →" | index.html:255 | M | No arrow (or one ↗ on the external link only) | — |
| Pilot | §3.3 | "WHO PAYS" tracked caps | index.html:259; index.css:572 | L | Sentence-case subhead | — |
| Pilot | §11 | "Tested the pilot? Tell us how it went" (question) | index.html:263 | L | "Send feedback on the pilot" | — |
| Every section | §8, §4.2 | Panels with 56px rounded top corners slide over the one before, gold edge; 44px gold hairline over 8 headlines | site.css:37, 157, 790; index.css:483–484 | L | Straight edges, space between sections, no repeated hairline | — |

### Features (`src/pages/features.html`)

| Section | Rule | What | Where | Sev | Fix | Conflict? |
|---|---|---|---|---|---|---|
| All headings | §6 | "WHAT NOSCA DOES" at 150px; 22 headings and labels in caps | src/css/features.css:13, 16 | H | Sentence case | CONFLICT 28 Nov |
| Section index | §6 | "FOR THE COACH …" tracked 0.16em, sticky | features.css:26 | L | Sentence case, normal tracking | — |
| Parent cards | §2 | "Booking for a child" shows a junior's thread, not a booking | features.html:91 | M | Relabel "Messages for a child" or show the booking sheet | — |
| Phone grids | §3.18 | Every phone tilts up on arrival, staggered | features.css:73–101; site.css:681–685, 833–835 | M | Static | CONFLICT 5–6 Dec |
| Closing | §3.12, §6 | A whole line in Instrument Serif italic | features.html:103; features.css:113 | L | Body face, roman | — |
| Closing | §3.11 | "Open Nosca →" | features.html:105 | L | Drop the arrow | — |

### Shared header, footer, menu; redirect pages

| Section | Rule | What | Where | Sev | Fix | Conflict? |
|---|---|---|---|---|---|---|
| Header, footer, menu | §6, §3.3 | Nav 12–12.5px caps tracked 0.15–0.16em; phone menu 34–58px condensed caps | site.css:282, 335, 352 | M | Sentence case, normal tracking | CONFLICT 28 Nov |
| Header key | §7 | "Open Nosca" 40px tall on phones | site.css:253 | L | ≥ 44px | — |
| Footer | §11 statutory | No Privacy or Terms link though the page posts feedback into the database | src/partials/footer.html | M | Add both | — |
| product, story, partners | §3.17 | Title "Nosca · One platform. Every lesson. Better coaching." | src/pages/product.html:9 (story, partners same) | L | Use the home page's title | — |
| Business card back | §3.17 | "Coaching, linked." visible while the card turns | src/partials/cardback.html:7 | L | Keep the printed card; show only its front | — |

## 3. Site-wide systemic findings

- **Type scale (§6).** At 1440 the home page uses 19 sizes (12, 12.5, 13, 14, 15, 16, 16.5, 17, 18, 20.9, 21.6, 38.9, 40.3, 41.2, 63.4, 90, 99.4, 106.6, 144px); three label sizes within a pixel; a 1.8× jump 21.6→38.9; four weights (400, 500, 600, 650); every size px, never rem (ignores the reader's font-size setting); several headlines `white-space:nowrap` (index.css:89, 369, 551, 628). Fix: one family, 1.25 modular scale as rem tokens, two weights.
- **Palette (§5).** Cream/beige grounds + grain (site.css:14, 792–793); two accents (green for actions, gold as ornament on every section); two sets of greys, warm and Apple's (site.css:19, 150). Contrast passes AA (ink 15.9:1, greys 4.6–7.0:1, gold labels 5.3–5.8:1, header 9:1). Fix: white/neutral ground, green the single accent, gold kept to the mark.
- **Motion (§10).** Desk: scroll-tied motion on every headline, phone, photo, statement and hairline, parallax, two pinned sections (site.css:675–718, 759–778). Phone: entrances 1–1.4 s (site.css:817–848; directive 150–450 ms). Looping films and live gold on top. Fix: one signature moment; everything else static.
- **Imagery (§9).** All 26 photographs, 13 loops and the film are Pexels stock, heavily graded (assets/photo/CREDITS.md). The phones show the real app from a mock build — the site's richest asset.
- **Elevation and radius (§8).** Keys on solid ledges (site.css:244–258). Shadows: phone mock-ups 0.18/0.42/0.38 (site.css:480); business cards 0.30/0.22 (site.css:559); gold mark drop shadow 0.24 (index.css:408–410). Radii 4, 6, 12, 16, 18, 26, 56px. Fix: two-layer shadows at 4–10%; one radius family.
- **Tokens (§1.2, §7).** Colours are tokens (site.css:9–43); spacing, type sizes, radii, durations hard-coded; 101 px font declarations; gaps 10, 14, 18, 22, 26, 30, 34px off the 8-point grid. Section spacing ~130px at 1440 (within 96–160); phone side margin 23px (within 20–24).
- **Stacked clichés (§2).** First screen: dark cinematic stock film, gradient veil, centred gold logo, widely tracked wordmark, tracked caps nav, tracked "SCROLL" over a fading line.

## 4. Conflicts with the founder's recorded decisions

- Opening film — 6 Dec "absolutely amazing … works so much better than what we had with the scrolling"; 7 Dec no scroll may skip it, no Skip key.
- Stock imagery — brief 28 Nov "we could use stock images or stock videos … very, very classy".
- Capital headlines — 28 Nov "make everything a little bit more bold … less kind of elegant … because it is still a sporting app".
- Motion — 5 Dec "still so choppy … not enough dynamics" (pinned scenes); 6 Dec phone entrances seen as a recording and approved; 28 Nov "more of the highlighting text from Apple"; 6–7 Dec sports and app as phone films.
- Research figures — 7 Dec "actual statistics and facts".
- "1,500 automated checks" — 7 Dec brief (on 28 Nov the founder said of such figures "customers do not care").
- Gold foil (28 Nov) and Duolingo-style keys (9 Dec, app; the site follows).
- Ivory grounds — 28 Nov render, kept in the 5 Dec restore; the founder.s own app rule agrees with the directive ("closer to white", "Never a cream page again").
- Live gold `14f42f4` — 9 Dec reference reel ("a statue follows your mouse … super expensive"); still a preview; approved it becomes a second signature moment and breaks the 6 Dec phone rule.

## 5. Already meets

- No pastel blobs, emoji or sparkles, pill badges, pulsing live dots, thick left borders, feature icons in tinted tiles, grids of bordered cards.
- Phone clocks show the visitor's real time.
- Copy: no banned words in visible text, alt text, titles or descriptions apart from "Built for"; no exclamation marks; consistent Irish/British spelling; interpuncts only in citations, titles and the footer.
- The feedback form's error says what happened and what to do next.
- The footer discloses demo data in the app screens; no price anywhere.
- Near-black ink #1C1C1E; AA contrast throughout; dimmed highlight words ≥ 3:1 at large sizes.
- Reduce Motion honoured fully (film does not play, nothing pinned or animated, gold drawn once and still, page transitions off).
- First screen ~70% empty; one monumental headline per screen in the opening; no stacked glass.
- Section spacing within §7 at both widths.
- Research sourced with sample sizes and units.
- The story names the founder in one plain clause.

Capture note: the full-page "live" shot at 390 draws the app film's four beats on top of each other — an artefact of the capture method; live, only one beat shows.
