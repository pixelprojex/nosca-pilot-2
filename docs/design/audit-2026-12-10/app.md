# The app's screens — detail

Part of the design audit of 10 December 2026 (`docs/design/AUDIT-2026-12-10.md`). The app-screens review against the Premium Design Directive, §3–10 and §13. Read-only: nothing in the app was changed. `N:1234` is `src/Nosca.jsx` line 1234 at commit 46c9b30; `Auth`, `Arrival` and `Install` are files in `src/pages/`, `App` is `src/App.jsx`. **C** marks a finding that would reverse a recorded founder decision.

## 1. Summary
1. Opaque ledges and 1.5px rings on almost every surface (§8). H, systemic, C.
2. Everything boxed: six stacked cards on the coach's home, one-row cards for Reminder, All lessons, Edit, About Nosca and "Sat 12 Dec · 1 lesson" (§3.7). H, C.
3. About ten button styles against §13's three, plus a gradient sheen on every raised key (§5). H, partly C.
4. Glyphs on tinted pastel tiles and discs (§3.14, §9). H, C.
   - the round keys on the player file, peek, log media and group page;
   - the no-video poster, a sport glyph in a sage square, on every lesson list;
   - the bell's discs and badges in a different colour per kind of notice.
5. The accent budget is blown: since the one-family keys of 9 Dec, the sport's green floods the plus sheet, peek, player file, log and Setup (§5). H, C.
6. Fraunces with its soft and wonky axes at 620 for every H1, section head, sheet title, figure, chart label and monogram (§6, §3.12). H/M, C.
7. No dark mode and no Dynamic Type: no `prefers-color-scheme`, a fixed-pixel type ladder (§5, §6, §1.4). H, partly C.
8. Motion everywhere (§3.18, §3.10, §4.6, §10). M–H, C.
   - list staggers, H1s rising, title rules drawing in;
   - overshoot "pops": star 1.28×, stamp, tally, ticks;
   - three signature moments: a 4.9 s splash on every open, the Logged burst with sound, the Celebration with sparks;
   - looping decoration: the landing crossfade, breathing discs, a pulsing live dot, a scroll-linked foil light.
9. Gold ornament on every screen (§2). M, C.
   - a 28×2 rule under every H1;
   - pinstripe wedges on the next card, empty tabs, Arrival, the feed's no-video background and the coach card;
   - foil that moves with the scroll.
10. Front door: stock photos in a looping crossfade with a gradient scrim and a letter-spaced capitals wordmark; the splash adds three letter-spaced capitals lines and runs 4.9 s (§3.20, §3.3, §10). M, C.

## 2. Systemic findings

