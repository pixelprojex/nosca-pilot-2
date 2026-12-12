/* EVERY KEY STANDS ON A LIP, AND EVERY BOX ON A FOOT (18 November). The
   founder asked for the buttons, tiles and boxes "Duolingo style … that we
   have already done with the Lares app", a press that looks like pushing a
   physical button and less text in the bar — then for it consistent: no
   box left the old way, no small circle in a big page, not everything a
   circle, and nothing on the home that the plus already holds. This walks
   it as the coach: no board on the home; the plus's tiles white on the
   edge and its lip, Call off red, Log a lesson across the top; a row on a
   three-point foot that sinks under the finger; the peek's keys round,
   three to a row, going right down and springing back; the tab bar as
   icons alone with their names kept for VoiceOver; the segmented thumb on
   its lip; a text box on the rows' foot; the log's Video · Photo · Voice
   as icons alone.  Usage: node keys.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4381), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17" };
const TODAY = M.ymd(new Date());
const ACCENT = "rgb(40, 89, 55)";   // golf's fairway #285937 since the colour study of 22 November (#207A30, #2F6B3A before)

/* the app's TINT for golf, worked out the app's way: the accent's hue at a
   fresher saturation and 89% lightness */
const hslOf = (hex) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; if (!d) return [0, 0, l]; const s = d / (1 - Math.abs(2 * l - 1)); const h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, s, l]; };
const rgbOfHsl = (h, s, l) => { const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs(((h / 60) % 2) - 1)), m = l - c / 2; const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]; return `rgb(${[r, g, b].map((v) => Math.round((v + m) * 255)).join(", ")})`; };
const tintOf = (hex, l, k = 1) => { const [h, s] = hslOf(hex); return rgbOfHsl(h, Math.min(0.3, s * 0.65 + 0.06) * k, l); };
const TINT = "rgb(255, 255, 255)", WASH = "rgb(235, 243, 234)", NONE = "rgba(0, 0, 0, 0)";   // the second kind is the paper's white on the sport's edge — never a tint (18 Nov)
void tintOf;

function freshDb(sport = "golf") {
  const db = M.emptyDb();
  const person = (id, email, prof) => { M.addUser(db, { id, email }); return M.addProfile(db, { id, sport, ...prof }); };
  person(IDS.coach, "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", club: "Heronsford" });
  person(IDS.adult, "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  /* a second player with the day's first lesson: since 22 November (art direction) the lesson next is the home's
     one coloured card (c0), and Cian's, after it, stays the white row of the day that (c) and the peek read */
  const AOIFE = "00000000-0000-4000-8000-0000000a01fe";
  person(AOIFE, "aoife@t.ie", { role: "player", name: "Aoife Doyle", type: "adult", coachId: IDS.coach, dob: "1993-03-03" });
  M.addBooking(db, { coachId: IDS.coach, playerId: AOIFE, date: TODAY, time: "2:00 pm" });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf(["9:00 am", "4:00 pm"], [0, 1, 2, 3, 4, 5, 6]) });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: TODAY, time: "4:00 pm" });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(new Date(Date.now() - 7 * 864e5)), focus: "Putting" });
  return db;
}

