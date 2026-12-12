/* SEED SWEEP — signs in as each role (session injected, so it does not
   depend on the sign-in screens), crawls the interface by tapping what is
   visible, then walks straight to the newer screens (family, its
   settings, the profile, alerts, requests, a player's file), and checks
   every rendered screen for seeded names, numbers, emails and codes.
   Usage: node seed-sweep.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4190), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

/* people in the mock; every name here is allowed to appear for the role that owns it */
const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d", eoin: "00000000-0000-4000-8000-000000e01e01",
              fresh: "00000000-0000-4000-8000-0000000f4e51", alone: "00000000-0000-4000-8000-0000000a10e0" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";
const SUPPORT = "help@nosca.ie";   // the configured support address, shown on Help
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  person("eoin", "eoin@t.ie", { role: "player", name: "Eoin Walsh", type: "adult", dob: "1994-06-06" });
  /* WHERE THE SWEEP WAS BLIND (5 December): every role it walked was somebody settled in — a coach with a roster,
     players with a coach. Two more people, crawled the same way with nothing to reach on purpose: a coach who
     signed up a minute ago (no preferences row, so "set yourself up" and every first-run empty screen), and a
     player whose coach has gone (the no-coach screens, with a lesson and a notice still behind them). */
  person("fresh", "fresh@t.ie", { role: "coach", name: "Dara Quinn", inviteCode: "FR3SH2", established: false });
  person("alone", "alone@t.ie", { role: "player", name: "Fiadh Brennan", type: "adult", dob: "1996-03-03" });
  const old = M.addLesson(db, { coachId: IDS.coach, playerId: IDS.alone, date: "2026-07-14", focus: "Chipping", notes: "From before she left." });
  M.addNotification(db, { userId: IDS.alone, kind: "lesson", title: "Lesson logged", body: "Chipping · Niamh Byrne", data: { screen: "lesson", id: old.id } });
  M.addRequest(db, { playerId: IDS.eoin, coachId: IDS.coach, notify: true });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.junior, date: "2026-08-28", focus: "Putting", notes: "Left hand a touch stronger." });
  /* a live group, so the roster's Groups half and the group's page are swept */
  M.setPrefs(db, IDS.coach, { groups: [{ id: "g1", name: "Saturday clinic", members: ["Cian Murphy", "Saoirse Kelly"], memberIds: [IDS.adult, IDS.junior], day: 5, time: "10:00 am", weeks: 6, sport: "golf" }] });
  return db;
}
const allowedFor = { coach: ["Niamh Byrne", "Cian Murphy", "Saoirse Kelly", "Orla Kelly", "Eoin Walsh", "QW7X2M"], adult: ["Cian Murphy", "Niamh Byrne"], parent: ["Orla Kelly", "Saoirse Kelly", "Niamh Byrne"], junior: ["Saoirse Kelly", "Orla Kelly", "Niamh Byrne"], fresh: ["Dara Quinn", "FR3SH2"], alone: ["Fiadh Brennan", "Niamh Byrne"] };
/* The coach's home names today. Two of the seeded strings are the
   harness's own fixed date — "Friday 24" and "24 Jul" — so on the 24th
   of July, and on any Friday the 24th, a real account legitimately
   renders them and this sweep would call it a leak. Whatever today
   actually is, is allowed; every other date is not. */
