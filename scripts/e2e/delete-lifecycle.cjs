/* WHAT ONE ACCOUNT'S DELETION DOES TO EVERYBODY ELSE, A COPY OF YOUR DATA, AND WHAT HAS GONE LEAVING THE PHONE
   (11 December, the design's part 3). One cast through one story:
     (a) a coach deletes outright only a lesson with no player; nobody deletes a booking row
     (b) a player's Download my data: one file of everything about them, and nothing of anybody else's
     (c) a downloaded lesson deleted for both sides leaves the phone at the next load
     (d) a player deletes: each coach told once, the lessons ahead between them cancelled
     (e) the last adult of a family with a junior deletes: the sheet says so; the junior and the coach are told; the
         child's sent clip still plays; the parent's line in the thread reads "Parent"
     (f) a coach deletes: the sheet says the players keep their lessons; a player keeps them and their clips under
         Former coach, is told once with the lessons ahead cancelled, and reads it in the bell
   Usage: node delete-lifecycle.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5501), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const ID = {
  k: "d4000001-0000-4000-8000-000000000001", l: "d4000002-0000-4000-8000-000000000002",
  p: "d4000003-0000-4000-8000-000000000003", q: "d4000004-0000-4000-8000-000000000004",
  a: "d4000005-0000-4000-8000-000000000005", j: "d4000006-0000-4000-8000-000000000006",
};
const L = { p: "1d000000-0000-4000-8000-000000000001", p2: "1d000000-0000-4000-8000-000000000002", q: "1d000000-0000-4000-8000-000000000003",
            j: "1d000000-0000-4000-8000-000000000004", s: "1d000000-0000-4000-8000-000000000005", g: "1d000000-0000-4000-8000-000000000006" };
const day = (n) => M.ymd(new Date(Date.now() + n * 86400000));
function freshDb() {
  const db = M.emptyDb();
  const user = (id, email) => M.addUser(db, { id, email });
  user(ID.k, "delia@t.ie"); user(ID.l, "rory@t.ie"); user(ID.p, "ollie@t.ie"); user(ID.q, "fintan@t.ie"); user(ID.a, "maeve@t.ie"); user(ID.j, "isla@t.ie");
  const fam = M.addFamily(db, { name: null, createdBy: ID.a });
  M.addProfile(db, { id: ID.k, role: "coach", name: "Delia Fenwick", sport: "golf" });
  M.addProfile(db, { id: ID.l, role: "coach", name: "Rory Tansey", sport: "golf" });
  M.addProfile(db, { id: ID.p, role: "player", name: "Ollie Brannock", type: "adult", coachId: ID.k, dob: "1991-04-04" });
  M.addProfile(db, { id: ID.q, role: "player", name: "Fintan Vale", type: "adult", coachId: ID.k, dob: "1988-08-08" });
  M.addProfile(db, { id: ID.a, role: "player", name: "Maeve Corrib", type: "parent", familyId: fam.id, dob: "1982-02-02" });
  M.addProfile(db, { id: ID.j, role: "player", name: "Isla Corrib", type: "junior", coachId: ID.k, familyId: fam.id, dob: "2014-03-03" });
  M.addLink(db, { playerId: ID.p, coachId: ID.l }); M.addLink(db, { playerId: ID.q, coachId: ID.l });
  M.setPrefs(db, ID.k, { player_notes: { [ID.p]: "Grips too tight", [ID.q]: "Left-handed" } });
  M.addLesson(db, { id: L.p, coachId: ID.k, playerId: ID.p, date: day(-12), focus: "Short game" });
  M.addMedia(db, { lessonId: L.p, kind: "video", path: `${ID.k}/${L.p}/1-clip.mp4` });
  M.addLesson(db, { id: L.p2, coachId: ID.l, playerId: ID.p, date: day(-11), focus: "Putting" });
  M.addLesson(db, { id: L.q, coachId: ID.k, playerId: ID.q, date: day(-10), focus: "Pitching" });
  M.addMedia(db, { lessonId: L.q, kind: "video", path: `${ID.k}/${L.q}/2-clip.mp4` });
  M.addLesson(db, { id: L.j, coachId: ID.k, playerId: ID.j, date: day(-9), focus: "Full swing" });
  M.addLesson(db, { id: L.s, coachId: ID.k, playerId: ID.j, sentBy: ID.a, date: day(-8), focus: "Practice" });
  M.addMedia(db, { lessonId: L.s, kind: "video", path: `${ID.a}/${L.s}/3-sent.mp4` });
  M.addLesson(db, { id: L.g, coachId: ID.k, groupName: "Saturday squad", date: day(-7), focus: "Chipping" });
  M.addBooking(db, { coachId: ID.k, playerId: ID.p, date: day(1), time: "10:00 am" });
  M.addBooking(db, { coachId: ID.k, playerId: ID.p, date: day(8), time: "10:00 am" });
  M.addBooking(db, { coachId: ID.l, playerId: ID.p, date: day(2), time: "11:00 am" });
  M.addBooking(db, { coachId: ID.k, playerId: ID.q, date: day(3), time: "9:00 am" });
  M.addBooking(db, { coachId: ID.k, playerId: ID.j, date: day(4), time: "4:00 pm" });
  M.addMessage(db, { coachId: ID.k, playerId: ID.j, senderId: ID.k, body: "See you Saturday" });
  M.addMessage(db, { coachId: ID.k, playerId: ID.j, senderId: ID.a, body: "Can Isla come at four?" });
  return db;
}
const { check, summary } = M.checker("delete-lifecycle");
const gone = (db, uid) => db.notifications.filter((n) => n.user_id === uid && n.kind === "gone").map((n) => `${n.title} · ${n.body || "-"}`);

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const db = freshDb();
  const boot = async (email, { width = 390, height = 844 } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true });
    const page = await ctx.newPage(); page.on("pageerror", (e) => errors.push(`${email}: ${String(e.message || e)}`));
    await M.attach(page, db); await M.injectSession(page, M.session(db.users[email], db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx, page, text: () => M.rootText(page), shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const rest = (page, email, method, pathQ) => page.evaluate(async ([url, tok, m]) => { const r = await fetch(url, { method: m, headers: { Authorization: `Bearer ${tok}`, apikey: "mock", Prefer: "return=representation" } }); return { status: r.status, body: await r.json().catch(() => null) }; },
    [`${M.SB}/rest/v1/${pathQ}`, M.session(db.users[email], db).access_token, method]);
  /* the storage SELECT policy, asked as somebody: a signed address, or the refusal */
  const signAs = (page, email, p) => page.evaluate(async ([url, tok, pth]) => (await fetch(url, { method: "POST", headers: { Authorization: `Bearer ${tok}`, apikey: "mock", "content-type": "application/json" }, body: JSON.stringify({ paths: [pth] }) })).json(),
    [`${M.SB}/storage/v1/object/sign/media`, M.session(db.users[email], db).access_token, p]);
  /* You → Account → Delete account → the sheet's words → the password */
  const toDeleteSheet = async (page) => {
    await M.tap(page, 'button[aria-label="Your profile"]', 900);
    if (await page.locator('[data-tour="sheet-account"]').count()) { await M.tap(page, '[data-tour="sheet-account"]', 900); }
    else if (await page.locator('[data-tour="settings-profile"]').count()) await M.tap(page, '[data-tour="settings-profile"]', 900);
    await page.locator('[data-tour="profile-delete"]').click(); await page.waitForTimeout(700);
    return M.norm(await page.locator("div.z-40").last().innerText().catch(() => ""));
  };
  const confirmDelete = async (page) => { await page.locator('input[type="password"]').first().fill("secret12"); await page.locator("div.z-40").getByRole("button", { name: /Delete/ }).last().click(); await page.waitForTimeout(3000); };
  try {
    /* (a) the coach's direct delete, through the API as the coach */
    {
      const c = await boot("delia@t.ie");
      const own = await rest(c.page, "delia@t.ie", "DELETE", `lessons?id=eq.${L.p}`);
      const grp = await rest(c.page, "delia@t.ie", "DELETE", `lessons?id=eq.${L.g}`);
      const bk = await rest(c.page, "delia@t.ie", "DELETE", `bookings?coach_id=eq.${ID.k}`);
      check("(a) a coach cannot delete a player's lesson outright (that is the ask) — a group's lesson with no player, yes — and nobody deletes a booking row",
        Array.isArray(own.body) && own.body.length === 0 && db.lessons.some((l) => l.id === L.p) && grp.body.length === 1 && !db.lessons.some((l) => l.id === L.g)
          && bk.body.length === 0 && db.bookings.filter((b) => b.coach_id === ID.k).length === 4, JSON.stringify([own, grp.body.length, bk.body.length]));
      await c.ctx.close();
    }
    /* (b) Download my data, (c) a downloaded lesson deleted for both leaves the phone, (d) the player deletes */
    {
      const p = await boot("ollie@t.ie");
      await M.toSetting(p.page, "settings-export").catch(() => false);
      if (!(await p.page.locator('[data-tour="settings-export"]').count())) { await M.tap(p.page, 'button[aria-label="Your profile"]', 900); await M.tap(p.page, '[data-tour="sheet-settings"]', 900); await M.toSetting(p.page, "settings-export"); }
      for (const w of [390, 320]) { await p.page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); await p.page.waitForTimeout(300); await p.shot(`b-privacy-${w}`); }
      await p.page.setViewportSize({ width: 390, height: 844 });
      const [dl] = await Promise.all([p.page.waitForEvent("download", { timeout: 15000 }).catch(() => null), p.page.locator('[data-tour="settings-export"]').first().click()]);
      let file = null; if (dl) { const fp = await dl.path(); file = { name: dl.suggestedFilename(), json: JSON.parse(fs.readFileSync(fp, "utf8")) }; }
      const ids = file ? (file.json.lessons || []).map((l) => l.id).sort() : [];
      check("(b) Download my data saves nosca-data-ollie-<date>.json: the profile, the address, both lessons with their files, the bookings — nothing of the coach's notes or anybody else's lessons",
        !!file && /^nosca-data-ollie-\d{4}-\d{2}-\d{2}\.json$/.test(file.name) && file.json.profile.name === "Ollie Brannock" && file.json.email === "ollie@t.ie"
          && JSON.stringify(ids) === JSON.stringify([L.p, L.p2].sort()) && file.json.lessons.find((l) => l.id === L.p).files.length === 1 && file.json.bookings.length === 3
          && !JSON.stringify(file.json).includes("Grips too tight") && !JSON.stringify(file.json).includes("Pitching"), file ? `${file.name} ${ids.join(",")}` : "no download");
      /* the phone keeps a lesson, then its player deletes it for both on another phone */
      await M.tap(p.page, '[aria-label="Home"]', 900);
      await p.page.getByRole("button", { name: "Download Short game" }).first().click().catch(() => {});
      const held = () => p.page.evaluate((id) => new Promise((res) => { const r = indexedDB.open("nosca-offline"); r.onerror = () => res(null); r.onsuccess = () => { const g = r.result.transaction("lessons", "readonly").objectStore("lessons").get(id); g.onsuccess = () => res(!!g.result); g.onerror = () => res(null); }; }), L.p);
      let was = false; for (let i = 0; i < 30 && !was; i++) { was = await held(); if (!was) await p.page.waitForTimeout(400); }
      db.lessons.find((l) => l.id === L.p).deleted_at = new Date().toISOString();
      await p.page.reload({ waitUntil: "networkidle" }); await M.settle(p.page);
      let still = true; for (let i = 0; i < 20 && still; i++) { still = await held(); if (still) await p.page.waitForTimeout(400); }
      check("(c) a downloaded lesson deleted for both sides leaves the phone at the next load that reached the server", was === true && still === false, `before ${was} after ${still}`);
      db.lessons.find((l) => l.id === L.p).deleted_at = null;
      const words = await toDeleteSheet(p.page);
      check("(d) the player's sheet says the lessons go, the lessons ahead are cancelled and the coach is told", /Your lessons, videos, messages and drills are removed for good\. Lessons ahead are cancelled and your coach is told\./.test(words), words.slice(0, 200));
      await confirmDelete(p.page);
      check("(d) a player deletes: each coach told once — 'Ollie Brannock left Nosca' with the lessons ahead between them — no notice a lesson, the lessons gone, and off the coach's notes",
        JSON.stringify(gone(db, ID.k)) === JSON.stringify(["Ollie Brannock left Nosca · 2 lessons ahead cancelled"]) && JSON.stringify(gone(db, ID.l)) === JSON.stringify(["Ollie Brannock left Nosca · 1 lesson ahead cancelled"])
          && !db.notifications.some((n) => [ID.k, ID.l].includes(n.user_id) && n.kind === "booking") && !db.lessons.some((l) => l.player_id === ID.p) && !(ID.p in db.prefs[ID.k].player_notes),
        JSON.stringify([gone(db, ID.k), gone(db, ID.l)]));
      await p.ctx.close();
    }
    /* (e) the last adult of a family with a junior */
    {
      const a = await boot("maeve@t.ie");
      const words = await toDeleteSheet(a.page);
      for (const w of [390, 320]) { await a.page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); await a.page.waitForTimeout(300); await a.shot(`e-sheet-${w}`); }
      check("(e) the last adult's sheet: what was sent for a child stays the child's, and Isla would have nobody looking after the account",
        /What you sent for a child stays the child's/.test(words) && /Isla would have nobody looking after the account\./.test(words) && (await a.page.locator('[data-tour="delete-last-adult"]').count()) === 1, words.slice(0, 260));
      await confirmDelete(a.page);
      check("(e) the junior and the junior's coach are told; the clip sent for the child stays with its file; the parent's line stays with nobody behind it",
        JSON.stringify(gone(db, ID.j)) === JSON.stringify(["Maeve Corrib left Nosca · Your family has no adult in it now"]) && JSON.stringify(gone(db, ID.k)).includes("Isla Corrib's parent left Nosca · No adult looks after Isla's account now")
          && db.lessons.some((l) => l.id === L.s && l.sent_by === null) && !!db.files.media[`${ID.a}/${L.s}/3-sent.mp4`] && db.messages.some((m) => m.body === "Can Isla come at four?" && m.sender_id === null), JSON.stringify([gone(db, ID.j), gone(db, ID.k)]));
      await a.ctx.close();
      const c = await boot("delia@t.ie");
      const signed = await signAs(c.page, "isla@t.ie", `${ID.a}/${L.s}/3-sent.mp4`);
      check("(e) the child's sent clip still plays: signed for the child, whose parent's account has gone", Array.isArray(signed) && !!signed[0] && !!signed[0].signedURL, JSON.stringify(signed));
      await M.tap(c.page, '[aria-label="Chat"]', 900);
      const list = await c.text();
      await c.page.locator("button", { hasText: "Isla Corrib" }).first().click(); await c.page.waitForTimeout(1200);
      const thread = await c.text();
      check("(e) the coach's Chat and thread read the parent's line as 'Parent', never the child's", /Parent: Can Isla come at four\?/.test(list) && /Parent/.test(thread) && /Can Isla come at four\?/.test(thread), `${list.slice(0, 160)} | ${thread.slice(0, 200)}`);
      const j = await boot("isla@t.ie");
      if (await j.page.locator('[aria-label="Family"]').count()) await M.tap(j.page, '[aria-label="Family"]', 1000);
      const fam = await j.text();
      const said = (await j.page.locator('[data-tour="family-no-adult"]').count()) === 1;
      await M.tap(j.page, '[data-tour="family-settings"]', 1000);
      const code = (await j.page.locator('[data-tour="family-no-adult-code"]').count()) === 1 && (await j.page.locator('[data-tour="family-code"]').count()) === 1;
      for (const w of [390, 320]) { await j.page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); await j.page.waitForTimeout(300); await j.shot(`e-junior-family-${w}`); }
      check("(e) the junior's Family says nobody looks after the account now, and Manage shows the family's code so a parent can join", said && code, fam.slice(0, 200));
      await j.ctx.close();
      /* (f) the coach deletes */
      await M.back(c.page);
      const cw = await toDeleteSheet(c.page);
      for (const w of [390, 320]) { await c.page.setViewportSize({ width: w, height: w === 320 ? 568 : 844 }); await c.page.waitForTimeout(300); await c.shot(`f-sheet-${w}`); }
      check("(f) the coach's sheet says the players keep the lessons, under Former coach, and what goes", /Your players keep the lessons you taught them, with their notes and videos, under Former coach\./.test(cw) && /notes on players, drills, tips and groups are removed/.test(cw), cw.slice(0, 260));
      await confirmDelete(c.page);
      await c.ctx.close();
    }
    {
      check("(f) a coach deletes: the player is told once — 'Your lessons stay with you · 1 lesson ahead cancelled' — and the lessons stay with their files under no coach",
        JSON.stringify(gone(db, ID.q)) === JSON.stringify(["Delia Fenwick left Nosca · Your lessons stay with you · 1 lesson ahead cancelled"])
          && db.lessons.some((l) => l.id === L.q && l.coach_id === null) && db.media.some((m) => m.lesson_id === L.q) && !db.bookings.some((b) => b.coach_id === ID.k), JSON.stringify(gone(db, ID.q)));
      const q = await boot("fintan@t.ie");
      await M.tap(q.page, '[aria-label="Alerts"]', 1000);
      const bell = await q.text();
      check("(f) the bell reads it: 'Delia Fenwick left Nosca'", /Delia Fenwick left Nosca/.test(bell) && /Your lessons stay with you/.test(bell), bell.slice(0, 200));
      await M.back(q.page);
      const seg = q.page.locator('button[aria-label="List"]'); if (await seg.count()) { await seg.first().click(); await q.page.waitForTimeout(800); }
      await q.page.locator("button", { hasText: "Pitching" }).first().click().catch(() => {}); await q.page.waitForTimeout(1500);
      const page = await q.text();
      const clip = await signAs(q.page, "fintan@t.ie", `${ID.k}/${L.q}/2-clip.mp4`);
      check("(f) the player keeps the lesson and its clip under Former coach, never the coach they have now", /Pitching/.test(page) && /Former coach/.test(page) && !/Rory Tansey/.test(page) && !!clip[0] && !!clip[0].signedURL, `${page.slice(0, 240)} | ${JSON.stringify(clip)}`);
      await q.shot("f-former-coach-390");
      await q.ctx.close();
    }
    /* two days on, the sweep: the files a row still names stay, the rest go */
    {
      const was = db.now; db.now = () => was() + 49 * 3600000; db.sweep(); db.now = was;
      check("two days on, the sweep keeps every file a row still names — the players' clips in the deleted coach's folder, the child's clip in the deleted parent's",
        !!db.files.media[`${ID.k}/${L.q}/2-clip.mp4`] && !!db.files.media[`${ID.a}/${L.s}/3-sent.mp4`] && !db.files.media[`${ID.k}/${L.p}/1-clip.mp4`], Object.keys(db.files.media).join(" "));
    }
    check("no page errors", errors.filter((e) => !/vibrate/.test(e)).length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    console.log("RUN ERROR", e && e.stack || e); check("run completed", false, String(e && e.message || e));
  } finally { await browser.close(); M.stopServer(server); }
  const out = summary();
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(out, null, 2));
  process.exit(0);
})();
