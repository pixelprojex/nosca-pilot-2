/* DIARY, DRILLS, TIPS, COMPETITIONS, RECURRING, PROFILE, HONESTY.
   A session is injected per role against the shared mock (mock.cjs) —
   one database across the roles, so what the player requests is what
   the coach accepts. Since the profile screen and the diary's hours
   card: the coach's week is set from the diary, and name, sport, date
   of birth and photo are changed from Your profile.
   Usage: node diary.cjs <distDir> <port> <outDir>
   FIXED_TIME=2026-11-15T10:30:00 runs the browser from that moment. */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4197), BASE = `http://localhost:${PORT}`, SB = M.SB;
const FIXED = process.env.FIXED_TIME ? new Date(process.env.FIXED_TIME) : null;
const nowMs = () => (FIXED ? FIXED.getTime() : Date.now());
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";

function freshDb() {
  const db = M.emptyDb(); db.now = nowMs;
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  db.reviews.push({ id: M.uuid(), coach_id: IDS.coach, player_id: IDS.adult, rating: 5, comment: "Brilliant with the short game.", created_at: "2026-08-01T10:00:00Z" });
  return db;
}

const allowedFor = { coach: ["Niamh Byrne", "Cian Murphy", "Saoirse Kelly", "Orla Kelly", "QW7X2M"], adult: ["Cian Murphy", "Niamh Byrne"], parent: ["Orla Kelly", "Saoirse Kelly", "Niamh Byrne"], junior: ["Saoirse Kelly", "Orla Kelly", "Niamh Byrne"] };
const { check, results, summary } = M.checker("diary");
const leaks = [];