| # | Finding | Rule | Code | Reaches | Sev | Fix | C |
|---|---|---|---|---|---|---|---|
| S1 | Opaque 2–4px ledge with no blur plus a 1.5px ring; keys sit on raised cards, giving four depth levels | §8 | `CARD_SHADOW`/`CARD_FACE` N:553,559; `.nsc-list`/`.nsc-group` N:37,51; `.nsc-day` N:2735; `press3d`/`LIP_H` N:947–962; `.n-key` N:2748; `HeaderKeys` N:11115; Segmented thumb N:9869; bubble N:19979; `AskKeys` N:11100 | Every screen | H | 0.5–1px low-opacity hairline, or one soft two-layer shadow; press by darkening or scaling; no raised keys on cards | Yes |
| S2 | A bordered card for everything, including one-row cards | §3.7, §7 | `LIST_CSS` N:24–71; `AboutRow` N:2660; `CoachToday` N:15332; `PlayerPractice` N:18445; `RosterPlayer` N:16998 | Home, Drills, player file, roster, group, Settings, Progress, child screen, bell, import | H | Group with space and dividers; cards only for discrete tappable objects | Yes |
| S3 | About ten button styles: deep accent, pale family, pale round, white paper, red quiet, DANGER, text, `HeaderAdd` square, header capsule, SEL chosen, download disc, `PlusKey`, feed light and dark keys; a gradient sheen on every raised key | §13, §5 | `Button` N:10185; `fillOf`/`roundOf` N:777,805; `TINT`/`SEL`/`RED_KEY` N:880–920; sheen N:2747; `HeaderAdd` N:10730; `PlusKey` N:3217 | All | H | Three tiers (filled accent, subtle fill, text); option chips; no sheen | Partly |
| S4 | Tinted icon tiles and discs; icons coloured differently per kind | §3.14, §9 | `roundOf` N:805; blank `Poster` N:6681; `KIND_ROLE`/`BellFace` N:22025,22052; group disc N:9171 | Lesson lists, feed with no video, player file, peek, log, group, bell, catch-up, Diary | H | Monochrome glyph on a neutral surface or no glyph; a neutral tile or real frame for "no video"; one badge colour | Yes |
| S5 | Green on every function key and every chosen state | §5 | `ONE_FAMILY`/`KEY_TONE` N:774–793; `SEL` N:896 | Plus sheet, peek, player file, log, Setup, group page | H | Accent only on the one primary action; neutral function keys | Yes |
| S6 | Fraunces `"SOFT" 100, "WONK" 1` at 620 for the H1, every `RowHead`, sheet titles, figures, charts and initials | §6, §3.12 | `serif`/`SOFT`/`TYPE` N:1724–1820; `RowHead` N:10176; `Avatar` N:11062; `index.css`:57 | Every screen | H/M | SF for heads, sheets, initials and charts; serif, if kept, for one H1 per screen at semibold or regular | Yes |
| S7 | Gold rule under every H1; pinstripes; foil gradient whose light moves with the scroll | §2, §10 | `PageHead` N:10103; `CardFoil` N:14977; `Pinstripes` N:2641; `FOIL_CSS`/`nscFoil` N:705–741 | Every title; home, empty tabs, feed, Arrival, coach card, /install | M | Drop the rule; foil on the mark only, with no scroll-linked light | Yes |
| S8 | Entrance animation on ordinary content | §3.18, §10 | `rowIn` stagger N:42–46; H1 `setIn` and rule `ruleIn` N:10100–10104; card `setIn` N:2706,15450; feed panel `fadeUp` N:7370 | Every list and title | M | Content simply present; keep push, pop and sheet transitions | Yes |
| S9 | Overshoot pops, three signature moments, looping decoration | §10, §4.6, §3.10 | keyframes N:2770–2824; splash `HOLD` N:2919; burst N:4300,4356; Celebration N:8718–8765; `breathe` N:3885,7892; `pulseDot` N:6194; `landCycle` Auth:282 | Star, downloads, burst, Celebration, splash, waiting screen, Competitions, register, landing | M | Ease-out with no overshoot; one signature moment (the burst); splash ≤1.5 s; static live marker | Yes |
| S10 | No dark theme; type in fixed pixels | §5, §6 | no `prefers-color-scheme` anywhere; `TYPE` N:1767; `darkPage` N:845 never used live | All | H | Charcoal theme built from the tokens; type that scales with the phone's text size | Partly |
| S11 | Interpunct (·) as the universal joiner, about 460 in the file, including titles and labels ("Compare · Cian", "Mobile · optional", "Free · 5", "GOLF · COACH") | §3.2 | `Facts` N:10779 | Most rows, sheet and tool titles | M | Only between two metadata facts; titles and labels in words | Partly |
| S12 | Fields labelled only by placeholder (Notes, Tip, More, Note for Niamh, Review, Add a drill, Your own) | §13 | `VoiceInput`/`VoiceArea` N:10035,10049 | Log, tip sheet, request sheet, coach profile, Setup | M | A visible label above each field | Partly |
| S13 | A haptic on every tap (about 390 calls; `Button` always buzzes); with Sound on, `soft()` plays on routine taps (about 130 calls) | §10 | `Button` N:10208; `soft` N:1950 | All | M | Haptics for confirm, select and error only; sound only on the burst and a booking | Yes |
| S14 | Header capsule touch stops are 30–33px wide | §7 | `HeaderKeys` N:11115–11121 | Every root screen | M | 44-wide stops, or fewer glyphs | Yes |
| S15 | Skeleton does not match the layout; 1.3 s looping shimmer | §10 | `Bone` N:2564; `HomeSkeleton` N:2852, used on Family at N:8414,14827 | Family | L | Layout-true skeleton | — |

## 3. Per-screen findings (directive priority order)

Systemic findings are cited as S-numbers; only screen-specific violations are listed.

**Player home (the feed)**
- `LessonFeed` N:7511, `FeedCard` N:7214, `SportGround` N:6594.
- §3.11: arrow on "View lesson →" (N:7446). M.
- §5/§9: a lesson with no video falls back to a green-to-black gradient with pinstripes and a gold seal (N:6598–6613). M, C.
- §7: eight controls float over the clip (N:7398–7456). M.
- The panel fades up on every card (N:7370). L.
- Stacked: gradient, pinstripes, seal, arrow button, ledged keys, serif.

**Lesson view**
- `LessonDetail` N:12943, `LessonStage` N:12830.
- Study and Mark it up are white ledged keys with icons (N:12907). L.
- Meets §4.1: one large title over the video.

