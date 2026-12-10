/* COMPARE. Two clips of the same player side by side, from the lesson
   page, for the coach and the player: the picker lists the player's
   other clips newest first; EACH CLIP HAS ITS OWN CONTROLS under its own
   picture — play or pause for that clip alone, a frame either way, its
   scrub and its time — so either is put on any moment by itself; Play
   both runs the two together from where each stands, the gap between
   them held; ½× slows both; Swap swaps them; each clip's name is a key
   that opens the picker for that side, the first clip too; the coach's
   Save records the pair as it is lined up as a new clip on the lesson
   and the player is told. A player with nothing to compare against is
   not offered it.
   Usage: node compare.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4321), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d", fresh: "00000000-0000-4000-8000-00000000f9e5" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";
const L = { new: "10000000-0000-4000-8000-00000000cc01", old: "10000000-0000-4000-8000-00000000cc02", two: "10000000-0000-4000-8000-00000000cc03", kid1: "10000000-0000-4000-8000-00000000cc04", kid2: "10000000-0000-4000-8000-00000000cc05", lone: "10000000-0000-4000-8000-00000000cc06" };
const TODAY = M.ymd(new Date());
const FRAME = 1 / 30;

function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  person("parent", "parent@t.ie", { role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  person("junior", "junior@t.ie", { role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  person("fresh", "fresh@t.ie", { role: "player", name: "Dara Ryan", type: "adult", coachId: IDS.coach, dob: "1990-02-02" });
  /* Cian: newest with a clip and a photo, then one clip, then a lesson with two clips */
  M.addLesson(db, { id: L.new, coachId: IDS.coach, playerId: IDS.adult, date: "2026-09-18", focus: "Short game", subs: ["HI 18.4"], notes: "Cleaner contact from the fringe." });
  M.addMedia(db, { lessonId: L.new, kind: "video", path: `${IDS.coach}/${L.new}/clip-1.mp4`, createdAt: "2026-09-18T10:01:00Z" });
  M.addMedia(db, { lessonId: L.new, kind: "photo", path: `${IDS.coach}/${L.new}/still-1.jpg`, createdAt: "2026-09-18T10:02:00Z" });
  M.addLesson(db, { id: L.old, coachId: IDS.coach, playerId: IDS.adult, date: "2026-09-04", focus: "Putting", notes: "Pace first." });
  M.addMedia(db, { lessonId: L.old, kind: "video", path: `${IDS.coach}/${L.old}/clip-2.mp4`, createdAt: "2026-09-04T10:01:00Z" });
  M.addLesson(db, { id: L.two, coachId: IDS.coach, playerId: IDS.adult, date: "2026-08-20", focus: "Driving" });
  M.addMedia(db, { lessonId: L.two, kind: "video", path: `${IDS.coach}/${L.two}/clip-3a.mp4`, createdAt: "2026-08-20T10:01:00Z" });
  M.addMedia(db, { lessonId: L.two, kind: "video", path: `${IDS.coach}/${L.two}/clip-3b.mp4`, createdAt: "2026-08-20T10:02:00Z" });
  /* Saoirse: two lessons with a clip each, for the parent */
  M.addLesson(db, { id: L.kid1, coachId: IDS.coach, playerId: IDS.junior, date: "2026-09-12", focus: "Chipping" });
  M.addMedia(db, { lessonId: L.kid1, kind: "video", path: `${IDS.coach}/${L.kid1}/clip-k1.mp4`, createdAt: "2026-09-12T10:01:00Z" });
  M.addLesson(db, { id: L.kid2, coachId: IDS.coach, playerId: IDS.junior, date: "2026-08-29", focus: "Putting" });
  M.addMedia(db, { lessonId: L.kid2, kind: "video", path: `${IDS.coach}/${L.kid2}/clip-k2.mp4`, createdAt: "2026-08-29T10:01:00Z" });
  /* Dara: one lesson, one clip, nothing to set it beside */
  M.addLesson(db, { id: L.lone, coachId: IDS.coach, playerId: IDS.fresh, date: "2026-09-10", focus: "Full swing" });
  M.addMedia(db, { lessonId: L.lone, kind: "video", path: `${IDS.coach}/${L.lone}/clip-d.mp4`, createdAt: "2026-09-10T10:01:00Z" });
  return db;
}

