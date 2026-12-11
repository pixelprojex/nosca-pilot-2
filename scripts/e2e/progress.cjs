/* PROGRESS — a player's journey, read off the lessons, the same screen
   for the coach (the player file), the player (the profile pill) and a
   parent (the child's screen): the level over time as a line where the
   stage is a number and as the ladder where it is a name, what was
   worked on as counts, lessons a month, drills done; nothing where
   there are no lessons.
   Usage: node progress.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4380), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = {
  coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", rory: "00000000-0000-4000-8000-0000000adu19",
  parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d",
  tcoach: "00000000-0000-4000-8000-00000000c0ad", aoife: "00000000-0000-4000-8000-0000000adu18",
};
const FAM = "00000000-0000-4000-8000-00000000fa01";
/* Cian's eight lessons: the handicap coming down, four areas */
const CIAN = [
  ["2026-05-10", "HI 20.1", "Short game"], ["2026-06-02", "HI 19.6", "Putting"], ["2026-06-20", "HI 19.0", "Short game · Driving"], ["2026-07-11", "HI 18.4", "Short game"],
  ["2026-08-01", "HI 17.8", "Full swing"], ["2026-08-22", "HI 17.1", "Putting"], ["2026-09-12", "HI 16.9", "Short game"], ["2026-09-26", "HI 16.4", "Driving"],
];
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, p) => { M.addUser(db, { id: IDS[key], email }); M.addProfile(db, { id: IDS[key], ...p }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("rory", "rory@t.ie", { role: "player", name: "Rory Dunne", type: "adult", coachId: IDS.coach, dob: "1988-02-02" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  person("tcoach", "tcoach@t.ie", { role: "coach", name: "Tadhg Nolan", sport: "tennis", inviteCode: "TN7X2M" });
  person("aoife", "aoife@t.ie", { role: "player", name: "Aoife Brennan", sport: "tennis", type: "adult", coachId: IDS.tcoach, dob: "1995-05-05" });
  CIAN.forEach(([date, hi, focus]) => M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date, focus, subs: [hi], notes: `${focus} notes.`, unread: false }));
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Gate drill", done: true });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Ladder drill", done: true });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Towel drill", done: false });
  db.tips.push({ id: "00000000-0000-4000-8000-00000000t1p1", coach_id: IDS.coach, player_id: IDS.adult, title: "Trust the shallow", body: null, created_at: "2026-09-12T11:00:00Z" });
  /* the coach's registers for Cian: there, there, missed, there */
  [["2026-08-15", "in"], ["2026-08-29", "in"], ["2026-09-12", "out"], ["2026-09-26", "in"]].forEach(([date, state], i) => {
    const sid = `5e000000-0000-4000-8000-0000000000a${i}`;
    db.sessions.push({ id: sid, coach_id: IDS.coach, label: "Cian Murphy", session_date: date, created_at: `${date}T10:00:00Z` });
    db.marks.push({ id: `6e000000-0000-4000-8000-0000000000a${i}`, session_id: sid, player_id: IDS.adult, state });
  });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.junior, date: "2026-09-05", focus: "Chipping", subs: ["Passport · Learn"], unread: false });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.junior, date: "2026-09-19", focus: "Putting", subs: ["Passport · Learn"], unread: false });
  M.addLesson(db, { coachId: IDS.tcoach, playerId: IDS.aoife, date: "2026-07-05", focus: "Serve", subs: ["Red ball · U8"], unread: false });
  M.addLesson(db, { coachId: IDS.tcoach, playerId: IDS.aoife, date: "2026-08-09", focus: "Return", subs: ["Orange ball · U9"], unread: false });
  M.addLesson(db, { coachId: IDS.tcoach, playerId: IDS.aoife, date: "2026-09-13", focus: "Serve", subs: ["Orange ball · U9"], unread: false });
  return db;
}
/* the months of the last six that carry one of Cian's lessons, by today's date */
function monthsWithLessons() {
  const now = new Date(); const set = new Set();
  for (let i = 0; i < 6; i++) { const d = new Date(now.getFullYear(), now.getMonth() - i, 1); if (CIAN.some(([iso]) => Number(iso.slice(0, 4)) === d.getFullYear() && Number(iso.slice(5, 7)) - 1 === d.getMonth())) set.add(`${d.getFullYear()}-${d.getMonth()}`); }
  return set.size;
}

