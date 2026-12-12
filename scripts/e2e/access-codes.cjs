/* THE PILOT'S DOOR (5 December). A coach's account is made only with an
   access code the founder issued, until the founder opens sign-up to all
   coaches. This walks both ends of it against the mock, which keeps the
   door the way nosca.sql section 5b does:
     the coach's end   Join as › Coach asks for the code first, checks it
                       live, says one plain line for a code that is not
                       one, is used, no longer valid or expired, offers one
                       quiet line to somebody with none, and `?access=CODE`
                       opens sign-up as a coach with the boxes filled;
     the database's    no code, no account — asked of the API directly, and
                       when a code is taken between the check and the tap;
     the founder's     Settings › Pilot codes for the one account the
                       database names, and for nobody else: New code, Copy
                       link, Share, the list, Revoke, and the switch;
     the two "offs"    the switch thrown open, and a project whose SQL has
                       not been re-run — neither shows a box.
   Usage: node access-codes.cjs <distDir> <port> <outDir> [only] */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir, onlyArg] = process.argv.slice(2);
const ONLY = (onlyArg || "").split(",").filter(Boolean);
const PORT = Number(portArg || 4323), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { founder: "00000000-0000-4000-8000-0000000f0a4d", coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17",
  parent: "00000000-0000-4000-8000-0000000pa4e7", junior: "00000000-0000-4000-8000-0000000ju410", fam: "fa000000-0000-4000-8000-0000000fa001" };
const ALPHABET = /^[ABCDEFGHJKLMNPQRSTUVWXYZ23456789]{6}$/;
const INSTAGRAM = "https://ig.me/m/noscasports";
const NO_CODE = "No code? Message @noscasports on Instagram with your name, sport and club";
const FEBRUARY = "Open to all coaches from February 2027";
const LONG = "Maximiliano Ó Súilleabháin-Fitzgerald · Equestrian · Larkspur Hollow Riding Club";

function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email, password: "secret123" }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: IDS.fam, code: "KEL7Y2", createdBy: IDS.parent });
  /* the founder's own account, named in the SQL editor; Niamh is a coach like any other */
  person("founder", "founder@t.ie", { role: "coach", name: "Eoin Founder", inviteCode: "F0UND2", admin: true });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: IDS.fam });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: IDS.fam, dob: "2013-03-03" });
  M.addAccessCode(db, { code: "GOOD22", label: "Seán Murphy · Golf · Heronsford", createdBy: IDS.founder, createdAt: "2026-12-04T10:00:00Z" });
  M.addAccessCode(db, { code: "USED22", label: "Niamh Byrne · Golf", createdBy: IDS.founder, createdAt: "2026-12-01T10:00:00Z", usedBy: IDS.coach, usedAt: "2026-12-02T09:00:00Z" });
  M.addAccessCode(db, { code: "REVK22", label: "Sent to the wrong person", createdBy: IDS.founder, createdAt: "2026-11-30T10:00:00Z", revokedAt: "2026-12-01T08:00:00Z" });
  M.addAccessCode(db, { code: "EXPD22", label: null, createdBy: IDS.founder, createdAt: "2026-11-20T10:00:00Z", expiresAt: "2026-11-27T10:00:00Z" });
  return db;
}