const { check, results, summary } = M.checker("compare");
const near = (x, y, tol) => Math.abs(x - y) <= tol;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] });
  const db = freshDb();
  const errors = [];
  const boot = async (role) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    /* every recorder's slices are kept, so the take can be decoded after the app has sent it */
    await page.addInitScript(() => {
      const Orig = window.MediaRecorder; if (!Orig) return;
      const Wrapped = function (stream, opts) {
        const r = new Orig(stream, opts); const chunks = [];
        (window.__takes = window.__takes || []).push({ r, chunks });
        r.addEventListener("dataavailable", (e) => { if (e.data && e.data.size) chunks.push(e.data); });
        return r;
      };
      Wrapped.prototype = Orig.prototype; Wrapped.isTypeSupported = (m) => Orig.isTypeSupported(m);
      window.MediaRecorder = Wrapped;
    });
    /* the catch-up card is dismissed where there is one — the coach's Save tells the player, and the card would sit over the picker */
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  /* the two videos' state, read together */
  const state = (page) => page.evaluate(() => {
    const q = (s) => document.querySelector(`video[data-compare-video="${s}"]`);
    const one = (v) => v ? { t: v.currentTime, paused: v.paused, muted: v.muted, rate: v.playbackRate, dur: v.duration, w: v.videoWidth, h: v.videoHeight, ended: v.ended } : null;
    const lab = (s) => { const el = document.querySelector(`[data-compare-label="${s}"]`); return el ? el.textContent : null; };
    const clock = (s) => { const el = document.querySelector(`[data-compare-time="${s}"]`); return el ? el.textContent : null; };
    const st = document.querySelector('[data-tour="compare-stage"]');
    return { a: one(q("a")), b: one(q("b")), la: lab("a"), lb: lab("b"), ca: clock("a"), cb: clock("b"), layout: st ? st.getAttribute("data-compare-layout") : null };
  });
  const untilReady = (page) => page.waitForFunction(() => {
    const p = document.querySelector('[data-tour="compare-both"]');
    const v = [...document.querySelectorAll("video[data-compare-video]")];
    return !!p && !p.disabled && v.length === 2 && v.every((x) => x.readyState >= 1 && !x.seeking);
  }, null, { timeout: 15000 }).then(() => true).catch(() => false);
  const T = (id) => `[data-tour="${id}"]`;
  /* a range moved the way a finger moves it */
  const scrubTo = (page, id, x) => page.locator(T(id)).evaluate((el, val) => { const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value").set; set.call(el, String(val)); el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true })); }, x);
  /* every control of the stage and the pair: its box, its name, and whose pane it stands in */
  const controls = (page) => page.evaluate(() => {
    const ids = ["compare-a-change", "compare-a-back", "compare-a-play", "compare-a-fwd", "compare-a-scrub", "compare-b-change", "compare-b-back", "compare-b-play", "compare-b-fwd", "compare-b-scrub", "compare-both", "compare-slow", "compare-swap"];
    const box = (el) => { const r = el.getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height, r: r.right, b: r.bottom }; };
    const out = {};
    ids.forEach((id) => {
      const el = document.querySelector(`[data-tour="${id}"]`); if (!el) { out[id] = null; return; }
      const pane = el.closest("[data-compare-pane]");
      out[id] = { ...box(el), name: el.getAttribute("aria-label") || el.textContent.trim(), pane: pane ? pane.getAttribute("data-compare-pane") : null, vw: window.innerWidth };
    });
    return out;
  });

  try {
    /* ---------- the coach ---------- */
    {
      const { ctx, page, text, shot } = await boot("coach");
      await tap(page, '[aria-label="Roster"]', 700);
      await page.locator("button", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
      await page.locator("button", { hasText: "Short game" }).first().click(); await page.waitForTimeout(1200);
      const markup = page.locator('[data-tour="lesson-markup"]'), compare = page.locator('[data-tour="lesson-compare"]');
      check("(a) the lesson page offers Compare beside Mark it up", (await compare.count()) === 1 && (await markup.count()) === 1, (await text()).slice(0, 200));
      if (await compare.count()) {
        const [bm, bc] = await Promise.all([markup.boundingBox(), compare.boundingBox()]);
        check("(a2) the two sit in one row, Mark it up then Compare, each as wide as its word asks beside Study (28 November)", !!bm && !!bc && near(bm.y, bc.y, 1) && bc.x > bm.x && bm.width >= bc.width - 1, JSON.stringify({ bm, bc }));
      }
      await shot("01-lesson");

      await tap(page, '[data-tour="lesson-compare"]', 900);
      await page.waitForSelector("[data-compare-row]", { timeout: 10000 }).catch(() => {});
      const rows = page.locator("[data-compare-row]");
      const rowText = [];
      for (let i = 0; i < await rows.count(); i++) rowText.push(M.norm(await rows.nth(i).innerText()));
      const tx = await text();
      check("(b) the picker: this clip at the top, the player's other clips under it, newest first", tx.includes("This clip") && rowText.length === 3 && /Putting/.test(rowText[0]) && /Driving/.test(rowText[1]) && /Driving/.test(rowText[2]), JSON.stringify(rowText));
      check("(b2) two clips on one lesson read Clip 1 and Clip 2", /Clip 1/.test(rowText[1] || "") && /Clip 2/.test(rowText[2] || ""), JSON.stringify(rowText));
      check("(b3) the title names the player", /Compare · Cian/.test(tx), tx.slice(0, 80));
      await shot("02-pick");

      await rows.first().click(); await page.waitForTimeout(600);
      const ready = await untilReady(page);
      let s = await state(page);
      check("(c) two clips on one stage, side by side, both muted and still", ready && !!s.a && !!s.b && s.layout === "side" && s.a.muted && s.b.muted && s.a.paused && s.b.paused && s.a.dur > 0 && Number.isFinite(s.a.dur) && Number.isFinite(s.b.dur), JSON.stringify(s));
      await shot("03-stages");

      /* every control is there, 44 to a finger, named for its clip, inside its own pane and inside the screen */
      const cs = await controls(page);
      const missingCtl = Object.keys(cs).filter((k) => !cs[k]);
      check("(c2) each clip has its own change key, frame keys, play and scrub, and the pair has Play both, ½× and Swap", missingCtl.length === 0, missingCtl.join(", "));
      const small = Object.keys(cs).filter((k) => cs[k] && (cs[k].w < 43.5 || cs[k].h < 43.5));
      check("(c3) every control answers 44 to a finger", small.length === 0, JSON.stringify(small.map((k) => [k, Math.round(cs[k].w), Math.round(cs[k].h)])));
      const strayed = Object.keys(cs).filter((k) => cs[k] && /^compare-[ab]-/.test(k) && cs[k].pane !== k.charAt(8));
      const off = Object.keys(cs).filter((k) => cs[k] && (cs[k].x < -0.5 || cs[k].r > cs[k].vw + 0.5));
      check("(c4) a clip's controls stand in its own pane, and nothing runs off the screen", strayed.length === 0 && off.length === 0, JSON.stringify({ strayed, off }));
      const unnamed = Object.keys(cs).filter((k) => cs[k] && !(/^compare-a-/.test(k) ? /First clip/.test(cs[k].name) : /^compare-b-/.test(k) ? /Second clip/.test(cs[k].name) : cs[k].name.length > 0));
      check("(c5) every control is named, a clip's own for its clip", unnamed.length === 0, JSON.stringify(Object.fromEntries(Object.keys(cs).map((k) => [k, cs[k] && cs[k].name]))));

      /* ONE CLIP BY ITSELF: A plays and pauses alone, B never moves */
      await tap(page, T("compare-a-play"), 600);
      const midA = await state(page);
      await tap(page, T("compare-a-play"), 300);
      s = await state(page);
      check("(d) the first clip's own Play runs it alone, and its Pause stops it there", !midA.a.paused && midA.b.paused && s.a.paused && s.a.t > 0.05 && near(s.b.t, 0, 0.005), JSON.stringify({ midA, s }));

      /* B's own scrub moves B alone */
      const a0 = s.a.t;
      await scrubTo(page, "compare-b-scrub", 0.2); await page.waitForTimeout(400);
      s = await state(page);
      check("(e) the second clip's scrub moves it alone, and its own time says where it is", near(s.b.t, 0.2, 0.03) && near(s.a.t, a0, 0.005) && s.cb === "0:00.2", JSON.stringify(s));

      /* a frame on: that clip alone */
      const b0 = await state(page);
      await tap(page, T("compare-b-fwd"), 400);
      s = await state(page);
      check("(f) a clip's frame key nudges that clip alone", near(s.b.t - b0.b.t, FRAME, 0.02) && near(s.a.t, b0.a.t, 0.005), JSON.stringify({ b0, s }));
      await tap(page, T("compare-a-back"), 400);
      const lined = await state(page);
      check("(f1) …and the other's frame key the other", near(b0.a.t - lined.a.t, FRAME, 0.02) && near(lined.b.t, s.b.t, 0.005), JSON.stringify({ s, lined }));

      /* PLAY BOTH from where each stands: the gap between them is kept */
      const gap = lined.b.t - lined.a.t;
      await tap(page, T("compare-both"), 700);
      const mid = await state(page);
      const bothWord = M.norm(await page.locator(T("compare-both")).innerText());
      await tap(page, T("compare-both"), 300);
      s = await state(page);
      check("(g) Play both runs the two together and Pause both stops both", !mid.a.paused && !mid.b.paused && /Pause both/.test(bothWord) && s.a.paused && s.b.paused && s.a.t > lined.a.t + 0.05 && s.b.t > lined.b.t + 0.05, JSON.stringify({ mid, s, bothWord }));
      check("(g2) lined up, they play on with the gap between them kept", near(s.b.t - s.a.t, gap, 0.2) && Math.abs(gap) > 0.05, JSON.stringify({ gap, now: s.b.t - s.a.t }));

      /* while both run, one clip's own Pause stops that one alone */
      await tap(page, T("compare-both"), 400);
      await tap(page, T("compare-b-play"), 300);
      s = await state(page);
      check("(g3) while both run, a clip's own Pause stops that clip alone", !s.a.paused && s.b.paused, JSON.stringify(s));
      await tap(page, T("compare-a-play"), 300);
      s = await state(page);
      check("(g4) …and the other's own Pause the other", s.a.paused && s.b.paused, JSON.stringify(s));

      /* the pair ends when the first clip does, and Play both then starts again from the first moment both have */
      const len = s.a.dur;
      await scrubTo(page, "compare-a-scrub", len - 0.6); await scrubTo(page, "compare-b-scrub", len - 1.2); await page.waitForTimeout(400);
      const set = await state(page);
      await tap(page, T("compare-both"), 1700);
      s = await state(page);
      check("(g5) the pair ends when the first clip does: both still, the gap kept", s.a.paused && s.b.paused && s.a.t >= len - 0.12 && near(s.a.t - s.b.t, set.a.t - set.b.t, 0.2) && /Play both/.test(M.norm(await page.locator(T("compare-both")).innerText())), JSON.stringify({ set, s }));
      await tap(page, T("compare-both"), 350);
      const again = await state(page);
      await tap(page, T("compare-both"), 300);
      check("(g6) Play both then starts again from the first moment both clips have, the gap kept", !again.a.paused && !again.b.paused && again.b.t < 0.9 && near(again.a.t - again.b.t, 0.6, 0.2), JSON.stringify(again));

      /* an extra, never the only way: a drag across a paused picture moves that clip a frame per six points */
      const d0 = await state(page);
      const pic = await page.locator('[data-compare-picture="b"]').boundingBox();
      await page.mouse.move(pic.x + pic.width / 2 - 20, pic.y + pic.height / 2); await page.mouse.down();
      await page.mouse.move(pic.x + pic.width / 2 + 10, pic.y + pic.height / 2, { steps: 5 }); await page.mouse.up(); await page.waitForTimeout(300);
      s = await state(page);
      check("(g7) a drag across a paused picture moves that clip alone", near(s.b.t - d0.b.t, 5 / 30, 0.03) && near(s.a.t, d0.a.t, 0.005), JSON.stringify({ d0, s }));

      /* ½× on both */
      await tap(page, T("compare-slow"), 200);
      await tap(page, T("compare-both"), 400);
      s = await state(page);
      await tap(page, T("compare-both"), 200);
      check("(h) ½× slows both", s.a.rate === 0.5 && s.b.rate === 0.5, JSON.stringify(s));
      await tap(page, T("compare-slow"), 200);

      /* each clip set on a moment of its own, for the swap and the picker to keep */
      await scrubTo(page, "compare-a-scrub", 0.3); await scrubTo(page, "compare-b-scrub", 0.8); await page.waitForTimeout(400);

      /* swap: the clips change sides and each keeps its own moment */
      const pre = await state(page);
      await tap(page, T("compare-swap"), 900); await untilReady(page);
      s = await state(page);
      check("(i) Swap puts the picked clip first and this one second, each on the moment it was at", s.la === pre.lb && s.lb === pre.la && near(s.a.t, pre.b.t, 0.05) && near(s.b.t, pre.a.t, 0.05), JSON.stringify({ pre, s }));
      await shot("04-swapped");

      /* CHANGE EITHER SIDE. The second clip's name opens the picker for the second clip… */
      const rowsOf = async () => { const r = page.locator("[data-compare-row]"); const out = []; for (let i = 0; i < await r.count(); i++) out.push({ text: M.norm(await r.nth(i).innerText()), on: await r.nth(i).getAttribute("aria-pressed") }); return out; };
      await tap(page, T("compare-b-change"), 700);
      let rt = await rowsOf();
      let kept = M.norm(await page.locator("[data-compare-kept]").innerText().catch(() => ""));
      check("(j) the second clip's name opens the picker for that side: the first clip stays, the other three listed, the one up now ticked", (await page.locator('[data-compare-pick="b"]').count()) === 1 && /Putting/.test(kept) && /Stays/.test(kept) && rt.length === 3 && rt.filter((x) => x.on === "true").length === 1 && /Short game/.test((rt.find((x) => x.on === "true") || {}).text || ""), JSON.stringify({ kept, rt }));
      await shot("04b-pick-second");
      await page.locator("[data-compare-row]").filter({ hasText: "Clip 1" }).first().click(); await page.waitForTimeout(600); await untilReady(page);
      let s2 = await state(page);
      check("(j2) …the second clip is the one picked, from its start, and the first stays on its moment", /Clip 1/.test(s2.lb || "") && s2.la === s.la && near(s2.a.t, s.a.t, 0.05) && near(s2.b.t, 0, 0.05), JSON.stringify({ s, s2 }));

      /* …and the first clip's name opens it for the first: "this clip" is changed too */
      await scrubTo(page, "compare-b-scrub", 0.6); await page.waitForTimeout(300);
      await tap(page, T("compare-a-change"), 700);
      rt = await rowsOf();
      kept = M.norm(await page.locator("[data-compare-kept]").innerText().catch(() => ""));
      check("(j3) the first clip's name opens the picker for the first side: the second clip stays", (await page.locator('[data-compare-pick="a"]').count()) === 1 && /Driving/.test(kept) && /Clip 1/.test(kept) && rt.length === 3 && /Putting/.test((rt.find((x) => x.on === "true") || {}).text || ""), JSON.stringify({ kept, rt }));
      /* Back from the picker is the stages again, nothing changed */
      await tap(page, '[aria-label="Back"]', 700); await untilReady(page);
      let s3 = await state(page);
      check("(j4) Back from the picker is the pair as it was", (await page.locator(T("compare-stage")).count()) === 1 && s3.la === s2.la && s3.lb === s2.lb && near(s3.b.t, 0.6, 0.05), JSON.stringify(s3));
      await tap(page, T("compare-a-change"), 700);
      await page.locator("[data-compare-row]").filter({ hasText: "Short game" }).first().click(); await page.waitForTimeout(600); await untilReady(page);
      s3 = await state(page);
      check("(j5) the first clip is changed, and the second stays on its moment", /18 Sep/.test(s3.la || "") && s3.lb === s2.lb && near(s3.b.t, 0.6, 0.05) && near(s3.a.t, 0, 0.05), JSON.stringify(s3));
      await shot("04c-changed-first");

      /* save: the tap is the end of it — the pair is rendered off the screen and lands on the lesson as a new clip */
      const mediaBefore = db.media.filter((m) => m.lesson_id === L.new).length;
      const notesBefore = db.notifications.filter((n) => n.user_id === IDS.adult).length;
      await page.getByRole("button", { name: "Save" }).click();
      await page.waitForTimeout(500);
      const t5 = await text();
      check("(k) Save leaves the screen at once — no Saving to watch — and the lesson page is back with Saved said", !(await page.locator('[data-tour="compare-stage"]').count()) && !/Saving/.test(t5) && /Short game/.test(t5) && (await page.getByRole("button", { name: "Save" }).count()) === 0, t5.slice(0, 120));
      check("(k0) …the pair is being rendered off the screen while the coach moves on", (await page.evaluate(() => { const h = document.getElementById("nosca-take-host"); return !!h && h.querySelectorAll("video").length; })) === 2);
      let landed = false;
      for (let i = 0; i < 120 && !landed; i++) { landed = db.media.filter((m) => m.lesson_id === L.new).length > mediaBefore; if (!landed) await page.waitForTimeout(500); }
      await page.waitForTimeout(800);
      const added = db.media.filter((m) => m.lesson_id === L.new).slice(mediaBefore);
      const hostClear = await page.evaluate(() => { const h = document.getElementById("nosca-take-host"); return !h || h.querySelectorAll("video").length === 0; });
      check("(k1) the take lands on the lesson as a new clip, and the host is clear again", landed && added.length === 1 && added[0].kind === "video" && /compare-\d+\.(webm|mp4)$/.test(added[0].storage_path) && hostClear, JSON.stringify({ landed, hostClear, added: added.map((m) => m.storage_path) }));
      check("(k2) the original clips stay", db.media.filter((m) => m.lesson_id === L.new && m.kind === "video").length === 2, String(db.media.filter((m) => m.lesson_id === L.new).length));
      const told = db.notifications.filter((n) => n.user_id === IDS.adult).slice(notesBefore);
      check("(k3) the player is told: New clip on Short game", told.some((n) => n.title === "New clip on Short game"), JSON.stringify(told.map((n) => n.title)));
      check("(k4) the lesson page now carries the comparison as a clip", /Short game/.test(await text()) && (await page.locator('[data-tour="lesson-compare"]').count()) >= 1, (await text()).slice(0, 120));
      await shot("05-after-save");

      /* the take itself: a landscape picture twice a portrait clip wide, both halves drawn */
      const take = await page.evaluate(async () => {
        const T = (window.__takes || []).slice(-1)[0]; if (!T || !T.chunks.length) return { none: true };
        const blob = new Blob(T.chunks, { type: T.r.mimeType || "video/webm" });
        const url = URL.createObjectURL(blob);
        const v = document.createElement("video"); v.muted = true; v.playsInline = true; v.src = url;
        await new Promise((res) => { v.onloadedmetadata = res; v.onerror = res; setTimeout(res, 8000); });
        const seekTo = (t) => new Promise((res) => { v.onseeked = res; v.currentTime = t; setTimeout(res, 3000); });
        await seekTo(Math.min(0.6, (Number.isFinite(v.duration) ? v.duration : 1) / 2));
        const c = document.createElement("canvas"); c.width = v.videoWidth || 2; c.height = v.videoHeight || 2;
        const g = c.getContext("2d"); g.drawImage(v, 0, 0);
        const lit = (x0, x1) => { const d = g.getImageData(x0, 0, x1 - x0, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4 * 97) if (d[i] + d[i + 1] + d[i + 2] > 60) n++; return n; };
        return { size: blob.size, w: v.videoWidth, h: v.videoHeight, dur: v.duration, left: lit(0, Math.floor(c.width / 2) - 4), right: lit(Math.floor(c.width / 2) + 4, c.width) };
      });
      check("(l) the take is one landscape picture with a clip drawn in each half", !take.none && take.w === 1280 && take.h === 720 && take.left > 20 && take.right > 20, JSON.stringify(take));
      await ctx.close();
    }

    /* ---------- the player ---------- */
    {
      const { ctx, page, text, shot } = await boot("adult");
      /* the feed opens on the newest lesson; View lesson opens it */
      await tap(page, '[data-tour="feed-open"]', 1200);
      check("(m) the player has Compare and not Mark it up", (await page.locator('[data-tour="lesson-compare"]').count()) === 1 && (await page.locator('[data-tour="lesson-markup"]').count()) === 0, (await text()).slice(0, 160));
      await tap(page, '[data-tour="lesson-compare"]', 900);
      await page.waitForSelector("[data-compare-row]", { timeout: 10000 }).catch(() => {});
      const tx = await text();
      const rows = page.locator("[data-compare-row]");
      /* four now: the coach's comparison is a clip on the lesson like any other */
      check("(m2) their own picker, titled Compare and no name, lists the other four clips, the coach's comparison among them", /^Compare\b/.test(tx.trim()) && !/Compare · /.test(tx) && (await rows.count()) === 4 && /Short game.*Clip 2/.test(tx), tx.slice(0, 120) + " · " + String(await rows.count()));
      await rows.first().click(); await page.waitForTimeout(600);
      const ready = await untilReady(page);
      const s = await state(page);
      check("(m3) the pair is up for the player, with no Save", ready && !!s.a && !!s.b && (await page.getByRole("button", { name: "Save" }).count()) === 0 && (await page.getByRole("button", { name: "Swap" }).count()) === 1, JSON.stringify(s));
      /* the same controls as the coach's: a clip by itself, both together, either side changed */
      await scrubTo(page, "compare-a-scrub", 0.4); await page.waitForTimeout(300);
      await tap(page, T("compare-both"), 600);
      await tap(page, T("compare-both"), 300);
      const s2 = await state(page);
      check("(m4) the player lines a clip up by itself and plays both with the gap kept", s2.a.paused && s2.b.paused && s2.b.t > 0.05 && near(s2.a.t - s2.b.t, 0.4, 0.2), JSON.stringify(s2));
      check("(m5) the player changes either side too", (await page.locator(T("compare-a-change")).count()) === 1 && (await page.locator(T("compare-b-change")).count()) === 1);
      await shot("06-player-stages");
      await ctx.close();
    }

    /* ---------- a parent, on a child's lesson ---------- */
    {
      const { ctx, page, text } = await boot("parent");
      await tap(page, '[aria-label="Lessons"]', 900);
      await tap(page, '[data-tour="feed-open"]', 1200);
      const has = (await page.locator('[data-tour="lesson-compare"]').count()) === 1;
      check("(n) a parent has Compare on the child's lesson", has, (await text()).slice(0, 160));
      if (has) {
        await tap(page, '[data-tour="lesson-compare"]', 900);
        await page.waitForSelector("[data-compare-row]", { timeout: 10000 }).catch(() => {});
        const tx = await text();
        check("(n2) the title names the child, and the picker lists her other clip only", /Compare · Saoirse/.test(tx) && (await page.locator("[data-compare-row]").count()) === 1, tx.slice(0, 100));
      }
      await ctx.close();
    }

    /* ---------- nothing to compare against ---------- */
    {
      const { ctx, page, text } = await boot("fresh");
      await tap(page, '[data-tour="feed-open"]', 1200);
      check("(o) a player with one clip and no other lesson is not offered Compare", (await page.locator('[data-tour="lesson-compare"]').count()) === 0 && /Full swing/.test(await text()), (await text()).slice(0, 160));
      await ctx.close();
    }

    check("(p) no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
