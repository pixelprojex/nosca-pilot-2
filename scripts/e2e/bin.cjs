/* RECENTLY DELETED. A person deletes a lesson they did not teach — from
   its page, by a swipe on the list, or several by Select — and it leaves
   THEIR app (the list, the feed) for Recently deleted, thirty days, where
   it is restored or deleted now. It rides on their own preferences row
   (`binned`), the lesson row and the coach's record are never touched and
   nobody is told; a parent does the same on a child's lesson; a project
   without the column keeps it on the phone; nothing is cut at 320.
   Usage: node bin.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5400), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", coach2: "00000000-0000-4000-8000-0000000c0ac2", pupil: "00000000-0000-4000-8000-00000000pu91", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-00000000pa7e", junior: "00000000-0000-4000-8000-0000000jun10", long: "00000000-0000-4000-8000-00000000l0n9" };
const FAM = "00000000-0000-4000-8000-0000000fa111";
const L = { a: "1e000000-0000-4000-8000-00000000000a", b: "1e000000-0000-4000-8000-00000000000b", c: "1e000000-0000-4000-8000-00000000000c", d: "1e000000-0000-4000-8000-00000000000d", k: "1e000000-0000-4000-8000-00000000000e", k2: "1e000000-0000-4000-8000-00000000000f", n: "1e000000-0000-4000-8000-000000000010", t: "1e000000-0000-4000-8000-000000000011", g: "1e000000-0000-4000-8000-000000000012" };

function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  M.addFamily(db, { id: FAM, createdBy: IDS.parent });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  person("long", "long@t.ie", { role: "player", name: "Maximiliano Ó Súilleabháin", type: "adult", coachId: IDS.coach, dob: "1988-01-01" });
  M.addLesson(db, { id: L.a, coachId: IDS.coach, playerId: IDS.adult, date: "2026-11-20", focus: "Short game", subs: ["HI 16.4"], notes: "Keep it low.", unread: false });
  M.addLesson(db, { id: L.b, coachId: IDS.coach, playerId: IDS.adult, date: "2026-11-13", focus: "Driving", subs: ["HI 16.6"], notes: "Tee it higher.", unread: false });
  M.addLesson(db, { id: L.c, coachId: IDS.coach, playerId: IDS.adult, date: "2026-11-06", focus: "Putting", subs: ["HI 16.8"], notes: "Eyes over the ball.", unread: false });
  M.addLesson(db, { id: L.d, coachId: IDS.coach, playerId: IDS.adult, date: "2026-10-30", focus: "Bunker play", subs: ["HI 17.0"], notes: "Open the face.", unread: false });
  M.addLesson(db, { id: L.k, coachId: IDS.coach, playerId: IDS.junior, date: "2026-11-21", focus: "Chipping", subs: [], notes: "Soft hands.", unread: false });
  M.addLesson(db, { id: L.k2, coachId: IDS.coach, playerId: IDS.junior, date: "2026-11-14", focus: "Full swing", subs: [], notes: "Turn through.", unread: false });
  M.addLesson(db, { id: L.n, coachId: IDS.coach, playerId: IDS.long, date: "2026-11-19", focus: "Short game · Putting · Course management", subs: [], notes: "A long one.", unread: false });
  /* a coach who takes lessons from Niamh, and teaches one player of their own */
  person("coach2", "coach2@t.ie", { role: "coach", name: "Eoin Walsh", inviteCode: "ZX81AB", coachId: IDS.coach });
  person("pupil", "pupil@t.ie", { role: "player", name: "Aoife Nolan", type: "adult", coachId: IDS.coach2, dob: "1990-02-02" });
  M.addLesson(db, { id: L.t, coachId: IDS.coach, playerId: IDS.coach2, date: "2026-11-18", focus: "Course management", subs: [], notes: "Play to the fat side.", unread: false });
  M.addLesson(db, { id: L.g, coachId: IDS.coach2, playerId: IDS.pupil, date: "2026-11-17", focus: "Full swing", subs: [], notes: "Wider arc.", unread: false });
  /* the lists, so a row is there to swipe and to pick: Settings › Default view */
  [IDS.adult, IDS.parent, IDS.junior, IDS.long].forEach((id) => M.setPrefs(db, id, { default_view: "list" }));
  return db;
}

