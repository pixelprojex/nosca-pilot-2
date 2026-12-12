/* THE APP'S LIST, IN THE SHEETS AND SCREENS THAT KEPT THE OLD ONE.
   Every list is a column of boxes on the sport's edge (`.nsc-list`), or
   one box with rows inside it the way a diary day holds its times
   (`.nsc-day`). The lesson's peek, the register, the Message picker,
   the pick-a-player sheet, the roster's groups and its All lessons,
   Drifting, the player file's foot, the child's screen and the tip
   sheet's prompts drew hairline rows under a section rule — two list
   languages in one app, and a row of the old one inside a box of the
   new on the roster and every lesson list. And one add control in a
   header: four screens drew it four ways, three with an ink plus on the
   accent under the 3:1 a glyph needs.
   21 November, the afternoon: every box is Duolingo's card — white on
   one light grey line, #E4E0D7, in every sport, 14px corners (16 on a
   day's box) — every quiet key Duolingo's white key on its grey ledge,
   told by its word, and a chosen one the sport's colour faint.
   Usage: node boxes.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4351), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", aoife: "00000000-0000-4000-8000-0000000a01fe", eoin: "00000000-0000-4000-8000-000000e01e01", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d", rider: "00000000-0000-4000-8000-00000000e9c0", tadhg: "00000000-0000-4000-8000-0000000ta0d6" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";
/* every day is counted from the one the page clock is pinned to, so a
   run that starts before midnight and ends after it still agrees */
const TODAY = M.ymd(new Date());
const dayFrom = (n) => { const x = new Date(`${TODAY}T12:00:00`); x.setDate(x.getDate() + n); return x; };
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const nice = (x) => `${DAYS[x.getDay()]} ${x.getDate()} ${MON[x.getMonth()]}`;
const DAY_FORM = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) [1-9]\d? (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/;
/* EDGE(t): one light grey line, #E4E0D7, in every sport since 21 November (the sport's mark at 72% before) — and
   the theme's hairline, #ECE9E2, for a row inside a box */
const EDGE = { golf: "rgb(226, 226, 231)", equestrian: "rgb(226, 226, 231)" };
const HAIRLINE = { golf: "rgb(235, 235, 240)" };
/* a Lares card's ring in golf's own family (fairway's pale ledge, #C1DAC6): a box's edge since 28 November, and the
   rule between the rows inside a card */
const CARD_RING = { golf: "rgb(193, 218, 198)" };
/* the white card of 28 November (the visual render): its 1px warm line, drawn as a ring of its shadow, and the warm
   rule between its rows */
/* THE PAVILION (12 December): the card floats — a breath of a line (rgba 24 26 32 / 0.055) at 1px and the studio
   light's long soft shadow, 22px corners — and the rule between its rows is 1px of #EEEEF1. It stood on a solid 2px
   ledge of its #E2E2E7 line at 20px, the rules 1.5px */
const CARD_LINE = "rgba(24, 26, 32, 0.055)", ROW_RULE = "rgb(238, 238, 241)";
const FLOAT_LONG = /rgba\(16, 20, 24, 0\.24\) 0px 24px 44px -22px/;
const whiteCard = (cs) => cs.backgroundColor === "rgb(255, 255, 255)" && cs.borderTopLeftRadius === "22px" && cs.boxShadow.includes(`${CARD_LINE} 0px 0px 0px 1px`) && FLOAT_LONG.test(cs.boxShadow);

function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("aoife", "aoife@t.ie", { role: "player", name: "Aoife Doyle", type: "adult", coachId: IDS.coach, dob: "1993-03-03" });
  person("eoin", "eoin@t.ie", { role: "player", name: "Eoin Bermingham", type: "adult", coachId: IDS.coach, dob: "1995-05-05" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  person("rider", "rider@t.ie", { role: "coach", name: "Róisín Daly", sport: "equestrian", inviteCode: "RD4K9P" });
  person("tadhg", "tadhg@t.ie", { role: "player", name: "Tadhg Ryan", type: "adult", sport: "equestrian", coachId: IDS.rider, dob: "1988-08-08" });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf(["9:00 am", "10:30 am", "4:00 pm"], [0, 1, 2, 3, 4, 5, 6]),
    /* the clinic's three — Eoin among them, so its register reads his whole name (b2); Aoife is not one of it */
    groups: [{ id: "g1", name: "Saturday clinic", members: ["Cian Murphy", "Saoirse Kelly", "Eoin Bermingham"], memberIds: [IDS.adult, IDS.junior, IDS.eoin], day: 5, time: "9:00 am", weeks: 8, sport: "golf" }] });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: TODAY, time: "9:00 am" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.junior, date: TODAY, time: "10:30 am" });
  /* a group lesson today: its register holds its three members (24 November — it held the whole roster) */
  M.addBooking(db, { coachId: IDS.coach, groupName: "Saturday clinic", date: TODAY, time: "4:00 pm" });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(-12)), focus: "Short game", subs: ["HI 16.4"], notes: "Keep it low.", unread: false });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(-26)), focus: "Putting", unread: false });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.junior, date: M.ymd(dayFrom(-9)), focus: "Driving", unread: false });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.junior, date: M.ymd(dayFrom(-23)), focus: "Chipping", unread: false });
  /* nothing booked and the last lesson two months gone: Drifting */
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.aoife, date: M.ymd(dayFrom(-60)), focus: "Bunker play", unread: false });
  M.addLesson(db, { coachId: IDS.rider, playerId: IDS.tadhg, date: M.ymd(dayFrom(-5)), focus: "Flatwork", unread: false });
  /* the riding coach's only competition has been: a list with nothing ahead */
  db.competitions.push({ id: M.uuid(), coach_id: IDS.rider, player_id: null, name: "Spring Show", kind: null, venue: null, event_date: M.ymd(dayFrom(-3)), created_at: `${TODAY}T07:00:00Z` });
  /* tomorrow's lesson, for the peek read after midnight */
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(1)), time: "9:00 am" });
  db.tips.push({ id: M.uuid(), coach_id: IDS.coach, player_id: IDS.adult, title: "Trust the shallow", body: null, created_at: `${M.ymd(dayFrom(-12))}T10:00:00Z` });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Gate drill" });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.junior, title: "Ladder drill" });
  /* one ahead and one that has been and gone */
  db.competitions.push({ id: M.uuid(), coach_id: IDS.coach, player_id: IDS.adult, name: "Autumn Medal", kind: null, venue: null, event_date: M.ymd(dayFrom(12)), created_at: `${TODAY}T07:00:00Z` });
  db.competitions.push({ id: M.uuid(), coach_id: IDS.coach, player_id: IDS.adult, name: "Club Fourball", kind: null, venue: null, event_date: M.ymd(dayFrom(-6)), created_at: `${TODAY}T07:00:00Z` });
  return db;
}

const { check, results, summary } = M.checker("boxes");

/* every visible box of every `.nsc-list` under `scope`: the edge on all
   four sides in the sport's own colour (Chrome reads EDGE_W's 1.5px back
   snapped to a whole pixel, so the width is held to at least one and
   the colour to the edge exactly), 8px corners; and nothing inside a
   box drawing a rule across it, top or bottom, painted or written
   inline where the box's own !important edge would hide it (a `.nsc-day`
   keeps its own rows) */
const audit = (page, scope, edge) => page.evaluate(([scope, edge]) => {
  const root = scope ? document.querySelector(scope) : document;
  if (!root) return null;
  const vis = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0; };
  const label = (el) => (el.innerText || el.tagName).replace(/\s+/g, " ").slice(0, 28);
  const out = { lists: 0, boxes: 0, bad: [], rules: [] };
  root.querySelectorAll(".nsc-list").forEach((list) => {
    if (!vis(list)) return; out.lists++;
    [...list.children].forEach((box) => {
      if (!vis(box)) return; out.boxes++;
      const cs = getComputedStyle(box);
      /* a list is ONE white card — since the 22:00 release of 28 November its line #E2E2E7 as a 1.5px ring and a
         solid 2px ledge of the same line (it was a warm line and a soft, long shadow that afternoon), 20px corners —
         and a row sits on it with no box of its own: no ring, no corners, no ledge, the rule #EBEBF0 under every row
         but the last. It was a Lares card per row that morning, Duolingo's
         white card per row from 21 November, the sport's wash with no edge from 14 November */
      const lcs = getComputedStyle(list), last = box === list.lastElementChild;
      /* the Pavilion (12 December): the card floats on a breath of a line and a long soft shadow, 22px corners */
      const card = lcs.backgroundColor === "rgb(255, 255, 255)" && lcs.borderTopLeftRadius === "22px" && /rgba\(24, 26, 32, 0\.055\) 0px 0px 0px 1px/.test(lcs.boxShadow) && /rgba\(16, 20, 24, 0\.24\) 0px 24px 44px -22px/.test(lcs.boxShadow);
      const flat = ["Top", "Left", "Right"].every((x) => parseFloat(cs[`border${x}Width`]) === 0) && cs.borderTopLeftRadius === "0px" && cs.boxShadow === "none";
      const foot = last ? parseFloat(cs.borderBottomWidth) === 0 : (parseFloat(cs.borderBottomWidth) === 1 && cs.borderBottomColor === "rgb(238, 238, 241)");
      if (!card || !flat || !foot) out.bad.push(`${label(box)} · (want a row on the list's one white card: no ring, no corners, no ledge, a warm rule under all but the last) card ${lcs.backgroundColor} r${lcs.borderTopLeftRadius} ${lcs.boxShadow} · row ${cs.borderTopWidth} r${cs.borderTopLeftRadius} ${cs.boxShadow} foot ${cs.borderBottomWidth} ${cs.borderBottomColor}`);
      const bw = box.getBoundingClientRect().width;
      [box, ...box.querySelectorAll("*")].forEach((el) => {
        const day = el.closest(".nsc-day"); if (day && box.contains(day) && day !== el) return;
        /* a foot rule written inline: a bottom edge with no top one, across the box */
        const inline = el.style, wide = el === box || el.getBoundingClientRect().width >= 0.6 * bw;
        if (wide && /solid|dashed/.test(inline.borderBottom || "") && !/solid|dashed/.test(inline.borderTop || "")) out.rules.push(`inline ${label(el)} · ${inline.borderBottom}`);
        if (el === box) return;
        const s = getComputedStyle(el);
        for (const side of ["Top", "Bottom"]) {
          if (parseFloat(s[`border${side}Width`]) > 0 && s[`border${side}Style`] !== "none" && !/rgba\(0, 0, 0, 0\)/.test(s[`border${side}Color`]) && vis(el) && el.getBoundingClientRect().width >= 0.6 * bw)
            out.rules.push(`${label(el)} · ${side} ${s[`border${side}Width`]}`);
        }
      });
    });
  });
  return out;
}, [scope, edge]);
/* the list a row sits in */
const holder = (page, sel) => page.evaluate((sel) => {
  const el = document.querySelector(sel); if (!el) return null;
  return { parent: el.parentElement.className, kids: el.parentElement.children.length };
}, sel);
const fine = (a) => !!a && a.lists > 0 && a.boxes > 0 && a.bad.length === 0 && a.rules.length === 0;
const said = (a) => a ? `lists ${a.lists} boxes ${a.boxes} bad ${a.bad.slice(0, 3).join(" | ")} rules ${a.rules.slice(0, 3).join(" | ")}` : "no scope";

