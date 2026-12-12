/* THE ADMIN PANEL (12 December; admin.html, src/admin/, supabase/nosca.sql section 13b).
   The founder: "a separate admin login … completely separate … very, very intuitive and comprehensive". It is its
   own page at /admin, signed in to with an account of its own and an authenticator's six digits, and every call
   behind it is refused by the database to anybody else. This walks it against the mock's invented world
   (M.seedAdminWorld): the page before the SQL is re-run; a wrong password; an account that isn't the admin; the
   admin account's first sign-in adding its authenticator (the code read off the screen and worked out as an
   authenticator would, M.mfaCode); a sign-in after, asking for the code; a sign-in at aal1 refused everything; the
   overview's numbers from the seed; a search; a person's page and never their words; the audit; a ban and its
   lift; a pilot code made and revoked and the switch; the feedback; a copy of somebody's data; a deletion; the
   two sign-ins side by side, the app's and the panel's; and the layout at 390 and 1280.
   Usage: node admin.cjs <distDir> <port> <outDir>   (ADMIN_DSF=2 for the founder's screenshots) */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4321), BASE = `http://localhost:${PORT}`;
const DSF = Number(process.env.ADMIN_DSF || 1);
fs.mkdirSync(outDir, { recursive: true });
const { check, summary } = M.checker("admin");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;
const userOf = (db, id) => Object.values(db.users).find((u) => u.id === id);
const payloadOf = (token) => { try { return JSON.parse(Buffer.from(String(token).split(".")[1], "base64url")); } catch { return {}; } };
const SECRET = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP";