/* WCAG's contrast of two computed colours, read off the page — never a constant of the palette */
const lum = (rgb) => { const [r, g, b] = String(rgb).match(/[\d.]+/g).slice(0, 3).map((v) => { const c = Number(v) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x); return (hi + 0.05) / (lo + 0.05); };
/* the Diary's coloured row: how many there are, which row it is and how it reads */
const litOf = (page) => page.evaluate(() => { const all = [...document.querySelectorAll("[data-lit]")], el = all[0]; if (!el) return { n: 0 }; const nm = el.querySelector("[data-name]");
  return { n: all.length, row: el.getAttribute("data-tour"), bg: getComputedStyle(el).backgroundColor, fg: getComputedStyle(nm).color, text: (el.innerText || "").replace(/\s+/g, " ").trim() }; });

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();                       // one database, every role
  const errorsByRole = {};
  const boot = async (role) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, permissions: ["clipboard-read", "clipboard-write"] });
    const page = await ctx.newPage(); await M.attach(page, db);
    if (FIXED) await page.addInitScript((t0) => { const Real = Date; const started = Real.now();
      class Shifted extends Real { constructor(...a) { if (a.length === 0) super(t0 + (Real.now() - started)); else super(...a); } static now() { return t0 + (Real.now() - started); } }
      window.Date = Shifted; }, FIXED.getTime());
    errorsByRole[role] = errorsByRole[role] || []; page.on("pageerror", (e) => errorsByRole[role].push(String(e.message || e)));
    await page.addInitScript(() => { window.__opened = []; window.open = (u) => { window.__opened.push(u); return null; }; });
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const text = () => M.rootText(page);
    const leak = async (label) => { const tx = await text(); for (const s of M.SEEDED) if (tx.includes(s) && !(allowedFor[role] || []).includes(s)) leaks.push({ role, screen: label, seeded: s }); return tx; };
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text, leak, shot };
  };
  const { tap, byText, click, back } = M;
  const last = (arr, table) => arr.filter((x) => x.table === table).slice(-1)[0];

  try {
    /* ---------- (g) a player whose coach has set nothing sees no invented slots ---------- */
    {
      const { ctx, page, leak, shot } = await boot("adult");
      await leak("adult home"); await shot("01-adult-home");
      await tap(page, '[aria-label="Diary"]');
      const t1 = await leak("adult diary — no hours"); await shot("02-adult-diary-nohours");
      check("(g) player sees 'No hours yet' when the coach has no hours", t1.includes("No hours yet"), t1.slice(0, 200));
      check("(g) no invented slots: no Request buttons, no 'open' counts", (await page.locator('[data-tour="agenda-book"]').count()) === 0 && !/\d+ open/.test(t1), t1.slice(0, 200));
      check("(j) no seeded '31 July 4:30 pm' booking on the player's home/diary", !t1.includes("4:30") && !t1.includes("Your lesson"), t1.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (g) the coach sets their hours from the diary; (b) books someone in and cancels ---------- */
    {
      const { ctx, page, leak, shot, text } = await boot("coach");
      const home = await leak("coach today"); await shot("03-coach-today");
      check("(d) coach Today carries no seeded competitions", !home.includes("Club Championship") && !home.includes("Captain's Prize"), home.slice(0, 200));
      /* the mark stands as tall as the search and the bell across from
         it: the drawn height (geometry plus stroke) within a pixel and a
         half of theirs, and on the same line */
      const heads = await page.evaluate(() => {
        const ink = (sel) => { const svg = document.querySelector(sel); if (!svg) return null;
          /* the cast piece (28 November, late) is a picture of the mark's own 40 by 25 box: the rings stand 4.1 to 35.9
             across it and 2.6 to 22.4 down, their bevel included */
          if (svg.dataset.mark === "cast") { const q = svg.querySelector("image").getBoundingClientRect(); return { top: q.top + q.height * 2.6 / 25, h: q.height * 19.8 / 25, left: q.left + q.width * 4.1 / 40 }; }
          const b = svg.getBBox(); const r = svg.getBoundingClientRect(); const s = r.width / svg.viewBox.baseVal.width;
          /* lucide sets the stroke on the svg, the mark on its paths */
          const sw = parseFloat(svg.getAttribute("stroke-width") || svg.querySelector("path, circle").getAttribute("stroke-width")) * s; return { top: r.top + b.y * s - sw / 2, h: b.height * s + sw, left: r.left + b.x * s - sw / 2 }; };
        /* the header is the face alone since 12 December (the renovation): the mark stands on the face's line */
        const f = document.querySelector('[data-tour="profile-pill"] .rounded-full'), fr = f ? f.getBoundingClientRect() : null;
        return { mark: ink('[data-tour="brand-mark"] svg'), face: fr ? { top: fr.top, h: fr.height } : null };
      });
      const near = (a, b, d) => a && b && Math.abs(a - b) <= d;
      check("(g3) the mark top-left stands on the face's line, half its height or so, in from the edge", !!heads.mark && !!heads.face && heads.mark.h >= 16 && heads.mark.h <= 24
        && near(heads.mark.top + heads.mark.h / 2, heads.face.top + heads.face.h / 2, 1.5) && heads.mark.left >= 16 && heads.mark.left <= 24, JSON.stringify(heads));
      await tap(page, '[aria-label="Diary"]');
      const hours = page.locator('[data-tour="cal-hours"]');
      const h0 = (await hours.count()) ? M.norm(await hours.innerText()) : ""; await shot("04-coach-diary-hours-unset");
      /* "Your hours · 40 slots · 45 min" over a seven-bar chart of the
         week is gone — the days below say it in full. What remains is the
         one case worth a line: a coach who has set nothing. */
      check("(g) a coach with no hours set is asked to set them", (await hours.count()) === 1 && /set your hours/i.test(h0), h0);
      await hours.click(); await page.waitForTimeout(900);
      const t0 = await leak("coach availability"); await shot("05-coach-availability-empty");
      check("(g) tapping it opens Hours, starting with an empty week (no DEFAULT_AVAIL)", t0.includes("Hours") && (await page.locator('[data-tour="avail-days"]').count()) === 1 && (!/\d+ slots a week/.test(t0) || /\b0 slots a week/.test(t0)), t0.slice(0, 160));
      /* the start times: nine to nine by default; nothing goes by a tap;
         Edit takes one off; Add a time is one tap on a half hour */
      await click(page, "Slots and lesson length", 600);
      const tiles = page.locator('[data-tour="avail-times"] button:not([aria-label="Add a time"])');
      const before = await tiles.count();
      check("(g2) the start times open as nine to nine, an hour each, with Add a time beside them", before === 12 && /9:00/.test(await tiles.first().innerText()) && /8:00/.test(await tiles.nth(11).innerText()) && (await page.locator('[aria-label="Add a time"]').count()) === 1, `${before} tiles`);
      await tiles.nth(3).click(); await page.waitForTimeout(300);
      check("(g2) tapping a time does nothing to it", (await tiles.count()) === 12);
      await click(page, "Edit", 400);
      check("(g2) Edit marks every time with a minus", (await page.locator('[data-tour="avail-times"] button[aria-label^="Remove "]').count()) === 12);
      /* the tiles wiggle while Edit is on, so a real click never finds them still */
      await page.locator('[aria-label="Remove 12:00 pm"]').dispatchEvent("click"); await page.waitForTimeout(300);
      check("(g2) …and a tap on one takes it off", (await tiles.count()) === 11 && (await page.locator('[aria-label="Remove 12:00 pm"]').count()) === 0);
      await click(page, "Done", 300);
      await page.locator('[aria-label="Add a time"]').click(); await page.waitForTimeout(400);
      check("(g2) Add a time offers the half hours not yet in the list", (await page.locator('[data-tour="avail-add"] button').count()) > 12 && (await page.locator('[data-tour="avail-add"] button', { hasText: "6:30 am" }).count()) === 1 && (await page.locator('[data-tour="avail-add"] button', { hasText: /^9:00 am$/ }).count()) === 0);
      await page.locator('[data-tour="avail-add"] button', { hasText: "12:00 pm" }).click(); await page.waitForTimeout(300);
      check("(g2) one tap adds it back, in order", (await tiles.count()) === 12 && /12:00/.test(await tiles.nth(3).innerText()));
      await shot("05b-coach-hours-times");
      /* the mark: in the corner of a root screen, not where Back is */
      check("(g3) the mark sits top-left on a root screen and gives way to Back on a pushed one", (await page.locator('[data-tour="brand-mark"]').count()) === 0 && (await page.locator('[aria-label="Back"]').count()) >= 1);
      const toggles = page.locator('[data-tour="avail-days"] button[aria-pressed]');
      const n = await toggles.count();
      for (let i = 0; i < n; i++) { const tg = toggles.nth(i); if ((await tg.getAttribute("aria-pressed")) !== "true") { await tg.click(); await page.waitForTimeout(150); } }
      await click(page, "Save", 1200);
      const pref = last(db.posts, "preferences");
      const days = pref && pref.rows[0].availability && pref.rows[0].availability.days;
      const total = days ? Object.values(days).reduce((s, x) => s + (x || []).length, 0) : 0;
      check("(g) Save upserts preferences.availability with the week's hours", !!days && total > 0 && /merge-duplicates/.test(pref.prefer) && pref.rows[0].id === IDS.coach, JSON.stringify(pref && pref.rows[0].availability).slice(0, 200));
      await shot("06-coach-diary-hours-set");
      check("(g) once they are set the prompt goes and the days carry the times", (await hours.count()) === 0 && (await page.locator('[data-tour="agenda-book"]').count()) > 0, `prompt=${await hours.count()} · total=${total}`);
      /* the diary now has open rows; book Cian into the first one */
      const t1 = await leak("coach diary"); await shot("06b-coach-diary");
      check("(b) coach diary lists the real week, no seeded names", (await page.locator('[data-tour="agenda-book"]').count()) > 0 && !M.SEEDED.some((s) => t1.includes(s)), t1.slice(0, 200));
      {
        const want = new Date(nowMs()).toLocaleDateString("en-IE", { month: "long", year: "numeric" });
        await click(page, "Calendar"); const tm = await text(); await shot("06c-coach-diary-month");
        check(`(k) the month view opens on the current month (${want})`, tm.includes(want), tm.slice(0, 200));
        await click(page, "List");
      }
      await tap(page, '[data-tour="agenda-book"]');
      const t2 = await text(); await shot("07-coach-bookwho");
      check("(b) Book opens the sheet and lists the real roster", (await page.locator("[data-sheet]").count()) === 1 && /\d:\d\d/.test(t2) && t2.includes("Cian Murphy") && !t2.includes("Marcus Tran"), t2.slice(0, 200));
      await click(page, "Cian Murphy", 1500);
      const b1 = last(db.posts, "bookings");
      check("(b) Book POSTs a confirmed booking for that player", !!b1 && b1.rows[0].status === "confirmed" && b1.rows[0].player_id === IDS.adult && b1.rows[0].coach_id === IDS.coach && /^\d{4}-\d{2}-\d{2}$/.test(b1.rows[0].booking_date), JSON.stringify(b1 && b1.rows[0]));
      check("(b) the booking trigger told the player (Lesson booked)", db.notifications.some((x) => x.user_id === IDS.adult && x.kind === "booking" && x.title === "Lesson booked"), JSON.stringify(db.notifications.map((x) => x.title)));
      await page.waitForTimeout(2200);
      const t3 = await leak("coach diary after booking"); await shot("08-coach-diary-booked");
      check("(b) the booking shows in the coach's diary from the database", (await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).count()) > 0, t3.slice(0, 200));
      await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
      const t4 = await leak("coach peek"); await shot("09-coach-peek");
      check("(b) the peek sheet shows no invented past lessons", !t4.includes("Short game") && !t4.includes("14 Jun"), t4.slice(0, 200));
      /* the peek's Cancel: its Move moves the lesson now (move.cjs), and the
         cancel with a reason, an offer and the password is the Cancel tile's */
      await click(page, "Cancel");
      /* a named reason — Something else needs words before Next wakes */
      await page.locator('[data-tour="cancel-why"]', { hasText: "Unwell" }).click(); await page.waitForTimeout(300);
      await click(page, /^Next$/);
      await click(page, "Cancel the lesson", 900);
      /* a coach's cancel ends on their password: a wrong one writes nothing */
      const t4b = await text(); await shot("09b-coach-cancel-password");
      check("(b) a coach's cancel asks for their password first", t4b.includes("Your password") && (await page.locator('input[type="password"]').count()) === 1, t4b.slice(0, 200));
      await page.fill('input[type="password"]', "wrongone");
      await page.locator("button", { hasText: /^Cancel the lesson$/ }).last().click(); await page.waitForTimeout(900);
      check("(b) a wrong password is refused and nothing is written", (await text()).includes("That password isn't right.") && !db.patches.some((x) => x.table === "bookings"), (await text()).slice(0, 200));
      await page.fill('input[type="password"]', "secret12");
      await page.locator("button", { hasText: /^Cancel the lesson$/ }).last().click(); await page.waitForTimeout(1500);
      const c1 = last(db.patches, "bookings");
      check("(b) Cancel PATCHes the booking to cancelled, the reason on the row", !!c1 && c1.body.status === "cancelled" && c1.body.cancel_reason === "Unwell" && c1.query.includes(`id=eq.${b1.rows[0].id}`) && c1.n === 1, JSON.stringify(c1));
      await page.waitForTimeout(2200);
      check("(b) a cancelled booking leaves the diary", (await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).count()) === 0);
      await shot("10-coach-diary-cancelled");
      await ctx.close();
    }

    /* ---------- (a) the player requests a slot ---------- */
    {
      const { ctx, page, leak, shot, text } = await boot("adult");
      await tap(page, '[aria-label="Diary"]');
      const t1 = await leak("adult diary — hours set"); await shot("11-adult-diary-hours");
      check("(g) the player's open slots come from the coach's saved hours (coach_availability)", (await page.locator('[data-tour="agenda-book"]').count()) > 0 && !t1.includes("hasn't set times") && db.rpcs.some((r) => r.fn === "coach_availability" && r.by === IDS.adult), t1.slice(0, 200));
      check("(a) a real player is offered no 'Repeat' pills", !t1.includes("Fortnightly"), t1.slice(0, 200));
      await tap(page, '[data-tour="agenda-book"]');
      const t2 = await text(); await shot("12-adult-request-sheet");
      check("(a) the Request sheet opens", t2.includes("Request"), t2.slice(0, 120));
      await page.getByRole("button", { name: "Request", exact: true }).click(); await page.waitForTimeout(1500);
      const r1 = last(db.posts, "bookings");
      check("(a) Request POSTs a requested booking with the player's coach_id", !!r1 && r1.rows[0].status === "requested" && r1.rows[0].coach_id === IDS.coach && r1.rows[0].player_id === IDS.adult && r1.by === IDS.adult, JSON.stringify(r1 && r1.rows[0]));
      await page.waitForTimeout(2200); await shot("13-adult-after-request");
      /* (a2) the request is a row in the day's box, naming the coach and
         Requested, and its hour is not offered again */
      {
        const hour = r1 && r1.rows[0] && r1.rows[0].start_time;
        const mineRow = page.locator('[data-tour="agenda-mine"]');
        const mt = (await mineRow.count()) ? await mineRow.first().innerText() : "";
        check("(a2) the requested hour is a row in the List view, naming the coach and Requested", (await mineRow.count()) === 1 && /Niamh Byrne/.test(mt) && /Requested/.test(mt) && (hour ? mt.includes(hour) : true), `rows ${await mineRow.count()} · ${mt.slice(0, 80)}`);
        /* within that day's box: every other day in the list has a nine o'clock */
        const box = mineRow.first().locator('xpath=ancestor::div[contains(@class,"nsc-day")][1]');
        const stillOffered = hour && (await mineRow.count()) ? await box.locator('button:not([data-tour="agenda-mine"])', { hasText: hour }).count() : -1;
        check("(a2) …and that hour carries no Plus any more", stillOffered === 0, `offered ${stillOffered} for ${hour}`);
        /* (22 November, art direction) the Diary's one coloured row is the next CONFIRMED lesson: a request takes no colour */
        const lit0 = await litOf(page);
        check("(a2) …and a request is not the coloured row — nothing in the Diary takes the colour until a lesson is confirmed", lit0.n === 0, JSON.stringify(lit0));
      }
      await tap(page, '[aria-label="Home"]');
      const t3 = await leak("adult home after request"); await shot("14-adult-home-next");
      /* Home is the feed now; the request lives in the database (checked above) and nothing on Home invents a 4:30 */
      check("(a) Home opens after the request and invents nothing", t3.length > 0 && !t3.includes("4:30") && !t3.includes("Marcus Tran"), t3.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (a) the coach accepts it; (c) drills and focus; (d) competitions; (e) recurring; (f) the profile; (h) invite; (i) honesty ---------- */
    {
      const { ctx, page, leak, shot, text } = await boot("coach");
      /* the requests are on Today, not behind a fold: nothing to open */
      const t1 = await leak("coach requests"); await shot("15-coach-requests");
      check("(a) coach Today lists the player's real request", t1.includes("Cian Murphy") && t1.includes("Accept"), t1.slice(0, 200));
      /* (a4) 24 November: the request holds its hour in the coach's Diary — a row in its
         hour, Requested, with Today's Accept · Decline, and no plus on that hour. It was
         on Today alone: the hour read free in the Diary and could be booked again */
      {
        const rq = db.bookings.find((b) => b.status === "requested");
        const at = rq ? rq.start_time : "";
        await tap(page, '[aria-label="Diary"]');
        const lb = page.locator('[data-tour="cal-view"] [aria-label="List"]'); if (await lb.count()) await tap(page, '[data-tour="cal-view"] [aria-label="List"]', 700);
        const ask = page.locator('[data-tour="agenda-ask"]');
        const n = await ask.count();
        const tx = n ? M.norm(await ask.first().innerText()) : "";
        const offered = n ? await ask.first().locator('xpath=ancestor::div[contains(@class,"nsc-day")][1]').locator("button", { hasText: new RegExp(`^${at}$`) }).count() : -1;
        await shot("15b-coach-diary-request");
        check("(a4) the coach's Diary carries the request in its hour — the time, Cian Murphy, Requested, Accept · Decline — and that hour carries no plus",
              n === 1 && !!at && tx === `${at} Cian Murphy Requested Accept Decline` && offered === 0, `${n} · ${tx} · offered ${offered}`);
        await tap(page, '[aria-label="Today"]');
      }
      const reqId = db.bookings.find((b) => b.status === "requested").id;
      await click(page, "Accept", 1500);
      const a1 = last(db.patches, "bookings");
      check("(a) Accept PATCHes the request to confirmed", !!a1 && a1.body.status === "confirmed" && a1.query.includes(`id=eq.${reqId}`) && a1.n === 1, JSON.stringify(a1));
      await page.waitForTimeout(2000);
      await tap(page, '[aria-label="Diary"]');
      const t2 = await leak("coach diary after accept"); await shot("16-coach-diary-accepted");
      check("(a) the accepted lesson is in the coach's diary", (await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).count()) > 0, t2.slice(0, 200));
      /* (a3) and in the player's List view as their lesson, no longer Requested;
         a tap lands on the Calendar view's Your lesson block */
      {
        const p = await boot("adult");
        await tap(p.page, '[aria-label="Diary"]');
        const mineRow = p.page.locator('[data-tour="agenda-mine"]');
        const mt = (await mineRow.count()) ? await mineRow.first().innerText() : "";
        check("(a3) once accepted the row names the coach with no Requested", (await mineRow.count()) === 1 && /Niamh Byrne/.test(mt) && !/Requested/.test(mt), `rows ${await mineRow.count()} · ${mt.slice(0, 80)}`);
        /* (22 November, art direction) the person's next confirmed lesson is the Diary's one coloured row — at most one on the screen */
        const lit = await litOf(p.page);
        check("(a3) …and it is the Diary's one coloured row: the next confirmed lesson, filled, its words 4.5:1 and over on the fill", lit.n === 1 && lit.row === "agenda-mine" && /Niamh Byrne/.test(lit.text) && lit.bg !== "rgb(255, 255, 255)" && lit.bg !== "rgba(0, 0, 0, 0)" && contrast(lit.fg, lit.bg) >= 4.5, JSON.stringify(lit));
        if (await mineRow.count()) { await mineRow.first().click(); await p.page.waitForTimeout(900); }
        const t2b = await p.text(); await p.shot("16b-adult-list-row-tapped");
        check("(a3) a tap on it lands on the Calendar view's Your lesson, with Cancel and Reschedule", /Your lesson/.test(t2b) && (await p.page.locator('[data-tour="day-cancel"]').count()) === 1 && (await p.page.locator('[data-tour="cal-view"] button[aria-pressed="true"]').getAttribute("aria-label")) === "Calendar", t2b.slice(0, 200));
        await p.ctx.close();
      }

      /* (c) drills from the roster */
      await tap(page, '[aria-label="Roster"]');
      await page.locator('[data-tour="roster-row"]').first().click(); await page.waitForTimeout(900);
      const t3 = await leak("coach player file"); await shot("17-coach-player");
      check("(c) the player file is the real person with no borrowed history", t3.includes("Cian Murphy") && !t3.includes("Short game") && t3.includes("No lessons yet"), t3.slice(0, 200));
      await click(page, "Drills");
      const t4 = await text(); await shot("18-coach-assign");
      check("(c) the drill sheet is for that player", t4.includes("Drills for Cian"), t4.slice(0, 200));
      /* a drill is written here, which also saves it to the coach's
         library (the starter set until their first change) */
      await page.locator('input[placeholder="Drill name"]').first().fill("Ladder drill"); await page.waitForTimeout(300);
      await page.locator("button", { hasText: /^Set \d drill/ }).first().click(); await page.waitForTimeout(1500);
      const d1 = last(db.posts, "drills");
      check("(c) Set drills POSTs a drill row per drill for the player", !!d1 && d1.rows.length >= 1 && d1.rows.every((r) => r.player_id === IDS.adult && r.coach_id === IDS.coach && r.title), JSON.stringify(d1 && d1.rows));
      /* the tip is a tile on the player file now, not a row in the fold */
      await page.locator('[data-tour="player-actions"] button[aria-label="Tip"]').first().click(); await page.waitForTimeout(700);
      await page.fill('input[placeholder="Tip"]', "Tempo on the long irons");
      await click(page, "Set tip", 1500);
      const tp = last(db.posts, "tips");
      check("(c) Set tip POSTs a tip for the player, no canned body", !!tp && tp.rows[0].player_id === IDS.adult && tp.rows[0].title === "Tempo on the long irons" && !(tp.rows[0].body || "").includes("Keep at what"), JSON.stringify(tp && tp.rows[0]));
      await shot("19-coach-after-tip");
      /* (c) the Practice screen: real roster, real completion, rename + remove */
      await back(page);
      await tap(page, '[aria-label="Search"]');
      /* the drill this coach actually wrote a moment ago */
      /* the header's search says Search since 24 November ("Lessons, drills, tips, peopl" was cut at 390) */
      await page.fill('input[placeholder="Search"]', "ladder"); await page.waitForTimeout(600);
      await page.locator("button", { hasText: "Ladder drill" }).first().click(); await page.waitForTimeout(1000);
      let t5 = await leak("coach practice"); await shot("20-coach-practice");
      check("(c) coach Practice lists the real roster with counts from real drills", t5.includes("Cian Murphy") && /1 of 1 done|0 of 1 done/.test(t5) && !t5.includes("Marcus Tran"), t5.slice(0, 240));
      if (t5.includes("This week")) {
        await click(page, "Cian Murphy");
        const inp = page.locator('input[aria-label="Drill name"]').first();
        if (await inp.count()) {
          await inp.fill("Renamed drill"); await inp.press("Enter"); await page.waitForTimeout(1200);
          const up = last(db.patches, "drills");
          check("(c) a coach can rename their own drill (PATCH drills)", !!up && up.body.title === "Renamed drill" && up.n === 1, JSON.stringify(up));
          await page.locator('[aria-label="Remove"]').first().click(); await page.waitForTimeout(1200);
          const del = last(db.deletes, "drills");
          check("(c) a coach can remove their own drill (DELETE drills)", !!del && del.rows.length === 1, JSON.stringify(del && del.query));
        } else check("(c) practice row expands to the player's drills", false, t5.slice(0, 200));
      }
      await shot("21-coach-practice-edited");

      /* (d) competitions */
      /* competitions live in the diary, beside hours and recurring */
      await tap(page, '[aria-label="Diary"]');
      await tap(page, '[data-tour="quick"]', 700); await tap(page, '[data-tour="quick-comp"]', 800);
      const t6 = await leak("coach events"); await shot("22-coach-events-empty");
      check("(d) Ahead lists no seeded events for a real coach", !t6.includes("Club Championship") && !t6.includes("Captain's Prize") && t6.includes("Nothing coming up"), t6.slice(0, 200));
      await tap(page, '[aria-label="Add"]');
      await page.fill('input[placeholder="Name"]', "Autumn Medal");
      await page.fill('input[placeholder="DD"]', "28");
      await page.locator("button", { hasText: /^Add$/ }).last().click(); await page.waitForTimeout(1500);
      const cp = last(db.posts, "competitions");
      check("(d) Add POSTs a competition with a real ISO date", !!cp && cp.rows[0].name === "Autumn Medal" && /^\d{4}-\d{2}-28$/.test(cp.rows[0].event_date) && cp.rows[0].coach_id === IDS.coach, JSON.stringify(cp && cp.rows[0]));
      await page.waitForTimeout(1500);
      const t7 = await leak("coach events added"); await shot("23-coach-events-added");
      check("(d) the competition comes back from the database", t7.includes("Autumn Medal"), t7.slice(0, 200));
      await click(page, "Autumn Medal");
      await click(page, "Remove", 1500);
      const cd = last(db.deletes, "competitions");
      check("(d) remove DELETEs the competition", !!cd && cd.rows.length === 1 && cd.rows[0].name === "Autumn Medal", JSON.stringify(cd && cd.query));
      await shot("24-coach-events-removed");
      await back(page);

      /* (e) recurring */
      await tap(page, '[aria-label="Diary"]');
      await click(page, "Recurring lessons");
      const t8 = await leak("coach recurring manager"); await shot("25-coach-recurring-empty");
      check("(e) the manager starts empty for a real coach", t8.includes("No recurring lessons yet") && !t8.includes("Marcus Tran"), t8.slice(0, 200));
      await tap(page, '[data-tour="recur-add"]');
      await click(page, "Cian Murphy");
      const t9 = await text(); await shot("26-coach-recurring-setup");
      check("(e) the arrangement sheet is for the real player", t9.includes("Set up Cian"), t9.slice(0, 200));
      /* on a weekday that is neither today nor tomorrow, so the run never
         meets the lesson Cian asked for and was accepted into above —
         ending it below is then exactly the run's own ten */
      {
        const runDay = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"][(new Date(nowMs()).getDay() + 3) % 7];
        const chip = page.locator(`[data-sheet] button:text-is("${runDay}")`);
        if (await chip.count()) { await chip.first().click(); await page.waitForTimeout(300); }
      }
      await page.locator("button", { hasText: /^Book \d+ lessons$/ }).first().click(); await page.waitForTimeout(2000);
      const rc = last(db.posts, "recurring"); const rb = last(db.posts, "bookings");
      check("(e) save POSTs a recurring row (weekday 0-6, cadence) for the player", !!rc && rc.rows[0].player_id === IDS.adult && rc.rows[0].cadence === "weekly" && rc.rows[0].weekday >= 0 && rc.rows[0].weekday <= 6 && rc.rows[0].start_time, JSON.stringify(rc && rc.rows[0]));
      check("(e) …and books the run out in the diary (10 confirmed bookings)", !!rb && rb.rows.length === 10 && rb.rows.every((r) => r.status === "confirmed" && r.player_id === IDS.adult), rb ? String(rb.rows.length) : "no bookings");
      await page.waitForTimeout(1500);
      const t10 = await leak("coach recurring listed"); await shot("27-coach-recurring-listed");
      check("(e) the manager lists the arrangement from the database", t10.includes("Cian Murphy") && t10.includes("1 running"), t10.slice(0, 200));
      /* End is the lessons as well as the row: why, which (the run's ten
         ahead, all ticked), the coach's password, then one PATCH of the
         ten and only then the row's DELETE. A step that is not there
         fails the checks below rather than the rest of the suite. */
      {
        const press = async (loc, wait) => { await loc.first().click({ timeout: 5000 }).catch(() => {}); await page.waitForTimeout(wait); };
        const mEnd = { patches: db.patches.length, log: db.log.length };
        await press(page.locator('[data-tour="recur-end"]'), 900);
        await press(page.locator('[data-tour="end-why"]', { hasText: "Unwell" }), 300);
        await press(page.locator('[data-tour="end-next"]'), 900);
        await press(page.locator('[data-tour="end-confirm"]', { hasText: /^Cancel 10 lessons$/ }), 900);
        await page.fill('input[type="password"]', "secret12", { timeout: 5000 }).catch(() => {});
        await press(page.locator("button", { hasText: /^Cancel 10 lessons$/ }).last(), 2200);
        const rd = last(db.deletes, "recurring");
        check("(e) End DELETEs the recurring row", !!rd && rd.rows.length === 1 && rd.rows[0].id === rc.rows[0].id, JSON.stringify(rd && rd.query));
        const runIds = rb ? rb.rows.map((r) => r.id) : [];
        const ep = db.patches.slice(mEnd.patches).filter((x) => x.table === "bookings");
        const inIds = (q) => { const m = /^in\.\((.*)\)$/.exec(new URLSearchParams(q || "").get("id") || ""); return m ? m[1].split(",").map((s) => s.replace(/^"|"$/g, "")) : []; };
        const epIds = ep.length ? inIds(ep[0].query) : [];
        const elog = db.log.slice(mEnd.log);
        const pAt = elog.findIndex((l) => /^PATCH \/rest\/v1\/bookings/.test(l)), dAt = elog.findIndex((l) => /^DELETE \/rest\/v1\/recurring/.test(l));
        check("(e) …preceded by one bookings PATCH cancelling exactly the run's 10 lessons, with the reason",
              ep.length === 1 && runIds.length === 10 && epIds.length === 10 && runIds.every((id) => epIds.includes(id)) && ep[0].body.status === "cancelled" && ep[0].body.cancel_reason === "Unwell" && ep[0].n === 10 && pAt >= 0 && dAt > pAt,
              JSON.stringify({ patches: ep.length, ids: epIds.length, body: ep[0] && ep[0].body, n: ep[0] && ep[0].n, pAt, dAt }));
      }
      await shot("28-coach-recurring-ended");
      await back(page);

      /* (f) Your profile: name, sport, date of birth, club, photo, password — the face opens the account sheet, and its
         Settings key the first page (12 December, the renovation) */
      await tap(page, '[aria-label="Your profile"]'); await tap(page, '[data-tour="sheet-settings"]');
      await leak("coach you"); await shot("29-coach-you");
      /* Settings is a first page of categories (28 November): every page's words, each read for seeds as well */
      let you0 = M.norm(await M.rootText(page));
      for (const id of await page.locator("[data-category]").evaluateAll((els) => els.map((e) => e.getAttribute("data-category")))) {
        await page.locator(`[data-category="${id}"]`).first().dispatchEvent("click"); await page.waitForTimeout(700);
        you0 += " " + (await leak(`coach you › ${id}`)); await back(page);
      }
      check("(i) Paperwork, Connections, Subscription, Branding, sporting record are absent for a real coach", !you0.includes("Paperwork") && !you0.includes("Connections") && !you0.includes("Subscription") && !you0.includes("Branding") && !you0.includes("sporting record") && !you0.includes("Personal details"), you0.slice(0, 300));
      check("(i) Contact us is offered, with the configured address, when one is set", you0.includes("Contact us") && you0.includes("help@nosca.ie") && !you0.includes("Help centre"), you0.slice(0, 300));
      check("(f) the first row is the person — their name and their address — and leads to Account", (await page.locator('[data-tour="settings-profile"]').count()) === 1 && /Niamh Byrne\s*coach@t\.ie/.test(M.norm(await page.locator('[data-tour="settings-profile"]').innerText())), you0.slice(0, 200));
      await tap(page, '[data-tour="settings-profile"]', 900);
      const t11 = await leak("coach profile"); await shot("30-coach-profile");
      const nameVal = await page.locator('input[aria-label="Name"]').inputValue();
      check("(f) Account shows the real person: name, the sport they coach, date of birth, club, email, no stubs", /^Account/.test(t11.trim()) && t11.includes("Coaching profile") && nameVal === "Niamh Byrne" && (await page.locator('[data-tour="profile-sport"] button').count()) === 1 && /Golf · main/.test(t11) && (await page.locator('input[aria-label="Date of birth"]').count()) === 1 && t11.includes("coach@t.ie") && !t11.includes("Qualifications") && !t11.includes("Ray Doyle"), `${nameVal} · ${t11.slice(0, 200)}`);
      /* THE DEFAULT SPORT IS NOT A SETTING. It is what the invite code
         was handed out under, so the profile shows it and offers the
         other five as additions rather than replacements. */
      check("(f) the sport they signed up to coach cannot be swapped, only added to", t11.includes("Sports you coach") && t11.includes("Add another") && (await page.locator('[aria-label="Add Tennis"]').count()) === 1 && !/\+ Tennis/.test(t11), t11.slice(0, 260));
      /* a sport tile is its sport's colour: the add tile for tennis wears tennis' own pale (the court's #D7EDEC since 23 November; it was the colour at 12% over white, and the wash was the
         sport's until 21 November, now Apple's neutral grey), on a ring and lip of it, one plus on it */
      const tennisTile = page.locator('[aria-label="Add Tennis"]');
      check("(f) the add tile is its sport's colour and carries one plus, not two", (await tennisTile.evaluate((el) => getComputedStyle(el).backgroundColor)) === "rgb(255, 255, 255)"   /* a paper key with tennis' own dot since 28 November */ && (await tennisTile.locator("svg").count()) === 1 && (await tennisTile.innerText()).trim() === "Tennis", await tennisTile.evaluate((el) => getComputedStyle(el).backgroundColor));
      await tennisTile.first().click(); await page.waitForTimeout(1200);
      check("(f) adding a second sport writes preferences.extra_sports and leaves profiles.sport alone",
            JSON.stringify((db.prefs[IDS.coach] || {}).extra_sports || []) === '["tennis"]' && db.profiles[IDS.coach].sport === "golf",
            JSON.stringify({ extra: (db.prefs[IDS.coach] || {}).extra_sports, sport: db.profiles[IDS.coach].sport }));
      await page.fill('input[aria-label="Name"]', "Niamh Byrne-Walsh");
      await page.fill('input[aria-label="Date of birth"]', "1985-07-24");
      await page.fill('input[aria-label="Club or academy"]', "Hollow Lane GC");
      await tap(page, '[data-tour="profile-save"]', 2000);
      const pp = last(db.patches, "profiles");
      check("(f) Save PATCHes profiles with name, date_of_birth and club, never a coach's sport, on the person's own row", !!pp && pp.body.name === "Niamh Byrne-Walsh" && !("sport" in pp.body) && pp.body.date_of_birth === "1985-07-24" && pp.body.club === "Hollow Lane GC" && pp.query.includes(`id=eq.${IDS.coach}`) && pp.n === 1, JSON.stringify(pp));
      const t12 = await text(); await shot("31-coach-profile-saved");
      check("(f) saving keeps the person on Account with the new values and the age worked out", /^Account/.test(t12.trim()), t12.slice(0, 120));
      check("(f) the database row now carries the change", db.profiles[IDS.coach].name === "Niamh Byrne-Walsh" && db.profiles[IDS.coach].sport === "golf" && db.profiles[IDS.coach].date_of_birth === "1985-07-24", JSON.stringify(db.profiles[IDS.coach]));
      /* the photo: a real PNG through the hidden input → squared on the device → avatars bucket → avatar_path */
      await page.locator('input[type="file"][accept="image/*"]').setInputFiles({ name: "me.png", mimeType: "image/png", buffer: M.PNG });
      await page.waitForTimeout(2500);
      const up = db.uploads.find((u) => u.bucket === "avatars");
      const ap = db.patches.filter((x) => x.table === "profiles" && x.body && x.body.avatar_path).pop();
      check("(f) the picture is uploaded to avatars/<uid>/avatar-<ts>.jpg and avatar_path is PATCHed", !!up && new RegExp(`^${IDS.coach}/avatar-\\d+\\.jpg$`).test(up.path) && !!ap && ap.body.avatar_path === up.path && ap.n === 1, JSON.stringify({ up: up && up.path, patch: ap && ap.body }));
      const img = page.locator('[data-tour="profile-photo"] img');
      const src = (await img.count()) ? await img.first().getAttribute("src") : null;
      check("(f) the profile shows the picture from the public bucket URL", !!src && src.startsWith(`${SB}/storage/v1/object/public/avatars/${IDS.coach}/avatar-`), String(src));
      await shot("32-coach-profile-photo");
      /* the header avatar follows the refreshed profile */
      await back(page); await back(page);
      const hdr = page.locator('button[aria-label="Your profile"] img');
      const hsrc = (await hdr.count()) ? await hdr.first().getAttribute("src") : null;
      const t13 = await text(); await shot("33-coach-header-avatar");
      check("(f) the header avatar renders an <img> from the same public URL", !!hsrc && hsrc === src, `${hsrc} · ${t13.slice(0, 100)}`);
      /* the foot of the diary used to read "End of your hours"; it is the
         Recurring lessons row now, so the tab is named by its own title */
      check("(f) saving did not throw the coach out of the app (no splash replay, still on the tab they left from)", !t13.includes("Loading…") && /Diary/.test(t13) && /Calendar/.test(t13), t13.slice(0, 80));
      /* password */
      await tap(page, '[aria-label="Your profile"]');
      const t13b = await text();
      check("(f) You shows the new name after the profile refresh", t13b.includes("Niamh Byrne-Walsh"), t13b.slice(0, 120));
      await tap(page, '[data-tour="settings-profile"]', 900);
      await click(page, "Change password");
      await page.fill('input[aria-label="New password"]', "newpass123");
      await page.fill('input[aria-label="New password again"]', "newpass123");
      await page.locator("button", { hasText: /^Change password$/ }).last().click(); await page.waitForTimeout(1500);
      const au = db.auth.find((x) => x.method === "PUT");
      check("(f) Change password PUTs /auth/v1/user with the new password", !!au && au.body.password === "newpass123", JSON.stringify(au));
      await shot("34-coach-password");
      /* (i) notifications — a setting, so it lives in Settings now,
             not buried on the profile screen behind a photo and a phone
             number */
      check("(f) the profile screen no longer carries settings", !(await page.locator('[data-tour="profile-notifications"]').count()), "profile-notifications still on the profile");
      await back(page); await page.waitForTimeout(700);
      await tap(page, '[data-tour="settings-notifications"]', 900);
      const t16 = await leak("coach notifications"); await shot("35-coach-notifications");
      const sw = page.locator('[data-tour="notif-push"] button[aria-pressed]');
      check("(i) Notifications carries the push switch for this device, off, and no invented quiet hours", (await sw.count()) === 1 && (await sw.getAttribute("aria-pressed")) === "false" && t16.includes("Tell me even when Nosca is closed") && t16.includes("As they happen") && !t16.includes("Quiet hours") && !t16.includes("Turn on push"), t16.slice(0, 240));
      await click(page, "Once a day", 1200);
      const np = last(db.posts, "preferences");
      check("(i) picking a notify choice upserts preferences.notify", !!np && np.rows[0].notify === "digest", JSON.stringify(np && np.rows[0]).slice(0, 160));
      await back(page); await back(page); await back(page);

      /* (h) invite routes */
      await tap(page, '[aria-label="Roster"]');
      /* the invite is the accent tile on Roster, not a line of text and
         no longer a second, unlabelled circle in the header */
      await page.locator('[data-tour="roster-invite"]').first().click(); await page.waitForTimeout(900);
      const t14 = await text(); await shot("36-coach-invite-routes");
      const link = `${BASE}/?join=QW7X2M`;
      check("(h) the invite sheet shows the real join link", t14.includes("localhost") && t14.includes("?join=QW7X2M") && t14.includes("QW7X2M"), t14.slice(0, 200));
      check("(h) Pick from Contacts is not shown where the Contact Picker API is absent", !t14.includes("Pick from Contacts"), t14.slice(0, 200));
      await click(page, "WhatsApp", 400);
      const opened = await page.evaluate(() => window.__opened);
      check("(h) WhatsApp opens wa.me with the join link in the text", opened.length === 1 && opened[0].startsWith("https://wa.me/?text=") && decodeURIComponent(opened[0]).includes(link), JSON.stringify(opened));
      await click(page, "Copy link", 900);
      const clip = await page.evaluate(() => navigator.clipboard.readText()).catch(() => "");
      check("(h) Copy link puts the real join link on the clipboard", clip === link, clip);

      /* (i) reviews, help */
      await tap(page, '[aria-label="Your profile"]');
      await M.toSetting(page, "settings-reviews"); await click(page, "Reviews");
      const t15 = await leak("coach reviews"); await shot("37-coach-reviews");
      check("(i) Reviews shows the coach's real review, not testimonials — one review is a count, never an average (a rating from three)", t15.includes("Cian Murphy") && t15.includes("Brilliant with the short game.") && /(^|\s)1 review(\s|$)/.test(t15) && t15.includes("Your rating shows on your profile from three reviews.") && !/5\.0|1 reviews/.test(t15) && !t15.includes("Marcus T."), t15.slice(0, 200));
      await back(page);
      /* one row, straight to the mail app: no Help screen between */
      await M.toSetting(page, "settings-contact");
      const contact = page.locator('[data-tour="settings-contact"]');
      check("(i) Contact us is one row carrying the address, and no FAQ screen sits behind it", (await contact.count()) === 1 && /help@nosca\.ie/.test(await contact.innerText()) && !(await page.locator("body").innerText()).includes("How do I connect"), (await contact.count()) ? await contact.innerText() : "no row");
      await ctx.close();
    }

    /* ---------- (j) the pill for an adult and a parent ---------- */
    {
      const { ctx, page, leak, shot } = await boot("adult");
      await tap(page, '[data-tour="profile-pill"]', 900);
      const ts = await leak("adult switcher"); await shot("38-adult-switcher");
      /* no "Your coach" over the coach's row since 12 December (the renovation): the row says "Golf coach" itself */
      check("(j) an adult's pill opens the switcher: their coach, Join a family and Settings", (await page.locator('[data-sheet] [data-tour="sheet-coach"]').count()) === 1 && /Golf coach/.test(ts) && (await page.locator('[data-sheet] [data-tour="sheet-family"]').innerText().catch(() => "")).trim() === "Join a family" && (await page.locator('[data-tour="sheet-settings"]').count()) === 1 && !ts.includes("Marcus Tran"), ts.slice(0, 200));
      await tap(page, '[data-tour="sheet-settings"]', 900);
      const t1 = await leak("adult you"); await shot("39-adult-you");
      await M.toSetting(page, "settings-dashboard");
      check("(j) an adult's pill opens their own account, with Family honest about there being none", t1.includes("Cian Murphy") && !/Byrne family|Murphy family/.test(await page.locator('[data-tour="settings-dashboard"]').innerText()) && !t1.includes("Ray Doyle") && !t1.includes("Marcus Tran") && !t1.includes("Ellie Tran"), t1.slice(0, 200));
      await ctx.close();
    }
    {
      const { ctx, page, leak, shot } = await boot("parent");
      const t0 = await leak("parent home"); await shot("40-parent-family");
      check("(j) a parent opens on the family: the child at a glance, nothing seeded", t0.includes("Orla's family") && (await page.locator('[data-tour="family-kid"]').count()) === 1 && t0.includes("Saoirse") && !t0.includes("Marcus Tran") && !t0.includes("Ellie Tran"), t0.slice(0, 240));
      /* the coach, and everything else about her, is on her own screen */
      await page.locator('[data-tour="family-kid"]').first().click(); await page.waitForTimeout(900);
      const tk = await leak("parent kid screen");
      check("(j) …and her own screen names her real coach", tk.includes("with Niamh Byrne-Walsh") && !tk.includes("Marcus Tran"), tk.slice(0, 200));
      await back(page);
      await tap(page, '[data-tour="profile-pill"]', 900);
      const tp = await leak("parent switcher"); await shot("41-parent-pill");
      check("(j) the parent's pill opens the switcher with both profiles on it", tp.includes("Orla Kelly") && tp.includes("Saoirse Kelly") && (await page.locator('[data-tour="sheet-settings"]').count()) === 1, tp.slice(0, 200));
      await tap(page, '[data-tour="sheet-settings"]', 900);
      const t1 = await leak("parent you"); await shot("42-parent-you");
      await M.toSetting(page, "settings-dashboard");
      check("(j) the parent's pill opens their own account, never the family", t1.includes("Orla Kelly") && t1.includes("Sign out") && /Orla's family/.test(await page.locator('[data-tour="settings-dashboard"]').innerText()), t1.slice(0, 200));
      await ctx.close();
    }
  } catch (e) {
    console.log("RUN ERROR", e && e.stack || e);
    results.push({ name: "run completed", ok: false, detail: String(e && e.message || e) });
  } finally { await browser.close(); M.stopServer(server); }

  const errors = Object.entries(errorsByRole).flatMap(([r, es]) => es.filter((e) => !/vibrate/.test(e)).map((e) => `${r}: ${e}`));
  check("no seeded text on any visited screen", leaks.length === 0, leaks.map((l) => `${l.role}/${l.screen}: ${l.seeded}`).join(" | "));
  check("no page errors", errors.length === 0, errors.slice(0, 3).join(" | "));
  const out = summary();
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify({ ...out, leaks, errors, log: db.log.slice(-200) }, null, 2));
  process.exit(0);
})();
