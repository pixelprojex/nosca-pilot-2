/* THE WEEKLY LISTS, BOXED.

   boxes.cjs walks the lists a coach and a parent open every day; this
   walks the ones opened every week that were still text between
   hairlines: the group page's sessions (and their day, Thu 15 Oct), the
   Hours screen (its days stay one Card with the days as rows on the
   hairline, Slots and lesson length on the edge above it, and Add a
   time the app's tiles — it was round pills), the profile's Remove
   <sport> rows (rows of the profile's own card, never a box inside a
   box), the setup's Drills and Tips (and the plus in the middle of Your
   own's add button), New group's people (PersonPicker),
   the push prompt over the alerts (only on a build with a push key —
   run with VAPID=1 against one), the Compare picker, the lesson page's
   drills (an undone tick on the edge), the Calendar view's free times
   (one .nsc-day, as the List view's day) and the attendance record
   (its day Thu 8 Oct, never "08 Oct"). Guards: the register's walk-in
   is the white key (it was dashed on the edge until 22 November), and
   the log's drill rows stay hairline — the log is the founder's.

   Usage: node lists.cjs <distDir> <port> <outDir>   (VAPID=1 for (y)) */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5320), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", aoife: "00000000-0000-4000-8000-0000000a01fe", eoin: "00000000-0000-4000-8000-000000e01e01", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";
const L = { two: "10000000-0000-4000-8000-00000000dd01", one: "10000000-0000-4000-8000-00000000dd02", drills: "10000000-0000-4000-8000-00000000dd03", grp: "10000000-0000-4000-8000-00000000dd04" };
const TODAY = M.ymd(new Date());
const dayFrom = (n) => { const x = new Date(`${TODAY}T12:00:00`); x.setDate(x.getDate() + n); return x; };
/* 21 November: every card and box stands on one light grey line, #E4E0D7, in every sport — the sport's own dark tone was the edge until then —
   and a row inside a box sits on the hairline, #ECE9E2 */
const EDGE = { golf: "rgb(226, 226, 231)" };
const HAIRLINE = { golf: "rgb(235, 235, 240)" };   // the warm hairline, #E7E0D2, since 28 November (#ECE9E2 before)
/* 28 November, the Lares card: golf's family's ring (#C1DAC6) is a card's edge and the rule between its rows; the
   white card's warm ring (#E6E2D9) is a grouped box's (Settings', New group's people) */
const CARD_RING = { golf: "rgb(193, 218, 198)" }, WHITE_RING = "rgb(226, 226, 231)";
const DAY_FORM = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) [1-9]\d? (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)$/;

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
  M.setPrefs(db, IDS.coach, { availability: { ...M.weekOf(["9:00 am", "10:30 am", "4:00 pm"], [0, 1, 2, 3, 4, 5, 6]), slots: ["9:00 am", "10:30 am", "12:00 pm", "2:00 pm", "4:00 pm", "5:00 pm"] }, extra_sports: ["tennis"],
    groups: [{ id: "g1", name: "Saturday clinic", members: ["Cian Murphy", "Saoirse Kelly"], memberIds: [IDS.adult, IDS.junior], day: 5, time: "9:00 am", weeks: 8, sport: "golf" }] });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: TODAY, time: "9:00 am" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.junior, date: TODAY, time: "10:30 am" });
  /* the group's sessions: two logged group lessons */
  M.addLesson(db, { id: L.grp, coachId: IDS.coach, groupName: "Saturday clinic", date: M.ymd(dayFrom(-7)), focus: "Putting", subs: ["Lag putting"], unread: false });
  M.addLesson(db, { coachId: IDS.coach, groupName: "Saturday clinic", date: M.ymd(dayFrom(-14)), focus: "Bunker play · Course management · Putting", unread: false });
  /* Compare: one lesson with two clips, one with one */
  M.addLesson(db, { id: L.two, coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(-12)), focus: "Short game", unread: false });
  M.addMedia(db, { lessonId: L.two, kind: "video", path: `${IDS.coach}/${L.two}/clip-1.mp4`, createdAt: `${M.ymd(dayFrom(-12))}T10:01:00Z` });
  M.addMedia(db, { lessonId: L.two, kind: "video", path: `${IDS.coach}/${L.two}/clip-2.mp4`, createdAt: `${M.ymd(dayFrom(-12))}T10:02:00Z` });
  M.addLesson(db, { id: L.one, coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(-26)), focus: "Putting", unread: false });
  M.addMedia(db, { lessonId: L.one, kind: "video", path: `${IDS.coach}/${L.one}/clip-3.mp4`, createdAt: `${M.ymd(dayFrom(-26))}T10:01:00Z` });
  /* the lesson page's drills: a lesson logged now, two drills set with it */
  M.addLesson(db, { id: L.drills, coachId: IDS.coach, playerId: IDS.adult, date: M.ymd(dayFrom(-1)), focus: "Driving", unread: false, createdAt: new Date().toISOString() });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Gate drill" });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Towel drill", done: true });
  /* the attendance record: three registers for Cian */
  [[-3, "in"], [-10, "out"], [-17, "in"]].forEach(([n, state], i) => {
    const sid = `5e000000-0000-4000-8000-0000000000b${i}`, date = M.ymd(dayFrom(n));
    db.sessions.push({ id: sid, coach_id: IDS.coach, label: "Cian Murphy", session_date: date, created_at: `${date}T10:00:00Z` });
    db.marks.push({ id: `6e000000-0000-4000-8000-0000000000b${i}`, session_id: sid, player_id: IDS.adult, state });
  });
  return db;
}

