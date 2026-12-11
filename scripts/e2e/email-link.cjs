/* AN EMAIL'S LINK, TAPPED (11 December). The sign-up and reset emails link to the app's own page,
   /confirm?token_hash=…&type=email|recovery (supabase/email/*.html), which spends nothing until the person taps its
   one key: a mail scanner that opens every link to check it used the one-time link up first, and the person met
   "That link has expired or was already used" (Supabase's docs, "Email prefetching"). This walks it against the
   mock (mock.cjs answers POST /auth/v1/verify; M.issueLink sends a link):
     (a) a reset link: the page, no request to the server on opening or on a reload, the address clean, the tap
         is one request and opens New password, the new password is saved and the app opens;
     (b) a link already spent says so, and its key goes to Reset password;
     (c) a sign-up's link: Confirm email opens the app signed in;
     (d) a link of another kind is no link: the front door;
     (e) Back sets the link aside, for a reload too;
     (f) the tap with no network says so and keeps the key; with the network back it goes through;
     (g) the page at 320: nothing off the screen.
   Usage: node email-link.cjs <distDir> <port> <outDir> [only] */
const path = require("path");
const fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");

const [distDir, portArg, outDir, onlyArg] = process.argv.slice(2);
const ONLY = (onlyArg || "").split(",").filter(Boolean);
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;
const PORT = Number(portArg || 4173);
const BASE = `http://localhost:${PORT}`;
const PLAYER_ID = "00000000-0000-4000-8000-0000000e1a11";
fs.mkdirSync(outDir, { recursive: true });

function freshDb() {
  const db = M.emptyDb();
  M.addUser(db, { id: PLAYER_ID, email: "ann@example.ie", password: "secret123", meta: { role: "player", name: "Ann Burke", sport: "golf", account_type: "adult" } });
  M.addProfile(db, { id: PLAYER_ID, role: "player", name: "Ann Burke", sport: "golf", type: "adult", dob: "1990-04-02", createdAt: "2026-02-01T00:00:00Z" });
  return db;
}

const results = [];
async function scenario(browser, name, fn, opts = {}) {
  if (ONLY.length && !ONLY.some((o) => name.startsWith(o))) return;
  const db = freshDb();
  const ctx = await browser.newContext({ viewport: { width: opts.width || 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e && e.message || e)));
  page.on("console", (m) => { if (m.type() === "error") errors.push("console: " + m.text()); });
  await M.attach(page, db, opts);
  const r = { name, ok: false, notes: [], errors, shots: [] };
  const shot = async (label) => { const f = path.join(outDir, `${name}-${label}.png`); await page.screenshot({ path: f }); r.shots.push(path.basename(f)); };
  try { await fn({ page, db, ctx, shot, note: (s) => r.notes.push(s) }); r.ok = errors.filter((e) => !IGNORED.test(e) && !(opts.offlineOk && /Failed to fetch|ERR_INTERNET_DISCONNECTED/.test(e))).length === 0 && !r.notes.some((n) => n.startsWith("FAIL")); }
  catch (e) { r.notes.push("FAIL threw: " + (e && e.message || e).split("\n")[0]); try { await shot("threw"); } catch { /* page gone */ } }
  results.push(r);
  await ctx.close();
  const errs = errors.filter((e) => !IGNORED.test(e) && !(opts.offlineOk && /Failed to fetch|ERR_INTERNET_DISCONNECTED/.test(e)));
  console.log(`${r.ok ? "PASS" : "FAIL"}  ${name}\n      ${r.notes.join("\n      ")}${errs.length ? "\n      errors: " + errs.slice(0, 3).join(" | ") : ""}`);
}

