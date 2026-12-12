/* A COACH IN EACH SPORT, AND A QUICK SWAP (11 December). The founder, 29 November: "players can be players in more
   than one sport … they also must be able to quickly swap between sports/coaches"; and again today, of a sheet with
   no way to add a second coach. A player had one coach. Now player_coaches holds every coach a player has, and the
   app works with one at a time: the coach in use, swapped from the profile pill's sheet.

   Cian plays golf with Niamh and tennis with Sinéad.
   (a)  the sheet: Your coaches, a switch Golf · Tennis with Golf in use, the coach in use's card, and a line for the
        message waiting with Sinéad
   (b)  what he reads is the coach in use's: Niamh's lesson and drill, not Sinéad's, and the app in golf's colours
   (c)  the swap: Tennis in use at once — the colours, the card, the lessons, the drills — and kept on the phone
   (d)  the Diary offers the coach in use's hours, and a request goes to them
   (e)  the thread is the coach in use's, and a line goes to them
   (f)  a notice about the other coach's lesson swaps to them and opens it
   (g)  the coach's side: Sinéad has him on her roster, and logs a lesson for him
   (h)  leaving the coach in use from their profile keeps the other: one coach again, no switch, golf's colours
   (i)  a project whose SQL has not been re-run: one coach, no switch, nothing asks the table twice
   (j)  at 320 the switch's words are whole and nothing on the sheet is cut
   (k)  the console is clean
   Usage: node multi-coach.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4337), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = {
  coach: "00000000-0000-4000-8000-00000000c0ac",
  coach2: "00000000-0000-4000-8000-00000000c0a2",
  player: "00000000-0000-4000-8000-0000000000a1",
};
const ago = (n) => M.ymd(new Date(Date.now() - n * 864e5));
function freshDb({ oneCoach = false } = {}) {
  const db = M.emptyDb(); db.oneCoach = oneCoach;
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", club: "Heronsford" });
  person("coach2", "coach2@t.ie", { role: "coach", name: "Sinéad Walsh", sport: "tennis", inviteCode: "ABC234", club: "Fernbank" });
  person("player", "player@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  M.addLink(db, { playerId: IDS.player, coachId: IDS.coach2 });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-0000000000b1", coachId: IDS.coach, playerId: IDS.player, date: ago(3), focus: "Putting", unread: false });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-0000000000b2", coachId: IDS.coach2, playerId: IDS.player, date: ago(5), focus: "Serve", unread: false });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.player, title: "Gate drill" });
  M.addDrill(db, { coachId: IDS.coach2, playerId: IDS.player, title: "Toss drill" });
  M.addMessage(db, { coachId: IDS.coach2, playerId: IDS.player, senderId: IDS.coach2, body: "Bring your racket on Friday", createdAt: `${ago(1)}T10:00:00Z` });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf(["9:00 am"], [0, 1, 2, 3, 4, 5, 6]) });
  M.setPrefs(db, IDS.coach2, { availability: M.weekOf(["4:00 pm"], [0, 1, 2, 3, 4, 5, 6]) });
  return db;
}

const { check, results, summary } = M.checker("multi-coach");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (db, who, { width = 390, height = 844, ctx: given = null } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[who]);
    const ctx = given || await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${who}: ${String(e.message || e)}`));
    page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !IGNORED.test(m.text())) errors.push(`${who} console ${m.type()}: ${m.text()}`); });
    await page.clock.setFixedTime(new Date(`${M.ymd(new Date())}T08:00:00`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx, page, shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const { tap } = M;
  const sheetText = async (page) => M.norm(await page.locator("[data-sheet]").first().innerText().catch(() => ""));
  const closeSheet = async (page) => { await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 } }).catch(() => {}); await page.waitForTimeout(700); };
  const sport = (page) => page.evaluate(() => (document.querySelector("[data-app-sport]") || {}).getAttribute ? document.querySelector("[data-app-sport]").getAttribute("data-app-sport") : null);
  const swapTo = async (page, word) => { await page.locator('[data-tour="sheet-coaches"] button', { hasText: word }).first().click(); await page.waitForTimeout(1200); };
  const pressed = (page) => page.evaluate(() => [...document.querySelectorAll('[data-tour="sheet-coaches"] button[aria-pressed="true"]')].map((b) => b.innerText.trim()));
  /* the List view of a player's lessons: what was worked on, row by row */
  const lessonWords = async (page) => {
    await tap(page, '[aria-label="Home"]', 900);
    const list = page.locator("button", { hasText: /^List$/ }).first();
    if (await list.count()) { await list.click(); await page.waitForTimeout(900); }
    return M.norm(await M.rootText(page));
  };

  try {
    /* ---------- (a)–(f), (h) the player ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "player");
      await tap(page, '[data-tour="profile-pill"]', 900);
      const t0 = await sheetText(page); await shot("a-sheet-golf");
      check("(a) the sheet carries Your coaches and a switch Golf · Tennis, Golf in use, over the coach in use's card",
        /Your coaches/.test(t0) && JSON.stringify(await pressed(page)) === '["Golf"]' && /Tennis/.test(t0) && /Niamh Byrne/.test(t0) && !/Sinéad Walsh Tennis/.test(t0.replace("A message from Sinéad Walsh", "")), t0.slice(0, 260));
      check("(a) a line says what waits with the other coach", /A message from Sinéad Walsh/.test(t0), t0.slice(0, 260));
      await closeSheet(page);
      const golfWords = await lessonWords(page); await shot("b-lessons-golf");
      check("(b) the lessons are the coach in use's: Niamh's Putting, never Sinéad's Serve", /Putting/.test(golfWords) && !/\bServe\b/.test(golfWords), golfWords.slice(0, 200));
      check("(b) the app is in golf's colours", (await sport(page)) === "golf", await sport(page));
      await tap(page, '[aria-label="Drills"]', 900);
      const d0 = M.norm(await M.rootText(page));
      check("(b) the drills are the coach in use's", /Gate drill/.test(d0) && !/Toss drill/.test(d0), d0.slice(0, 200));

      /* (c) the swap */
      await tap(page, '[data-tour="profile-pill"]', 900);
      await swapTo(page, "Tennis");
      const t1 = await sheetText(page); await shot("c-sheet-tennis");
      check("(c) a tap on Tennis is Sinéad in use at once: the switch, the card and the colours", JSON.stringify(await pressed(page)) === '["Tennis"]' && /Sinéad Walsh/.test(t1) && (await sport(page)) === "tennis",
        JSON.stringify({ pressed: await pressed(page), sport: await sport(page), t1: t1.slice(0, 200) }));
      check("(c) the line about the waiting message goes once its coach is in use", !/A message from/.test(t1), t1.slice(0, 200));
      await closeSheet(page);
      const tennisWords = await lessonWords(page); await shot("c-lessons-tennis");
      check("(c) the lessons are Sinéad's now: Serve, not Putting", /\bServe\b/.test(tennisWords) && !/Putting/.test(tennisWords), tennisWords.slice(0, 200));
      await tap(page, '[aria-label="Drills"]', 900);
      const d1 = M.norm(await M.rootText(page));
      check("(c) and so are the drills", /Toss drill/.test(d1) && !/Gate drill/.test(d1), d1.slice(0, 200));
      await page.reload({ waitUntil: "networkidle" }); await M.settle(page);
      check("(c) the coach in use is kept on the phone: a reload opens on tennis", (await sport(page)) === "tennis", await sport(page));

      /* (d) the Diary: Sinéad's hours, and a request goes to her */
      await tap(page, '[aria-label="Diary"]', 1100);
      const diary = M.norm(await M.rootText(page)); await shot("d-diary-tennis");
      check("(d) the Diary offers the coach in use's hours: 4:00 pm, never Niamh's 9:00 am", /4:00 pm/.test(diary) && !/9:00 am/.test(diary), diary.slice(0, 240));
      const before = db.bookings.length;
      await page.locator('[data-tour="agenda-book"]').first().click(); await page.waitForTimeout(900);
      await page.locator("[data-sheet] button", { hasText: /^Request/ }).last().click(); await page.waitForTimeout(1500);
      const asked = db.bookings.slice(before).find((b) => b.player_id === IDS.player);
      check("(d) the request goes to the coach in use", !!asked && asked.coach_id === IDS.coach2 && asked.status === "requested", JSON.stringify(asked || null));

      /* (e) the thread: Sinéad's, and a line goes to her */
      await tap(page, '[aria-label="Chat"]', 1100);
      const chat = M.norm(await M.rootText(page)); await shot("e-chat-tennis");
      check("(e) Chat holds the thread with the coach in use", /Sinéad Walsh/.test(chat) && /Bring your racket/.test(chat), chat.slice(0, 200));
      await page.locator("button", { hasText: "Sinéad Walsh" }).first().click(); await page.waitForTimeout(1100);
      const field = page.getByPlaceholder("Message").first();
      if (await field.count()) { await field.fill("See you Friday"); await page.locator('[data-tour="thread-send"]').first().click(); await page.waitForTimeout(1400); }
      const sent = db.messages.find((m) => m.body === "See you Friday");
      check("(e) a line from the thread goes to the coach in use", !!sent && sent.coach_id === IDS.coach2 && sent.player_id === IDS.player, JSON.stringify(sent || null));

      /* (f) a notice about Niamh's lesson, while Sinéad is in use, swaps first and opens it */
      M.addNotification(db, { userId: IDS.player, kind: "lesson", title: "Lesson logged", body: "Putting · Niamh Byrne", data: { screen: "lesson", id: "1e000000-0000-4000-8000-0000000000b1" } });
      await page.reload({ waitUntil: "networkidle" }); await M.settle(page);
      await page.locator('[data-sheet] [data-tour="catchup-done"]').first().click().catch(() => {}); await page.waitForTimeout(600);
      await tap(page, '[aria-label="Alerts"]', 1100);
      await page.locator('[data-tour="alerts-list"] [data-bell-row]', { hasText: "Lesson logged" }).first().click(); await page.waitForTimeout(1500);
      const opened = M.norm(await M.rootText(page)); await shot("f-notice-swaps");
      check("(f) a notice about the other coach's lesson swaps to that coach and opens the lesson", (await sport(page)) === "golf" && /Putting/.test(opened) && !/isn't available/.test(opened), JSON.stringify({ sport: await sport(page), opened: opened.slice(0, 200) }));

      /* (h) leaving the coach in use from their profile keeps the other */
      await M.back(page, 900);
      await tap(page, '[data-tour="profile-pill"]', 900);
      await swapTo(page, "Tennis");
      await page.locator('[data-sheet] [data-row]', { hasText: "Sinéad Walsh" }).first().click(); await page.waitForTimeout(1200);
      const prof = M.norm(await M.rootText(page)); await shot("h-coach-profile");
      /* the profile's own Leave, then its confirm beside Stay */
      await page.locator('[data-tour="coach-leave"]').first().click(); await page.waitForTimeout(800);
      await page.locator("button", { hasText: /^Leave Sinéad$/ }).last().click(); await page.waitForTimeout(1600);
      const stillTwo = db.links.some((l) => l.player_id === IDS.player && l.coach_id === IDS.coach2);
      check("(h) leaving the coach in use leaves that coach alone: Niamh stays the first", !stillTwo && db.profiles[IDS.player].coach_id === IDS.coach, JSON.stringify({ prof: prof.slice(0, 80), stillTwo, first: db.profiles[IDS.player].coach_id }));
      await page.waitForTimeout(800);
      await tap(page, '[data-tour="profile-pill"]', 900);
      const t2 = await sheetText(page); await shot("h-sheet-one-coach");
      /* the coach's own row says what they are ("Golf coach"): no "Your coach" label over one coach (12 December, the renovation) */
      check("(h) one coach again: no switch, Niamh's card reading Golf coach, golf's colours",
        (await page.locator('[data-tour="sheet-coaches"]').count()) === 0 && /Niamh Byrne Golf coach/.test(t2) && !/Your coach/.test(t2) && (await sport(page)) === "golf", t2.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (g) the coach's side ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "coach2");
      await tap(page, '[aria-label="Roster"]', 1100);
      const roster = M.norm(await M.rootText(page)); await shot("g-roster-sinead");
      check("(g) the second coach has him on her roster, though his first coach is Niamh", /Cian Murphy/.test(roster) && db.profiles[IDS.player].coach_id === IDS.coach, roster.slice(0, 200));
      /* she writes for him: the mock's guard asks is_coach_of, as the database does (behaviour.sql 10d writes it for real) */
      const ok = M.isCoachOf(db, IDS.player, IDS.coach2) && !M.isCoachOf(db, IDS.player, "00000000-0000-4000-8000-00000000dead");
      check("(g) the guard counts her as one of his coaches, and nobody else", ok);
      await ctx.close();
    }

    /* ---------- (i) a project whose SQL has not been re-run ---------- */
    {
      const db = freshDb({ oneCoach: true });
      const { ctx, page, shot } = await boot(db, "player");
      await tap(page, '[data-tour="profile-pill"]', 900);
      const t = await sheetText(page); await shot("i-one-coach-project");
      check("(i) a project with one coach a player: no switch, the one coach as before", (await page.locator('[data-tour="sheet-coaches"]').count()) === 0 && /Niamh Byrne Golf coach/.test(t) && !/Your coach/.test(t) && (await sport(page)) === "golf", t.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (j) at 320 ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "player", { width: 320, height: 568 });
      await tap(page, '[data-tour="profile-pill"]', 900);
      await page.locator('[data-tour="sheet-coaches"]').first().scrollIntoViewIfNeeded().catch(() => {});
      const fit = await page.evaluate(() => {
        const root = document.querySelector('[data-tour="sheet-coaches"]'); if (!root) return { missing: true };
        const cut = [];
        root.querySelectorAll("*").forEach((el) => {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()); if (!own) return;
          const cs = getComputedStyle(el), r = el.getBoundingClientRect();
          if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== "visible") cut.push(el.textContent.trim());
          if (r.right > window.innerWidth + 1 || r.left < -1) cut.push(`off: ${el.textContent.trim()}`);
          if (parseFloat(cs.fontSize) < 12) cut.push(`small: ${el.textContent.trim()}`);
        });
        return { cut, words: [...root.querySelectorAll("button")].map((b) => b.innerText.trim()) };
      });
      await shot("j-320");
      check("(j) at 320 the switch's words are whole, and nothing in it is cut or under 12px", !fit.missing && fit.cut.length === 0 && fit.words.includes("Golf") && fit.words.includes("Tennis"), JSON.stringify(fit));
      await ctx.close();
    }
    check("(k) the console is clean", errors.length === 0, errors.slice(0, 6).join(" | "));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
