/* POLISH SHOTS. One screenshot of every screen named in the final
   pass, as the role that uses it, against the mocked database — so the
   pass is made on what is actually rendered rather than on memory.
   Usage: node polish-shots.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4212), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";
const today = new Date(); const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const ago = (n) => { const d = new Date(today); d.setDate(d.getDate() - n); return ymd(d); };
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", club: "Hollow Lane GC" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  const l1 = M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(1), focus: "Short game", subs: ["Chipping", "Distance control"], notes: "Cleaner contact from the fringe. Two clips of the low runner.", unread: true });
  M.addMedia(db, { lessonId: l1.id, kind: "video", path: `${IDS.coach}/${l1.id}/clip-1.mp4` }); M.addMedia(db, { lessonId: l1.id, kind: "photo", path: `${IDS.coach}/${l1.id}/photo-1.jpg` });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(8), focus: "Putting", notes: "Pace on the long ones first." });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.junior, date: ago(3), focus: "Driving", notes: "Tempo over speed." });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.adult, title: "Gate drill" });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.junior, title: "Ladder drill" });
  db.tips.push({ id: M.uuid(), coach_id: IDS.coach, player_id: IDS.adult, title: "Trust the shallow", body: null, created_at: `${ago(2)}T10:00:00Z` });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf(["9:00 am", "10:00 am", "11:00 am", "4:00 pm", "5:00 pm"], [0, 1, 2, 3, 4, 5]), groups: [{ id: "g1", name: "Saturday clinic", members: ["Cian Murphy", "Saoirse Kelly"], memberIds: [IDS.adult, IDS.junior], day: 5, time: "10:00 am", weeks: 6, sport: "golf" }] });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: ymd(today), time: "4:00 pm", status: "confirmed" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.junior, date: ago(-2), time: "10:00 am", status: "confirmed" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: ago(-3), time: "9:00 am", status: "requested" });
  /* explicit times: the junior's thread is the newest, and carries a run
     of the coach's (two lines, one time) before the parent's line */
  const at = (hm) => new Date(`${ymd(today)}T${hm}:00`).toISOString();
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.adult, senderId: IDS.adult, body: "Grand, see you at four.", createdAt: at("07:40") });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.junior, senderId: IDS.coach, body: "Saoirse hit the ball beautifully today.", createdAt: at("07:50") });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.junior, senderId: IDS.coach, body: "Her grip is much better.", createdAt: at("07:51") });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.junior, senderId: IDS.parent, body: "Thanks Niamh — can she come Friday instead?", createdAt: at("07:55") });
  /* the bell: two from today, one older and read */
  M.addNotification(db, { userId: IDS.coach, kind: "booking", title: "Cian Murphy asked for Friday 9:00 am", body: null, data: { screen: "calendar" } });
  M.addNotification(db, { userId: IDS.coach, kind: "message", title: "Orla Kelly replied for Saoirse", body: "Thanks Niamh — can she come Friday instead?", data: { screen: "messages" } });
  M.addNotification(db, { userId: IDS.coach, kind: "request", title: "Eoin Walsh asked to join you", body: null, data: { screen: "requests" }, readAt: `${ago(2)}T09:00:00Z`, createdAt: `${ago(2)}T08:30:00Z` });
  return db;
}

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const boot = async (role) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
    const page = await ctx.newPage();
    /* eight in the morning, so the 4:00 pm lesson is still ahead and its
       peek and register are what the shots show, whenever this runs */
    await page.clock.setFixedTime(new Date(`${ymd(today)}T08:00:00`)); await M.attach(page, db);
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) });
    const tap = async (sel, ms = 800) => { const el = page.locator(sel).first(); if (await el.count()) { await el.dispatchEvent("click"); await page.waitForTimeout(ms); return true; } return false; };
    const text = async (t, ms = 800) => { const el = page.getByText(t, { exact: false }).first(); if (await el.count()) { await el.click({ force: true }); await page.waitForTimeout(ms); return true; } return false; };
    return { ctx, page, shot, tap, text };
  };
  const notes = [];
  try {
    { const { ctx, page, shot, tap, text } = await boot("coach");
      await shot("c1-today");
      await tap('[aria-label="Diary"]'); await shot("c2-diary");
      /* the hours prompt only shows while a coach has set none, so this
         account reaches its hours the way it would every other day */
      await tap('[data-tour="cal-recurring"]', 700); await shot("c3-recurring"); await tap('[aria-label="Back"]', 700);
      await tap('[aria-label="Roster"]'); await shot("c4-roster");
      await tap('[data-tour="roster-row"]'); await shot("c5-player-file");
      await text("Set tip", 700) || await tap('[data-tour="player-actions"] button:nth-child(2)', 700); await shot("c6-tip-sheet");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Your profile"]'); await shot("c7-you");
      await tap('[data-holds~="settings-library"]', 800);
      await page.getByRole("button", { name: /^Drills/ }).first().click(); await page.waitForTimeout(800); await shot("c8-drill-library");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[data-tour="quick"]', 900); await shot("c9-plus");
      await tap('[data-tour="quick-log"]', 900); await shot("c9-log-who");
      await text("Cian", 500); await shot("c10-log");
      await text("Chipping", 400); await shot("c11-log-worked-on");
      await tap('[data-tour="wiz-drills"]', 500); await shot("c12-log-drills");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Roster"]'); await tap('[data-tour="roster-row"]'); await tap('[data-tour="player-lessons"] button', 900); await shot("c13-lesson-view-coach");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Diary"]'); await tap('[data-tour="agenda-book"], [data-tour="cal-open"]', 700); await shot("c14-book-sheet");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      /* Settings is a first page of categories (28 November): the first page, then Coaching's own */
      await tap('[aria-label="Your profile"]'); await shot("c15-settings");
      await tap('[data-category="coaching"]'); await shot("c16-settings-coaching");
      await text("Setup", 800); await shot("c17-setup-1");
      await page.getByRole("button", { name: "Continue" }).click().catch(() => {}); await page.waitForTimeout(600); await shot("c18-setup-2");
      await page.getByRole("button", { name: "Continue" }).click().catch(() => {}); await page.waitForTimeout(600); await shot("c19-setup-3");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Alerts"]', 900); await shot("c22-alerts");
      /* a lesson saved onto the phone, and the Downloads screen */
      await tap('[aria-label="Roster"]'); await tap('[data-tour="roster-row"]');
      await page.getByRole("button", { name: /^Download Short game/ }).first().click().catch(() => {});
      await page.waitForSelector('button[aria-label="Downloaded Short game"]', { timeout: 15000 }).catch(() => {});
      await shot("c23-player-file-downloaded");
      await tap('[aria-label="Today"]'); await tap('[data-tour="saved"]', 900);
      await page.locator('[data-tour="saved-kind"] button[aria-label="Downloads"]').click().catch(() => {}); await page.waitForTimeout(700); await shot("c24-saved-downloads");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Chat"]'); await shot("c20-chat-list");
      await page.locator("button", { hasText: "Saoirse Kelly" }).first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(900); await shot("c21-thread-junior");
      /* Chat's picker with its group row, and the group's own page */
      await tap('[aria-label="Chat"]'); await tap('[data-tour="chat-new"]', 900); await shot("c25-chat-picker");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Roster"]'); await page.locator('[data-tour="roster-tab"] button', { hasText: "Groups" }).first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(600);
      await tap('[data-tour="roster-group"]', 900); await shot("c26-group-page");
      /* the lesson's peek and its register, in the app's boxes */
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await page.locator("button", { hasText: "Cian Murphy" }).first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(900); await shot("c27-peek");
      await tap('[data-tour="peek-register"]', 900); await shot("c28-register");
      await ctx.close(); }
    { const { ctx, page, shot, tap } = await boot("adult");
      await shot("a1-home");
      await tap('[aria-label="Home"], [aria-label="Lessons"]'); await shot("a2-lessons");
      await tap('[data-tour="feed-open"], [data-tour="log-row"], [data-tour="lesson-row"]', 900); await shot("a3-lesson-view");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Diary"]'); await shot("a4-diary");
      await tap('[data-tour="agenda-book"]', 700); await shot("a5-request-sheet");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Drills"]'); await shot("a6-drills");
      await ctx.close(); }
    { const { ctx, page, shot, tap } = await boot("parent");
      await shot("p1-family"); await tap('[aria-label="Home"], [aria-label="Lessons"]'); await shot("p2-lessons"); await tap('[aria-label="Diary"]'); await shot("p3-diary");
      await tap('[data-tour="agenda-book"]', 700); await shot("p4-request-for-child");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Chat"]'); await shot("p5-chat-list");
      await page.locator('[data-tour="chat-row"]').first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(900); await shot("p6-thread-for-child");
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap('[aria-label="Family"]'); await page.locator("button", { hasText: "Saoirse" }).first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(900); await shot("p7-family-kid");
      await ctx.close(); }
    { const { ctx, page, shot, tap } = await boot("junior");
      await shot("j1-home"); await tap('[aria-label="Family"]'); await shot("j2-family");
      await ctx.close(); }
    /* THE IMPORT (docs/import/SPEC.md): Start, the switch's sheet, Found, Review in List and Feed, and A day —
       its own database, the player's id a real uuid as the function's validator wants one */
    { const FX = require("./fixtures/make-chat-zip.cjs"); const CH = path.join(outDir, "chats"); FX.write(CH);
      const idb = M.emptyDb(); const C = "c0000000-0000-4000-8000-00000000c0ac", P = "a0000000-0000-4000-8000-0000000ad017";
      M.addUser(idb, { id: C, email: "coach@t.ie" }); M.addProfile(idb, { id: C, role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
      M.addUser(idb, { id: P, email: "cian@t.ie" }); M.addProfile(idb, { id: P, role: "player", name: "Cian Murphy", type: "adult", coachId: C, dob: "1991-04-04" });
      M.setPrefs(idb, C, { setup_done: true }); idb.importReady = true;
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page = await ctx.newPage(); await M.attach(page, idb);
      await M.injectSession(page, M.session(Object.values(idb.users).find((x) => x.id === C), idb));
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      const shot = (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) });
      const tap = async (sel, ms = 800) => { const el = page.locator(sel).first(); if (await el.count()) { await el.dispatchEvent("click"); await page.waitForTimeout(ms); return true; } return false; };
      await tap('[data-tour="profile-pill"]', 900); await tap('[data-holds~="settings-import"]', 900); await tap('[data-tour="settings-import"]', 1200); await shot("i1-import-start");
      /* the opening page, scrolled: the safeguards and WhatsApp's steps under the key held at the foot, then its end */
      const scrollTo = async (f) => { await page.evaluate((k) => { const s = document.querySelector('[data-scroll="screen"]'); s.scrollTo(0, k * s.scrollHeight); }, f); await page.waitForTimeout(500); };
      await scrollTo(0.36); await shot("i1b-import-start-safe");
      await scrollTo(1); await shot("i1c-import-start-end");
      await scrollTo(0);
      await page.locator('[data-tour="import-players"] button').last().click().catch(() => {}); await page.waitForTimeout(700); await shot("i2-import-allow");
      await tap('[data-tour="import-allow-no"]', 600);
      await page.setInputFiles('[data-tour="import-file"]', path.join(CH, "chat-iphone.zip")); await page.waitForTimeout(2500); await shot("i3-import-found");
      await page.locator('[data-label="Cian M"]').click().catch(() => {}); await page.waitForTimeout(500); await tap('[data-import-role="player"]', 500);
      await tap('[data-tour="import-for"]', 500); await tap(`[data-person="${P}"]`, 500);
      await page.locator('[data-tour="import-sort"]').click().catch(() => {});
      for (let i = 0; i < 80; i++) { const st = await page.locator('[data-tour="import-progress"]').getAttribute("data-status").catch(() => null); if (st !== "running") break; await page.waitForTimeout(400); }
      await page.waitForTimeout(800); await shot("i4-import-review");
      await page.locator('[data-tour="import-view"] button', { hasText: "Feed" }).click().catch(() => {}); await page.waitForTimeout(1500); await shot("i5-import-review-feed");
      await page.locator('[data-tour="import-feed"] [aria-label="Back"]').first().click().catch(() => {}); await page.waitForTimeout(800);
      await page.locator('[data-tour="import-row"][data-day="2025-06-14"] button').first().click().catch(() => {}); await page.waitForTimeout(1000); await shot("i6-import-day");
      await ctx.close();
      /* the opening page on the narrowest phone, as the player sees it */
      const ctx2 = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page2 = await ctx2.newPage(); await M.attach(page2, idb);
      await M.injectSession(page2, M.session(Object.values(idb.users).find((x) => x.id === P), idb));
      await page2.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page2);
      const tap2 = async (sel, ms = 800) => { const el = page2.locator(sel).first(); if (await el.count()) { await el.dispatchEvent("click"); await page2.waitForTimeout(ms); } };
      M.setPrefs(idb, C, { setup_done: true, player_imports: true });
      await page2.reload({ waitUntil: "networkidle" }); await M.settle(page2);
      await tap2('[data-tour="profile-pill"]', 900); await tap2('[data-tour="sheet-settings"]', 900); await tap2('[data-holds~="settings-import"]', 900); await tap2('[data-tour="settings-import"]', 1200);
      await page2.screenshot({ path: path.join(outDir, "i7-import-start-player-320.png") });
      await ctx2.close(); }
  } catch (e) { notes.push(`ABORTED: ${String(e).slice(0, 220)}`); } finally { await browser.close(); M.stopServer(server); }
  console.log("polish shots written to", outDir, notes.join(" "));
})();
