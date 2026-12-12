/* THE ACCOUNT SHEET (11 December). The founder, of the sheet the profile pill opens: "As soon as you open it up, there
   should be an easy way to add a code or join a family. Add a coach … much more intuitive and much better laid out.
   You have created a very, very confusing system." Add a coach was a row that left the sheet once a coach was there,
   Family a row among Photos and Settings that opened another screen, and Photos picked a tint and stored nothing.

   (a)  a player with a coach: their own row first, then Add a coach and Join a family side by side, then the coach,
        then Progress · Settings · About Nosca; no Photos and no Family row on a real account
   (b)  Add a coach with a coach: the page says the coach they have stays, over the six boxes; another coach's code
        names the coach before anything is asked, and the key asks them by name (a player may have a coach in each
        sport, player_coaches); the request then reads under the coach on the sheet
   (b1) on a project whose SQL has not been re-run (db.oneCoach) a player has one coach: the page says so, and the one
        key leaves the one and asks the other in words that say both, the red quiet key
   (c)  their own coach's code reads Already your coach and offers nothing; a code nobody has says so in red
   (d)  asked: the toast says who answers; on the one-coach project the coach is left first and the home says
        Request sent
   (e)  a parent with no coach of her own: Ask in one key, the toast, and the sheet then carries the request under Your
        coach, whose page withdraws it
   (f)  Join a family: the family named and counted before joining; a family with a junior asks (the family's door)
   (g)  Start a family instead opens the Family screen; in a family the key reads Your family and opens it
   (h)  at 320: the keys' words whole, the six boxes inside the sheet, nothing cut or under 12px
   (i)  the console is clean
   (j)  the renovation (12 December): the sheet opens on the person — the face 64, the name, the address — then Alerts ·
        Search · Saved, then the two keys as petite capsules (44 drawn), then the coach with no "Your coach" over it (the
        row says "Golf coach"); a request reads "Asked"; a parent's own row is not drawn again under her
   Usage: node account-sheet.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4336), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = {
  coach: "00000000-0000-4000-8000-00000000c0ac",
  coach2: "00000000-0000-4000-8000-00000000c0a2",
  player: "00000000-0000-4000-8000-0000000000a1",
  parent: "00000000-0000-4000-8000-0000000000a2",
  junior: "00000000-0000-4000-8000-0000000000a3",
  solo: "00000000-0000-4000-8000-0000000000a4",
};
const FAM = "fa000000-0000-4000-8000-00000000fa01";
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("coach2", "coach2@t.ie", { role: "coach", name: "Sinéad Walsh", sport: "tennis", inviteCode: "ABC234" });
  person("player", "player@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  person("solo", "solo@t.ie", { role: "player", name: "Aoife Doyle", type: "adult", coachId: IDS.coach2, sport: "tennis", dob: "1993-03-03" });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.player, date: M.ymd(new Date(Date.now() - 6 * 864e5)), focus: "Short game", unread: false });
  return db;
}

const { check, results, summary } = M.checker("account-sheet");
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const boot = async (db, role, { width = 390, height = 844 } = {}) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width, height }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    page.on("console", (m) => { if ((m.type() === "error" || m.type() === "warning") && !IGNORED.test(m.text())) errors.push(`${role} console ${m.type()}: ${m.text()}`); });
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx, page, shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  const { tap } = M;
  const sheet = (page) => page.locator("[data-sheet]").first();
  const sheetText = async (page) => M.norm(await sheet(page).innerText().catch(() => ""));
  const openSheet = async (page) => { await tap(page, '[data-tour="profile-pill"]', 900); };
  const typeCode = async (page, code) => {
    const boxes = page.locator('[data-tour="sheet-code-boxes"] input');
    await boxes.first().click(); await page.keyboard.type(code, { delay: 40 }); await page.waitForTimeout(700);
  };
  /* the order of the sheet's parts, top to bottom: the person, the keys, the coach, the doors */
  const layout = (page) => page.evaluate(() => {
    const s = document.querySelector("[data-sheet]"); if (!s) return null;
    const top = (sel) => { const el = s.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().top) : null; };
    const keys = [...s.querySelectorAll('[data-tour="sheet-add-coach"], [data-tour="sheet-family"]')].map((k) => {
      const r = k.getBoundingClientRect(); return { word: k.innerText.trim(), top: Math.round(r.top), left: Math.round(r.left), w: Math.round(r.width), h: Math.round(r.height),
        fill: k.hasAttribute("data-fill"), face: getComputedStyle(k).backgroundColor };
    });
    const rows = [...s.querySelectorAll('[data-tour="family-rows"] > [data-row]')].map((r) => (r.querySelector("[data-row-label]") || r).innerText.trim());
    return { account: top('[data-tour="sheet-account"]'), keys, coach: top('[data-tour="sheet-coach"]'), coachLabel: [...s.querySelectorAll("div")].some((d) => d.innerText.trim() === "Your coach"),
             quick: [...s.querySelectorAll('[data-tour="sheet-quick"] button')].map((b) => b.getAttribute("aria-label")), quickTop: top('[data-tour="sheet-quick"]'),
             face: (() => { const a = s.querySelector('[data-tour="sheet-account"] .rounded-full'); return a ? Math.round(a.getBoundingClientRect().width) : null; })(),
             doors: top('[data-tour="family-rows"]'), rows };
  });
  /* every element with words inside the sheet: cut, off the screen, or under the 12px floor */
  const audit = (page) => page.evaluate(() => {
    const root = document.querySelector("[data-sheet]"); if (!root) return { missing: true };
    const cut = [], small = [];
    root.querySelectorAll("*").forEach((el) => {
      const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
      const r = el.getBoundingClientRect();
      if (el.tagName === "INPUT") { if (r.right > window.innerWidth + 1 || r.left < -1) cut.push(`off-screen box at ${Math.round(r.left)}`); return; }
      if (!own) return;
      const cs = getComputedStyle(el);
      if (parseFloat(cs.fontSize) < 12) small.push(`${el.textContent.trim().slice(0, 30)} @${cs.fontSize}`);
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== "visible") cut.push(el.textContent.trim().slice(0, 30));
      if (r.right > window.innerWidth + 1 || r.left < -1) cut.push(`off-screen: ${el.textContent.trim().slice(0, 30)}`);
    });
    return { cut, small };
  });

  try {
    /* ---------- (a)–(d) a player with a coach: a coach in each sport, then a project with one coach ---------- */
    for (const oneCoach of [false, true]) {
      const tag = oneCoach ? "(one-coach project) " : "";
      const db = freshDb(); db.oneCoach = oneCoach;
      const { ctx, page, shot } = await boot(db, "player");
      await openSheet(page);
      const L = await layout(page); if (!oneCoach) await shot("a-player-sheet");
      const tx = await sheetText(page);
      const [k1, k2] = (L && L.keys) || [];
      if (!oneCoach) {
        check("(a) the sheet opens on the person, then Alerts · Search · Saved, then Add a coach and Join a family side by side, then the coach, then the doors",
          !!L && L.account != null && !!k1 && !!k2 && k1.word === "Add a coach" && k2.word === "Join a family" && k1.top === k2.top && k2.left > k1.left
            && L.quick.join(",") === "Alerts,Search,Saved" && L.quickTop > L.account && k1.top > L.quickTop && L.coach != null && L.coach > k1.top && L.doors > L.coach, JSON.stringify(L));
        check("(j) the person is the sheet's head, the face 64 and no gold; the coach's row carries no \"Your coach\" over it", !!L && L.face === 64 && !L.coachLabel, JSON.stringify({ face: L && L.face, label: L && L.coachLabel }));
        check("(a) the doors are Progress · Settings · About Nosca: no Photos and no Family row on a real account",
          !!L && L.rows.join(" · ") === "Progress · Settings · About Nosca" && !/\bPhotos\b/.test(tx), JSON.stringify(L && L.rows));
        /* petite capsules since the renovation (12 December): 44 drawn, where they were 60 */
        check("(a) the keys are keys, side by side, petite capsules 44 drawn, their words whole", !!k1 && k1.h === 44 && k2.h === 44 && Math.abs(k1.w - k2.w) <= 1, JSON.stringify([k1, k2]));
        /* the colour study of 11 December: function keys, so the sport's own family as the plus sheet's eight are —
           golf's pale fairway, never the white key */
        check("(a) the two keys wear the sport's family, as every function key does: the pale face, not white", !!k1 && !!k2 && k1.fill && k2.fill
          && k1.face === k2.face && (() => { const c = (k1.face.match(/\d+/g) || []).map(Number); return c.length >= 3 && c.slice(0, 3).every((v) => v >= 200) && c.slice(0, 3).some((v) => v < 250); })(),
          JSON.stringify([k1 && k1.face, k2 && k2.face]));
      }

      await tap(page, '[data-tour="sheet-add-coach"]', 700);
      const line = M.norm(await page.locator('[data-tour="sheet-code-line"]').innerText().catch(() => ""));
      const boxes = await page.locator('[data-tour="sheet-code-boxes"] input').count();
      await shot(oneCoach ? "b1-add-coach-one-coach" : "b-add-coach-with-coach");
      if (oneCoach) check("(b1) Add a coach, with a coach, on a one-coach project: the page says who they are with and that a player has one coach for now, over the six boxes",
        /^Add a coach/.test(await sheetText(page)) && line === "You're with Niamh Byrne. A player has one coach on Nosca for now." && boxes === 6, JSON.stringify({ line, boxes }));
      else check("(b) Add a coach, with a coach: the page says the coach they have stays, over the six boxes",
        /^Add a coach/.test(await sheetText(page)) && line === "Six characters from the new coach. Niamh Byrne stays your coach." && boxes === 6, JSON.stringify({ line, boxes }));
      check(`(b) ${tag}nothing to press until a code names somebody`, (await page.locator('[data-tour="sheet-code-go"]').isDisabled().catch(() => false)) === true);

      await typeCode(page, "ZZZ999");
      const none = M.norm(await page.locator('[data-tour="sheet-code-none"]').innerText().catch(() => ""));
      check(`(c) ${tag}a code nobody has says so, in red`, none === "No coach with that code"
        && (await page.locator('[data-tour="sheet-code-none"]').evaluate((e) => getComputedStyle(e).color)) !== "rgb(0, 0, 0)", none);
      for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
      await typeCode(page, "QW7X2M");
      const own = M.norm(await page.locator('[data-tour="sheet-code-found"]').innerText().catch(() => ""));
      check(`(c) ${tag}their own coach's code reads Already your coach and offers no key`, /Niamh Byrne/.test(own) && /Already your coach/.test(own) && (await page.locator('[data-tour="sheet-code-go"]').count()) === 0, own);
      for (let i = 0; i < 6; i++) await page.keyboard.press("Backspace");
      await typeCode(page, "ABC234");
      const found = M.norm(await page.locator('[data-tour="sheet-code-found"]').innerText().catch(() => ""));
      const go = page.locator('[data-tour="sheet-code-go"]');
      const goWord = M.norm(await go.innerText().catch(() => ""));
      await shot(oneCoach ? "b1-another-coach-one-coach" : "b2-another-coach");
      check(`(b) ${tag}another coach's code names the coach and the sport before anything is asked`, /Sinéad Walsh/.test(found) && /Tennis coach/.test(found), found);
      if (oneCoach) check("(b1) the one key leaves the one and asks the other, in words that say both", goWord === "Leave Niamh and ask Sinéad" && !(await go.isDisabled()), goWord);
      else check("(b) the key asks the new coach by name, and leaves nobody", goWord === "Ask Sinéad" && !(await go.isDisabled()), goWord);
      const asked0 = db.rpcs.filter((x) => x.fn === "join_coach").length;
      await go.click(); await page.waitForTimeout(1600);
      const me = db.profiles[IDS.player];
      const req = db.requests.find((r) => r.player_id === IDS.player && r.coach_id === IDS.coach2 && r.status === "pending");
      const toast = M.norm(await page.locator("[data-toast]").first().innerText().catch(() => ""));
      if (oneCoach) check("(d) on a one-coach project the coach is left and the new one asked, in one tap", me.coach_id === null && !!req && db.rpcs.filter((x) => x.fn === "join_coach").length === asked0 + 1, JSON.stringify({ coach: me.coach_id, req: !!req }));
      else check("(d) the new coach is asked and the coach they have stays", me.coach_id === IDS.coach && !!req && db.rpcs.filter((x) => x.fn === "leave_coach").length === 0, JSON.stringify({ coach: me.coach_id, req: !!req }));
      check(`(d) ${tag}the toast says who answers`, /Asked/.test(toast) && /Sinéad Walsh accepts from their app/.test(toast), toast);
      await page.waitForTimeout(800);
      if (oneCoach) {
        const home = M.norm(await M.rootText(page));
        await shot("d-request-sent");
        check("(d) on a one-coach project the home says Request sent", /Request sent/.test(home) && /Sinéad Walsh/.test(home), home.slice(0, 160));
      } else {
        await openSheet(page);
        const tx2 = await sheetText(page); await shot("d-asked-beside-coach");
        check("(d) the request reads under the coach they have, and its page withdraws it",
          (await page.locator('[data-tour="sheet-pending"]').count()) === 1 && /Sinéad Walsh Asked/.test(tx2) && /Niamh Byrne/.test(tx2), tx2.slice(0, 240));
      }
      await ctx.close();
    }

    /* ---------- (e), (g) a parent with no coach of her own, in a family ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "parent");
      await openSheet(page);
      const L = await layout(page);
      check("(g) in a family the key reads Your family", !!L && L.keys.map((k) => k.word).join(" · ") === "Add a coach · Your family", JSON.stringify(L && L.keys));
      await tap(page, '[data-tour="sheet-add-coach"]', 700);
      const line = M.norm(await page.locator('[data-tour="sheet-code-line"]').innerText().catch(() => ""));
      check("(e) with no coach, the page asks for the coach's six characters", line === "Six characters from your coach.", line);
      await typeCode(page, "QW7X2M");
      const go = page.locator('[data-tour="sheet-code-go"]');
      const goWord = M.norm(await go.innerText().catch(() => ""));
      check("(e) the key asks the coach by name, the one deep key", goWord === "Ask Niamh", goWord);
      await go.click(); await page.waitForTimeout(1500);
      const req = db.requests.find((r) => r.player_id === IDS.parent && r.coach_id === IDS.coach && r.status === "pending");
      const toast = M.norm(await page.locator("[data-toast]").first().innerText().catch(() => ""));
      check("(e) asked, and the toast says who answers", !!req && /Niamh Byrne accepts from their app/.test(toast), toast);
      await page.waitForTimeout(1200);
      await openSheet(page);
      const tx = await sheetText(page); await shot("e-parent-waiting");
      /* the renovation (12 December): no "Your coach" over it — the row is the coach's name and "Asked"; and the parent's
         own row is not drawn again under her own head */
      check("(e) the sheet now carries the request: the coach's name and Asked", (await page.locator('[data-tour="sheet-pending"]').count()) === 1 && /Niamh Byrne Asked/.test(tx), tx.slice(0, 200));
      check("(j) a parent's sheet opens on her and does not draw her own row again under it", /Orla Kelly parent@t\.ie/.test(tx) && !/Orla Kelly You/.test(tx) && /Saoirse Kelly/.test(tx), tx.slice(0, 200));
      await tap(page, '[data-tour="sheet-pending"]', 700);
      const line2 = M.norm(await page.locator('[data-tour="sheet-code-line"]').innerText().catch(() => ""));
      check("(e) its page says who was asked, and withdraws it", line2 === "You've asked Niamh Byrne. They accept from their app." && (await page.locator('[data-tour="sheet-code-withdraw"]').count()) === 1, line2);
      await tap(page, '[data-tour="sheet-code-withdraw"]', 1200);
      const gone = db.requests.find((r) => r.player_id === IDS.parent && r.coach_id === IDS.coach);
      check("(e) …and the request is withdrawn", !!gone && gone.status === "cancelled", gone && gone.status);
      await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 } }).catch(() => {}); await page.waitForTimeout(700);
      await openSheet(page);
      await tap(page, '[data-tour="sheet-family"]', 1100);
      const fam = M.norm(await M.rootText(page));
      check("(g) Your family opens the family's own screen", /Orla's family/.test(fam) && (await page.locator('[data-tour="sheet-keys"]').count()) === 0, fam.slice(0, 160));
      await ctx.close();
    }

    /* ---------- (f), (g) an adult with no family ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "solo");
      await openSheet(page);
      await tap(page, '[data-tour="sheet-family"]', 700);
      const line = M.norm(await page.locator('[data-tour="sheet-code-line"]').innerText().catch(() => ""));
      check("(f) Join a family asks for the family's six characters", /^Join a family/.test(await sheetText(page)) && line === "Six characters from someone in the family.", line);
      await typeCode(page, "KEL7Y2");
      const found = M.norm(await page.locator('[data-tour="sheet-code-found"]').innerText().catch(() => ""));
      const goWord = M.norm(await page.locator('[data-tour="sheet-code-go"]').innerText().catch(() => ""));
      await shot("f-join-family");
      /* THE FAMILY'S DOOR (11 December): Orla's family has a junior in it, so an adult's code asks and an adult in it answers */
      check("(f) the family is named and counted before joining, and the key says it asks", /Orla's family/.test(found) && /2 people/.test(found) && goWord === "Ask to join Orla's family", JSON.stringify({ found, goWord }));
      await tap(page, '[data-tour="sheet-code-go"]', 1800);
      const ask = db.familyRequests.find((r) => r.person_id === IDS.solo && r.status === "pending");
      check("(f) the ask waits for an adult in the family, and nothing is joined", !!ask && ask.family_id === FAM && !db.profiles[IDS.solo].family_id, JSON.stringify(ask));
      await ctx.close();
    }
    {
      const db = freshDb();
      const { ctx, page } = await boot(db, "solo");
      await openSheet(page);
      await tap(page, '[data-tour="sheet-family"]', 700);
      await tap(page, '[data-tour="sheet-family-start"]', 1100);
      const tx = M.norm(await M.rootText(page));
      check("(g) Start a family instead opens the Family screen, where a family is started", (await page.locator('[data-tour="sheet-keys"]').count()) === 0 && /Start/.test(tx) && /family/i.test(tx), tx.slice(0, 160));
      await ctx.close();
    }

    /* ---------- (h) at 320 ---------- */
    {
      const db = freshDb();
      const { ctx, page, shot } = await boot(db, "player", { width: 320, height: 568 });
      await openSheet(page);
      const L = await layout(page);
      const a1 = await audit(page); await shot("h-320-sheet");
      check("(h) at 320 the keys' words are whole, side by side", !!L && L.keys.length === 2 && L.keys[0].top === L.keys[1].top && L.keys.every((k) => /^(Add a coach|Join a family)$/.test(k.word)), JSON.stringify(L && L.keys));
      check("(h) at 320 nothing on the sheet is cut or under 12px", a1.cut.length === 0 && a1.small.length === 0, JSON.stringify(a1));
      await tap(page, '[data-tour="sheet-add-coach"]', 700);
      await typeCode(page, "ABC234");
      const a2 = await audit(page); await shot("h-320-code");
      check("(h) at 320 the six boxes and the coach found sit inside the sheet, nothing cut", a2.cut.length === 0 && a2.small.length === 0, JSON.stringify(a2));
      await ctx.close();
    }
    check("(i) the console is clean", errors.length === 0, errors.slice(0, 6).join(" | "));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
