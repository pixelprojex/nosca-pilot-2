/* COACH ON NOSCA (12 December; nosca.sql section 6b, become_coach). The founder, 29 November: "they can also coach
   and vice versa". A coach could take lessons as somebody's player; a player could coach only by signing up a second
   time. Now a player's own Account carries Coach on Nosca, found by the search too: coach sign-up's own door — the
   access code in six boxes, checked as it is typed in sign-up's words, none asked for once coach sign-up is open to
   all — then the sport they coach and one key, and the app opens as a coach's with everything they had as a player
   kept. Never offered to a junior or a coach, nor on a project whose SQL has not been re-run.
   Usage: node coach-too.cjs <distDir> <port> <outDir> [only] */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir, onlyArg] = process.argv.slice(2);
const ONLY = (onlyArg || "").split(",").filter(Boolean);
const PORT = Number(portArg || 4324), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", cian: "00000000-0000-4000-8000-0000000c1a40", aoife: "00000000-0000-4000-8000-0000000a01fe",
  parent: "00000000-0000-4000-8000-0000000pa4e7", junior: "00000000-0000-4000-8000-0000000ju410", fam: "fa000000-0000-4000-8000-0000000fa001" };
const ALPHABET = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const INSTAGRAM = "https://ig.me/m/noscasports";

function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email, password: "secret123" }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: IDS.fam, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("cian", "cian@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04", familyId: null });
  /* the header's search is on a home: a player with no coach at all opens on the code screen, which carries none */
  person("aoife", "aoife@t.ie", { role: "player", name: "Aoife Nolan", type: "adult", coachId: IDS.coach, dob: "1990-02-02", sport: "tennis" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: IDS.fam, dob: "1980-01-01" });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: IDS.fam, dob: "2013-03-03" });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.cian, date: "2026-11-20", focus: "Short game", subs: ["HI 16.4"], notes: "Keep it low.", unread: false });
  M.addAccessCode(db, { code: "GOOD22", label: "Cian Murphy · Tennis", createdAt: "2026-12-04T10:00:00Z" });
  M.addAccessCode(db, { code: "USED22", label: "Niamh Byrne · Golf", createdAt: "2026-12-01T10:00:00Z", usedBy: IDS.coach, usedAt: "2026-12-02T09:00:00Z" });
  M.addAccessCode(db, { code: "REVK22", label: null, createdAt: "2026-11-30T10:00:00Z", revokedAt: "2026-12-01T08:00:00Z" });
  return db;
}