const rootText = M.rootText;
const btn = (page, name) => page.getByRole("button", { name, exact: true });
const verifies = (db) => (db.verifies || []).length;
const keyOf = (page) => page.locator("[data-confirm-link]").first();

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    await scenario(browser, "a-reset-link-waits-for-the-tap", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "recovery");
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=recovery`, { waitUntil: "networkidle" });
      await page.waitForTimeout(2000); await shot("page");
      let t = await rootText(page);
      if (!/Reset password/.test(t) || !/Next, choose a new password/.test(t)) { note("FAIL the reset link did not open its page: " + t.slice(0, 160)); return; }
      if (!(await btn(page, "Continue").count())) note("FAIL no Continue key");
      if (verifies(db)) note("FAIL opening the page spent the link: " + verifies(db) + " request(s) to verify");
      else note("opening the page sent nothing to the server");
      if (/token_hash/.test(page.url())) note("FAIL the link stayed in the address: " + page.url()); else note("the address is clean: " + page.url());
      if (db.log.some((l) => /\/auth\/v1\/verify/.test(l))) note("FAIL a verify request went out before the tap");
      await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(1500);
      t = await rootText(page);
      if (!/Reset password/.test(t)) note("FAIL a reload before the tap lost the link: " + t.slice(0, 120)); else note("a reload before the tap keeps the page");
      if (verifies(db)) note("FAIL the reload spent the link");
      await btn(page, "Continue").click(); await page.waitForTimeout(1800); await shot("new-password");
      t = await rootText(page);
      if (verifies(db) !== 1) note("FAIL the tap made " + verifies(db) + " verify requests, not one");
      else if (db.verifies[0].token_hash !== hash || db.verifies[0].type !== "recovery") note("FAIL the tap sent the wrong link: " + JSON.stringify(db.verifies[0]));
      if (!/New password/.test(t)) { note("FAIL the tap did not open New password: " + t.slice(0, 140)); return; }
      note("one tap, one request, and New password opens");
      const pws = page.locator('input[type="password"]');
      await pws.nth(0).fill("newsecret9"); await pws.nth(1).fill("newsecret9");
      await btn(page, "Save").click(); await page.waitForTimeout(1500);
      if (db.users["ann@example.ie"].password !== "newsecret9") note("FAIL the new password was not saved");
      else note("the new password is saved");
      await page.waitForTimeout(6800);
      t = await rootText(page);
      if (/New password|Reset password|Create account/.test(t.slice(0, 60))) note("FAIL the app did not open after the new password: " + t.slice(0, 100));
      else note("the app opens, signed in");
      await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(1500);
      t = await rootText(page);
      if (/Reset password/.test(t.slice(0, 60)) && (await keyOf(page).count())) note("FAIL a spent link's page came back on a reload");
    });

    await scenario(browser, "b-spent-link-says-so", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "recovery");
      db.linkTokens[hash].used = true;   /* a mail scanner opened it first, before this page existed */
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=recovery`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      await btn(page, "Continue").click(); await page.waitForTimeout(1500); await shot("spent");
      let t = await rootText(page);
      if (!/That link has expired or was already used/.test(t)) { note("FAIL a spent link did not say so: " + t.slice(0, 160)); return; }
      note("a spent link says it has expired or was already used");
      if (!(await btn(page, "Send a new one").count())) { note("FAIL no Send a new one key"); return; }
      await btn(page, "Send a new one").click(); await page.waitForTimeout(1200); await shot("reset");
      t = await rootText(page);
      if (!/Reset password/.test(t) || !(await page.getByLabel("Email", { exact: true }).count())) note("FAIL Send a new one did not open Reset password: " + t.slice(0, 140));
      else note("Send a new one opens Reset password, ready for the address");
      if (await keyOf(page).count()) note("FAIL the link's page is still up");
    });

    await scenario(browser, "c-sign-up-link-opens-the-app", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "email");
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=email`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500); await shot("page");
      let t = await rootText(page);
      if (!/Confirm your email/.test(t) || !(await btn(page, "Confirm email").count())) { note("FAIL the sign-up link did not open its page: " + t.slice(0, 140)); return; }
      if (verifies(db)) note("FAIL opening the page spent the link");
      await btn(page, "Confirm email").click(); await page.waitForTimeout(1500);
      if (verifies(db) !== 1 || db.verifies[0].type !== "email") note("FAIL the tap did not verify the sign-up's link once: " + JSON.stringify(db.verifies || []));
      await page.waitForTimeout(6800); await shot("app");
      t = await rootText(page);
      if (/Confirm your email|Create account|Sign in/.test(t.slice(0, 80))) note("FAIL the app did not open signed in: " + t.slice(0, 120));
      else note("Confirm email opens the app, signed in");
    });

    await scenario(browser, "d-other-kinds-are-no-link", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "magiclink");
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=magiclink`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500); await shot("front-door");
      const t = await rootText(page);
      if (await keyOf(page).count()) note("FAIL a link of another kind opened the page");
      else if (!/Create account/.test(t)) note("FAIL not the front door: " + t.slice(0, 120));
      else note("a link the app does not send is the front door");
      if (/token_hash/.test(page.url())) note("FAIL the link stayed in the address");
    });

    await scenario(browser, "e-back-sets-it-aside", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "recovery");
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=recovery`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      await page.getByRole("button", { name: "Back" }).first().click(); await page.waitForTimeout(900); await shot("after-back");
      let t = await rootText(page);
      if (await keyOf(page).count()) { note("FAIL Back left the link's page up"); return; }
      if (!/Create account/.test(t)) note("FAIL Back did not land on the front door: " + t.slice(0, 120)); else note("Back lands on the front door");
      await page.reload({ waitUntil: "networkidle" }); await page.waitForTimeout(1500);
      if (await keyOf(page).count()) note("FAIL a reload brought the set-aside link back"); else note("a reload stays on the front door");
      if (verifies(db)) note("FAIL setting the link aside spent it");
      else note("the link was never spent");
    });

    await scenario(browser, "f-no-network-at-the-tap", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "recovery");
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=recovery`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500);
      db.offline = true;
      await btn(page, "Continue").click(); await page.waitForTimeout(2500); await shot("offline");
      let t = await rootText(page);
      if (!/No connection. Try again/.test(t)) note("FAIL no connection not said: " + t.slice(0, 160)); else note("no connection is said");
      if (!(await btn(page, "Continue").count())) { note("FAIL the key went away"); return; }
      db.offline = false;
      await btn(page, "Continue").click(); await page.waitForTimeout(1800);
      t = await rootText(page);
      if (!/New password/.test(t)) note("FAIL the second tap, with the network back, did not open New password: " + t.slice(0, 120));
      else note("with the network back the same key opens New password");
    }, { offlineOk: true });

    await scenario(browser, "g-the-page-at-320", async ({ page, db, shot, note }) => {
      const hash = M.issueLink(db, "ann@example.ie", "recovery");
      await page.goto(`${BASE}/confirm?token_hash=${hash}&type=recovery`, { waitUntil: "networkidle" });
      await page.waitForTimeout(1500); await shot("320");
      const off = await page.evaluate(() => [...document.querySelectorAll("#root *")].filter((e) => {
        const r = e.getBoundingClientRect(); return r.width && (r.right > window.innerWidth + 0.5 || r.left < -0.5);
      }).map((e) => (e.textContent || e.tagName).trim().slice(0, 30)).slice(0, 4));
      if (off.length) note("FAIL off the screen at 320: " + off.join(" | ")); else note("nothing off the screen at 320");
      const key = await btn(page, "Continue").boundingBox();
      if (!key || key.height < 44) note("FAIL the key is under 44 tall: " + JSON.stringify(key)); else note(`the key is ${Math.round(key.height)} tall`);
    }, { width: 320 });
  } finally {
    await browser.close(); M.stopServer(server);
  }
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
  console.log(`\nemail-link: ${results.filter((r) => r.ok).length}/${results.length} passing`);
  process.exit(0);
})();