/* the header's add control: its box, its fill, its glyph */
const rgb = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (m) return m[1].split(",").slice(0, 3).map((x) => +x); const h = String(c).replace("#", ""); const f = h.length === 3 ? h.split("").map((x) => x + x).join("") : h; return [0, 2, 4].map((i) => parseInt(f.slice(i, i + 2), 16)); };
const lum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
const contrast = (a, b) => { const [x, y] = [lum(rgb(a)), lum(rgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const addCtl = (page, sel) => page.evaluate((sel) => {
  const b = [...document.querySelectorAll(sel)].find((x) => x.getBoundingClientRect().width > 0); if (!b) return null;
  const cs = getComputedStyle(b), r = b.getBoundingClientRect(), svg = b.querySelector("svg");
  return { w: Math.round(r.width), h: Math.round(r.height), radius: cs.borderTopLeftRadius, bg: cs.backgroundColor, shadow: cs.boxShadow, stroke: svg ? svg.getAttribute("stroke") : null, label: b.getAttribute("aria-label") };
}, sel);
/* the Pavilion (12 December): the add key is the enamel capsule, 40 round (it was 40 square on the control's 10px corner) */
const sameAdd = (c) => !!c && c.w === 40 && c.h === 40 && c.radius === "999px" && c.shadow !== "none" && !!c.stroke && contrast(c.stroke, c.bg) >= 4.5;
const addSaid = (c) => c ? `${c.w}×${c.h} r${c.radius} bg ${c.bg} stroke ${c.stroke} ${c.stroke ? contrast(c.stroke, c.bg).toFixed(2) : "-"}:1 shadow ${c.shadow === "none" ? "none" : "yes"} "${c.label}"` : "missing";
/* the subtitle under a screen's title */
const metaOf = (page, title) => page.evaluate((title) => {
  const h = [...document.querySelectorAll("h1")].find((x) => x.textContent.trim() === title); if (!h) return null;
  const box = h.parentElement; return (box.innerText || "").replace(title, "").replace(/\s+/g, " ").trim();
}, title);

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const errors = [];
    /* THE WHITE KEY (21 November, the afternoon; stone that morning): Duolingo's second kind of key — a white
       face, a light grey ring (#E4E0D7) at 1.5px and a grey ledge (#D9D4C9) under it, the same in every sport.
       A key is told by its word, 4.5:1 and over on the face, and by its ledge. */
    /* EVERY KEY FILLED (23 November): the quiet key is the sport's own pale, ringed in the pale's ledge at 1.5px,
       on a ledge a step deeper — golf's sage, the yard's plaster — where it was the white key in every sport */
    /* PAPER KEYS (28 November, the visual render): the quiet key is the card's white on a warm ring (#E2DACB) and a
       warm ledge (#DED5C4), the same in every sport */
    /* THE PAVILION (12 December): the quiet key is porcelain — the white face in a fine ring of the sport's cloth tone on a
       two-point pale base of it (golf's #A4C9AC on #D6E7DA, the yard's #D7B3B7 on #EDDDDF, the brand's #ABC5BB on
       #D9E5E0), the word in the deep ink — where it was the white key on a grey ring and ledge in every sport */
    const KEYS = { golf: { face: "rgb(255, 255, 255)", ring: "rgb(164, 201, 172)", lip: "rgb(214, 231, 218)" },
                   equestrian: { face: "rgb(255, 255, 255)", ring: "rgb(215, 179, 183)", lip: "rgb(237, 221, 223)" },
                   brand: { face: "rgb(255, 255, 255)", ring: "rgb(171, 197, 187)", lip: "rgb(217, 229, 224)" } };
    const keysIn = (page, scope, re) => page.evaluate(([scope, src]) => {
      const root = scope ? document.querySelector(scope) : document; if (!root) return []; const r = new RegExp(src);
      return [...root.querySelectorAll("button")].filter((b) => { const x = b.getBoundingClientRect(); return x.width > 0 && x.height > 0 && r.test((b.getAttribute("aria-label") || b.textContent).replace(/\s+/g, " ").trim()); })
        .map((b) => { const cs = getComputedStyle(b), x = b.getBoundingClientRect();
          return { label: (b.getAttribute("aria-label") || b.textContent).replace(/\s+/g, " ").trim().slice(0, 24), bg: cs.backgroundColor, ring: cs.borderTopColor, inline: b.style.borderTopWidth,
                   shadow: cs.boxShadow, fg: cs.color, h: Math.round(x.height), radius: cs.borderTopLeftRadius }; });
    }, [scope, re.source]).catch(() => []);
    const sLum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const sRgb = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); return m ? m[1].split(",").slice(0, 3).map((x) => +x) : [255, 255, 255]; };
    const sRatio = (a, b) => { const [x, y] = [sLum(a), sLum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const isStone = (os) => os.length > 0 && Object.values(KEYS).some((KEY) => os.every((o) => o.bg === KEY.face && o.ring === KEY.ring && o.inline === "1.5px" && o.shadow.includes(KEY.lip) && sRatio(sRgb(o.fg), sRgb(o.bg)) >= 4.5));
    /* A RED QUIET KEY (24 November): what cancels or ends, where it is not the one confirm, is the brick's own pale
       ringed in the pale's ledge on a ledge a step toward the brick, the word in the brick — in every sport alike */
    /* the red quiet key is a paper key since the visual render of 28 November: white, the brick's pale as its ring and ledge, the brick's word */
    /* the Pavilion (12 December): porcelain in the brick's cloth ring on its pale base, the word in the brick */
    const RED_KEY = { face: "rgb(255, 255, 255)", ring: "rgb(224, 177, 170)", lip: "rgb(241, 220, 217)", fg: "rgb(154, 50, 42)" };
    const isRed = (os) => os.length > 0 && os.every((o) => o.bg === RED_KEY.face && o.ring === RED_KEY.ring && o.inline === "1.5px" && o.shadow.includes(RED_KEY.lip) && o.fg === RED_KEY.fg && sRatio(sRgb(o.fg), sRgb(o.bg)) >= 4.5);
    const toldK = (os) => os.map((o) => `${o.label}: ${o.bg} ring ${o.ring} ${o.inline} · ${o.shadow.slice(0, 40)}`).join(" | ");
  const boot = async (role, d = db, at = "08:00") => {
    const u = Object.values(d.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(`${TODAY}T${at}:00`)); await M.attach(page, d);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, d));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  const closeSheet = async (page) => { await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 }, timeout: 4000 }).catch(() => {}); await page.waitForTimeout(600); };
  const sheetText = async (page) => (await page.locator("[data-sheet]").count()) ? page.locator("[data-sheet]").first().innerText() : "";
  const openPeek = async (page, who) => {
    await tap(page, '[aria-label="Today"]', 900);
    await page.locator("button", { hasText: who }).first().dispatchEvent("click"); await page.waitForTimeout(1000);
    return (await page.locator('[data-tour="peek-log"]').count()) === 1;
  };

  try {
    /* ---------- the coach ---------- */
    {
      const { ctx, page, text, shot } = await boot("coach");
      /* the peek: the last lessons and what the player is building towards */
      const peeked = await openPeek(page, "Cian Murphy");
      const st = await sheetText(page);
      const peek = await audit(page, "[data-sheet]", EDGE.golf);
      await shot("01-peek");
      /* since 28 November (the class plan's S5) the last lessons and All lessons are the rows of one card
         (peek-lessons, a .nsc-day of rows), and the competition a box of the list (it was four boxes) */
      const peekRows = await page.locator('[data-sheet] [data-tour="peek-lessons"] > *').count();
      check("(a) the peek's last lessons and All lessons are one card, the competitions the app's list — a box each, no rule inside", peeked && fine(peek) && peek.boxes === 1 && peekRows === 3 && /Short game/.test(st) && /Autumn Medal/.test(st), `${said(peek)} · rows ${peekRows}`);
      check("(a2) the competition reads its own day, never a countdown, and one that has been is not on it", st.includes(nice(dayFrom(12))) && !/\b\d+d\b/.test(st) && !/Club Fourball/.test(st), st.slice(-220));
      const cols = await page.evaluate(() => [...document.querySelectorAll("[data-sheet] [data-tour=peek-lessons] > :not([data-tour=peek-all]) > span:first-child, [data-sheet] .nsc-list > :not([data-tour=peek-all]) > span:first-child")].map((s) => ({ d: s.textContent.trim(), at: Math.round(s.nextElementSibling.getBoundingClientRect().left) })));
      const days = cols.map((c) => c.d);
      check("(a3) every day on the peek is the app's one form, in one column", days.length === 3 && days.every((d) => DAY_FORM.test(d)) && days[0] === nice(dayFrom(-12)) && cols.every((c) => Math.abs(c.at - cols[0].at) <= 1), JSON.stringify(cols));
      await closeSheet(page);
      /* the day's rows on the home: the box pads every row, so a time
         starts where the next day's word does and its chevron ends where
         that row's does — DayRow padded itself 20px in and 16px at the
         right as well, from the days of the hairline list */
      const inset = await page.evaluate(() => {
        const box = (el) => el.getBoundingClientRect();
        /* the row's own content: the coloured card's foil wedge (24 November) is an ornament in the corner, not content */
        const ends = (b) => Math.round(box(b).right - Math.max(...[...b.querySelectorAll("svg, span, button")].filter((x) => !x.closest("[data-foil]")).filter((x) => x.tagName === "svg" || !x.children.length).map((x) => box(x).right)));
        const next = document.querySelector('[data-tour="today-nextday"]');
        const rows = [...document.querySelectorAll('[data-scroll="screen"] .nsc-list > *')].filter((b) => box(b).width > 0)
          .map((b) => [b, [...b.querySelectorAll("span")].find((s) => !s.children.length && /^\d{1,2}:\d{2} [ap]m$/.test(s.textContent.trim()))]).filter(([, s]) => s)
          .map(([b, s]) => ({ t: s.textContent.trim(), at: Math.round(box(s).left - box(b).left), end: ends(b) }));
        return { next: next ? Math.round(box(next.querySelector("span")).left - box(next).left) : null, nextEnd: next ? ends(next) : null, rows };
      });
      check("(a5) the coach's day starts its times where the next day's row starts its word — the box pads them, the row adds nothing",
            inset.next != null && inset.rows.length === 2 && inset.rows.every((r) => Math.abs(r.at - inset.next) <= 1), JSON.stringify(inset));
      check("(a6) …and ends each row where the next day's row ends, at the box's own padding",
            inset.nextEnd != null && inset.rows.length === 2 && inset.rows.every((r) => Math.abs(r.end - inset.nextEnd) <= 1), JSON.stringify(inset));
      /* the same mid-session, when the day holds all three kinds of row:
         9:00 finished and to log (a swipe row carrying Log), 10:30 on now
         (its own Register), 4:00 pm still ahead (a chevron) */
      {
        const mid = await boot("coach", freshDb(), "10:40");
        const kinds = await mid.page.evaluate(() => {
          const box = (el) => el.getBoundingClientRect();
          const next = document.querySelector('[data-tour="today-nextday"]');
          const tailOf = (b) => b.querySelector('[data-tour="day-register"]') || [...b.querySelectorAll("span")].find((x) => !x.children.length && x.textContent.trim() === "Log") || [...b.querySelectorAll("svg")].pop();
          const rows = [...document.querySelectorAll('[data-scroll="screen"] .nsc-list > *')].filter((b) => box(b).width > 0)
            .map((b) => [b, [...b.querySelectorAll("span")].find((x) => !x.children.length && /^\d{1,2}:\d{2} [ap]m$/.test(x.textContent.trim()))]).filter(([, x]) => x)
            .map(([b, x]) => { const tail = tailOf(b); return { t: x.textContent.trim(), kind: b.querySelector('[data-tour="day-register"]') ? "now" : tail && tail.textContent.trim() === "Log" ? "log" : "ahead", at: Math.round(box(x).left - box(b).left), end: tail ? Math.round(box(b).right - box(tail).right) : null }; });
          const nextTail = next ? [...next.querySelectorAll("svg")].pop() : null;
          return { next: next ? Math.round(box(next.querySelector("span")).left - box(next).left) : null, nextEnd: nextTail ? Math.round(box(next).right - box(nextTail).right) : null, rows };
        });
        await mid.shot("01b-day-mid-session");
        /* since 28 November the one on now is the photographed card over the list (keys.cjs (c0)), so the list holds a row to log and one ahead */
        const all3 = ["log", "ahead"].every((k) => kinds.rows.some((r) => r.kind === k)) && (await mid.page.locator('[data-next-card="now"]').count()) === 1;
        check("(a7) mid-session, a row to log, the one on now and one ahead all start their times where the next day's word starts",
              all3 && kinds.next != null && kinds.rows.every((r) => Math.abs(r.at - kinds.next) <= 1), JSON.stringify(kinds));
        check("(a8) …and Log, Register and the chevron all end at the box's own padding, where the next day's chevron does",
              all3 && kinds.nextEnd != null && kinds.rows.every((r) => r.end != null && Math.abs(r.end - kinds.nextEnd) <= 1), JSON.stringify(kinds));
        await mid.ctx.close();
      }

      /* the register on the group lesson: one box, its members as rows inside it, every whole name read at 375 */
      await page.setViewportSize({ width: 375, height: 812 }); await page.waitForTimeout(300);
      await openPeek(page, "Saturday clinic");
      await tap(page, '[data-tour="peek-register"]', 1000);
      const reg = await page.evaluate(() => {
        const s = document.querySelector("[data-sheet]"); if (!s) return null;
        const day = s.querySelector(".nsc-day"); if (!day) return { day: false };
        const rows = [...day.children];
        const cs = getComputedStyle(day);
        const names = rows.map((r) => [...r.querySelectorAll("span")].find((x) => /\s/.test(x.textContent) && !x.querySelector("*"))).filter(Boolean);
        return { day: true, n: rows.length, edgeW: cs.borderTopWidth, edge: cs.borderTopColor, radius: cs.borderTopLeftRadius,
                 white: cs.backgroundColor === "rgb(255, 255, 255)" && cs.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px"),
                 inner: rows.slice(0, -1).map((r) => `${getComputedStyle(r).borderBottomWidth} ${getComputedStyle(r).borderBottomColor}`),
                 last: rows.length ? getComputedStyle(rows[rows.length - 1]).borderBottomStyle : null,
                 cut: names.filter((x) => x.scrollWidth > x.clientWidth + 1 || /…/.test(x.textContent)).map((x) => x.textContent),
                 names: names.map((x) => x.textContent) };
      });
      await shot("02-register-375");
      check("(b) the group's register is one box on golf's edge with its members as rows inside it — the clinic's three, not the roster's four — a 1px hairline between and none under the last", !!reg && reg.day && reg.n === 3 && !reg.names.includes("Aoife Doyle") && reg.white && reg.radius === "22px" && reg.inner.length === reg.n - 1 && reg.inner.every((x) => x === `1px ${ROW_RULE}`) && reg.last === "none", JSON.stringify(reg));
      check("(b2) at 375 every name is whole — Eoin Bermingham and Saoirse Kelly are not cut", !!reg && reg.names.includes("Eoin Bermingham") && reg.names.includes("Saoirse Kelly") && reg.cut.length === 0, JSON.stringify(reg && { names: reg.names, cut: reg.cut }));
      await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
      /* the day's lessons, then the walk-ins */
      await page.locator('[data-sheet] [data-tour="register-back"]').first().click(); await page.waitForTimeout(900);
      const attend = await audit(page, "[data-sheet]", EDGE.golf);
      const ar = await holder(page, '[data-sheet] [data-tour="attend-row"]');
      check("(c) the day's lessons are boxed rows", fine(attend) && !!ar && /nsc-list/.test(ar.parent), `${said(attend)} · ${JSON.stringify(ar)}`);
      await page.locator("[data-sheet] button", { hasText: /not in the diary/i }).first().click(); await page.waitForTimeout(800);
      const walk = await audit(page, "[data-sheet]", EDGE.golf);
      const walkIn = await page.evaluate(() => { const ls = [...document.querySelectorAll("[data-sheet] .nsc-list")].filter((l) => l.getBoundingClientRect().height > 0); return ls.length >= 2 && /Aoife Doyle/.test(ls[ls.length - 1].innerText); });
      await shot("03-walk-ins");
      check("(c2) …and Not in the diary is a second boxed list, the roster in it", fine(walk) && walk.lists >= 2 && walkIn, said(walk));
      await closeSheet(page);

      /* the Message picker */
      await tap(page, '[aria-label="Chat"]', 900);
      const chatAdd = await addCtl(page, '[data-tour="chat-new"]');
      check("(d) Chat's add control is the app's one: 40 square, the control's corner, the accent, a cast shadow and a white plus", sameAdd(chatAdd) && chatAdd.label === "New message", addSaid(chatAdd));
      await tap(page, '[data-tour="chat-new"]', 900);
      const pick = await audit(page, "[data-sheet]", EDGE.golf);
      const tp = await holder(page, '[data-sheet] [data-tour="thread-person"]');
      await shot("04-new-message");
      check("(e) the Message picker's Everyone, groups and people are boxed rows", fine(pick) && !!tp && /nsc-list/.test(tp.parent) && (await page.locator('[data-sheet] [data-tour="thread-group"]').count()) === 1, `${said(pick)} · ${JSON.stringify(tp)}`);
      await closeSheet(page);

      /* the roster: the players' boxes carry no rule of their own, All lessons a box of its own, the groups boxed */
      await tap(page, '[aria-label="Roster"]', 900);
      const ros = await audit(page, '[data-scroll="screen"]', EDGE.golf);
      const own = await page.evaluate(() => {
        const a = document.querySelector('[data-tour="roster-archive"]'), r = document.querySelector('[data-tour="roster-row"]');
        return a && r ? { apart: a.parentElement !== r.parentElement, list: a.parentElement.classList.contains("nsc-list"), kids: a.parentElement.children.length } : null;
      });
      await shot("05-roster");
      check("(f) the roster's players carry no rule inside their boxes, and All lessons is a box of its own under them", fine(ros) && !!own && own.apart && own.list && own.kids === 1, `${said(ros)} · ${JSON.stringify(own)}`);
      /* 23 November: the door every All lessons is — the word on the box's 16 inset, the count in the sub grey, the
         chevron, 60 tall, and no glyph (it was drawn here by hand at 56, the count a step fainter) */
      const rosAll = await M.rowLead(page, '[data-tour="roster-archive"]');
      check("(f1) the roster's All lessons is the home's own door: the word, the count in the sub grey, the chevron, 60 tall, no glyph before the word",
        M.plainRow(rosAll) && rosAll.h === 60 && rosAll.inset === 16 && rosAll.label === "All lessons" && /All lessons\s*\d+$/.test(M.norm(await page.locator('[data-tour="roster-archive"]').innerText())), JSON.stringify(rosAll));
      await page.locator('[data-scroll="screen"] button', { hasText: /^Groups$/ }).first().click(); await page.waitForTimeout(700);
      const grp = await audit(page, '[data-scroll="screen"]', EDGE.golf);
      const gr = await holder(page, '[data-tour="roster-group"]');
      check("(f2) the Groups half is boxed rows, New group among them", fine(grp) && !!gr && /nsc-list/.test(gr.parent) && (await page.locator('[data-tour="roster-newgroup"]').count()) === 1, `${said(grp)} · ${JSON.stringify(gr)}`);
      /* NEW GROUP IS THE KEY AT THE TOP, ONCE (grammar round): no second door under the groups */
      const ngOwn = await page.evaluate(() => ({ n: [...document.querySelectorAll('[data-scroll="screen"] button')].filter((b) => /^New group$/.test(b.textContent.trim())).length }));
      check("(f3) New group is the one key at the top of the roster — no second row under the groups", ngOwn.n === 1, JSON.stringify(ngOwn));
      await page.locator('[data-scroll="screen"] button', { hasText: /^Players$/ }).first().click(); await page.waitForTimeout(600);

      /* the player file: the tip centred, the foot boxed, the lessons with no rule inside */
      await page.locator("button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(1100);
      const file = await audit(page, '[data-scroll="screen"]', EDGE.golf);
      const pp = await holder(page, '[data-tour="player-progress"]');
      const tip = await page.evaluate(() => {
        const lab = [...document.querySelectorAll('[data-scroll="screen"] .nsc-list span')].find((s) => s.textContent === "Tip"); if (!lab) return null;
        const val = lab.nextElementSibling; const a = lab.getBoundingClientRect(), b = val.getBoundingClientRect(), box = lab.parentElement.getBoundingClientRect();
        return { label: a.top + a.height / 2, value: b.top + b.height / 2, box: box.top + box.height / 2 };
      });
      await shot("06-player-file");
      check("(g) the player file's lessons, tip and foot rows are boxed, with no rule inside a box", fine(file) && !!pp && /nsc-list/.test(pp.parent) && file.boxes >= 6, `${said(file)} · ${JSON.stringify(pp)}`);
      /* 23 November: a row of words carries no icon. The file's doors — All lessons, then Progress · Notes · Recurring
         lessons — are the word on the box's 16 inset and the chevron, 60 tall each (the foot rows stood 56 with a tile
         a row: a film strip, a chart, a pencil, a loop) */
      const doors = [];
      for (const sel of ['[data-tour="player-all-lessons"]', '[data-tour="player-progress"]', '[data-tour="player-notes"]', '[data-tour="player-recurring"]']) doors.push(await M.rowLead(page, sel));
      check("(g1) the player file's doors lead with their word: All lessons · Progress · Notes · Recurring lessons, no glyph before any, the chevron after, 60 tall on one left edge",
        doors.every((d) => M.plainRow(d) && d.h === 60 && d.inset === 16 && d.boxed) && doors.map((d) => d.label).join(" · ") === "All lessons · Progress · Notes · Recurring lessons", JSON.stringify(doors.map((d) => d && `${d.label} lead ${d.lead} before ${d.before} [${d.glyphs}] h${d.h}`)));
      check("(g2) the tip's label and its words sit on one centre line, in the middle of the box", !!tip && Math.abs(tip.label - tip.value) <= 2 && Math.abs(tip.label - tip.box) <= 2, JSON.stringify(tip));
      await M.back(page);
      /* a player with no lessons: the empty line is a line, not a box */
      await page.locator("button", { hasText: "Eoin Bermingham" }).first().click(); await page.waitForTimeout(1000);
      const empty = await page.evaluate(() => { const p = [...document.querySelectorAll('[data-scroll="screen"] p')].find((x) => x.textContent.trim() === "No lessons yet"); return p ? { boxed: !!p.closest(".nsc-list") } : null; });
      check("(g3) a player with no lessons reads No lessons yet as a line, not a box", !!empty && !empty.boxed, JSON.stringify(empty));
      /* Recurring lessons, from the foot of the Diary: the same add control */
      await tap(page, '[aria-label="Diary"]', 900);
      await M.click(page, "Recurring lessons"); await page.waitForTimeout(900);
      const recAdd = await addCtl(page, '[data-tour="recur-add"]');
      check("(h) Recurring lessons' add control is the same one", sameAdd(recAdd) && recAdd.label === "Add", addSaid(recAdd));
      check("(h2) …the same box, corner, fill and glyph as Chat's", !!recAdd && !!chatAdd && recAdd.w === chatAdd.w && recAdd.radius === chatAdd.radius && recAdd.bg === chatAdd.bg && recAdd.stroke === chatAdd.stroke && recAdd.shadow === chatAdd.shadow, `${addSaid(recAdd)} vs ${addSaid(chatAdd)}`);

      /* Drifting, from the search, and Ahead, from the home's Actions — Drifting is off the home since 28 November
         (the founder: "everyone is drifting … annoying"); the roster's standing line and the search keep it */
      await tap(page, '[aria-label="Today"]', 900);
      check("(i0) the home's Actions carry no Drifting row", (await page.locator('[data-scroll="screen"] button', { hasText: /^Drifting/ }).count()) === 0);
      await tap(page, '[aria-label="Search"]', 900);
      await page.locator('input[placeholder="Search"]').fill("drifting"); await page.waitForTimeout(450);
      await page.evaluate(() => { const r = document.querySelector('[data-tour="search-goto-row"][data-goto="atrisk"]'); const b = r && (r.matches("button") ? r : r.querySelector("button[data-row], button")); if (b) b.click(); });
      await page.waitForTimeout(900);
      const drift = await audit(page, '[data-scroll="screen"]', EDGE.golf);
      const rows = await page.locator('[data-scroll="screen"] .nsc-list > *').count();
      const dm = await metaOf(page, "Drifting");
      const t1 = await text(); await shot("07-drifting");
      /* 22 November: no subtitle — the rows under the title are the count ("1 player" over one row said it twice) */
      check("(i) Drifting's people are boxed rows, and the screen carries no subtitle counting them", fine(drift) && /Aoife Doyle/.test(t1) && rows >= 1 && dm === "", `${said(drift)} · meta "${dm}" rows ${rows}`);
      await tap(page, '[aria-label="Today"]', 900);
      await page.locator("button", { hasText: /^Competitions/ }).last().click(); await page.waitForTimeout(900);
      const aheadAdd = await addCtl(page, 'button[aria-label="Add"]');
      const am = await metaOf(page, "Competitions");
      const t2 = await text(); await shot("08-ahead");
      check("(j) Ahead's add control is the same one, and its subtitle counts only what is ahead", /Club Fourball/.test(t2) && sameAdd(aheadAdd) && !!chatAdd && aheadAdd.bg === chatAdd.bg && aheadAdd.radius === chatAdd.radius && am === "1 coming up", `${addSaid(aheadAdd)} · meta "${am}"`);
      check("(j2) …what is coming sits above what has been", t2.indexOf("Autumn Medal") > -1 && t2.indexOf("Autumn Medal") < t2.indexOf("Club Fourball"), t2.slice(0, 200));

      /* the pick-a-player sheet, its empty line, then the tip sheet's prompts */
      await tap(page, '[aria-label="Today"]', 900);
      await tap(page, '[data-tour="quick"]', 900);
      await page.locator('[data-tour="quick-tip"]').first().click(); await page.waitForTimeout(900);
      const pw = await audit(page, "[data-sheet]", EDGE.golf);
      check("(k) the pick-a-player sheet is boxed rows", fine(pw), said(pw));
      await page.locator("[data-sheet] input").first().fill("zz"); await page.waitForTimeout(400);
      const none = await page.evaluate(() => { const p = [...document.querySelectorAll("[data-sheet] p")].find((x) => x.textContent.trim() === "Nobody by that name"); return p ? { boxed: !!p.closest(".nsc-list") } : null; });
      check("(k2) a search that finds nobody says so on a line, not in a box", !!none && !none.boxed, JSON.stringify(none));
      await page.locator("[data-sheet] input").first().fill(""); await page.waitForTimeout(400);
      await page.locator("[data-sheet] button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
      const pr = await page.evaluate(() => {
        const s = document.querySelector("[data-sheet]"); const day = s && s.querySelector(".nsc-day"); if (!day) return null;
        const rows = [...day.children]; const dc = getComputedStyle(day); return { n: rows.length, edge: dc.borderTopColor, white: dc.backgroundColor === "rgb(255, 255, 255)" && dc.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px"), inner: rows.slice(0, -1).every((r) => getComputedStyle(r).borderBottomWidth === "1px"), last: getComputedStyle(rows[rows.length - 1]).borderBottomStyle };
      });
      await shot("09-tip-prompts");
      check("(k3) the tip sheet's prompts are one white card with the prompts as rows inside it", !!pr && pr.n >= 2 && pr.white && pr.inner && pr.last === "none", JSON.stringify(pr));
      await closeSheet(page);
      /* past midnight on data loaded the day before: the competition still reads its own day, never a count from now */
      await page.clock.setFixedTime(new Date(`${M.ymd(dayFrom(1))}T08:00:00`));
      await tap(page, '[aria-label="Diary"]', 900);
      await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).first().dispatchEvent("click"); await page.waitForTimeout(1000);
      const st2 = await sheetText(page);
      check("(a4) after midnight, on the day before's load, the peek reads the competition's own day, not a day late", st2.includes("Autumn Medal") && st2.includes(nice(dayFrom(12))) && !st2.includes(nice(dayFrom(13))), st2.slice(-200));
      await closeSheet(page);
      await ctx.close();
    }

    /* ---------- an equestrian coach: the sport's own edge, and the glyph still reads ---------- */
    {
      const { ctx, page, shot } = await boot("rider");
      await tap(page, '[aria-label="Chat"]', 900);
      const c = await addCtl(page, '[data-tour="chat-new"]');
      check("(l) on the equestrian accent the white plus still reads at 4.5:1 or more", sameAdd(c), addSaid(c));
      await tap(page, '[aria-label="Roster"]', 900);
      const ros = await audit(page, '[data-scroll="screen"]', EDGE.equestrian);
      /* one light grey line in every sport since 21 November: the sport's colour lives in the keys and the tab bar, not the edge */
      check("(l2) the riding coach's lists are the same Lares cards as golf's", fine(ros) && EDGE.equestrian === EDGE.golf, said(ros));
      /* Ahead with nothing on it carries no nought */
      await tap(page, '[data-tour="quick"]', 900);
      await page.locator('[data-sheet] button[aria-label="Competition"], [data-sheet] button', { hasText: /^Competition$/ }).first().click(); await page.waitForTimeout(900);
      const am = await metaOf(page, "Competitions");
      const ta = await M.rootText(page);
      await shot("10-rider-ahead");
      check("(l3) Ahead with only what has been carries no subtitle — never \"0 coming up\"", /Spring Show/.test(ta) && am === "", `meta "${am}" · ${ta.slice(0, 120)}`);
      await ctx.close();
    }

    /* ---------- the player: an empty tick box is on the edge ---------- */
    {
      const { ctx, page } = await boot("adult");
      await tap(page, '[aria-label="Drills"]', 1000);
      const tick = await page.evaluate(() => {
        const row = document.querySelector('[data-scroll="screen"] button[aria-pressed="false"]'); if (!row) return null;
        const box = row.querySelector("[data-tick-box]"); if (!box) return { box: false };
        return { color: getComputedStyle(box).borderTopColor, w: getComputedStyle(box).borderTopWidth };
      });
      /* a tick box is the one control whose ring is all that says where it is: the strong grey, 3.3:1 on white */
      check("(m) an undone drill's tick box is drawn on the strong grey ring, not the hairline", !!tick && tick.color === "rgb(142, 142, 147)" && parseFloat(tick.w) >= 1, JSON.stringify(tick));
      await ctx.close();
    }

    /* ---------- the parent: the child's screen ---------- */
    {
      const { ctx, page, text, shot } = await boot("parent");
      /* the switcher of a parent with no coach of her own: the keys, then the rows */
      await tap(page, '[data-tour="profile-pill"]', 900);
      /* 23 November: a row of words carries no icon — the switcher's rows are the word and the chevron (each led with a
         glyph on a coloured square from 21 November: a person-and-plus, a camera, a house, a chart, a cog), the word on
         the card's own inset, where the faces above it start, every row 56 tall */
      const sw = [];
      for (let i = 0; i < await page.locator('[data-sheet] [data-tour="family-rows"] > [data-row]').count(); i++) sw.push(await M.rowLead(page, '[data-sheet] [data-tour="family-rows"] > [data-row]', i));
      const edges = await page.evaluate(() => { const f = document.querySelector("[data-sheet] [data-row] > span.rounded-full"), l = document.querySelector('[data-sheet] [data-tour="family-rows"] [data-row-label]'); return { face: f ? Math.round(f.getBoundingClientRect().left) : null, word: l ? Math.round(l.getBoundingClientRect().left) : null }; });
      /* 11 December: Add a coach and the family are the two keys under the person's own row (the founder: "an easy
         way to add a code or join a family"), each opening its page of the sheet; Photos was the harness's tint picker
         and is not on a real account */
      const keys = await page.evaluate(() => [...document.querySelectorAll('[data-sheet] [data-tour="sheet-add-coach"], [data-sheet] [data-tour="sheet-family"]')].map((k) => ({ word: k.innerText.trim(), top: Math.round(k.getBoundingClientRect().top) })));
      check("(n0) the switcher leads with the two keys, Add a coach and the family (Your family, for a parent in one), side by side",
        keys.length === 2 && keys.map((k) => k.word).join(" · ") === "Add a coach · Your family" && keys[0].top === keys[1].top, JSON.stringify(keys));
      /* since the 22:00 release of 28 November About Nosca is the switcher's last row too: its word, the arrow out */
      const opens = sw.slice(0, 2), about = sw[2];
      check("(n0b) no row of the switcher leads with a glyph: Progress · Settings are the word on the card's inset and the chevron, then About Nosca and its arrow out, 56 tall, on the faces' own left edge",
        sw.length === 3 && sw.map((x) => x.label).join(" · ") === "Progress · Settings · About Nosca" && opens.every((x) => M.plainRow(x) && x.h === 56 && x.color === "rgb(28, 28, 30)")
          && M.plainRow(about, { glyphs: ["external-link"] }) && about.h === 56 && edges.face != null && edges.face === edges.word,
        JSON.stringify({ edges, rows: sw.map((x) => x && `${x.label} lead ${x.lead} before ${x.before} [${x.glyphs}] h${x.h} ${x.color}`) }));
      await closeSheet(page);
      await tap(page, '[aria-label="Family"]', 900);
      await page.locator("button", { hasText: "Saoirse" }).first().click(); await page.waitForTimeout(1000);
      const kid = await audit(page, '[data-scroll="screen"]', EDGE.golf);
      const outlines = await page.evaluate(() => [...document.querySelectorAll('[data-scroll="screen"] button')]
        .filter((b) => ["Message coach", "Progress"].includes(b.textContent.trim()))
        .map((b) => `${b.textContent.trim()} ${getComputedStyle(b).borderTopWidth} ${getComputedStyle(b).borderTopColor}`));
      /* the lessons' rows and the Next and Drills rows — not the doors under the lessons, which carry a tour */
      const days = await page.evaluate(() => [...document.querySelectorAll('[data-scroll="screen"] [data-tour="kid-lessons"] [data-sub]')].map((s) => s.textContent.replace(/\s+/g, " ").split("·")[0].trim()));
      const t = await text(); await shot("11-family-kid");
      check("(n) the child's next lesson, Drills and lessons: the card, then boxed rows on the list's one card", fine(kid) && kid.lists >= 2 && /Next/.test(t) && /Ladder drill|1 drill/.test(t)
        && (await page.locator('[data-scroll="screen"] [data-tour="kid-next"]').count()) === 1, said(kid));
      const kidKeys = await keysIn(page, '[data-scroll="screen"]', /^Message coach$/);
      check("(n2) Message coach is the white key — the white face on its grey ledge, never the old hairline", kidKeys.length === 1 && isStone(kidKeys), `${JSON.stringify(outlines)} · ${toldK(kidKeys)}`);
      /* A DOOR IS A ROW, NEVER A BUTTON (22 November): the child's Progress is a HomeRow in a
         box of its own — the word and the chevron — as Progress is on the player's file; it
         was a 46-tall white key on the control's corner. 23 November: a row of words carries
         no icon, so the door leads with its word on the box's 16 inset (it led with a chart on
         golf's light green square), 60 tall, as every door is */
      const door = await M.rowLead(page, '[data-scroll="screen"] [data-tour="kid-progress"]');
      const doorKey = await page.evaluate(() => { const b = document.querySelector('[data-scroll="screen"] [data-tour="kid-progress"]'); return b ? b.classList.contains("n-key") : null; });
      check("(n5) the child's Progress is a door — a row in a box of its own, the word on the box's inset and the chevron, no glyph before it, 60 tall, never a key",
        !!door && door.boxed && doorKey === false && door.h === 60 && M.plainRow(door) && door.inset === 16 && door.label === "Progress" && door.color === "rgb(28, 28, 30)", JSON.stringify(door));
      check("(n3) the child's lessons read the app's one day form", days.length === 2 && days.every((d) => DAY_FORM.test(d)) && days[0] === nice(dayFrom(-9)), JSON.stringify(days));
      /* 28 November, the render of the player's side: the child's lessons are the app's one lesson row (the
         poster or the sport's tile, what was worked on at 16/600, the day under it), and Drills a value on the
         card's row — where Next, Drills and the lessons were a two-column table with one value column */
      const rows = await page.evaluate(() => [...document.querySelectorAll('[data-scroll="screen"] [data-tour="kid-lessons"] [data-focus]')].map((f) => { const cs = getComputedStyle(f); return { text: f.textContent.trim(), size: cs.fontSize, weight: cs.fontWeight }; }));
      check("(n4) the child's lessons are the app's lesson row — what was worked on at a name's 16/600 over the day",
            rows.length === 2 && rows.every((r) => r.size === "16px" && r.weight === "600"), JSON.stringify(rows));
      await ctx.close();
    }

    /* the outline of a control: its sides, its inline width, the ground
       under it and the contrast of its edge and its word against that */
    const reRgba = (c) => { const m = String(c).match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(",").map((x) => +x); return { rgb: p.slice(0, 3), a: p.length > 3 ? p[3] : 1 }; };
    const reLum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const reContrast = (a, b) => { const [x, y] = [reLum(a), reLum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
    const flat = (c, ground) => { const p = reRgba(c); return p.rgb.map((v, i) => v * p.a + ground[i] * (1 - p.a)); };
    const outlinesOf = (page, sel, text) => page.evaluate(([sel, src, flags]) => {
      const text = new RegExp(src, flags);
      const ground = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const b = getComputedStyle(n).backgroundColor; const m = b.match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(",").map((x) => +x); if (p.length < 4 || p[3] === 1) return p.slice(0, 3); } } return [255, 255, 255]; };
      return [...document.querySelectorAll(sel)].filter((b) => b.getBoundingClientRect().width > 0 && text.test(b.textContent.trim()))
        .map((b) => { const cs = getComputedStyle(b);
          return { label: b.textContent.trim(), bg: cs.backgroundColor, ground: ground(b), fg: cs.color, inline: b.style.borderTopWidth,
                   sides: ["Top", "Right", "Bottom", "Left"].map((x) => `${cs[`border${x}Width`]} ${cs[`border${x}Style`]} ${cs[`border${x}Color`]}`) }; });
    }, [sel, text.source, text.flags]).catch(() => []);
    /* Chrome reports a 0.5px border back as 1px, so the width is read
       off the element's own style as well: EDGE_W, 1.5px */
    const edgeOk = (o, edge, style) => o.inline === "1.5px" && o.sides.every((x) => { const [w, st, ...c] = x.split(" "); return parseFloat(w) >= 1 && st === style && c.join(" ") === edge; });
    const edgeRatio = (o) => { const c = o.sides[0].split(" ").slice(2).join(" "); return reContrast(flat(c, o.ground), o.ground); };
    const told = (os) => os.map((o) => `${o.label}: ${o.inline} ${o.sides[0]} ${edgeRatio(o).toFixed(2)}:1 label ${reContrast(flat(o.fg, o.ground), o.ground).toFixed(2)}:1`).join(" | ");

    /* ---------- the register's controls on the edge ----------
       Present and Absent, before either is chosen, and "Someone not in
       the diary" are controls whose outline is the only thing that says
       where they are. They were a 0.5px hairline of the ink at 20% and
       28% — 1.5:1 and 1.8:1 against the box, under WCAG 1.4.11's 3:1 for
       a control's boundary — and take EDGE(t) at EDGE_W now, on golf and
       on a second sport. A fresh fixture, so no earlier mark is chosen. */
    {
      const dbR = freshDb();
      M.addBooking(dbR, { coachId: IDS.rider, playerId: IDS.tadhg, date: TODAY, time: "9:00 am" });
      const MARK = /^(Present|Absent)$/;
      for (const [role, sport, who, minRows] of [["coach", "golf", "Saturday clinic", 3], ["rider", "equestrian", "Tadhg Ryan", 1]]) {
        const { ctx, page, shot } = await boot(role, dbR);
        await openPeek(page, who);
        await tap(page, '[data-tour="peek-register"]', 1000);
        const marks = await outlinesOf(page, "[data-sheet] .nsc-day button", MARK);
        await shot(`12-register-edges-${sport}`);
        const markKeys = await keysIn(page, "[data-sheet] .nsc-day", MARK);
        check(`(r1 ${sport}) every unchosen Present and Absent is the white key — the white face, the light grey ring, its ledge`,
          markKeys.length >= 2 * minRows && isStone(markKeys), `${markKeys.length} · ${toldK(markKeys).slice(0, 400)}`);
        check(`(r2 ${sport}) their words read 4.5:1 and over on the white face, every one a key — none a bare outline`,
          markKeys.length >= 2 && markKeys.every((o) => sRatio(sRgb(o.fg), sRgb(o.bg)) >= 4.5 && o.bg !== "rgba(0, 0, 0, 0)"), toldK(markKeys).slice(0, 300));
        await page.locator("[data-sheet] .nsc-day button", { hasText: /^Present$/ }).first().click(); await page.waitForTimeout(400);
        const on = (await outlinesOf(page, "[data-sheet] .nsc-day button", MARK))[0];
        check(`(r3 ${sport}) guard: a chosen Present is still filled, its edge the fill's own colour`,
          !!on && on.bg !== "rgba(0, 0, 0, 0)" && on.sides.every((x) => x.endsWith(on.bg)), on ? told([on]) + ` bg ${on.bg}` : "none");
        await page.locator('[data-sheet] [data-tour="register-back"]').first().click(); await page.waitForTimeout(900);
        const walk = await keysIn(page, "[data-sheet]", /not in the diary/i);
        /* the white key (22 November): it was a dashed outline on the card's light grey line — 1.29:1, no face and no
           ledge, the one dashed control in a key-built app. Told by its word (4.5:1 and over) and its four-point ledge */
        /* the Pavilion (12 December): porcelain — the white face in the sport's cloth ring on a two-point pale base */
        check(`(r4 ${sport}) "Someone not in the diary" is the porcelain key — the white face, the 1.5px ring of the sport's cloth, a two-point pale base, its words 4.5:1 and over`,
          walk.length === 1 && isStone(walk) && /0px 2px 0px/.test(walk[0].shadow) && sRatio(sRgb(walk[0].fg), sRgb(walk[0].bg)) >= 4.5, toldK(walk));
        await ctx.close();
      }
    }


    /* ---------- no control on the hairline ----------
       The quiet Button (Just decline), Decline on a join request, the
       manager's End, Message and Stay on the coach's profile, Copy,
       Cancel and Stay on the family screen and the bin in the drill
       library are controls whose outline is the only thing that says
       where they are. They were a 1px hairline — the theme's hair, or
       the ink at 14% or 18%, 1.1 to 1.5:1 against the paper — where the
       register's tiles and every box are EDGE(t) at EDGE_W, under WCAG
       1.4.11's 3:1 for a control's boundary. A fresh fixture with a join
       request, a booking request and an arrangement to end. */
    {
      const dbC = freshDb();
      const GR = "00000000-0000-4000-8000-00000000a1ce";
      M.addUser(dbC, { id: GR, email: "grainne@t.ie" }); M.addProfile(dbC, { id: GR, role: "player", name: "Gráinne Nic Gearailt", type: "adult", dob: "1990-01-01" });
      M.addRequest(dbC, { playerId: GR, coachId: IDS.coach, notify: true });
      M.addBooking(dbC, { coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(3)), time: "9:00 am", status: "requested" });
      M.addRecurring(dbC, { coachId: IDS.coach, playerId: IDS.adult, weekday: 2, time: "9:00 am" });
      /* a second adult in Orla's family: since the family's door (11 December) the last adult of a family with a
         junior is offered no Leave — the line under Name says why (`family-leave-guard`, leave_family()'s own
         words) — so Leave, and the Stay beside it that (s8b) reads, are there only while somebody else would
         still look after Saoirse */
      const DK = "00000000-0000-4000-8000-0000000da4a2";
      M.addUser(dbC, { id: DK, email: "dara@t.ie" }); M.addProfile(dbC, { id: DK, role: "player", name: "Dara Kelly", type: "adult", familyId: FAM, dob: "1984-02-02" });
      /* every visible button under `scope` outlined on all four sides and filled with nothing */
      const outlined = (page, scope) => page.evaluate((scope) => {
        const root = scope ? document.querySelector(scope) : document; if (!root) return [];
        const ground = (el) => { for (let n = el.parentElement; n; n = n.parentElement) { const b = getComputedStyle(n).backgroundColor; const m = b.match(/rgba?\(([^)]+)\)/); if (m) { const p = m[1].split(",").map((x) => +x); if (p.length < 4 || p[3] === 1) return p.slice(0, 3); } } return [255, 255, 255]; };
        return [...root.querySelectorAll("button")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; })
          .map((b) => { const cs = getComputedStyle(b), r = b.getBoundingClientRect();
            return { label: (b.getAttribute("aria-label") || b.textContent).replace(/\s+/g, " ").trim().slice(0, 24), asleep: b.disabled || b.getAttribute("aria-disabled") === "true", bg: cs.backgroundColor, ground: ground(b), fg: cs.color, inline: b.style.borderTopWidth,
                     h: Math.round(r.height), radius: cs.borderTopLeftRadius, shadow: cs.boxShadow,
                     sides: ["Top", "Right", "Bottom", "Left"].map((x) => `${cs[`border${x}Width`]} ${cs[`border${x}Style`]} ${cs[`border${x}Color`]}`) }; })
          /* filled with nothing: transparent, or a fill the eye cannot tell from the ground (white on the white sheet) */
          .filter((o) => { const m = o.bg.match(/rgba?\(([^)]+)\)/); const p = m ? m[1].split(",").map((x) => +x) : null;
                           const bare = o.bg === "rgba(0, 0, 0, 0)" || (!!p && (p.length < 4 || p[3] === 1) && p.slice(0, 3).every((v, i) => Math.abs(v - o.ground[i]) <= 1));
                           return bare && o.sides.every((x) => { const [w, st, ...c] = x.split(" "); return parseFloat(w) > 0 && st !== "none" && c.join(" ") !== "rgba(0, 0, 0, 0)"; }); });
      }, scope).catch(() => []);
      const weak = (os) => os.filter((o) => edgeRatio(o) < 3);
      const onEdge = (os, edge) => os.length > 0 && os.every((o) => edgeOk(o, edge, "solid") && edgeRatio(o) >= 3);
      const only = (os, re) => os.filter((o) => re.test(o.label));
      const seen = [];   // for (s9)
      const meet = async (page, scope, at) => { const os = await outlined(page, scope); os.forEach((o) => seen.push({ ...o, at })); return os; };
      const toList = async (page) => { const on = page.locator('[data-tour="cal-view"] button[aria-pressed="true"]'); if ((await on.count()) && (await on.getAttribute("aria-label")) !== "List") await tap(page, '[data-tour="cal-view"] [aria-label="List"]', 700); };
      const toSettings = async (page) => { await tap(page, '[data-tour="profile-pill"]', 800); if (await page.locator('[data-tour="sheet-settings"]').count()) await tap(page, '[data-tour="sheet-settings"]', 800); };
      /* the coach: a join request's Decline, the decline sheet's Just decline, the manager's End, the library's bins */
      {
        const { ctx, page, shot } = await boot("coach", dbC);
        await tap(page, '[aria-label="Today"]', 900);
        await tap(page, '[data-tour="today-requests"]', 1000);
        const join = await meet(page, '[data-scroll="screen"]', "join requests");
        await shot("13-join-requests");
        /* a join request is the one person row on the list's white card, and since the night of 28 November
           (AskKeys, "a request is answered on keys") it is answered on keys: Accept the sport's deep lead on
           its ledge, the white word; Decline the red quiet key — the paper face, the brick's word on the brick's
           pale ring and ledge — both 40 tall (they were the row's text actions, Accept golf's colour) */
        const jr = await audit(page, '[data-scroll="screen"]', EDGE.golf);
        const jacts = await page.evaluate(() => [...document.querySelectorAll('[data-tour="request-card"] .ml-auto button')].map((b) => { const cs = getComputedStyle(b); return { label: b.textContent.trim(), bg: cs.backgroundColor, bw: cs.borderTopWidth, bs: cs.borderTopStyle, fg: cs.color, h: Math.round(b.getBoundingClientRect().height) }; }));
        const jink = await page.evaluate(() => { const n = document.querySelector('[data-tour="request-card"] [data-name]'); return n ? getComputedStyle(n).color : null; });
        const jAcc = jacts.find((a) => a.label === "Accept"), jDec = jacts.find((a) => a.label === "Decline");
        check("(s1) a join request is the one person row on the list's white card, answered on keys — Accept the deep lead with the white word, Decline the red quiet key with the brick's word, both 40 tall",
          fine(jr) && jacts.length === 2 && !!jAcc && !!jDec && jAcc.bg === "rgb(40, 89, 55)" && jAcc.fg === "rgb(255, 255, 255)" && jDec.bg === "rgb(255, 255, 255)" && jDec.fg === "rgb(154, 50, 42)" && jacts.every((a) => a.h === 40),
          `${said(jr)} · ${JSON.stringify(jacts).slice(0, 200)} ink ${jink} · ${told(join).slice(0, 120)}`);
        await tap(page, '[aria-label="Today"]', 900);
        await page.locator("button", { hasText: /^Decline$/ }).first().click(); await page.waitForTimeout(900);
        const dec = await meet(page, "[data-sheet]", "decline sheet");
        await shot("13-decline-sheet");
        const decK = await keysIn(page, "[data-sheet]", /^Just decline$/);
        check("(s2) Just decline, the red quiet Button, is the red quiet key — the brick's pale on its ledge, its red word 4.5:1 (it was the sport's pale with a red word)",
          decK.length === 1 && isRed(decK), toldK(decK));
        await closeSheet(page);
        await tap(page, '[aria-label="Diary"]', 1000); await toList(page);
        await tap(page, '[data-tour="cal-recurring"]', 1000);
        const man = await meet(page, '[data-scroll="screen"]', "recurring manager");
        await shot("13-manager-end");
        const end = await keysIn(page, '[data-scroll="screen"]', /^End$/);
        /* the Pavilion (12 December): the red quiet key is porcelain in the brick's cloth, a capsule as every key is — its
           face, ring and base say it is a key, where the old hairline pill had none */
        check("(s3) the manager's End is the red quiet key, a porcelain capsule 40 tall — not a hairline pill",
          isRed(end) && end.every((o) => o.radius === "999px" && o.h >= 40), toldK(end) + ` ${JSON.stringify(end.map((o) => [o.radius, o.h]))}`);
        await tap(page, '[aria-label="Today"]', 900); await toSettings(page);
        await M.toSetting(page, "settings-library"); await tap(page, '[data-tour="settings-library"]', 1000);
        /* the bin sits inside a drill's unfolded row */
        await page.locator('[data-scroll="screen"] button[aria-expanded]').first().click().catch(() => {}); await page.waitForTimeout(600);
        const lib = await meet(page, '[data-scroll="screen"]', "drill library");
        await shot("13-library-bin");
        const binK = await keysIn(page, '[data-scroll="screen"]', /^Delete$/);
        check("(s4) the bin on an unfolded drill is the white key", binK.length >= 1 && isStone(binK), toldK(binK).slice(0, 300));
        /* the review's finds: the layout editor's Reset, and New group's chips */
        await tap(page, '[aria-label="Today"]', 900); await toSettings(page);
        await M.toSetting(page, "settings-shortcuts"); await tap(page, '[data-tour="settings-shortcuts"]', 1000);
        const lay = await meet(page, '[data-scroll="screen"]', "shortcuts");
        await shot("13-shortcuts-reset");
        const resetK = await keysIn(page, '[data-scroll="screen"]', /^Reset$/);
        check("(s10) the layout editor's Reset is the white key (it was the ink at 18%, 0.5px)", resetK.length === 1 && isStone(resetK), toldK(resetK).slice(0, 300));
        await tap(page, '[aria-label="Roster"]', 900);
        await tap(page, '[data-tour="roster-tab"] button:has-text("Groups")', 700);
        await tap(page, '[data-tour="roster-newgroup"]', 900);
        const grp = await meet(page, "[data-sheet]", "new group");
        await shot("13-new-group-people");
        /* the one New group sheet: its people are boxed person rows on the edge (the
           row opened a second sheet of round chips, "e.g. Saturday clinic", for a long time) */
        const ng = await audit(page, "[data-sheet]", EDGE.golf);
        const ngText = (await sheetText(page)).replace(/\s+/g, " ");
        /* the picker's rows: buttons whose edge is the list's own rule, not an inline style, so
           `audit` vouches for the edge and the colour and only the ratio is read off each */
        const people = only(grp, /Cian|Saoirse|Aoife|Eoin/);
        /* since 24 November the people are the rows of ONE grouped box, a tick box each — several are chosen —
           where they were a boxed person row each with a round ring */
        const ngGroup = await page.evaluate(() => { const sh = document.querySelector("[data-sheet]"); if (!sh) return null; const rows = [...sh.querySelectorAll("button[aria-pressed][aria-label]")];
          return { groups: sh.querySelectorAll(".nsc-group").length, rows: rows.length, inGroup: rows.filter((b) => b.closest(".nsc-group")).length, ticks: rows.filter((b) => b.querySelector("[data-tick-box]")).length }; });
        check("(s11) the roster's New group row opens the one New group sheet: its people the rows of one grouped box under \"Group name\", a tick box each — no chips, no second sheet, no box a person",
          !!ng && ng.bad.length === 0 && ng.rules.length === 0 && !!ngGroup && ngGroup.groups === 1 && ngGroup.rows >= 2 && ngGroup.inGroup === ngGroup.rows && ngGroup.ticks === ngGroup.rows && /New group/.test(ngText) && !/Saturday clinic|Name it and pick|picked/.test(ngText) && (await page.locator('[data-sheet] input[placeholder="Group name"]').count()) === 1,
          `${said(ng)} · ${JSON.stringify(ngGroup)} · ${told(grp).slice(0, 200)} · ${ngText.slice(0, 80)}`);
        await closeSheet(page);
        /* ONE SHEET TITLE: every sheet's h2 is TYPE.title (19px) — nine were 24 or 25 */
        const h2Size = () => page.evaluate(() => { const h = document.querySelector("[data-sheet] h2"); return h ? getComputedStyle(h).fontSize : null; });
        await tap(page, '[data-tour="roster-tab"] button:has-text("Players")', 600);
        await page.getByRole("button", { name: "New group", exact: true }).first().click(); await page.waitForTimeout(900);
        const sNew = await h2Size(); await closeSheet(page);
        await tap(page, '[data-tour="roster-invite"]', 900);
        const sInv = await h2Size(); await closeSheet(page);
        await tap(page, '[aria-label="Chat"]', 900); await tap(page, '[data-tour="chat-new"]', 900);
        const sMsg = await h2Size(); await closeSheet(page);
        await tap(page, '[aria-label="Diary"]', 1000); await toList(page);
        await tap(page, '[data-tour="cal-recurring"]', 1000);
        await tap(page, '[data-tour="recur-add"]', 1000);
        const sRec = await h2Size();
        /* the sheet opens on who: pick the first person, and the day row and the cadence are drawn */
        const who = page.locator('[data-tour="recur-who"] button').first(); if (await who.count()) { await who.click(); await page.waitForTimeout(700); }
        const recDays = await page.evaluate(() => { const s = document.querySelector("[data-sheet]"); if (!s) return null; const h = s.querySelector("h2"); const txt = (b) => b.textContent.trim();
          const pick = (re) => [...s.querySelectorAll("button")].filter((b) => re.test(txt(b))).map((b) => ({ d: txt(b), bg: getComputedStyle(b).backgroundColor, ring: getComputedStyle(b).borderTopColor, fg: getComputedStyle(b).color, p: b.getAttribute("aria-pressed") }));
          return { ink: h ? getComputedStyle(h).color : null, days: pick(/^(Mo|Tu|We|Th|Fr|Sa|Su)$/), freq: pick(/^(Weekly|Fortnightly|Monthly)$/) }; });
        await shot("13-recurring-sheet");
        await closeSheet(page);
        /* the serif heading, TYPE.head: 22 since the Pavilion of 12 December (20 since the calm ladder of the 22:00 release of 28 November, 24 that evening, 25 in the condensed serif that afternoon, 22 before) */
        check("(s12) one sheet title: New group, Invite players, New message and the recurring Set up sheet carry the one heading's 22px", [sNew, sInv, sMsg, sRec].every((x) => x === "22px"), JSON.stringify({ sNew, sInv, sMsg, sRec }));
        /* since 18 November the cadence is the manager's Segmented (B20): one chosen, its thumb, never the accent */
        /* the chosen day is Duolingo's chosen answer since 21 November (the ink before): golf's colour faint, the six others white keys */
        /* the evening of 28 November: the chosen answer is the paper in a ring of the lead with the lead's word, the six others paper keys */
        check("(s13) the recurring sheet's chosen day is the chosen answer — the paper in golf's lead — the six others the paper key, and the cadence is the Segmented with one chosen", !!recDays && recDays.days.length === 7 && recDays.days.filter((d) => d.ring === "rgb(40, 89, 55)" && d.fg === "rgb(40, 89, 55)").length === 1 && recDays.days.filter((d) => d.bg === "rgb(255, 255, 255)").length === 7 && recDays.freq.length === 3 && recDays.freq.filter((d) => d.p === "true").length === 1, JSON.stringify(recDays).slice(0, 300));
        await ctx.close();
      }
      /* the To log screen: person rows in one boxed list, Log as the row's action */
      {
        const dbT = freshDb();
        M.addBooking(dbT, { coachId: IDS.coach, playerId: IDS.junior, date: M.ymd(dayFrom(-3)), time: "9:00 am" });
        const { ctx, page, shot } = await boot("coach", dbT);
        await tap(page, '[aria-label="Today"]', 900);
        await tap(page, '[data-tour="today-writeup"]', 1000);
        const tl = await audit(page, '[data-scroll="screen"]', EDGE.golf);
        const tlRows = await page.evaluate(() => [...document.querySelectorAll('[data-scroll="screen"] [data-person-row]')].map((r) => ({ name: (r.querySelector("[data-name]") || {}).textContent, sub: ((r.querySelector("[data-sub]") || {}).textContent || "").replace(/\s+/g, " ").trim(), acts: [...r.querySelectorAll(".ml-auto button")].map((b) => `${b.textContent.trim()} ${Math.round(b.getBoundingClientRect().height)} ${getComputedStyle(b).backgroundColor}`), boxed: !!r.closest(".nsc-list") })));
        await shot("14-to-log");
        check("(s14) To log is the one person row in a boxed list on the edge — the face, the name, the day and the time, Log as the row's 44-tall text action (it was a card with a date tile, an outlined Dismiss and a filled Log lesson)", fine(tl) && tlRows.length === 1 && tlRows[0].boxed && /Saoirse Kelly/.test(tlRows[0].name || "") && DAY_FORM.test(tlRows[0].sub.split(" · ")[0].trim()) && /9:00 am/.test(tlRows[0].sub) && tlRows[0].acts.length === 1 && /^Log 44 rgba\(0, 0, 0, 0\)$/.test(tlRows[0].acts[0]), `${said(tl)} · ${JSON.stringify(tlRows)}`);
        await ctx.close();
      }
      /* a player: the coach's profile — Message, and Stay under Leave */
      {
        const { ctx, page, shot } = await boot("adult", dbC);
        await toSettings(page);
        await M.toSetting(page, "settings-family"); await tap(page, '[data-tour="settings-family"]', 1000);
        const prof = await meet(page, '[data-scroll="screen"]', "coach profile");
        const msgK = await keysIn(page, '[data-scroll="screen"]', /^Message$/);
        check("(s5) Message on the coach's profile is the white key (it was the ink at 18%)", msgK.length >= 1 && isStone(msgK), toldK(msgK).slice(0, 300));
        /* one key family on the screen: Message is the app's Button, as the group page's Message and
           Submit review under it are — it was hand-drawn at 50 on the control's 10px corner at 15px */
        const msgB = await page.evaluate(() => { const b = document.querySelector('[data-scroll="screen"] [data-tour="coach-message"]'); if (!b) return null; const cs = getComputedStyle(b);
          return { lip: b.hasAttribute("data-lip"), h: Math.round(b.getBoundingClientRect().height), radius: cs.borderTopLeftRadius, size: cs.fontSize, weight: cs.fontWeight, glyph: !!b.querySelector("svg.lucide-message-circle") }; });
        /* the Pavilion (12 December): the Button is a capsule (it was the 16px corner) */
        check("(s5b) Message on the coach's profile is the app's Button — 52 tall, the capsule, at 17/600 (a label is 600 since the calm ladder of the 22:00 release) with its glyph, Submit review's own key", !!msgB && msgB.lip && msgB.h >= 52 && msgB.radius === "999px" && msgB.size === "17px" && msgB.weight === "600" && msgB.glyph, JSON.stringify(msgB));
        /* since 11 December (parting ways) Leave opens the one sheet that says what leaving does, Stay under it */
        await tap(page, '[data-tour="coach-leave"]', 700);
        const lv = await meet(page, '[data-sheet]', "leave coach");
        await shot("13-coach-leave-stay");
        const stayK = await keysIn(page, '[data-sheet]', /^Stay$/);
        check("(s6) Stay beside the red Leave is the white key", stayK.length === 1 && isStone(stayK), toldK(stayK).slice(0, 300));
        await ctx.close();
      }
      /* a parent: the family screen — Copy, the rename's Cancel, Stay under Leave */
      {
        const { ctx, page, shot } = await boot("parent", dbC);
        await tap(page, '[aria-label="Family"]', 900);
        await tap(page, '[data-tour="family-settings"]', 1000);
        const fam = await meet(page, '[data-scroll="screen"]', "family screen");
        await shot("13-family-copy");
        const copyK = await keysIn(page, '[data-scroll="screen"]', /^Copy$/);
        check("(s7) Copy on the family code card is the porcelain key, a capsule, and Share beside it carries the same shape",
          /* the Pavilion (12 December): a key drawn on the control's corner is the capsule every key is */
          copyK.length >= 1 && isStone(copyK) && copyK.every((o) => o.radius === "999px")
            && (await page.evaluate(() => { const b = document.querySelector('[data-tour="family-share"]'); return b ? getComputedStyle(b).borderTopLeftRadius : null; })) === "999px", told(fam).slice(0, 300));
        await page.locator('[data-scroll="screen"]').getByText("Name", { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(600);
        const ren = await meet(page, '[data-scroll="screen"]', "rename");
        const cancelK = await keysIn(page, '[data-scroll="screen"]', /^Cancel$/);
        check("(s8) the rename's Cancel is the white key", cancelK.length === 1 && isStone(cancelK), toldK(cancelK).slice(0, 300));
        await page.locator("button", { hasText: /^Cancel$/ }).first().click().catch(() => {}); await page.waitForTimeout(400);
        await page.locator('[data-scroll="screen"]').getByText("Leave", { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(600);
        const lf = await meet(page, '[data-scroll="screen"]', "leave family");
        await shot("13-family-leave-stay");
        const stay2K = await keysIn(page, '[data-scroll="screen"]', /^Stay$/);
        check("(s8b) Stay beside Leave on the family screen is the white key", stay2K.length === 1 && isStone(stay2K), toldK(stay2K).slice(0, 300));
        await ctx.close();
      }
      /* since the afternoon of 21 November every quiet key is Duolingo's white key: white on white, a light grey
         ring — told not by its outline but by its word (4.5:1 and over) and the grey ledge it stands on. A control
         with an outline and nothing else (no word, no ledge) would be lost, so none may be met. A key not yet live
         (Create group before a name) is the flat white key with the faint word by design — WCAG 1.4.3 and 1.4.11
         exempt an inactive control — so it is counted apart and never as lost */
      const asleep = seen.filter((o) => o.asleep);
      const lost = seen.filter((o) => !o.asleep && !(o.shadow && o.shadow !== "none" && reContrast(flat(o.fg, o.ground), o.ground) >= 4.5));
      check("(s9) every outlined control met on the way is a key: its word 4.5:1 and over and a ledge under it — nothing is an outline alone",
        seen.length - asleep.length >= 4 && lost.length === 0, `${seen.length} met (${asleep.length} not yet live) · lost ${lost.map((o) => `${o.at}: ${o.label} shadow ${o.shadow} label ${reContrast(flat(o.fg, o.ground), o.ground).toFixed(2)}:1`).join(" | ").slice(0, 300)}`);
    }

    check("(o) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