const { check, results, summary } = M.checker("bin");
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"], MONS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const dayOf = (d) => `${DAYS[d.getDay()]} ${d.getDate()} ${MONS[d.getMonth()]}`;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (db, role, width = 390) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  const rows = (page) => page.locator('[data-tour="lessons-row"]');
  const focusOf = async (page, sel = '[data-tour="lessons-row"]') => page.evaluate((q) => [...document.querySelectorAll(`${q} [data-focus]`)].map((e) => e.textContent.replace(/\s+/g, " ").trim()), sel);
  const binOf = (db, id) => ((db.prefs[id] || {}).binned) || null;
  const swipeAway = async (page, sel) => {
    const ok = await page.evaluate(async (q) => {
      const row = document.querySelector(q); if (!row) return false;
      const r = row.getBoundingClientRect(); const y = r.top + r.height / 2;
      const fire = (type, x) => row.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, composed: true, clientX: x, clientY: y, pointerId: 7, pointerType: "touch", isPrimary: true, button: 0, buttons: type === "pointerup" ? 0 : 1 }));
      const x0 = r.right - 16, travel = r.width * 0.8;
      fire("pointerdown", x0);
      for (let i = 1; i <= 16; i++) { fire("pointermove", x0 - (travel * i) / 16); await new Promise((res) => setTimeout(res, 16)); }
      fire("pointerup", x0 - travel);
      return true;
    }, sel);
    await page.waitForTimeout(1100);
    return ok;
  };
  /* nothing runs off the page, and no row's words are clipped */
  const fits = (page) => page.evaluate(() => {
    const w = document.documentElement.clientWidth; const bad = [];
    document.querySelectorAll('[data-tour="binned-row"], [data-tour="lessons-pick-row"], [data-tour="lessons-row"], [data-tour="lessons-binned"], [data-tour="lessons-delete-selected"], [data-tour="lesson-delete"], [data-tour="binned-restore"], [data-tour="lessons-select"]').forEach((el) => {
      const r = el.getBoundingClientRect(); if (r.width && (r.left < -0.5 || r.right > w + 0.5)) bad.push(`${el.getAttribute("data-tour")} ${Math.round(r.left)}–${Math.round(r.right)} of ${w}`);
      el.querySelectorAll("[data-focus], [data-sub], [data-row-label]").forEach((x) => { if (x.scrollWidth > x.clientWidth + 1) bad.push(`${el.getAttribute("data-tour")} cut: ${x.textContent.slice(0, 30)}`); });
    });
    return bad;
  });

  try {
    const db = freshDb();
    const lessonsBefore = db.lessons.length;
    /* ---------- a player deletes from the lesson's page ---------- */
    {
      const { ctx, page, text, shot } = await boot(db, "adult");
      check("(a) the player's Lessons list carries four rows and no Recently deleted door yet", (await rows(page).count()) === 4 && (await page.locator('[data-tour="lessons-binned"]').count()) === 0, String(await rows(page).count()));
      await rows(page).first().locator("button").first().click(); await page.waitForTimeout(1100);
      const del = page.locator('[data-tour="lesson-delete"]');
      check("(b) the lesson page ends on a quiet red Delete", (await del.count()) === 1 && /^Delete$/.test(M.norm(await del.innerText())), await text());
      await del.scrollIntoViewIfNeeded(); await page.waitForTimeout(300);
      await shot("01-lesson-delete");
      await del.click(); await page.waitForTimeout(900);
      const sheet = page.locator('[data-tour="lesson-delete-sheet"]');
      const st = M.norm(await sheet.innerText().catch(() => ""));
      check("(c) the sheet: Delete lesson · In Recently deleted for 30 days · Delete · Keep it", /Delete lesson/.test(st) && /In Recently deleted for 30 days/.test(st) && /Keep it/.test(st) && (await page.locator('[data-tour="lesson-delete-go"]').count()) === 1, st);
      await shot("02-delete-sheet");
      await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(500);
      const t1 = await text();
      check("(d) Delete: back on the list, the toast says Deleted · In Recently deleted for 30 days", /Deleted/.test(t1) && /In Recently deleted for 30 days/.test(t1) && (await page.locator('[data-tour="lesson-delete"]').count()) === 0, t1.slice(-200));
      await page.waitForTimeout(1900);
      const f1 = await focusOf(page);
      check("(e) the lesson is gone from the list: three rows, no Short game", f1.length === 3 && !f1.includes("Short game"), f1.join(" | "));
      const b1 = binOf(db, IDS.adult);
      check("(f) it rides on the player's own preferences row: binned [{ id, at }]", Array.isArray(b1) && b1.length === 1 && b1[0].id === L.a && !!b1[0].at && !b1[0].gone, JSON.stringify(b1));
      await page.waitForTimeout(700);
      check("(g) the lesson is deleted for both sides: the row stays, flagged, nothing is removed from the database, and the coach is told once", db.lessons.length === lessonsBefore && !!(db.lessons.find((l) => l.id === L.a) || {}).deleted_at && !db.deletes.some((d) => d.table === "lessons") && db.notifications.length === 1 && db.notifications[0].user_id === IDS.coach && / deleted a lesson$/.test(db.notifications[0].title) && /^Short game · /.test(db.notifications[0].body || ""), `${db.lessons.length} lessons, ${JSON.stringify(db.notifications.map((n) => [n.title, n.body]))}`);
      const door = page.locator('[data-tour="lessons-binned"]');
      check("(h) Recently deleted is a door under the list, carrying 1", (await door.count()) === 1 && /Recently deleted\s*1/.test(M.norm(await door.innerText())), await door.innerText().catch(() => ""));
      /* the feed */
      await page.locator('[data-tour="log-view"] button', { hasText: "Feed" }).first().click(); await page.waitForTimeout(1500);
      const tf = await text();
      check("(i) the feed runs over three lessons, the deleted one not among them", !/Short game/.test(tf) && /Driving/.test(tf), tf.slice(0, 200));
      await page.locator('[data-tour="log-view"] button', { hasText: "List" }).first().click(); await page.waitForTimeout(1200);
      /* the search and Progress read the same lessons, so it is out of both */
      try {
        await tap(page, '[aria-label="Search"]', 900);
        await page.locator("input").first().fill("Short"); await page.waitForTimeout(900);
        const ts = await text();
        await page.locator("input").first().fill("Driving"); await page.waitForTimeout(900);
        const ts2 = await text();
        check("(i2) the search finds the others and not the deleted one", !/Short game/.test(ts) && /Driving/.test(ts2), `${ts.slice(0, 120)} | ${ts2.slice(0, 120)}`);
        await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
        await tap(page, '[data-tour="profile-pill"], [aria-label="Your profile"]', 900);
        await tap(page, '[data-tour="sheet-progress"]', 1300);
        const tp = await text();
        check("(i3) Progress is read off the three that are left: the deleted one's area is not among what was worked on", !/Short game/.test(tp) && /Driving/.test(tp) && /Putting/.test(tp), tp.slice(0, 300));
      } catch (e) { check("(i4) the search and Progress could be read", false, String(e && e.message || e).slice(0, 300)); }
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      /* Recently deleted */
      await door.click(); await page.waitForTimeout(1000);
      const brow = page.locator('[data-tour="binned-row"]');
      const want = `Deleted ${dayOf(new Date(db.now()))} · 30 days left`;
      const sub = await page.evaluate(() => { const e = document.querySelector('[data-tour="binned-row"] [data-sub]'); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; });
      check(`(j) Recently deleted: the lesson's row, "${want}", Restore in the sport's colour`, (await brow.count()) === 1 && sub === want && /Short game/.test(await brow.innerText()) && (await page.locator('[data-tour="binned-restore"]').count()) === 1, `${sub} | ${M.norm(await text()).slice(0, 160)}`);
      await shot("03-recently-deleted");
      await page.locator('[data-tour="binned-restore"]').click(); await page.waitForTimeout(600);
      const t2 = await text();
      check("(k) Restore: the row goes, Nothing deleted, the toast says Restored", (await brow.count()) === 0 && /Nothing deleted/.test(t2) && /Restored/.test(t2), t2.slice(-160));
      check("(k2) …and the preferences row carries an empty list", JSON.stringify(binOf(db, IDS.adult)) === "[]", JSON.stringify(binOf(db, IDS.adult)));
      await page.waitForTimeout(700);
      check("(k3) …and Restore brings it back for the coach too: the flag is cleared", !(db.lessons.find((l) => l.id === L.a) || {}).deleted_at, JSON.stringify(db.lessons.find((l) => l.id === L.a)));
      await page.waitForTimeout(1500);
      await tap(page, '[aria-label="Back"]', 900);
      const f2 = await focusOf(page);
      check("(l) back on the list the lesson is back, four rows, the door gone", f2.length === 4 && f2.includes("Short game") && (await page.locator('[data-tour="lessons-binned"]').count()) === 0, f2.join(" | "));

      /* ---------- a swipe on the list ---------- */
      await swipeAway(page, '[data-tour="lessons-row"]');
      const f3 = await focusOf(page);
      check("(m) a swipe on a row deletes it with no sheet: three rows, the first gone, the door back", f3.length === 3 && !f3.includes(f2[0]) && (await page.locator('[data-tour="lessons-binned"]').count()) === 1 && (await page.locator('[data-tour="lesson-delete-sheet"]').count()) === 0, f3.join(" | "));
      /* put it back for Select */
      await page.locator('[data-tour="lessons-binned"]').click(); await page.waitForTimeout(900);
      await page.locator('[data-tour="binned-restore"]').click(); await page.waitForTimeout(2200);
      await tap(page, '[aria-label="Back"]', 900);

      /* ---------- Select ---------- */
      const sel = page.locator('[data-tour="lessons-select"]');
      check("(n) Select stands top right of the list", (await sel.count()) === 1 && /^Select$/.test(M.norm(await sel.innerText())), "");
      await sel.click(); await page.waitForTimeout(600);
      const key = page.locator('[data-tour="lessons-delete-selected"]');
      const picks = page.locator('[data-tour="lessons-pick-row"]');
      check("(o) picking: every row leads with a tick box, the header reads Done, the red key is asleep", (await picks.count()) === 4 && (await page.locator('[data-tour="lessons-pick-row"] [data-tick-box="off"]').count()) === 4 && /^Done$/.test(M.norm(await sel.innerText())) && (await key.isDisabled()), M.norm(await sel.innerText()));
      await picks.nth(1).locator("button").first().click(); await picks.nth(2).locator("button").first().click(); await page.waitForTimeout(400);
      check("(p) two ticked: the key reads Delete 2 and is awake", (await page.locator('[data-tour="lessons-pick-row"] [data-tick-box="on"]').count()) === 2 && /^Delete 2$/.test(M.norm(await key.innerText())) && !(await key.isDisabled()), M.norm(await key.innerText()));
      await shot("04-select");
      await key.click(); await page.waitForTimeout(900);
      const st2 = M.norm(await page.locator('[data-tour="lesson-delete-sheet"]').innerText().catch(() => ""));
      check("(q) the same sheet, for both: Delete 2 lessons", /Delete 2 lessons/.test(st2) && /In Recently deleted for 30 days/.test(st2), st2);
      await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(2400);
      const f4 = await focusOf(page);
      const b4 = binOf(db, IDS.adult) || [];
      check("(r) both go together: two rows left, picking over, the door carries 2, the row holds both ids", f4.length === 2 && (await picks.count()) === 0 && /Recently deleted\s*2/.test(M.norm(await page.locator('[data-tour="lessons-binned"]').innerText())) && b4.length === 2 && b4.every((b) => [L.b, L.c].includes(b.id)), `${f4.join(" | ")} ${JSON.stringify(b4)}`);

      /* ---------- delete now ---------- */
      await page.locator('[data-tour="lessons-binned"]').click(); await page.waitForTimeout(900);
      check("(s) Recently deleted lists both, with Restore all at the foot", (await page.locator('[data-tour="binned-row"]').count()) === 2 && (await page.locator('[data-tour="binned-restore-all"]').count()) === 1, "");
      const goneFocus = (await focusOf(page, '[data-tour="binned-row"]'))[0];
      await swipeAway(page, '[data-tour="binned-row"]');
      const b5 = binOf(db, IDS.adult) || [];
      check("(t) a swipe is Delete now: one row left, and the entry is marked gone for good", (await page.locator('[data-tour="binned-row"]').count()) === 1 && b5.filter((b) => b.gone).length === 1 && b5.length === 2, JSON.stringify(b5));
      await tap(page, '[aria-label="Back"]', 900);
      const f5 = await focusOf(page);
      check("(u) the one deleted for good stays out of the list, and the door carries 1", f5.length === 2 && !f5.includes(goneFocus) && /Recently deleted\s*1/.test(M.norm(await page.locator('[data-tour="lessons-binned"]').innerText())), f5.join(" | "));
      /* Settings › Storage */
      await tap(page, '[data-tour="profile-pill"], [aria-label="Your profile"]', 800);
      if (await page.locator('[data-tour="sheet-settings"]').count()) await tap(page, '[data-tour="sheet-settings"]', 900);
      await M.toSetting(page, "settings-binned");
      const srow = page.locator('[data-tour="settings-binned"]');
      const stxt = M.norm(await srow.innerText().catch(() => ""));
      check("(v) Settings › Storage carries Recently deleted with its count", (await srow.count()) === 1 && /Recently deleted/.test(stxt) && /1/.test(stxt), stxt);
      await srow.click().catch(() => {}); await page.waitForTimeout(900);
      check("(v2) …and it opens the same screen", (await page.locator('[data-tour="binned-row"]').count()) === 1, await text());
      await ctx.close();
    }

    /* ---------- the coach still has every lesson ---------- */
    {
      const { ctx, page, text } = await boot(db, "coach");
      await tap(page, '[data-tour="today-archive"]', 1200);
      const all = await page.evaluate(() => [...document.querySelectorAll("[data-focus]")].map((e) => e.textContent.replace(/\s+/g, " ").trim()));
      const hers = db.lessons.filter((l) => l.coach_id === IDS.coach).length;
      const gone = db.lessons.filter((l) => l.coach_id === IDS.coach && l.deleted_at).length;
      check("(w) the coach's All lessons no longer holds the lessons the player deleted: they are deleted for both", gone >= 1 && all.length === hers - gone && db.lessons.length === lessonsBefore, `${all.length} of ${hers}, ${gone} deleted: ${all.join(" | ")}`);
      const toldW = db.notifications.filter((n) => n.user_id === IDS.coach && / deleted a lesson$/.test(n.title)).length;
      check("(w2) …and the coach was told of each, with no Recently deleted of her own", toldW >= gone && !/Recently deleted/.test(await text()), `${toldW} told, ${gone} gone`);
      await ctx.close();
    }

    /* ---------- a parent on a child's lesson ---------- */
    {
      const { ctx, page, text, shot } = await boot(db, "parent");
      await tap(page, '[aria-label="Lessons"]', 1200);
      const f0 = await focusOf(page);
      check("(x) a parent's Lessons are the child's: two rows", f0.length === 2 && f0.includes("Chipping"), f0.join(" | "));
      await rows(page).first().locator("button").first().click(); await page.waitForTimeout(1100);
      await page.locator('[data-tour="lesson-delete"]').click(); await page.waitForTimeout(800);
      await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(2300);
      const f1 = await focusOf(page);
      const bp = binOf(db, IDS.parent) || [];
      check("(y) the parent deletes the child's lesson from its page: it leaves the parent's list for the parent's own bin", f1.length === 1 && !f1.includes(f0[0]) && bp.length === 1 && bp[0].id === L.k && !binOf(db, IDS.junior), `${f1.join(" | ")} ${JSON.stringify(bp)}`);
      await shot("05-parent-list");
      await ctx.close();
      const kid = await boot(db, "junior");
      const fk = await focusOf(kid.page);
      check("(z) the child's own app has lost it too: a parent's delete is for the whole family and the coach", fk.length === 1 && !fk.includes(f0[0]) && !!(db.lessons.find((l) => l.id === L.k) || {}).deleted_at, fk.join(" | "));
      await kid.ctx.close();
    }

    /* ---------- a coach on a lesson they took, and never on one they taught ---------- */
    {
      const { ctx, page, text } = await boot(db, "coach2");
      await tap(page, '[data-tour="today-archive"]', 1200);
      await page.locator("[data-focus]").first().click(); await page.waitForTimeout(1200);
      check("(ba) a lesson the coach taught carries no Delete into the bin: its own Delete stays behind the menu", (await page.locator('[data-tour="lesson-delete"]').count()) === 0 && /Full swing/.test(await text()), (await text()).slice(0, 160));
      await tap(page, '[aria-label="Back"]', 700); await tap(page, '[aria-label="Back"]', 700);
      await tap(page, '[aria-label="Your profile"]', 900);
      await M.toSetting(page, "settings-lessons-you-ve-taken");
      await tap(page, '[data-tour="settings-lessons-you-ve-taken"]', 1100);
      await page.locator("[data-focus]").first().click(); await page.waitForTimeout(1200);
      const t0 = await text();
      check("(bb) a lesson the coach TOOK opens as the player's page for it, with Delete at its foot", /Course management/.test(t0) && /Play to the fat side/.test(t0) && (await page.locator('[data-tour="lesson-delete"]').count()) === 1, t0.slice(0, 200));
      await page.locator('[data-tour="lesson-delete"]').click(); await page.waitForTimeout(800);
      await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(2300);
      const bc = binOf(db, IDS.coach2) || [];
      check("(bc) deleted: it is in the coach's own bin, gone from Lessons you've taken, and the lesson they taught is where it was", bc.length === 1 && bc[0].id === L.t && (await page.locator("[data-focus]").count()) === 0 && db.lessons.some((l) => l.id === L.t) && db.lessons.some((l) => l.id === L.g), `${JSON.stringify(bc)} ${(await text()).slice(0, 120)}`);
      await ctx.close();
    }

    /* ---------- a project whose SQL has not been re-run ---------- */
    {
      const db2 = freshDb(); db2.missingColumns = { preferences: ["binned"] };
      const { ctx, page, text } = await boot(db2, "adult");
      await rows(page).first().locator("button").first().click(); await page.waitForTimeout(1100);
      await page.locator('[data-tour="lesson-delete"]').click(); await page.waitForTimeout(800);
      await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(2600);
      const f1 = await focusOf(page);
      const kept = await page.evaluate((id) => localStorage.getItem(`nosca.binned.${id}`), IDS.adult);
      check("(aa) without the column the delete still works: three rows, the door there, kept on the phone", f1.length === 3 && (await page.locator('[data-tour="lessons-binned"]').count()) === 1 && /"id":"1e000000/.test(kept || ""), `${f1.length} ${kept}`);
      check("(ab) …the refused write was the column's", db2.posts.some((p) => p.table === "preferences" && p.refused), "");
      await page.reload({ waitUntil: "networkidle" }); await M.settle(page);
      const f2 = await focusOf(page);
      check("(ac) …and it holds through a fresh open of the app", f2.length === 3 && (await page.locator('[data-tour="lessons-binned"]').count()) === 1, String(f2.length));
      await page.locator('[data-tour="lessons-binned"]').click(); await page.waitForTimeout(900);
      await page.locator('[data-tour="binned-restore"]').click(); await page.waitForTimeout(2200);
      await tap(page, '[aria-label="Back"]', 900);
      check("(ad) …Restore brings it back there too", (await focusOf(page)).length === 4, "");
      await ctx.close();
    }

    /* ---------- nothing cut at 320 ---------- */
    {
      const db3 = freshDb();
      const { ctx, page, shot } = await boot(db3, "long", 320);
      const fs2 = await M.fingerFit(page, '[data-tour="lessons-select"]');
      check("(ag) at 320 Select answers 44 to a finger, on the screen", !!fs2 && fs2.onScreen && fs2.missed.length === 0, JSON.stringify(fs2));
      await rows(page).first().locator("button").first().click(); await page.waitForTimeout(1100);
      await page.locator('[data-tour="lesson-delete"]').scrollIntoViewIfNeeded();
      const bad0 = await fits(page);
      await page.locator('[data-tour="lesson-delete"]').click(); await page.waitForTimeout(800);
      await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(2300);
      const bad1 = await fits(page);
      await page.locator('[data-tour="lessons-binned"]').click(); await page.waitForTimeout(900);
      const bad2 = await fits(page);
      const sub = await page.evaluate(() => { const e = document.querySelector('[data-tour="binned-row"] [data-sub]'); return e ? e.textContent.replace(/\s+/g, " ").trim() : ""; });
      await shot("06-binned-320");
      check("(ae) at 320 nothing runs off the page or is cut: the lesson page's Delete, the door, the binned row whole with Restore", bad0.length + bad1.length + bad2.length === 0 && /^Deleted .* · 30 days left$/.test(sub), [...bad0, ...bad1, ...bad2, sub].join(" | "));
      /* every area and fact whole — no word broken inside itself beside Restore — and Restore 44 to a finger */
      const ff = await M.factsFit(page, '[data-tour="binned-row"]');
      const fr = await M.fingerFit(page, '[data-tour="binned-restore"]');
      check("(af) …the row's areas and its grey line are whole (no word broken), and Restore answers 44 to a finger on the screen", M.factsWhole(ff) && !!fr && fr.onScreen && fr.missed.length === 0, JSON.stringify({ ff: (ff || []).map((f) => ({ over: f.over, broken: f.broken, wordBroken: f.wordBroken, parts: f.parts })), fr }));

      await ctx.close();
    }

    /* ---------- the harness, with no account: the bin is the sitting's ---------- */
    {
      const ctx = await browser.newContext({ viewport: { width: 900, height: 1000 }, deviceScaleFactor: 1 });
      const page = await ctx.newPage();
      page.on("pageerror", (e) => errors.push(`harness: ${String(e.message || e)}`));
      let seen = "";
      try {
        await page.goto(`${BASE}/?demo`, { waitUntil: "load" });
        await page.waitForSelector("text=Scenarios", { timeout: 15000 });
        /* the toolbar's own Player: the seeded player, in the app */
        await page.locator("button", { hasText: /^Player$/ }).first().click(); await page.waitForTimeout(2500);
        const toList = page.locator('[data-tour="log-view"] button', { hasText: "List" }).first();
        if (await toList.count()) { await toList.click(); await page.waitForTimeout(1200); }
        const n0 = await rows(page).count();
        await rows(page).first().locator("button").first().click(); await page.waitForTimeout(1100);
        await page.locator('[data-tour="lesson-delete"]').click(); await page.waitForTimeout(800);
        await page.locator('[data-tour="lesson-delete-go"]').click(); await page.waitForTimeout(2300);
        const n1 = await rows(page).count();
        const door = (await page.locator('[data-tour="lessons-binned"]').count()) === 1;
        await page.locator('[data-tour="lessons-binned"]').click(); await page.waitForTimeout(900);
        const inBin = await page.locator('[data-tour="binned-row"]').count();
        await page.locator('[data-tour="binned-restore"]').click(); await page.waitForTimeout(2200);
        await page.locator('[aria-label="Back"]').first().click(); await page.waitForTimeout(900);
        const n2 = await rows(page).count();
        seen = `${n0} → ${n1} → ${n2}, door ${door}, in the bin ${inBin}`;
        check("(ah) the harness, with no account: a lesson deleted leaves the seeded list for Recently deleted, and Restore brings it back", n0 > 1 && n1 === n0 - 1 && door && inBin === 1 && n2 === n0, seen);
      } catch (e) { check("(ah) the harness, with no account: a lesson deleted leaves the seeded list for Recently deleted, and Restore brings it back", false, `${seen} ${String(e && e.message || e).slice(0, 300)}`); }
      await ctx.close();
    }

    /* ---------- a coach asks first; the player answers (29 November) ---------- */
    {
      const db3 = freshDb();
      const who = db3.profiles[IDS.adult].name.split(" ")[0], coachFirst = db3.profiles[IDS.coach].name.split(" ")[0];
      const la = () => db3.lessons.find((l) => l.id === L.a);
      const dots = "button:has(span.rounded-full + span.rounded-full + span.rounded-full)";
      const coachSheet = async (d) => {
        const c = await boot(d, "coach"); await tap(c.page, '[data-tour="today-archive"]', 1200);
        await c.page.locator("[data-focus]", { hasText: /^Short game$/ }).first().click(); await c.page.waitForTimeout(1200);
        await c.page.locator(dots).first().click(); await c.page.waitForTimeout(600);
        await c.page.locator("button", { hasText: "Delete this lesson" }).first().click(); await c.page.waitForTimeout(800);
        return c;
      };
      const playerPage = async () => {
        const p = await boot(db3, "adult");
        await p.page.locator('[data-tour="lessons-row"]', { has: p.page.locator("[data-focus]", { hasText: /^Short game$/ }) }).first().locator("button").first().click(); await p.page.waitForTimeout(1200);
        return p;
      };
      let c = await coachSheet(db3);
      const s0 = M.norm(await c.page.locator('[data-tour="lesson-ask-delete-sheet"]').innerText().catch(() => ""));
      check("(ca) a coach's Delete is an ask: the sheet names the player, says it is deleted for both once they say yes, and offers Ask and Keep it", /Delete lesson/.test(s0) && s0.includes(`${who} is asked first`) && /deleted for both once they say yes/.test(s0) && s0.includes(`Ask ${who}`) && /Keep it/.test(s0), s0);
      await c.shot("06-coach-ask");
      await c.page.locator('[data-tour="lesson-ask-delete"]').click(); await c.page.waitForTimeout(1500);
      const n1 = db3.notifications.filter((n) => n.user_id === IDS.adult);
      check("(cb) asked: nothing is deleted, the lesson carries the ask, the toast says Asked, and the player is told once — who asked, the lesson and its day", !!la().delete_asked_at && !la().deleted_at && db3.lessons.length === lessonsBefore && !db3.deletes.some((d) => d.table === "lessons") && n1.length === 1 && n1[0].title === `${coachFirst} asked to delete a lesson` && /^Short game · /.test(n1[0].body || "") && n1[0].data.id === L.a && /Asked/.test(await c.text()), JSON.stringify(n1.map((n) => [n.title, n.body])));
      await c.page.waitForTimeout(2600);
      check("(cc) the coach's page for it says it is waiting on the player", (await c.page.locator('[data-tour="lesson-delete-waiting"]').count()) === 1, (await c.text()).slice(0, 240));
      await c.ctx.close();
      let p = await playerPage();
      const banner = p.page.locator('[data-tour="lesson-delete-asked"]');
      const bt = M.norm(await banner.innerText().catch(() => ""));
      check("(cd) the player's page carries the ask: who asked, Keep and Delete, and no second Delete under it", bt.includes(`${coachFirst} asked to delete this lesson`) && /Keep/.test(bt) && /Delete/.test(bt) && (await p.page.locator('[data-tour="lesson-delete"]').count()) === 0, bt);
      const bad = await p.page.evaluate(() => { const w = document.documentElement.clientWidth; return [...document.querySelectorAll('[data-tour="lesson-delete-asked"], [data-tour="lesson-delete-asked"] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.width && (r.left < -0.5 || r.right > w + 0.5 || e.scrollWidth > e.clientWidth + 1); }).length; });
      check("(cd2) …nothing of it is cut or off the page", bad === 0, String(bad));
      await p.shot("07-player-asked");
      await p.page.locator('[data-tour="lesson-delete-keep"]').click(); await p.page.waitForTimeout(1600);
      const n2 = db3.notifications.filter((n) => n.user_id === IDS.coach);
      check("(ce) Keep: the ask is over, the lesson stays for both, the coach is told the player kept it, the asking notice is gone and the page is as it was", !la().delete_asked_at && !la().deleted_at && n2.length === 1 && / kept a lesson$/.test(n2[0].title) && db3.notifications.filter((n) => n.user_id === IDS.adult).length === 0 && (await banner.count()) === 0 && (await p.page.locator('[data-tour="lesson-delete"]').count()) === 1, JSON.stringify(db3.notifications.map((n) => n.title)));
      await p.ctx.close();
      c = await coachSheet(db3);
      await c.page.locator('[data-tour="lesson-ask-delete"]').click(); await c.page.waitForTimeout(1500);
      await c.ctx.close();
      p = await playerPage();
      await p.page.locator('[data-tour="lesson-delete-allow"]').click(); await p.page.waitForTimeout(800);
      await p.page.locator('[data-tour="lesson-delete-go"]').click(); await p.page.waitForTimeout(2400);
      const fp = await focusOf(p.page);
      check("(cf) Delete: the lesson is deleted for both — flagged in the database, the ask closed, out of the player's list and in Recently deleted", !!la().deleted_at && !la().delete_asked_at && !fp.includes("Short game") && (await p.page.locator('[data-tour="lessons-binned"]').count()) === 1 && db3.lessons.length === lessonsBefore, fp.join(" | "));
      await p.ctx.close();
      c = await boot(db3, "coach"); await tap(c.page, '[data-tour="today-archive"]', 1200);
      const fc = await c.page.evaluate(() => [...document.querySelectorAll("[data-focus]")].map((e) => e.textContent.replace(/\s+/g, " ").trim()));
      const told = db3.notifications.filter((n) => n.user_id === IDS.coach).map((n) => n.title);
      check("(cg) the coach's All lessons has lost it, and the coach is told the player deleted it", !fc.includes("Short game") && fc.length > 0 && told.some((x) => / deleted a lesson$/.test(x)) && db3.notifications.filter((n) => / asked to delete /.test(n.title)).length === 0, `${fc.join(" | ")} · ${told.join(" | ")}`);
      await c.ctx.close();
      /* a project whose SQL has not been re-run: the coach's own Delete sheet, as before */
      const db4 = freshDb(); db4.noLessonDelete = true;
      c = await coachSheet(db4);
      check("(ch) without the functions the coach keeps the old Delete sheet, never an ask that nothing would answer", (await c.page.locator('[data-tour="lesson-ask-delete-sheet"]').count()) === 0 && /Delete/.test(M.norm(await c.text())), (await c.text()).slice(0, 160));
      /* THE COACH'S OWN DELETE REALLY DELETES (5 December): the mock answered a lesson's delete with its row and
         removed nothing, so nothing here could see one. The row goes, its file's row with it, the file and its
         poster leave the bucket, the list loses it, and the player's too. */
      const clip = `${IDS.coach}/${L.a}/1-clip.mp4`;
      M.addMedia(db4, { lessonId: L.a, kind: "video", path: clip }); db4.files.media[`${clip}.jpg`] = { size: 10 };
      await c.page.locator("button", { hasText: /^Delete it$/ }).first().click(); await c.page.waitForTimeout(2200);
      const gone = db4.deletes.filter((d) => d.table === "storage:media").flatMap((d) => d.rows);
      const fc2 = await c.page.evaluate(() => [...document.querySelectorAll("[data-focus]")].map((e) => e.textContent.replace(/\s+/g, " ").trim()));
      check("(ci) Delete it removes the lesson for good: its row and its file's row gone, the file and its poster out of the bucket, the coach back on a list without it",
        !db4.lessons.some((l) => l.id === L.a) && !db4.media.some((m) => m.lesson_id === L.a) && gone.includes(clip) && gone.includes(`${clip}.jpg`) && !(clip in db4.files.media) && fc2.length > 0 && !fc2.includes("Short game"),
        `lesson ${db4.lessons.some((l) => l.id === L.a)} · media rows ${db4.media.filter((m) => m.lesson_id === L.a).length} · removed ${gone.map((g) => g.split("/").pop()).join(" ")} · list ${fc2.join(" | ")}`);
      await c.ctx.close();
      const p4 = await boot(db4, "adult");
      const pf = await p4.page.evaluate(() => [...document.querySelectorAll("[data-focus]")].map((e) => e.textContent.replace(/\s+/g, " ").trim()));
      check("(cj) …and it is gone from the player's lessons too", pf.length > 0 && !pf.includes("Short game"), pf.join(" | "));
      await p4.ctx.close();
    }

    check("(zz) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 500));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