const { check, summary } = M.checker("access-codes");
/* headless artefacts, and the one request a project without the door answers 404 (its probe) */
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const pickChoice = async (page, label) => { await btn(page, label).click(); await page.waitForTimeout(650); };
const boxes = M.codeBoxes;
const typed = (page) => boxes(page).evaluateAll((els) => els.map((e) => e.value).join(""));
const fillDetails = async (page, { name, email, pass = "secret123" }) => {
  await page.getByLabel("Name", { exact: true }).fill(name);
  await page.getByLabel("Email", { exact: true }).fill(email);
  await page.getByLabel("Password", { exact: true }).fill(pass);
};
const named = (db, n) => Object.values(db.profiles).find((p) => p.name === n);
const codeRow = (db, code) => db.accessCodes.find((c) => c.code === code);
const asked = (db, fn) => db.rpcs.filter((r) => r.fn === fn);
/* nothing wider than the phone, nothing cut inside the screen */
const fits = (page) => page.evaluate(() => {
  const w = innerWidth, over = [];
  document.querySelectorAll("#root *").forEach((el) => { const r = el.getBoundingClientRect(); if (r.width > 0 && r.height > 0 && (r.right > w + 1 || r.left < -1) && getComputedStyle(el).position !== "fixed" && !el.closest("[data-land-photo]")) over.push(`${el.tagName}.${String(el.className).slice(0, 30)} ${Math.round(r.left)}–${Math.round(r.right)}`); });
  return { over: over.slice(0, 4), scroll: document.documentElement.scrollWidth <= w + 1 };
});
/* the smallest words on the screen, and anything that answers a finger under 44 tall */
const floor = (page, scope = "#root") => page.evaluate((scope) => {
  const small = [], short = [];
  document.querySelectorAll(`${scope} *`).forEach((el) => {
    const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    if (own && parseFloat(getComputedStyle(el).fontSize) < 12) small.push(`${el.textContent.trim().slice(0, 24)} ${getComputedStyle(el).fontSize}`);
  });
  /* the app's own microphone keeps its own size wherever it stands */
  document.querySelectorAll(`${scope} button, ${scope} a[href]`).forEach((el) => { const r = el.getBoundingClientRect(); if (r.width && r.height && r.height < 43.5 && !/Dictate|dictating/.test(el.getAttribute("aria-label") || "")) short.push(`${(el.getAttribute("aria-label") || el.textContent).trim().slice(0, 24)} ${Math.round(r.height)}`); });
  return { small: small.slice(0, 4), short: short.slice(0, 4) };
}, scope);

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const noise = [];
  /* a visitor with no session, on a phone `width` wide */
  const visit = async (name, db, { width = 390, url = BASE } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height: width <= 320 ? 640 : 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => noise.push(`${name}: ${String(e.message || e)}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) noise.push(`${name}: console: ${m.text()}`); });
    await page.goto(url, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
    return { ctx, page, text: () => M.rootText(page), shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  /* somebody signed in */
  const boot = async (name, db, role, { width = 390 } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height: width <= 320 ? 640 : 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => noise.push(`${name}: ${String(e.message || e)}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) noise.push(`${name}: console: ${m.text()}`); });
    const sess = M.session(u, db);
    await M.injectSession(page, sess);
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const api = (method, pq, body) => page.evaluate(async ([sb, token, method, pq, body]) => {
      const r = await fetch(`${sb}/rest/v1/${pq}`, { method, headers: { authorization: `Bearer ${token}`, apikey: "mock", "content-type": "application/json" }, body: body == null ? undefined : JSON.stringify(body) });
      let j = null; try { j = await r.json(); } catch (e) { /* no body */ }
      return { status: r.status, body: j };
    }, [M.SB, sess.access_token, method, pq, body]);
    const toSettings = async () => {
      if (await page.getByRole("button", { name: "Your profile" }).count()) await page.getByRole("button", { name: "Your profile" }).first().click();
      else await page.getByRole("button", { name: "You" }).first().click();
      await page.waitForTimeout(800);
      if (await page.locator('[data-tour="sheet-settings"]').count()) { await page.locator('[data-tour="sheet-settings"]').click(); await page.waitForTimeout(900); }
    };
    return { ctx, page, api, toSettings, text: () => M.rootText(page), shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const clipboard = (page) => page.evaluate(() => navigator.clipboard.readText()).catch(() => null);
  const part = (name) => !ONLY.length || ONLY.some((o) => name.startsWith(o));
  const toAccess = async (page) => { await btn(page, "Create account").click(); await page.waitForTimeout(500); await pickChoice(page, "Coach"); };

  try {
    /* ================= A · the coach's end, with the door as a project starts: shut ================= */
    if (part("a")) for (const width of [390, 320]) {
      const db = freshDb();
      const { ctx, page, text, shot } = await visit(`a ${width}`, db, { width });
      await toAccess(page);
      const t0 = await text(); await shot(`a1-access-empty-${width}`);
      check(`(a1 ${width}) Join as › Coach asks for the access code first: the title, the six boxes, and when none will be needed`,
        /^Access code/.test(t0.trim()) && t0.includes(FEBRUARY) && (await boxes(page).count()) === 6 && !/Main sport/.test(t0), t0.slice(0, 200));
      const link = page.locator('[data-tour="auth-no-code"]');
      const lk = (await link.count()) ? await link.evaluate((el) => ({ href: el.getAttribute("href"), text: el.textContent.replace(/\s+/g, " ").trim(), target: el.getAttribute("target"), h: Math.round(el.getBoundingClientRect().height) })) : null;
      check(`(a2 ${width}) one quiet line for a coach with no code, and it opens a message to @noscasports`, !!lk && lk.href === INSTAGRAM && lk.text === NO_CODE && lk.target === "_blank" && lk.h >= 44, JSON.stringify(lk));
      check(`(a3 ${width}) the switch was read before anything was typed, and no code had been asked about`, asked(db, "coach_signup_open").length >= 1 && asked(db, "find_access_code").length === 0, JSON.stringify(db.rpcs.map((r) => r.fn)));
      await btn(page, "Continue").click(); await page.waitForTimeout(500);
      const t1 = await text();
      check(`(a4 ${width}) Continue with nothing typed says so and goes nowhere`, t1.includes("Enter your access code") && /^Access code/.test(t1.trim()), t1.slice(0, 200));
      /* a code that is not one; one already used; one taken back; one out of time */
      const said = {};
      for (const [code, words] of [["ZZZZZZ", "No access code like that"], ["USED22", "That code has already been used"], ["REVK22", "That code is no longer valid"], ["EXPD22", "That code has expired"]]) {
        for (let i = 5; i >= 0; i--) { await boxes(page).nth(i).focus(); await page.keyboard.press("Backspace"); }
        await boxes(page).first().fill(code.toLowerCase()); await page.waitForTimeout(950);
        const tx = await text(); said[code] = tx.includes(words);
        if (code === "ZZZZZZ" || code === "USED22") await shot(`a5-access-${code === "ZZZZZZ" ? "wrong" : "used"}-${width}`);
        await btn(page, "Continue").click(); await page.waitForTimeout(450);
        said[code] = said[code] && /^Access code/.test((await text()).trim()) && (await typed(page)) === code;
      }
      check(`(a5 ${width}) a wrong, a used, a revoked and an expired code each get their own plain line as they are typed, and Continue goes nowhere`, Object.values(said).every(Boolean) && db.signups.length === 0, JSON.stringify(said));
      const fa = await fits(page), fl = await floor(page);
      check(`(a6 ${width}) the step is whole on the phone: nothing past its edge, no word under 12px, Continue and the line 44 to a finger`, fa.scroll && fa.over.length === 0 && fl.small.length === 0 && fl.short.length === 0, JSON.stringify({ fa, fl }));
      /* the good one, typed in lower case */
      for (let i = 5; i >= 0; i--) { await boxes(page).nth(i).focus(); await page.keyboard.press("Backspace"); }
      await boxes(page).first().fill("good22"); await page.waitForTimeout(950);
      const t2 = await text(); await shot(`a7-access-good-${width}`);
      check(`(a7 ${width}) a good code, however it is typed, is welcomed by name of nothing but the pilot — never the founder's label`, (await typed(page)) === "GOOD22" && t2.includes("Welcome to the pilot") && !/Seán|Heronsford/.test(t2), t2.slice(0, 220));
      await btn(page, "Continue").click(); await page.waitForTimeout(700);
      check(`(a8 ${width}) Continue goes on to Main sport, and Back from there is the code again`, /^Main sport/.test((await text()).trim()), (await text()).slice(0, 80));
      await page.locator('[aria-label="Back"]').click(); await page.waitForTimeout(500);
      const backOk = /^Access code/.test((await text()).trim()) && (await typed(page)) === "GOOD22";
      await page.waitForTimeout(900); await btn(page, "Continue").click(); await page.waitForTimeout(700);
      await pickChoice(page, "Golf");
      await fillDetails(page, { name: "Seán Murphy", email: `sean${width}@example.ie` });
      await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const s = db.signups[0], prof = named(db, "Seán Murphy"), row = codeRow(db, "GOOD22");
      check(`(a9 ${width}) the account is a coach's, made with the code: it travelled with the one sign-up call and the trigger claimed it`,
        backOk && !!s && s.data.role === "coach" && s.data.access_code === "GOOD22" && !!prof && prof.role === "coach" && ALPHABET.test(prof.invite_code) && row.used_by === prof.id && !!row.used_at,
        JSON.stringify({ back: backOk, meta: s && s.data, used: row.used_by }));
      const t3 = await text();
      check(`(a10 ${width}) and arrival shows the coach their own code, to hand to players`, /You're set up/.test(t3) && t3.includes(prof ? prof.invite_code : "~") && !t3.includes("GOOD22"), t3.slice(0, 160));
      await ctx.close();
    }

    /* a player and a parent never meet the door */
    if (part("b")) {
      const db = freshDb();
      const { ctx, page, text } = await visit("b", db);
      await btn(page, "Create account").click(); await page.waitForTimeout(400); await pickChoice(page, "Player");
      const tp = await text();
      await page.locator('[aria-label="Back"]').click(); await page.waitForTimeout(400); await pickChoice(page, "Parent");
      const tq = await text();
      await pickChoice(page, "Tennis"); await fillDetails(page, { name: "Nuala Tran", email: "nuala@example.ie" });
      await btn(page, "Continue").click(); await page.waitForTimeout(500); await btn(page, "Start a new family").click(); await page.waitForTimeout(1800);
      const nuala = named(db, "Nuala Tran");
      check("(b) Player and Parent go straight to Main sport as before; a parent's account is made with no access code asked for, sent or spent",
        /^Main sport/.test(tp.trim()) && /^Main sport/.test(tq.trim()) && !!nuala && nuala.account_type === "parent" && !("access_code" in db.signups[0].data) && asked(db, "find_access_code").length === 0 && db.accessCodes.every((c) => c.code !== "GOOD22" || !c.used_at),
        JSON.stringify({ tp: tp.slice(0, 30), tq: tq.slice(0, 30), meta: db.signups[0] && db.signups[0].data }));
      await ctx.close();
    }

    /* ================= C · the database's end: no code, no account ================= */
    if (part("c")) {
      const db = freshDb();
      const { ctx, page, text, shot } = await visit("c", db);
      const signup = (data, email) => page.evaluate(async ([sb, data, email]) => { const r = await fetch(`${sb}/auth/v1/signup`, { method: "POST", headers: { apikey: "mock", "content-type": "application/json" }, body: JSON.stringify({ email, password: "secret123", data }) }); return { status: r.status, body: await r.json().catch(() => null) }; }, [M.SB, data, email]);
      const users = Object.keys(db.users).length, profiles = Object.keys(db.profiles).length;
      const none = await signup({ role: "coach", name: "By Hand", sport: "golf", account_type: "coach" }, "byhand@example.ie");
      const used = await signup({ role: "coach", name: "By Hand", sport: "golf", account_type: "coach", access_code: "USED22" }, "byhand@example.ie");
      const revoked = await signup({ role: "coach", name: "By Hand", sport: "golf", account_type: "coach", access_code: "REVK22" }, "byhand@example.ie");
      const expired = await signup({ role: "coach", name: "By Hand", sport: "golf", account_type: "coach", access_code: "EXPD22" }, "byhand@example.ie");
      check("(c1) asked of the API by hand, a coach with no code — or a used, revoked or expired one — gets no account at all: no user, no profile, and the address still free",
        [none, used, revoked, expired].every((r) => r.status === 500 && /Database error saving new user/.test(JSON.stringify(r.body))) && Object.keys(db.users).length === users && Object.keys(db.profiles).length === profiles && !db.users["byhand@example.ie"],
        JSON.stringify([none, used, revoked, expired].map((r) => r.status)));
      const player = await signup({ role: "player", name: "By Hand Player", sport: "golf", account_type: "adult", date_of_birth: "1990-01-01", access_code: "GOOD22" }, "player.byhand@example.ie");
      check("(c2) …a player asked the same way is made as ever, and the code they sent is unspent", player.status === 200 && named(db, "By Hand Player").role === "player" && !codeRow(db, "GOOD22").used_at, JSON.stringify(player.status));
      const tables = await page.evaluate(async ([sb]) => { const out = []; for (const t of ["access_codes", "access_code_misses", "app_settings"]) { const r = await fetch(`${sb}/rest/v1/${t}?select=*`, { headers: { apikey: "mock" } }); out.push(r.status); } const f = await fetch(`${sb}/rest/v1/rpc/list_access_codes`, { method: "POST", headers: { apikey: "mock", "content-type": "application/json" }, body: "{}" }); out.push(f.status); return out; }, [M.SB]);
      check("(c3) with no sign-in the codes, the count of wrong guesses, the settings and the founder's list are all refused", tables.every((x) => x === 401 || x === 403), JSON.stringify(tables));

      /* the code checks out on its step, and somebody else uses it before Create account is tapped */
      await toAccess(page);
      await boxes(page).first().fill("GOOD22"); await page.waitForTimeout(950); await btn(page, "Continue").click(); await page.waitForTimeout(650);
      await pickChoice(page, "Golf"); await fillDetails(page, { name: "Too Late", email: "toolate@example.ie" });
      Object.assign(codeRow(db, "GOOD22"), { used_by: IDS.adult, used_at: new Date().toISOString() });
      const refusedBefore = db.refusedSignups || 0;
      await btn(page, "Create account").click(); await page.waitForTimeout(1700);
      const tr = await text(); await shot("c4-code-taken-in-between-390");
      check("(c4) a code taken between the check and the tap: the database refuses, no account is made, and the coach is back on the code with the reason, said once — never \"Something went wrong\"",
        /^Access code/.test(tr.trim()) && tr.split("That code has already been used").length === 2 && !/Something went wrong/.test(tr) && !named(db, "Too Late") && !db.users["toolate@example.ie"] && db.refusedSignups === refusedBefore + 1, tr.slice(0, 220));
      /* another code, and the same details go through: nothing has to be typed twice */
      M.addAccessCode(db, { code: "NEXT22", label: "A second code" });
      for (let i = 5; i >= 0; i--) { await boxes(page).nth(i).focus(); await page.keyboard.press("Backspace"); }
      await boxes(page).first().fill("NEXT22"); await page.waitForTimeout(950); await btn(page, "Continue").click(); await page.waitForTimeout(650);
      await pickChoice(page, "Golf");
      const kept = await page.getByLabel("Name", { exact: true }).inputValue();
      await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const late = named(db, "Too Late");
      check("(c5) …and with a new code the same details make the account: the name is still in its field, the address was never taken", kept === "Too Late" && !!late && late.role === "coach" && codeRow(db, "NEXT22").used_by === late.id, JSON.stringify({ kept, late: !!late }));
      await ctx.close();
    }
    /* the auth server's words are its own to change: the coach is brought back to the code whatever it says */
    if (part("c")) {
      const db = freshDb(); db.refusalWords = "Unexpected failure, please check server logs for more information";
      const { ctx, page, text } = await visit("c6", db);
      await toAccess(page);
      await boxes(page).first().fill("GOOD22"); await page.waitForTimeout(950); await btn(page, "Continue").click(); await page.waitForTimeout(650);
      await pickChoice(page, "Golf"); await fillDetails(page, { name: "Other Words", email: "otherwords@example.ie" });
      Object.assign(codeRow(db, "GOOD22"), { revoked_at: new Date().toISOString() });
      await btn(page, "Create account").click(); await page.waitForTimeout(1700);
      const t6 = await text();
      check("(c6) a refusal in words the app has never seen still brings the coach back to the code with the reason, because the code is asked about again whatever the server said",
        /^Access code/.test(t6.trim()) && t6.split("That code is no longer valid").length === 2 && !named(db, "Other Words") && db.refusedSignups === 1, t6.slice(0, 220));
      /* and a failure that has nothing to do with the code leaves the coach where they were, with the server's words */
      const db2 = freshDb();
      const v2 = await visit("c7", db2);
      await toAccess(v2.page);
      await boxes(v2.page).first().fill("GOOD22"); await v2.page.waitForTimeout(950); await btn(v2.page, "Continue").click(); await v2.page.waitForTimeout(650);
      await pickChoice(v2.page, "Golf"); await fillDetails(v2.page, { name: "Second Niamh", email: "coach@t.ie" });
      await btn(v2.page, "Create account").click(); await v2.page.waitForTimeout(1700);
      const t7 = await v2.text();
      check("(c7) …and an address already taken says so on the details, the code good and unspent, the coach not sent back to it",
        !/^Access code/.test(t7.trim()) && /Create account/.test(t7) && !codeRow(db2, "GOOD22").used_at && !named(db2, "Second Niamh"), t7.slice(0, 260));
      await ctx.close(); await v2.ctx.close();
    }

    /* the database is counting wrong guesses and looks at no code just now: the coach is not shut out */
    if (part("d")) {
      const db = freshDb();
      for (let i = 0; i < 200; i++) db.accessMisses.push({ at: db.now(), who: `far-${i}` });
      const { ctx, page, text, shot } = await visit("d", db);
      await toAccess(page);
      await boxes(page).first().fill("GOOD22"); await page.waitForTimeout(950);
      const tw = await text(); await shot("d1-access-unchecked-390");
      check("(d1) while wrong codes are being counted the check answers nobody: the step says it could not check, in the quiet grey, and names no code good or bad", tw.includes("Couldn't check it just now. Carry on") && !tw.includes("Welcome to the pilot") && !/No access code/.test(tw), tw.slice(0, 200));
      await btn(page, "Continue").click(); await page.waitForTimeout(650); await pickChoice(page, "Rowing");
      await fillDetails(page, { name: "Carried On", email: "carried@example.ie" }); await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const p = named(db, "Carried On");
      check("(d2) …and a real code still makes its account, because the claim is the trigger's and is never slowed", !!p && p.role === "coach" && codeRow(db, "GOOD22").used_by === p.id, JSON.stringify(!!p));
      await ctx.close();
    }

    /* ================= E · the founder's link ================= */
    if (part("e")) for (const width of [390, 320]) {
      const db = freshDb();
      const { ctx, page, text, shot } = await visit(`e ${width}`, db, { width, url: `${BASE}/?access=good22` });
      const t0 = await text(); await shot(`e1-link-landing-${width}`);
      check(`(e1 ${width}) ?access=CODE opens the landing saying You've been invited · Access code, and the code leaves the address`, /You've been invited/.test(t0) && /Access code GOOD22/.test(t0) && !/access=/.test(page.url()), `${page.url()} ${t0.slice(0, 120)}`);
      await btn(page, "Create account").click(); await page.waitForTimeout(1300);
      const t1 = await text(); await shot(`e2-link-access-${width}`);
      check(`(e2 ${width}) Create account goes straight to the code — never Join as — with the boxes filled and the code already checked`,
        /^Access code/.test(t1.trim()) && !/Join as/.test(t1) && (await typed(page)) === "GOOD22" && t1.includes("Welcome to the pilot") && asked(db, "find_access_code").some((r) => r.args.p_code === "GOOD22"), t1.slice(0, 200));
      await btn(page, "Continue").click(); await page.waitForTimeout(650); await pickChoice(page, "Tennis");
      await fillDetails(page, { name: "Linked Coach", email: `linked${width}@example.ie` }); await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const p = named(db, "Linked Coach");
      check(`(e3 ${width}) and the account it makes is a coach's, with the code spent`, !!p && p.role === "coach" && p.sport === "tennis" && codeRow(db, "GOOD22").used_by === p.id, JSON.stringify(!!p));
      await ctx.close();
    }
    if (part("e")) {
      const db = freshDb();
      const { ctx, page, text, shot } = await visit("e4", db, { url: `${BASE}/?access=USED22` });
      await btn(page, "Create account").click(); await page.waitForTimeout(1300);
      const t = await text(); await shot("e4-link-used-390");
      check("(e4) a link whose code is already used lands on the code with the reason, the line for a new one under it", /^Access code/.test(t.trim()) && t.includes("That code has already been used") && t.includes("@noscasports"), t.slice(0, 220));
      await page.locator('[aria-label="Back"]').click(); await page.waitForTimeout(500);
      check("(e5) Back from a linked code is the landing, where Sign in is", /Create account/.test(await text()) && /Sign in/.test(await text()), (await text()).slice(0, 80));
      await ctx.close();
      /* opened by somebody already signed in: it is sign-up's alone, and the app is offered nothing */
      const db2 = freshDb();
      const u = db2.users["adult@t.ie"];
      const ctx2 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
      const page2 = await ctx2.newPage(); await M.attach(page2, db2); await M.injectSession(page2, M.session(u, db2));
      await page2.goto(`${BASE}/?access=GOOD22`, { waitUntil: "networkidle" }); await M.settle(page2); await page2.waitForTimeout(900);
      const t2 = await M.rootText(page2);
      check("(e6) opened by a player who is signed in, the link offers nothing and asks the database nothing about the code", !/You've been invited/.test(t2) && !/access=/.test(page2.url()) && asked(db2, "find_access_code").length === 0 && asked(db2, "find_coach_by_code").length === 0 && !codeRow(db2, "GOOD22").used_at, t2.slice(0, 120));
      await ctx2.close();
    }

    /* ================= F · the two "offs": the switch open, and a project with no door ================= */
    if (part("f")) {
      const db = freshDb(); db.coachSignup = "open";
      const { ctx, page, text, shot } = await visit("f1", db, { url: `${BASE}/?access=GOOD22` });
      const t0 = await text();
      await btn(page, "Create account").click(); await page.waitForTimeout(500);
      const t1 = await text(); await pickChoice(page, "Coach");
      const t2 = await text(); await shot("f1-open-coach-goes-to-sport-390");
      await pickChoice(page, "Padel"); await fillDetails(page, { name: "February Coach", email: "february@example.ie" }); await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const p = named(db, "February Coach");
      check("(f1) with the switch open a coach is asked for no code: Join as › Coach goes straight to Main sport, an old link is an ordinary visit, the account is made, and no code is spent",
        !/You've been invited/.test(t0) && /Join as/.test(t1) && !/Access code/.test(t1) && /^Main sport/.test(t2.trim()) && !!p && p.role === "coach" && !("access_code" in db.signups[0].data) && !codeRow(db, "GOOD22").used_at && asked(db, "find_access_code").length === 0,
        JSON.stringify({ t0: t0.slice(0, 40), t1: t1.slice(0, 20), t2: t2.slice(0, 20), made: !!p }));
      await ctx.close();
    }
    if (part("f")) {
      const db = freshDb(); db.noAccess = true;
      const { ctx, page, text, shot } = await visit("f2", db, { url: `${BASE}/?access=GOOD22` });
      const t0 = await text();
      await btn(page, "Create account").click(); await page.waitForTimeout(500); await pickChoice(page, "Coach");
      const t2 = await text(); await shot("f2-old-sql-coach-goes-to-sport-390");
      await pickChoice(page, "Squash"); await fillDetails(page, { name: "Before The Door", email: "before@example.ie" }); await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const p = named(db, "Before The Door");
      check("(f2) on a project whose SQL has not been re-run there is no door and no box that does nothing: Coach goes straight to Main sport, the account is made as it always was",
        !/You've been invited/.test(t0) && /^Main sport/.test(t2.trim()) && !/Access code/.test(t2) && !!p && p.role === "coach" && asked(db, "coach_signup_open").length >= 1 && asked(db, "find_access_code").length === 0,
        JSON.stringify({ t2: t2.slice(0, 30), made: !!p }));
      await ctx.close();
      /* and the founder's own account there sees no Pilot codes: the column that names it is not there yet */
      const f = await boot("f3", db, "founder");
      await f.toSettings();
      const tf = await f.text();
      check("(f3) …and there Settings offers the founder no Pilot codes, since the database does not yet name him", !(await M.hasSetting(f.page, "settings-pilot")) && !/Pilot codes/.test(tf) && asked(db, "list_access_codes").length === 0, tf.slice(0, 160));
      await f.ctx.close();
    }

    /* ================= G · the founder's screen ================= */
    if (part("g")) for (const width of [390, 320]) {
      const db = freshDb();
      const { ctx, page, toSettings, text, shot } = await boot(`g ${width}`, db, "founder", { width });
      await toSettings();
      const first = await page.evaluate(() => { const rows = [...document.querySelectorAll("[data-category]")]; return rows.length ? { id: rows[0].getAttribute("data-category"), words: rows[0].textContent.trim() } : null; });
      await shot(`g1-settings-${width}`);
      check(`(g1 ${width}) Settings' first row for the founder is Pilot codes`, !!first && first.id === "pilot" && first.words === "Pilot codes" && asked(db, "list_access_codes").length === 0, JSON.stringify(first));
      await page.locator('[data-category="pilot"]').first().dispatchEvent("click"); await page.waitForTimeout(1300);
      const t0 = await text(); await shot(`g2-pilot-codes-${width}`);
      const rows = () => page.evaluate(() => [...document.querySelectorAll("[data-code-row]")].map((r) => ({ code: r.getAttribute("data-code-row"), state: r.getAttribute("data-state"), words: r.textContent.replace(/\s+/g, " ").trim(), button: !!r.querySelector("button[aria-expanded]") })));
      const r0 = await rows();
      check(`(g2 ${width}) Pilot codes lists every code with whom it was for and where it stands — the unused first, then used by whom and when, then revoked and expired`,
        /^Pilot codes/.test(t0.trim()) && t0.includes("1 unused · 1 used") && r0.map((r) => r.code).join(",") === "GOOD22,USED22,REVK22,EXPD22"
          && /Seán Murphy · Golf · Heronsford/.test(r0[0].words) && /GOOD22/.test(r0[0].words) && /Unused/.test(r0[0].words)
          && /Used by Niamh Byrne/.test(r0[1].words) && /Golf/.test(r0[1].words) && /Wed 2 Dec/.test(r0[1].words)
          && /Revoked/.test(r0[2].words) && /Tue 1 Dec/.test(r0[2].words) && /^EXPD22/.test(r0[3].words) && /Expired/.test(r0[3].words) && /Fri 27 Nov/.test(r0[3].words),
        JSON.stringify(r0));
      check(`(g3 ${width}) only a code that can still be used unfolds: the used, the revoked and the expired are words, with no key to press`, r0[0].button && !r0[1].button && !r0[2].button && !r0[3].button && (await page.locator('[data-tour="pilot-revoke"]').count()) === 0, JSON.stringify(r0.map((r) => r.button)));

      /* a new code: the plus, whom it is for, Create */
      await page.locator('[data-tour="pilot-new"]').click(); await page.waitForTimeout(600);
      await shot(`g4-new-code-form-${width}`);
      const form = await text();
      await page.locator('[data-tour="pilot-form"] input').first().fill(width === 320 ? LONG : "  Aoife Brennan · Tennis · Kestrel LTC  ");
      await page.locator('[data-tour="pilot-create"]').click(); await page.waitForTimeout(1300);
      const issue = asked(db, "issue_access_code")[0];
      const fresh = db.accessCodes.find((c) => !["GOOD22", "USED22", "REVK22", "EXPD22"].includes(c.code));
      const madeCard = page.locator('[data-tour="pilot-made"]');
      const shownCode = (await page.locator("[data-pilot-code]").count()) ? (await page.locator("[data-pilot-code]").innerText()).trim() : "";
      await shot(`g5-code-made-${width}`);
      check(`(g4 ${width}) New code: a line for whom it is for and how long it lasts, then Create — one call, the label trimmed, lasting for good`,
        /For/.test(form) && /Lasts/.test(form) && /For good/.test(form) && !!issue && issue.args.p_days === null && issue.args.p_label === (width === 320 ? LONG : "Aoife Brennan · Tennis · Kestrel LTC") && !!fresh && ALPHABET.test(fresh.code) && fresh.created_by === IDS.founder,
        JSON.stringify(issue && issue.args));
      check(`(g5 ${width}) the code stands large on its card with whom it is for, and heads the list as Unused`, (await madeCard.count()) === 1 && shownCode === (fresh ? fresh.code : "~") && (await rows())[0].code === (fresh ? fresh.code : "~") && (await page.locator('[data-tour="pilot-form"]').count()) === 0,
        JSON.stringify({ shownCode, first: (await rows())[0] }));
      await madeCard.locator('[data-tour="pilot-copy"]').click(); await page.waitForTimeout(500);
      const clip1 = await clipboard(page), toast1 = await text();
      await madeCard.locator('[data-tour="pilot-share"]').click(); await page.waitForTimeout(600);
      const clip2 = await clipboard(page);
      check(`(g6 ${width}) Copy link puts the one link on the clipboard — the app's address, ?access= and the code — and says so; Share hands on a line of welcome with the same link`,
        clip1 === `${BASE}/?access=${fresh.code}` && /Link copied/.test(toast1) && !!clip2 && clip2.includes(`${BASE}/?access=${fresh.code}`) && clip2.includes(`Your access code is ${fresh.code}.`), JSON.stringify({ clip1, clip2 }));
      const fg = await fits(page), fl = await floor(page, "[data-settings-page='pilot']");
      const cut = await page.evaluate(() => { const c = document.querySelector("[data-pilot-code]"); const names = [...document.querySelectorAll("[data-code-name]")]; return { code: c ? c.scrollWidth > c.clientWidth + 1 : null, names: names.filter((n) => n.scrollWidth > n.clientWidth + 1).length }; });
      check(`(g7 ${width}) the screen is whole on the phone: nothing past its edge, the code and every name uncut, no word under 12px, every key 44 to a finger`, fg.scroll && fg.over.length === 0 && cut.code === false && cut.names === 0 && fl.small.length === 0 && fl.short.length === 0, JSON.stringify({ fg, cut, fl }));
      /* the card's two keys: one line, each word whole, and the pair in the middle of the card */
      const pair = await page.evaluate(() => {
        const card = document.querySelector('[data-tour="pilot-made"]'); if (!card) return null;
        const a = card.querySelector('[data-tour="pilot-copy"]').getBoundingClientRect(), b = card.querySelector('[data-tour="pilot-share"]').getBoundingClientRect(), c = card.getBoundingClientRect();
        return { sameLine: Math.abs(a.top - b.top) < 1, left: Math.round(a.left - c.left), right: Math.round(c.right - b.right), tall: Math.round(Math.max(a.height, b.height)) };
      });
      check(`(g7b ${width}) Copy link and Share stand side by side in the middle of the card, never one under the other`, !!pair && pair.sameLine && Math.abs(pair.left - pair.right) <= 2 && pair.left >= 16 && pair.tall <= 48, JSON.stringify(pair));

      /* a code that lasts a week */
      await page.locator('[data-tour="pilot-new"]').click(); await page.waitForTimeout(500);
      await page.locator('[data-tour="pilot-lasts"] button', { hasText: "7 days" }).click(); await page.waitForTimeout(300);
      await page.locator('[data-tour="pilot-create"]').click(); await page.waitForTimeout(1300);
      const week = asked(db, "issue_access_code")[1], weekRow = db.accessCodes[db.accessCodes.length - 1];
      const until = (await rows()).find((r) => r.code === weekRow.code);
      check(`(g8 ${width}) a code may last seven days: asked for with its days, unlabelled it is listed by the code itself, with the day it runs out`,
        !!week && week.args.p_days === 7 && week.args.p_label === null && !!weekRow.expires_at && !!until && until.words.startsWith(weekRow.code) && /Unused · until /.test(until.words), JSON.stringify({ args: week && week.args, row: until }));

      /* Revoke: asks once, takes the code back, touches nobody. The week's code is the one on the card. */
      const target = `[data-code-row="${weekRow.code}"]`;
      await page.locator(`${target} button[aria-expanded]`).click(); await page.waitForTimeout(500);
      await shot(`g9-row-unfolded-${width}`);
      const unfoldedKeys = await page.locator(`${target} [data-tour="pilot-copy"], ${target} [data-tour="pilot-share"], ${target} [data-tour="pilot-revoke"]`).count();
      /* Revoke at the row's right edge, clear of the keys: beside them at 390, on a line of its own at 320 */
      const edge = await page.evaluate((sel) => {
        const row = document.querySelector(sel), rv = row.querySelector('[data-tour="pilot-revoke"]').getBoundingClientRect(), sh = row.querySelector('[data-tour="pilot-share"]').getBoundingClientRect(), words = row.querySelector("[data-code-name]").parentElement.parentElement.getBoundingClientRect();
        return { gapRight: Math.round(words.right - rv.right), clear: rv.left >= sh.right + 8 || rv.top >= sh.bottom - 1 };
      }, target);
      await page.locator(`${target} [data-tour="pilot-revoke"]`).click(); await page.waitForTimeout(400);
      await shot(`g10-revoke-asks-${width}`);
      const asks = await text();
      await page.locator(`${target} button`, { hasText: "Keep it" }).click(); await page.waitForTimeout(400);
      const keptIt = asked(db, "revoke_access_code").length === 0 && !weekRow.revoked_at;
      await page.locator(`${target} [data-tour="pilot-revoke"]`).click(); await page.waitForTimeout(400);
      await page.locator(`${target} [data-tour="pilot-revoke-go"]`).click(); await page.waitForTimeout(1300);
      const after = (await rows()).find((r) => r.code === weekRow.code), tr2 = await text();
      await shot(`g11-revoked-${width}`);
      check(`(g9 ${width}) an unused row unfolds to Copy link · Share · Revoke; Revoke asks once, Keep it changes nothing, Revoke takes that code back and no other, says Revoked, its card goes and the row is words again`,
        unfoldedKeys === 3 && edge.clear && Math.abs(edge.gapRight) <= 2 && /Nobody has used it/.test(asks) && keptIt && asked(db, "revoke_access_code").length === 1 && !!weekRow.revoked_at && !fresh.revoked_at && !!after && after.state === "revoked" && !after.button && /Revoked/.test(tr2) && (await madeCard.count()) === 0,
        JSON.stringify({ unfoldedKeys, keptIt, after }));
      check(`(g10 ${width}) and the coach whose account a used code made is as she was`, db.profiles[IDS.coach].role === "coach" && !!codeRow(db, "USED22").used_at && !codeRow(db, "USED22").revoked_at, "");

      /* the switch */
      const sw = page.locator('[data-tour="pilot-switch"]');
      await sw.scrollIntoViewIfNeeded(); const sw0 = M.norm(await sw.innerText());
      await sw.locator("button").first().click(); await page.waitForTimeout(400);
      await sw.locator("button", { hasText: "Open to all" }).click(); await page.waitForTimeout(500);
      await page.locator('[data-tour="pilot-open-ask"]').scrollIntoViewIfNeeded(); await shot(`g12-switch-asks-${width}`);
      const ask = M.norm(await page.locator('[data-tour="pilot-open-ask"]').innerText());
      await page.locator('[data-tour="pilot-open-ask"] button', { hasText: "Keep it by code" }).click(); await page.waitForTimeout(400);
      const stayed = db.coachSignup === "code" && asked(db, "set_coach_signup").length === 0;
      await sw.locator("button").first().click(); await page.waitForTimeout(400);
      await sw.locator("button", { hasText: "Open to all" }).click(); await page.waitForTimeout(400);
      await page.locator('[data-tour="pilot-open-go"]').click(); await page.waitForTimeout(1200);
      const sw1 = M.norm(await sw.innerText()), topen = await text();
      await shot(`g13-switch-open-${width}`);
      check(`(g11 ${width}) the switch reads Coach sign-up · By code; Open to all asks first, Keep it by code changes nothing, Open sign-up throws it — one call — and the row says Open to all`,
        /Coach sign-up\s*By code/.test(sw0) && /Any coach can then create an account, with no code/.test(ask) && stayed && db.coachSignup === "open" && asked(db, "set_coach_signup").length === 1 && asked(db, "set_coach_signup")[0].args.p_open === true && /Coach sign-up\s*Open to all/.test(sw1) && /Open to all coaches/.test(topen),
        JSON.stringify({ sw0, ask, stayed, sw1 }));
      await sw.locator("button").first().click(); await page.waitForTimeout(400);
      await sw.locator("button", { hasText: "By code" }).click(); await page.waitForTimeout(1100);
      check(`(g12 ${width}) …and By code shuts it again at a tap, with nothing to confirm`, db.coachSignup === "code" && asked(db, "set_coach_signup").length === 2 && /Coach sign-up\s*By code/.test(M.norm(await sw.innerText())), db.coachSignup);

      /* found from Settings' own search */
      await M.back(page); await page.waitForTimeout(500);
      await page.locator('input[placeholder="Search settings"]').fill("access"); await page.waitForTimeout(600);
      const found = await text();
      check(`(g13 ${width}) Settings' search finds it by "access"`, /Pilot codes/.test(found), found.slice(0, 200));
      await ctx.close();
    }

    /* ================= H · nobody else ================= */
    if (part("h")) for (const role of ["coach", "adult", "parent", "junior"]) {
      const db = freshDb();
      const { ctx, page, api, toSettings, text } = await boot(`h ${role}`, db, role);
      await toSettings();
      const t = await text();
      const offered = await M.hasSetting(page, "settings-pilot");
      await page.locator('input[placeholder="Search settings"]').fill("pilot"); await page.waitForTimeout(600);
      const searched = await text();
      const list = await api("POST", "rpc/list_access_codes", {});
      const issue = await api("POST", "rpc/issue_access_code", { p_label: "for me", p_days: null });
      const revoke = await api("POST", "rpc/revoke_access_code", { p_code: "GOOD22" });
      const flip = await api("POST", "rpc/set_coach_signup", { p_open: true });
      const table = await api("GET", "access_codes?select=*");
      const flag = await api("PATCH", `profiles?id=eq.${IDS[role]}`, { is_admin: true });
      const words = (r) => r.status === 400 && r.body && r.body.message === "Only the pilot's own account can do that.";
      check(`(h ${role}) Settings offers no Pilot codes and its search finds none; the list, a new code, a revoke and the switch are each refused in words; the table and the flag that names the founder are refused outright`,
        !offered && !/Pilot codes/.test(t) && !/Pilot codes/.test(searched) && [list, issue, revoke, flip].every(words) && table.status === 403 && flag.status === 403
          && db.accessCodes.length === 4 && !codeRow(db, "GOOD22").revoked_at && db.coachSignup === "code" && db.profiles[IDS[role]].is_admin === false,
        JSON.stringify({ offered, s: [list, issue, revoke, flip, table, flag].map((r) => r.status) }));
      await ctx.close();
    }

    /* ================= I · a try never confirmed gives its code back (12 December, nosca.sql section 6b) =================
       With "Confirm email" on, the trigger spends a coach's code with the account, before anybody confirms it. A coach
       who saw the address they had mistyped tapped Use a different email and met a code the database called used. */
    if (part("i")) for (const release of [true, false]) {
      const db = freshDb(); db.confirmEmail = true; if (!release) db.noRelease = true;
      const { ctx, page, text, shot } = await visit(`i ${release ? "release" : "none"}`, db);
      await toAccess(page);
      await boxes(page).first().fill("good22"); await page.waitForTimeout(950);
      await btn(page, "Continue").click(); await page.waitForTimeout(700);
      await pickChoice(page, "Golf");
      await fillDetails(page, { name: "Seán Murphy", email: "sean@exmaple.example" });
      await btn(page, "Create account").click(); await page.waitForTimeout(1900);
      const t1 = await text(), first = named(db, "Seán Murphy");
      check(`(i1 ${release ? "release" : "none"}) with "Confirm email" on the first try makes its account and spends the code before anybody confirms it: Check your inbox, at the address as typed`,
        /Check your inbox/.test(t1) && t1.includes("sean@exmaple.example") && !!first && codeRow(db, "GOOD22").used_by === first.id, t1.slice(0, 160));
      await btn(page, "Use a different email").click(); await page.waitForTimeout(800);
      await page.getByLabel("Email", { exact: true }).fill("sean@example.ie");
      await btn(page, "Create account").click(); await page.waitForTimeout(2200);
      const t2 = await text(), now = Object.values(db.profiles).filter((p) => p.name === "Seán Murphy");
      if (release) {
        await shot("i2-second-try-inbox");
        check("(i2) Use a different email: what the first try spent comes back on the spot — asked with that try's own address — the first account goes, and the same code makes the coach's account at the right address",
          /Check your inbox/.test(t2) && t2.includes("sean@example.ie") && now.length === 1 && now[0].id !== first.id && now[0].role === "coach" && codeRow(db, "GOOD22").used_by === now[0].id
            && !db.users["sean@exmaple.example"] && !db.profiles[first.id]
            && db.rpcs.some((r) => r.fn === "release_unconfirmed_code" && r.args.p_code === "GOOD22" && r.args.p_email === "sean@exmaple.example"),
          JSON.stringify({ t: t2.slice(0, 120), accounts: now.length, used: codeRow(db, "GOOD22").used_by, released: db.released }));
      } else {
        check("(i3) on a project without the function the second try meets what it always met: the code reads used on its step, and the first try's account stands",
          /^Access code/.test(t2.trim()) && t2.includes("That code has already been used") && now.length === 1 && now[0].id === first.id && codeRow(db, "GOOD22").used_by === first.id,
          t2.slice(0, 200));
      }
      await ctx.close();
    }

    check("(z) no page errors and nothing on the console", noise.length === 0, noise.slice(0, 4).join(" | "));
  } catch (e) {
    check("the script ran to the end", false, (e && e.stack) || e);
  } finally {
    await browser.close(); M.stopServer(server);
  }
  const { passed, total, results } = summary();
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify({ passed, total, results }, null, 2));
  process.exit(0);
})();
