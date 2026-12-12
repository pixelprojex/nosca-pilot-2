/* SYNC. Settings › Version says which build this phone is running, and
   Sync beneath it asks the server (/version.json) by hand: the newest
   build loads, or the toast says Up to date with the build it has, or
   why the server could not be asked. The auto check on every return to
   the front is the same function; this is the one the person taps.
   And signed out (12 December): the front door asks on a return to the
   front as well, and reloads to a newer build only when nothing typed
   would be lost, opening again where the person was.
   Usage: node sync.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4321), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17" };
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  return db;
}

const { check, results, summary } = M.checker("sync");
const near = (x, y, tol) => Math.abs(x - y) <= tol;
const built = (() => { try { return JSON.parse(fs.readFileSync(path.join(distDir, "version.json"), "utf8")).built; } catch (e) { return null; } })();

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const errors = [];
  /* what the "server" says it is serving: the build itself, a newer one, or nothing useful */
  const serve = { mode: "same" };
  const boot = async (role) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.route("**/version.json*", (r) => {
      if (serve.mode === "same") return r.continue();
      if (serve.mode === "newer") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ built: "2999-01-01T00:00:00.000Z" }) });
      return r.fulfill({ status: 500, contentType: "text/plain", body: "" });
    });
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  const rows = (page) => ({ version: page.locator('[data-tour="settings-version"]'), sync: page.locator('[data-tour="settings-sync"]') });
  const openSettings = async (page) => {
    await tap(page, '[data-tour="profile-pill"], [aria-label="Your profile"]', 800);
    if (await page.locator('[data-tour="sheet-settings"]').count()) await tap(page, '[data-tour="sheet-settings"]', 900);
    await M.toSetting(page, "settings-version");
  };

  try {
    check("(0) the build wrote /version.json with its stamp", typeof built === "string" && built.length > 10, String(built));

    /* ---------- the coach ---------- */
    {
      const { ctx, page, text, shot } = await boot("coach");
      await openSettings(page);
      const { version, sync } = rows(page);
      await sync.scrollIntoViewIfNeeded().catch(() => {});
      await page.waitForTimeout(300);
      const vt = M.norm((await version.count()) ? await version.innerText() : "");
      const value = vt.replace(/^Version\s*/, "");
      check("(a) Settings › Version reads the build's day and time", (await version.count()) === 1 && /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun) \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) · \d{1,2}:\d{2} (am|pm)$/.test(value), vt);
      const [bv, bs] = await Promise.all([version.boundingBox(), sync.boundingBox()]);
      /* the next box down: the list's own 10px between two boxes, nothing else */
      /* 23 November: a row of words carries no icon — Sync is the word on the row's 16 inset and the chevron (a
         refresh glyph on a green tile led it for two days), and Version above it the word and the build as its value,
         whole, in the sub grey on the right with no chevron: it opens nothing */
      const [lv, ls] = [await M.rowLead(page, '[data-tour="settings-version"]'), await M.rowLead(page, '[data-tour="settings-sync"]')];
      check("(a2) Sync sits directly beneath it as the next box, one row, the word and a chevron — no glyph before it — and no sub", (await sync.count()) === 1 && !!bv && !!bs && near(bs.x, bv.x, 1) && near(bs.width, bv.width, 1) && bs.y - (bv.y + bv.height) >= 0 && bs.y - (bv.y + bv.height) <= 16 && M.norm(await sync.innerText()) === "Sync"
        && M.plainRow(ls) && ls.inset === 16 && ls.h === 56, JSON.stringify({ bv, bs, ls, t: (await sync.count()) ? await sync.innerText() : "" }));
      check("(a3) Version is the word and its value: the build whole on the right in the sub grey, nothing before the word and no chevron after",
        M.plainRow(lv, { glyphs: [] }) && lv.inset === 16 && lv.value === value && !lv.valueCut && lv.valueColor === "rgb(95, 95, 101)" && lv.valueRight === 0, JSON.stringify(lv));
      await shot("01-version-sync");

      /* the server has this very build: Up to date, naming it */
      serve.mode = "same";
      await tap(page, '[data-tour="settings-sync"]', 700);
      const t1 = await text();
      check("(b) the server serving this build: Sync says Up to date and names the build it has", /Up to date/.test(t1) && t1.includes(value), t1.slice(-160));
      await shot("02-up-to-date");
      await page.waitForTimeout(1500);
      check("(b2) …and the toast has gone, the row still there", !/Up to date/.test(await text()) && (await sync.count()) === 1, (await text()).slice(-120));

      /* the server cannot be asked */
      serve.mode = "fail";
      await tap(page, '[data-tour="settings-sync"]', 700);
      check("(c) a server that cannot be asked says so", /Couldn't reach the server/.test(await text()), (await text()).slice(-120));
      await page.waitForTimeout(1600);

      /* no connection */
      await ctx.setOffline(true);
      await tap(page, '[data-tour="settings-sync"]', 700);
      check("(d) with no connection Sync says No connection", /No connection/.test(await text()), (await text()).slice(-120));
      await ctx.setOffline(false);
      await page.waitForTimeout(1800);

      /* the search, on Settings' first page, finds both rows */
      await M.back(page);
      await page.locator('input[aria-label="Search settings"]').fill("update"); await page.waitForTimeout(400);
      check("(e) searching Settings for \"update\" finds Version and Sync", (await version.count()) === 1 && (await sync.count()) === 1 && (await page.locator('[data-tour="settings-tour"]').count()) === 0, (await text()).slice(0, 160));
      await page.locator('input[aria-label="Search settings"]').fill(""); await page.waitForTimeout(300);

      /* a newer build on the server: Sync loads it — the app reloads and comes back on its feet */
      serve.mode = "newer";
      const reloaded = page.waitForEvent("load", { timeout: 6000 }).then(() => true).catch(() => false);
      await M.toSetting(page, "settings-sync");
      await page.evaluate(() => { window.__nosca_alive = 1; });
      await tap(page, '[data-tour="settings-sync"]', 300);
      const did = await reloaded;
      serve.mode = "same";
      const alive = await page.evaluate(() => window.__nosca_alive === 1).catch(() => false);
      check("(f) a newer build on the server: Sync reloads the app", did && !alive, JSON.stringify({ did, alive }));
      await M.settle(page);
      const t2 = await text();
      /* the tab bar is icons alone since 18 November: home is the Today tab being the current one */
      const onToday = (await page.locator('[aria-current="page"][aria-label="Today"]').count()) === 1;
      check("(f2) …which comes back on its feet, on the coach's home", onToday && !/Settings/.test(t2.slice(0, 40)), t2.slice(0, 120));
      await shot("03-after-reload");
      await ctx.close();
    }

    /* ---------- the player: the same two rows ---------- */
    {
      const { ctx, page, text } = await boot("adult");
      await openSettings(page);
      const { version, sync } = rows(page);
      await sync.scrollIntoViewIfNeeded().catch(() => {});
      check("(g) a player's Settings carries Version and Sync too", (await version.count()) === 1 && (await sync.count()) === 1, (await text()).slice(-200));
      serve.mode = "same";
      await tap(page, '[data-tour="settings-sync"]', 700);
      check("(g2) …and Sync answers them the same way", /Up to date/.test(await text()), (await text()).slice(-120));
      await ctx.close();
    }

    /* ---------- signed out: the front door updates itself (12 December) ----------
       Nothing asked the server while nobody was signed in, so a tab left on Sign in or Reset password ran the
       bundle it was opened with for as long as it stayed open: on 11 December the founder's tab on nosca.ie said
       the raw "Error sending recovery email" four hours after the build that words it. On a return to the front
       the front door asks too, at most once a minute, and reloads to a newer build only when nothing typed would
       be lost — and the reloaded page opens where the person was, the email they typed in its field. */
    {
      const asked = { n: 0 };
      const btn = (page, name) => page.getByRole("button", { name, exact: true });
      const out = async (url = BASE) => {
        const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
        const page = await ctx.newPage(); await M.attach(page, db);
        page.on("pageerror", (e) => errors.push(`signed out: ${String(e.message || e)}`));
        await page.route("**/version.json*", (r) => {
          asked.n += 1;
          if (serve.mode === "same") return r.continue();
          if (serve.mode === "newer") return r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ built: "2999-01-01T00:00:00.000Z" }) });
          return r.fulfill({ status: 500, contentType: "text/plain", body: "" });
        });
        await page.goto(url, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
        return { ctx, page };
      };
      /* a return to the front, as a phone says it — the window focused, or the page shown again — with the server
         on `mode`; true when the page reloaded. `comeBack.asked` is how many times that return asked the server, so
         a page that stays is seen to have asked and been answered "newer", never to have stayed by not asking */
      const comeBack = async (page, { how = "focus", mode = "newer" } = {}) => {
        serve.mode = mode;
        const n0 = asked.n;
        await page.evaluate(() => { window.__nosca_alive = 1; });
        const reload = page.waitForEvent("load", { timeout: 3500 }).then(() => true).catch(() => false);
        await page.evaluate((h) => { if (h === "focus") window.dispatchEvent(new Event("focus")); else document.dispatchEvent(new Event("visibilitychange")); }, how);
        const did = await reload;
        if (!did) await page.waitForTimeout(400);
        serve.mode = "same";
        comeBack.asked = asked.n - n0;
        if (did) await page.waitForTimeout(1000);
        const alive = await page.evaluate(() => window.__nosca_alive === 1).catch(() => false);
        return did && !alive;
      };
      const title = (page) => page.evaluate(() => { const h = document.querySelector("h1"); return h ? h.textContent.trim() : ""; });
      const valueOf = (page, label) => page.getByLabel(label, { exact: true }).first().inputValue().catch(() => null);
      {
        const { ctx, page } = await out();
        const n0 = asked.n;
        const same = await comeBack(page, { mode: "same" });
        const n1 = asked.n;
        check("(i) signed out, back to the front with the same build on the server: the front door asks, and stays", !same && n1 === n0 + 1 && (await btn(page, "Create account").count()) === 1, JSON.stringify({ same, asked: n1 - n0 }));
        const again = await comeBack(page, { mode: "newer" });
        check("(i2) …and asks at most once a minute: back again straight away asks nothing, though the server now has a newer build", !again && asked.n === n1, JSON.stringify({ again, asked: asked.n - n1 }));
        await ctx.close();
      }
      {
        const { ctx, page } = await out();
        const did = await comeBack(page);
        check("(j) signed out on the front door, a newer build on the server: back to the front, the page loads it, and the front door is there again",
          did && (await btn(page, "Create account").count()) === 1 && (await btn(page, "Sign in").count()) === 1 && page.url() === `${BASE}/`, JSON.stringify({ did, url: page.url() }));
        await page.screenshot({ path: path.join(outDir, "04-front-door-reloaded.png") });
        await ctx.close();
      }
      {
        const { ctx, page } = await out();
        await btn(page, "Sign in").click(); await page.waitForTimeout(600);
        await page.getByLabel("Email", { exact: true }).fill("cian@example.ie");
        const did = await comeBack(page, { how: "visibilitychange" });
        check("(k) Sign in with only an email typed: the newer build loads, back on Sign in with the email still in its field",
          did && (await title(page)) === "Sign in" && (await valueOf(page, "Email")) === "cian@example.ie", JSON.stringify({ did, title: await title(page), email: await valueOf(page, "Email") }));
        await page.screenshot({ path: path.join(outDir, "05-sign-in-kept.png") });
        await page.locator('input[type="password"]').fill("secret123");
        const kept = await comeBack(page);
        check("(k2) …and with a password typed beside it nothing reloads, though the server was asked and said newer: the password is still in its field",
          !kept && comeBack.asked === 1 && (await page.locator('input[type="password"]').inputValue()) === "secret123", JSON.stringify({ kept, asked: comeBack.asked }));
        await ctx.close();
      }
      {
        const { ctx, page } = await out();
        await btn(page, "Sign in").click(); await page.waitForTimeout(600);
        await page.getByLabel("Email", { exact: true }).fill("orla@example.ie");
        await page.getByText("Forgot password?", { exact: true }).click(); await page.waitForTimeout(600);
        const did = await comeBack(page);
        check("(l) Reset password, its email filled in: the newer build loads, back on Reset password with the email",
          did && (await title(page)) === "Reset password" && (await valueOf(page, "Email")) === "orla@example.ie", JSON.stringify({ did, title: await title(page), email: await valueOf(page, "Email") }));
        await ctx.close();
      }
      {
        const { ctx, page } = await out();
        await btn(page, "Create account").click(); await page.waitForTimeout(600);
        await btn(page, "Player").click(); await page.waitForTimeout(700);
        await btn(page, "Golf").click(); await page.waitForTimeout(700);
        await page.getByLabel("Name", { exact: true }).fill("Cian Murphy");
        const kept = await comeBack(page);
        check("(m) Your details with a name typed: nothing reloads, though the server said newer, the name still in its field", !kept && comeBack.asked === 1 && (await valueOf(page, "Name")) === "Cian Murphy" && (await title(page)) === "Your details", JSON.stringify({ kept, asked: comeBack.asked }));
        await ctx.close();
      }
      {
        const { ctx, page } = await out();
        await btn(page, "Create account").click(); await page.waitForTimeout(600);
        await btn(page, "Player").click(); await page.waitForTimeout(700);
        await btn(page, "Golf").click(); await page.waitForTimeout(700);
        await page.getByLabel("Email", { exact: true }).fill("cian@example.ie");
        const did = await comeBack(page);
        check("(m2) Your details with only the email typed: the newer build loads, back on Your details as the player chosen — the date of birth asked — with the email",
          did && (await title(page)) === "Your details" && (await valueOf(page, "Email")) === "cian@example.ie" && (await page.getByPlaceholder("DD").count()) === 1,
          JSON.stringify({ did, title: await title(page), email: await valueOf(page, "Email") }));
        await ctx.close();
      }
      {
        const { ctx, page } = await out();
        await btn(page, "Create account").click(); await page.waitForTimeout(600);
        await btn(page, "Player").click(); await page.waitForTimeout(700);
        await btn(page, "Golf").click(); await page.waitForTimeout(700);
        await page.getByPlaceholder("DD").fill("04"); await page.getByPlaceholder("MM").fill("04"); await page.getByPlaceholder("YYYY").fill("1991");
        await page.getByLabel("Name", { exact: true }).fill("Cian Murphy");
        await page.getByLabel("Email", { exact: true }).fill("cian@example.ie");
        await page.getByLabel("Password", { exact: true }).fill("secret123");
        await btn(page, "Continue").click(); await page.waitForTimeout(800);
        const at = await title(page);
        const kept = await comeBack(page);
        check("(n) Your codes, the details typed on the step before held for the sign-up: nothing reloads, though no field on this step holds a word",
          at === "Your codes" && !kept && comeBack.asked === 1 && (await title(page)) === "Your codes", JSON.stringify({ at, kept, asked: comeBack.asked }));
        await ctx.close();
      }
      {
        const { ctx, page } = await out(`${BASE}/?join=QW7X2M`);
        const invited0 = (await page.getByText("You've been invited").count()) === 1;
        const did = await comeBack(page);
        const invited1 = (await page.getByText("You've been invited").count()) === 1 && /QW7X2M/.test(await M.rootText(page));
        check("(o) a join link's landing: the newer build loads and the page is still invited, the code read again and taken out of the address",
          invited0 && did && invited1 && !/join=/.test(page.url()), JSON.stringify({ invited0, did, invited1, url: page.url() }));
        await ctx.close();
      }
      {
        /* signed in, the front door's own check is not there: the app's (Nosca.jsx) asks for itself, once */
        const { ctx, page } = await boot("adult");
        let n = 0; page.on("request", (r) => { if (/\/version\.json/.test(r.url())) n += 1; });
        serve.mode = "same";
        await page.evaluate(() => window.dispatchEvent(new Event("focus"))); await page.waitForTimeout(1000);
        check("(p) signed in, the front door's check stands down: a return asks the server once — the app's own question, not two", n === 1, `asked ${n}`);
        await ctx.close();
      }
    }

    check("(h) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