const { check, results, summary } = M.checker("lists");

/* the same audit as boxes.cjs */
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
      /* 28 November, the visual render: a list is ONE white card (a 1px warm ring, #E6DFD1, and a long soft shadow,
         20px corners) and a row sits on it with no box of its own — no ring, no corners, no ledge, a 1px warm rule
         (#EEE8DC) under every row but the last. It was a Lares card per row that morning, Duolingo's white card per
         row from 21 November */
      const lcs = getComputedStyle(list), last = box === list.lastElementChild;
      const card = lcs.backgroundColor === "rgb(255, 255, 255)" && lcs.borderTopLeftRadius === "22px" && /rgba\(24, 26, 32, 0\.055\) 0px 0px 0px 1px/.test(lcs.boxShadow);
      const flat = ["Top", "Left", "Right"].every((x) => parseFloat(cs[`border${x}Width`]) === 0) && cs.borderTopLeftRadius === "0px" && cs.boxShadow === "none";
      /* the rule is 1.5 since the evening of 28 November (the founder's heavier lines); a phone at one device pixel a point draws it at 1 */
      const foot = last ? parseFloat(cs.borderBottomWidth) === 0 : (parseFloat(cs.borderBottomWidth) >= 1 && parseFloat(cs.borderBottomWidth) <= 1.5 && cs.borderBottomColor === "rgb(238, 238, 241)");
      if (!card || !flat || !foot) out.bad.push(`${label(box)} · card ${lcs.backgroundColor} r${lcs.borderTopLeftRadius} · row ${cs.borderTopWidth} r${cs.borderTopLeftRadius} ${cs.boxShadow} foot ${cs.borderBottomWidth} ${cs.borderBottomColor}`);
      const bw = box.getBoundingClientRect().width;
      [box, ...box.querySelectorAll("*")].forEach((el) => {
        const day = el.closest(".nsc-day"); if (day && box.contains(day) && day !== el) return;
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
const fine = (a) => !!a && a.lists > 0 && a.boxes > 0 && a.bad.length === 0 && a.rules.length === 0;
const said = (a) => a ? `lists ${a.lists} boxes ${a.boxes} bad ${a.bad.slice(0, 2).join(" | ")} rules ${a.rules.slice(0, 2).join(" | ")}` : "no scope";

/* the rows a predicate picks inside `scope`: where they sit and what they draw */
const rowsOf = (page, scope, js) => page.evaluate(([scope, js]) => {
  const root = document.querySelector(scope); if (!root) return null;
  const pick = new Function("root", js);
  const rows = (pick(root) || []).filter(Boolean);
  return rows.map((r) => {
    const cs = getComputedStyle(r), p = r.parentElement;
    const pc = getComputedStyle(p);
    return { text: (r.innerText || "").replace(/\s+/g, " ").slice(0, 24), parent: p.className.slice(0, 40), inList: p.classList.contains("nsc-list"), inDay: !!r.closest(".nsc-day"),
             onCard: pc.backgroundColor === "rgb(255, 255, 255)" && pc.borderTopLeftRadius === "22px" && pc.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px"),
             top: `${cs.borderTopWidth} ${cs.borderTopStyle} ${cs.borderTopColor}`, bottom: `${cs.borderBottomWidth} ${cs.borderBottomStyle} ${cs.borderBottomColor}`, left: `${cs.borderLeftWidth} ${cs.borderLeftColor}`, bg: cs.backgroundColor, radius: cs.borderTopLeftRadius };
  });
}, [scope, js]);
/* the one .nsc-day under `scope`: its edge, corners, and the rows' rules inside */
const dayBox = (page, scope) => page.evaluate((scope) => {
  const root = document.querySelector(scope); const day = root && root.querySelector(".nsc-day"); if (!day) return null;
  const rows = [...day.children]; const cs = getComputedStyle(day);
  return { n: rows.length, edge: cs.borderTopColor, w: cs.borderTopWidth, radius: cs.borderTopLeftRadius,
           white: cs.backgroundColor === "rgb(255, 255, 255)" && cs.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px"),
           inner: rows.slice(0, -1).map((r) => `${getComputedStyle(r).borderBottomWidth} ${getComputedStyle(r).borderBottomColor}`), last: rows.length ? getComputedStyle(rows[rows.length - 1]).borderBottomStyle : null };
}, scope);
/* 28 November: a day box is the white card — its line a ring of its shadow, the warm rule between its rows */
/* THE PAVILION (12 December): the card floats — a breath of a line (rgba 24 26 32 / 0.055) at 1px, the studio light's
   long soft shadow, 22px corners — and its rows' rule is 1px of #EEEEF1; it stood on a 1.5px ring and a 2px ledge of
   #E2E2E7 at 20px, the rules #EBEBF0 */
const ROW_RULE = "rgb(238, 238, 241)";
const dayFine = (d) => !!d && d.n >= 2 && d.white && d.radius === "22px" && d.inner.every((x) => x === `1px ${ROW_RULE}`) && d.last === "none";
/* boxed: each row its own box in an .nsc-list on the edge, or a row inside an .nsc-day */
/* a list row is Duolingo's card since 21 November: white on the light grey line, 14px corners (it was the sport's wash at 8px from 14 November) */
const CARD = "rgb(255, 255, 255)";
/* 28 November: a row on its list's one white card, with no box of its own, or a row inside an .nsc-day */
const boxedRows = (rows, edge) => !!rows && rows.length > 0 && rows.every((r) => (r.inList && r.onCard && r.radius === "0px") || r.inDay);
const rowSaid = (rows) => rows ? `${rows.length} rows · ${rows.slice(0, 2).map((r) => `"${r.text}" parent[${r.parent}] list=${r.inList} day=${r.inDay} bottom ${r.bottom} left ${r.left}`).join(" | ")}` : "no scope";

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const errors = [];
  const boot = async (role) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    if (process.env.VAPID) await page.addInitScript(() => { try { Object.defineProperty(window.Notification, "permission", { get: () => "default", configurable: true }); } catch (e) {} });
    await page.clock.setFixedTime(new Date(`${TODAY}T08:00:00`)); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, shot };
  };
  const { tap } = M;
  const closeSheet = async (page) => { await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 }, timeout: 4000 }).catch(() => {}); await page.waitForTimeout(600); };
  const openSettings = async (page, root = '[aria-label="Today"]') => {
    await tap(page, root, 900);
    await tap(page, '[data-tour="profile-pill"], [aria-label="Your profile"]', 900);
    if (await page.locator('[data-tour="sheet-settings"]').count()) await tap(page, '[data-tour="sheet-settings"]', 900);
  };
  const SCREEN = '[data-scroll="screen"]';

  try {
    /* ---------- the coach ---------- */
    {
      const { ctx, page, shot } = await boot("coach");

      /* (aa) the register's Someone not in the diary: the white key (22 November; it was a dashed outline on the
         card's light grey line, 1.29:1 with no face and no ledge — the one dashed control in a key-built app) */
      await tap(page, '[aria-label="Today"]', 900);
      await page.locator("button", { hasText: "Cian Murphy" }).first().dispatchEvent("click"); await page.waitForTimeout(1000);
      await tap(page, '[data-tour="peek-register"]', 1000);
      await page.locator('[data-sheet] [data-tour="register-back"]').first().click().catch(() => {}); await page.waitForTimeout(900);
      const walk = await page.evaluate(() => {
        const b = [...document.querySelectorAll("[data-sheet] button")].find((x) => /Someone not in the diary/.test(x.textContent)); if (!b) return null;
        const cs = getComputedStyle(b);
        return { w: cs.borderTopWidth, inline: b.style.borderTopWidth, style: cs.borderTopStyle, color: cs.borderTopColor, bg: cs.backgroundColor, shadow: cs.boxShadow, fg: cs.color };
      });
      await shot("aa-register-walkin");
      const wRgb = (c) => String(c).match(/\d+(\.\d+)?/g).slice(0, 3).map(Number);
      const wLum = ([r, g, b]) => { const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
      const wRatio = (a, b) => { const [x, y] = [wLum(wRgb(a)), wLum(wRgb(b))].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
      /* a quiet key is filled with the sport's pale since 23 November (it was the white key): fairway's #DBEEDF,
         ringed in the pale's ledge #C1DAC6, on a ledge a step deeper */
      /* a paper key since 28 November: white, a solid 1.5px warm ring (#E2DACB), a four-point warm ledge (#DED5C4) */
      /* the Pavilion (12 December): porcelain — the white face, a solid 1.5px ring of golf's cloth (#A4C9AC), a two-point
         pale base of it (#D6E7DA) */
      check("(aa) guard: the register's Someone not in the diary is the quiet key — the porcelain face, a solid 1.5px ring of the sport's cloth, a two-point pale base, its words 4.5:1 and over — never a dashed outline",
        !!walk && walk.bg === "rgb(255, 255, 255)" && walk.style === "solid" && walk.inline === "1.5px" && walk.color === "rgb(164, 201, 172)" && /rgb\(214, 231, 218\) 0px 2px 0px/.test(walk.shadow) && wRatio(walk.fg, walk.bg) >= 4.5,
        JSON.stringify(walk));
      await closeSheet(page);

      /* (p) the group page's sessions */
      await tap(page, '[aria-label="Roster"]', 900);
      await page.locator(`${SCREEN} button`, { hasText: /^Groups$/ }).first().click(); await page.waitForTimeout(700);
      await page.locator('[data-tour="roster-group"]').first().click(); await page.waitForTimeout(1000);
      /* each session is the app's LessonRow now (17 November): the row is the list's child */
      const ses = await rowsOf(page, SCREEN, `return [...root.querySelectorAll('[data-tour="group-sessions"] > *')].filter((r) => /Putting/.test(r.textContent));`);
      const sesA = await audit(page, SCREEN, EDGE.golf);
      await shot("p-group-sessions");
      check("(p) the group page's sessions are boxed rows on the card's edge, no rule inside", boxedRows(ses, EDGE.golf) && ses.length === 2 && fine(sesA), `${rowSaid(ses)} · ${said(sesA)}`);
      /* the day leads the row's grey line, the archive's form */
      const sesDays = await page.evaluate(() => { const g = document.querySelector('[data-tour="group-sessions"]'); return g ? [...g.children].map((c) => { const sp = c.querySelector("[data-sub]"); return sp ? sp.textContent.split(" · ")[0].trim() : ""; }) : []; });
      check("(p2) each session reads the app's one day (Thu 15 Oct), never \"15 Oct\"", sesDays.length === 2 && sesDays.every((d) => DAY_FORM.test(d)), JSON.stringify(sesDays));
      /* at 360 a three-area session still keeps its day on one line */
      await page.setViewportSize({ width: 360, height: 780 }); await page.waitForTimeout(400);
      /* the grey line under the focus: one line, never cut (the day and the head count fit whole) */
      const dayLines = await page.evaluate(() => { const g = document.querySelector('[data-tour="group-sessions"]'); return g ? [...g.children].map((c) => { const sp = c.querySelector("[data-sub]"); if (!sp) return null; const r1 = sp.getBoundingClientRect(); return { lines: sp.getClientRects().length, h: Math.round(r1.height), gap: sp.scrollWidth <= sp.clientWidth ? 8 : 0 }; }) : []; });
      await shot("p3-group-sessions-360");
      check("(p3) at 360 every session's day stays whole on one line, uncut", dayLines.length === 2 && dayLines.every((x) => x && x.lines === 1 && x.h <= 22 && x.gap >= 8), JSON.stringify(dayLines));
      await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);

      /* (s) the hours' days */
      await openSettings(page); await M.toSetting(page, "settings-availability");
      await tap(page, '[data-tour="settings-availability"]', 1000);
      /* the days stay one Card — the edge, the surface's corner — with the
         days as rows inside on the 1px hairline; Slots and lesson length
         above it on the same edge and corner */
      const daysC = await page.evaluate(() => { const c = document.querySelector('[data-tour="avail-days"]'); if (!c) return null; const cs = getComputedStyle(c); const rows = [...c.children];
        return { n: rows.length, edge: cs.borderTopColor, w: cs.borderTopWidth, r: cs.borderTopLeftRadius, white: cs.backgroundColor === "rgb(255, 255, 255)" && cs.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px"), inner: rows.slice(0, -1).map((x) => `${getComputedStyle(x).borderBottomWidth} ${getComputedStyle(x).borderBottomColor}`) }; });
      const disc = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-scroll="screen"] button')].find((x) => /Slots and lesson length/.test(x.textContent)); if (!b) return null; const cs = getComputedStyle(b); return { c: cs.borderTopColor, w: b.style.borderTopWidth || cs.borderTopWidth, r: cs.borderTopLeftRadius }; });
      await shot("s-hours-days");
      check("(s) guard: the hours' seven days are one white Card, the days as rows inside on its warm rule", !!daysC && daysC.n === 7 && daysC.white && daysC.inner.every((x) => x === `1px ${ROW_RULE}`), JSON.stringify(daysC));
      /* a control, so the white key (21 November): its light grey ring at the edge's width, the Card's corner */
      /* the Pavilion (12 December): its ring is the porcelain key's, the sport's cloth */
      check("(s2) Slots and lesson length is the quiet key — the porcelain key's ring of the sport's cloth at the edge's width, a key's corner", !!disc && disc.c === "rgb(164, 201, 172)" && disc.w === "1.5px" && disc.r === "18px", JSON.stringify(disc));
      await page.locator(`${SCREEN} button`, { hasText: /Slots and lesson length/ }).first().click(); await page.waitForTimeout(500);
      await page.locator('[aria-label="Add a time"]').first().click(); await page.waitForTimeout(500);
      const addR = await page.locator('[data-tour="avail-add"] button').evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).borderRadius)));
      await shot("s3-hours-add");
      const addCols = await page.locator('[data-tour="avail-add"]').evaluate((g) => getComputedStyle(g).gridTemplateColumns.split(" ").length).catch(() => 0);
      /* the Pavilion (12 December): every key is a capsule, so the tiles are capsules — in an even grid of three, never the
         wrapping rail of round pills the one tile replaced */
      check("(s3) Hours' Add a time is the app's tiles — capsules in an even grid, never a wrapping rail — three across, as its Start times, so no time wraps at 320", addR.length > 6 && addR.every((r) => r >= 20) && addCols === 3, JSON.stringify({ r: addR.slice(0, 4), cols: addCols }));
      await M.back(page);

      /* (w) the profile's remove-sport rows — the card on Settings' first page, a Back above Coaching's */
      if (await page.locator("[data-settings-page]").count()) await M.back(page);
      await tap(page, '[data-tour="settings-profile"]', 1100);
      const rem = await rowsOf(page, SCREEN, `return [...root.querySelectorAll("button")].filter((b) => /^Remove Tennis/.test(b.textContent.trim()));`);
      await shot("w-profile-remove-sport");
      check("(w) Remove Tennis is a row of the profile's card on its 1px hairline — no 0.5px ink rule, no section rule", !!rem && rem.length === 1 && rem[0].top === `1px solid ${HAIRLINE.golf}` && parseFloat(rem[0].bottom) === 0, `${rowSaid(rem)} · top ${rem && rem[0] && rem[0].top}`);
      const nest = await page.evaluate(() => { const b = [...document.querySelectorAll('[data-scroll="screen"] button')].find((x) => /^Remove Tennis/.test(x.textContent.trim())); if (!b) return null;
        const own = getComputedStyle(b); let el = b.parentElement, edged = 0;
        /* an edged card: a solid side, or (28 November) the white card's line drawn as a ring of its shadow */
        /* the Pavilion (12 December): the floating card's breath of a line is a 1px ring of its shadow */
        while (el && el !== document.body) { const cs = getComputedStyle(el); if ((parseFloat(cs.borderLeftWidth) >= 1 && cs.borderLeftStyle === "solid") || cs.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px")) edged++; el = el.parentElement; }
        return { ownLeft: own.borderLeftWidth, inList: !!b.closest(".nsc-list"), edged, wrapTop: getComputedStyle(b.parentElement).borderTopWidth }; });
      check("(w2) it draws no box of its own: no side edge, no list around it, one edged card around it, no rule over the rows", !!nest && parseFloat(nest.ownLeft) === 0 && !nest.inList && nest.edged === 1 && parseFloat(nest.wrapTop) === 0, JSON.stringify(nest));
      await M.back(page);

      /* (z) the setup's lists — Drills, then Tips (Setup is Coaching's row) */
      await M.toSetting(page, "settings-setup");
      await page.locator(`${SCREEN} button`, { hasText: /^Setup$/ }).first().click(); await page.waitForTimeout(1000);
      await page.locator("button", { hasText: /^Continue$/ }).first().click(); await page.waitForTimeout(800);
      const sd = await rowsOf(page, "body", `return [...root.querySelectorAll("button[aria-pressed]")].filter((b) => /drill|putting|chipping/i.test(b.textContent));`);
      await shot("z1-setup-drills");
      check("(z) the setup's Drills are boxed rows on the card's edge", boxedRows(sd, EDGE.golf) && sd.length >= 6, rowSaid(sd));
      /* (z5) Add your own takes a word typed a key at a time — fill() sets the
         value in one go and hid that the field was remounted on every key, so
         a phone's keyboard closed after each letter */
      const own = page.locator('input[placeholder="Add your own"]').first();
      await own.click(); await page.keyboard.type("Gate drill", { delay: 30 }); await page.waitForTimeout(300);
      const typed = await own.evaluate((el) => ({ value: el.value, focused: document.activeElement === el })).catch((e) => ({ err: String(e) }));
      check("(z5) the setup's Add your own keeps every key typed and the focus with it", typed.value === "Gate drill" && typed.focused === true, JSON.stringify(typed));
      await own.fill(""); await page.waitForTimeout(200);
      await page.locator("button", { hasText: /^Continue$/ }).first().click(); await page.waitForTimeout(800);
      const st = await rowsOf(page, "body", `return [...root.querySelectorAll("button[aria-pressed]")].filter((b) => b.textContent.trim().length > 12);`);
      await shot("z2-setup-tips");
      check("(z2) the setup's Tips are boxed rows on the card's edge", boxedRows(st, EDGE.golf) && st.length >= 3, rowSaid(st));
      const tipPad = await page.evaluate(() => [...document.querySelectorAll("button[aria-pressed]")].filter((b) => b.textContent.trim().length > 12).map((b) => parseFloat(getComputedStyle(b).paddingTop)));
      check("(z3) a tip's box keeps air above its words, so a tip that wraps never touches the edge", tipPad.length >= 3 && tipPad.every((x) => x >= 8), JSON.stringify(tipPad));
      const addPlus = await page.evaluate(() => { const b = [...document.querySelectorAll('button[aria-label="Add"]')].find((x) => x.offsetParent && x.querySelector("svg")); if (!b) return null;
        const r = b.getBoundingClientRect(), g = b.querySelector("svg").getBoundingClientRect();
        return { dx: Math.round((g.left + g.width / 2) - (r.left + r.width / 2)), dy: Math.round((g.top + g.height / 2) - (r.top + r.height / 2)) }; });
      check("(z4) the plus on Your own's add button sits in the middle of its box", !!addPlus && Math.abs(addPlus.dx) <= 1 && Math.abs(addPlus.dy) <= 1, JSON.stringify(addPlus));
      await page.locator("button", { hasText: /^Skip$/ }).first().click().catch(() => {}); await page.waitForTimeout(900);

      /* (t) PersonPicker, on New group */
      await tap(page, '[aria-label="Today"]', 900);
      await tap(page, '[data-tour="quick"]', 900);
      await page.locator("[data-sheet] button", { hasText: /^New group$/ }).first().click(); await page.waitForTimeout(900);
      /* 24 November: several are chosen, so the people are the rows of ONE grouped box — Settings' own
         group, the card's line round it and the group's rule between the rows — each ending on a tick
         box; they were a box a person with a round radio ring in each */
      const pg = await page.evaluate((names) => {
        const s = document.querySelector("[data-sheet]"); if (!s) return null;
        const rows = [...s.querySelectorAll("button[aria-pressed][aria-label]")].filter((b) => names.includes(b.getAttribute("aria-label")));
        const groups = [...new Set(rows.map((b) => b.closest(".nsc-group")).filter(Boolean))], g = groups[0], cs = g ? getComputedStyle(g) : null;
        return { n: rows.length, groups: groups.length, inList: rows.some((b) => !!b.closest(".nsc-list")), edge: cs && cs.borderTopColor, bw: cs && cs.borderTopWidth, radius: cs && cs.borderTopLeftRadius,
                 white: !!cs && cs.backgroundColor === "rgb(255, 255, 255)" && cs.boxShadow.includes("rgba(24, 26, 32, 0.055) 0px 0px 0px 1px"),
                 rules: g ? [...g.children].slice(0, -1).map((r) => `${getComputedStyle(r).borderBottomWidth} ${getComputedStyle(r).borderBottomColor}`) : [],
                 last: g && g.lastElementChild ? getComputedStyle(g.lastElementChild).borderBottomWidth : null, ticks: rows.filter((b) => b.querySelector("[data-tick-box]")).length };
      }, ["Cian Murphy", "Aoife Doyle", "Eoin Bermingham", "Saoirse Kelly"]);
      await shot("t-new-group-people");
      check("(t) New group's people (PersonPicker) are the rows of one grouped box on the card's edge — the group's rule between them, none under the last, a tick box on each — never a box a person",
        !!pg && pg.n === 4 && pg.groups === 1 && !pg.inList && pg.white && pg.rules.length === 3 && pg.rules.every((r) => r === `1px ${ROW_RULE}`) && parseFloat(pg.last) === 0 && pg.ticks === 4, JSON.stringify(pg));
      await closeSheet(page);

      /* (y) the push prompt at the head of the alerts */
      await tap(page, '[aria-label="Today"]', 900);
      await tap(page, '[aria-label="Alerts"]', 1200);
      await page.waitForSelector('[data-tour="push-prompt"]', { timeout: 3000 }).catch(() => {});
      const pushRow = await rowsOf(page, SCREEN, `const r = root.querySelector('[data-tour="push-prompt"]'); return r ? [r.parentElement.classList.contains("nsc-list") ? r : r] : [];`);
      const pushA = await audit(page, SCREEN, EDGE.golf);
      await shot("y-push-prompt");
      /* a row of Settings' white group since 28 November, as the bell's days under it are (it was a pale card of its own) */
      const pushIn = await page.evaluate(() => { const r = document.querySelector('[data-tour="push-prompt"]'); return r ? { group: r.parentElement.classList.contains("nsc-group") } : null; });
      if (process.env.VAPID) check("(y) the push prompt is a row of the white group, as the bell's days under it are, no rule inside", !!pushIn && pushIn.group && pushRow.length === 1 && fine(pushA), `${JSON.stringify(pushIn)} · ${rowSaid(pushRow)} · ${said(pushA)}`);
      await M.back(page);

      /* (v) the Compare picker */
      await tap(page, '[aria-label="Roster"]', 900);
      await page.locator(`${SCREEN} button`, { hasText: /^Players$/ }).first().click().catch(() => {}); await page.waitForTimeout(600);
      await page.locator("button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(1000);
      await page.locator("button", { hasText: "Short game" }).first().click(); await page.waitForTimeout(1300);
      await tap(page, '[data-tour="lesson-compare"]', 1200);
      await page.waitForSelector("[data-compare-row]", { timeout: 8000 }).catch(() => {});
      const cmp = await rowsOf(page, SCREEN, `const p = root.querySelector('[data-tour="compare-pick"]'); return p ? [...p.querySelectorAll("[data-compare-row]")] : [];`);
      const cmpA = await audit(page, SCREEN, EDGE.golf);
      await shot("v-compare-picker");
      check("(v) the Compare picker's clips are boxed rows on the card's edge, This clip among them", boxedRows(cmp, EDGE.golf) && cmp.length >= 2 && fine(cmpA), `${rowSaid(cmp)} · ${said(cmpA)}`);

      /* (bb) not on the list: the log's drills (DrillPicker) — informational */
      await M.back(page); await M.back(page); await M.back(page);
      await tap(page, '[aria-label="Today"]', 900);
      await tap(page, '[data-tour="quick"]', 900);
      await page.locator("[data-sheet] button", { hasText: /^Log a lesson$/ }).first().click().catch(() => {}); await page.waitForTimeout(1000);
      await page.locator("button", { hasText: "Aoife" }).first().click().catch(() => {}); await page.waitForTimeout(1000);
      await tap(page, '[data-tour="wiz-drills"]', 700);
      const wd = await rowsOf(page, "body", `return [...root.querySelectorAll("button[aria-pressed]")].filter((b) => /drill/i.test(b.textContent) && !b.closest('[data-tour="wiz-drills"]') && b.getAttribute("data-tour") !== "wiz-drills");`);
      await shot("bb-log-drills");
      check("(bb) guard: the log's drill rows stay hairline (DrillPicker without boxed; the log is the founder's)", !!wd && wd.length > 0 && !boxedRows(wd, EDGE.golf), rowSaid(wd));
      await ctx.close();
    }

    /* ---------- the player ---------- */
    {
      const { ctx, page, shot } = await boot("adult");
      /* (x) the lesson page's drills */
      const viewList = page.locator('[aria-label="List"]').first();
      if (await viewList.count()) { await viewList.dispatchEvent("click"); await page.waitForTimeout(700); }
      await page.locator("button", { hasText: "Driving" }).first().click().catch(() => {}); await page.waitForTimeout(1300);
      const ld = await rowsOf(page, SCREEN, `const s = root.querySelector('[data-tour="lesson-drills"]'); return s ? [...s.querySelectorAll("div, button")].filter((r) => /Gate drill|Towel drill/.test(r.textContent) && r.children.length >= 2 && r.parentElement && !(/Gate drill/.test(r.textContent) && /Towel drill/.test(r.textContent))) : [];`);
      const tick = await page.evaluate(() => {
        const s = document.querySelector('[data-tour="lesson-drills"]'); if (!s) return null;
        const row = [...s.querySelectorAll("div, button")].find((r) => r.children.length >= 2 && /^Gate drill/.test(r.textContent.trim())); const c = row && row.querySelector("[data-tick-box]"); return c ? getComputedStyle(c).borderTopColor : null;
      });
      await shot("x-lesson-drills");
      check("(x) the lesson page's drills are boxed rows on the card's edge, the way the Drills tab draws them", boxedRows(ld, EDGE.golf) && ld.length === 2, rowSaid(ld));
      /* a tick box is the one control whose ring is all that says where it is: the strong grey, 3.3:1 on white */
      check("(x2) an undone drill's tick on the lesson page is on the strong grey ring, not the hairline", tick === "rgb(142, 142, 147)", String(tick));
      const drillPad = await page.evaluate(() => { const s = document.querySelector('[data-tour="lesson-drills"] .nsc-list'); return s ? [...s.children].map((r) => parseFloat(getComputedStyle(r).paddingTop)) : []; });
      check("(x3) a drill's box keeps air above its name, so a drill that wraps never touches the edge", drillPad.length === 2 && drillPad.every((x) => x >= 8), JSON.stringify(drillPad));

      /* (r) the Calendar view's free hours, two days out */
      await tap(page, '[aria-label="Diary"]', 1000);
      await tap(page, '[data-tour="cal-view"] [aria-label="Calendar"]', 700);
      const d2 = dayFrom(2);
      if (d2.getMonth() !== new Date(`${TODAY}T12:00:00`).getMonth()) await tap(page, '[aria-label="Next month"]', 600);
      await tap(page, `[data-day="${d2.getDate()}"]`, 800);
      const fr = await rowsOf(page, "[data-cal-day]", `return [...root.querySelectorAll("button")].filter((b) => /^\\d{1,2}:\\d\\d/.test(b.textContent.trim()));`);
      await shot("r-calendar-free");
      const frD = await dayBox(page, "[data-cal-day]");
      /* since 28 November the free times are the List view's chips: white keys on the day's card */
      /* since 28 November (the visual render) the free times are rows on the day's one white card, as the List view's day */
      check("(r) the Calendar view's free hours (TimeList) are rows on one white card, as the List view's day", boxedRows(fr, EDGE.golf) && fr.length >= 2 && fr.every((r) => r.inDay && r.radius === "0px") && !!frD && frD.white && frD.radius === "22px", `${rowSaid(fr)} · ${JSON.stringify(frD)}`);

      /* (u) the attendance record */
      await openSettings(page, '[aria-label="Home"]'); await M.toSetting(page, "settings-attendance");
      await tap(page, '[data-tour="settings-attendance"]', 1000);
      const at = await rowsOf(page, SCREEN, `return [...root.querySelectorAll("span")].filter((s) => /^\\d{2} [A-Z][a-z]{2}$|^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \\d/.test(s.textContent.trim()) && s.parentElement.querySelector("svg")).map((s) => s.parentElement);`);
      const atDays = await page.evaluate(() => [...document.querySelectorAll('[data-scroll="screen"] span')].map((s) => s.textContent.trim()).filter((x) => /^\d{2} [A-Z][a-z]{2}$|^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d/.test(x)));
      await shot("u-attendance");
      check("(u) the attendance record is boxed rows on the card's edge", boxedRows(at, EDGE.golf) && at.length === 3, rowSaid(at));
      check("(u2) its days read the app's one form (Thu 8 Oct), not '08 Oct'", atDays.length === 3 && atDays.every((d) => /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) [1-9]\d? [A-Z][a-z]{2}$/.test(d)), JSON.stringify(atDays));
      await ctx.close();
    }

    check("(o) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(xx) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
