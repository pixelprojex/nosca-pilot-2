/* WHOSE ROW IT IS (5 December). A rule the database keeps and the mock
   mirrors (nosca.sql section 12), asked here the way a browser asks it —
   with a person's own sign-in, straight at the API — and then through the
   app's own Account page: a person changes their own details, never what
   they are. Not their role, their account type or an invite code, and no
   date of birth that would move them across eighteen.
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
    {
      const { ctx, api } = await boot("dara");
      const me = `profiles?id=eq.${IDS.dara}`; const was = db.profiles[IDS.dara].date_of_birth;
      const up = await api("PATCH", me, { date_of_birth: "1990-01-01" });
      const none = await api("PATCH", me, { date_of_birth: null });
      const within = await api("PATCH", me, { date_of_birth: yearsAgo(16) });
      check("(d) somebody under 18 by their date alone cannot write an adult's year, or no date at all, and still corrects the date on their own side",
        refused(up) && refused(none) && within.status === 200 && db.profiles[IDS.dara].date_of_birth === yearsAgo(16) && was !== yearsAgo(16) && M.juniorRow(db.profiles[IDS.dara], db.now()),
        JSON.stringify({ up: up.status, none: none.status, within: within.status, dob: db.profiles[IDS.dara].date_of_birth }));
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
