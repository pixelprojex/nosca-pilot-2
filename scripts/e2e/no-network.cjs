/* A WRITE WITH NO NETWORK, AND A DOUBLE TAP (5 December). The requests fail
   as a lost connection while the phone still believes it is online — a
   range, a lake, the far end of a yard — which is where a coach logs a
   lesson. What each commit says then, what is kept, and that the same tap
   made twice writes once:

   (a) the coach's Log it: the app's sentence, never the browser's
       ("TypeError: Failed to fetch"), whole in the toast at 390 and at 320;
       the log still open with its note; one lesson once the network is back
   (b) a message: the same sentence, never "Check you're still with this
       coach"; the words still in the box; sent once afterwards
   (c) a player's Request: the sentence, and the sheet back with its time
       and the note for the coach; one request with the note afterwards
   (d) the password behind Delete account: never "That password isn't right"
   (e) two clicks with no time between them — Log it, Send, Request and the
       register's Present — each write one row; Accept on a booking request
       tapped twice is one yes, with no "Couldn't confirm" after it
   (f) the app opened with no network after its hour-long token has run
       out: up on its kept copy within seconds, still the app once the
       library has said it could not renew, Offline said, never the sign-in
       page; the network back, the sign-in renews by itself and the app
       loads what it missed (the suite waits out the library's own clock:
       about two minutes)
   (g) Sign out with no network signs this phone out, and it stays so

   Usage: node no-network.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4386), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17" };
const SAID = "Couldn't reach the server. Check your connection and try again.";
const RAW = /TypeError|Failed to fetch|Load failed|NetworkError/i;
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
/* the half hour the clock is in, so a lesson is on now and the home offers its register */
const nowSlot = () => { const d = new Date(); const h = d.getHours(), m = d.getMinutes() < 30 ? 0 : 30; return `${h % 12 === 0 ? 12 : h % 12}:${pad(m)} ${h >= 12 ? "pm" : "am"}`; };
const weekdayAhead = () => { const d = new Date(); do { d.setDate(d.getDate() + 1); } while (d.getDay() === 0); return d; };

function freshDb({ onNow = false } = {}) {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  const all = ["9:00 am", "10:00 am", "11:00 am", "2:00 pm"];
  M.setPrefs(db, IDS.coach, { setup_done: true, availability: { days: { 0: all, 1: all, 2: all, 3: all, 4: all, 5: all, 6: [] }, duration: 45 } });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: "2026-09-20", focus: "Short game", notes: "Keep it low.", unread: false });
  if (onNow) M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: ymd(new Date()), time: nowSlot(), duration: 60 });
  return db;
}

