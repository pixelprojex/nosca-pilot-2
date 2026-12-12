/* WHOSE ROW IT IS (5 December). Two rules the database keeps and the mock
   mirrors (nosca.sql section 12), asked here the way a browser asks them —
   with a person's own sign-in, straight at the API — and then through the
   app's own screens:
     1. a person changes their own details, never what they are: not
        their role, their account type or an invite code, and no date of
        birth that would move them across eighteen — and a junior none at
        all, which is the adults' to set (11 December);
     2. a coach writes for their own players and nobody else's: an account
        that is no coach writes nothing as one, and a coach whose player
        has left puts nothing new in front of them — the lesson still in
        the diary may be called off, and that is all.
   And two of section 13's, asked the same way: profile pictures are
   listed by nobody they do not belong to, and the website's feedback box
   takes a few words a day from one sender, never a flood.
   Usage: node own-rows.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4322), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-0000000pa4e7",
  junior: "00000000-0000-4000-8000-0000000ju410", gone: "00000000-0000-4000-8000-00000000903e", stranger: "00000000-0000-4000-8000-0000057a4963",
  dara: "00000000-0000-4000-8000-00000000da4a", fam: "fa000000-0000-4000-8000-0000000fa001" };
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const yearsAgo = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return ymd(d); };
const inDays = (n) => { const d = new Date(); d.setDate(d.getDate() + n); return ymd(d); };
const ACROSS = "A date of birth can't move an account across 18 here. Contact us to change it.";
const NOT_YOURS = "They're not on your roster any more.";

function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: IDS.fam, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: IDS.fam });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: IDS.fam, dob: yearsAgo(12) });
  /* Liam was Niamh's and has left: a lesson from before, a clip he sent her that she never opened, and a lesson still in her diary */
  person("gone", "gone@t.ie", { role: "player", name: "Liam Gone", type: "adult", coachId: null, dob: "1988-08-08" });
  /* nobody's anything: a player's account that knows a child's id */
  person("stranger", "stranger@t.ie", { role: "player", name: "A Stranger", type: "adult", dob: "1990-01-01" });
  /* under 18 by the date alone (an older account, no type) */
  person("dara", "dara@t.ie", { role: "player", name: "Dara By Date", type: null, dob: yearsAgo(15) });
  db.profiles[IDS.dara].account_type = null;
  M.addLesson(db, { id: "1e000000-0000-4000-8000-00000000901d", coachId: IDS.coach, playerId: IDS.gone, date: "2026-10-02", focus: "Driving", notes: "From before he left.", unread: false });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-00000000c11b", coachId: IDS.coach, playerId: IDS.gone, date: "2026-11-20", focus: "My swing", sentBy: IDS.gone, unread: true });
  M.addLesson(db, { id: "1e000000-0000-4000-8000-00000000c1a4", coachId: IDS.coach, playerId: IDS.adult, date: "2026-11-28", focus: "Chipping", sentBy: IDS.adult, unread: true });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: "2026-11-25", focus: "Short game", notes: "Keep it low.", unread: false });
  M.addBooking(db, { id: "b0000000-0000-4000-8000-00000000901e", coachId: IDS.coach, playerId: IDS.gone, date: inDays(3), time: "9:00 am" });
  M.addDrill(db, { id: "d0000000-0000-4000-8000-0000000d4111", coachId: IDS.coach, playerId: IDS.adult, title: "Gate drill" });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf() });
  return db;
}

