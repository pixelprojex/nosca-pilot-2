/* GROWING UP: SIXTEEN AND EIGHTEEN (11 December; docs/plans/2026-12-11-growing-up-and-parting.md, part 1).
   From the 16th birthday, once one adult of the family has said yes, a junior books and messages for themselves;
   the adults still read everything until 18, when the account becomes the person's own and leaves the family.

   (a)  the parent's card on Family: the child and the day, Allow · Not yet; Not yet is written and said to the
        junior and the other adult, and the card goes
   (b)  the junior's card in the profile pill's sheet: who said not yet, and when they may ask again; from the 30th
        day Ask again, which the adults are told of, and the card comes back to them
   (c)  Allow before the birthday: the junior is told "From …", the child's screen carries Books and messages with
        its grey line, and the junior is still a junior's app until the day
   (d)  an allowed 16-year-old: the Chat tab, the composer, the thread's line naming who reads it, a line written
        (with the writer's name kept on it), Send a clip, a request in the Diary, Message on the coach's page
   (e)  the coach writes in that thread: the line names who reads it; the adults are told, and the junior directly
   (f)  switched off by a parent, with a plain confirm: the junior and the coach are told, and Chat is gone again
   (g)  the date of birth: the junior's own is read-only; a parent sets it from the child's screen, never across 18
   (h)  18 on the lever (age_steps at nine): the account is an adult's and out of the family, the parents' notices
        about them are gone and the coach is told; the graduate's app is an adult's, the parent's Family has no child
   (i)  320: the card, the rows and the junior's card whole, nothing under 12px
   (j)  the console is clean
   Usage: node growing-up.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5301), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = {
  coach: "00000000-0000-4000-8000-00000000c0ac",
  orla: "00000000-0000-4000-8000-0000000000b1",
  dara: "00000000-0000-4000-8000-0000000000b2",
  saoirse: "00000000-0000-4000-8000-0000000000b3",
  tadhg: "00000000-0000-4000-8000-0000000000b4",
  ger: "00000000-0000-4000-8000-0000000000b5",
};
const FAM = "fa000000-0000-4000-8000-00000000fb01";
const today = M.irishDay();
const shift = (ymd, n) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/* somebody who turns `years` in `days` days */
const dobFor = (years, days) => shift(`${Number(today.slice(0, 4)) - years}${today.slice(4)}`, days);
const nice = (ymd) => { const d = new Date(`${ymd}T12:00:00Z`); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getUTCDay()]} ${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`; };
const SAOIRSE_16 = shift(today, 20);

const db = M.emptyDb();
const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
M.addFamily(db, { id: FAM, code: "QNN7Y2", createdBy: IDS.orla });
person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
person("orla", "orla@t.ie", { role: "player", name: "Orla Quinn", type: "parent", familyId: FAM, createdAt: "2026-01-01T09:00:00Z" });
person("dara", "dara@t.ie", { role: "player", name: "Dara Quinn", type: "adult", familyId: FAM, dob: "1980-05-05", createdAt: "2026-01-02T09:00:00Z" });
person("saoirse", "saoirse@t.ie", { role: "player", name: "Saoirse Quinn", type: "junior", coachId: IDS.coach, familyId: FAM, dob: dobFor(16, 20) });
const tadhg = person("tadhg", "tadhg@t.ie", { role: "player", name: "Tadhg Quinn", type: "junior", coachId: IDS.coach, familyId: FAM, dob: dobFor(16, -10) });
tadhg.self_ok_at = new Date(Date.now() - 12 * 864e5).toISOString(); tadhg.self_ok_by = IDS.orla;
person("ger", "ger@t.ie", { role: "player", name: "Ger Quinn", type: "junior", coachId: IDS.coach, familyId: FAM, dob: dobFor(18, 0) });
M.setPrefs(db, IDS.coach, { availability: M.weekOf(undefined, [0, 1, 2, 3, 4, 5, 6]) });
M.addMessage(db, { coachId: IDS.coach, playerId: IDS.tadhg, senderId: IDS.orla, body: "Tadhg will be ten minutes late", createdAt: new Date(Date.now() - 3 * 864e5).toISOString() });
const gerLesson = M.addLesson(db, { coachId: IDS.coach, playerId: IDS.ger, date: shift(today, -5), focus: "Driving", unread: false });
M.addNotification(db, { userId: IDS.orla, kind: "lesson", title: "Ger's lesson logged", body: "Driving", data: { screen: "lesson", id: gerLesson.id } });
M.addNotification(db, { userId: IDS.orla, kind: "growing", title: "Ger turns 18 on Fri 18 Dec", body: null, data: { screen: "family", kid: IDS.ger, age: "18-7" } });
M.addNotification(db, { userId: IDS.dara, kind: "booking", title: "Lesson tomorrow", body: null, data: { screen: "calendar" } });

const { check, summary } = M.checker("growing-up");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;
const notes = (uid) => db.notifications.filter((n) => n.user_id === uid);
const has = (uid, re) => notes(uid).some((n) => re.test(n.body ? `${n.title} · ${n.body}` : n.title));

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (role, { width = 390, height = 844 } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !IGNORED.test(m.text())) errors.push(`${role} console ${m.type()}: ${m.text()}`); });
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx, page, text: () => M.rootText(page), shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const { tap } = M;
  const tabs = (page) => page.evaluate(() => [...document.querySelectorAll('[data-tour^="tab-"]')].map((b) => b.getAttribute("data-tour").slice(4)));
  const sheetText = async (page) => M.norm(await page.locator("[data-sheet]").first().innerText().catch(() => ""));
  /* nothing wider than the screen, nothing with words under 12px, inside `sel` */
  const fits = (page, sel) => page.evaluate((s) => {
    const root = document.querySelector(s); if (!root) return { ok: false, why: "missing" };
    const W = document.documentElement.clientWidth, bad = [];
    root.querySelectorAll("*").forEach((el) => {
      const r = el.getBoundingClientRect(); if (!r.width) return;
      if (r.right > W + 0.5 || r.left < -0.5) bad.push(`out:${el.tagName}:${(el.innerText || "").slice(0, 20)}`);
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own && parseFloat(getComputedStyle(el).fontSize) < 12) bad.push(`small:${el.textContent.slice(0, 20)}`);
      if (own && el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow === "hidden") bad.push(`cut:${el.textContent.slice(0, 20)}`);
    });
    return { ok: !bad.length, why: bad.slice(0, 4).join(" | ") };
  }, sel);
  const openKid = async (page, first) => { await page.locator("button", { hasText: first }).filter({ hasNotText: "turns 16" }).first().dispatchEvent("click"); await page.waitForTimeout(1000); };

  try {
    /* ---------- (a) the parent's card, and Not yet ---------- */
    {
      const { ctx, page, text, shot } = await boot("orla");
      const card = page.locator('[data-tour="growing-card"]');
      const t0 = M.norm(await card.innerText().catch(() => ""));
      check("(a) Family carries the card: the child and the day, one line, Allow · Not yet",
        (await card.count()) === 1 && t0.includes(`Saoirse turns 16 on ${nice(SAOIRSE_16)}`)
          && t0.includes("Let Saoirse book lessons and message the coach? You'll still see everything until 18.")
          && (await page.locator('[data-tour="growing-allow"]').count()) === 1 && (await page.locator('[data-tour="growing-not-yet"]').count()) === 1, t0);
      check("(a) no card for the child already allowed, nor for the one who is 18 today",
        !/Tadhg turns|Tadhg is 16|Ger turns|Ger is/.test(t0) && (await card.count()) === 1, t0);
      await shot("a1-card-390");
      await tap(page, '[data-tour="growing-not-yet"]', 1500);
      const s = db.profiles[IDS.saoirse];
      check("(a) Not yet is written with whose it was", !!s.self_no_at && s.self_no_by === IDS.orla && !s.self_ok_at, JSON.stringify({ no: s.self_no_at, by: s.self_no_by }));
      check("(a) the junior is told who, and when to ask again; the other adult is told", has(IDS.saoirse, /^Orla said not yet · You can ask again from /) && has(IDS.dara, /^Orla said not yet for Saoirse/) && !has(IDS.orla, /said not yet/),
        JSON.stringify(notes(IDS.saoirse).map((n) => n.title)));
      check("(a) the card goes", (await page.locator('[data-tour="growing-card"]').count()) === 0, (await text()).slice(0, 160));
      await ctx.close();
    }

    /* ---------- (b) the junior's card, and Ask again from the 30th day ---------- */
    {
      let { ctx, page, shot } = await boot("saoirse");
      await tap(page, '[data-tour="profile-pill"]', 900);
      const jc = M.norm(await page.locator('[data-tour="growing-junior"]').innerText().catch(() => ""));
      check("(b) the junior's card under their own row: who said not yet, and from when to ask again — no key yet",
        /At 16 you can book lessons and message your coach, once a parent allows it/.test(jc) && /Orla said not yet/.test(jc) && /You can ask again from/.test(jc)
          && (await page.locator('[data-tour="growing-ask"]').count()) === 0, jc);
      const order = await page.evaluate(() => { const a = document.querySelector('[data-tour="sheet-account"]'), g = document.querySelector('[data-tour="growing-junior"]'), k = document.querySelector('[data-tour="sheet-keys"]'); return a && g && k ? [a, g, k].map((e) => Math.round(e.getBoundingClientRect().top)) : null; });
      check("(b) …between their own row and the two keys", !!order && order[0] < order[1] && order[1] < order[2], JSON.stringify(order));
      await shot("b1-junior-card-390");
      await ctx.close();
      db.profiles[IDS.saoirse].self_no_at = new Date(Date.now() - 31 * 864e5).toISOString();
      ({ ctx, page, shot } = await boot("saoirse"));
      await tap(page, '[data-tour="profile-pill"]', 900);
      check("(b) from the 30th day the card carries Ask again", (await page.locator('[data-tour="growing-ask"]').count()) === 1, await sheetText(page));
      await tap(page, '[data-tour="growing-ask"]', 1500);
      check("(b) Ask again is written, and both adults are told", !!db.profiles[IDS.saoirse].self_asked_at
        && has(IDS.orla, /^Saoirse asked to book lessons and message the coach/) && has(IDS.dara, /^Saoirse asked to book lessons and message the coach/),
        JSON.stringify(notes(IDS.orla).map((n) => n.title)));
      check("(b) a locked junior still has no Chat", !(await tabs(page)).includes("messages"), JSON.stringify(await tabs(page)));
      await ctx.close();
    }

    /* ---------- (c) Allow before the birthday ---------- */
    {
      const { ctx, page, text, shot } = await boot("orla");
      const t0 = M.norm(await page.locator('[data-tour="growing-card"]').innerText().catch(() => ""));
      check("(c) the card is back once the junior asks again, and says so", /Saoirse turns 16 on/.test(t0) && /Saoirse asked again/.test(t0), t0);
      await tap(page, '[data-tour="growing-allow"]', 1500);
      const s = db.profiles[IDS.saoirse];
      check("(c) Allow is written with whose it was", !!s.self_ok_at && s.self_ok_by === IDS.orla && Date.parse(s.self_ok_at) > Date.parse(s.self_no_at), JSON.stringify({ ok: s.self_ok_at, by: s.self_ok_by }));
      check("(c) the junior is told who, from the birthday; the other adult is told; no coach is told before the day",
        has(IDS.saoirse, new RegExp(`^Orla allowed booking and messages · From ${nice(SAOIRSE_16)}`)) && has(IDS.dara, /^Orla allowed Saoirse to book lessons and message the coach · From /)
          && !has(IDS.coach, /Saoirse Quinn can message you now/), JSON.stringify(notes(IDS.saoirse).map((n) => `${n.title} · ${n.body}`)));
      await openKid(page, "Saoirse");
      const row = M.norm(await page.locator('[data-tour="kid-books-messages"]').innerText().catch(() => ""));
      check("(c) the child's screen carries Books and messages: from the birthday, who allowed it, and its switch on",
        row.includes("Books and messages") && row.includes(`From ${nice(SAOIRSE_16)} · Orla allowed it`) && (await page.locator('[data-tour="kid-books-messages-switch"][data-on] button[aria-pressed="true"]').count()) === 1, row);
      await shot("c1-kid-allowed-390");
      await ctx.close();
      const j = await boot("saoirse");
      check("(c) before the birthday the junior's app is as it was: no Chat", !(await tabs(j.page)).includes("messages"), JSON.stringify(await tabs(j.page)));
      await tap(j.page, '[data-tour="profile-pill"]', 900);
      const jc = M.norm(await j.page.locator('[data-tour="growing-junior"]').innerText().catch(() => ""));
      check("(c) the junior's card reads from when, and who allowed it", jc.includes(`From ${nice(SAOIRSE_16)} you can book lessons and message your coach`) && jc.includes("Orla allowed it"), jc);
      await j.ctx.close();
    }

    /* ---------- (d) an allowed 16-year-old ---------- */
    {
      const { ctx, page, text, shot } = await boot("tadhg");
      check("(d) the Chat tab is there", (await tabs(page)).includes("messages"), JSON.stringify(await tabs(page)));
      await tap(page, '[aria-label="Chat"]', 1100);
      await page.locator("button", { hasText: "Niamh Byrne" }).first().dispatchEvent("click"); await page.waitForTimeout(1200);
      const watch = M.norm(await page.locator('[data-tour="thread-watchers"]').innerText().catch(() => ""));
      check("(d) the thread says at its head who reads it, each adult by first name", /^(Orla and Dara|Dara and Orla) can read this$/.test(watch), watch);
      check("(d) a parent's line names the parent", /Orla · parent/.test(await text()), (await text()).slice(0, 200));
      check("(d) the composer and the camera are there", (await page.getByPlaceholder("Message").count()) > 0 && (await page.locator('[data-tour="thread-clip"]').count()) === 1, "");
      await shot("d1-thread-390");
      const before = db.messages.length;
      await page.getByPlaceholder("Message").first().fill("Can we work on bunkers?");
      await page.waitForTimeout(200); await tap(page, '[data-tour="thread-send"]', 1600);
      const made = db.messages.slice(before).find((m) => m.body === "Can we work on bunkers?");
      check("(d) the line is written as theirs, with their name kept on it", !!made && made.sender_id === IDS.tadhg && made.player_id === IDS.tadhg && made.sender_name === "Tadhg Quinn", JSON.stringify(made));
      check("(d) the coach is told; the adults are not told of the junior's own line", has(IDS.coach, /^Tadhg Quinn · Can we work on bunkers/) && !has(IDS.orla, /bunkers/), JSON.stringify(notes(IDS.coach).map((n) => n.title)));
      await M.back(page); await M.back(page);
      await tap(page, '[aria-label="Diary"]', 1400);
      const free = page.locator('[data-tour="agenda-book"]');
      check("(d) the Diary offers free hours to ask for", (await free.count()) > 0, String(await free.count()));
      if (await free.count()) {
        await free.first().dispatchEvent("click"); await page.waitForTimeout(900);
        check("(d) a free hour opens the request", /Request|Ask/.test(await sheetText(page)), await sheetText(page));
      }
      await ctx.close();
    }

    /* ---------- (e) the coach writes in that thread ---------- */
    {
      const { ctx, page, shot } = await boot("coach");
      await tap(page, '[aria-label="Chat"]', 1100);
      await page.locator("button", { hasText: "Tadhg Quinn" }).first().dispatchEvent("click"); await page.waitForTimeout(1200);
      const watch = M.norm(await page.locator('[data-tour="thread-watchers"]').innerText().catch(() => ""));
      check("(e) the coach reads who else reads the thread", /^(Orla and Dara|Dara and Orla) can read this$/.test(watch), watch);
      await page.getByPlaceholder("Message").first().fill("Bring the sand wedge");
      await page.waitForTimeout(200); await tap(page, '[data-tour="thread-send"]', 1600);
      check("(e) both adults are told of the coach's line, and the junior directly",
        has(IDS.orla, /^Niamh Byrne messaged Tadhg · Bring the sand wedge/) && has(IDS.dara, /^Niamh Byrne messaged Tadhg/) && has(IDS.tadhg, /^Niamh Byrne · Bring the sand wedge/),
        JSON.stringify(notes(IDS.tadhg).map((n) => n.title)));
      await shot("e1-coach-thread-390");
      await ctx.close();
    }

    /* ---------- (f) switched off, with a plain confirm ---------- */
    {
      const { ctx, page, shot } = await boot("orla");
      await openKid(page, "Tadhg");
      const sw = page.locator('[data-tour="kid-books-messages-switch"] button');
      await sw.first().dispatchEvent("click"); await page.waitForTimeout(900);
      const st = await sheetText(page);
      check("(f) the switch asks first, in plain words", /Books and messages/.test(st) && /Switch off/.test(st) && /Keep it on/.test(st) && !db.profiles[IDS.tadhg].self_no_at, st);
      await shot("f1-switch-off-390");
      await tap(page, '[data-tour="step-off-confirm"]', 1500);
      check("(f) switched off: the junior is told who, the other adult and the coach are told",
        has(IDS.tadhg, /^Booking and messages are with your parents again · Orla switched it off/) && has(IDS.dara, /^Orla switched off Tadhg's booking and messages/) && has(IDS.coach, /^Tadhg Quinn's messages go through the parents again/),
        JSON.stringify(notes(IDS.tadhg).map((n) => n.title)));
      check("(f) the row stands Off, and says who switched it off", /Orla switched it off/.test(M.norm(await page.locator('[data-tour="kid-books-messages"]').innerText().catch(() => ""))), "");
      await ctx.close();
      const j = await boot("tadhg");
      check("(f) Chat is gone again", !(await tabs(j.page)).includes("messages"), JSON.stringify(await tabs(j.page)));
      await j.ctx.close();
    }

    /* ---------- (g) the date of birth ---------- */
    {
      const j = await boot("saoirse");
      await j.page.evaluate(() => {}); await tap(j.page, '[data-tour="profile-pill"]', 900); await tap(j.page, '[data-tour="sheet-account"]', 1200);
      const dob = M.norm(await j.page.locator('[data-tour="profile-dob"]').innerText().catch(() => ""));
      check("(g) the junior's own date is read-only: A parent can change this",
        (await j.page.locator('[data-tour="profile-dob"][data-readonly]').count()) === 1 && /A parent can change this/.test(dob) && (await j.page.locator('[data-tour="profile-dob"] input').count()) === 0, dob);
      await j.shot("g1-junior-dob-390");
      await j.ctx.close();
      const { ctx, page, shot } = await boot("orla");
      await openKid(page, "Saoirse");
      await tap(page, '[data-tour="kid-dob"]', 900);
      const boxes = page.locator('[data-tour="kid-dob-boxes"] input');
      const fill = async (d, m, y) => { await boxes.nth(0).fill(d); await boxes.nth(1).fill(m); await boxes.nth(2).fill(y); await page.waitForTimeout(300); };
      await fill("01", "01", String(Number(today.slice(0, 4)) - 30));
      await tap(page, '[data-tour="kid-dob-save"]', 1200);
      check("(g) a date across 18 is refused in the database's words", /can't move an account across 18 here/.test(await sheetText(page)) && db.profiles[IDS.saoirse].date_of_birth === dobFor(16, 20), await sheetText(page));
      const fresh = shift(dobFor(16, 20), 1);
      await fill(fresh.slice(8, 10), fresh.slice(5, 7), fresh.slice(0, 4));
      await shot("g2-kid-dob-390");
      await tap(page, '[data-tour="kid-dob-save"]', 1500);
      check("(g) a parent sets it; the junior and the other adult are told it changed, never the date",
        db.profiles[IDS.saoirse].date_of_birth === fresh && has(IDS.saoirse, /^Orla changed your date of birth$/) && has(IDS.dara, /^Orla changed Saoirse's date of birth$/), db.profiles[IDS.saoirse].date_of_birth);
      await ctx.close();
    }

    /* ---------- (h) eighteen, on the lever ---------- */
    {
      const n = M.ageSteps(db, 9);
      const g = db.profiles[IDS.ger];
      check("(h) the job graduates the junior who is 18 today: an adult's account, out of the family", n >= 1 && g.account_type === "adult" && g.family_id === null && !!db.families[FAM], JSON.stringify({ n, type: g.account_type, fam: g.family_id }));
      check("(h) the parents' notices about the graduate are gone, and the day's are there",
        !notes(IDS.orla).some((x) => x.title === "Ger's lesson logged" || x.title === "Ger turns 18 on Fri 18 Dec") && has(IDS.orla, /^Ger is 18 today · Ger has left the family on Nosca/)
          && has(IDS.dara, /^Ger is 18 today/) && has(IDS.dara, /^Lesson tomorrow/), JSON.stringify(notes(IDS.orla).map((x) => x.title)));
      check("(h) the graduate and the coach are told", has(IDS.ger, /^Your account is yours alone now · You've left Orla's family on Nosca/) && has(IDS.coach, /^Ger Quinn is 18 today · Ger books and messages you now/),
        JSON.stringify(notes(IDS.ger).map((x) => `${x.title} · ${x.body}`)));
      check("(h) a second run tells nobody twice", M.ageSteps(db, 9) === 0 && notes(IDS.ger).filter((x) => x.kind === "growing").length === 1, "");
      const j = await boot("ger");
      const tb = await tabs(j.page);
      check("(h) the graduate's app is an adult's: Chat, and no Family", tb.includes("messages") && !tb.includes("family"), JSON.stringify(tb));
      await j.ctx.close();
      const { ctx, page, text } = await boot("orla");
      check("(h) the parent's Family has no graduate", !/\bGer\b/.test(await text()), (await text()).slice(0, 200));
      await ctx.close();
    }

    /* ---------- (i) 320 ---------- */
    {
      db.profiles[IDS.saoirse].self_ok_at = null; db.profiles[IDS.saoirse].self_no_at = null; db.profiles[IDS.saoirse].self_asked_at = null;
      const { ctx, page, shot } = await boot("orla", { width: 320, height: 640 });
      const f1 = await fits(page, '[data-tour="growing-card"]');
      check("(i) 320: the parent's card whole, nothing under 12px", f1.ok, f1.why);
      await shot("i1-card-320");
      await openKid(page, "Saoirse");
      const f2 = await fits(page, '[data-tour="kid-growing"]');
      const f3 = await fits(page, '[data-tour="kid-growing-card"]');
      check("(i) 320: the child's screen's card and rows whole", f2.ok && f3.ok, `${f2.why} ${f3.why}`);
      await shot("i2-kid-320");
      await ctx.close();
      db.profiles[IDS.saoirse].self_no_at = new Date(Date.now() - 2 * 864e5).toISOString(); db.profiles[IDS.saoirse].self_no_by = IDS.orla;
      const j = await boot("saoirse", { width: 320, height: 640 });
      await tap(j.page, '[data-tour="profile-pill"]', 900);
      const f4 = await fits(j.page, '[data-tour="growing-junior"]');
      check("(i) 320: the junior's card whole", f4.ok, f4.why);
      await j.shot("i3-junior-card-320");
      await j.ctx.close();
    }

    check("(j) the console is clean", errors.length === 0, errors.slice(0, 5).join(" | "));
  } catch (e) {
    check("the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    /* the summary first: a teardown that throws must not take the count with it. The server is the preview's
       child process (M.startServer), stopped as every suite stops it; .close() was not a function, so the
       suite threw here, printed no summary, exited 1 and left the preview running on its port */
    summary();
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
