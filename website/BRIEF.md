# Nosca's website — the brief (read this first; it is the single source of truth)

Workspace: `website/` in the app's repository. Everything the site is lives here and nothing here touches the
app (read the app's `CLAUDE.md` freely: it is the product's truth). `API.md` is how to build on the foundation;
`KEYS.md` is how the app's own keys are drawn inside a vignette.

## 0. The latest words, on top of everything below (24 and 28 Nov)

- "there's a bit too much focus on the business card … keep the business card design rather than having the business card itself repeated loads of times … I do love the business card design, so keep that consistent throughout." So the card as an object stands only at the pilot; elsewhere the site speaks the card's language (its deep green, white, gold lines, the mark and NOSCA).
- "our original design for the business cards was the darker color with the vertical lines, not diagonal lines … both have the same diagonal lines." The deep green card is the first print file: stripes across its top and foot and a clear band through the middle. The olive keeps its two corner wedges. On the deep green ground the site's stripes are the band.
- "I kind of want it all on one page … get rid of the partners page … Keep the story, that is great." One page: the opening, the product, the six sports (once: "why is it duplicated?"), the story, the pilot. No partners page, no partner frames.
- "cut down on text where possible … very short lines, minimize text … Don't make it look like AI, don't make it look tacky … extremely visually appealing, but also must be easy to navigate … simplify." A headline is a few words, one short line under it at most.
- The footer was "very messy": now one aligned column, the sports on two balanced lines, no card in it.
- On the phone, scrolling was "vibrating and shaking … every time I stop, it glitches … one tiny touch, you end up missing loads of information", and on 28 Nov: people "felt they had to be constantly scrolling to use it, and that if they stopped scrolling, everything just started shaking and vibrating … the visuals look very nice, so continue absolutely intense work … Make sure everything is comprehensive, everything is cohesive, everything is classy, everything is professional, and everything comes back down to our ethos." So: **nothing pinned and nothing tied to the scroll, on any device** (no ScrollTrigger, no Lenis); every piece plays once on its own clock as it arrives; a short page (about eight phone screens) with Product · Story · Pilot in the header.
- "improve some of the stock images, and have more stock videos": the gloved grip is gone; four short loops stand in the sports (a golf swing, a serve, rowing on flat water, a rider's stirrup). "for some of the sample screens … there are like drone shots … I want it all to be super accurate": `tools/fixtures/` holds licensed side-on coaching clips for the re-shoot of the app's screens.

- And on the second pass of 28 Nov: "this is going to be the epitome of luxury, the epitome of class … remember what I told you about taking the focus away from the business cards so much … make everything more clear, easy to use … ensure that nothing looks like an AI-built, cheap thing that was done in an hour of vibe coding." So the page opens on the product, not the card: a calm full-bleed loop under one even veil of the deep green, the headline large, one line, Open Nosca, and the coach's day in the app arriving once; the gold mark is a small signature and the card's stripes survive only as a fine band at the top of the story. The tells of a generated landing page are gone and stay gone: no eyebrow with a rule over every section, no numbered steps with italic numerals, no dotted lists of feature names, no stat tiles (45 cycles, 1,500+ checks: customers do not care), no development timeline, no grid of principles cards. Fewer, bigger, calmer pieces; real product screens; editorial photographs of the sports' places and hands, never a posing person; the type doing the work. Every part answers one question in a few words.

- And on the third pass of 28 Nov: "Keep working on stock images and videos, I'm not loving it! I would like more aesthetic ones like the foggy morning ones and real sample feeds with realistic photos … not fond of the photo of the person taking a video on their screen … ensure that the photos carry through the same class as everything else, and that we do have videos, and that everything is actually downloaded onto the website … I want it to load immediately … very seamless, very, very cohesive design … especially focus on backgrounds of photos … for the actual video streams … show … somebody actually scrolling down through it … starring the videos and swiping to right and left … perfect the scroll motion … people don't feel … they have to be scrolling 24/7." So: the grounds are foggy mornings in one grade (a lake at sunrise, oaks in fog, mist in low fields, steam off a lake), each a short loop behind its part under one veil of the deep green; the player's part is the app's own feed in use (`tools/feed-demo.cjs`: a player's real coaching clips, half speed, the star, a swipe across a lesson's files, a flick to the next lesson); every picture stands on a blurred placeholder and loads at once; nothing needs scrolling to progress.

- And on the fourth pass of 28 Nov, once the app's redesign had landed (the bold serif titles, the colour-family keys): every picture of the app was taken again from the new build, on real side-on coaching clips, and the feed film with it. Then: "continue with huge improvements to the website, continue making everything more professional, more classy, more traditional, while also having a contemporary twist and our own unique style … continue working on the colour families … really cohesive and classy and stylish … a luxury feel." So the site is set as a heritage house sets its pages, with modern restraint: the headlines in the app's own title face (Nosca Serif, the bold extra-condensed serif), every other word Instrument Sans, the few labels small capitals tracked wide, captions and small print set like a printed programme; ivory paper and a warmer ivory for rest in place of white and grey; the olive of the second card as the one band behind the why; gold only as a fine rule that ends in a point, the seal (the mark in a fine double ring: the opening's signature, the story, the footer) and a few small capitals; the keys the app's own keys in the site's colours; one scale, one measure and one twelve-column grid on a desk; the veils over the loops graded deepest where the words stand, so every word holds 4.5:1 on the brightest fog. The footer is a colophon on one axis. The card's stripes stand only on the printed cards at the pilot.

- And on the same day, once the WhatsApp import was in the release: the founder wants it "heavily advertised on the website", "very professional, very classy", with its security set out. So it is the first part after the opening, and the opening carries one line to it ("On WhatsApp? Bring it with you"): "WhatsApp, in as lessons.", one line on what comes in (what was worked on, that day's clips and photos, the coach's own lines word for word), the import's own screens (the Review of the days it found, one day opened, the Feed preview, before anything is added), and "How the chat is kept safe." set as a programme sets its notes, six short terms in the import's own words. Nothing on it claims more than the app does (docs/import/SPEC.md, "What it cannot do"). The header's Product reaches it and stays marked through the coach's and the player's parts.

- And later the same day, of the whole site: "very, very disappointing, very anticlimactic … still very choppy … not enough dynamics at all … anticlimactic and depressing", and he wants "a massive … huge render". The art direction that answers it is a members' club: the photography and the film lead, the sports seen from the air (a fairway, a green, courts from above, a river, a rider on a beach), the card's language as the ornament of a part or two (the deep green under its band, the olive under its wedges, the gold rule, the seal) and never the card again but at the pilot, editorial type, calm rich grounds, fewer and bigger things, and motion that is alive and smooth. So the engine is `live.js` and no library, and the motion is the browser's own (CSS scroll-driven animation, on the compositor: a headline's lines rising out of their masks, a phone coming up tilted back and standing square, the band laying its gold, the printed cards turning over, the pictures behind the parts drifting with the scroll; see the next bullets for why nothing waits on a script), the loops are already playing when they are seen and never stop on the screen. Still nothing pinned, no script on the scroll, nothing that takes the scroll over; measured on a phone held to a quarter of its speed (`tools/frames.cjs`). The player's part is the feed film at a person's pace (two quick flicks, a long watch at half speed, a star) with a caption that says what it is. The order: the opening, the import, the coach, the player, the sports from the air, the name, the why, climate, pricing, the pilot.
- And at two the same afternoon: the footer was "a bit over the top", so it is the seal, one row of links (Features · Pricing · Story · Open Nosca) and one small line ("© 2026 Nosca · Made in Ireland", a few words on the demo data beside it); no sports, no slogan. A second page, **Features** (`features.html`): every function, grouped for the coach, the player and the parent, in the same language with the app's own screens, saying WHAT each does and never how (he does not want it copied), and nothing the app does not do (the app's `CLAUDE.md` is the list). The home page stays one page; Features is its companion. **Pricing, decided, on the website only** (the app carries none): coaches pay, players and parents are free. Solo €35 a month (up to 25 players, 100 GB, about 50 lessons a month), Professional €70 (up to 75 players, 500 GB, about 100 lessons a month: the clear middle), Academy €140 (up to 200 players, 2 TB, about 200 lessons a month). A year is ten months: €350, €700, €1,400. At launch coaches subscribe on the website and the app is free to download; the pilot is free, and its coaches are founding coaches who keep their first price for as long as they stay. The coach's own sums, with restraint: about 70 cents a lesson; a euro on a €60 lesson pays for it. Round prices, never "€34.99", no sales shouting. **The launch**, at the very top, as an invitation card: opening to every coach in February 2027 (the month, never a day), the pilot running in Ireland now. Never "hoping to", never "coming soon".

