/* THE FAMILY'S DOOR (11 December; docs/plans/2026-12-11-growing-up-and-parting.md, part 4). A family code admitted
   anybody who had it, at once, as an adult of every child in the family — their lessons, clips and coach threads, and
   the coach's messages as the parent. Now an adult who enters the code of a family with a junior in it asks, and an
   adult in it answers; a junior, or anybody into a family with no junior, joins at once. One database, every role:

   (a)  an adult with the code (the account sheet's Join a family page) is offered "Ask to join Orla's family", asks,
        and waits — on the sheet, on Settings › Family and on the Family screen — reading nothing of the family; the
        family's adult is told
   (b)  the family's adult reads the ask on the Family tab and accepts: the asker is in, told who let them in, and the
        junior told who joined and who said yes; the adult who said yes is told nothing
   (c)  another adult asks from the Family screen and is declined there, and told so; a junior joins at once; a family
        with no junior is joined at once
   (d)  New code: the quiet key beside the code, a plain confirm; the old code finds nothing, the other adult is told
   (e)  removing an adult: the row unfolds to the red quiet key, then a plain confirm; out at once, and everybody told
   (f)  the last adult is not offered Leave and reads why, naming both juniors; a junior reads that a parent takes them
        out; the database refuses both
   (g)  a junior left with nobody reads the family's code on Family, and answers a parent's ask
   (h)  wrong codes are counted until "Too many tries. Wait a few minutes."
   (i)  sign-up with the code of a family with a junior: the family step says it asks, Arrival says "Asked to join",
        and Withdraw takes it back
   (j)  at 390 and 320 nothing new is cut, under 12px or under 44 to a finger
   (k)  a project whose SQL has not been re-run: the code joins at once, and none of it is drawn
   (l)  the console is clean
   Usage: node family-door.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5601), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = {
  coach: "00000000-0000-4000-8000-00000000c0ac", orla: "00000000-0000-4000-8000-0000000f0a01", saoirse: "00000000-0000-4000-8000-0000000f0a02",
  dara: "00000000-0000-4000-8000-0000000f0a03", sam: "00000000-0000-4000-8000-0000000f0a04", cian: "00000000-0000-4000-8000-0000000f0a05",
  eve: "00000000-0000-4000-8000-0000000f0a06", gus: "00000000-0000-4000-8000-0000000f0a07", hugo: "00000000-0000-4000-8000-0000000f0a08",
  hal: "00000000-0000-4000-8000-0000000f0a09", tom: "00000000-0000-4000-8000-0000000f0a0a",
};
const FAM = "fa000000-0000-4000-8000-00000000fa01", EVE_FAM = "fa000000-0000-4000-8000-00000000fa02", HUGO_FAM = "fa000000-0000-4000-8000-00000000fa03";
const KEL = "KEL7Y2", EVE = "EVW234", HUG = "HUG456";
const yearsAgo = (n) => { const d = new Date(); d.setFullYear(d.getFullYear() - n); return M.ymd(d); };
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: KEL, createdBy: IDS.orla });
  M.addFamily(db, { id: EVE_FAM, code: EVE, createdBy: IDS.eve });
  /* a junior whose parent's account was deleted: the family is hers alone, and its maker is gone */
  M.addFamily(db, { id: HUGO_FAM, code: HUG, createdBy: null });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("orla", "orla@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM, dob: "1981-04-04" });
  person("saoirse", "saoirse@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: yearsAgo(13) });
  person("dara", "dara@t.ie", { role: "player", name: "Dara Kelly", type: "adult", coachId: IDS.coach, dob: "1983-02-02" });
  person("sam", "sam@t.ie", { role: "player", name: "Sam Nolan", type: "adult", dob: "1990-05-05" });
  person("cian", "cian@t.ie", { role: "player", name: "Cian Kelly", type: "junior", coachId: IDS.coach, dob: yearsAgo(11) });
  person("eve", "eve@t.ie", { role: "player", name: "Eve Walsh", type: "adult", familyId: EVE_FAM, dob: "1988-06-06" });
  person("gus", "gus@t.ie", { role: "player", name: "Gus Walsh", type: "adult", dob: "1987-07-07" });
  person("hugo", "hugo@t.ie", { role: "player", name: "Hugo Ryan", type: "junior", coachId: IDS.coach, familyId: HUGO_FAM, dob: yearsAgo(12) });
  person("hal", "hal@t.ie", { role: "player", name: "Hal Ryan", type: "adult", dob: "1979-08-08" });
  person("tom", "tom@t.ie", { role: "player", name: "Tom Hayes", type: "adult", dob: "1992-09-09" });
  M.setPrefs(db, IDS.coach, { availability: M.weekOf() });
  return db;
}

const { check, results, summary } = M.checker("family-door");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (db, role, { width = 390, height = 844, url = BASE } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !IGNORED.test(m.text())) errors.push(`${role} console ${m.type()}: ${m.text()}`); });
    if (u) await M.injectSession(page, M.session(u, db));
    await page.goto(url, { waitUntil: "networkidle" }); if (u) await M.settle(page);
    return { ctx, page, shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const { tap } = M;
  const has = async (page, sel) => (await page.locator(sel).count()) > 0;
  const textOf = async (page, sel) => M.norm(await page.locator(sel).first().innerText().catch(() => ""));
  const toast = (page) => textOf(page, "[data-toast]");
  const famNotes = (db, id) => db.notifications.filter((n) => n.user_id === id && n.kind === "family").map((n) => `${n.title}${n.body ? ` · ${n.body}` : ""}`);
  /* Settings › Family & Privacy › Family, from the profile pill's sheet */
  const toFamilySetting = async (page) => {
    await tap(page, '[data-tour="profile-pill"]', 900);
    await tap(page, '[data-tour="sheet-settings"]', 900);
    await M.toSetting(page, "settings-dashboard");
    return page.locator('[data-tour="settings-dashboard"]').first();
  };
  /* the Family screen's own code boxes: typed, then looked up */
  const typeFamily = async (page, code, scope = '[data-tour="family-join"]') => {
    const boxes = page.locator(`${scope} input`);
    await boxes.first().click(); await page.keyboard.type(code, { delay: 35 }); await page.waitForTimeout(900);
  };
  const clearFamily = async (page, scope = '[data-tour="family-join"]') => {
    /* the boxes keep their own state: emptied the way a thumb empties them, from the last */
    const boxes = page.locator(`${scope} input`);
    await boxes.nth(5).click(); for (let i = 0; i < 7; i++) await page.keyboard.press("Backspace");
    await page.waitForTimeout(200);
  };
  /* every element with words inside `scope`: cut, off the screen, or under the 12px floor */
  const audit = (page, scope = "#root") => page.evaluate((scope) => {
    const root = document.querySelector(scope); if (!root) return { missing: true, cut: [], small: [] };
    const cut = [], small = [];
    root.querySelectorAll("*").forEach((el) => {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const r = el.getBoundingClientRect();
      if (!own || r.width === 0 || r.height === 0) return;
      const cs = getComputedStyle(el);
      if (cs.visibility === "hidden" || parseFloat(cs.opacity) === 0) return;
      if (parseFloat(cs.fontSize) < 12) small.push(`${el.textContent.trim().slice(0, 30)} @${cs.fontSize}`);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== "visible") cut.push(el.textContent.trim().slice(0, 30));
      if (el.scrollHeight > el.clientHeight + 2 && /hidden|clip/.test(cs.overflow) && cs.webkitLineClamp && cs.webkitLineClamp !== "none") cut.push(`clamped: ${el.textContent.trim().slice(0, 30)}`);
      if (r.right > window.innerWidth + 1 || r.left < -1) cut.push(`off-screen: ${el.textContent.trim().slice(0, 30)}`);
    });
    return { cut, small };
  }, scope);
  const fit = async (page, sel) => { const f = await M.fingerFit(page, sel); return !!f && f.missed.length === 0 ? null : f; };

  try {
    const db = freshDb();
    db.callerAddress = null;

    /* ---------- (a) Dara, an adult with the code, asks from the account sheet, and waits ---------- */
    {
      const { ctx, page, shot } = await boot(db, "dara");
      await tap(page, '[data-tour="profile-pill"]', 900);
      await tap(page, '[data-tour="sheet-family"]', 800);
      const boxes = page.locator('[data-tour="sheet-code-boxes"] input');
      await boxes.first().click(); await page.keyboard.type(KEL, { delay: 35 }); await page.waitForTimeout(900);
      const found = await textOf(page, '[data-tour="sheet-code-found"]'), goWord = await textOf(page, '[data-tour="sheet-code-go"]');
      await shot("a-sheet-asks");
      check("(a) a family with a junior is named and counted, and the key says it asks: Ask to join Orla's family", /Orla's family/.test(found) && /2 people/.test(found) && goWord === "Ask to join Orla's family", JSON.stringify({ found, goWord }));
      await tap(page, '[data-tour="sheet-code-go"]', 1500);
      const ask = db.familyRequests.find((r) => r.person_id === IDS.dara && r.status === "pending");
      const told = await toast(page);
      check("(a) asked: one ask waiting, no family, and the line says so", !!ask && ask.family_id === FAM && !db.profiles[IDS.dara].family_id && /Asked to join/.test(told) && /Orla's family/.test(told), JSON.stringify({ ask, told }));
      check("(a) the family's adult is told \"Dara Kelly asked to join the family\", landing on Family — the junior is not",
        famNotes(db, IDS.orla).includes("Dara Kelly asked to join the family") && db.notifications.some((n) => n.user_id === IDS.orla && n.data && n.data.screen === "family" && n.data.request === (ask && ask.id))
          && famNotes(db, IDS.saoirse).length === 0, JSON.stringify({ orla: famNotes(db, IDS.orla), saoirse: famNotes(db, IDS.saoirse) }));
      await page.waitForTimeout(1200);
      await tap(page, '[data-tour="profile-pill"]', 900);
      const pend = await textOf(page, '[data-tour="sheet-family-pending"]');
      /* one word since the renovation (12 December; the founder: "Cut down any text you can get rid of"): Asked */
      check("(a) the sheet reads the ask under Your family, as a coach's request reads: the family's name and Asked", /Orla's family/.test(pend) && /^Orla's family\s*Asked$/.test(pend.trim()), pend);
      await tap(page, '[data-tour="sheet-family-pending"]', 800);
      const line = await textOf(page, '[data-tour="sheet-code-line"]');
      await shot("a-sheet-waiting");
      check("(a) Join a family's page says Asked to join, and offers Withdraw the request", line === "Asked to join Orla's family. Waiting for an adult in the family." && (await has(page, '[data-tour="sheet-family-page"] [data-tour="sheet-code-withdraw"]')), line);
      await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 } }).catch(() => {}); await page.waitForTimeout(700);
      const row = await toFamilySetting(page);
      const rowText = M.norm(await row.innerText().catch(() => ""));
      check("(a) Settings › Family reads Asked to join", /Asked to join/.test(rowText), rowText);
      await row.click(); await page.waitForTimeout(900);
      const waitText = await textOf(page, '[data-tour="family-waiting"]');
      const root = await M.rootText(page);
      await shot("a-family-waiting");
      check("(a) the Family screen is the ask alone — Orla's family · Asked to join · waiting for an adult in the family — with Withdraw, and no Start or Join",
        /Orla's family/.test(waitText) && /Asked to join · waiting for an adult in the family/.test(waitText) && (await has(page, '[data-tour="family-withdraw"]'))
          && !(await has(page, '[data-tour="family-create"]')) && !(await has(page, '[data-tour="family-join"]')), waitText);
      check("(a) waiting, nothing of the family is read: not the junior's name, not its code", !/Saoirse/.test(root) && !root.includes(KEL), root.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (b) Orla reads the ask on the Family tab and lets Dara in ---------- */
    {
      const { ctx, page, shot } = await boot(db, "orla");
      const home = await textOf(page, '[data-tour="family-home-asks"]');
      await shot("b-orla-family-ask");
      check("(b) the parent's Family tab leads with Asking to join: Dara Kelly, the day asked, Accept · Decline", /Asking to join/.test(home) && /Dara Kelly/.test(home) && /Asked/.test(home)
        && (await has(page, '[data-tour="family-home-asks"] [data-tour="family-ask-accept"]')) && (await has(page, '[data-tour="family-home-asks"] [data-tour="family-ask-decline"]')), home);
      const f1 = await fit(page, '[data-tour="family-home-asks"] [data-tour="family-ask-accept"]');
      check("(b) Accept answers a finger 44 square", !f1, JSON.stringify(f1));
      await tap(page, '[data-tour="family-home-asks"] [data-tour="family-ask-accept"]', 1500);
      const told = await toast(page);
      const req = db.familyRequests.find((r) => r.person_id === IDS.dara);
      check("(b) Accept lets Dara in: the ask accepted by Orla, Dara in the family, the toast says Accepted · Dara Kelly",
        !!req && req.status === "accepted" && req.decided_by === IDS.orla && db.profiles[IDS.dara].family_id === FAM && /Accepted/.test(told) && /Dara Kelly/.test(told), JSON.stringify({ req, told }));
      check("(b) Dara is told \"You joined Orla's family · Orla accepted\"; Saoirse \"Dara Kelly joined your family · Orla accepted\"; Orla nothing of the join",
        famNotes(db, IDS.dara).includes("You joined Orla's family · Orla accepted") && famNotes(db, IDS.saoirse).includes("Dara Kelly joined your family · Orla accepted")
          && !famNotes(db, IDS.orla).some((x) => /joined your family/.test(x)), JSON.stringify({ dara: famNotes(db, IDS.dara), saoirse: famNotes(db, IDS.saoirse), orla: famNotes(db, IDS.orla) }));
      await page.waitForTimeout(900);
      check("(b) the card leaves the screen once answered", !(await has(page, '[data-tour="family-home-asks"]')), await M.rootText(page));
      await ctx.close();
    }

    /* ---------- (c) Sam asks from the Family screen and is declined there; a junior and a family with no junior join at once ---------- */
    {
      const { ctx, page, shot } = await boot(db, "sam");
      /* no coach: the home is Add your coach, and its family line opens the Family screen */
      await tap(page, '[data-tour="nocoach-family"]', 900);
      await typeFamily(page, KEL);
      const line = await textOf(page, '[data-tour="family-join-line"]'), key = await textOf(page, '[data-tour="family-join-go"]');
      check("(c) the Family screen names the family and its key asks: Ask to join Orla's family", /Orla's family · 3 people/.test(line) && key === "Ask to join Orla's family", JSON.stringify({ line, key }));
      await tap(page, '[data-tour="family-join-go"]', 1600);
      check("(c) Sam's ask waits, and the screen turns to it", db.familyRequests.some((r) => r.person_id === IDS.sam && r.status === "pending") && (await has(page, '[data-tour="family-waiting"]')), await M.rootText(page));
      await ctx.close();
    }
    {
      const { ctx, page, shot } = await boot(db, "orla");
      await tap(page, '[data-tour="family-settings"]', 900);
      const asks = await textOf(page, '[data-tour="family-asks"]');
      const order = await page.evaluate(() => { const a = document.querySelector('[data-tour="family-asks"]'), c = document.querySelector('[data-tour="family-code"]'); return a && c ? a.getBoundingClientRect().top < c.getBoundingClientRect().top : null; });
      await shot("c-orla-family-screen-ask");
      check("(c) the Family screen leads with the ask, above the code", /Sam Nolan/.test(asks) && order === true, JSON.stringify({ asks, order }));
      await tap(page, '[data-tour="family-asks"] [data-tour="family-ask-decline"]', 1500);
      const req = db.familyRequests.find((r) => r.person_id === IDS.sam);
      check("(c) Decline: Sam stays outside, told \"Your request to join wasn't accepted · Orla's family\"", !!req && req.status === "declined" && !db.profiles[IDS.sam].family_id
        && famNotes(db, IDS.sam).includes("Your request to join wasn't accepted · Orla's family"), JSON.stringify({ req, sam: famNotes(db, IDS.sam) }));
      await ctx.close();
    }
    {
      const { ctx, page } = await boot(db, "cian");
      const row = await toFamilySetting(page);
      await row.click(); await page.waitForTimeout(900);
      check("(c) a junior with no family is offered only Join", !(await has(page, '[data-tour="family-create"]')) && (await has(page, '[data-tour="family-join"]')), await M.rootText(page));
      await typeFamily(page, KEL);
      const key = await textOf(page, '[data-tour="family-join-go"]');
      await tap(page, '[data-tour="family-join-go"]', 1800);
      check("(c) a junior with the code joins at once: the key says Join, and nothing waits", key === "Join Orla's family" && db.profiles[IDS.cian].family_id === FAM && !db.familyRequests.some((r) => r.person_id === IDS.cian), key);
      await ctx.close();
    }
    {
      const { ctx, page } = await boot(db, "gus");
      await tap(page, '[data-tour="nocoach-family"]', 900);
      await typeFamily(page, EVE);
      const key = await textOf(page, '[data-tour="family-join-go"]');
      await tap(page, '[data-tour="family-join-go"]', 1800);
      check("(c) a family with no junior is joined at once: Join Eve's family, and Eve told", key === "Join Eve's family" && db.profiles[IDS.gus].family_id === EVE_FAM
        && famNotes(db, IDS.eve).includes("Gus Walsh joined your family"), JSON.stringify({ key, eve: famNotes(db, IDS.eve) }));
      await ctx.close();
    }

    /* ---------- (d) New code; (e) removing an adult; (f) the last adult — all Orla's ---------- */
    {
      const { ctx, page, shot } = await boot(db, "orla");
      await tap(page, '[data-tour="family-settings"]', 900);
      const nk = await fit(page, '[data-tour="family-new-code"]');
      check("(d) New code is the quiet key beside the code, 44 to a finger", (await textOf(page, '[data-tour="family-new-code"]')) === "New code" && !nk, JSON.stringify(nk));
      await tap(page, '[data-tour="family-new-code"]', 600);
      const confirm = await textOf(page, '[data-tour="family-new-code-confirm"]');
      await shot("d-new-code-confirm");
      check("(d) a plain confirm: what happens, Keep it, and New code", /The code above stops working/.test(confirm) && /Keep it/.test(confirm) && /New code/.test(confirm), confirm);
      await tap(page, '[data-tour="family-new-code-keep"]', 500);
      check("(d) Keep it leaves the code as it was", db.families[FAM].code === KEL && !(await has(page, '[data-tour="family-new-code-confirm"]')), db.families[FAM].code);
      await tap(page, '[data-tour="family-new-code"]', 500);
      await tap(page, '[data-tour="family-new-code-go"]', 1500);
      const fresh = db.families[FAM].code;
      const shown = await textOf(page, '[data-tour="family-code"]');
      check("(d) New code: a fresh code on the card", fresh !== KEL && /^[A-Z2-9]{6}$/.test(fresh) && shown.includes(fresh), JSON.stringify({ fresh, shown }));
      check("(d) the other adult is told \"Orla made a new family code · The old code stops working\"; the juniors and Orla are not",
        famNotes(db, IDS.dara).includes("Orla made a new family code · The old code stops working") && !famNotes(db, IDS.saoirse).some((x) => /new family code/.test(x))
          && !famNotes(db, IDS.orla).some((x) => /new family code/.test(x)), JSON.stringify(famNotes(db, IDS.dara)));

      /* (e) Dara's row unfolds to Remove from the family, then a plain confirm */
      const rows = page.locator('[data-tour="family-member"]');
      check("(e) only the other adult's row opens: Orla's own and the juniors' do not", (await rows.count()) === 1 && /Dara Kelly/.test(await rows.first().innerText()), await rows.count());
      await rows.first().click(); await page.waitForTimeout(500);
      const rk = await fit(page, '[data-tour="family-remove"]');
      await shot("e-remove-key");
      check("(e) the row unfolds to Remove from the family, the red quiet key, 44 to a finger", (await textOf(page, '[data-tour="family-remove"]')) === "Remove from the family" && !rk, JSON.stringify(rk));
      await tap(page, '[data-tour="family-remove"]', 400);
      const conf = await textOf(page, '[data-tour="family-member-open"]');
      await shot("e-remove-confirm");
      check("(e) a plain confirm: Dara Kelly is taken out of the family. Everyone in it is told.", /Dara Kelly is taken out of the family\. Everyone in it is told\./.test(conf) && /Cancel/.test(conf) && /Remove/.test(conf), conf);
      await tap(page, '[data-tour="family-remove-confirm"]', 1500);
      check("(e) removed: Dara out of the family at once", !db.profiles[IDS.dara].family_id && db.profiles[IDS.saoirse].family_id === FAM, db.profiles[IDS.dara].family_id);
      check("(e) Dara is told \"Orla removed you from the family · Orla's family\"; Saoirse and Cian \"Orla removed Dara Kelly from the family\"; Orla nothing",
        famNotes(db, IDS.dara).includes("Orla removed you from the family · Orla's family") && famNotes(db, IDS.saoirse).includes("Orla removed Dara Kelly from the family")
          && famNotes(db, IDS.cian).includes("Orla removed Dara Kelly from the family") && !famNotes(db, IDS.orla).some((x) => /removed/.test(x)),
        JSON.stringify({ dara: famNotes(db, IDS.dara), saoirse: famNotes(db, IDS.saoirse), cian: famNotes(db, IDS.cian) }));

      /* (f) the last adult: no Leave, and why */
      await page.waitForTimeout(800);
      const guard = await textOf(page, '[data-tour="family-leave-guard"]');
      await shot("f-last-adult");
      check("(f) the last adult of a family with two juniors is not offered Leave, and reads why: Cian and Saoirse would have nobody looking after their accounts. Add another adult first.",
        guard === "Cian and Saoirse would have nobody looking after their accounts. Add another adult first." && !(await page.getByRole("button", { name: "Leave", exact: true }).count()), guard);
      const refused = await page.evaluate(async ([sb, tok]) => {
        const r = await fetch(`${sb}/rest/v1/rpc/leave_family`, { method: "POST", headers: { "content-type": "application/json", apikey: "mock", authorization: `Bearer ${tok}` }, body: "{}" });
        return { status: r.status, body: await r.json().catch(() => null) };
      }, [M.SB, M.session(db.users["orla@t.ie"], db).access_token]);
      check("(f) …and the database refuses it in the same words", refused.status >= 400 && refused.body && refused.body.message === guard && db.profiles[IDS.orla].family_id === FAM, JSON.stringify(refused));
      await ctx.close();
    }
    {
      const { ctx, page, shot } = await boot(db, "saoirse");
      await tap(page, '[data-tour="tab-family"]', 900);
      await tap(page, '[data-tour="family-settings"]', 900);
      const line = await textOf(page, '[data-tour="family-junior-line"]');
      await shot("f-junior");
      check("(f) a junior is not offered Leave, reads \"A parent takes you out of the family.\", and sees no code and no asks",
        line === "A parent takes you out of the family." && !(await page.getByRole("button", { name: "Leave", exact: true }).count()) && !(await has(page, '[data-tour="family-code"]'))
          && !(await has(page, '[data-tour="family-asks"]')) && !(await has(page, '[data-tour="family-new-code"]')), line);
      await ctx.close();
    }

    /* ---------- (g) a junior left with nobody: the code, and the parent's ask answered ---------- */
    {
      const { ctx, page, shot } = await boot(db, "hal");
      await tap(page, '[data-tour="nocoach-family"]', 900);
      await typeFamily(page, HUG);
      const key = await textOf(page, '[data-tour="family-join-go"]');
      await tap(page, '[data-tour="family-join-go"]', 1600);
      check("(g) a parent with the code of a family with only a junior in it asks: there is nobody to let them in unseen", key === "Ask to join A family" && db.familyRequests.some((r) => r.person_id === IDS.hal && r.status === "pending")
        && famNotes(db, IDS.hugo).includes("Hal Ryan asked to join the family"), JSON.stringify({ key, hugo: famNotes(db, IDS.hugo) }));
      await ctx.close();
    }
    {
      const { ctx, page, shot } = await boot(db, "hugo");
      await tap(page, '[data-tour="tab-family"]', 900);
      const code = await textOf(page, '[data-tour="family-home-code"]');
      const asks = await textOf(page, '[data-tour="family-home-asks"]');
      await shot("g-stranded-junior");
      check("(g) a junior left with nobody reads the family's code on Family, to hand a parent", code.includes(HUG) && /A parent joins with this code/.test(code), code);
      check("(g) …and answers the parent's ask, there being no adult to", /Hal Ryan/.test(asks), asks);
      await tap(page, '[data-tour="family-home-asks"] [data-tour="family-ask-accept"]', 1500);
      check("(g) Hugo lets Hal in; Hal is told who let him in", db.profiles[IDS.hal].family_id === HUGO_FAM && famNotes(db, IDS.hal).includes("You joined the family · Hugo accepted"), JSON.stringify(famNotes(db, IDS.hal)));
      await page.waitForTimeout(900);
      check("(g) with an adult in it the code leaves the junior's Family", !(await has(page, '[data-tour="family-home-code"]')), await M.rootText(page));
      await ctx.close();
    }

    /* ---------- (h) wrong codes are counted until "Too many tries" ---------- */
    {
      db.callerAddress = "203.0.113.7";
      const { ctx, page, shot } = await boot(db, "tom");
      await tap(page, '[data-tour="nocoach-family"]', 900);
      const wrong = ["ZZZZZA", "ZZZZZB", "ZZZZZC", "ZZZZZD", "ZZZZZE", "ZZZZZF", "ZZZZZG", "ZZZZZH"];
      let misses = 0;
      for (const w of wrong) { await typeFamily(page, w); if (/No family with that code/.test(await textOf(page, '[data-tour="family-join-line"]'))) misses += 1; await clearFamily(page); }
      await typeFamily(page, EVE);
      const line = await textOf(page, '[data-tour="family-join-line"]');
      const keyOff = await page.locator('[data-tour="family-join-go"]').isDisabled().catch(() => null);
      await shot("h-wait");
      check("(h) eight wrong codes are each said, and then even a real one is not looked at: Too many tries. Wait a few minutes.", misses === 8 && line === "Too many tries. Wait a few minutes." && keyOff === true
        && db.accessMisses.filter((x) => x.kind === "family" && x.who === "203.0.113.7").length === 8, JSON.stringify({ misses, line, keyOff }));
      db.callerAddress = null;
      await clearFamily(page); await typeFamily(page, EVE);
      check("(h) from another address the code is answered", /Eve's family/.test(await textOf(page, '[data-tour="family-join-line"]')), await textOf(page, '[data-tour="family-join-line"]'));
      db.accessMisses = [];
      await ctx.close();
    }

    /* ---------- (i) sign-up with the code of a family with a junior ---------- */
    {
      const { ctx, page, shot } = await boot(db, "nobody");
      const code = db.families[FAM].code;
      const btn = (name) => page.getByRole("button", { name, exact: true });
      await btn("Create account").click(); await page.waitForTimeout(600);
      await btn("Parent").click(); await page.waitForTimeout(700);
      await btn("Tennis").click(); await page.waitForTimeout(700);
      await page.getByLabel("Name", { exact: true }).fill("Nora Kelly");
      await page.getByLabel("Email", { exact: true }).fill("nora@t.ie");
      await page.getByLabel("Password", { exact: true }).fill("secret123");
      await btn("Continue").click(); await page.waitForTimeout(700);
      await M.codeBoxes(page).first().fill(code); await page.waitForTimeout(1000);
      const status = M.norm(await page.locator("[data-code-status]").last().innerText().catch(() => ""));
      await shot("i-signup-family-step");
      check("(i) the family step says the code asks: Asks to join Orla's family", status === "Asks to join Orla's family", status);
      await btn("Create account").click(); await page.waitForTimeout(2000);
      const nora = Object.values(db.profiles).find((x) => x.name === "Nora Kelly");
      const ask = nora && db.familyRequests.find((r) => r.person_id === nora.id);
      check("(i) the account is made with no family — none of its own either — and one ask waiting", !!nora && !nora.family_id && !Object.values(db.families).some((f) => f.created_by === (nora && nora.id))
        && !!ask && ask.status === "pending" && famNotes(db, IDS.orla).includes("Nora Kelly asked to join the family"), JSON.stringify({ nora: nora && nora.family_id, ask }));
      const t = await M.rootText(page);
      await shot("i-arrival-asked");
      check("(i) Arrival says Asked to join Orla's family · Waiting for an adult in the family, with Withdraw", /Asked to join Orla's family/.test(t) && /Waiting for an adult in the family/.test(t) && (await has(page, '[data-tour="arrival-family-ask"]')), t.slice(0, 200));
      await page.locator('[data-tour="arrival-family-ask"] button').first().click(); await page.waitForTimeout(1500);
      const t2 = await M.rootText(page);
      check("(i) Withdraw takes the ask back, and the family's \"asked to join\" line with it", !!ask && ask.status === "cancelled" && !famNotes(db, IDS.orla).includes("Nora Kelly asked to join the family") && !/Asked to join/.test(t2), JSON.stringify({ st: ask && ask.status, t2: t2.slice(0, 120) }));
      await ctx.close();
    }

    /* ---------- (j) 390 and 320: nothing new cut, under 12px, or under 44 to a finger ---------- */
    for (const [w, h] of [[390, 844], [320, 568]]) {
      const db2 = freshDb();
      /* an ask waiting on Orla's family, from a person with a long name, and a second adult to remove */
      const asker = M.addProfile(db2, { id: "00000000-0000-4000-8000-0000000f0aff", role: "player", name: "Maximiliano Ó Súilleabháin", type: "adult", dob: "1980-01-01" });
      db2.familyRequests.push({ id: "f4000000-0000-4000-8000-0000000000aa", family_id: FAM, person_id: asker.id, status: "pending", family_name: "Orla's family", created_at: new Date().toISOString(), decided_at: null, decided_by: null });
      db2.profiles[IDS.dara].family_id = FAM;
      const { ctx, page, shot } = await boot(db2, "orla", { width: w, height: h });
      const a1 = await audit(page); await shot(`j-${w}-family-home`);
      check(`(j) ${w}: the Family tab with an ask — nothing cut or under 12px`, !a1.missing && a1.cut.length === 0 && a1.small.length === 0, JSON.stringify(a1));
      const fa = await fit(page, '[data-tour="family-home-asks"] [data-tour="family-ask-decline"]');
      check(`(j) ${w}: Decline answers a finger 44 square`, !fa, JSON.stringify(fa));
      await tap(page, '[data-tour="family-settings"]', 900);
      const a2 = await audit(page); await shot(`j-${w}-family-screen`);
      check(`(j) ${w}: the Family screen with an ask, the code and New code — nothing cut or under 12px`, a2.cut.length === 0 && a2.small.length === 0, JSON.stringify(a2));
      await tap(page, '[data-tour="family-new-code"]', 500);
      await page.locator('[data-tour="family-new-code-confirm"]').scrollIntoViewIfNeeded().catch(() => {}); await page.waitForTimeout(300);
      const a3 = await audit(page); await shot(`j-${w}-new-code`);
      const kk = await fit(page, '[data-tour="family-new-code-keep"]'), kg = await fit(page, '[data-tour="family-new-code-go"]');
      check(`(j) ${w}: New code's confirm whole, its keys 44 to a finger`, a3.cut.length === 0 && a3.small.length === 0 && !kk && !kg, JSON.stringify({ a3, kk, kg }));
      await tap(page, '[data-tour="family-new-code-keep"]', 400);
      await page.locator('[data-tour="family-member"]').first().click(); await page.waitForTimeout(500);
      await tap(page, '[data-tour="family-remove"]', 400);
      await page.locator('[data-tour="family-member-open"]').scrollIntoViewIfNeeded().catch(() => {});
      const a4 = await audit(page); await shot(`j-${w}-remove`);
      const rc = await fit(page, '[data-tour="family-remove-confirm"]');
      check(`(j) ${w}: Remove's confirm whole, Remove 44 to a finger`, a4.cut.length === 0 && a4.small.length === 0 && !rc, JSON.stringify({ a4, rc }));
      await ctx.close();
      /* the asker's side, at the same width */
      db2.profiles[IDS.dara].family_id = null;
      db2.familyRequests.push({ id: "f4000000-0000-4000-8000-0000000000ab", family_id: FAM, person_id: IDS.dara, status: "pending", family_name: "Orla's family", created_at: new Date().toISOString(), decided_at: null, decided_by: null });
      const { ctx: c3, page: p3, shot: s3 } = await boot(db2, "dara", { width: w, height: h });
      const row = await toFamilySetting(p3);
      await row.click(); await p3.waitForTimeout(900);
      const a5 = await audit(p3); await s3(`j-${w}-waiting`);
      const wk = await fit(p3, '[data-tour="family-withdraw"]');
      check(`(j) ${w}: the asker's waiting card whole, Withdraw 44 to a finger`, a5.cut.length === 0 && a5.small.length === 0 && !wk, JSON.stringify({ a5, wk }));
      await c3.close();
    }

    /* ---------- (k) a project whose SQL has not been re-run ---------- */
    {
      const db3 = freshDb(); db3.noFamilyDoor = true;
      const { ctx, page } = await boot(db3, "sam");
      await tap(page, '[data-tour="nocoach-family"]', 900);
      await typeFamily(page, KEL);
      const key = await textOf(page, '[data-tour="family-join-go"]');
      await tap(page, '[data-tour="family-join-go"]', 1800);
      check("(k) without the door a code joins at once, as before: Join Orla's family, and in", key === "Join Orla's family" && db3.profiles[IDS.sam].family_id === FAM, key);
      await ctx.close();
      const { ctx: c2, page: p2 } = await boot(db3, "orla");
      await tap(p2, '[data-tour="family-settings"]', 900);
      check("(k) …and the Family screen offers Leave as ever, with no New code and no Remove", (await p2.getByRole("button", { name: "Leave", exact: true }).count()) === 1
        && !(await has(p2, '[data-tour="family-new-code"]')) && !(await has(p2, '[data-tour="family-member"]')) && !(await has(p2, '[data-tour="family-leave-guard"]')), await M.rootText(p2));
      await c2.close();
    }

    check("(l) the console is clean", errors.length === 0, errors.slice(0, 6).join(" | "));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
