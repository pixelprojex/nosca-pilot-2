/* THE PAPERWORK, TRUE AND READABLE (11 December). The design audit of 10
   December found the Privacy Policy saying three things the app does not do
   (18 as "Ireland's digital age of consent", a consent step before a coach
   records a health note, health notes deleted when coaching ends), sign-up
   asking people to accept two pages nobody could open, the legal pages set in
   14.5px grey, and developer instructions ("run supabase/nosca.sql again", "No
   VAPID key configured", "The database returned:") reaching people.

   (a)  sign-up's line: agreed to and explained, both words links
   (b)  Terms opens over the form, and the form is as it was typed after Back
   (c)  the Privacy Policy says what the app does, and names a mailbox
   (d)  at 320 nothing in the line or the reader is cut or under 12px
   (e)  /terms and /privacy for anybody signed out: the other page one tap
        away, Back to the front door, the browser's Back to the page
   (f)  /privacy signed in is the page, and Back is the app
   (g)  Settings' Terms and Data & permissions, the same words at the body's 16
   (h)  a profile read the database refuses: a sentence, the raw words folded
        under Details
   (i)  the bundle carries none of the developer instructions
   (j)  a write refused in the database's technical words is said as a sentence
   Usage: node legal.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4331), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const COACH = "00000000-0000-4000-8000-00000000c0ac";
const SUPPORT = "help@nosca.ie";   // VITE_SUPPORT_EMAIL in the suites' mock build
function freshDb() {
  const db = M.emptyDb();
  M.addUser(db, { id: COACH, email: "coach@t.ie", meta: { role: "coach", name: "Niamh Byrne", sport: "golf", account_type: "coach" } });
  M.addProfile(db, { id: COACH, role: "coach", name: "Niamh Byrne", sport: "golf", inviteCode: "QW7X2M" });
  return db;
}

const { check, results, summary } = M.checker("legal");
/* headless artefacts, not the app's: aborted font CSS, Chrome refusing vibrate() before a tap */
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const open = async (db, { width = 390, height = 844, as = null } = {}) => {
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(String(e.message || e)));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) errors.push("console: " + m.text()); });
    if (as) await M.injectSession(page, M.session(Object.values(db.users).find((u) => u.id === as), db));
    return { ctx, page, shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const btn = (page, name) => page.getByRole("button", { name, exact: true });
  const reader = (page, doc) => page.locator(`[data-legal-reader="${doc}"]`);
  const readerText = async (page, doc) => M.norm(await reader(page, doc).innerText());
  /* the reader's own Back: the shell's chevron inside it */
  const readerBack = (page, doc) => reader(page, doc).locator('[aria-label="Back"]').first();
  /* every element with words inside a box: cut (wider than it shows) or under the 12px floor */
  const audit = (page, sel) => page.evaluate((sel) => {
    const root = document.querySelector(sel); if (!root) return { missing: true };
    const cut = [], small = [];
    root.querySelectorAll("*").forEach((el) => {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      if (!own) return;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.fontSize) < 12) small.push(`${el.textContent.trim().slice(0, 30)} @${cs.fontSize}`);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== "visible") cut.push(el.textContent.trim().slice(0, 30));
      const r = el.getBoundingClientRect();
      if (r.right > window.innerWidth + 1 || r.left < -1) cut.push(`off-screen: ${el.textContent.trim().slice(0, 30)}`);
    });
    return { cut, small };
  }, sel);
  const toDetails = async (page) => {
    await page.goto(BASE, { waitUntil: "networkidle" });
    await btn(page, "Create account").click(); await page.waitForTimeout(500);
    await btn(page, "Player").click(); await page.waitForTimeout(700);
    await btn(page, "Golf").click(); await page.waitForTimeout(800);
  };

  try {
    /* ---------- (a)–(c) sign-up's line and its reader ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await open(db);
      await toDetails(page);
      const line = page.locator("[data-auth-legal]");
      const said = (await line.count()) ? M.norm(await line.innerText()) : "";
      check("(a) sign-up's line: agreed to and explained — 'By creating an account you agree to the Terms. The Privacy Policy explains how your details are used.'",
        said === "By creating an account you agree to the Terms. The Privacy Policy explains how your details are used.", said);
      check("(a2) …and Terms and Privacy Policy are links, not words", (await page.locator('[data-tour="auth-terms"]').count()) === 1 && (await page.locator('[data-tour="auth-privacy"]').count()) === 1, "");
      check("(a3) nothing on the page still asks anybody to 'accept' a privacy policy", !/accept the Terms|By continuing you accept/i.test(await M.rootText(page)), "");
      await shot("a-details-390");
      await page.getByLabel("Name", { exact: true }).fill("Aoife Nolan");
      await page.getByLabel("Email", { exact: true }).fill("aoife@example.ie");
      await page.locator('[data-tour="auth-terms"]').click(); await page.waitForTimeout(700);
      const tt = (await reader(page, "terms").count()) ? await readerText(page, "terms") : "";
      check("(b) Terms opens over the form: Terms of Service, Last updated 11 December 2026", /^Terms of Service Last updated 11 December 2026/.test(tt), tt.slice(0, 120));
      check("(b2) …saying what sign-up does: under 18 joins with a parent's or guardian's family code; a coach's account may need an access code in the pilot (true whichever way the door is switched)",
        /Anyone under 18 joins with a parent's or guardian's family code, and that adult agrees to these terms for them\./.test(tt) && /a coach's account may need an access code from us/.test(tt) && !/16 or older to hold an account/.test(tt), tt.slice(0, 400));
      check("(b3) …and Nosca in its sentences, never NOSCA", !/NOSCA/.test(tt) && /These terms govern your use of Nosca\./.test(tt), tt.slice(0, 160));
      const body = await reader(page, "terms").locator("[data-legal] section p").first().evaluate((el) => { const cs = getComputedStyle(el); return { size: cs.fontSize, lh: cs.lineHeight, color: cs.color }; });
      check("(b4) the words are the app's 16px body in the ink, at a reading line", body.size === "16px" && parseFloat(body.lh) >= 23 && body.color === "rgb(28, 28, 30)", JSON.stringify(body));
      await shot("b-terms-390");
      await readerBack(page, "terms").click(); await page.waitForTimeout(600);
      check("(b5) Back closes it, and the form is as it was typed", (await reader(page, "terms").count()) === 0
        && (await page.getByLabel("Name", { exact: true }).inputValue()) === "Aoife Nolan" && (await page.getByLabel("Email", { exact: true }).inputValue()) === "aoife@example.ie", "");
      await page.locator('[data-tour="auth-privacy"]').click(); await page.waitForTimeout(700);
      const pv = (await reader(page, "privacy").count()) ? await readerText(page, "privacy") : "";
      check("(c) the Privacy Policy: Ireland's digital age of consent is 16, and Nosca asks a parent's or guardian's family code of everyone under 18",
        /Ireland's digital age of consent is 16\. Nosca asks more: anyone under 18 joins with a parent's or guardian's family code/.test(pv) && !/which is Ireland's digital age of consent/.test(pv), pv.slice(pv.indexOf("Children"), pv.indexOf("Children") + 300));
      check("(c2) …promises no consent step for health notes and no deletion when coaching ends, neither of which exists",
        !/explicit consent before a coach can record/i.test(pv) && !/deleted as soon as a coaching relationship ends/i.test(pv) && /Nosca has no separate place for it/.test(pv), pv.slice(pv.indexOf("Health"), pv.indexOf("Health") + 300));
      /* and, since parting ways (11 December), a coach the player has now whom the player — or a junior's adult —
         shares an earlier lesson with (share_lessons; unshare_lessons stops it): lesson_shares, read through
         my_shared_lesson_ids() in the lessons, lesson_media and so the storage policies */
      check("(c3) …says who reads a lesson: its coach and player, a junior's family, the people at a group lesson, and a coach the player shares it with until they stop",
        /seen by its coach and its player, by the adults in a junior's family, for a group lesson by the people who were at it, and by any coach the player \(or a junior's parent or guardian\) shares it with, until they stop sharing\./.test(pv), pv.slice(pv.indexOf("Video"), pv.indexOf("Video") + 360));
      check("(c4) …and names a mailbox for a person's rights, the site's support address, with Delete account beside it",
        new RegExp(`Email ${SUPPORT.replace(".", "\\.")} and we will reply within one month\\. You can also delete your account yourself`).test(pv) && pv.includes(`contact at ${SUPPORT}.`), pv.slice(pv.indexOf("Your rights"), pv.indexOf("Your rights") + 260));
      check("(c5) …and the Data Protection Commission by its address", /Data Protection Commission \(dataprotection\.ie\)/.test(pv), "");
      check("(c7) …and its Import paragraph says the coach's own voice notes go to a speech service where Nosca writes them down (the live sites answer ready), never that no voice note is sent",
        /Where Nosca writes voice notes down, the coach's own voice notes go the same way to a speech service/.test(pv) && !/no video, photo or voice note is sent/.test(pv), pv.slice(pv.indexOf("Import If"), pv.indexOf("Import If") + 700));
      await shot("c-privacy-390");
      await page.keyboard.press("Escape"); await page.waitForTimeout(500);
      check("(c6) Escape closes it too", (await reader(page, "privacy").count()) === 0, "");
      await ctx.close();
    }
    /* ---------- (d) at 320 ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await open(db, { width: 320, height: 568 });
      await toDetails(page);
      const la = await audit(page, "[data-auth-legal]");
      check("(d) at 320 sign-up's line is whole and over the floor", !la.missing && la.cut.length === 0 && la.small.length === 0, JSON.stringify(la));
      await page.locator('[data-tour="auth-privacy"]').click(); await page.waitForTimeout(700);
      const ra = await audit(page, '[data-legal-reader="privacy"]');
      check("(d2) …and so is the Privacy Policy over it", !ra.missing && ra.cut.length === 0 && ra.small.length === 0, JSON.stringify(ra));
      await shot("d-privacy-320");
      await ctx.close();
    }
    /* ---------- (e) /terms and /privacy, signed out ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await open(db);
      await page.goto(`${BASE}/terms`, { waitUntil: "networkidle" }); await page.waitForTimeout(600);
      check("(e) /terms is the Terms for anybody signed out", (await reader(page, "terms").count()) === 1 && /Terms of Service/.test(await readerText(page, "terms")), (await M.rootText(page)).slice(0, 120));
      await shot("e-terms-public");
      await page.locator('[data-tour="legal-other"]').click(); await page.waitForTimeout(700);
      check("(e2) the Privacy Policy is one tap away, at /privacy", (await reader(page, "privacy").count()) === 1 && new URL(page.url()).pathname === "/privacy", page.url());
      await readerBack(page, "privacy").click(); await page.waitForTimeout(1000);
      const front = await M.rootText(page);
      check("(e3) Back is the front door, at /", /Create account/.test(front) && new URL(page.url()).pathname === "/", `${page.url()} · ${front.slice(0, 80)}`);
      await page.goBack(); await page.waitForTimeout(900);
      check("(e4) …and the browser's Back returns to the page", (await reader(page, "privacy").count()) === 1, page.url());
      await page.goto(`${BASE}/privacy/`, { waitUntil: "networkidle" }); await page.waitForTimeout(500);
      check("(e5) /privacy/ with its slash is the page too", (await reader(page, "privacy").count()) === 1, page.url());
      await ctx.close();
    }
    /* ---------- (f), (g) signed in ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await open(db, { as: COACH });
      await page.goto(`${BASE}/privacy`, { waitUntil: "networkidle" }); await page.waitForTimeout(700);
      check("(f) /privacy signed in is the page, not the app", (await reader(page, "privacy").count()) === 1, (await M.rootText(page)).slice(0, 120));
      await readerBack(page, "privacy").click(); await M.settle(page);
      const app = await M.rootText(page);
      check("(f2) …and Back is the app", (await reader(page, "privacy").count()) === 0 && !/Create account/.test(app) && (await page.locator('[aria-label="Today"]').count()) > 0, app.slice(0, 120));
      /* a coach's face opens Settings */
      await M.tap(page, '[data-tour="profile-pill"]', 900);
      await M.toSetting(page, "settings-terms"); await M.tap(page, '[data-tour="settings-terms"]', 900);
      const st = await M.rootText(page);
      check("(g) Settings' Terms are the same words: dated, a Coaches section before Content", /Last updated 11 December 2026/.test(st) && /Coaches A coach is responsible for what they write about a player\./.test(st) && /Coaches[^]*Content You keep ownership/.test(st), st.slice(0, 300));
      const sz = await page.locator("[data-legal] section p").first().evaluate((el) => getComputedStyle(el).fontSize).catch(() => "none");
      check("(g2) …at the body's 16", sz === "16px", sz);
      await shot("g-settings-terms");
      await M.back(page);
      await M.toSetting(page, "settings-data"); await M.tap(page, '[data-tour="settings-data"]', 900);
      const dp = await M.rootText(page);
      check("(g3) Data & permissions names the mailbox and Delete account, and the microphone's dictation",
        dp.includes(`email ${SUPPORT}. To erase it, open your account in Settings and tap Delete account.`) && /Needed for voice notes and for dictation\./.test(dp), dp.slice(0, 400));
      await ctx.close();
    }
    /* ---------- (h) the account error page ---------- */
    {
      const db = freshDb();
      db.failRest = (table, method) => (/^profiles/.test(table) && method === "GET" ? { status: 500, body: { code: "XX000", message: "relation profiles_x does not exist" } } : null);
      const { ctx, page, shot } = await open(db, { as: COACH });
      await page.goto(BASE, { waitUntil: "networkidle" }); await page.waitForTimeout(2500);
      const t0 = await M.rootText(page);
      check("(h) a profile read the database refuses: Couldn't load your account, and a sentence with the next step",
        /Couldn't load your account/.test(t0) && /Try again in a moment, and contact us if it keeps happening\./.test(t0) && !/The database returned/.test(t0), t0.slice(0, 200));
      check("(h2) …the raw words folded under Details, not on the page", !/relation profiles_x/.test(t0) && (await page.locator("[data-gate-details] summary").count()) === 1, t0.slice(0, 200));
      await shot("h-account-error");
      await page.locator("[data-gate-details] summary").click(); await page.waitForTimeout(300);
      check("(h3) …and there for whoever helps, once Details is opened", /relation profiles_x does not exist/.test(await M.rootText(page)), "");
      db.failRest = null;
      await ctx.close();
    }
    /* ---------- (j) a write the database refuses in its own technical words ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await open(db, { as: COACH });
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await M.tap(page, '[data-tour="profile-pill"]', 900);
      await M.tap(page, '[data-tour="settings-profile"]', 1000);
      await page.getByLabel("Name", { exact: true }).fill("Niamh Byrne Walsh");
      db.failRest = (table, method) => (/^profiles/.test(table) && method === "PATCH"
        ? { status: 400, body: { code: "23514", message: 'new row for relation "profiles" violates check constraint "profiles_name_check"' } } : null);
      await M.tap(page, '[data-tour="profile-save"]', 1400);
      const said = await M.rootText(page);
      check("(j) a write the database refuses in its own words is said as a sentence with the next step, never the words",
        /That didn't save\. Try again in a moment, and contact us if it keeps happening\./.test(said) && !/violates|constraint|relation/.test(said), said.slice(0, 300));
      await shot("j-refused-write");
      db.failRest = null;
      await ctx.close();
    }
    /* ---------- (i) the bundle ---------- */
    {
      /* the app's bundle: every chunk but the admin panel's own entry (assets/admin-*.js, 12 December). That page is the
         founder's, behind its own sign-in and a second factor, and telling him to run nosca.sql is its job; no member
         ever loads it, which (i2) holds: the app's page names no admin chunk. */
      const dir = path.join(distDir, "assets");
      const adminOwn = (f) => /^admin-[\w-]+\.js$/.test(f);
      const js = fs.readdirSync(dir).filter((f) => f.endsWith(".js") && !adminOwn(f)).map((f) => fs.readFileSync(path.join(dir, f), "utf8")).join("\n");
      const appPage = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
      check("(i2) the app's own page loads nothing of the admin panel's entry", !/assets\/admin-[\w-]+\.js/.test(appPage)
        && !/admin-[\w-]+\.js/.test(js), "");
      const said = ["supabase/nosca.sql", "nosca.sql again", "No VAPID key configured", "The VAPID key is not valid", "service worker didn't start", "Couldn't start the service worker",
        "The database returned:", "The subscription wasn't", "coach's app needs updating", "Storage refused it", "avatars bucket is missing", "Ireland's digital age of consent.",
        "By continuing you accept the Terms"];
      const found = said.filter((w) => js.includes(w));
      check("(i) the bundle carries none of the developer instructions or the untrue lines", found.length === 0, found.join(" | "));
    }
    check("(n) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