**Lesson library (archive, history, saved, player-file list)**
- `CoachArchive` N:17316, `LessonRow` N:6841, `Poster` N:6681, `DownloadDisc` N:6732.
- §3.14: the no-video poster is a glyph on a sage tile. H, C.
- §13: a raised download disc on every row is decorative chrome. M.
- Saved shows two switches side by side. L.

**Log: Who page**
- `Wizard` N:15859. Filter chips and face tiles are raised keys (S1).

**Log: lesson page**
- Ten areas as raised keys plus three pale round media keys (S4, S5). M.
- The Notes field is placeholder-only (S12).
- Two field shapes on one page. L.
- The chosen area carries a corner tick badge. L.

**Plus sheet**
- `QuickMenu` N:5766.
- §5: about 45% of the sheet is in the accent family. H, C.
- Nine actions on one sheet, where §13 wants one clear action. L, C.

**Logged burst**
- `PublishedBurst` N:4268.
- §10: the stamp and tally overshoot (N:4356, 4369), the cascade runs to 1.25 s, plus the swell sound (N:4300). M, C.
- This is the right home for the one signature moment, made calmer.

**Capture**
- `LiveCapture` N:6311. Largely meets.

**Diary: List view**
- `AgendaList` N:3244.
- Round raised `PlusKey` on every free hour (N:3217) and a raised pencil per day (N:3440): five to seven identical icon keys per card. M.

**Diary: Calendar view and request sheet**
- `CalendarScreen` N:19173, month grid N:19416, `ScheduleBlock` N:9152.
- Each lesson is its own card (S2).
- The group is marked by a 3px violet bar and a lilac disc (N:9171, `GROUP` N:1052). L.
- Two selection rings: a raised key for the chosen day, a gold ring for today. L.
- The request note field is placeholder-only (S12).

**Chat list**
- `MessageList` N:19685. Meets §7: a plain list on dividers. `HeaderAdd` is a square raised key. L.

**Thread**
- `ThreadBubble` N:19965. Bubbles stand on opaque ledges (N:19979). M, C.

**Alerts and catch-up**
- `NotifCentre` N:22208, `BellFace` N:22052, `CatchUpBody` N:23174.
- §9: discs and badges coloured per kind (N:22025). H, C.
- One card per day (S2); raised keys on raised cards (S1).

**Drills (tab, all drills, library, tips)**
- N:18445, 18629, 18742.
- One-row Reminder and Area cards (S2). M.
- The Tip and More fields are placeholder-only (S12).

**Settings**
- `Settings` N:20646. Grouped lists on ledges; Sign out in a card of its own. L.

**Account**
- `ProfileScreen` N:20229. The chosen sport is a filled deep tile. L.

**Player file**
- `RosterPlayer` N:16998, keys at N:17073.
- Three pale round icon keys plus a deep Log key (S4, S5). H.
- One-row Tip card and Progress card (S2).

**Roster and group page**
- N:16606; group keys at N:17739.
- Pale Message key beside a deep Log key; a one-row Edit card. M.

**Peek and register**
- N:4479; N:5904.
- Peek: six tinted round keys in two hues. M.
- Register: a pulsing live dot (N:6194). L.

**Family, child screen, switcher, coach profile**
- N:8188, 8536, 8509, 11915, 7712.
- Child screen: the 30px H1 and a 36px serif time compete (§4.1). M.
- Coach profile: pinstriped deep card with foil label (S7).
- The Review field is placeholder-only.

**Progress**
- N:16819. Charts meet §12. Each sits in a ledged card, with serif figures. L.

**Coach home (Today)**
- `CoachToday` N:15332, `NextCard` N:14988.
- The 30px date H1 competes with the 36px "4:00 pm". M.
- Six stacked cards (S2). H.

**Sign-in landing**
- Auth `Landing`, line 278.
- §3.20: Pexels stock photos. H, C.
- §10: the crossfade loops forever (lines 282, 288).
- §3.3: NOSCA spaced at 0.42em (line 298).
- Everything fades up on entry (line 292).

**Sign-up**
- Auth line 208. Fields stand raised on a ledge (line 217) while the app's fields are recessed; inconsistent. L. Labels meet §13.

**Arrival**
- Arrival lines 111–121. Code card with pinstripes in two corners and a foil rule; Copy and Share keys carry icons. L, C.

**/install**
- §3.11: arrow on "Continue in the browser →" (Install line 410). M.
- §10: a gold shine on the cards that moves with the scroll (lines 112, 285). M, C.

**Splash**
- N:2874.
- Three letter-spaced capitals lines (N:3061, 3067–3073). M.
- Runs 4.9 s on every open (N:2919). M, C.

**Legal pages**
- `Legal` N:21432.
- Body text is 14.5px grey at 1.65 line height (N:21441), smaller and greyer than the app's 16px body (§6, §11). M.
- Section heads are in the serif.
- "NOSCA" appears in capitals in running text. L.