const { check, summary } = M.checker("own-rows");

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const errors = [];
  const boot = async (role, { width = 390 } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    const sess = M.session(u, db);
    await M.injectSession(page, sess);
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    /* the API, asked as this person: the same request the app's own client would make */
    const api = (method, pathAndQuery, body) => page.evaluate(async ([sb, token, method, pq, body]) => {
      const r = await fetch(`${sb}/rest/v1/${pq}`, { method, headers: { authorization: `Bearer ${token}`, apikey: "mock", "content-type": "application/json", prefer: "return=representation" }, body: body == null ? undefined : JSON.stringify(body) });
      let j = null; try { j = await r.json(); } catch (e) { /* no body */ }
      return { status: r.status, body: j };
    }, [M.SB, sess.access_token, method, pathAndQuery, body]);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, api, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  const refused = (r) => r.status === 403 && r.body && r.body.code === "42501";

  try {
    /* ---------- 1 · a person changes their own details, never what they are ---------- */
    {
      const { ctx, page, api, text, shot } = await boot("adult");
      const me = `profiles?id=eq.${IDS.adult}`;
      const r1 = await api("PATCH", me, { role: "coach" });
      const r2 = await api("PATCH", me, { role: "coach", account_type: "coach", invite_code: "HACK22" });
      const r3 = await api("PATCH", me, { account_type: "junior" });
      const r4 = await api("PATCH", me, { coach_id: null });
      const row = db.profiles[IDS.adult];
      check("(a) a player's own request to make themselves a coach is refused — role, account type, an invite code, a link — and the row is as it was",
        [r1, r2, r3, r4].every(refused) && row.role === "player" && row.account_type === "adult" && row.invite_code == null && row.coach_id === IDS.coach,
        JSON.stringify({ s: [r1, r2, r3, r4].map((r) => r.status), row: { role: row.role, type: row.account_type, code: row.invite_code } }));
      const r5 = await api("PATCH", me, { phone: "+353 1 000 0000", bio: "Left-hander" });
      check("(a2) …and their own details are still theirs: a phone number and a line about them are saved", r5.status === 200 && row.phone === "+353 1 000 0000" && row.bio === "Left-hander", JSON.stringify(r5));
      const r6 = await api("PATCH", me, { date_of_birth: yearsAgo(9) });
      check("(b) an adult's date of birth cannot become a child's by their own request", refused(r6) && row.date_of_birth === "1991-04-04", JSON.stringify({ s: r6.status, dob: row.date_of_birth }));

      /* the same, on the Account page, in words */
      await page.getByRole("button", { name: "You" }).first().click(); await page.waitForTimeout(700);
      if (await page.locator('[data-tour="sheet-settings"]').count()) { await page.locator('[data-tour="sheet-settings"]').click(); await page.waitForTimeout(800); }
      await tap(page, '[data-tour="settings-profile"]', 900);
      const patchesBefore = db.patches.filter((x) => x.table === "profiles").length;
      await page.fill('input[aria-label="Date of birth"]', yearsAgo(9));
      await tap(page, '[data-tour="profile-save"]', 1500);
      const t1 = await text(); await shot("01-account-across-18");
      check("(c) on Account a date that would move the account across eighteen is refused in words, and nothing is sent",
        t1.includes(ACROSS) && db.patches.filter((x) => x.table === "profiles").length === patchesBefore && row.date_of_birth === "1991-04-04", t1.slice(-260));
      const fit = await page.evaluate((words) => { const el = [...document.querySelectorAll("p")].find((p) => p.textContent.trim() === words); if (!el) return null; const r = el.getBoundingClientRect(); return { left: Math.round(r.left), right: Math.round(r.right), w: innerWidth, cut: el.scrollWidth > el.clientWidth + 1 }; }, ACROSS);
      check("(c2) the sentence is whole on the page at 390", !!fit && fit.left >= 0 && fit.right <= fit.w && !fit.cut, JSON.stringify(fit));
      await page.fill('input[aria-label="Date of birth"]', "1990-05-05");
      await tap(page, '[data-tour="profile-save"]', 1800);
      const t2 = await text();
      check("(c3) …and a date on their own side of it is saved as before", row.date_of_birth === "1990-05-05" && !t2.includes(ACROSS), JSON.stringify({ dob: row.date_of_birth, t: t2.slice(-160) }));
      await ctx.close();
    }
    /* A JUNIOR'S DATE OF BIRTH IS THE ADULTS' (11 December, trg_profiles_dob_guard): somebody under 18 — by
       the date alone too — writes none of it, not an adult's year, not nothing, and not a correction on their
       own side of 18 either, which (d) let them do until then; an adult of the family sets it, through
       set_junior_birthday and never across 18. What they are is still nobody's to write but the adults', and
       the rest of their own details are still theirs. */
    {
      const { ctx, api } = await boot("dara");
      const me = `profiles?id=eq.${IDS.dara}`; const was = db.profiles[IDS.dara].date_of_birth;
      const up = await api("PATCH", me, { date_of_birth: "1990-01-01" });
      const none = await api("PATCH", me, { date_of_birth: null });
      const within = await api("PATCH", me, { date_of_birth: yearsAgo(16) });
      const own = await api("PATCH", me, { bio: "Left wing" });
      const adultsWords = (r) => refused(r) && /A parent changes a junior's date of birth/.test((r.body && r.body.message) || "");
      check("(d) somebody under 18 by their date alone writes no date of birth of their own — not an adult's year, not none, not a correction on their own side (the adults' since 11 December) — and the rest of their details are still theirs",
        refused(up) && refused(none) && adultsWords(within) && db.profiles[IDS.dara].date_of_birth === was && M.juniorRow(db.profiles[IDS.dara], db.now())
          && own.status === 200 && db.profiles[IDS.dara].bio === "Left wing",
        JSON.stringify({ up: up.status, none: none.status, within: [within.status, within.body && within.body.message], own: own.status, dob: db.profiles[IDS.dara].date_of_birth, was }));
      await ctx.close();
    }
    {
      /* the junior of a family the same, and her parent sets it for her: her side of 18, never across it */
      const j = await boot("junior");
      const was = db.profiles[IDS.junior].date_of_birth;
      const mine = await j.api("PATCH", `profiles?id=eq.${IDS.junior}`, { date_of_birth: yearsAgo(13) });
      await j.ctx.close();
      const p = await boot("parent");
      const set = await p.api("POST", "rpc/set_junior_birthday", { p_junior: IDS.junior, p_dob: yearsAgo(13) });
      const across = await p.api("POST", "rpc/set_junior_birthday", { p_junior: IDS.junior, p_dob: yearsAgo(19) });
      await p.ctx.close();
      const s = await boot("stranger");
      const theirs = await s.api("POST", "rpc/set_junior_birthday", { p_junior: IDS.junior, p_dob: yearsAgo(14) });
      await s.ctx.close();
      check("(d2) a junior's own correction is refused too, and an adult of her family makes it — on her side of 18 only; nobody outside the family can",
        refused(mine) && set.status === 200 && across.status >= 400 && /across 18/.test((across.body && across.body.message) || "")
          && theirs.status >= 400 && db.profiles[IDS.junior].date_of_birth === yearsAgo(13) && was !== yearsAgo(13),
        JSON.stringify({ mine: mine.status, set: set.status, across: [across.status, across.body && across.body.message], stranger: [theirs.status, theirs.body && theirs.body.message], dob: db.profiles[IDS.junior].date_of_birth }));
    }

    /* ---------- 2 · a coach writes for their own players, and nobody else's ---------- */
    {
      const { ctx, api } = await boot("stranger");
      const told = () => db.notifications.filter((n) => n.user_id === IDS.junior || n.user_id === IDS.parent).length;
      const before = told(), lessons = db.lessons.length;
      const kid = IDS.junior, me = IDS.stranger;
      const tries = [
        await api("POST", "lessons", { coach_id: me, player_id: kid, kind: "private", focus: "Hello", notes: "message me somewhere else" }),
        await api("POST", "lessons", { coach_id: me, group_name: "A group of mine", kind: "group", focus: "Hello" }),
        await api("POST", "drills", { coach_id: me, player_id: kid, title: "Do this" }),
        await api("POST", "tips", { coach_id: me, player_id: kid, title: "A tip" }),
        await api("POST", "bookings", { coach_id: me, player_id: kid, booking_date: inDays(3), start_time: "10:00 am", status: "confirmed" }),
        await api("POST", "competitions", { coach_id: me, player_id: kid, name: "Come to this", event_date: inDays(9) }),
        await api("POST", "recurring", { coach_id: me, player_id: kid, weekday: 2, start_time: "5:00 pm" }),
        await api("POST", "attendance_sessions", { coach_id: me, label: "A clinic of mine" }),
      ];
      check("(e) an account that is no coach writes nothing as one — no lesson, group, drill, tip, booking, competition, recurring slot or register for a child whose id it knows — and nobody is told",
        tries.every(refused) && db.lessons.length === lessons && told() === before && !db.drills.some((d) => d.coach_id === me) && !db.bookings.some((b) => b.coach_id === me),
        JSON.stringify(tries.map((r) => r.status)));
      await ctx.close();
    }
    {
      const { ctx, page, api, text, shot } = await boot("coach");
      const me = IDS.coach, liam = IDS.gone, toldLiam = () => db.notifications.filter((n) => n.user_id === liam).length;
      const before = toldLiam(), lessons = db.lessons.length;
      const tries = [
        await api("POST", "lessons", { coach_id: me, player_id: liam, kind: "private", focus: "One more" }),
        await api("POST", "drills", { coach_id: me, player_id: liam, title: "One more drill" }),
        await api("POST", "tips", { coach_id: me, player_id: liam, title: "One more tip" }),
        await api("POST", "bookings", { coach_id: me, player_id: liam, booking_date: inDays(6), start_time: "10:00 am" }),
        await api("POST", "lesson_media", { lesson_id: "1e000000-0000-4000-8000-00000000901d", kind: "video", storage_path: `${me}/1e000000-0000-4000-8000-00000000901d/9-new.mp4` }),
        await api("PATCH", "lessons?id=eq.1e000000-0000-4000-8000-00000000901d", { notes: "New words" }),
        await api("PATCH", "lessons?id=eq.1e000000-0000-4000-8000-00000000901d", { rating_requested: true }),
        await api("PATCH", "bookings?id=eq.b0000000-0000-4000-8000-00000000901e", { booking_date: inDays(7) }),
      ];
      const old = db.lessons.find((l) => l.id === "1e000000-0000-4000-8000-00000000901d"), bk = db.bookings.find((b) => b.id === "b0000000-0000-4000-8000-00000000901e");
      check("(f) a coach whose player has left puts nothing new in front of them: no lesson, drill, tip, booking, clip on an old lesson, new words on it, rating ask or moved lesson — and he is told nothing",
        tries.every(refused) && db.lessons.length === lessons && old.notes === "From before he left." && !old.rating_requested && bk.booking_date === inDays(3) && toldLiam() === before,
        JSON.stringify(tries.map((r) => r.status)));
      const mv = await page.evaluate(async ([sb, token, id, date]) => { const r = await fetch(`${sb}/rest/v1/rpc/move_booking`, { method: "POST", headers: { authorization: `Bearer ${token}`, apikey: "mock", "content-type": "application/json" }, body: JSON.stringify({ p_booking: id, p_date: date, p_time: "9:00 am" }) }); return { status: r.status, body: await r.json().catch(() => null) }; },
        [M.SB, M.session(db.users["coach@t.ie"], db).access_token, bk.id, inDays(8)]);
      check("(f2) …nor through move_booking, which says why", mv.status === 400 && mv.body && mv.body.message === "Liam is not on your roster any more. Call the lesson off instead." && bk.booking_date === inDays(3), JSON.stringify(mv));
      const mine = await api("POST", "lessons", { coach_id: me, player_id: IDS.adult, kind: "private", focus: "Putting" });
      const drill = await api("POST", "drills", { coach_id: me, player_id: IDS.junior, title: "Ten chips" });
      check("(g) for the players she has, everything is written as before, and they are told", mine.status === 201 && drill.status === 201
        && db.notifications.some((n) => n.user_id === IDS.adult && n.title === "Lesson logged") && db.notifications.some((n) => n.user_id === IDS.parent && /Saoirse has a new drill/.test(n.title)), JSON.stringify({ lesson: mine.status, drill: drill.status }));

      /* the home: To review is the clip from the player she has, not the one from the player who left */
      const t0 = await text(); await shot("02-coach-home");
      const tile = page.locator('[data-tour="today-review"]');
      const n = (await tile.count()) ? M.norm(await tile.first().innerText()) : "";
      check("(h) To review counts the clip from the player she has, not the unopened one from the player who left", /To review/.test(n) && /\b1\b/.test(n) && !/\b2\b/.test(n), n || t0.slice(0, 200));

      /* his old lesson, from her archive: an edit is refused in words, not in the database's */
      await M.click(page, "All lessons", 1100);
      /* the archive reads a player who has left with no name (lessons_view is security_invoker), so his lesson is found by what was worked on, the one Driving */
      const rowBtn = page.locator("button", { hasText: "Driving" }).filter({ hasText: "Fri 2 Oct" }).first();
      let said = "";
      if (await rowBtn.count()) {
        await rowBtn.click(); await page.waitForTimeout(1100);
        await page.locator('[aria-label="More"]').first().click(); await page.waitForTimeout(500);
        await page.getByRole("button", { name: "Edit", exact: true }).first().click(); await page.waitForTimeout(900);
        const area = page.locator("[data-sheet] textarea").last();
        await area.fill("New words for somebody who has left");
        await M.click(page, "Save changes", 1500);
        said = await text(); await shot("03-edit-refused");
      }
      check("(i) her edit of a lesson with the player who left is refused in a sentence — never the database's own words — and the lesson is as it was",
        said.includes(NOT_YOURS) && !/row-level|policy/i.test(said) && old.notes === "From before he left.", said ? said.slice(-240) : "the lesson's row was not found in All lessons");

      /* the lesson still in her diary with him is hers to call off, and that is all */
      const off = await api("PATCH", "bookings?id=eq.b0000000-0000-4000-8000-00000000901e", { status: "cancelled", cancel_reason: "No longer coaching" });
      check("(j) the lesson still in her diary with him is called off — the status and the reason — and he is told", off.status === 200 && bk.status === "cancelled" && bk.cancel_reason === "No longer coaching" && toldLiam() === before + 1,
        JSON.stringify({ s: off.status, status: bk.status, told: toldLiam() - before }));
      await ctx.close();
    }
    {
      const { ctx, api } = await boot("adult");
      const d = db.drills.find((x) => x.id === "d0000000-0000-4000-8000-0000000d4111");
      const words = await api("PATCH", `drills?id=eq.${d.id}`, { title: "Rewritten by the player" });
      const whose = await api("PATCH", `drills?id=eq.${d.id}`, { coach_id: IDS.stranger });
      const tick = await api("PATCH", `drills?id=eq.${d.id}`, { done: true });
      check("(k) a player's half of a drill is its tick: the words and the coach it names are refused, done is written", refused(words) && refused(whose) && tick.status === 200 && d.done === true && d.title === "Gate drill" && d.coach_id === IDS.coach,
        JSON.stringify({ words: words.status, whose: whose.status, tick: tick.status }));
      const clip = await api("POST", "lessons", { coach_id: IDS.coach, player_id: IDS.adult, kind: "private", focus: "My putting", sent_by: IDS.adult });
      check("(l) a player still sends their own coach a clip", clip.status === 201, JSON.stringify(clip.status));
      await ctx.close();
    }
    {
      const { ctx, api } = await boot("gone");
      const again = await api("POST", "lesson_media", { lesson_id: "1e000000-0000-4000-8000-00000000c11b", kind: "video", storage_path: `${IDS.gone}/1e000000-0000-4000-8000-00000000c11b/2-again.mp4` });
      check("(m) a new file on a clip once sent to a coach they have left is refused", refused(again), JSON.stringify(again.status));
      await ctx.close();
    }
    /* ---------- 3 · what is public, and what is not (nosca.sql section 13) ---------- */
    {
      const coachPic = `${IDS.coach}/avatar-1764930000000.jpg`, adultPic = `${IDS.adult}/avatar-1764930000001.jpg`;
      db.files.avatars[coachPic] = { size: 2048, type: "image/jpeg" }; db.files.avatars[adultPic] = { size: 2048, type: "image/jpeg" };
      const { ctx, page } = await boot("stranger");
      const tokenOf = (email) => M.session(db.users[email], db).access_token;
      /* the Storage API's own listing, as the app's client asks it */
      const list = (token, prefix) => page.evaluate(async ([sb, token, prefix]) => {
        const r = await fetch(`${sb}/storage/v1/object/list/avatars`, { method: "POST", headers: { ...(token ? { authorization: `Bearer ${token}` } : {}), apikey: "mock", "content-type": "application/json" }, body: JSON.stringify({ prefix, limit: 100, offset: 0 }) });
        let j = []; try { j = await r.json(); } catch (e) { /* no body */ }
        return (Array.isArray(j) ? j : []).map((x) => x.name);
      }, [M.SB, token, prefix]);
      const anon = [await list(null, ""), await list(null, IDS.coach)];
      const other = [await list(tokenOf("stranger@t.ie"), ""), await list(tokenOf("stranger@t.ie"), IDS.coach), await list(tokenOf("adult@t.ie"), IDS.coach)];
      const own = [await list(tokenOf("coach@t.ie"), ""), await list(tokenOf("coach@t.ie"), IDS.coach)];
      const served = await page.evaluate(async ([sb, p]) => (await fetch(`${sb}/storage/v1/object/public/avatars/${p}`)).status, [M.SB, coachPic]);
      check("(n) profile pictures are listed by nobody they do not belong to — not signed in, a stranger, another of the coach's players — while a person lists their own folder and a picture's own address still shows it",
        anon.every((x) => x.length === 0) && other.every((x) => x.length === 0) && own[0].join() === IDS.coach && own[1].join() === "avatar-1764930000000.jpg" && served === 200,
        JSON.stringify({ anon, other, own, served }));

      /* the public website's feedback box, posted with its public key and no sign-in */
      const post = (addr, body) => page.evaluate(async ([sb, addr, body]) => {
        const r = await fetch(`${sb}/rest/v1/pilot_feedback`, { method: "POST", headers: { apikey: "mock", authorization: "Bearer mock", "content-type": "application/json", prefer: "return=minimal", ...(addr ? { "x-forwarded-for": addr } : {}) }, body: JSON.stringify(body) });
        return r.status;
      }, [M.SB, addr, body]);
      const five = []; for (let i = 0; i < 5; i++) five.push(await post("203.0.113.50", { body: `A few words, ${i + 1}` }));
      const sixth = await post("203.0.113.50", { body: "And a sixth" });
      const elsewhere = await post("198.51.100.60", { body: "From somebody else" });
      const padded = await post("198.51.100.60", { body: "mine", who: "a:203.0.113.99" });
      const long = await post("198.51.100.60", { body: "x".repeat(2001) });
      const read = await page.evaluate(async ([sb]) => (await fetch(`${sb}/rest/v1/pilot_feedback?select=*`, { headers: { apikey: "mock", authorization: "Bearer mock" } })).status, [M.SB]);
      check("(o) the feedback box takes a few words and not a flood: five posts from one address in a day and the sixth is answered 429, somebody else still posts, a post carries nothing but its words, 2,000 characters at most, and nobody reads it",
        five.every((s) => s === 201) && sixth === 429 && elsewhere === 201 && padded === 401 && long === 400 && read === 401 && db.feedback.length === 6,
        JSON.stringify({ five, sixth, elsewhere, padded, long, read, kept: db.feedback.length }));
      await ctx.close();
    }
    check("(z) no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  } catch (e) {
    check("the script ran to the end", false, (e && e.stack) || e);
  } finally {
    await browser.close(); M.stopServer(server);
  }
  summary();
  process.exit(0);
})();