const { check, results, summary } = M.checker("keys");
const { tap } = M;
const look = (page, sel) => page.locator(sel).first().evaluate((el) => {
  const cs = getComputedStyle(el), r = el.getBoundingClientRect();
  /* the word's own colour: the leaf that carries the text, where a tile colours its label rather than itself */
  const leaf = [...el.querySelectorAll("*")].find((x) => x.children.length === 0 && (x.textContent || "").trim() && x.textContent.trim() === (el.innerText || "").trim());
  return { bg: cs.backgroundColor, shadow: cs.boxShadow, border: cs.borderTopColor, transform: cs.transform, w: Math.round(r.width), h: Math.round(r.height), text: (el.innerText || "").trim(), label: el.getAttribute("aria-label"), fg: getComputedStyle(leaf || el).color };
}).catch(() => null);
const lipOf = (shadow) => { const m = String(shadow || "").match(/\b0px (\d+(?:\.\d+)?)px 0px\b/); return m ? Number(m[1]) : 0; };
/* WCAG's contrast of two computed colours, read off the page — never a constant of the palette */
const lum = (rgb) => { const [r, g, b] = String(rgb).match(/[\d.]+/g).slice(0, 3).map((v) => { const c = Number(v) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
const rgbIn = (s) => { const m = String(s || "").match(/rgba?\([^)]+\)/); return m ? m[0] : null; };
/* how far apart two computed colours are, in OKLab — what scripts/club-palette.py's SEPARATE measures */
const oklab = (rgb) => {
  const [r, g, b] = String(rgb).match(/[\d.]+/g).slice(0, 3).map((v) => { const c = Number(v) / 255; return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; });
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), q = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * q, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * q, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * q];
};
const dE = (x, y) => { const p = oklab(x), q = oklab(y); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const FOIL = "rgb(194, 162, 76)", FOIL_LIGHT = "rgb(230, 208, 138)";
/* the gold on the day's card: the pinstripe wedge in its corner and the eyebrow's colour */
/* since 28 November (the moments) the wedge is the foil — the card's gold as a gradient with its light in it — seen through
   a mask of the stripes, so its light can travel with the scroll */
const foilOf = (page) => page.evaluate(() => {
  const c = document.querySelector("[data-next-card]"); if (!c) return null;
  const w = c.querySelector("[data-foil]"), eb = c.querySelector("[data-foil-word]");
  const cr = c.getBoundingClientRect(), sr = w ? w.getBoundingClientRect() : null, ws = w ? getComputedStyle(w) : null;
  return { wedge: !!w, metal: ws ? /linear-gradient/.test(ws.backgroundImage) && ws.backgroundImage.includes("rgb(194, 162, 76)") : false,
           mask: ws ? /url\(/.test(ws.maskImage || ws.webkitMaskImage || "") : false, opacity: ws ? Number(ws.opacity) : 0, hidden: w ? w.getAttribute("aria-hidden") : null,
           taps: ws ? ws.pointerEvents : null, corner: sr ? cr.right - sr.right >= 0 && cr.right - sr.right <= 2 && sr.top - cr.top >= 0 && sr.top - cr.top <= 2 : false, clip: getComputedStyle(c).overflow,
           eyebrow: eb ? getComputedStyle(eb).color : null, bg: getComputedStyle(c).backgroundColor };
});
/* the plus sheet's eight filled keys: their faces */
const plusFaces = (page) => page.locator("[data-tile][data-fill]").evaluateAll((els) => els.map((e) => ({ word: (e.innerText || "").trim(), bg: getComputedStyle(e).backgroundColor })));
/* the day's coloured card, as the page draws it */
const cardOf = (page) => page.evaluate(() => {
  const cs = [...document.querySelectorAll("[data-next-card]")], c = cs[0]; if (!c) return { n: 0 };
  const s = getComputedStyle(c), nm = c.querySelector("[data-name]");
  return { n: cs.length, kind: c.dataset.nextCard, bg: s.backgroundColor, shadow: s.boxShadow, radius: s.borderTopLeftRadius, fg: getComputedStyle(nm).color, name: nm.textContent.trim(),
           inList: !!c.parentElement && c.parentElement.classList.contains("nsc-list"), transform: s.transform };
});
const ty = (transform) => { const m = String(transform || "").match(/matrix\(([^)]+)\)/); return m ? Number(m[1].split(",")[5]) : 0; };
/* NO GLOW (12 December, the renovation): every shadow a key or a card casts has no blur — a solid ledge, a ring, a lit
   edge inside the face. The computed form is "<colour> x y blur spread [inset]"; the blur is the third length */
const blursOf = (shadow) => String(shadow || "none").split(/,(?![^(]*\))/).map((x) => x.trim()).filter((x) => x && x !== "none")
  .map((x) => { const l = x.replace(/rgba?\([^)]*\)/, "").match(/-?\d+(?:\.\d+)?px/g) || []; return Number((l[2] || "0px").replace("px", "")); });
const noBlur = (shadow) => blursOf(shadow).every((b) => b === 0);
/* a colour with its alpha, laid over the ground it stands on — what the eye reads */
const over = (fg, bg) => { const a = String(fg).match(/[\d.]+/g).map(Number), b = String(bg).match(/[\d.]+/g).map(Number); const k = a.length > 3 ? a[3] : 1;
  return `rgb(${[0, 1, 2].map((i) => Math.round(a[i] * k + b[i] * (1 - k))).join(", ")})`; };