/* THE FILE IS THE APP'S WHITE PAGE (11 December, the design audit): its colours only the app's neutral ink and greys,
   no capitals spaced out, and the name a word in its prose — it was a cream page with warm greys and spaced capitals */
const NEUTRAL_INK = ["#FFFFFF", "#1C1C1E", "#5F5F65", "#6E6E73", "#EBEBF0"];
const fileLook = (h) => {
  const cols = [...new Set((h.match(/#[0-9A-Fa-f]{6}\b/g) || []).map((c) => c.toUpperCase()))];
  return { white: /body\{[^}]*background:#FFFFFF/.test(h), other: cols.filter((c) => !NEUTRAL_INK.includes(c)),
           shout: /text-transform|letter-spacing:\s*(0?\.\d*[1-9]|[1-9])|rgba\(/i.test(h), name: /Saved from Nosca/.test(h) && !/NOSCA/.test(h) };
};
const plainPage = (lk) => lk.white && lk.other.length === 0 && !lk.shout && lk.name;
const { check, results, summary } = M.checker("progress");

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const errors = [];
  const boot = async (role) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;

  try {
    /* ---------- the coach, from the player file ---------- */
    {
      const { ctx, page, text, shot } = await boot("coach");
      await tap(page, '[aria-label="Roster"]', 700);
      await page.locator("button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
      check("(a) the player file carries a Progress row", (await page.locator('[data-tour="player-progress"]').count()) === 1);
      await tap(page, '[data-tour="player-progress"]', 1000);
      const t1 = await text();
      check("(b) Progress is titled with the player, counts the lessons and reads the level now and the level then", /Cian Murphy/.test(t1) && /8 lessons/.test(t1) && /HI 16\.4/.test(t1) && /from HI 20\.1/.test(t1), t1.slice(0, 200));
      check("(c) the level is a line with a point per reading", (await page.locator('[data-progress="level"] svg circle').count()) === 8, String(await page.locator('[data-progress="level"] svg circle').count()));
      const areas = await page.locator('[data-progress="areas"] > div > div').allInnerTexts();
      check("(d) Worked on counts the areas the log joined, most first", areas.length === 4 && /^Short game\s*4/.test(M.norm(areas[0])), JSON.stringify(areas.map(M.norm)));
      const rects = await page.locator('[data-progress="months"] svg rect').count();
      check("(e) Lessons a month draws a bar for each of the last six months with a lesson", rects === monthsWithLessons(), `${rects} vs ${monthsWithLessons()}`);
      /* (e2) the chart's words at the size they are drawn on the glass, not the
         size they are written: a 320-wide viewBox stretched to its box drew the
         month initials and the counts at 11.5 at 390 and 9 at 320 — under the
         12px floor, where type-floor.cjs reads only the written 12 */
      const drawn = () => page.evaluate(() => [...document.querySelectorAll('[data-progress="months"] svg text')]
        .map((el) => Math.round(el.getScreenCTM().a * parseFloat(getComputedStyle(el).fontSize) * 10) / 10));
      const at390 = await drawn();
      await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(500);
      const at320 = await drawn();
      await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(500);
      check("(e2) the months' initials and counts are drawn at 12px or more at 390 and at 320", at390.length >= 6 && at320.length >= 6 && [...at390, ...at320].every((x) => x >= 12), JSON.stringify({ at390, at320 }));
      check("(f) Drills reads done of set", /2 of 3 done/.test(t1), "");
      const marks = page.locator('[data-progress="attendance"] [data-mark]');
      await page.locator('[data-progress="attendance"]').scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(400); await shot("01b-coach-attendance");
      check("(f0) Attendance reads the registers: 3 of 4 lessons, a mark per register with the missed one apart, and the missed day named", /3 of 4 lessons/.test(t1) && /75%/.test(t1) && (await marks.count()) === 4 && (await page.locator('[data-progress="attendance"] [data-mark="out"]').count()) === 1 && /Missed · Sat 12 Sep/.test(t1), t1.slice(0, 300));
      await shot("01-coach-progress");
      /* the whole journey as one page */
      check("(f2) Progress ends on Share a report", (await page.locator('[data-tour="progress-report"]').count()) === 1);
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.locator('[data-tour="progress-report"]').click()]);
      const html = dl ? fs.readFileSync(await dl.path(), "utf8") : "";
      check("(f3) the report is one .html page naming the player and the coach", !!dl && /^nosca-report-cian-murphy-\d{4}-\d\d-\d\d\.html$/.test(dl.suggestedFilename()) && html.includes("Cian Murphy") && html.includes("Niamh Byrne"), dl ? dl.suggestedFilename() : "no download");
      check("(f4) …and carries the level then and now, the lessons, the areas, the drills, the tip and every lesson", /HI 16\.4/.test(html) && /from HI 20\.1/.test(html) && /8 lessons/.test(html) && /Short game — 4/.test(html) && /2 of 3 done/.test(html) && /3 of 4 lessons · missed Sat 12 Sep/.test(html) && html.includes("Gate drill") && html.includes("Trust the shallow") && html.includes("Every lesson") && html.includes("Driving notes."), html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").slice(0, 300));
      check("(f4b) …on the app's white page: the neutral ink and greys alone, its labels in sentence case, Nosca a word in its prose", plainPage(fileLook(html)), JSON.stringify(fileLook(html)));
      await tap(page, '[aria-label="Back"]', 900);
      check("(g) Back lands on the player file", /Cian Murphy/.test(await text()) && (await page.locator('[data-tour="player-progress"]').count()) === 1);
      /* (g2) 24 November: the level under the name is the door to Progress as well, 44 to a finger —
         since 28 November the level's chip: the lead's pale, the level and its chevron in the lead (golf's fairway) */
      const level = page.locator('[data-tour="player-level"]');
      const lv = (await level.count()) ? await level.first().evaluate((b) => ({ text: b.textContent.trim(), color: getComputedStyle(b).color, glyphs: [...b.querySelectorAll("svg")].map((s) => String(s.getAttribute("class") || "")),
        under: (() => { const h = document.querySelector('[data-scroll="screen"] h1'); return !!h && b.getBoundingClientRect().top >= h.getBoundingClientRect().bottom; })() })) : null;
      const fit = await M.fingerFit(page, '[data-tour="player-level"]');
      await shot("01c-coach-file-level");
      check("(g2) the level under the name — HI 16.4 — is a door: the level's chip in the lead, a chevron after it, under the name", !!lv && lv.text === "HI 16.4" && lv.color === "rgb(40, 89, 55)" && lv.glyphs.length === 1 && /chevron-right/.test(lv.glyphs[0]) && lv.under, JSON.stringify(lv));
      check("(g3) …answering a finger 44 tall", !!fit && fit.missed.length === 0, JSON.stringify(fit));
      await level.first().click(); await page.waitForTimeout(1000);
      const t1b = await text();
      check("(g4) …which opens the same Progress the row does", /Cian Murphy/.test(t1b) && /8 lessons/.test(t1b) && /HI 16\.4/.test(t1b) && (await page.locator('[data-progress="level"] svg circle').count()) === 8, t1b.slice(0, 160));
      await tap(page, '[aria-label="Back"]', 900);
      check("(g5) …and Back lands on the file again, the four keys and the last lessons as they were", (await page.locator('[data-tour="player-level"]').count()) === 1 && (await page.locator('[data-tour="player-actions"] button').count()) === 4 && (await page.locator('[data-tour="player-lessons"] > :not([data-tour="player-all-lessons"])').count()) === 5, "");  /* All lessons is the list's last row since the render */
      /* a player with no lesson has no level, so no door */
      await tap(page, '[aria-label="Back"]', 900);
      await page.locator("button", { hasText: "Rory Dunne" }).first().click(); await page.waitForTimeout(900);
      check("(g6) a player with no level carries no level door", /Rory Dunne/.test(await text()) && (await page.locator('[data-tour="player-level"]').count()) === 0, (await text()).slice(0, 120));
      /* at 320 the door is whole */
      await tap(page, '[aria-label="Back"]', 900);
      await page.setViewportSize({ width: 320, height: 640 }); await page.waitForTimeout(400);
      await page.locator("button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
      /* the words' own box, not the button's: its reach overhangs it on purpose and paints nothing */
      const lv320 = await level.first().evaluate((b) => { const tx = b.querySelector("span:not([aria-hidden])"), r = b.getBoundingClientRect();
        return { text: b.textContent.trim(), right: Math.round(r.right), textCut: tx ? tx.scrollWidth > tx.clientWidth + 1 : true }; }).catch(() => null);
      await shot("01d-coach-file-level-320");
      check("(g7) at 320 the level door is whole, inside the page's gutter", !!lv320 && lv320.text === "HI 16.4" && !lv320.textCut && lv320.right <= 320 - 16, JSON.stringify(lv320));
      await page.setViewportSize({ width: 390, height: 844 }); await page.waitForTimeout(300);
      await ctx.close();
    }
    /* ---------- the player, from the profile pill ---------- */
    {
      const { ctx, page, text, shot } = await boot("adult");
      await tap(page, '[aria-label="Your profile"]', 900);
      check("(h) the profile pill carries Progress", (await page.locator('[data-tour="sheet-progress"]').count()) === 1);
      await tap(page, '[data-tour="sheet-progress"]', 1000);
      const t2 = await text();
      check("(i) the player reads the same journey the coach does", /Progress/.test(t2) && /8 lessons/.test(t2) && /HI 16\.4/.test(t2) && /2 of 3 done/.test(t2) && (await page.locator('[data-progress="level"] svg circle').count()) === 8, t2.slice(0, 200));
      check("(i0) …their attendance included, the same four marks", /3 of 4 lessons/.test(t2) && (await page.locator('[data-progress="attendance"] [data-mark]').count()) === 4 && /Missed · Sat 12 Sep/.test(t2), t2.slice(0, 300));
      await shot("02-player-progress");
      const [dl2] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.locator('[data-tour="progress-report"]').click()]);
      const html2 = dl2 ? fs.readFileSync(await dl2.path(), "utf8") : "";
      check("(i2) the player's own report is the same page, under their name, naming their coach", !!dl2 && html2.includes("Cian Murphy") && html2.includes("Niamh Byrne") && /HI 16\.4/.test(html2) && html2.includes("Trust the shallow"), dl2 ? dl2.suggestedFilename() : "no download");
      await ctx.close();
    }
    /* ---------- a player with nothing yet ---------- */
    {
      const { ctx, page, text } = await boot("rory");
      await tap(page, '[aria-label="Your profile"]', 900); await tap(page, '[data-tour="sheet-progress"]', 1000);
      const t3 = await text();
      check("(j) with no lessons the screen says so and draws nothing", /No lessons yet/.test(t3) && (await page.locator('[data-progress]').count()) === 0, t3.slice(0, 120));
      await ctx.close();
    }
    /* ---------- a parent, the child's journey ---------- */
    {
      const { ctx, page, text, shot } = await boot("parent");
      await tap(page, '[aria-label="Family"]', 900);
      await page.locator("button", { hasText: "Saoirse" }).first().click(); await page.waitForTimeout(900);
      check("(k) the child's screen carries Progress", (await page.locator('[data-tour="kid-progress"]').count()) === 1, (await text()).slice(0, 160));
      await tap(page, '[data-tour="kid-progress"]', 1000);
      const t4 = await text();
      check("(l) the parent reads the child's journey under the child's name", /Saoirse Kelly/.test(t4) && /2 lessons/.test(t4) && /Chipping/.test(t4) && /Putting/.test(t4) && /Passport · Learn/.test(t4), t4.slice(0, 200));
      check("(l0) with no register taken for the child there is no Attendance section", (await page.locator('[data-progress="attendance"]').count()) === 0 && !/Attendance/.test(t4), "");
      await shot("03-parent-child-progress");
      const [dl3] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.locator('[data-tour="progress-report"]').click()]);
      const html3 = dl3 ? fs.readFileSync(await dl3.path(), "utf8") : "";
      check("(l2) a parent's report is the child's, under the child's name, naming the child's coach", !!dl3 && /^nosca-report-saoirse-kelly-/.test(dl3.suggestedFilename()) && html3.includes("Saoirse Kelly") && html3.includes("Niamh Byrne") && html3.includes("Passport · Learn") && /2 lessons/.test(html3), dl3 ? dl3.suggestedFilename() : "no download");
      await ctx.close();
    }
    /* ---------- tennis: the ladder, not a line ---------- */
    {
      const { ctx, page, text, shot } = await boot("aoife");
      await tap(page, '[aria-label="Your profile"]', 900); await tap(page, '[data-tour="sheet-progress"]', 1000);
      const t5 = await text();
      const ticks = await page.locator('[data-progress="ladder"] svg').count();
      check("(m) a named stage is the ladder: the steps reached ticked, the current one with its date, no line", (await page.locator('[data-progress="level"]').count()) === 0 && (await page.locator('[data-progress="ladder"]').count()) === 1 && ticks === 2 && /Orange ball · U9\s*since Sun 9 Aug/.test(t5) && /Green ball/.test(t5), `${ticks} ticks · ${t5.slice(0, 200)}`);
      /* a step not yet reached is an empty ring, so its ring is all that says where it is: LINE_STRONG, 3.3:1 (on the hairline it was 1.2:1) */
      const rings = await page.locator('[data-progress="ladder"] span').evaluateAll((els) => els.filter((el) => el.getBoundingClientRect().width === 20 && !el.querySelector("svg")).map((el) => `${el.style.borderTopWidth} ${getComputedStyle(el).borderTopColor}`));   /* the written width: at a device pixel ratio of 1 the computed 1.5 snaps to 1 */
      check("(m3) the ladder's steps not yet reached are rings of the strong line, 1.5px", rings.length >= 1 && rings.every((x) => x === "1.5px rgb(142, 142, 147)"), JSON.stringify(rings));
      await shot("04-tennis-ladder");
      await ctx.close();
    }
    /* ---------- the feed's header on a home with a longer first name ---------- */
    {
      const { ctx, page, shot } = await boot("junior");
      const g = await page.evaluate(() => {
        const a = document.querySelector('[data-tour="log-view"]'), b = document.querySelector('[data-tour="feed-header"]');
        if (!a || !b) return null; const ra = a.getBoundingClientRect(), rb = b.getBoundingClientRect();
        return { switchWidth: ra.width, gap: rb.left - ra.right, pillRight: rb.right, top: Math.abs(ra.top + ra.height / 2 - (rb.top + rb.height / 2)) };
      });
      check("(m2) the feed's List · Feed switch gives way to the header pill: one row, a gap between them, nothing off the right", !!g && g.gap >= 8 && g.switchWidth >= 100 && g.pillRight <= 390 && g.top < 4   /* 100: the header's two keys since 28 November, the night */, JSON.stringify(g));
      await shot("05-junior-feed-header");
      await ctx.close();
    }
    check("(n) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 500));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
