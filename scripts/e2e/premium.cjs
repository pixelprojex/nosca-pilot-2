/* THE PREMIUM PASS (10 December, the Premium Design Directive's §4 and §10, added to the look the founder loves).
   The founder: "It's not premium yet. There's no more dynamics that I asked for". This holds what the pass added:
   (a) one monumental headline a major screen — the coach's day, a player's Lessons, the Diary, Chat, Progress and
   the other tabs — Fraunces at 44 on a 390 phone (it was 30), 36 at 320, whole and never cut, and nothing else
   grown; (b) a lesson with a clip runs its stage the width under the header on the card's deep ground, the paper
   rising over the ground's foot with the title, the monument, on its edge, and the ways (Mark it up · Compare ·
   Study) the first keys under it, the strip of the lesson's files under them — the title and the ways on the first
   screen, clear of the raised plus, at 390 by 844 and at 320 by 568; (c) the player file's face, large,
   over the lower edge of its band; (d) the deep cards keep their ledge first and gain the studio light; a poster
   its grade and hairline ring; (e) the push, the pop and a lesson opening out of its poster are view transitions,
   in order, and none under Reduce Motion; (f) a sheet drawn down by its handle and let go with a flick goes; (g) the
   Logged burst's medal carries the cast gold piece with one light across it, and the day's count ticks on.
   Usage: node premium.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4391), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", aoife: "00000000-0000-4000-8000-0000000a01fe" };
const TODAY = M.ymd(new Date());
const ago = (n) => M.ymd(new Date(Date.now() - n * 864e5));
function freshDb() {
  const db = M.emptyDb();
  const person = (id, email, prof) => { M.addUser(db, { id, email }); return M.addProfile(db, { id, sport: "golf", ...prof }); };
  person(IDS.coach, "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", club: "Hollow Lane GC" });
  person(IDS.adult, "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person(IDS.aoife, "aoife@t.ie", { role: "player", name: "Aoife Doyle", type: "adult", coachId: IDS.coach, dob: "1993-03-03" });
  const l1 = M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(1), focus: "Short game", subs: ["HI 16.4", "Chipping"], notes: "Cleaner contact from the fringe." });
  M.addMedia(db, { lessonId: l1.id, kind: "video", path: `${IDS.coach}/${l1.id}/clip-1.mp4` });
  M.addMedia(db, { lessonId: l1.id, kind: "photo", path: `${IDS.coach}/${l1.id}/photo-1.jpg` });
  const l2 = M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(8), focus: "Putting", subs: ["HI 17.1"], notes: "Pace on the long ones first." });
  M.addMedia(db, { lessonId: l2.id, kind: "video", path: `${IDS.coach}/${l2.id}/clip-2.mp4` });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(20), focus: "Bunker play", subs: ["HI 18.0"], notes: "Open the face." });
  M.setPrefs(db, IDS.coach, { setup_done: true, availability: M.weekOf(["9:00 am", "4:00 pm"], [0, 1, 2, 3, 4, 5, 6]) });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.aoife, date: TODAY, time: "11:00 am", status: "confirmed" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: TODAY, time: "4:00 pm", status: "confirmed" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(-3), time: "9:00 am", status: "confirmed" });
  return db;
}

const { check, summary } = M.checker("premium");
const { tap } = M;
/* the one monument on the screen: its size, whether it is cut, and how many headlines on the screen stand as large */
const monumentOf = (page) => page.evaluate(() => {
  const scr = document.querySelector('[data-scroll="screen"]'); if (!scr) return null;
  const ms = [...scr.querySelectorAll("[data-monument]")].filter((x) => x.getBoundingClientRect().height > 0);
  const m = ms[0]; if (!m) return { n: 0 };
  const cs = getComputedStyle(m), r = m.getBoundingClientRect();
  const big = [...scr.querySelectorAll("h1, h2, h3, [data-monument]")].filter((x) => parseFloat(getComputedStyle(x).fontSize) >= 34 && x.getBoundingClientRect().height > 0);
  return { n: ms.length, size: parseFloat(cs.fontSize), family: cs.fontFamily, text: m.textContent.trim(), cut: m.scrollWidth > m.clientWidth + 1 || r.right > innerWidth + 0.5 || r.left < 0,
           lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), track: cs.letterSpacing, bigs: big.length };
});

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const db = freshDb();
  const boot = async (role, w = 390, h = 844, opts = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, ...(opts.reduced ? { reducedMotion: "reduce" } : {}) });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    /* every view transition the app starts, counted, its kind read off the page as it starts */
    await page.addInitScript(() => {
      window.__vt = [];
      const orig = document.startViewTransition && document.startViewTransition.bind(document);
      if (orig) document.startViewTransition = (cb) => { window.__vt.push(document.documentElement.dataset.vt || "?"); return orig(cb); };
    });
    await page.clock.setFixedTime(new Date(`${TODAY}T08:00:00`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx, page, shot: (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) }) };
  };
  const vts = (page) => page.evaluate(() => window.__vt.slice());
  try {
    /* ---------- (a) the monument, at 390 and at 320 ---------- */
    for (const [w, h, min, max] of [[390, 844, 42, 46], [320, 568, 35.5, 37]]) {
      const { ctx, page, shot } = await boot("coach", w, h);
      const read = {};
      read.today = await monumentOf(page);
      await tap(page, '[aria-label="Diary"]', 900); read.diary = await monumentOf(page);
      await tap(page, '[aria-label="Chat"]', 900); read.chat = await monumentOf(page);
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900); read.roster = await monumentOf(page);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().dispatchEvent("click"); await page.waitForTimeout(1100);
      read.file = await monumentOf(page);
      await tap(page, '[data-tour="player-progress"]', 1100); read.progress = await monumentOf(page);
      await shot(`a-progress-${w}`);
      const all = Object.entries(read);
      check(`(a ${w}) every major screen's one headline is the monument — Fraunces at ${min}–${max}, set close (1.05) and tight (−0.02em), one a screen, nothing else as large, never cut`,
        all.every(([, o]) => !!o && o.n === 1 && o.size >= min && o.size <= max && /Fraunces/.test(o.family) && Math.abs(o.lh - 1.05) < 0.02 && /^-0\.\d+px$/.test(o.track) && o.bigs === 1 && !o.cut),
        JSON.stringify(read));
      await ctx.close();
    }
    {
      /* a player's Lessons, as the list */
      const { ctx, page } = await boot("adult");
      await page.locator('[data-tour="log-view"] button[aria-label="List"], [data-tour="log-view"] button').first().dispatchEvent("click"); await page.waitForTimeout(900);
      const m = await monumentOf(page);
      check("(a) a player's Lessons is the monument too", !!m && m.n === 1 && m.text === "Lessons" && m.size >= 42 && !m.cut, JSON.stringify(m));
      await ctx.close();
    }

    /* ---------- (b) the lesson's stage runs the width; the paper rises over it with the title ---------- */
    for (const [w, h] of [[390, 844], [320, 568]]) {
      const { ctx, page, shot } = await boot("coach", w, h);
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().dispatchEvent("click"); await page.waitForTimeout(1100);
      await tap(page, '[data-tour="player-lessons"] [data-vt-from]', 1600);
      const lay = await page.evaluate(() => {
        const band = document.querySelector("[data-stage-bleed]"), paper = document.querySelector("[data-stage-paper]"), h1 = paper && paper.querySelector("h1[data-monument]");
        const ways = document.querySelector('[data-tour="lesson-ways"]'), clip = document.querySelector('[data-tour="lesson-clip"]'), video = clip && clip.querySelector("video");
        const strip = document.querySelector("[data-stage-strip]");
        /* the tab bar starts where the screen's own scroll box ends */
        const scr = document.querySelector('[data-scroll="screen"]'); const barTop = scr ? scr.getBoundingClientRect().bottom : innerHeight;
        if (!band || !paper || !h1) return null;
        const b = band.getBoundingClientRect(), p = paper.getBoundingClientRect(), t = h1.getBoundingClientRect(), wv = ways && ways.getBoundingClientRect(), v = video && video.getBoundingClientRect();
        return { bandW: Math.round(b.width), vw: innerWidth, bandLeft: Math.round(b.left), overlap: Math.round(b.bottom - p.top), radius: getComputedStyle(paper).borderTopLeftRadius,
                 bandBg: getComputedStyle(band).backgroundColor, titleTop: Math.round(t.top), titleBottom: Math.round(t.bottom), barTop: Math.round(barTop), vh: innerHeight,
                 waysUnderTitle: !!wv && wv.top >= t.bottom && paper.contains(ways), videoClear: !!v && v.bottom <= p.top + 0.5, title: h1.textContent.trim(),
                 /* the raised plus stands about 15 over the bar's edge: the ways stand clear of it */
                 waysBottom: wv ? Math.round(wv.bottom) : null,
                 stripUnderWays: !!strip && !!wv && paper.contains(strip) && strip.getBoundingClientRect().top >= wv.bottom };
      });
      await shot(`b-lesson-${w}`);
      check(`(b ${w}) the stage runs the width on the card's deep ground, and the paper rises 28 over its foot with its own 28px corners`,
        !!lay && lay.bandW === lay.vw && lay.bandLeft === 0 && lay.overlap === 28 && lay.radius === "28px" && lay.bandBg !== "rgba(0, 0, 0, 0)" && lay.videoClear, JSON.stringify(lay));
      check(`(b ${w}) the title is the monument on the paper's edge, the ways the first keys under it and the strip of files under them`,
        !!lay && lay.title === "Short game" && lay.waysUnderTitle && lay.stripUnderWays, JSON.stringify(lay));
      check(`(b ${w}) the title and the ways are both on the first screen, the ways clear of the raised plus`,
        !!lay && lay.titleBottom <= Math.min(lay.vh, lay.barTop) && lay.waysBottom != null && lay.waysBottom <= lay.barTop - (w > 350 ? 16 : 0), JSON.stringify(lay));
      await ctx.close();
    }

    /* ---------- (c) the player file's face over its band ---------- */
    {
      const { ctx, page, shot } = await boot("coach");
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().dispatchEvent("click"); await page.waitForTimeout(1100);
      const f = await page.evaluate(() => {
        const band = document.querySelector("[data-player-band]"), face = document.querySelector("[data-player-face]"), h1 = document.querySelector('[data-player-hero] h1');
        if (!band || !face || !h1) return null;
        const b = band.getBoundingClientRect(), fc = face.getBoundingClientRect(), t = h1.getBoundingClientRect();
        return { bandW: Math.round(b.width), vw: innerWidth, faceW: Math.round(fc.width), over: Math.round(b.bottom - fc.top), under: Math.round(fc.bottom - b.bottom), nameUnder: t.top >= fc.bottom, left: Math.round(fc.left), titleLeft: Math.round(t.left), shadow: getComputedStyle(face).boxShadow };
      });
      await shot("c-player-file");
      /* the renovation (12 December): the face is cut out of the band by a ring of the page alone — no gold ring and no
         shadow under it ("the golden circles around profile pictures … very, very, very tacky") */
      check("(c) the player file's face, 96 across, stands half over its band's lower edge in a ring of the page — no gold, no shadow — the name under it on the one left edge",
        !!f && f.bandW === f.vw && f.faceW >= 96 && f.over >= 44 && f.under >= 44 && f.nameUnder && Math.abs(f.left - 24) <= 2 && Math.abs(f.titleLeft - 22) <= 3 && /^rgb\(255, 255, 255\) 0px 0px 0px 4px$/.test(f.shadow), JSON.stringify(f));
      await ctx.close();
    }

    /* ---------- (d) the deep card's ledge first, then its studio light; a poster's grade ---------- */
    {
      const { ctx, page } = await boot("coach");
      const card = await page.evaluate(() => { const c = document.querySelector("[data-next-card]"); if (!c) return null; const s = getComputedStyle(c).boxShadow;
        return { shadow: s, light: !!c.querySelector("[data-studio-light]") }; });
      /* the renovation (12 December): the studio light's contact and broad shadows and the light on the face are gone —
         a blur is the tell of an AI site — and the card stands on its solid ledge with the one lit edge inside its top */
      check("(d) the day's deep card stands on its solid four-point ledge with one lit edge inside its top, and nothing blurred: no contact shadow, no broad one, no light laid on its face",
        !!card && /^rgb\([^)]+\) 0px 4px 0px 0px, rgba\(255, 255, 255, 0\.18\) 0px 1px 0px 0px inset$/.test(card.shadow) && !card.light, JSON.stringify(card));
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().dispatchEvent("click"); await page.waitForTimeout(1100);
      await page.waitForFunction(() => !!document.querySelector('[data-tour="player-lessons"] [data-grade]'), null, { timeout: 15000 }).catch(() => {});
      const grade = await page.evaluate(() => { const g = document.querySelector('[data-tour="player-lessons"] [data-grade]'); if (!g) return null; const img = g.parentElement.querySelector("img"); return { ring: getComputedStyle(g).boxShadow, filter: img ? getComputedStyle(img).filter : null }; });
      check("(d) a poster carries one grade and a hairline ring inside it", !!grade && /inset/.test(grade.ring) && /saturate\(1\.06\) contrast\(1\.04\)/.test(grade.filter || ""), JSON.stringify(grade));
      await ctx.close();
    }

    /* ---------- (e) the push, the hero, Back into it, the pop — and none under Reduce Motion ---------- */
    {
      const { ctx, page } = await boot("coach");
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().click(); await page.waitForTimeout(900);
      const t1 = await vts(page);
      await page.locator('[data-tour="player-lessons"] [data-vt-from]').first().click(); await page.waitForTimeout(1200);
      const named = await page.evaluate(() => !!document.querySelector("[data-vt-stage]"));
      await page.locator('[aria-label="Back"]').first().click(); await page.waitForTimeout(900);
      await page.locator('[aria-label="Back"]').first().click(); await page.waitForTimeout(900);
      const all = await vts(page);
      const onRoster = await page.evaluate(() => !!document.querySelector('[data-tour="roster-row"]'));
      check("(e) a push is the phone's push, a lesson from its poster grows out of it, Back goes into it again, and the next Back is the pop — each a view transition, the app where it should be",
        JSON.stringify(t1) === JSON.stringify(["push"]) && JSON.stringify(all) === JSON.stringify(["push", "hero", "back", "pop"]) && named && onRoster, JSON.stringify({ t1, all, named, onRoster }));
      await ctx.close();
    }
    {
      /* order kept: a Back and a tab in the same moment land as made, the tab last */
      const { ctx, page } = await boot("coach");
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().click(); await page.waitForTimeout(900);
      await page.evaluate(() => { document.querySelector('[aria-label="Back"]').click(); document.querySelector('[aria-label="Diary"]').click(); });
      await page.waitForTimeout(1200);
      const at = await page.evaluate(() => ({ diary: !!document.querySelector('[data-tour="diary-manage"]'), roster: !!document.querySelector('[data-tour="roster-row"]'), title: (document.querySelector('[data-scroll="screen"] h1') || {}).textContent }));
      check("(e) a Back and a tab made in one moment land in that order: the tab, not the screen under it", at.diary && !at.roster, JSON.stringify(at));
      await ctx.close();
    }
    {
      const { ctx, page } = await boot("coach", 390, 844, { reduced: true });
      await tap(page, '[aria-label="Roster"], [aria-label="Players"]', 900);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian" }).first().click(); await page.waitForTimeout(900);
      await page.locator('[aria-label="Back"]').first().click(); await page.waitForTimeout(900);
      const all = await vts(page), onRoster = await page.evaluate(() => !!document.querySelector('[data-tour="roster-row"]'));
      check("(e) under Reduce Motion the screens change with no view transition, and still change", all.length === 0 && onRoster, JSON.stringify({ all, onRoster }));
      await ctx.close();
    }

    /* ---------- (f) a sheet held by its handle follows the finger, and a flick sends it ---------- */
    {
      const { ctx, page, shot } = await boot("coach");
      await tap(page, '[data-tour="quick"]', 900);
      const handle = await page.evaluate(() => { const s = document.querySelector("[data-sheet]"); const h = s && s.previousElementSibling; if (!h) return null; const r = h.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
      const panelY = () => page.evaluate(() => { const s = document.querySelector("[data-sheet]"); return s ? Math.round(s.parentElement.getBoundingClientRect().top) : null; });
      const y0 = await panelY();
      await page.mouse.move(handle.x, handle.y); await page.mouse.down();
      for (let i = 1; i <= 5; i++) { await page.mouse.move(handle.x, handle.y + i * 12); await page.waitForTimeout(20); }
      const held = await panelY();
      const scrim = await page.evaluate(() => Number(getComputedStyle(document.querySelector("[data-sheet-scrim]")).opacity));
      await shot("f-held");
      check("(f) drawn down by its handle the sheet follows the finger one for one, the scrim lightening", held - y0 >= 55 && held - y0 <= 65 && scrim < 1, JSON.stringify({ y0, held, scrim }));
      /* let go there, the finger long still: it settles back */
      await page.mouse.up(); await page.waitForTimeout(600);
      const back = await panelY();
      check("(f) let go where it was held, the finger still, the sheet settles back", back === y0, JSON.stringify({ y0, back }));
      /* A flick is the finger's speed over its last tenth of a second, read off the events' own times — so it is
         played here with the times laid down in the page (a busy machine would otherwise stretch a quick
         Playwright move into a slow one): drawn 60 slowly, held still a moment, then flicked 72 more in 16ms.
         Read over the whole drag, as it first was, the pause made that a slow pull, and the sheet stayed. */
      const gesture = (steps) => page.evaluate((steps) => {
        const h = document.querySelector("[data-sheet]").previousElementSibling; const r = h.getBoundingClientRect();
        const x = r.left + r.width / 2, y = r.top + r.height / 2;
        const wait = (ms) => { const t0 = performance.now(); while (performance.now() - t0 < ms) { /* the finger's time passing */ } };
        for (const [type, dy, gap] of steps) {
          if (gap) wait(gap);
          h.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, pointerId: 7, pointerType: "touch", isPrimary: true,
                                                   clientX: x, clientY: y + dy, buttons: type === "pointermove" || type === "pointerdown" ? 1 : 0 }));
        }
      }, steps);
      const slow60 = [["pointerdown", 0], ["pointermove", 12, 16], ["pointermove", 24, 16], ["pointermove", 36, 16], ["pointermove", 48, 16], ["pointermove", 60, 16]];
      await gesture([...slow60, ["pointermove", 84, 160], ["pointermove", 108, 8], ["pointermove", 132, 8], ["pointerup", 132, 4]]);
      await page.waitForTimeout(700);
      const gone = await page.evaluate(() => Number(getComputedStyle(document.querySelector("[data-sheet-scrim]")).opacity) === 0);
      check("(f) drawn, held still a moment, then let go with a flick — 132 down, well short of a third of the sheet — it goes", gone, String(gone));
      /* a drag the phone takes back settles back, however far it had gone */
      await tap(page, '[data-tour="quick"]', 900);
      await gesture([...slow60, ["pointermove", 120, 16], ["pointermove", 180, 16], ["pointermove", 240, 16], ["pointercancel", 240, 4]]);
      await page.waitForTimeout(700);
      const kept = await page.evaluate(() => Number(getComputedStyle(document.querySelector("[data-sheet-scrim]")).opacity) === 1);
      check("(f) drawn 240 down and cancelled by the phone, the sheet settles back, still open", kept, String(kept));
      await page.mouse.click(5, 5); await page.waitForTimeout(700);
      /* a slow short pull settles back */
      await tap(page, '[data-tour="quick"]', 900);
      await page.mouse.move(handle.x, handle.y); await page.mouse.down();
      for (let i = 1; i <= 6; i++) { await page.mouse.move(handle.x, handle.y + i * 10); await page.waitForTimeout(60); }
      await page.waitForTimeout(200); await page.mouse.up(); await page.waitForTimeout(700);
      const stays = await page.evaluate(() => Number(getComputedStyle(document.querySelector("[data-sheet-scrim]")).opacity) === 1);
      check("(f) a slow short pull settles back, the sheet still open", stays, String(stays));
      await ctx.close();
    }

    /* ---------- (g) the burst: the cast gold piece with its light, Logged the monument, the count ticking on ---------- */
    {
      const { ctx, page, shot } = await boot("coach");
      await tap(page, '[data-tour="quick"]', 900); await tap(page, '[data-tour="quick-log"]', 1000);
      await page.locator("button", { hasText: "Cian" }).first().click(); await page.waitForTimeout(1000);
      const area = page.getByRole("button", { name: "Chipping", exact: true }); if (await area.count()) { await area.first().click(); await page.waitForTimeout(300); }
      await page.getByRole("button", { name: "Log it", exact: true }).click(); await page.waitForTimeout(500);
      const early = await page.evaluate(() => { const b = document.querySelector('[aria-live="polite"]'); const g = b && b.querySelector("[data-burst-glint] > span");
        return { glintAnim: g ? getComputedStyle(g).animationName : null, glintDur: g ? getComputedStyle(g).animationDuration : null, tally: b && b.querySelector("[data-burst-tally]") ? b.querySelector("[data-burst-tally]").textContent : null }; });
      await page.waitForTimeout(1300);
      const late = await page.evaluate(() => { const b = document.querySelector('[aria-live="polite"]'); if (!b) return null; const m = b.querySelector("[data-burst-medal]"), w = b.querySelector("[data-monument]");
        return { cast: !!(m && m.querySelector('[data-mark="cast"] image')), word: w && w.textContent.trim(), size: w ? parseFloat(getComputedStyle(w).fontSize) : 0, tally: b.querySelector("[data-burst-tally]").textContent.trim(),
                 medalAnim: m ? getComputedStyle(m).animationTimingFunction : null }; });
      await shot("g-burst");
      check("(g) the Logged burst's medal carries the cast gold piece, one slow light across it (castGlint, 1.1 s), and settles on the ease-out with nothing past its mark",
        !!late && late.cast && early.glintAnim === "castGlint" && early.glintDur === "1.1s" && /cubic-bezier\(0\.22, 1, 0\.36, 1\)/.test(late.medalAnim || ""), JSON.stringify({ early, late }));
      check("(g) Logged is the monument, and the day's count ticks from the one before to its own", !!late && late.word === "Logged" && late.size >= 42 && early.tally === "0" && late.tally === "1", JSON.stringify({ early, late }));
      await ctx.close();
    }
    check("no page error on the way", errors.length === 0, errors.join(" | "));
  } catch (e) { check("the run finished", false, String(e && e.stack || e).slice(0, 600)); } finally { await browser.close(); M.stopServer(server); }
  summary();
})();