- And that afternoon, on the live site from his iPhone: "when I'm scrolling down … it's still just very jumpy. Every time I stop, things kind of like jump into the frame … ensure … there are absolutely no problems with glitching and jumping and shaking." An iPhone may hold a script's observers and frames until a flick has stopped, and every piece that waited on them came in then. So **nothing on a page waits for a script to be seen**: every piece stands whole in its place from the first paint; what moves with the scroll the browser moves itself (CSS scroll-driven animation, inside `@supports`, transform only), only while a piece crosses the foot of the screen, so it is whole in its place whenever it is wholly on the screen; where the browser cannot, nothing moves. The opening alone keeps its entrance as the page loads. Every picture's box is reserved. `tools/glide-check.cjs` simulates the iPhone's scroll and fails on anything that changes at the stop.
- And of the phones: "the dynamic island is kind of blocking out the top of some of the buttons … there should be no clashing there, as that would look very, very bad." So every phone is an iPhone's screen: a status bar across its top (the time, the signal, the Wi-Fi and the battery, in the screen's own ink), the island in it, and the app below it. The stills and the feed film are shot with the bar's 54 points blank above the app (taken again from the second release), and no control of the app may come within the island's box and its margin. And: every phone shows the visitor's own time in its status bar, drawn as HTML over the picture, never baked in, in the iPhone's form (no am or pm; 12 or 24 hours as their locale has it), from one timer a minute for the page; 9:41 with no script.
- And of the climate block ("We support climate action." and the weather call-off line): "doesn't really say anything about climate action … It seems a bit silly and a bit desperate." It is gone. In its place, only what the app's own Privacy and "Your sporting record" pages say: every lesson belongs to the player; theirs to download, to export or to have erased whenever they ask; encrypted in transit and at rest, and seen only by the coach, the player and, for a junior, their parent. No other data claim (the app says messages are kept on servers in the European Union, except under the import; the site does not repeat it).