const { check, summary } = M.checker("no-network");
const made = (db, table) => db.posts.filter((p) => p.table === table && !p.refused).reduce((n, p) => n + p.rows.length, 0);
/* every toast shown in the next few seconds, each once, with whether any of its words were cut */
const toasts = async (page, ms = 3400) => {
  const seen = []; const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const now = await page.evaluate(() => [...document.querySelectorAll("[data-toast]")].filter((el) => getComputedStyle(el).opacity !== "0").map((el) => {
      const line = el.querySelector("[data-toast-line], span.truncate");
      const cut = !!line && (line.scrollWidth > line.clientWidth + 1 || line.scrollHeight > line.clientHeight + 1);
      return { text: (el.innerText || "").trim().replace(/\s+/g, " "), cut, lines: line ? Math.round(line.getBoundingClientRect().height / parseFloat(getComputedStyle(line).lineHeight || "20")) : 0,
               inside: el.getBoundingClientRect().left >= 0 && el.getBoundingClientRect().right <= window.innerWidth };
    }).filter((x) => x.text)).catch(() => []);
    now.forEach((x) => { if (!seen.some((s) => s.text === x.text)) seen.push(x); });
    await page.waitForTimeout(110);
  }
  return seen;
};
const told = (list) => list.map((x) => `${x.text}${x.cut ? " [CUT]" : ""}`).join(" || ") || "(nothing said)";

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (db, role, width = 390) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height: width === 320 ? 640 : 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  const openLog = async (page, note) => {
    await tap(page, '[data-tour="quick"]', 900); await tap(page, '[data-tour="quick-log"]', 900);
    await page.locator('button[aria-label="Cian Murphy"]').first().click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Chipping", exact: true }).click(); await page.waitForTimeout(300);
    await page.fill('textarea[placeholder="Notes"]', note);
  };
  const logIt = (page) => page.getByRole("button", { name: "Log it", exact: true });

  try {
    /* ---------- (a) the coach logs a lesson with no network, at both widths ---------- */
    for (const width of [390, 320]) {
      const db = freshDb(); const { ctx, page, shot } = await boot(db, "coach", width);
      await openLog(page, "Logged from the far end of the range.");
      db.offline = true;
      await logIt(page).click(); await page.waitForTimeout(250); await shot(`a-${width}-log-no-network`);
      const seen = await toasts(page);
      const hit = seen.find((x) => x.text === SAID);
      check(`(a) Log it with no network says so in the app's words, never the browser's (${width})`, !!hit && !seen.some((x) => RAW.test(x.text)), told(seen));
      check(`(a2) …the sentence whole in the toast, on two lines at most and inside the screen (${width})`, !!hit && !hit.cut && hit.lines <= 2 && hit.inside, JSON.stringify(hit || seen));
      check(`(a3) …nothing was written, and the log is still open with its note (${width})`, made(db, "lessons") === 0 && (await page.locator('textarea[placeholder="Notes"]').inputValue().catch(() => "")) === "Logged from the far end of the range.", `${made(db, "lessons")} lessons`);
      db.offline = false; await page.waitForTimeout(400);
      await logIt(page).click(); await page.waitForTimeout(2500);
      const rows = db.lessons.filter((l) => l.notes === "Logged from the far end of the range.");
      check(`(a4) …and with the network back the same Log it writes the lesson, once (${width})`, rows.length === 1 && rows[0].player_id === IDS.adult && rows[0].focus === "Chipping", `${rows.length} rows`);
      await ctx.close();
    }

    /* ---------- (b) a message ---------- */
    {
      const db = freshDb(); const { ctx, page, shot } = await boot(db, "adult");
      await tap(page, '[aria-label="Chat"]', 900); await tap(page, '[data-tour="chat-row"]', 1000);
      const box = page.locator('[data-tour="thread-dock"] input, [data-tour="thread-dock"] textarea').first();
      const send = page.locator('[data-tour="thread-send"]').first();
      await box.fill("Running five minutes late"); db.offline = true;
      await send.click(); await page.waitForTimeout(250); await shot("b-message-no-network");
      const seen = await toasts(page);
      check("(b) a message with no network says the connection, never that the coach may have gone", seen.some((x) => x.text === SAID && !x.cut) && !seen.some((x) => /still with this coach/.test(x.text) || RAW.test(x.text)), told(seen));
      check("(b2) …and the words are still in the box, nothing written", (await box.inputValue()) === "Running five minutes late" && made(db, "messages") === 0, `${await box.inputValue()} · ${made(db, "messages")}`);
      db.offline = false; await page.waitForTimeout(400);
      await send.click(); await page.waitForTimeout(1800);
      check("(b3) …sent once when the network is back", db.messages.filter((m) => m.body === "Running five minutes late" && m.sender_id === IDS.adult).length === 1 && (await box.inputValue()) === "", `${db.messages.length} messages`);
      await ctx.close();
    }

    /* ---------- (c) a player's request ---------- */
    {
      const db = freshDb(); const { ctx, page, text, shot } = await boot(db, "adult");
      await tap(page, '[aria-label="Diary"]', 900);
      const d = weekdayAhead(); const dayWord = `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${d.getDate()}`;
      await page.getByRole("button", { name: "10:00 am", exact: true }).first().click(); await page.waitForTimeout(900);
      const head0 = M.norm(await page.locator("[data-sheet]").last().innerText().catch(() => ""));
      await page.locator('[data-tour="ask-note"] textarea').fill("Bunker play before the medal");
      db.offline = true;
      await page.getByRole("button", { name: "Request", exact: true }).click(); await page.waitForTimeout(250);
      const seen = await toasts(page); await shot("c-request-no-network");
      check("(c) a request with no network says so in the app's words", seen.some((x) => x.text === SAID && !x.cut) && !seen.some((x) => RAW.test(x.text)), told(seen));
      const sheet = page.locator("[data-sheet]").last();
      const back = M.norm(await sheet.innerText().catch(() => "")), note = await page.locator('[data-tour="ask-note"] textarea').inputValue().catch(() => "(no field)");
      check("(c2) …and the sheet is back as it was: the same day and time, the note for the coach still in it, nothing written", /10:00/.test(back) && back.slice(0, 12) === head0.slice(0, 12) && note === "Bunker play before the medal" && made(db, "bookings") === 0,
        `was "${head0.slice(0, 40)}" · back "${back.slice(0, 60)}" · note "${note}" · ${made(db, "bookings")} bookings · ${dayWord}`);
      db.offline = false; await page.waitForTimeout(400);
      await page.getByRole("button", { name: "Request", exact: true }).click().catch(() => {}); await page.waitForTimeout(2200);
      const asks = db.bookings.filter((b) => b.player_id === IDS.adult && b.status === "requested");
      check("(c3) …the same Request sends it once the network is back: one request at ten, with the note", asks.length === 1 && asks[0].start_time === "10:00 am" && asks[0].note === "Bunker play before the medal", JSON.stringify(asks.map((b) => [b.start_time, b.note])));
      check("(c4) …and the Diary says Asked", /Asked|Requested/.test(await text()), (await text()).slice(0, 160));
      await ctx.close();
    }

    /* ---------- (d) the password, with no network ---------- */
    {
      const db = freshDb(); const { ctx, page, text, shot } = await boot(db, "coach");
      await tap(page, 'button[aria-label="Your profile"]', 800); await tap(page, '[data-tour="settings-profile"]', 900);
      await page.locator('[data-tour="profile-delete"]').click(); await page.waitForTimeout(600);
      const pw = page.locator('input[type="password"]');
      await pw.first().fill("secret12"); db.offline = true;
      await page.locator("div.z-40").getByRole("button", { name: /Delete/ }).last().click(); await page.waitForTimeout(1500);
      const t = await text(); await shot("d-password-no-network");
      check("(d) the right password with no network is not called wrong: the sheet says the connection", !/isn't right/.test(t) && /Couldn't reach the server/.test(t) && db.alive && !db.rpcs.some((r) => r.fn === "delete_my_account"), t.slice(-200));
      db.offline = false;
      await ctx.close();
    }

    /* ---------- (e) two clicks with no time between them ---------- */
    {
      const db = freshDb(); const { ctx, page } = await boot(db, "coach");
      await openLog(page, "Tapped twice.");
      await logIt(page).dblclick(); await page.waitForTimeout(2800);
      check("(e) Log it tapped twice writes one lesson", db.lessons.filter((l) => l.notes === "Tapped twice.").length === 1, `${db.lessons.filter((l) => l.notes === "Tapped twice.").length}`);
      await ctx.close();
    }
    {
      const db = freshDb(); const { ctx, page } = await boot(db, "adult");
      await tap(page, '[aria-label="Chat"]', 900); await tap(page, '[data-tour="chat-row"]', 1000);
      await page.locator('[data-tour="thread-dock"] input, [data-tour="thread-dock"] textarea').first().fill("Tapped twice");
      await page.locator('[data-tour="thread-send"]').first().dblclick(); await page.waitForTimeout(1800);
      check("(e2) Send tapped twice writes one message", db.messages.filter((m) => m.body === "Tapped twice").length === 1, `${db.messages.length}`);
      await tap(page, '[aria-label="Back"]', 600); await tap(page, '[aria-label="Diary"]', 900);
      await page.getByRole("button", { name: "11:00 am", exact: true }).first().click(); await page.waitForTimeout(900);
      await page.getByRole("button", { name: "Request", exact: true }).dblclick(); await page.waitForTimeout(2200);
      check("(e3) Request tapped twice asks once", db.bookings.filter((b) => b.player_id === IDS.adult).length === 1, `${db.bookings.length}`);
      await ctx.close();
    }
    {
      const db = freshDb({ onNow: true }); const { ctx, page } = await boot(db, "coach");
      await page.getByRole("button", { name: "Register", exact: true }).first().click(); await page.waitForTimeout(900);
      await page.locator('[data-tour="register-in"]').first().dblclick(); await page.waitForTimeout(2400);
      check("(e4) Present tapped twice leaves one register with one mark", db.sessions.length === 1 && db.marks.length === 1 && db.marks[0].state === "in", `${db.sessions.length} registers, ${db.marks.length} marks`);
      await ctx.close();
    }

    {
      /* a request waiting on the coach's home: Accept tapped twice is one yes — it said "Booked" and then
         "Couldn't confirm that booking." about a lesson that was in the diary */
      const db = freshDb(); const asked = M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: ymd(weekdayAhead()), time: "10:00 am", status: "requested" });
      const { ctx, page } = await boot(db, "coach");
      await page.getByRole("button", { name: "Accept", exact: true }).first().dblclick(); const seen = await toasts(page, 3600);
      check("(e5) Accept tapped twice books it once and says nothing went wrong", (db.bookings.find((b) => b.id === asked.id) || {}).status === "confirmed" && seen.some((x) => /Booked/.test(x.text)) && !seen.some((x) => /Couldn't confirm/.test(x.text)), told(seen));
      await ctx.close();
    }

    /* a sign-in put on the phone ONCE — never by an init script, which writes it again on every reload and so
       undoes both what (f) does to it and what (g) takes away */
    const bootHeld = async (db, role) => {
      const u = Object.values(db.users).find((x) => x.id === IDS[role]);
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const page = await ctx.newPage(); await M.attach(page, db);
      page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
      await page.goto(`${BASE}/version.json`);
      await page.evaluate(([sess]) => { localStorage.setItem("nosca.auth", JSON.stringify(sess)); localStorage.setItem("nosca.seen." + sess.user.id, "1"); }, [M.session(u, db)]);
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
      return { ctx, page, text: () => M.rootText(page), shot };
    };

    /* ---------- (f) opened with no network after the hour-long token has run out ---------- */
    {
      const db = freshDb({ onNow: true }); const { ctx, page, text, shot } = await bootHeld(db, "coach");
      /* the last load is kept on the phone a moment after it lands */
      await page.waitForFunction(() => new Promise((res) => { const r = indexedDB.open("nosca-offline"); r.onerror = () => res(false);
        r.onsuccess = () => { try { const g = r.result.transaction("snapshots", "readonly").objectStore("snapshots").getAll(); g.onsuccess = () => { res((g.result || []).length > 0); r.result.close(); }; g.onerror = () => res(false); } catch (e) { res(false); } }; }), null, { timeout: 15000 }).catch(() => {});
      /* an hour and more later: the access token is spent, the sign-in itself still good */
      await page.evaluate(() => { const sess = JSON.parse(localStorage.getItem("nosca.auth")); sess.expires_at = Math.floor(Date.now() / 1000) - 4000; sess.expires_in = 3600; localStorage.setItem("nosca.auth", JSON.stringify(sess)); });
      db.offline = true; const t0 = Date.now();
      await page.reload({ waitUntil: "domcontentloaded" });
      /* the library is still trying to renew it: it backs off for most of half a minute before it answers anything */
      await page.waitForTimeout(8000); let t = await text(); await shot("f-offline-spent-token-8s");
      check("(f) opened with no network and a spent token, the app is up on its kept copy within seconds — never a white page waiting on the library", /Cian Murphy/.test(t) && /Today/.test(t) && !/Create account/.test(t), t.slice(0, 160) || "(a blank page)");
      /* …and the library has now given up and answered "no session" */
      await page.waitForTimeout(Math.max(0, 46000 - (Date.now() - t0))); t = await text(); await shot("f-offline-spent-token-46s");
      check("(f2) …and it is still the app once the library has said it could not renew — never the sign-in page — saying Offline, the sign-in still held",
        /Cian Murphy/.test(t) && !/Create account/.test(t) && /Offline/.test(t) && (await page.evaluate(() => !!localStorage.getItem("nosca.auth"))), `${t.slice(0, 90) || "(a blank page)"} … ${t.slice(-70)}`);
      /* the network back: the sign-in renews by itself, on the library's own clock, and what changed meanwhile arrives */
      M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: "2026-09-27", focus: "Putting", notes: "Logged from another phone.", unread: false });
      db.offline = false;
      await page.evaluate(() => { window.dispatchEvent(new Event("online")); });
      let fresh = false; for (let i = 0; i < 280 && !fresh; i++) { await page.waitForTimeout(500); fresh = db.auth.some((a) => a.grant === "refresh_token" && a.ok) && /All lessons\s*2\b/.test(await text()); }
      t = await text(); await shot("f-network-back");
      check("(f3) …with the network back the sign-in renews by itself and the app loads what it missed: Offline gone, nobody asked to sign in",
        fresh && !/Offline/.test(t) && !/Create account/.test(t), `${t.slice(0, 60)} … ${t.slice(-90)} · renewals ${db.auth.filter((a) => a.grant === "refresh_token").length} · ${Math.round((Date.now() - t0) / 1000)}s`);
      await ctx.close();
    }

    /* ---------- (g) Sign out with no network ---------- */
    {
      const db = freshDb(); const { ctx, page, text, shot } = await bootHeld(db, "coach");
      /* the face opens the account sheet for a coach too since 12 December (the renovation): Settings is its key */
      await M.toSettings(page, 800);
      db.offline = true;
      await page.locator('[data-tour="settings-signout"]').first().click().catch(() => {});
      let t = ""; for (let i = 0; i < 40; i++) { await page.waitForTimeout(400); t = await text(); if (/Create account/.test(t)) break; }
      await shot("g-signed-out-no-network");
      check("(g) Sign out with no network signs this phone out: the front door, and no sign-in left in its storage", /Create account/.test(t) && (await page.evaluate(() => !localStorage.getItem("nosca.auth"))), `${t.slice(0, 120) || "(a blank page)"} · held ${await page.evaluate(() => !!localStorage.getItem("nosca.auth"))}`);
      await page.reload({ waitUntil: "domcontentloaded" }); await page.waitForTimeout(4000);
      check("(g2) …and a reopen is still signed out", /Create account/.test(await text()) && (await page.evaluate(() => !localStorage.getItem("nosca.auth"))), (await text()).slice(0, 120) || "(a blank page)");
      db.offline = false;
      await ctx.close();
    }

    check("(z) no page errors", errors.filter((e) => !/vibrate/.test(e)).length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    console.log("RUN ERROR", e && e.stack || e); check("run completed", false, String(e && e.message || e));
  } finally { await browser.close(); M.stopServer(server); }
  const out = summary();
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(out, null, 2));
  process.exit(0);
})();