const capsule = (page, sel) => page.locator(sel).first().evaluate((el) => { const cs = getComputedStyle(el), r = el.getBoundingClientRect(); return parseFloat(cs.borderTopLeftRadius) >= r.height / 2 - 0.5; }).catch(() => false);

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  try {
    const db = freshDb();
    const u = Object.values(db.users).find((x) => x.id === IDS.coach);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(`${TODAY}T08:00:00`)); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(String(e.message || e)));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) });

    /* (a) the home carries no board (18 November: every one of its six was on the plus already); the plus is
       Log a lesson across the top, then the eight as tiles two to a row — eight is a cluster, so a quiet tile
       drops its outline and stands on the wash on the soft lip of a row (a rim is for the prominent few), the
       glyph over the word, Call off red on a deeper red */
    const board = await page.locator('[data-tour="today-board"], [data-scroll="screen"] button[data-round]').count();
    check("(a) the home carries no board of actions — they are the plus's", board === 0, String(board));
    /* (m) THE HEADER IS THE FACE (12 December, the renovation): the mark at the left, the person's own face at the right,
       nothing else — no star, search or bell, no name, no chevron, no capsule; the face opens the account sheet, whose
       first row is Alerts · Search · Saved */
    const head = await page.evaluate(() => {
      const f = document.querySelector('[data-tour="profile-pill"]'); if (!f) return null;
      const row = f.closest("header") || f.parentElement; const av = f.querySelector(".rounded-full");
      return { glyphs: [...document.querySelectorAll('[data-scroll="screen"] ~ * button, header button')].filter((b) => /^(Alerts|Search|Saved)$/.test(b.getAttribute("aria-label") || "")).length,
               old: document.querySelectorAll("[data-header-keys], [data-pill-name]").length, face: av ? Math.round(av.getBoundingClientRect().width) : 0,
               /* any words beside the face's own initials (and the count's figure) */
               words: (f.innerText || "").replace(av ? av.innerText : "", "").replace(/\d+/g, "").trim(), chevron: !!f.querySelector("svg"), row: !!row };
    });
    const topKeys = await page.locator('button[aria-label="Alerts"], button[aria-label="Search"], button[aria-label="Saved"]').count();
    check("(m) the header is the face alone: no star, search or bell beside it, no name and no chevron on it, 36 across", !!head && topKeys === 0 && head.old === 0 && head.face === 36 && head.words === "" && !head.chevron, JSON.stringify({ head, topKeys }));
    await M.openAccount(page);
    const quick = await page.locator('[data-tour="sheet-quick"] button').evaluateAll((els) => els.map((e) => e.getAttribute("aria-label")));
    check("(m) …and the face opens the account sheet, whose first row is Alerts · Search · Saved", quick.join(",") === "Alerts,Search,Saved", JSON.stringify(quick));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    await tap(page, '[data-tour="quick"]', 900);
    const reg = await look(page, '[data-tour="quick-attend"]'), off = await look(page, '[data-tour="quick-weather"]'), logBlock = await look(page, '[data-tour="quick-log"]');
    const regTile = await page.locator('[data-tour="quick-attend"]').first().evaluate((el) => el.hasAttribute("data-tile") && !el.hasAttribute("data-round")).catch(() => false);
    await shot("a-plus");
    /* THE WHITE KEY (21 November, the afternoon; stone that morning): Duolingo's quiet key — a white face, a light
       grey ring (#E4E0D7), a three-point grey ledge (#D9D4C9) — never the sport's colour, never the wash */
    /* FILLED KEYS (23 November): a function's tile is filled with its function's light colour — Register the lead's
       cloth tone, #A4C9AC — with no ring, the word in the hue's ink, on a three-point ledge of the same hue */
    /* DEEPENED AND FINISHED (28 November, the visual render): a function's tile is its deep heritage colour — Register
       the lead itself, #285937 — with no ring, the word white, on a short three-point ledge a third deeper */
    /* ONE DEEP KEY A SCREEN, EVERY OTHER KEY FILLED (28 November, the evening): Log a lesson is the one deep key; every
       function key beside it is its function's cloth tone — Register the lead's, #A4C9AC — with no ring, the word in the
       hue's ink, on a three-point ledge of the same hue (the colour study's rule of 23 November), where for an afternoon
       each was its own deep colour and for an hour the white paper key */
    /* ONE FAMILY A SPORT (9 December, the founder's B): Register is the lead's pale on a ring of its cloth and a
       three-point ledge of the family, the word in the lead's ink — one family with every function key beside it */
    const cap = await look(page, '[data-tour="quick-capture"]');
    /* THE RENOVATION (12 December): the sport's clean family — golf's face #E1F2E4 in a ring #C1D8C6 on a solid
       three-point ledge #95B49C — a petite capsule 44 drawn, the word in the lead, no blur under it */
    const regCap = await capsule(page, '[data-tour="quick-attend"]');
    check("(a) Register on the plus is the sport's own clean family: its pale face in a ring of the family on a solid three-point ledge of it, the word in the lead at 4.5:1 and over — a petite capsule, 44 drawn, never white, never a second deep key, never a glow", regTile && !!reg && reg.bg === "rgb(225, 242, 228)" && reg.border === "rgb(193, 216, 198)" && lipOf(reg.shadow) === 3 && /rgb\(149, 180, 156\) 0px 3px 0px/.test(reg.shadow) && noBlur(reg.shadow) && contrast(reg.fg, reg.bg) >= 4.5 && reg.w > reg.h && reg.h === 44 && regCap && (!cap || cap.bg === reg.bg), JSON.stringify({ reg, regCap, cap: cap && cap.bg }));
    /* Call off is filled like its neighbours, in the brick's light colour with the brick's ink — #E0B1AA since the
       cloth of the reds and the blues was capped (24 November; #DAA198 before, a salmon) */
    check("(a) …Call off the red quiet key: the brick's clean pale #FCECE9 in its ring #E7C9C4 on a solid ledge #C99F99, the word in the brick", !!off && off.bg === "rgb(252, 236, 233)" && off.border === "rgb(231, 201, 196)" && off.fg === "rgb(154, 50, 42)" && lipOf(off.shadow) === 3 && /rgb\(201, 159, 153\) 0px 3px 0px/.test(off.shadow) && noBlur(off.shadow) && contrast(off.fg, off.bg) >= 4.5, JSON.stringify(off));
    const logCap = await capsule(page, '[data-tour="quick-log"]');
    check("(a) …and Log a lesson the accent across the top, the glyph beside the word: the one action's capsule, 48 drawn on its four-point ledge", !!logBlock && logBlock.bg === ACCENT && lipOf(logBlock.shadow) === 4 && noBlur(logBlock.shadow) && logBlock.h >= 48 && logBlock.h < 52 && logCap, JSON.stringify({ logBlock, logCap }));
    await page.keyboard.press("Escape"); await page.mouse.click(20, 120); await page.waitForTimeout(700);

    /* (c) content stands on a foot: a row of a list on three points of the wash made deeper, and one that is a
       button sinks onto it under the finger — Lares's tiles, so a list is the same family as its keys */
    const row = await page.evaluate(() => { const b = [...document.querySelectorAll(".nsc-list > *")].find((x) => /Cian Murphy/.test(x.innerText)); if (!b) return null; const l = b.parentElement, cb = getComputedStyle(b), cl = getComputedStyle(l);
      return { row: cb.boxShadow, rowBg: cb.backgroundColor, card: cl.boxShadow, cardBg: cl.backgroundColor, radius: cl.borderTopLeftRadius }; });
    /* 28 November, the visual render: a list is ONE white card on a fine warm line (#E6DFD1) and a soft, long shadow,
       its rows on it with no ledge of their own — the pastel card per row on a ledge read cheap */
    check("(c) a row of the day sits on its list's one white card, with no ledge of its own: the card on its fine line and a solid 2px ledge of it (the 22:00 release of 28 November), 20px corners", !!row && row.row === "none" && row.rowBg === "rgba(0, 0, 0, 0)" && row.cardBg === "rgb(255, 255, 255)"
      && /rgb\(226, 226, 231\) 0px 0px 0px 1.5px/.test(row.card) && /rgb\(226, 226, 231\) 0px 2px 0px 1.5px/.test(row.card) && row.radius === "20px", JSON.stringify(row));
    const arch = page.locator('[data-tour="today-archive"]').first();
    let sink = null;
    if (await arch.count()) {
      await arch.scrollIntoViewIfNeeded(); const bb = await arch.boundingBox();
      await page.mouse.move(bb.x + 30, bb.y + bb.height / 2); await page.mouse.down(); await page.waitForTimeout(60);
      sink = await page.evaluate(() => { const el = document.querySelector('[data-tour="today-archive"]'); const cs = getComputedStyle(el); return { transform: cs.transform, shadow: cs.boxShadow, bg: cs.backgroundColor }; });
      await page.mouse.move(5, 5); await page.mouse.up(); await page.waitForTimeout(400);
    }
    /* since 21 November a row sinks the whole of its ledge, as Duolingo's card does — it took half of it before */
    /* a row of a card darkens a shade under the finger, as a row of a card does; it no longer moves */
    /* the shade is the neutral grey's since the 22:00 release of 28 November ("every neutral is neutral"; it was a warm brown) */
    check("(c) …and a row that is one button darkens a shade under the finger", !!sink && sink.bg === "rgba(60, 60, 67, 0.06)" && ty(sink.transform) === 0, JSON.stringify(sink));
    /* (c0) THE NEXT LESSON IS THE ONE COLOURED CARD (22 November, art direction): the one action's own colour — read
       off the plus's Log a lesson, never a constant of the palette — its words 4.5:1 and over on it, 16px corners,
       a box of the day's list on a four-point ledge of its colour made deeper; exactly one on the screen, and the
       whole card sinks onto its ledge under a finger */
    {
      const card = await cardOf(page), ledge = rgbIn(card.shadow);
      /* 28 November, the visual render: a card of its own over the rest of the day — the sport's card photograph under
         a gradient from the lead's deep ground (the lead taken toward black, #173420) — 20px corners, the Button's
         four-point ledge of the lead made deeper (#1C3E27) and a long shadow */
      const photo = await page.evaluate(() => { const i = document.querySelector("[data-next-card] img[data-photo]"); return i ? { src: new URL(i.src).pathname, w: i.naturalWidth } : null; });
      /* no stock photograph inside the app (the founder, 28 November): the card is the deep green ground and its pinstripes */
      check("(c0) the next lesson is the day's one coloured card, on its own over the day's list: the card's deep green ground (the lead toward black) with no photograph, its words 4.5:1 and over, 20px corners, a four-point ledge of the ground made deeper",
        card.n === 1 && card.kind === "next" && card.name === "Aoife Doyle" && !card.inList && card.bg === "rgb(23, 52, 32)" && contrast(card.fg, card.bg) >= 4.5
        && card.radius === "20px" && lipOf(card.shadow) === 4 && ledge === "rgb(16, 36, 22)" && !photo, JSON.stringify({ card, photo }));
      /* the home runs longer since the evening of 28 November (This week, Recent), so All lessons above was scrolled to:
         the card is pressed where it stands at the top of the screen, never under the header */
      await page.evaluate(() => { const s = document.querySelector('[data-scroll="screen"]'); if (s) s.scrollTop = 0; }); await page.waitForTimeout(300);
      const cb = await page.locator("[data-next-card]").first().boundingBox();
      await page.mouse.move(cb.x + 40, cb.y + 22); await page.mouse.down(); await page.waitForTimeout(60);
      const down = await cardOf(page);
      await page.mouse.move(5, 5); await page.mouse.up(); await page.waitForTimeout(400);
      const up = await cardOf(page);
      /* the renovation (12 December): the press takes the whole ledge, and the card casts nothing but it */
      check("(c0) …and the whole card sinks the whole of its ledge under the finger and comes back, with no blur under it at rest", ty(down.transform) === 4 && lipOf(down.shadow) === 0 && ty(up.transform) === 0 && lipOf(up.shadow) === 4 && noBlur(up.shadow), JSON.stringify({ down: [down.transform, down.shadow], up: [up.transform, up.shadow] }));
      /* (c1) GOLD AS FOIL (24 November): the card carries the business card's pinstripe wedge in its top-right corner —
         a hairline of the card's gold at a third of its strength, clipped by the corner, ornament only — and its
         eyebrow in the light foil; the time and the name stay white */
      const foil = await foilOf(page);
      /* over the photograph the foil is drawn at its strength, as the card's own is (28 November) */
      /* GOLD IS THE BRAND MARK AND A STAR (12 December, the renovation): the in-app card carries no pinstripes, and its
         eyebrow is a soft white (white at .72), never the light foil */
      check("(c1) the day's card carries no gold: no pinstripe wedge in its corner",
        !!foil && !foil.wedge, JSON.stringify(foil));
      check("(c1) …and its eyebrow is a soft white, 4.5:1 and over on the card as the eye reads it, while the name stays white",
        !!foil && !!foil.eyebrow && foil.eyebrow !== FOIL_LIGHT && contrast(over(foil.eyebrow, foil.bg), foil.bg) >= 4.5 && card.fg === "rgb(255, 255, 255)", JSON.stringify({ foil, name: card.fg }));
    }
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);

    /* (b) the peek's six are round keys three to a row — the face sinks its whole three-point lip under a finger
       that stays, and a finger that moves (a scroll starting on it) presses nothing: the one press */
    await page.locator("button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
    const peekKeys = await page.locator('[data-tour="peek-actions"] > button').evaluateAll((els) => els.map((e) => { const f = e.querySelector("[data-face]"); const r = f ? f.getBoundingClientRect() : null; return { round: e.hasAttribute("data-round"), w: r ? Math.round(r.width) : 0, top: Math.round(e.getBoundingClientRect().top), word: (e.innerText || "").trim() }; }));
    /* petite (12 December, the renovation): 52 three across, where they were 56 */
    check("(b) the peek's actions are round keys, 52 across, three to a row", peekKeys.length >= 5 && peekKeys.every((k) => k.round && k.w === 52) && new Set(peekKeys.map((k) => k.top)).size === 2, JSON.stringify(peekKeys));
    const pressed = await page.evaluate(async () => {
      const el = document.querySelector('[data-tour="peek-actions"] button[data-round]'); if (!el) return null;
      const f = el.querySelector("[data-face]"), r = el.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + 20;
      const ev = (type, dx = 0, dy = 0) => el.dispatchEvent(new PointerEvent(type, { bubbles: true, pointerId: 7, pointerType: "touch", clientX: x + dx, clientY: y + dy }));
      const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
      const read = () => { const cs = getComputedStyle(f); return { transform: cs.transform, shadow: cs.boxShadow }; };
      /* a scroll that starts on the key: the finger moves before the press begins */
      ev("pointerdown"); ev("pointermove", 0, -24); await wait(120); const scrolled = read(); ev("pointercancel"); await wait(250);
      /* a finger that stays */
      ev("pointerdown"); const first = read(); await wait(140); const down = read();
      ev("pointerup"); await wait(260);
      return { scrolled, first, down, upTransform: f.style.transform, upShadow: f.style.boxShadow };
    });
    check("(b) a scroll that starts on a key presses nothing — the face never moves", !!pressed && ty(pressed.scrolled.transform) === 0 && lipOf(pressed.scrolled.shadow) === 3, JSON.stringify(pressed && pressed.scrolled));
    check("(b) a finger that stays sends the face right down — the whole three-point lip — only once it has stayed", !!pressed && ty(pressed.first.transform) === 0 && ty(pressed.down.transform) === 3 && lipOf(pressed.down.shadow) === 0, JSON.stringify(pressed));
    check("(b) …and it comes back up on release", !!pressed && pressed.upTransform === "none" && /0px 3px 0px/.test(pressed.upShadow), JSON.stringify(pressed));
    const peekLog = await look(page, '[data-tour="peek-log"]');
    await shot("b-peek");
    const peekCap = await capsule(page, '[data-tour="peek-log"]');
    check("(e) the peek's Log is the accent capsule on its solid four-point ledge, 48 drawn, no glow", !!peekLog && peekLog.bg === ACCENT && lipOf(peekLog.shadow) === 4 && noBlur(peekLog.shadow) && peekLog.h >= 48 && peekLog.h < 52 && peekCap, JSON.stringify({ peekLog, peekCap }));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);

    /* (d) the tab bar: the icons alone, their names kept, a capsule round the one you are on, the plus a key */
    const tabs = await page.locator('[data-tour="tabbar"] button[data-tour^="tab-"]').evaluateAll((els) => els.map((e) => ({ text: (e.innerText || "").replace(/\d+/g, "").trim(), label: e.getAttribute("aria-label") })));
    const pill = await look(page, "[data-tour-pill]");
    const plus = await look(page, '[data-tour="quick"] [data-lip]');
    await shot("d-bar");
    check("(d) the tab bar carries no words, only icons — each keeps its name for VoiceOver", tabs.length >= 4 && tabs.every((x) => x.text === "" && !!x.label) && ["Today", "Diary", "Roster", "Chat"].every((n) => tabs.some((x) => x.label === n)), JSON.stringify(tabs));
    /* 28 November: the tab that is on carries a short bar of the card's gold under its icon; the capsule's box stays
       50 × 38 (the walkthrough measures it) and paints nothing */
    /* THE COLOUR ROUND THE TAB THAT IS ON (12 December, the renovation; 91040b2's, brought back at the founder's word):
       a 50 × 38 capsule of the sport's colour at 13% round the icon, with a 2px lip of it along its foot — the gold bar
       under the icon (28 November) is gone */
    const mark = await page.evaluate(() => { const p = document.querySelector("[data-tour-pill]"); if (!p) return null; const cs = getComputedStyle(p);
      return { opacity: Number(cs.opacity), radius: parseFloat(cs.borderTopLeftRadius), gold: !!document.querySelector("[data-tab-mark]") }; });
    check("(d) the tab that is on stands in a capsule of the sport's colour at 13%, 50 × 38, with its lip of the colour along the foot — no gold bar under the icon", !!pill && pill.w === 50 && pill.h === 38 && pill.bg === ACCENT && !!mark && Math.abs(mark.opacity - 0.13) < 0.005 && mark.radius === 19 && !mark.gold && /inset/.test(pill.shadow) && pill.shadow.includes(`${ACCENT} 0px -2px 0px`) && noBlur(pill.shadow), JSON.stringify({ pill, mark }));
    check("(d) the raised plus is the big plus on the bar's swell, as it always was — no box of its own", !plus && (await page.locator('[data-tour="quick"] svg').count()) === 1 && (await page.locator('[data-tour="quick"] span').first().evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgba(0, 0, 0, 0)", JSON.stringify(plus));

    /* (f) the segmented thumb stands on a lip */
    await tap(page, '[aria-label="Diary"]', 1000);
    const thumb = await page.locator('[data-tour="cal-view"] span[data-lip]').first().evaluate((el) => { const cs = getComputedStyle(el); return { bg: cs.backgroundColor, shadow: cs.boxShadow, radius: cs.borderTopLeftRadius }; }).catch(() => null);
    /* the night of 28 November (c39ebb1): the thumb is a crisp key — the white face in the key's ring (#DCDCE1) on its
       solid ledge (#D2D2D8); that afternoon it was a white face lifted by a soft shadow, before that a lip */
    /* ONE SWITCH (12 December, the renovation): a capsule thumb of the sport's pale in a ring of the family on a crisp
       two-point ledge of it — golf's #E1F2E4, #C1D8C6, #95B49C — the chosen word in the lead */
    const segWord = await page.locator('[data-tour="cal-view"] button[aria-pressed="true"]').first().evaluate((el) => getComputedStyle(el).color).catch(() => null);
    check("(f) the segmented control's thumb is the sport's pale capsule in its family's ring on a crisp ledge, the chosen word in the lead", !!thumb && thumb.bg === "rgb(225, 242, 228)" && /rgb\(193, 216, 198\) 0px 0px 0px 1px/.test(thumb.shadow) && /rgb\(149, 180, 156\) 0px 2px 0px/.test(thumb.shadow) && noBlur(thumb.shadow) && segWord === ACCENT, JSON.stringify({ thumb, segWord }));

    /* (g) a text box: on the soft foot of a row */
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    await M.toSettings(page);
    const field = page.locator('input[aria-label="Search settings"]').first();
    const ring0 = (await field.count()) ? await field.evaluate((el) => getComputedStyle(el.parentElement).boxShadow) : null;
    if (await field.count()) { await field.focus(); await page.waitForTimeout(300); }
    const ring1 = (await field.count()) ? await field.evaluate((el) => getComputedStyle(el.parentElement).boxShadow) : null;
    /* A FIELD IS RECESSED (28 November, the evening — the audit): the card's line inside it and a faint shadow under its
       top edge, no foot — it stood on a ledge like a key, a slab that read as something to press */
    check("(g) a text box is recessed, typed in or not: the card's line inside it, no foot under it", /inset/.test(ring0 || "") && /rgb\(226, 226, 231\)/.test(ring0 || "") && lipOf(ring0) === 0 && lipOf(ring1) === 0, `${ring0} → ${ring1}`);

    /* (h) the log's Video · Photo · Voice: the icon alone, the word their name */
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    await tap(page, '[data-tour="quick"]', 900); await tap(page, '[data-tour="quick-log"]', 1000);
    const who = page.locator("button", { hasText: "Cian" }).first();
    if (await who.count()) { await who.click(); await page.waitForTimeout(1000); }
    const media = await page.locator('button[aria-label="Video"], button[aria-label="Photo"], button[aria-label="Voice note"]').evaluateAll((els) => els.map((e) => ({ label: e.getAttribute("aria-label"), text: (e.innerText || "").replace(/\d+/g, "").trim(), svg: !!e.querySelector("svg") })));
    await shot("h-log-media");
    check("(h) the log's Video, Photo and Voice are the icon alone, each named for VoiceOver", media.length === 3 && media.every((m) => m.text === "" && m.svg), JSON.stringify(media));

    /* (k) the Logged burst: the medal's disc wears a fine ring of the card's gold set in from its edge, a medal's rim — since
       10 December the cast gold piece at its heart where the tick was, one slow light passing across it */
    {
      const area = page.getByRole("button", { name: "Chipping", exact: true });
      if (await area.count()) { await area.first().click(); await page.waitForTimeout(300); }
      await page.getByRole("button", { name: "Log it", exact: true }).click(); await page.waitForTimeout(1700);
      const disc = await page.evaluate(() => { const d = document.querySelector('[aria-live="polite"] [data-foil]'); return d ? { shadow: getComputedStyle(d).boxShadow, bg: getComputedStyle(d).backgroundColor, cast: !!d.querySelector('[data-mark="cast"]'), glint: !!d.querySelector('[data-burst-glint]') } : null; });
      await shot("k-burst");
      /* the renovation (12 December): the medal is the accent's disc on its solid ledge with the lit edge — no gold rim and
         no blur; the cast gold piece (the brand mark) at its heart */
      check("(k) the Logged burst's medal is the accent's disc on its solid ledge, no gold ring and no glow, the cast gold piece at its heart",
        !!disc && disc.bg === ACCENT && !disc.shadow.includes(FOIL) && lipOf(disc.shadow) === 4 && noBlur(disc.shadow) && disc.cast && disc.glint, JSON.stringify(disc));
    }

    await ctx.close();

    /* (i) the words on the sport's colour, read on the card itself in every sport: 4.5:1 and over, one card a screen */
    {
      const read = [], apart = [];
      for (const sport of ["golf", "tennis", "rowing", "squash", "padel", "equestrian"]) {
        const d = freshDb(sport), su = Object.values(d.users).find((x) => x.id === IDS.coach);
        const c2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        const p2 = await c2.newPage();
        await p2.clock.setFixedTime(new Date(`${TODAY}T08:00:00`)); await M.attach(p2, d);
        p2.on("pageerror", (e) => errors.push(`${sport}: ${String(e.message || e)}`));
        await M.injectSession(p2, M.session(su, d));
        await p2.goto(BASE, { waitUntil: "networkidle" }); await M.settle(p2);
        const c = await cardOf(p2), f = await foilOf(p2);
        read.push({ sport, n: c.n, bg: c.bg, fg: c.fg, ratio: c.n ? Math.round(contrast(c.fg, c.bg) * 100) / 100 : 0, foil: f && f.eyebrow, foilRatio: f && f.eyebrow ? Math.round(contrast(over(f.eyebrow, c.bg), c.bg) * 100) / 100 : 0 });
        if (sport === "tennis") await p2.screenshot({ path: path.join(outDir, "i-card-tennis.png") });
        /* the plus sheet's eight: no two keys of different functions the same colour */
        await tap(p2, '[data-tour="quick"]', 900);
        const faces = await plusFaces(p2);
        let close = { d: 9 };
        for (let i = 0; i < faces.length; i++) for (let j = i + 1; j < faces.length; j++) { const d = dE(faces[i].bg, faces[j].bg); if (d < close.d) close = { d: Math.round(d * 1000) / 1000, a: faces[i].word, b: faces[j].word }; }
        apart.push({ sport, n: faces.length, white: faces.filter((f) => f.bg === "rgb(255, 255, 255)").length, brick: faces.filter((f) => f.bg === "rgb(252, 236, 233)").length,
                     faces: new Set(faces.filter((f) => f.bg !== "rgb(255, 255, 255)" && f.bg !== "rgb(252, 236, 233)").map((f) => f.bg)).size, ...close });
        if (sport === "rowing") await p2.screenshot({ path: path.join(outDir, "a2-plus-rowing.png") });
        await c2.close();
      }
      check("(i) the words on the day's card read 4.5:1 and over in all six sports, one card a screen", read.length === 6 && read.every((r) => r.n === 1 && r.ratio >= 4.5), JSON.stringify(read));
      check("(i) …and its eyebrow, a soft white (never the foil), reads 4.5:1 and over on the card in all six sports", read.length === 6 && read.every((r) => r.foil && r.foil !== FOIL_LIGHT && r.foilRatio >= 4.5), JSON.stringify(read.map((r) => [r.sport, r.foil, r.foilRatio])));
      /* NO TWO KEYS OF A SPORT THE SAME COLOUR (24 November): the cool and red cloth tones were capped, and in rowing
         the lead's blue and Capture's met at one grey-blue (0.005 apart) — the sets were changed so every pair stays apart */
      /* the eight are their functions' cloth tones again since the evening of 28 November (deep for an afternoon), Call off
         the brick's quiet key on the paper: no two of a sport closer than the palette script's separation */
      /* the renovation (12 December): Call off is the brick's clean pale, so no key of the eight is white */
      check("(a2) the plus sheet's eight keys are one family in every sport: every function key one face, Call off the brick's pale, none white", apart.length === 6 && apart.every((x) => x.n === 8 && x.white === 0 && x.brick === 1 && x.faces === 1), JSON.stringify(apart));
    }
    /* (j) A RED QUIET KEY (24 November): what cancels, where it is not the one confirm, is the brick's own pale on
       the pale's ledge with the word in the brick — never the sport's pale with a red word on it. A player's own
       lesson ends on Cancel · Reschedule: the red quiet key beside the lead's quiet key */
    {
      const d = freshDb(), au = Object.values(d.users).find((x) => x.id === IDS.adult);
      const c3 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const p3 = await c3.newPage();
      await p3.clock.setFixedTime(new Date(`${TODAY}T08:00:00`)); await M.attach(p3, d);
      p3.on("pageerror", (e) => errors.push(`adult: ${String(e.message || e)}`));
      await M.injectSession(p3, M.session(au, d));
      await p3.goto(BASE, { waitUntil: "networkidle" }); await M.settle(p3);
      await tap(p3, '[aria-label="Diary"]', 1200);
      if (await p3.locator('[data-tour="cal-view"] [aria-label="Calendar"]').count()) await tap(p3, '[data-tour="cal-view"] [aria-label="Calendar"]', 900);
      const keyOf = (sel) => p3.locator(sel).first().evaluate((el) => { const cs = getComputedStyle(el); return { bg: cs.backgroundColor, ring: cs.borderTopColor, fg: cs.color, lip: cs.boxShadow }; }).catch(() => null);
      const cancel = await keyOf('[data-tour="day-cancel"]'), resched = await keyOf('[data-tour="day-reschedule"]');
      await p3.screenshot({ path: path.join(outDir, "j-red-key.png") });
      /* a paper key since the visual render of 28 November: white, on the brick's pale as its ring and ledge */
      check("(j) a player's Cancel is the red quiet key: the brick's clean pale in its ring on a solid ledge, the word in the brick at 4.5:1 and over",
        !!cancel && cancel.bg === "rgb(252, 236, 233)" && cancel.ring === "rgb(231, 201, 196)" && cancel.fg === "rgb(154, 50, 42)" && contrast(cancel.fg, cancel.bg) >= 4.5 && lipOf(cancel.lip) === 3 && noBlur(cancel.lip), JSON.stringify(cancel));
      /* both paper keys since the visual render of 28 November: told apart by the red one's ring and ledge, the brick's pale, and its word */
      check("(j) …beside Reschedule, the paper key — the red one told by its brick ring, ledge and word",
        !!resched && !!cancel && resched.ring !== cancel.ring && resched.lip !== cancel.lip && resched.fg !== cancel.fg, JSON.stringify({ cancel, resched }));
      await c3.close();
    }

    /* (l) THE FRONT DOOR IS THE CARD'S BACK (24 November): the mark in the card's gold over the name, and one fine
       gold rule under it; the name itself stays the ink (gold words on white read 2.4:1) */
    {
      const c4 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const p4 = await c4.newPage(); await M.attach(p4, M.emptyDb());
      p4.on("pageerror", (e) => errors.push(`landing: ${String(e.message || e)}`));
      await p4.goto(BASE, { waitUntil: "networkidle" }); await M.settle(p4); await p4.waitForTimeout(900);
      const door = await p4.evaluate(() => {
        const mark = document.querySelector("[data-foil] svg"), rule = document.querySelector("[data-foil-rule]");
        const name = [...document.querySelectorAll("span")].find((x) => x.textContent.trim() === "NOSCA" && !x.children.length);
        const g = document.getElementById("nsc-foil");
        const cast = document.querySelector('[data-foil] svg[data-mark="cast"] image');
        return { cast: cast ? cast.getAttribute("href") : null, strokes: mark ? [...mark.querySelectorAll("path")].map((p) => p.getAttribute("stroke")) : [], foil: g ? [...g.querySelectorAll("stop")].map((x) => x.getAttribute("stop-color")) : [],
                 rule: rule ? { bg: getComputedStyle(rule).backgroundColor, metal: /linear-gradient/.test(getComputedStyle(rule).backgroundImage), w: rule.getBoundingClientRect().width, h: rule.getBoundingClientRect().height } : null,
                 name: name ? getComputedStyle(name).color : null, create: /Create account/.test(document.body.innerText) };
      });
      await p4.screenshot({ path: path.join(outDir, "l-landing.png") });
      /* since 28 November (the moments) the mark and the rule are the foil: the card's gold as a metal, its stops round #C2A24C */
      /* the logos' sprint of 28 November: every gold mark is the cast piece — the landing's is the splash's own picture with
         its shadow, on the card's deep band — and NOSCA is white over the rule (the front door is the sports and the card) */
      check("(l) the sign-in page's mark is the cast gold, with one fine rule of the foil under the name, and the name white on the deep band",
        door.create && /splash-cast/.test(door.cast || "") && door.foil.map((x) => x.toUpperCase()).includes("#C2A24C") && !!door.rule && door.rule.bg === FOIL && door.rule.metal && door.rule.h === 1 && door.rule.w === 56 && door.name === "rgb(255, 255, 255)", JSON.stringify(door));
      await c4.close();
    }
    check("no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 500));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
