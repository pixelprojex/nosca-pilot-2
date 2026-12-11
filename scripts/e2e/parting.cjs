/* PARTING WAYS (11 December). Either side ends a coaching at once, alone, and nothing is lost: the player leaves (an
   adult for a junior), the coach removes a player behind the password. The lessons ahead between them are cancelled,
   the recurring ones end, each side is told once; every lesson, the names and the thread (read only) stay. A player
   may share their earlier lessons with a new coach, who reads them as Earlier lessons, never the old coach's name.

   Cian plays golf with Niamh and tennis with Sinéad; Saoirse (13) is Niamh's, in Orla's family with Dara.
   (a)  the player's Leave is a sheet of facts: the lessons ahead, the recurring one, the lessons kept, the drill, the
        thread, who is told — then Leave ends it: the coach told once, the lessons ahead cancelled, the run gone
   (b)  after leaving: the lessons stay with the names, the thread is read only and ends on "You left", and the drill
        leaves the to-do list (All drills keeps it)
   (c)  the coach: Past players at the roster's foot, "Left …", a file that writes nothing, the thread read only
   (d)  the coach removes a junior: the facts, the password (a wrong one refused), "Removed" · the name, the junior
        and her adults told
   (e)  an adult leaves for the junior from the child's screen → the coach; the coach, the junior and the other adult
        told; the junior herself is offered no Leave
   (f)  no coach left: Home is the lessons with the code entry above them, Chat the old thread
   (g)  sharing: every earlier lesson ticked, Share; the new coach reads them under "Earlier coach", never the old
        coach's name, read only, and counted in Progress; Stop sharing takes them back
   (h)  asking again with the code and being accepted restores the link: the thread opens again
   (i)  at 320 nothing on the new sheets is cut; the console is clean
   Usage: node parting.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5401), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = {
  coach: "00000000-0000-4000-8000-00000000c0ac",
  coach2: "00000000-0000-4000-8000-00000000c0a2",
  player: "00000000-0000-4000-8000-0000000000a1",
  parent: "00000000-0000-4000-8000-0000000000b1",
  adult2: "00000000-0000-4000-8000-0000000000b2",
  junior: "00000000-0000-4000-8000-0000000000b3",
};
const FAM = "fa000000-0000-4000-8000-000000000001";
const day = (n) => M.ymd(new Date(Date.now() + n * 864e5));
function freshDb({ second = true } = {}) {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", club: "Heronsford" });
  person("coach2", "coach2@t.ie", { role: "coach", name: "Sinéad Walsh", sport: "tennis", inviteCode: "ABC234", club: "Fernbank" });
  person("player", "player@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("adult2", "adult2@t.ie", { role: "player", name: "Dara Kelly", type: "adult", familyId: FAM, dob: "1984-02-02" });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  if (second) M.addLink(db, { playerId: IDS.player, coachId: IDS.coach2 });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-0000000000c1", coachId: IDS.coach, playerId: IDS.player, date: day(-20), focus: "Putting", subs: ["HI 18.4"], notes: "Same routine every putt.", unread: false });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-0000000000c2", coachId: IDS.coach, playerId: IDS.player, date: day(-6), focus: "Chipping", subs: ["HI 17.9"], unread: false });
  if (second) M.addLesson(db, { id: "1e000000-0000-4000-8000-0000000000c3", coachId: IDS.coach2, playerId: IDS.player, date: day(-3), focus: "Serve", unread: false });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-0000000000c4", coachId: IDS.coach, playerId: IDS.junior, date: day(-4), focus: "Driving", unread: false });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.player, date: day(3), time: "10:00 am" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.player, date: day(5), time: "11:00 am", status: "requested" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.junior, date: day(4), time: "4:00 pm" });
  M.addRecurring(db, { coachId: IDS.coach, playerId: IDS.player, weekday: 6, time: "9:00 am" });
  M.addDrill(db, { coachId: IDS.coach, playerId: IDS.player, title: "Gate drill" });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.player, senderId: IDS.coach, body: "See you Saturday", createdAt: `${day(-2)}T10:00:00Z`, readAt: `${day(-2)}T11:00:00Z` });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.player, senderId: IDS.player, body: "Thanks, see you then", createdAt: `${day(-2)}T12:00:00Z`, readAt: `${day(-2)}T13:00:00Z` });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf(["9:00 am", "10:00 am", "11:00 am", "4:00 pm"], [0, 1, 2, 3, 4, 5, 6]) });
  M.setPrefs(db, IDS.coach2, { availability: M.weekOf(["4:00 pm"], [0, 1, 2, 3, 4, 5, 6]) });
  return db;
}
const notes = (db, who, kind) => db.notifications.filter((n) => n.user_id === IDS[who] && (!kind || n.kind === kind));

const { check, summary } = M.checker("parting");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (db, who, { width = 390, height = 844 } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[who]);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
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
  const text = async (page) => M.norm(await M.rootText(page));
  /* nothing in the sheet runs past its edge, and no word is cut with an ellipsis */
  const fits = (page) => page.evaluate(() => {
    const s = document.querySelector("[data-sheet]"); if (!s) return "no sheet";
    const box = s.getBoundingClientRect(); const bad = [];
    s.querySelectorAll("span, p, h2, button").forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && (r.right > box.right + 0.5 || r.left < box.left - 0.5)) bad.push(el.textContent.trim().slice(0, 30));
      const cs = getComputedStyle(el); if (cs.textOverflow === "ellipsis" && el.scrollWidth > el.clientWidth + 1) bad.push(`cut: ${el.textContent.trim().slice(0, 30)}`); });
    return bad.length ? bad.join(" | ") : "";
  });
  const toCoachProfile = async (page, name) => {
    await tap(page, '[data-tour="profile-pill"]', 900);
    await page.locator('[data-sheet] [data-row]', { hasText: name }).first().click(); await page.waitForTimeout(1200);
  };

  try {
    /* ---------- (a), (b) the player leaves one coach and keeps the other ---------- */
    const dbA = freshDb();
    {
      const { ctx, page, shot } = await boot(dbA, "player");
      await toCoachProfile(page, "Niamh Byrne");
      await tap(page, '[data-tour="coach-leave"]', 900);
      const t = await sheetText(page); await shot("a-leave-sheet-390");
      check("(a) the Leave sheet says what leaving does: 2 lessons ahead cancelled, 1 recurring ends, 2 kept, the drill off the list, the thread read only",
        /Leave Niamh Byrne/.test(t) && /Lessons ahead\s*2 cancelled/.test(t) && /Recurring lessons\s*1 ends/.test(t) && /Lessons\s*2 kept/.test(t) && /Drills to do\s*1 off the list/.test(t) && /Messages\s*Read only/.test(t), t.slice(0, 300));
      check("(a) …and who is told, over Leave Niamh and Stay", /Niamh is told/.test(t) && (await page.locator("[data-sheet] button", { hasText: /^Leave Niamh$/ }).count()) === 1 && (await page.locator("[data-sheet] button", { hasText: /^Stay$/ }).count()) === 1, t.slice(0, 300));
      await page.locator("[data-sheet] button", { hasText: /^Leave Niamh$/ }).click(); await page.waitForTimeout(1800);
      const me = dbA.profiles[IDS.player];
      const ahead = dbA.bookings.filter((b) => b.player_id === IDS.player && b.coach_id === IDS.coach);
      const told = notes(dbA, "coach", "ended");
      check("(a) Leave ends it: the link gone (Sinéad now first), the ended link kept, the lessons ahead cancelled for 'Coaching ended', the run gone",
        me.coach_id === IDS.coach2 && dbA.formerLinks.some((f) => f.player_id === IDS.player && f.coach_id === IDS.coach) && ahead.length === 2 && ahead.every((b) => b.status === "cancelled" && b.cancel_reason === "Coaching ended")
          && !dbA.recurring.some((r) => r.player_id === IDS.player && r.coach_id === IDS.coach),
        JSON.stringify({ first: me.coach_id, ahead: ahead.map((b) => [b.status, b.cancel_reason]) }));
      check("(a) the coach is told once: 'Cian Murphy left' · 2 lessons ahead cancelled — never once a lesson", told.length === 1 && told[0].title === "Cian Murphy left" && told[0].body === "2 lessons ahead cancelled"
        && notes(dbA, "coach").filter((n) => /cancelled/i.test(n.title)).length === 0, JSON.stringify(notes(dbA, "coach").map((n) => [n.kind, n.title, n.body])));
      /* (b) what he keeps */
      await tap(page, '[aria-label="Home"]', 900);
      const list = page.locator("button", { hasText: /^List$/ }).first(); if (await list.count()) { await list.click(); await page.waitForTimeout(900); }
      const home = await text(page);
      check("(b) Niamh's lessons stay in his list", /Putting/.test(home) && /Chipping/.test(home), home.slice(0, 240));
      await page.locator('[data-tour="log-row"], [data-focus]', { hasText: "Putting" }).first().click(); await page.waitForTimeout(1400);
      const lp = await text(page);
      check("(b) …with the coach's name on them", /Niamh/.test(lp) && /Same routine every putt/.test(lp), lp.slice(0, 240));
      await tap(page, '[aria-label="Chat"]', 1100);
      const chat = await text(page); await shot("b-chat-390");
      check("(b) Chat keeps the thread under Niamh's name", /Niamh Byrne/.test(chat) && /Thanks, see you then/.test(chat), chat.slice(0, 240));
      await page.locator("button", { hasText: "Niamh Byrne" }).first().click(); await page.waitForTimeout(1300);
      const th = await text(page); await shot("b-thread-closed-390");
      const closed = M.norm(await page.locator('[data-tour="thread-closed"]').innerText().catch(() => ""));
      check("(b) the thread is read only: every line, then 'You left · <day>', and no composer",
        /See you Saturday/.test(th) && /Thanks, see you then/.test(th) && /^You left · \w{3} \d{1,2} \w{3}$/.test(closed) && (await page.locator('[data-tour="thread-dock"]').count()) === 0, JSON.stringify({ closed, th: th.slice(0, 200) }));
      await M.back(page, 900);
      await tap(page, '[aria-label="Drills"]', 1100);
      const dr = await text(page);
      check("(b) the drill leaves the to-do list, and All drills keeps it", !/Gate drill/.test(dr.replace(/All drills.*/, "")) && /All drills\s*1/.test(dr), dr.slice(0, 200));
      await tap(page, '[data-tour="drills-all"]', 1000);
      check("(b) …All drills still lists it", /Gate drill/.test(await text(page)));
      await ctx.close();
    }

    /* ---------- (c) the coach's side of the same parting ---------- */
    {
      const { ctx, page, shot } = await boot(dbA, "coach");
      await tap(page, '[aria-label="Roster"]', 1100);
      const ro = await text(page);
      check("(c) Cian is off the roster, and Past players is at its foot", !/Cian Murphy/.test(ro) && (await page.locator('[data-tour="roster-past"]').count()) === 1, ro.slice(0, 200));
      await tap(page, '[data-tour="roster-past"]', 1100);
      const pp = await text(page); await shot("c-past-players-390");
      check("(c) Past players: Cian Murphy, 'Left <day>'", /Past players/.test(pp) && /Cian Murphy\s*Left \w{3} \d{1,2} \w{3}/.test(pp), pp.slice(0, 200));
      await tap(page, '[data-tour="past-row"]', 1300);
      const file = await text(page); await shot("c-past-file-390");
      check("(c) the file reads only: the lessons and 'Left <day>', no Log · Message · Tip · Drills, no Remove",
        /Cian Murphy/.test(file) && /Putting|Chipping/.test(file) && (await page.locator('[data-tour="player-ended"]').count()) === 1 && (await page.locator('[data-tour="player-actions"]').count()) === 0 && (await page.locator('[data-tour="player-remove"]').count()) === 0, file.slice(0, 240));
      await tap(page, '[data-tour="player-messages"]', 1300);
      const closed = M.norm(await page.locator('[data-tour="thread-closed"]').innerText().catch(() => ""));
      check("(c) the thread keeps his name and ends 'Cian Murphy left · <day>', with no composer", /^Cian Murphy left · \w{3} \d{1,2} \w{3}$/.test(closed) && (await page.locator('[data-tour="thread-dock"]').count()) === 0 && /Thanks, see you then/.test(await text(page)), closed);
      await ctx.close();
    }

    /* ---------- (d) the coach removes a junior ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "coach");
      await tap(page, '[aria-label="Roster"]', 1100);
      await page.locator("[data-person-row]", { hasText: "Saoirse Kelly" }).first().click(); await page.waitForTimeout(1300);
      await page.locator('[data-tour="player-remove"]').scrollIntoViewIfNeeded(); await tap(page, '[data-tour="player-remove"]', 900);
      const t = await sheetText(page); await shot("d-remove-sheet-390");
      check("(d) Remove says it: 1 lesson ahead cancelled, 1 kept, Saoirse and the family told, Remove Saoirse · Keep Saoirse",
        /Remove Saoirse Kelly/.test(t) && /Lessons ahead\s*1 cancelled/.test(t) && /Lessons\s*1 kept/.test(t) && /Saoirse and the family are told/.test(t) && /Remove Saoirse/.test(t) && /Keep Saoirse/.test(t), t.slice(0, 300));
      await page.locator("[data-sheet] button", { hasText: /^Remove Saoirse$/ }).click(); await page.waitForTimeout(800);
      const pw = page.locator('[data-sheet] input[type="password"]');
      check("(d) …then the password", (await pw.count()) === 1 && /1 lesson ahead is cancelled/.test(await sheetText(page)), await sheetText(page));
      await pw.fill("wrong-one"); await page.locator("[data-sheet] button", { hasText: /^Remove Saoirse$/ }).click(); await page.waitForTimeout(1200);
      check("(d) a wrong password is refused and nothing is ended", /password isn't right/.test(await sheetText(page)) && db.profiles[IDS.junior].coach_id === IDS.coach, await sheetText(page));
      await pw.fill("secret12"); await page.locator("[data-sheet] button", { hasText: /^Remove Saoirse$/ }).click();
      /* the toast is a line that comes and goes: read it while it is up */
      let toast = "";
      for (let i = 0; i < 30 && !/Removed/.test(toast); i++) { await page.waitForTimeout(100); toast = M.norm(await page.locator("[data-toast]").first().innerText().catch(() => "")); }
      await page.waitForTimeout(600);
      check("(d) 'Removed' · 'Saoirse Kelly', and the link is gone", /Removed/.test(toast) && /Saoirse Kelly/.test(toast) && !db.profiles[IDS.junior].coach_id, toast);
      const kid = notes(db, "junior", "ended"), mum = notes(db, "parent", "ended"), dara = notes(db, "adult2", "ended");
      check("(d) the junior and both adults are told, once each", kid.length === 1 && kid[0].title === "Niamh Byrne ended your coaching" && mum.length === 1 && mum[0].title === "Niamh Byrne ended Saoirse's coaching" && dara.length === 1,
        JSON.stringify([kid, mum, dara].map((x) => x.map((n) => n.title))));
      await ctx.close();
    }

    /* ---------- (e) an adult leaves for the junior; the junior has no Leave ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "parent");
      await tap(page, '[aria-label="Family"]', 1100);
      await page.locator('[data-tour="family-kid"], button', { hasText: "Saoirse" }).first().click(); await page.waitForTimeout(1300);
      await tap(page, '[data-tour="kid-coach"]', 1300);
      const prof = await text(page);
      check("(e) the child's screen opens the child's coach", /Saoirse's coach/.test(prof) && /Niamh Byrne/.test(prof) && (await page.locator('[data-tour="coach-review"]').count()) === 0, prof.slice(0, 200));
      await tap(page, '[data-tour="coach-leave"]', 900);
      const t = await sheetText(page); await shot("e-leave-for-child-390");
      check("(e) the sheet is for Saoirse, and says Niamh and Saoirse are told", /Leave Niamh Byrne/.test(t) && /For Saoirse/.test(t) && /Niamh and Saoirse are told/.test(t), t.slice(0, 260));
      await page.locator("[data-sheet] button", { hasText: /^Leave Niamh$/ }).click(); await page.waitForTimeout(1800);
      const c = notes(db, "coach", "ended"), kid = notes(db, "junior", "ended"), dara = notes(db, "adult2", "ended"), mum = notes(db, "parent", "ended");
      check("(e) the coach, the junior and the other adult are told once each, and not the adult who did it",
        !db.profiles[IDS.junior].coach_id && c.length === 1 && c[0].title === "Saoirse Kelly left" && kid.length === 1 && kid[0].title === "Orla ended coaching with Niamh Byrne" && dara.length === 1 && dara[0].title === "Orla ended Saoirse's coaching with Niamh Byrne" && mum.length === 0,
        JSON.stringify([c, kid, dara, mum].map((x) => x.map((n) => n.title))));
      await ctx.close();
      const j = await boot(freshDb(), "junior");
      await tap(j.page, '[data-tour="profile-pill"]', 900);
      const row = j.page.locator('[data-sheet] [data-row]', { hasText: "Niamh Byrne" }).first();
      if (await row.count()) { await row.click(); await j.page.waitForTimeout(1200); }
      check("(e) a junior under 16 is offered no Leave", (await j.page.locator('[data-tour="coach-leave"]').count()) === 0);
      await j.ctx.close();
    }

    /* ---------- (f) no coach left: the history stays in view ---------- */
    {
      const db = freshDb({ second: false });
      M.partWays(db, IDS.player, IDS.coach, IDS.player);
      const { ctx, page, shot } = await boot(db, "player");
      const home = await text(page); await shot("f-no-coach-home-390");
      check("(f) Home is the lessons with the code entry above them, never the code screen alone",
        (await page.locator('[data-tour="lessons-add-coach"]').count()) === 1 && (await page.locator('[data-tour="lessons-code"]').count()) === 1 && /Putting/.test(home) && /Chipping/.test(home), home.slice(0, 240));
      await tap(page, '[aria-label="Chat"]', 1100);
      check("(f) Chat keeps the old thread", /Niamh Byrne/.test(await text(page)) && /Thanks, see you then/.test(await text(page)));
      /* (h) asking again with the code, accepted, restores everything */
      await tap(page, '[aria-label="Home"]', 900);
      await M.fillCode(page, "QW7X2M").catch(async () => { await page.locator('[data-tour="lessons-code"] input').first().fill("QW7X2M"); });
      await page.waitForTimeout(400); await tap(page, '[data-tour="lessons-ask"]', 1500);
      check("(h) the code asks the coach again", db.requests.some((r) => r.player_id === IDS.player && r.coach_id === IDS.coach && r.status === "pending"), JSON.stringify(db.requests.map((r) => r.status)));
      await ctx.close();
      const c = await boot(db, "coach");
      await tap(c.page, '[aria-label="Today"]', 900); await tap(c.page, '[data-tour="today-requests"]', 1100);
      await c.page.locator("[data-person-row]", { hasText: "Cian Murphy" }).locator("button", { hasText: /^Accept$/ }).first().click(); await c.page.waitForTimeout(1800);
      check("(h) accepted: the link is back and the ended link gone", db.profiles[IDS.player].coach_id === IDS.coach && !db.formerLinks.some((f) => f.player_id === IDS.player && f.coach_id === IDS.coach));
      await c.ctx.close();
      const p2 = await boot(db, "player");
      await tap(p2.page, '[aria-label="Chat"]', 1100);
      await p2.page.locator("button", { hasText: "Niamh Byrne" }).first().click(); await p2.page.waitForTimeout(1300);
      check("(h) …and the thread is open again, every line in it", (await p2.page.locator('[data-tour="thread-closed"]').count()) === 0 && (await p2.page.locator('[data-tour="thread-dock"]').count()) === 1 && /See you Saturday/.test(await text(p2.page)));
      await p2.ctx.close();
    }

    /* ---------- (g) sharing earlier lessons with the new coach ---------- */
    {
      const db = freshDb();
      /* the new coach is a golf coach too, so the level line is golf's Handicap Index on both sides */
      db.profiles[IDS.coach2].sport = "golf";
      M.partWays(db, IDS.player, IDS.coach, IDS.player);
      const { ctx, page, shot } = await boot(db, "player");
      await toCoachProfile(page, "Sinéad Walsh");
      await tap(page, '[data-tour="coach-earlier"]', 900);
      const t = await sheetText(page); await shot("g-share-sheet-390");
      const ticks = await page.locator('[data-sheet] [data-tour="share-row"][aria-pressed="true"]').count();
      check("(g) the sheet: Niamh's lessons grouped under her name, every one ticked, Share 2 lessons", /Earlier lessons/.test(t) && /Niamh Byrne · 2 lessons/.test(t) && ticks === 2 && /Share 2 lessons/.test(t), t.slice(0, 260));
      await page.locator("[data-sheet] button", { hasText: /^Share 2 lessons$/ }).click(); await page.waitForTimeout(1600);
      const told = notes(db, "coach2");
      check("(g) shared: two rows, and the new coach told once; the old coach is told nothing", db.shares.length === 2 && told.filter((n) => n.title === "Cian Murphy shared 2 earlier lessons").length === 1 && notes(db, "coach").every((n) => !/shared/.test(n.title)),
        JSON.stringify(told.map((n) => n.title)));
      await ctx.close();
      const s = await boot(db, "coach2");
      await tap(s.page, '[aria-label="Roster"]', 1100);
      await s.page.locator("[data-person-row]", { hasText: "Cian Murphy" }).first().click(); await s.page.waitForTimeout(1400);
      await s.page.locator('[data-tour="player-earlier"]').scrollIntoViewIfNeeded().catch(() => {});
      const f = await text(s.page); await s.shot("g-earlier-on-file-390");
      const earlier = M.norm(await s.page.locator('[data-tour="player-earlier"]').innerText().catch(() => ""));
      check("(g) the new coach reads Earlier lessons, each under 'Earlier coach', never the old coach's name", /Earlier lessons/.test(earlier) && (earlier.match(/Earlier coach/g) || []).length === 2 && !/Niamh/.test(f), earlier.slice(0, 200));
      await s.page.locator('[data-tour="player-earlier"] [data-focus]', { hasText: "Putting" }).first().click(); await s.page.waitForTimeout(1400);
      const les = await text(s.page);
      check("(g) an earlier lesson opens read only: its note, no Set drills · Message · Log · Mark it up, no old coach's name",
        /Same routine every putt/.test(les) && !/Niamh/.test(les) && (await s.page.locator("button", { hasText: /^(Set drills|Log|Mark it up)$/ }).count()) === 0, les.slice(0, 240));
      await M.back(s.page, 900);
      await tap(s.page, '[data-tour="player-progress"]', 1300);
      const pr = await text(s.page);
      check("(g) Progress counts them: the level carries on from HI 18.4, and no old coach's name", /18\.4/.test(pr) && /Putting/.test(pr) && !/Niamh/.test(pr), pr.slice(0, 260));
      await s.ctx.close();
      const p2 = await boot(db, "player");
      await toCoachProfile(p2.page, "Sinéad Walsh");
      check("(g) the profile's row says what is shared", /Earlier lessons\s*2 shared/.test(await text(p2.page)));
      await tap(p2.page, '[data-tour="coach-earlier"]', 900);
      await tap(p2.page, '[data-sheet] [data-tour="share-stop"]', 1500);
      check("(g) Stop sharing takes every one back", db.shares.length === 0, JSON.stringify(db.shares));
      await p2.ctx.close();
    }

    /* ---------- (i) 320 ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "player", { width: 320, height: 640 });
      await toCoachProfile(page, "Niamh Byrne");
      await tap(page, '[data-tour="coach-leave"]', 900);
      await shot("i-leave-sheet-320");
      check("(i) at 320 the Leave sheet is whole", (await fits(page)) === "", await fits(page));
      await ctx.close();
      M.partWays(db, IDS.player, IDS.coach, IDS.player);
      const g = await boot(db, "player", { width: 320, height: 640 });
      await toCoachProfile(g.page, "Sinéad Walsh");
      await tap(g.page, '[data-tour="coach-earlier"]', 900);
      await g.shot("i-share-sheet-320");
      check("(i) at 320 the share sheet is whole", (await fits(g.page)) === "", await fits(g.page));
      await g.ctx.close();
      const c = await boot(db, "coach", { width: 320, height: 640 });
      await tap(c.page, '[aria-label="Roster"]', 1100); await tap(c.page, '[data-tour="roster-past"]', 1100);
      await c.shot("i-past-players-320");
      await c.ctx.close();
    }
    check("(i) the console is clean", errors.length === 0, errors.slice(0, 6).join(" | "));
  } catch (e) {
    check(`ran to the end — ${String(e && e.message || e).slice(0, 200)}`, false);
  } finally {
    summary();
    await browser.close(); await M.stopServer(server);
  }
})();