**Compare, Study, Mark it up**
- N:14384, 14203, 13532.
- The video stage is prominent (meets). Ledged transport keys; sheen on "Play both". L.

**Import**
- N:22654.
- §3.13: a 3px accent left border marks chosen lines (N:22941). M.
- Many cards (S2).

**Empty states**
- `EmptyHero` N:2700: gradient card, pinstripes, gold ring, 30px serif line (N:2706). M, C.
- `EmptyState` N:2588: gold ring around the mark. L.
- `EmptyLine` meets.

**Celebration**
- N:8718. Halo, seven sparks, an overshooting label (N:8743, 8761) and a sound. M, C.

**Exported lesson log and season report**
- N:12611 onward and N:12740 onward.
- Cream `#FAF7F0` background (§3.4); spaced uppercase eyebrows and section heads (N:12623–12754, §3.3). M.

**Gate error page**
- App lines 169–181. Off-system type, and a `#A39E93` grey at about 2.7:1 contrast. L.

I did not score code that only the design harness reaches (`Announcement`, `NewLessonArrival`, `SportTool`, `Branding`).

## 4. Conflicts with recorded founder decisions

| Finding | Recorded decision |
|---|---|
| S1 ledges, S3 sheen, bubble ledges | 9 Dec "One colour family a sport, and the key's finish" ("I absolutely love the look"); 28 Nov "The 22:00 release … Ledges are solid"; "The approved look has depth … Do not flatten it again" |
| S1 1.5px rings | 28 Nov "One object … The lines a step heavier" |
| S2 cards | 28 Nov "The visual render: the members' club"; 22:00 release, About Nosca row on every home |
| S4 tinted keys, poster tile, seal, bell colours | 24 Nov "A round key is Lares's"; 28 Nov late "A lesson with nothing filmed is an enamel tile … seal"; "An alert is a face and a badge" |
| S5 green family keys | 9 Dec "One colour family a sport" ("happy to move to B") |
| S6 Fraunces | 28 Nov "One object … Fraunces, as Lares sets it" and "Bolder, crisper". The founder's earlier choice, Instrument Serif, is the face §3.12 names. |
| S7 gold ornament | 28 Nov "The visual render" (gold rule, pinstripes), "The moments", "Gold as foil", /install "the light on the foil" |
| S8 entrances | 28 Nov "One grammar … A list rises in on a screen's first mount only"; "Motion is a glide" |
| S9 splash, burst, Celebration | 28 Nov "The splash is the business card's front" and "a touch slower"; "There is no loading page" (plays on every open); "The Logged burst and the Celebration are main's again" |
| S10 Dynamic Type | 28 Nov Settings bullet: "No text-size control: the type is set once for everyone." Dark mode was deferred, not rejected. |
| S11 interpuncts | "A count lives in one place … Two facts on a grey line"; "One date, one time" |
| S12 placeholders | "One name per thing … A placeholder is the noun of what goes in it" |
| S13 haptics | 22 Nov "One tap, one beat" |
| S14 header targets | 28 Nov night "The header is two keys" (accepted 32px wide so titles are never cut) |
| Landing photos | 28 Nov "I do like it on the sign up page"; "The front door is the sports and the card" |
| EmptyHero card | 22 Nov art direction; 28 Nov visual render |
| Nine actions on the plus sheet | 18 Nov "The plus is the one list of actions" |
| Arrival code card | 28 Nov "The Arrival code is the card" |

## 5. Already meets
- **Background and ink:** true white `#FFFFFF`, neutral Apple greys, near-black ink `#1C1C1E`; no cream inside the app.
- **Absent patterns:** no emoji, sparkle icons, italic headline words, decorative "01" labels or pill badges above headlines.
- **Real data:** Progress uses real data with units ("HI 16.4 from HI 20.1 · Sun 10 May") and says "No lessons yet" when there are none.
- **Glass and icons:** the tab bar is the only frosted element, and there is one icon set (lucide) at a normalised stroke.
- **Type basics:** sentence case in the app, and tabular figures for times.
- **Video:** lesson video is the hero of the feed, the lesson stage and the dark tool stages; posters are real frames.
- **Lists and fields:** the Chat list and the log's drill list group with dividers; sign-up fields have labels and inline validation.
- **Button states:** clear disabled and pressed states.
- **Spacing:** 24px gutters, and 44pt touch reach almost everywhere.
- **Motion:** Reduce Motion is honoured, and transitions mostly use the shared motion tokens.
- **Sound** is off by default and has a toggle.
- **Charts** use one accent series and no gridlines; the calendar keeps colours muted.