function world() { const db = M.emptyDb(); const w = M.seedAdminWorld(db); return { db, w, ids: w.ids }; }
/* the admin account with its authenticator already added */
function withFactor(db, id) {
  const u = userOf(db, id);
  u.factors.push({ id: "fa500000-0000-4000-8000-0000000000f1", friendly_name: "Nosca Admin", factor_type: "totp", status: "verified",
    created_at: new Date(Date.now() - 2 * 864e5).toISOString(), updated_at: new Date().toISOString(), secret: SECRET });
  return u;
}

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const noise = [];
  const open = async (db, { w = 390, h = 844, session = null, hash = "", name = "page", path: at = "/admin" } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: DSF, isMobile: w < 900, hasTouch: w < 900, acceptDownloads: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => noise.push(`${name}: ${String(e.message || e)}`));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) noise.push(`${name}: console: ${m.text()}`); });
    if (session) await M.injectSession(page, session, { key: "nosca.admin.auth", seen: false });
    await page.goto(`${BASE}${at}${hash}`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
    const shot = (file) => page.screenshot({ path: path.join(outDir, `${file}-${w}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const tap = async (page, sel, wait = 600) => { await page.locator(sel).first().click(); await page.waitForTimeout(wait); };
  const typeIn = async (page, sel, value) => { await page.locator(sel).first().fill(value); await page.waitForTimeout(200); };
  const signIn = async (page, email, password) => {
    await typeIn(page, '[data-tour="signin-email"]', email); await typeIn(page, '[data-tour="signin-password"]', password);
    await tap(page, '[data-tour="signin-go"]', 1200);
  };
  const door = (page) => page.evaluate(() => { const d = document.querySelector("[data-door]"); return d ? d.getAttribute("data-door") : (document.querySelector('[data-admin="in"]') ? "in" : null); });
  /* the page's own words and markup, for what must never be in them */
  const markup = (page) => page.evaluate(() => document.documentElement.outerHTML);
  const overflowX = (page) => page.evaluate(() => document.scrollingElement.scrollWidth - window.innerWidth);
  /* a grey line of facts: every fragment of every fact starts inside its line (nothing clipped off its first
     letter), and a fact that starts a line has its dot outside it, clipped — so no line ends or starts on one */
  const factsCut = (page) => page.evaluate(() => {
    const bad = [];
    document.querySelectorAll(".ad-facts").forEach((box) => {
      const b = box.getBoundingClientRect();
      box.querySelectorAll(".ad-facts-i").forEach((f) => {
        const pad = parseFloat(getComputedStyle(f).paddingLeft) || 0;
        [...f.getClientRects()].forEach((r) => { if (r.left + pad < b.left - 0.5 || r.right > b.right + 0.5) bad.push(f.textContent); });
      });
    });
    return bad;
  });
  const rpcAs = (page, token, fn, args = {}) => page.evaluate(async ([t, f, a]) => {
    const r = await fetch(`https://mock.supabase.co/rest/v1/rpc/${f}`, { method: "POST", headers: { "content-type": "application/json", apikey: "mock", authorization: `Bearer ${t}` }, body: JSON.stringify(a) });
    let body = null; try { body = await r.json(); } catch (e) { body = null; }
    return { status: r.status, body };
  }, [token, fn, args]);

  try {
    /* ---------- (a) before the SQL is re-run: the page says so, with the steps, and never a broken page ---------- */
    {
      const { db } = world(); db.noAdmin = true;
      const { ctx, page, text, shot } = await open(db, { name: "setup" });
      const t = await text();
      check("(a) before nosca.sql is re-run, /admin says so in plain words, with the steps — not a sign-in that leads nowhere",
        (await door(page)) === "setup" && /One step in Supabase first/.test(t) && /Run nosca\.sql/.test(t) && /SQL Editor/.test(t) && /Check again/.test(t), t.slice(0, 220));
      await shot("01-setup");
      db.noAdmin = false;
      await tap(page, '[data-tour="setup-retry"]', 1200);
      check("(a2) once it has been run, Check again opens the sign-in", (await door(page)) === "signin", await door(page));
      await ctx.close();
    }

    /* ---------- (b) the door: a wrong password, then an account that isn't the admin ---------- */
    {
      const { db, ids, w } = world();
      const { ctx, page, text, shot } = await open(db, { name: "signin" });
      check("(b) /admin opens on its own sign-in: the deep ground, NOSCA, Admin, and the words that it is for the admin account only",
        (await door(page)) === "signin" && /NOSCA/.test(await text()) && (await page.locator('[data-door="signin"] .ad-badge-admin').textContent()) === "Admin" && /The admin account only/.test(await text())
        && (await page.locator('[data-door="signin"] [data-mark="cast"]').count()) === 1, (await text()).slice(0, 200));
      await shot("02-signin");
      await signIn(page, "panel.admin@nosca.example", "not-the-password");
      check("(b2) a wrong password is said in words, and the door stays shut", (await door(page)) === "signin" && /That email and password don't match/.test(await text()), (await text()).slice(0, 200));
      /* the founder's own coach account: the app's Pilot codes, never the panel */
      await signIn(page, "pilot.owner@nosca.example", w.password);
      const t = await text();
      check("(b3) the founder's own account signs in to nothing here: Not an admin account, with the one line that would name an account, its address filled in",
        (await door(page)) === "notadmin" && /Not an admin account/.test(t) && /insert into public\.admin_accounts/.test(t) && /pilot\.owner@nosca\.example/.test(t), t.slice(0, 260));
      const asked = (db.adminCalls || []).filter((c) => c.by === ids.owner).map((c) => c.fn);
      check("(b4) and it asked the database who it was, and nothing else", asked.length >= 1 && asked.every((f) => f === "admin_whoami"), asked.join(","));
      await shot("03-not-admin");
      await tap(page, '[data-tour="notadmin-out"]', 900);
      check("(b5) Use another account goes back to the sign-in, signed out", (await door(page)) === "signin" && !(await page.evaluate(() => localStorage.getItem("nosca.admin.auth"))), await door(page));
      await ctx.close();
    }

    /* ---------- (c) the admin account's first sign-in: the authenticator added, then the panel ---------- */
    let adminSession = null;
    {
      const { db, ids, w } = world();
      const { ctx, page, text, shot } = await open(db, { name: "enroll" });
      await signIn(page, "panel.admin@nosca.example", w.password);
      await page.waitForTimeout(800);
      const secret = await page.locator('[data-tour="enroll-secret"]').getAttribute("data-secret").catch(() => null);
      const t = await text();
      check("(c) the admin account's first sign-in asks for an authenticator: the two apps named, the code to scan (a picture that loads), the key to type, the six boxes",
        (await door(page)) === "enroll" && /Add your authenticator/.test(t) && /Google Authenticator/.test(t) && /Microsoft Authenticator/.test(t)
        && (await page.locator('[data-tour="enroll-qr"]').evaluate((img) => img.complete && img.naturalWidth > 0).catch(() => false)) && /^[A-Z2-7]{32}$/.test(secret || "") && (await page.locator('[data-tour="admin-code"]').count()) === 1, `${secret} ${t.slice(0, 200)}`);
      const link = (await page.locator('[data-tour="enroll-link"]').getAttribute("href").catch(() => "")) || "";
      check("(c2) on a phone, one tap hands the key to the authenticator on it (otpauth://), named Nosca Admin",
        link.startsWith("otpauth://totp/") && link.includes(`secret=${secret}`) && link.includes("issuer=Nosca%20Admin"), link);
      await shot("04-enroll");
      const factor = userOf(db, ids.admin).factors[0];
      check("(c3) the key on the screen is the factor's own", !!factor && factor.secret === secret && factor.status === "unverified", JSON.stringify(factor && { s: factor.status }));
      /* a wrong code first */
      const wrong = String((Number(M.mfaCode(secret)) + 1) % 1e6).padStart(6, "0");
      await page.locator('[data-tour="admin-code"]').fill(wrong); await page.waitForTimeout(1200);
      check("(c4) a wrong code is said in words, and nothing opens", (await door(page)) === "enroll" && /That code isn't right/.test(await text()) && factor.status === "unverified", await door(page));
      await page.locator('[data-tour="admin-code"]').fill(M.mfaCode(secret)); await page.waitForTimeout(2200);
      const held = await page.evaluate(() => JSON.parse(localStorage.getItem("nosca.admin.auth") || "null"));
      check("(c5) the code the authenticator shows turns it on and opens the panel: the factor verified, the sign-in aal2",
        (await door(page)) === "in" && factor.status === "verified" && !!held && payloadOf(held.access_token).aal === "aal2", `${await door(page)} ${factor.status} ${held && payloadOf(held.access_token).aal}`);
      check("(c6) the panel's sign-in is its own: kept under nosca.admin.auth, and the app's nosca.auth never written",
        !!held && (await page.evaluate(() => localStorage.getItem("nosca.auth"))) === null, "");
      check("(c7) the first look of the session is written to the audit log, under the admin account's address",
        (db.adminAudit || []).filter((a) => a.action === "admin.open" && a.actor === ids.admin && a.actor_email === "panel.admin@nosca.example").length === 1, JSON.stringify(db.adminAudit));
      adminSession = held;
      await ctx.close();
    }

    /* ---------- (d) every sign-in after: the six digits; and Sign out ---------- */
    {
      const { db, ids, w } = world(); withFactor(db, ids.admin);
      const { ctx, page, text, shot } = await open(db, { name: "challenge" });
      await signIn(page, "panel.admin@nosca.example", w.password);
      check("(d) a sign-in after asks for the code, and never offers to add another authenticator",
        (await door(page)) === "challenge" && /Enter your code/.test(await text()) && userOf(db, ids.admin).factors.length === 1, (await text()).slice(0, 160));
      await tap(page, '[data-tour="challenge-lost"]', 400);
      check("(d2) a lost phone is answered: the line for Supabase's SQL editor that takes the old authenticator away, the address filled in",
        /delete from auth\.mfa_factors/.test(await text()) && /panel\.admin@nosca\.example/.test(await text()), (await text()).slice(0, 300));
      await shot("05-challenge");
      await page.locator('[data-tour="admin-code"]').fill("000000"); await page.waitForTimeout(1100);
      check("(d3) a wrong code is said, and the door stays shut", (await door(page)) === "challenge" && /That code isn't right/.test(await text()), "");
      await page.locator('[data-tour="admin-code"]').fill(M.mfaCode(SECRET)); await page.waitForTimeout(2200);
      check("(d4) the right one opens the panel on the overview", (await door(page)) === "in" && (await page.locator('[data-screen="overview"]').count()) === 1, await door(page));
      await tap(page, '[data-tab="more"]', 900);
      await tap(page, '[data-tour="account-signout"]', 1200);
      check("(d5) Sign out is the sign-in again, and nothing of the panel's sign-in is left on the device",
        (await door(page)) === "signin" && !(await page.evaluate(() => localStorage.getItem("nosca.admin.auth"))), await door(page));
      await ctx.close();
    }

    /* ---------- (e) a password alone (aal1) opens nothing, and the database refuses it everything ---------- */
    {
      const { db, ids } = world(); withFactor(db, ids.admin);
      const aal1 = M.session(userOf(db, ids.admin), db, { aal: "aal1" });
      const { ctx, page } = await open(db, { session: aal1, name: "aal1" });
      check("(e) the admin account signed in with a password alone is at the code, never in the panel", (await door(page)) === "challenge", await door(page));
      const r1 = await rpcAs(page, aal1.access_token, "admin_dashboard");
      const r2 = await rpcAs(page, aal1.access_token, "admin_people", { p_query: "wren" });
      const r3 = await rpcAs(page, aal1.access_token, "admin_ban", { p_user: ids.wren, p_reason: "test" });
      check("(e2) and the database refuses it every look and every action, in words — the overview, a search, a ban",
        [r1, r2, r3].every((r) => r.status >= 400 && r.body && r.body.message === "Only the admin account can do that.") && !userOf(db, ids.wren).banned_until,
        JSON.stringify([r1.status, r2.status, r3.status]));
      /* somebody else's sign-in, with a second factor even: the founder's own coach account */
      const owner = M.session(userOf(db, ids.owner), db, { aal: "aal2" });
      const r4 = await rpcAs(page, owner.access_token, "admin_person", { p_user: ids.wren });
      const r5 = await rpcAs(page, owner.access_token, "admin_issue_access_code", { p_label: "x" });
      check("(e3) the founder's own account is refused the same, at aal2 too — the panel is the admin account's alone",
        [r4, r5].every((r) => r.status >= 400 && r.body && r.body.message === "Only the admin account can do that."), JSON.stringify([r4, r5]));
      check("(e4) no refused call wrote to the audit log", (db.adminAudit || []).length === 0, JSON.stringify(db.adminAudit));
      await ctx.close();
    }

    /* ---------- the panel itself, at 390 and at 1280 ---------- */
    for (const [W, H] of [[390, 844], [1280, 800]]) {
      const { db, ids, w } = world(); const u = withFactor(db, ids.admin);
      const sess = M.session(u, db, { aal: "aal2" });
      const { ctx, page, text, shot } = await open(db, { w: W, h: H, session: sess, name: `panel-${W}` });
      const tag = W === 390 ? "" : " (1280)";
      const people = Object.values(db.profiles).filter((p) => !db.admins.includes(p.id));
      const kinds = { coach: 0, player: 0, parent: 0, junior: 0 }; people.forEach((p) => { kinds[M.adminKind(db, p)] += 1; });
      const seen7 = people.filter((p) => { const x = userOf(db, p.id); const t = Math.max(Date.parse(x.last_sign_in_at || 0) || 0, Date.parse(x.seen_at || 0) || 0); return Date.now() - t < 7 * 864e5; }).length;

      /* ---------- (f) the overview's numbers, from the seed ---------- */
      const fig = (k) => page.locator(`[data-figure="${k}"]`).first().innerText().catch(() => "");
      const kindFig = async (name) => page.evaluate((n) => { const r = [...document.querySelectorAll('[data-chart="overview-kinds"] [data-bar]')].find((x) => x.querySelector(".name").textContent.startsWith(n)); return r ? r.querySelector(".fig").textContent : null; }, name);
      check(`(f) the overview leads with everybody on Nosca, the admin account never counted, and each kind${tag}`,
        (await fig("people")) === String(people.length) && people.length === 17 && (await kindFig("Coaches")) === String(kinds.coach)
        && (await kindFig("Players")) === String(kinds.player) && (await kindFig("Parents")) === String(kinds.parent) && (await kindFig("Juniors")) === String(kinds.junior),
        `${await fig("people")} ${JSON.stringify(kinds)}`);
      check(`(f2) who was here in the last 7 days, and the week's lessons, bookings and messages, as the seed has them${tag}`,
        (await fig("active-7")) === String(seen7) && Number(await fig("week-lessons")) >= 1, `${await fig("active-7")} vs ${seen7}`);
      const bars = await page.locator('[data-chart="signups"] rect[data-week]').count();
      check(`(f3) sign-ups week by week: twelve columns, each with its own figure on hover and focus${tag}`, bars === 12, String(bars));
      await page.locator('[data-chart="signups"] rect[data-week]').last().focus(); await page.waitForTimeout(300);
      check(`(f4) a column focused says its week and its figure${tag}`, /This week so far/.test(await page.locator(".ad-tip").first().innerText().catch(() => "")), "");
      await tap(page, '[data-tour="signups-table"]', 400);
      check(`(f5) and every chart has its table${tag}`, (await page.locator('[data-tour="overview-signups"] table[data-table] tbody tr').count()) === 12, "");
      await tap(page, '[data-tour="signups-table"]', 300);
      check(`(f6) nothing is wider than the screen${tag}`, (await overflowX(page)) <= 0, String(await overflowX(page)));
      await shot("06-overview");
      if (W === 390) { await page.evaluate(() => window.scrollTo(0, 1100)); await page.waitForTimeout(300); await shot("06b-overview-use"); await page.evaluate(() => window.scrollTo(0, 0)); }
      const railShown = await page.locator(".ad-rail").isVisible(), tabsShown = await page.locator(".ad-tabs").isVisible();
      check(`(f7) ${W === 390 ? "a phone has the deep bar and five tabs, no rail" : "a computer has the deep rail with every section, no tabs"}`,
        W === 390 ? (!railShown && tabsShown && (await page.locator(".ad-tab").count()) === 5) : (railShown && !tabsShown && (await page.locator(".ad-rail-link").count()) === 7), `${railShown} ${tabsShown}`);
      if (W === 390) {
        const small = await page.evaluate(() => [...document.querySelectorAll(".ad-tab, .ad-key, .ad-filter")].filter((b) => b.offsetParent && b.getBoundingClientRect().height < 40).length);
        check("(f8) every tab and key is big enough for a finger", small === 0, String(small));
      }

      /* ---------- (g) people: a search by name and by address, the kinds and the states; never an admin account ---------- */
      await (W === 390 ? tap(page, '[data-tab="people"]', 1200) : tap(page, '[data-nav="people"]', 1200));
      const rowNames = () => page.evaluate(() => [...document.querySelectorAll('[data-tour="people-list"] .ad-row-name')].map((x) => x.textContent));
      check(`(g) People lists everybody but the admin account, newest first${tag}`, (await rowNames()).length === 17 && !(await rowNames()).includes("panel.admin") && (await rowNames())[0] === "Lee Harte", (await rowNames()).join(", "));
      await shot("07-people");
      await typeIn(page, '[data-tour="people-search"]', "hollo"); await page.waitForTimeout(1100);
      check(`(g2) a search by part of a name finds them${tag}`, JSON.stringify(await rowNames()) === JSON.stringify(["Wren Holloway"]), (await rowNames()).join(", "));
      await typeIn(page, '[data-tour="people-search"]', "ASH.PENROSE@"); await page.waitForTimeout(1100);
      check(`(g3) …and by part of their address, in any case${tag}`, JSON.stringify(await rowNames()) === JSON.stringify(["Ashling Penrose"]), (await rowNames()).join(", "));
      await typeIn(page, '[data-tour="people-search"]', "panel.admin"); await page.waitForTimeout(1100);
      check(`(g4) the admin account is never found, even by its own address${tag}`, (await rowNames()).length === 0 && /Nobody by that name/.test(await text()), "");
      await typeIn(page, '[data-tour="people-search"]', ""); await page.waitForTimeout(700);
      await tap(page, '[data-filter="coach"]', 1000);
      check(`(g5) Coaches lists the six coaches alone${tag}`, (await rowNames()).length === kinds.coach && (await page.locator('[data-tour="people-list"] [data-kind="coach"]').count()) === kinds.coach
        && (await page.locator('[data-tour="people-list"] [data-kind="coach"] .ad-facts-i').first().textContent()) === "Coach", (await rowNames()).join(", "));
      await tap(page, '[data-filter="state:unconfirmed"]', 1000);
      check(`(g6) Not confirmed lists those who never confirmed their address${tag}`, JSON.stringify((await rowNames()).sort()) === JSON.stringify(["Lee Harte", "Pia Lund"]), (await rowNames()).join(", "));
      await tap(page, '[data-filter="all"]', 1000);
      check(`(g7) each search is written to the audit log with its words${tag}`, (db.adminAudit || []).some((a) => a.action === "people.search" && a.details.query === "hollo"), "");
      check(`(g8) each row's grey line of facts is whole: no letter cut, no line ending on a dot${tag}`, (await factsCut(page)).length === 0, (await factsCut(page)).join(" | "));

      /* ---------- (h) a person's page, and never their words ---------- */
      await typeIn(page, '[data-tour="people-search"]', "wren"); await page.waitForTimeout(1100);
      await tap(page, `[data-person="${ids.wren}"]`, 1300);
      const pt = await text();
      check(`(h) a person's page: their name, address, kind and sport, their coach, and how much they have done${tag}`,
        /Wren Holloway/.test(pt) && /wren\.holloway@nosca\.example/.test(pt) && /Player · Golf/.test(pt) && /Bree Calder/.test(pt)
        && (await page.locator('[data-count="Lessons"] .n').innerText()) === "7" && (await page.locator('[data-count="Clips sent"] .n').innerText()) === "1"
        && (await page.locator('[data-count="Messages sent"] .n').innerText()) === "1" && /Signed up/.test(pt) && /Last here/.test(pt), pt.slice(0, 400));
      const html = await markup(page);
      const leaked = w.words.filter((x) => html.includes(x));
      check(`(h2) and never the words of a message, a lesson's note, a tip or a review — not on the page, not in its markup${tag}`, leaked.length === 0 && /never shown here/.test(pt), leaked.join(" | "));
      check(`(h3) the look is written down, with whose account it was${tag}`, (db.adminAudit || []).some((a) => a.action === "person.view" && a.target === ids.wren && /Wren Holloway/.test(a.target_label)), "");
      check(`(h4) the page fits the screen${tag}`, (await overflowX(page)) <= 0, String(await overflowX(page)));
      await shot("08-person");

      if (W === 390) {
        /* ---------- (j) ban and lift it: a reason first, every time ---------- */
        await tap(page, '[data-tour="person-ban"]', 600);
        const goKey = page.locator('[data-tour="sheet-go"]');
        check("(j) Ban opens a sheet that says what a ban does, and the key waits for a reason",
          /can't sign in from now on/.test(await text()) && /Nothing of theirs is deleted/.test(await text()) && (await goKey.isDisabled()), "");
        await shot("09-sheet-ban");
        await typeIn(page, '[data-tour="reason"]', "Abusive messages to a coach");
        await goKey.click(); await page.waitForTimeout(1300);
        const wu = userOf(db, ids.wren);
        check("(j2) banned: a hundred years on, her devices cleared, the chip on her page, the reason in the log",
          !!wu.banned_until && Date.parse(wu.banned_until) > Date.now() + 99 * 365 * 864e5 && !db.pushSubs.some((x) => x.user_id === ids.wren)
          && (await page.locator('[data-tour="person-banned"]').count()) === 1 && (db.adminAudit || []).some((a) => a.action === "account.ban" && a.target === ids.wren && a.reason === "Abusive messages to a coach"),
          `${wu.banned_until}`);
        const tried = await page.evaluate(async () => { const r = await fetch("https://mock.supabase.co/auth/v1/token?grant_type=password", { method: "POST", headers: { "content-type": "application/json", apikey: "mock" }, body: JSON.stringify({ email: "wren.holloway@nosca.example", password: "panel-pass-2026" }) }); return { status: r.status, body: await r.json() }; });
        check("(j3) and she can't sign in to the app", tried.status === 400 && /banned/i.test(tried.body.msg || ""), JSON.stringify(tried));
        await tap(page, '[data-tour="person-unban"]', 600);
        await typeIn(page, '[data-tour="reason"]', "Apologised; spoke with the coach");
        await page.locator('[data-tour="sheet-go"]').click(); await page.waitForTimeout(1300);
        check("(j4) Lift the ban, with its reason: she signs in again, and the log has both",
          !userOf(db, ids.wren).banned_until && (await page.locator('[data-tour="person-banned"]').count()) === 0
          && (db.adminAudit || []).some((a) => a.action === "account.unban" && a.reason === "Apologised; spoke with the coach"), "");

        /* ---------- (m) a copy of her data, on request ---------- */
        await tap(page, '[data-tour="person-export"]', 600);
        await typeIn(page, '[data-tour="reason"]', "Asked for a copy by email");
        await shot("10-sheet-export");
        const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.locator('[data-tour="sheet-go"]').click()]);
        let file = null; try { file = dl ? JSON.parse(fs.readFileSync(await dl.path(), "utf8")) : null; } catch (e) { file = null; }
        const day = new Date(), pad = (n) => String(n).padStart(2, "0");
        check("(m) Download their data hands over the very file she would download herself: her address, her lessons, her threads — named as hers",
          !!dl && dl.suggestedFilename() === `nosca-data-wren-${day.getFullYear()}-${pad(day.getMonth() + 1)}-${pad(day.getDate())}.json`
          && !!file && file.email === "wren.holloway@nosca.example" && file.about === "Everything Nosca holds about you" && Array.isArray(file.lessons) && file.lessons.length === 8
          && Array.isArray(file.messages) && file.messages.length === 3, dl ? dl.suggestedFilename() : "no download");
        check("(m2) and the copy is in the log, with why", (db.adminAudit || []).some((a) => a.action === "account.export" && a.target === ids.wren && a.reason === "Asked for a copy by email"), "");
        await page.waitForTimeout(600);

        /* ---------- (n) a deletion on request, as the person's own would be ---------- */
        await page.goto(`${BASE}/admin#person/${ids.finn}`, { waitUntil: "networkidle" }); await page.waitForTimeout(1200);
        await tap(page, '[data-tour="person-delete"]', 600);
        check("(n) Delete says it is exactly what the person's own deletion does, that it can't be undone, offers the copy first, and waits for a reason",
          /Exactly what happens when somebody deletes their own account/.test(await text()) && /can't be undone/.test(await text())
          && (await page.locator('[data-tour="sheet-export-first"]').count()) === 1 && (await page.locator('[data-tour="sheet-go"]').isDisabled()), "");
        await shot("11-sheet-delete");
        await typeIn(page, '[data-tour="reason"]', "Asked to delete their account, by email");
        await page.locator('[data-tour="sheet-go"]').click(); await page.waitForTimeout(1800);
        const finnRow = db.adminAudit.find((a) => a.action === "account.delete" && a.target === ids.finn);
        check("(n2) the account goes, their coach is told they left Nosca, and the panel is back on People without them",
          !db.profiles[ids.finn] && !userOf(db, ids.finn) && db.notifications.some((x) => x.user_id === ids.dev && x.title === "Finn Arden left Nosca")
          && (await page.locator('[data-screen="people"]').count()) === 1 && !(await rowNames()).includes("Finn Arden"), (await rowNames()).join(", "));
        check("(n3) the log keeps the deletion and why under the name alone, and forgets whose the earlier looks were",
          !!finnRow && finnRow.target_label === "Finn Arden" && finnRow.reason === "Asked to delete their account, by email"
          && db.adminAudit.filter((a) => a.target === ids.finn && a.action !== "account.delete").every((a) => a.target_label === null), JSON.stringify(finnRow));

        /* ---------- (i) the audit log ---------- */
        await tap(page, '[data-tab="more"]', 900);
        await tap(page, '[data-tour="more-audit"]', 1200);
        const at = await text();
        check("(i) the audit log reads the actions newest first, each with why: the deletion, the copy, the lift and the ban",
          /Deleted the account of Finn Arden/.test(at) && /Downloaded the data of Wren Holloway/.test(at) && /Lifted the ban on Wren Holloway/.test(at) && /Banned Wren Holloway/.test(at)
          && at.indexOf("Deleted the account of") < at.indexOf("Banned Wren") && /Asked to delete their account, by email/.test(at) && !/Looked at/.test(at), at.slice(0, 500));
        check("(i1) each entry's time and who did it are whole on their line", (await factsCut(page)).length === 0, (await factsCut(page)).join(" | "));
        await shot("12-audit");
        await tap(page, '[data-tour="audit-show"] [data-value="all"]', 1200);
        check("(i2) Everything adds every look: the overview, the searches, the person looked at", /Looked at Wren Holloway/.test(await text()) && /Searched people for “hollo”/.test(await text()) && /Looked at the overview/.test(await text()), (await text()).slice(0, 300));
      }

      /* ---------- (k) a pilot code made and revoked, and the switch ---------- */
      await (W === 390 ? tap(page, '[data-tab="codes"]', 1200) : tap(page, '[data-nav="codes"]', 1200));
      check(`(k) Pilot codes lists every code with where it stands${tag}`, (await page.locator("[data-code-row]").count()) === db.accessCodes.length && (await page.locator('[data-code-row][data-state="used"]').count()) === 5, "");
      await typeIn(page, '[data-tour="codes-for"]', "Rowan Fitch · Golf · Heronsford");
      await tap(page, '[data-tour="codes-lasts"] [data-value="week"]', 200);
      await tap(page, '[data-tour="codes-create"]', 1300);
      const made = await page.locator("[data-code]").first().getAttribute("data-code").catch(() => null);
      const madeRow = db.accessCodes.find((c) => c.code === made);
      check(`(k2) a new code for seven days stands large on its card, with Copy link and Share; it is the database's, made by the admin account${tag}`,
        /^[A-Z2-9]{6}$/.test(made || "") && !!madeRow && madeRow.label === "Rowan Fitch · Golf · Heronsford" && madeRow.created_by === ids.admin
        && Math.abs(Date.parse(madeRow.expires_at) - Date.now() - 7 * 864e5) < 864e5 && (await page.locator('[data-tour="codes-copy"]').count()) === 1 && (await page.locator('[data-tour="codes-share"]').count()) === 1, made);
      await shot("13-codes-made");
      await page.locator(`[data-code-row="${made}"] [data-tour="codes-revoke"]`).click(); await page.waitForTimeout(500);
      await page.locator('[data-tour="sheet-go"]').click(); await page.waitForTimeout(1200);
      check(`(k3) Revoke asks once, then the code lets nobody in; both are in the log${tag}`,
        !!madeRow.revoked_at && (await page.locator(`[data-code-row="${made}"][data-state="revoked"]`).count()) === 1
        && db.adminAudit.some((a) => a.action === "code.create" && a.details.code === made) && db.adminAudit.some((a) => a.action === "code.revoke" && a.details.code === made), "");
      await tap(page, '[data-tour="codes-switch-seg"] [data-value="open"]', 600);
      check(`(k4) Open to all asks before it opens${tag}`, /Open coach sign-up to all\?/.test(await text()) && db.coachSignup === "code", "");
      await page.locator('[data-tour="sheet-go"]').click(); await page.waitForTimeout(1100);
      const opened = db.coachSignup === "open";
      await tap(page, '[data-tour="codes-switch-seg"] [data-value="code"]', 1100);
      check(`(k5) …then opens coach sign-up, and By code puts it back; both in the log${tag}`, opened && db.coachSignup === "code"
        && db.adminAudit.some((a) => a.action === "signup.open") && db.adminAudit.some((a) => a.action === "signup.code"), `${opened} ${db.coachSignup}`);
      check(`(k6) the page fits the screen, and every code's line of facts is whole${tag}`, (await overflowX(page)) <= 0 && (await factsCut(page)).length === 0, `${await overflowX(page)} ${(await factsCut(page)).join(" | ")}`);

      /* ---------- (l) the feedback box ---------- */
      await (W === 390 ? tap(page, '[data-tab="feedback"]', 1200) : tap(page, '[data-nav="feedback"]', 1200));
      const notes = await page.evaluate(() => [...document.querySelectorAll("[data-feedback] .ad-quote")].map((x) => x.textContent));
      check(`(l) the website's feedback reads newest first, in the visitors' own words${tag}`,
        JSON.stringify(notes) === JSON.stringify(["Lovely app. When does it open to every coach?", "Could the feed play a little slower on a phone?", "The diary is so easy to read"]), JSON.stringify(notes));
      await shot("14-feedback");

      /* ---------- the system and the account ---------- */
      await (W === 390 ? (async () => { await tap(page, '[data-tab="more"]', 900); await tap(page, '[data-tour="more-system"]', 1300); })() : tap(page, '[data-nav="system"]', 1300));
      const st = await text();
      check(`(o) System: the live build, the database's three jobs and how they last ran, the import's use today, whether notifications leave, and Resend${tag}`,
        /Live on the site/.test(st) && /Drill reminders/.test(st) && /Lesson reminders/.test(st) && /Birthdays: sixteen and eighteen/.test(st) && /Ran fine/.test(st)
        && /124/.test(st) && /of 10,000 sorting calls today/.test(st) && /They leave the database for phones/.test(st)
        && (await page.locator('[data-tour="system-resend"]').getAttribute("href")) === "https://resend.com/emails", st.slice(0, 400));
      await shot("15-system");
      await (W === 390 ? (async () => { await tap(page, '[data-tour="bar-back"]', 900); })() : tap(page, '[data-nav="more"]', 1000));
      const mt = await text();
      check(`(o2) the account: who is signed in, the authenticator, the Home Screen, Sign out${tag}`,
        /panel\.admin@nosca\.example/.test(mt) && /On since/.test(mt) && /Home Screen/.test(mt) && (await page.locator('[data-tour="account-signout"]').count()) === 1, mt.slice(0, 300));
      await shot("16-account");
      check(`(o3) no screen is wider than the screen${tag}`, (await overflowX(page)) <= 0, String(await overflowX(page)));
      await ctx.close();
    }

    /* ---------- (p) the two sign-ins side by side: the app as the founder, the panel as the admin ---------- */
    {
      const { db, ids } = world(); const u = withFactor(db, ids.admin);
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const page = await ctx.newPage(); await M.attach(page, db);
      await M.injectSession(page, M.session(userOf(db, ids.owner), db), { key: "nosca.auth" });
      await M.injectSession(page, M.session(u, db, { aal: "aal2" }), { key: "nosca.admin.auth", seen: false });
      await page.goto(`${BASE}/admin`, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
      const inPanel = (await door(page)) === "in";
      await page.goto(`${BASE}/`, { waitUntil: "networkidle" }); await M.settle(page);
      const appText = await M.rootText(page);
      const keys = await page.evaluate(() => ({ app: JSON.parse(localStorage.getItem("nosca.auth") || "null"), panel: JSON.parse(localStorage.getItem("nosca.admin.auth") || "null") }));
      check("(p) in one browser the app is the founder's own account and the panel the admin account, each under its own key, neither touching the other",
        inPanel && !!keys.app && keys.app.user.id === ids.owner && !!keys.panel && keys.panel.user.id === ids.admin && !/Sign in/.test(appText.slice(0, 40)), JSON.stringify({ inPanel, app: keys.app && keys.app.user.id, panel: keys.panel && keys.panel.user.id }));
      await ctx.close();
    }

    /* ---------- (q) the native shell carries none of it; the app's worker keeps none of it ---------- */
    {
      const pre = JSON.parse(fs.readFileSync(path.join(distDir, "precache.json"), "utf8")).files;
      const adminHtml = fs.readFileSync(path.join(distDir, "admin.html"), "utf8");
      const adminJs = (adminHtml.match(/src="(\/assets\/admin-[^"]+\.js)"/) || [])[1];
      check("(q) the app's worker keeps nothing of the panel for a plane: admin.html and its own script are not in /precache.json",
        !!adminJs && !pre.includes(adminJs) && !pre.includes("/admin.html") && pre.includes("/index.html"), adminJs);
      check("(q2) the panel has its own manifest and icon: Nosca Admin, at /admin",
        (() => { try { const m = JSON.parse(fs.readFileSync(path.join(distDir, "admin", "manifest.webmanifest"), "utf8")); return m.name === "Nosca Admin" && m.start_url === "/admin" && m.scope === "/admin" && fs.existsSync(path.join(distDir, "admin", "icon-512.png")); } catch (e) { return false; } })()
        && /<meta name="robots" content="noindex, nofollow"/.test(adminHtml), "");
    }

    check("(z) no page errors and nothing on the console", noise.length === 0, noise.slice(0, 4).join(" | "));
  } catch (e) {
    check("the suite ran to the end", false, String(e && e.stack || e));
  } finally {
    await browser.close(); M.stopServer(server);
    summary();
  }
})();