const { check, results, summary } = M.checker("coach-too");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const noise = [];
  const part = (name) => !ONLY.length || ONLY.some((o) => name.startsWith(o));
  const boot = async (db, role, { width = 390, scale = 1 } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height: width <= 320 ? 640 : 844 }, deviceScaleFactor: scale, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => noise.push(`${role}: ${String(e.message || e)}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) noise.push(`${role}: console: ${m.text()}`); });
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx, page, text: () => M.rootText(page), shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const { tap } = M;
  const sel = (t) => `[data-tour="${t}"]`;
  const has = async (page, t) => (await page.locator(sel(t)).count()) > 0;
  /* Account, from the profile pill's sheet: the person's own row */
  const toAccount = async (page) => {
    await tap(page, sel("profile-pill"), 900);
    if (await has(page, "sheet-account")) { await tap(page, sel("sheet-account"), 1000); return; }
    /* a coach's pill opens Settings; Settings' first row is the person */
    if (await has(page, "settings-profile")) await tap(page, sel("settings-profile"), 1000);
  };
  const sheet = (page) => page.locator(sel("coach-too-sheet"));
  const sheetText = async (page) => ((await sheet(page).count()) ? M.norm(await sheet(page).innerText()) : "");
  const goKey = (page) => page.locator(sel("coach-too-go"));
  const status = async (page) => ((await page.locator(sel("coach-too-status")).count()) ? M.norm(await page.locator(sel("coach-too-status")).innerText()) : "");
  const typeCode = async (page, code) => {
    const b = M.codeBoxes(page);
    for (let i = 5; i >= 0; i--) { await b.nth(i).focus(); await page.keyboard.press("Backspace"); }
    await b.first().fill(code); await page.waitForTimeout(950);
  };
  const searchFor = async (page, q) => {
    /* the header's search is on a root screen: Back until it is in reach (a coach's Account is two deep, under Settings) */
    for (let i = 0; i < 4 && !(await page.locator('[aria-label="Search"]').count()); i++) { await page.locator('[aria-label="Back"]').first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(700); }
    await tap(page, '[aria-label="Search"]', 900);
    await page.locator('input[placeholder="Search"]').fill(q); await page.waitForTimeout(500);
    return page.evaluate(() => [...document.querySelectorAll('[data-tour="search-goto-row"]')].map((r) => r.getAttribute("data-goto")));
  };
  /* nothing past the phone's edge, no word under 12px, every key and tile 44 to a finger */
  const fits = (page, scope) => page.evaluate((scope) => {
    const root = document.querySelector(scope); if (!root) return { missing: true };
    const w = innerWidth, over = [], small = [], short = [];
    root.querySelectorAll("*").forEach((el) => {
      const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
      if (r.right > w + 1 || r.left < -1) over.push(`${el.tagName} ${Math.round(r.left)}–${Math.round(r.right)}`);
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (own && parseFloat(getComputedStyle(el).fontSize) < 12) small.push(`${el.textContent.trim().slice(0, 20)} ${getComputedStyle(el).fontSize}`);
    });
    root.querySelectorAll("button, a[href]").forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && r.height && r.height < 43.5) short.push(`${(el.getAttribute("aria-label") || el.textContent).trim().slice(0, 20)} ${Math.round(r.height)}`); });
    return { over: over.slice(0, 4), small: small.slice(0, 4), short: short.slice(0, 4), scroll: document.documentElement.scrollWidth <= w + 1 };
  }, scope);

  try {
    /* ================= A · a player with a coach and a lesson coaches too, by code ================= */
    if (part("a")) {
      const db = freshDb();
      const { ctx, page, text, shot } = await boot(db, "cian");
      check("(a0) the app asked once whether the project carries it, with nothing, and nothing changed", db.rpcs.filter((r) => r.fn === "become_coach").length === 1 && db.profiles[IDS.cian].role === "player",
        JSON.stringify(db.rpcs.filter((r) => r.fn === "become_coach").map((r) => r.args)));
      await toAccount(page);
      const row = page.locator(sel("profile-coach-too"));
      const rowText = (await row.count()) ? M.norm(await row.innerText()) : "";
      check("(a1) a player's Account carries Coach on Nosca, a row of words with its chevron", (await row.count()) === 1 && /^Coach on Nosca$/.test(rowText), rowText || (await text()).slice(0, 200));
      await shot("a1-account-row");
      await row.first().click(); await page.waitForTimeout(1000);
      const s0 = await sheetText(page);
      const href = await page.locator(sel("coach-too-no-code")).getAttribute("href").catch(() => null);
      check("(a2) the sheet: Coach on Nosca, the line that nothing they have goes, the six boxes for the access code, sign-up's line for somebody with none",
        /^Coach on Nosca/.test(s0) && /Your coaches, lessons and family stay as they are/.test(s0) && (await M.codeBoxes(page).count()) === 6 && href === INSTAGRAM && /No code\? Message @noscasports on Instagram/.test(s0), s0.slice(0, 260));
      const picked = await page.evaluate(() => { const g = document.querySelector('[data-tour="coach-too-sport"]'); const on = g && [...g.querySelectorAll("button")].find((b) => b.getAttribute("aria-pressed") === "true"); return on ? on.innerText.trim() : null; });
      check("(a3) the sport they coach starts on their own main sport, and the key sleeps until there is a code", /Golf/.test(picked || "") && (await goKey(page).isDisabled()), JSON.stringify({ picked }));
      await shot("a3-sheet-empty");
      const said = {};
      for (const [code, words] of [["ZZZZZZ", "No access code like that"], ["USED22", "That code has already been used"], ["REVK22", "That code is no longer valid"]]) {
        await typeCode(page, code.toLowerCase());
        said[code] = (await status(page)) === words && (await goKey(page).isDisabled());
      }
      check("(a4) a wrong, a used and a taken-back code each say so in sign-up's words as they are typed, and the key stays asleep", Object.values(said).every(Boolean), JSON.stringify({ said, now: await status(page) }));
      check("(a4b) …the wrong one counted, as sign-up counts it, and only the wrong one", db.accessMisses.filter((x) => (x.kind || "access") === "access").length === 1,
        JSON.stringify(db.accessMisses));
      await typeCode(page, "good22");
      check("(a5) a good code is welcomed as sign-up welcomes it, never by the founder's label, and the key wakes", (await status(page)) === "Welcome to the pilot" && !(await goKey(page).isDisabled()) && !/Cian Murphy · Tennis/.test(await sheetText(page)), await status(page));
      await page.locator(sel("coach-too-sport")).locator("button", { hasText: "Tennis" }).first().click(); await page.waitForTimeout(300);
      await shot("a5-sheet-good-code");
      await goKey(page).click();
      /* the toast says it on the way, and goes: watched for as it comes */
      let toast = "";
      for (let i = 0; i < 40 && !/Coaching on Nosca/.test(toast); i++) { await page.waitForTimeout(100); toast = await text(); }
      await page.waitForTimeout(1600);
      const me = db.profiles[IDS.cian];
      const code = db.accessCodes.find((c) => c.code === "GOOD22");
      check("(a6) Start coaching makes the account a coach's in the sport picked, with a code of their own to hand out, the code spent on them",
        me.role === "coach" && me.account_type === "coach" && me.sport === "tennis" && ALPHABET.test(me.invite_code || "") && code.used_by === IDS.cian && !!code.used_at,
        JSON.stringify({ role: me.role, type: me.account_type, sport: me.sport, invite: me.invite_code, used: code.used_by }));
      check("(a7) …and nothing they had as a player went: their coach, their family's door, their lesson", me.coach_id === IDS.coach && M.isCoachOf(db, IDS.cian, IDS.coach) && db.lessons.some((l) => l.player_id === IDS.cian && l.focus === "Short game"),
        JSON.stringify({ coach: me.coach_id }));
      const t1 = await text();
      check("(a8) the app opens as a coach's, on the set-up every new coach is offered once, the code to hand out said on the way",
        /Coaching on Nosca/.test(toast) && toast.includes(me.invite_code) && /Hours/.test(t1) && (await sheet(page).count()) === 0, `${toast.slice(0, 160)} | ${t1.slice(0, 120)}`);
      await shot("a8-coach-setup");
      await page.getByText("Skip", { exact: true }).first().click().catch(() => {}); await page.waitForTimeout(1200);
      const tabs = await page.evaluate(() => [...document.querySelectorAll("nav [aria-label], [role=tablist] [aria-label]")].map((e) => e.getAttribute("aria-label")));
      check("(a9) past the set-up it is a coach's app: the roster and the plus on the tab bar", (await page.locator('[aria-label="Roster"]').count()) > 0, JSON.stringify(tabs));
      await shot("a9-coach-home");
      /* their lessons as a player are where a coach's are: Settings › Coaching › Lessons you've taken */
      await tap(page, sel("profile-pill"), 900);
      if (await has(page, "sheet-settings")) await tap(page, sel("sheet-settings"), 900);
      const there = await M.toSetting(page, "settings-lessons-you-ve-taken");
      if (there) await tap(page, sel("settings-lessons-you-ve-taken"), 1200);
      const t2 = await text();
      check("(a10) their lessons as a player are still theirs to read, under Lessons you've taken, as a coach's are", there && /Short game/.test(t2), t2.slice(0, 220));
      await ctx.close();
      /* and to their own coach they are a player still: on the roster, by the link (by role they dropped off it) */
      const n = await boot(db, "coach");
      await tap(n.page, '[aria-label="Roster"]', 1100);
      const tr = await n.text();
      check("(a11) their own coach's roster still has them: a coach may also be somebody's player", /Cian Murphy/.test(tr), tr.slice(0, 200));
      await n.ctx.close();
    }

    /* ================= B · the search finds it, and the door open to all asks for no code ================= */
    if (part("b")) {
      const db = freshDb(); db.coachSignup = "open";
      const { ctx, page, text, shot } = await boot(db, "aoife");
      const found = await searchFor(page, "coach");
      check("(b1) the header's search finds Coach on Nosca for a player", found.includes("profile-coach-too"), JSON.stringify(found));
      await page.evaluate(() => { const r = document.querySelector('[data-tour="search-goto-row"][data-goto="profile-coach-too"]'); const b = r && (r.matches("button") ? r : r.querySelector("button")); if (b) b.click(); });
      await page.waitForTimeout(1100);
      const s = await sheetText(page);
      check("(b2) …and opens the sheet itself; with coach sign-up open to all there is no code to ask for, and the key is awake",
        /^Coach on Nosca/.test(s) && (await M.codeBoxes(page).count()) === 0 && !(await goKey(page).isDisabled()), s.slice(0, 200));
      const pk = await page.evaluate(() => { const g = document.querySelector('[data-tour="coach-too-sport"]'); const on = g && [...g.querySelectorAll("button")].find((b) => b.getAttribute("aria-pressed") === "true"); return on ? on.innerText.trim() : null; });
      await shot("b2-sheet-open-door");
      await goKey(page).click(); await page.waitForTimeout(2600);
      const me = db.profiles[IDS.aoife];
      check("(b3) one tap: a coach's account in her own sport, and no code spent", /Tennis/.test(pk || "") && me.role === "coach" && me.sport === "tennis" && db.accessCodes.every((c) => c.code !== "GOOD22" || !c.used_at),
        JSON.stringify({ pk, role: me.role, sport: me.sport }));
      await ctx.close();
    }

    /* ================= C · never offered to a junior or a coach ================= */
    if (part("c")) {
      const db = freshDb();
      for (const role of ["junior", "coach", "parent"]) {
        const { ctx, page } = await boot(db, role);
        await toAccount(page);
        const onAccount = await has(page, "profile-coach-too");
        await page.locator('[aria-label="Back"]').first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(700);
        const found = await searchFor(page, "coach");
        if (role === "parent") check("(c3) a parent is an adult who may coach too: the row and the search offer it", onAccount && found.includes("profile-coach-too"), JSON.stringify({ onAccount, found }));
        else check(`(c${role === "junior" ? 1 : 2}) ${role === "junior" ? "a junior" : "a coach"} is offered no Coach on Nosca, on Account or by the search`, !onAccount && !found.includes("profile-coach-too"), JSON.stringify({ onAccount, found }));
        await ctx.close();
      }
      check("(c4) a coach's app never asked whether the project carries it", !db.rpcs.some((r) => r.fn === "become_coach" && r.by === IDS.coach), JSON.stringify(db.rpcs.filter((r) => r.fn === "become_coach").map((r) => r.by)));
    }

    /* ================= D · a project whose SQL has not been re-run ================= */
    if (part("d")) {
      const db = freshDb(); db.noBecomeCoach = true;
      const { ctx, page } = await boot(db, "cian");
      await toAccount(page);
      const onAccount = await has(page, "profile-coach-too");
      await page.locator('[aria-label="Back"]').first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(700);
      const found = await searchFor(page, "coach");
      check("(d) where the database does not carry it, no row and no search hit offers a sheet that could only fail", !onAccount && !found.includes("profile-coach-too") && db.profiles[IDS.cian].role === "player", JSON.stringify({ onAccount, found }));
      await ctx.close();
    }

    /* ================= E · the sheet at 320 and 390, at two pixels a point ================= */
    if (part("e")) for (const width of [320, 390]) {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "cian", { width, scale: 2 });
      await toAccount(page);
      await page.locator(sel("profile-coach-too")).first().click(); await page.waitForTimeout(1000);
      await typeCode(page, "zzzzzz");
      const f = await fits(page, '[data-tour="coach-too-sheet"]');
      await shot(`e-sheet-${width}`);
      check(`(e ${width}) the sheet is whole on the phone: nothing past its edge, no word under 12px, every key 44 to a finger`,
        !f.missing && f.scroll && !f.over.length && !f.small.length && !f.short.length, JSON.stringify(f));
      await ctx.close();
    }

    check("(z) no page errors and nothing on the console", noise.length === 0, noise.slice(0, 4).join(" | "));
  } catch (e) {
    check("the script ran to the end", false, (e && e.stack) || e);
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