- And of the render's sheets: "it is looking very, very good … definitely having improvements", but "still not where I'd like it to be": more of "the highlighting text from Apple", slightly more dynamics, more professional, more classy, easier to use. So three statements light word by word as the page scrolls through them, as Apple's pages light a paragraph (the feed's, the name's meaning, the one behaviour on the olive): set large in the ink, each word from dim to full on the statement's own scroll-driven timeline, never under 3:1 when dim, and in full ink wherever the browser cannot tie it to the scroll. The phones rise a little as they pass, the band's stripes drift along it, the pictures settle in scale as they drift, and on a desk a key rises toward the pointer, a tile's picture leans in, a plan lifts. The header takes you straight to every part (Import · Coach · Player · Sports · Story · Pricing · Features), a menu under 1100 wide, and Open Nosca stands in it at every width. Features reads down its headings, each still beside its line; its chapters carry no numerals. The weaker lines are cut and the rhythm tightened.

- And of the About page read through (28 November, the evening): the WhatsApp import off the home page entirely (no line at the top, no part) and kept on Features alone, quietly, one card among the coach's; the text cut down everywhere and the part that said a bit about each sport gone, so the six are named once under "Six sports, one app." and four of them follow from the air with no words on them (a green, a clay court, a crew, a rider on a beach); nothing said twice (the pilot once, at the foot; the register's line gone with its phone; the record is "The player's own."); a complete elevation by the study (STUDY.md: one focal point a part, whitespace and never a rule between blocks, so Features' cards and lists and the price facts carry none; gold only as foil or a hairline; no glow, no gradient but the veil under words, and no cast shadow under a resting card); and the photography "amazing and beautiful": every picture and loop looked at at 390 and 1440, the three that were weak or off the palette taken out (the squash court's white wall, the indoor padel court, the turquoise tennis courts) and a clay court seen from straight above put in, all on the one grade. This supersedes the import bullet above (its place first, the opening's line to it, its safeguards on the home page), the order in the bullet after it, and the header's Import: the header reads Coach · Player · Sports · Story · Pricing · Features.

- And the same evening, the luxury pass the coordinator set over it ("the hero above all: the verdict forms in 50 ms: one breathtaking focal point, the name, one line, nothing else competing"): the opening is the lake at sunrise alone, its veil thinnest over the sun and deepest at the foot where the words stand on the dark water; over it only the seal and the name, "Coaching, linked.", one line, and in the corner the month, "Opening to every coach · February 2027", where the invitation card stood above the picture (the header carries Open Nosca, and the app first appears in the coach's part). The close has one key, Open Nosca, with Add to Home Screen a quiet link beside it, and the cards stand larger; the why part's rule and the feed caption's pulsing red dot are gone (whitespace, and nothing that blinks); Features opens on its title and its three ways down (no eyebrow repeating the header, no line repeating the three) and closes on one key with Pricing a quiet link. Story and Partners are the home page's own parts (their old addresses land there), so they match by being it.

- And later that evening, the founder: "the about page must be absolutely stunning. You must blow me away … the visuals must be sublime", and for the whole brand "make everything a little bit more bold and … less kind of elegant … because it is still a sporting app". So the site is bolder and sportier and stays premium (Rapha, On, Whoop, Nike's athlete pages): every headline is the sport face, Instrument Sans at its narrow width, bold, in capitals (Nosca Serif is off the site); the opening is sport in motion from the air, one shot into the next (a clay rally, a rowing eight, a putt, two riders on a beach), with the name, the one line and the month over it; the sports part is the six names as large as the page allows, lighting one by one as they pass over the course from the air (the four pictures under it are gone: their footage is the opening's); the one behaviour on the olive is a manifesto in the same capitals; the prices are set like a scoreboard; the player's record stands over a lone sculler (the misty pasture was the least sporting picture on the page). The luxury details stay: the gold hairlines and wedges, the bands, the seal, the card, the name's own quiet part.

- And at half past seven the same evening, the founder again ("continue to do work on it and make it look even better … more visually appealing, more dynamic, more stylistic, more curated, more luxurious, and more premium and professional … it must be perfect"): the pricing is off the site entirely, both pages, the header, the menu and the footer ("it just reveals too much, and the pricing has not been decided yet"); the two cards lie on the ivory paper at the close, as /install lays them ("the background matches the business card, which is a bit kind of confusing"); the visitor's own time is in every phone, and the glide check now brings each phone into view at 390 and 1440 and fails on one whose clock cannot be seen; and the bold type is refined to read premium, not loud (a step lighter, the opening's headline with more air on a phone, a short gold hairline over every part's headline). This supersedes every word above about pricing on the site.

- And on 7 December, the founder's refinement brief: "make it more intuitive … DO NOT REDESIGN … REFINE, CLARIFY AND STRENGTHEN", with a part titled "Moving from WhatsApp to Nosca", who pays explained with no invented price, the benefits for each role, and how to start. So the home page carries **Moving from WhatsApp** (the import's three steps and its privacy lines, the one place WhatsApp is named), a line of what Nosca holds under the proposition, a benefit for each role, three steps and **Who pays** at the pilot. This supersedes "the WhatsApp import off the home page" above.
- And on 11 December, of the premium look's opening (the lit green stage with the cast rings large on it): "the very top section still looks a bit clunky and it does not look very classy. The huge rings, I'm not sure I'm loving it", and then: "I actually really liked the first section of the old about page. Maybe just bring that whole thing back exactly as it was. It was much more fluid, more dynamic and it even had a scroll note so people knew to scroll. You could just make it look more classy and cohesive but honestly that one was great." So the opening is the film of 6 December again, its first frame, the small cast mark over NOSCA and Scroll, moving exactly as it did; only its type is the page's (Fraunces, sentence case). And of the films of the app: "I don't really like that you can see a shadow of where the finger is pointing. It just looks tacky and cheap. So please get rid of it." So nothing is drawn where a finger touches; the person's pace stays.

§3.D and §4 below describe the film engine and the four pages of the earlier rounds; where they say otherwise, this section wins.

## 1. The founder's words (the client; hold every decision to these)

First draft, 21 Nov: "The website will say a lot about us as a company … really go into the backstory … where the name come from … the anglicized spelling of the Irish word for linking … how this story came to be, how we developed it … examples of the product … space for our sponsors … very, very good … but very simple … look at the Apple website … This dynamic style where when you scroll down, the text appears, or … you're brought to a certain animation and it's like you're in a video game … a sublime demo … to show to our shareholders."

On that first draft, 22 Nov:
- "the name came from the Irish word nosca, which means linking. You said nosc. That's not where it came from." (His final word on the name, a day later, is below and replaces this.)
- "I love that it matches the business card. That's all great. Also, please match the dark version of the business card, as I'm printing both. So match that on a different page maybe."
- "I want much more animations, much more fluidity. I want much more motion. I want you to take the calm effect from the Apple website … this dynamic style of advertising is so important, and I really need you to amplify that and … hone in on the specific small details."
- "this site must be completely comprehensive."
- "I'm loving the sample phone screens as well, but just overall, the visuals just don't cut it for me."
- "don't overcomplicate it. Keep it classy, keep it professional, and keep it down to the main ethos of our brand."
- "maybe mention things like climate, like we support climate action, etc."
- "it needs to be stunning. The dynamics are so important. The way it moves, the way the screens pop up, the animations, the flowing element, the fluidity, the calm element, the color schemes, the professionalism."
- On colour, the same evening, about the first draft AND the app: "WOW! That's way too colourful. Not cohesive or classy."
- Of everything in one green, the fix for that: "I do want variation in colors. I don't want all the same green … the green is … so like in your face and modern … it's not classy, it's not traditional … the business card, that's kind of more of the design I'm going for … different buttons are different colors, different functions."
- Of the deep colours that answered it (23 Nov, early): "those colors are beautiful and all, but I also want some more lighter tones throughout so it doesn't feel too dark and heavy … please ensure that the website is fully complete." And of the keys: "the colors must be visually appealing … I do want fulfilled buttons throughout. I don't want just tiny circles and tiny icons. And the colors don't all need to be saturated dark colors. I want light colors too that also match the same color family. And make sure that it is classy and professional." (These three are about the APP's keys and colours. On the site they govern only a vignette of the app: `KEYS.md`.)
- And the brand (18 Nov): "We don't stand for cheap apps … AI … tacky apps. No. We stand for something of a professional, something established, something curated, something specialist."

On the name, 23 Nov: "it is an anglicized spelling of the Irish word nascadh, which means linking."

On the second build, 23 Nov, in order (THIS is what this round answers):
- "It does not look classy whatsoever yet. I really need you to bring back that class and tone down the colours a little bit, make it more calm. Ensure that at the forefront is professionalism and class, and the website must be beautiful… look at the business cards, look at the beautiful design we did there with the gold, with the greens. It's stunning, but we need to bring that into our site because our site is not holding the same class."
- "the dynamics are vital… You must feel like you're in a movie, in a video game… as you scroll, everything should move with you… professional, classy, mystical experience. It's like the Apple website."
- "we could use stock images or stock videos of people playing the sports that are very, very classy, very professional, just to make it feel a bit more realistic and less like an AI app."
- later, of the build that followed: "the website… looks absolutely amazing, but I'm not sure if I'm still seeing this dynamic element, and I want more resemblance of what we see on the Apple page… ensure that it doesn't look like some 'AI' website."
- and: "Everything must be perfect, professional, classy, sublime, beautiful color family."

So: the structure is right and the screens of the app are loved. What was wrong is that the site was more colourful
than the card (pale green, straw and mint panels down every page), that it sat in boxes, and that most of its motion
was content fading up as it entered, which is what every template does. This round the site becomes the card at the
size of a screen, calm, with real photographs, and its motion is the scroll itself.

## 2. Truth rules (non-negotiable)

- The name: the short line is exactly **"From the Irish <i lang="ga">nascadh</i>, linking."** and the long form "Nosca is an anglicised spelling of the Irish word <i lang="ga">nascadh</i>, which means linking." Print *nascadh* exactly so (lower case, marked up `<i lang="ga">`). NEVER "nasc" on its own, never "The Irish for linking" as if Nosca were itself the Irish word; never invent an etymology or a pronunciation key.
- Never invent a fact about the company: no founding story, team, user numbers, funding, awards, partner names, testimonials, quotes, pledges or certifications. Say only what `CLAUDE.md` and this file establish. The numbers, in these rounded forms and no others: **6 sports · 45 development cycles (29 Sep to 20 Nov 2026) · 150+ updates since September · 1,500+ automated checks before each release · 4 roles (coach, player, parent, junior)**. The prices and the launch month are §0's.
- No visible placeholders anywhere (no square brackets, no "lorem", no "coming soon"). If a fact is missing, leave the element out. The contact email comes from `site.config.json` (`contactEmail`); while it is empty, no contact address is shown.
- Climate: no longer on the site (the founder, 28 Nov: "a bit silly and a bit desperate"). If it returns it says only what the product truly does, with no pledge, percentage, partner or offset claim. The player's record says only what the app's Privacy and "Your sporting record" pages say (§0).
- Partners and sponsors: elegant empty frames for future partners. No logos, no names, no tiers. **Pricing is the website's alone:** the founder's prices in §0, round, and nothing more (no discount, no offer, no countdown); the app carries no price anywhere.
- The pilot is Ireland only, in English.
- People on the app's screens are the app's demo data; the footer says so ("Screens show the app with its demo data. The names are fictional."). The founder's name appears only as on his printed card: "Fionn Breathnach · Founder".
- **Photographs** are real and licensed (`assets/photo/MANIFEST.json`, `CREDITS.md`, the imagery engineer's). Atmospheric and adult: a fairway at first light, a hand on a grip, a court from above, oars on flat water, a horse's neck and a rider's hands. Never a grinning stock model, and never an identifiable person presented as a Nosca coach, player or customer: the licences forbid implying endorsement, and it would be a lie. A photograph is a place and a moment, never a testimonial, and its caption (if any) says only what it shows.
- Copy voice: plain, confident, short, the founder's own register. British and Irish spelling. Active voice. A headline is a few words; a paragraph is one or two short sentences. Less text than you think. Never: "Elevate", "Unlock", "Seamless", "Effortless", "Revolutionise", "Supercharge", "Empower", a rhetorical question, an exclamation mark, an em-dash aside, "not X but Y", or anything that sounds machine-written.
- App links come from `site.config.json` (`appUrl` Open Nosca, `installUrl` Add to Home Screen) as `{{appUrl}}` and `{{installUrl}}`; never paste an address.

## 3. The direction for this round (hold to it)

**A. The card is the art direction.** Look at `docs/brand/business-card/preview-front.png`, `preview-back.png`,
`preview-both.png` and `scripts/business-card.py`. The site is that object at the size of a screen: its deep green
ground, its fine gold pinstripes and rules, the mark and NOSCA in gold, and its white back.
- **Three grounds and no fourth:** the card's green (`.g-green`), white (`.g-paper`), and one quiet warm off-white for
  rest (`.g-rest`). The green is the olive card's on Home, Product and Partners and the dark card's bottle green on
  Story (`world: green`), which is the founder's "match the dark version … on a different page".
- **Gold is a line, a numeral, a small-caps eyebrow, a hairline.** Never a fill, never a gradient, never a glow.
- **The six sports' colours appear only inside their own sport's moment,** at the app's own values (`palette.css`),
  mostly inside the phone's screen, where the screenshots already carry them. Never as big bright blocks, never as a
  ground, a band, a panel, a heading or a key. Outside a screen the one mark a sport may leave is a small dot beside its name.
- Fewer colours on screen at once than before, everywhere. The pale club panels of the last build are gone.
  The tokens, the classes and the measured contrast of every sanctioned pair are in `API.md`.

**B. Calm.** More white space, fewer boxes, fewer things per screen, longer lines of sight. One idea per screen of scroll.

**C. Type.** Instrument Sans stays the voice: large, confident, tightly set headlines the way apple.com sets them.
One classical serif with a true italic, Instrument Serif, for the few editorial moments: the Irish word
*nascadh*, a pull-quote, a chapter numeral. Nothing else is set in it.

**D. Motion is the product of scroll, as on Apple's product pages.** The tell of a template (and of an "AI
website") is content that merely fades up as it enters. Here the scroll is a film reel the visitor turns by hand:
- pinned scenes where the device stays put and the scroll drives what happens in it: screens changing inside the
  phone, the phone turning in 3D, scaling from full-bleed down into its frame, the caption beside it stepping in time;
- scrubbed image sequences on a canvas (frames of the real app, drawn by scroll position) and scroll-scrubbed video;
- headlines that fill with ink line by line as the scroll passes, words rising out of masks;
- depth: layers moving at different rates; the gold pinstripes drawing themselves along with the scroll;
- grounds that change by scroll (white giving way to the green through a clip-path, not a hard edge);
- horizontal passages driven by vertical scroll (the six sports);
- photographs that settle: a slow scale and a reveal tied to scroll, never a pop.

**Every section has a scroll-linked behaviour; each long page has at least three pinned film scenes; the first
screen of each page is one.** All of it scrubbed (GSAP ScrollTrigger with Lenis), transform, opacity and clip-path
only, sixty frames a second on a phone, nothing that jumps when a pin starts or ends. Calm still rules: one focal
movement at a time, and text never moves while it is being read. The library that does all of this is in `site.js`
and documented in `API.md`: `Site.film`, `Site.device`, `Site.sequence`, `Site.scrubVideo`, `Site.inkFill`,
`Site.rise`, `Site.depth`, `Site.drawStripes`, `Site.groundShift`, `Site.rail`, `Site.settle`, `Site.card`.

**E. Real photography,** graded as one family (truth rules above). Photographs settle; they are never decoration
behind a box, and words lie on one only under an even veil of the card's green.

**F. Not "an AI website".** None of: gradient blobs, glows, glass cards, emoji, icon-in-a-circle feature grids,
three equal cards in a row, centred everything, purple, drop-shadowed floating panels, a badge above the headline,
the words in §2's list, invented numbers, invented testimonials, invented partners, logos of companies that are not
partners. Instead: editorial asymmetry on a real grid (`.cols`), fine rules, real product screens (`assets/*.webp`
are stills of the real app; `assets/seq/` are frames of it in use), real photographs, and specific true sentences.

**G. True.** §2.

**H. It must hold.** With JavaScript off every word and picture is visible; under `prefers-reduced-motion`
everything is still and visible; 320 to 1920 wide, nothing cut, no horizontal scroll; pinned scenes shorten or
unpin on small phones if they would trap the thumb; pictures lazy-load with dimensions set; video is muted,
playsinline, paused off screen; no layout shift when fonts land; the header is solid and never ghosts over content;
it works in Safari (no scroll-timeline CSS, nothing without a fallback); semantic headings, alt text, visible
focus, 4.5:1 for words, nothing under 12px, 44px to a finger; every URL relative; no third-party request of any kind;
each page under about 2.5 MB on first load (a sequence loads only as it nears the screen).

## 4. The site (four pages, one system)

Shared chrome: a slim fixed header, solid on the ground beneath it and closed by a gold hairline (the gold mark at
left, Product · Story · Partners, an Open Nosca key; on phones a full-screen menu on the green), and a footer that is
the card: its front above a gold rule (the wedges, the mark, NOSCA), its back's manner beneath (ranged left, small,
plain: "Coaching, linked.", the name line, the six sports, the links, the small print: © 2026 Nosca · Made in
Ireland · the demo-data line · "This site sets no cookies and collects no data."). Pages glide into each other
(cross-page view transitions).

What each page must cover (its engineer composes the scenes, to §3; these are the true things it may say):

**Home (`index.html`, the olive card).** The card opens the site: its front drawn by the scroll, then the white of
its back becomes the page. The app arrives in a phone and is used in front of the visitor (logging a lesson, frame
by frame). Coach · Player · Family. Six sports, one app, each in its own words (golf: full swing, short game, on
course · tennis: serve, return, rally, net · rowing: technique, rhythm, racing, erg · squash: drives, volleys, front
court, movement · padel: net game, overheads, walls · equestrian: flatwork, poles, jumping, cross-country; "Levels
and terms are the ones each sport's governing body uses."). The name: "From the Irish *nascadh*, linking.", the two
rings weaving, "A coach, a player and a family, linked." What we stand for: "Professional. Curated. Specialist." and
the four principles (coach and player side by side · fewer taps · the coach's own words · nothing pretends).
Climate. Frames kept for partners. The close: "In pilot, in Ireland.", Open Nosca · Add to Home Screen, the code.

**Product (`product.html`, white first).** "Built around the lesson." The comprehensive tour, by chapter:
- Coach: log a lesson in seconds (Who → what was worked on → Log it); capture video, photo and voice as it happens;
  mark up a clip and compare two side by side; the diary, hours and days away; call off and everyone is told; the
  register; groups; drills with a day; tips.
- Player: every lesson kept (the lesson page, the feed); drills that arrive with a day and a reminder at the hour
  you choose; progress you can see (level over time, attendance); log a practice; send a clip to your coach;
  downloads that play offline.
- Family: a parent books and answers for a child; an under-18's own account; a parent's words are labelled the
  parent's; a coach's group message lands in each family's own thread (no family reads another's); a reminder the evening before.
- Sports: the six, each with its real ladder (tennis: Red, Orange, Green, Yellow ball then WTN · golf: Handicap
  Index · rowing: J13 to J18, Novice to Senior · squash: the ball's dot · padel: levels 0 to 7 · equestrian: Pony
  Club tests and riding-school stages) and its own words.
- Everywhere: adds to the Home Screen on iPhone, Android and computer; opens offline on its kept copy;
  notifications; lessons into the phone's calendar.

**Story (`story.html`, the dark green card).** The name and the rings. One moment: "A coach picks up the phone
mid-lesson, does one thing in seconds and puts it down. Every coach screen is judged against it." How it was built
(only these facts: 2 Sep 2026 the first commit · 19 Sep rebuilt around one behaviour · 29 Sep daily development
cycles begin · every morning: research, build, test, ship · 13 Nov the visual sprint · 21 Nov the app redrawn in
white, with each sport's own colour; the 45 ticks in the `ticks` include are the real cycle days). Proven before it ships: 1,500+ automated checks
drive the app as a coach, a player, a parent and a junior; a crawl taps every control and fails on any that does
nothing. Every sport in its own words, verified against its governing body, never invented. What we stand for.
Climate. Made in Ireland.

**Partners (`partners.html`, white first).** "Partners." A wall of empty frames kept for partners and sponsors,
"Why Nosca" in three true lines (six sports in one app · coach, player and family in one place · built and piloted
in Ireland), Climate, the contact line only if `contactEmail` is set, the close.

## 5. Structure and ownership

```
website/
  BRIEF.md  API.md  KEYS.md  README.md  site.config.json
  vendor/  fonts/  assets/ (stills of the app, seq/ frames of it in use, photo/ the photographs)
  src/partials/   src/pages/*.html   src/css/site.css + <page>.css   src/js/site.js + <page>.js
  build.mjs  → dist/   tools/ (cap.cjs, contact.py, seq/)
```
The foundation engineer owns `build.mjs`, the partials, `site.css`, `site.js`, the kit page, `fonts/`, `vendor/`
and the three documents. Each page's engineer owns that page's three files. The imagery engineer owns
`assets/photo/`. Page engineers never edit shared files: build what is missing in the page's own files and say so.

## 6. Working rules

- If files already exist in your area, continue from them; never start over. Commit your own files by path, in steps.
- Build, serve and capture as `API.md` says. Capture at 390, 768 and 1440 at least (320 and 1920 before you finish),
  with motion on as frames, with Reduce Motion, and with JavaScript off, and READ the pictures. Never hand in a scene
  you have not watched frame by frame. The machine is shared: one browser at a time.
- Be your own harshest critic against §1 before you stop: is it the card? Is it calm? Does the scroll play it like a
  film? Is every sentence true? Would the founder call any screen of it "an AI website"?
- Final report: short. What you built, the checks with their results, the contact sheets' paths, anything the lead must know.