const DOW = ["Monday","Tuesday","Wednesday","Thursday","Friday","Saturday","Sunday"];
const MONTHS_FULL = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const NOW = new Date();
const TODAY_LINE = `${DOW[(NOW.getDay() + 6) % 7]} ${NOW.getDate()} ${MONTHS_FULL[NOW.getMonth()]}`;
Object.keys(allowedFor).forEach((r) => {
  M.SEEDED.forEach((sd) => { if (TODAY_LINE.includes(sd)) allowedFor[r].push(sd); });
});
/* the screens added with families, requests, notifications and the profile — each must be reached and read clean */
const TARGETS = {
  /* the face opens the account sheet for a coach too since 12 December (the renovation): Alerts and Settings are its keys */
  coach: [["requests", ['[data-tour="today-requests"]'], /Requests/], ["alerts", ['[aria-label="Your profile"]', '[data-tour="sheet-alerts"]'], /Alerts/], ["you", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]'], /Sign out/], ["profile", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]', '[data-tour="settings-profile"]'], /Account/],
          ["player", ['[aria-label="Roster"]', '[data-tour="roster-row"]'], /lessons/i], ["notifications", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]', '[data-tour="settings-notifications"]'], /Notifications/]],
  /* the header is the person's own account now; Family is a tab, and the
     family's own settings are the gear on it (or You → Family when there
     is no family yet) */
  player: [["family", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]', '[data-holds~="settings-dashboard"]', '[data-tour="settings-dashboard"]'], /Family|family/],
           ["familyCode", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]', '[data-holds~="settings-dashboard"]', '[data-tour="settings-dashboard"]', '[data-tour="family-settings"], [data-tour="family-create"]'], /Start a family|Members/],
           ["alerts", ['[aria-label="Your profile"]', '[data-tour="sheet-alerts"]'], /Alerts/], ["you", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]'], /Sign out/], ["profile", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]', '[data-tour="settings-profile"]'], /Account/],
           ["notifications", ['[aria-label="Your profile"]', '[data-tour="sheet-settings"]', '[data-tour="settings-notifications"]'], /Notifications/]],
};

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const report = {};
  try {
    for (const role of ["coach", "adult", "parent", "junior", "fresh", "alone"]) {
      const db = freshDb(); const u = Object.values(db.users).find((x) => x.id === IDS[role]);
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const page = await ctx.newPage(); await M.attach(page, db);
      const errors = []; page.on("pageerror", (e) => errors.push(String(e.message || e)));
      /* a warning in the console is a defect on a phone nobody can open
         the console on: a missing key, a bad prop, a deprecated API */
      page.on("console", (m) => { if (["warning", "error"].includes(m.type()) && !/vibrate|React DevTools/.test(m.text())) errors.push(`console.${m.type()}: ${m.text().slice(0, 160)}`); });
      /* …and so is a request the database refuses or that never arrives: the console says "Failed to load resource"
         and nothing of which one, so each is named here with its method, its path and its status */
      page.on("response", (r) => { const u = r.url(); if (u.startsWith(M.SB) && r.status() >= 400) errors.push(`refused: ${r.request().method()} ${u.slice(M.SB.length).split("?")[0]} → ${r.status()}`); });
      /* (a request cut short by the crawl's own return to the home is the crawl's doing, not the app's) */
      page.on("requestfailed", (r) => { const u = r.url(), why = (r.failure() || {}).errorText || "failed"; if (u.startsWith(M.SB) && !/realtime/.test(u) && !/ERR_ABORTED/.test(why)) errors.push(`never arrived: ${r.method()} ${u.slice(M.SB.length).split("?")[0]} (${why})`); });
      await M.injectSession(page, M.session(u, db));
      const home = async () => { await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page); };
      await home();
      const hits = [], seen = new Set(), visited = [];
      const record = async (label) => { const text = await M.rootText(page); const key = text.slice(0, 200); if (seen.has(key)) return false; seen.add(key); visited.push(label);
        for (const s of M.SEEDED) if (text.includes(s) && !(allowedFor[role] || []).includes(s)) hits.push({ screen: label, seeded: s });
        for (const m of text.match(/\+353[\d ]{6,}|[\w.]+@[\w.]+\.ie/g) || []) if (!/@t\.ie$/.test(m) && m !== SUPPORT) hits.push({ screen: label, seeded: m });
        return true; };
      await record("home");
      /* breadth-first: tap each visible button from a fresh home, then tap each visible button on that screen once */
      const clickable = async () => page.evaluate(() => Array.from(document.querySelectorAll('button, [role="button"]')).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && !b.disabled; }).map((b, i) => ({ i, label: (b.getAttribute("aria-label") || b.innerText || b.getAttribute("data-tour") || "").replace(/\s+/g, " ").trim().slice(0, 40) })));
      const tap = async (i) => { const ok = await page.evaluate((i) => { const els = Array.from(document.querySelectorAll('button, [role="button"]')).filter((b) => { const r = b.getBoundingClientRect(); return r.width > 8 && r.height > 8 && r.bottom > 0 && r.top < innerHeight && !b.disabled; }); const el = els[i]; if (!el) return false; el.click(); return true; }, i); await page.waitForTimeout(650); return ok; };
      const first = await clickable(); let budget = 90;
      for (const a of first) { if (budget <= 0) break; if (/sign out|delete|log out|leave/i.test(a.label)) continue; if (!(await tap(a.i))) continue; budget--; const fresh = await record(a.label || `#${a.i}`);
        if (fresh) { const second = await clickable(); for (const b of second.slice(0, 14)) { if (budget <= 0) break; if (/sign out|delete|log out|leave|clear all|carry on|dismiss/i.test(b.label)) continue; if (!(await tap(b.i))) continue; budget--; await record(`${a.label} → ${b.label}`); await page.goBack().catch(() => {}); const back = page.locator('[aria-label="Back"]'); if (await back.count()) await back.first().click().catch(() => {}); await page.waitForTimeout(350); } }
        await home(); }
      /* then the newer screens, on purpose */
      const reached = {};
      for (const [name, steps, sig] of (role === "fresh" || role === "alone" ? [] : TARGETS[role === "coach" ? "coach" : "player"])) {
        await home();
        let ok = true;
        for (const sel of steps) { const el = page.locator(sel).first(); if (!(await el.count())) { ok = false; break; } await el.dispatchEvent("click"); await page.waitForTimeout(900); }
        const text = await M.rootText(page);
        await record(`→ ${name}`); seen.delete(text.slice(0, 200));
        reached[name] = ok && sig.test(text);
        await page.screenshot({ path: path.join(outDir, `${role}-${name}.png`) });
      }
      await home(); await page.screenshot({ path: path.join(outDir, `${role}-home.png`) });
      report[role] = { screens: visited.length, hits, errors: errors.filter((e) => !/vibrate/.test(e)), reached };
      const missing = Object.entries(reached).filter(([, v]) => !v).map(([k]) => k);
      console.log(`${role}: ${visited.length} distinct screens · ${hits.length} seed hit(s) · ${report[role].errors.length} page error(s) · reached ${Object.keys(reached).filter((k) => reached[k]).join(", ")}${missing.length ? ` · NOT reached: ${missing.join(", ")}` : ""}`);
      for (const h of hits.slice(0, 25)) console.log(`   LEAK  ${h.screen}  ⟶  "${h.seeded}"`);
      for (const e of report[role].errors.slice(0, 5)) console.log(`   ERROR ${e.slice(0, 160)}`);
      await ctx.close();
    }
  } finally { await browser.close(); M.stopServer(server); }
  fs.writeFileSync(path.join(outDir, "sweep.json"), JSON.stringify(report, null, 2));
  const total = Object.values(report).reduce((n, r) => n + r.hits.length, 0);
  const errs = Object.values(report).reduce((n, r) => n + r.errors.length, 0);
  const unreached = Object.values(report).reduce((n, r) => n + Object.values(r.reached).filter((v) => !v).length, 0);
  console.log(`${total === 0 ? "PASS" : "FAIL"}  0 seeded hits across every role (${total})`);
  console.log(`${errs === 0 ? "PASS" : "FAIL"}  0 page errors across every role (${errs})`);
  console.log(`${unreached === 0 ? "PASS" : "FAIL"}  every newer screen reached for every role (${unreached} missing)`);
  console.log(`\nTOTAL seed hits: ${total}`); process.exit(0);
})();
