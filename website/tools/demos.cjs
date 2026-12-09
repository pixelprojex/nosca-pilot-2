#!/usr/bin/env node
/* THE FEATURES PAGE'S FILMS AND ITS FURTHER PHONES: the app itself in use, filmed from a mock build, one short silent
   loop a feature; and the stills of the functions that have a phone of their own there (fx-*.webp).

     node website/tools/demos.cjs [films|stills|name,name,...] [--dist <build>] [--port 5852] [--frames <dir>] [--out <dir>]

   films (demo-<name>.mp4 and demo-<name>-poster.webp):
     log      the coach logs a lesson: the plus, Log a lesson, a face, two areas, Log it, Logged, and back to the day
     diary    the coach's Diary: a day opened on the month, its request accepted, and back to today
     markup   Mark it up on a full swing: the spine's angle, the shaft plane, a ring round the hands, then Clear
   (the player's feed is the feed's own film, tools/feed-demo.cjs)
   stills (fx-<name>.webp, 780 x 1688, shot at 3x as shoot.cjs shoots, never over the island): import (the coach's
     WhatsApp import, its opening page) and book (a player's request) are the page's; drills, away, recurring, group,
     study, clip, downloads and practice are kept, to be asked for by name

   Each is filmed as feed-demo.cjs films the feed: a 390 x 844 phone, the app in the 790 under the status bar (lib.cjs,
   BAR), signed in through the repository's mocked Supabase on fixtures/db.cjs's people, every frame the compositor
   paints taken through the DevTools screencast with its time, while real touch taps (and the pen's strokes) play the
   app at a person's pace. Each film ends where it began, so it loops. The bar above the app is the app's own top row
   carried up (ffmpeg's fillborders, smear): white on a white screen, the scrim's grey while a sheet is up, so the
   website's status bar stands over the app's own ground and never over a band of another colour.
   Writes website/assets/demo-<name>.mp4 (H.264, 780 x 1688, 60 fps, CRF 20, faststart, no audio) and demo-<name>-poster.webp
   (the first frame, from the screencast's own picture). Needs Playwright (PLAYWRIGHT_MODULE, else the global one)
   and ffmpeg. */
const path = require("path"), fs = require("fs"), os = require("os");
const { execFileSync } = require("child_process");
if (!process.env.PLAYWRIGHT_MODULE) { try { process.env.PLAYWRIGHT_MODULE = path.join(execFileSync("npm", ["root", "-g"]).toString().trim(), "playwright"); } catch (e) { /* the default */ } }
const L = require("./lib.cjs");
const { M, D } = L;

const ROOT = path.resolve(__dirname, "../..");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i > -1 && argv[i + 1] ? argv[i + 1] : d; };
const FILM_NAMES = ["log", "diary", "markup"];
/* the stills Features shows (`stills`); the rest are kept, to be asked for by name */
const STILL_NAMES = ["import", "book"], MORE_STILLS = ["drills", "away", "recurring", "group", "study", "clip", "downloads", "practice"];
const ask = argv[0] && !argv[0].startsWith("--") ? argv[0] : "films,stills";
const WANT = ask.split(",").flatMap((n) => n === "films" ? FILM_NAMES : n === "stills" ? STILL_NAMES : [n]).filter((n) => FILM_NAMES.includes(n) || STILL_NAMES.includes(n) || MORE_STILLS.includes(n));
const PORT = +opt("port", "5852"), OUT = path.resolve(opt("out", path.join(ROOT, "website", "assets")));
const FRAMES = path.resolve(opt("frames", path.join(os.tmpdir(), "nosca-demos")));
/* Mark it up on the full swing, down the line at address (fixtures/swing.webm, portrait, so it fills the stage): the
   spine's angle from the hip along the back, the shaft plane along the shaft through the hands and on up, a ring round
   the hands. Fractions of the video's own frame; a circle is drawn from its centre; ink 0 the gold, 1 the red, 2 the white */
const MARKUP = [
  { tool: "Angle", ink: 2, from: [0.10, 0.135], to: [0.40, 0.006] },
  { tool: "Line", ink: 0, from: [0.985, 0.60], to: [0.17, 0.07] },
  { tool: "Circle", ink: 1, from: [0.535, 0.305], to: [0.61, 0.355] },
];
const W = 390, H = 844 - L.BAR, SCALE = 2;
/* SLOWED TEN TIMES, THEN PLAYED AT ITS OWN PACE. A take is the page's own pictures at 2x (Page.captureScreenshot,
   one after another as fast as the machine gives them; the DevTools screencast hands back 1x pictures under device
   emulation, and a busy machine paints 25 to 60 a second; a 2x picture takes 50 to 80 ms). So the take is played a tenth as fast — the page's CSS
   animations and transitions (Animation.setPlaybackRate), its timers, its animation frames and its clock (WARP,
   below), and the hand's every stroke and pause — and the pictures are laid back at their own pace (their times times
   RATE): every frame of the sixty a second is a picture of its own while anything moves. */
const RATE = 1 / 10, SLOW = 1 / RATE;
/* the page's time, made to run at a rate set from outside (window.__setRate): setTimeout, setInterval,
   requestAnimationFrame's time and performance.now. Date is the fixed clock the harness pins. Rate 1 until the take. */
const WARP = () => {
  const pn = performance.now.bind(performance), st = window.setTimeout.bind(window), si = window.setInterval.bind(window), raf = window.requestAnimationFrame.bind(window);
  let rate = 1, vBase = pn(), rBase = vBase;
  const v = (t) => vBase + (t - rBase) * rate;
  window.__setRate = (r) => { const now = pn(); vBase = v(now); rBase = now; rate = r; };
  performance.now = () => v(pn());
  window.setTimeout = (fn, ms, ...a) => st(fn, (+ms || 0) / rate, ...a);
  window.setInterval = (fn, ms, ...a) => si(fn, (+ms || 0) / rate, ...a);
  window.requestAnimationFrame = (cb) => raf((ts) => cb(v(ts)));
};

async function phone(browser, db, role, scale = SCALE) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "en-IE", timezoneId: "Europe/Dublin" });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, bottom: 34, left: 0, right: 0 } });
  await page.clock.setFixedTime(new Date(D.FIXED));
  await page.addInitScript(WARP);
  await page.addInitScript(L.TOUCH);
  L.realMedia(db, "golf");   /* the coach's real clips (fixtures/): the putt under Mark it up, never the suite's drawn ball */
  await M.attach(page, db);
  await L.serveReal(page);
  const u = Object.values(db.users).find((x) => x.id === D.IDS[role]);
  await M.injectSession(page, M.session(u, db));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "networkidle" });
  await M.settle(page, { carryOn: true });
  await page.waitForTimeout(900);
  return { ctx, page, cdp, errors };
}

/* the hand: a touch where the control stands on the screen now, held for a beat so the key sinks as it does under a
   finger; a stroke of the pen; a thumb's flick */
function hand(page, cdp) {
  const hold = (s) => page.waitForTimeout(s * 1000 * SLOW);
  const tap = async (loc, label, { wait } = {}) => {
    const el = typeof loc === "string" ? page.locator(loc).first() : loc.first();
    await el.waitFor({ state: "visible", timeout: 30000 });
    const b = await el.boundingBox();
    if (!b || b.y < 0 || b.y + b.height > H) throw new Error(`${label}: not on the screen (${b ? Math.round(b.y) : "none"})`);
    const pt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }];
    /* the finger lands on the control itself, never on what lies over it (the tab bar over a row at the foot) */
    if (!(await el.evaluate((node, [x, y]) => { const hit = document.elementFromPoint(x, y); return !!hit && (node === hit || node.contains(hit)); }, [pt[0].x, pt[0].y])))
      throw new Error(`${label}: something lies over it at ${Math.round(pt[0].x)}, ${Math.round(pt[0].y)}`);
    /* the finger comes down where the control is, a breath before the press, so the eye is there first */
    await page.evaluate(([x, y]) => window.__touch && window.__touch.down(x, y), [pt[0].x, pt[0].y]);
    await page.waitForTimeout(170 * SLOW);
    /* held a beat of the page's time, never as long as the browser's own long press in real time */
    await page.evaluate(() => window.__touch && window.__touch.press(true));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt }); await page.waitForTimeout(Math.min(95 * SLOW, 320));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.evaluate(() => window.__touch && window.__touch.press(false));
    /* and lifts away after the key has come back up */
    await page.waitForTimeout(120 * SLOW);
    await page.evaluate(() => window.__touch && window.__touch.up());
    if (wait) await page.locator(wait).first().waitFor({ state: "visible", timeout: 30000 }).catch(() => { throw new Error(`${label}: ${wait} did not come`); });
    console.log(`  tap ${label}`);
  };
  const flick = async (dy, { x = W * 0.5, y = H * 0.62, ms = 520 } = {}) => {
    const n = 32, ease = (k) => 0.5 * k + 0.5 * k * k;   /* a step every film frame or less, so the page moves on every one */
    await page.evaluate(([a, b]) => window.__touch && window.__touch.down(a, b), [x, y]); await page.waitForTimeout(140 * SLOW);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= n; i++) {
      const yy = y + dy * ease(i / n);
      await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: yy }] });
      await page.evaluate(([a, b]) => window.__touch && window.__touch.move(a, b), [x, yy]);
      await page.waitForTimeout(ms * SLOW / n);
    }
    await page.waitForTimeout(60 * SLOW);   /* a slow drag that comes to rest, not a fling */
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.evaluate(() => window.__touch && window.__touch.up());
  };
  return { hold, tap, flick };
}

/* the take: the page's pictures at 2x, one after another, each with the moment it was taken (the middle of its capture) */
async function roll(cdp, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const frames = []; let on = true;
  const loop = (async () => {
    while (on) {
      const a = Date.now() / 1000;
      const r = await cdp.send("Page.captureScreenshot", { format: "jpeg", quality: 92, optimizeForSpeed: true, clip: { x: 0, y: 0, width: W, height: H, scale: SCALE } }).catch(() => null);
      const b = Date.now() / 1000;
      if (!r) continue;
      const file = path.join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
      fs.writeFileSync(file, Buffer.from(r.data, "base64"));
      frames.push({ file, t: (a + b) / 2, got: b });
    }
  })();
  return { frames, stop: async () => { on = false; await loop; } };
}

function encode(name, frames, until) {
  if (frames.length < 40) throw new Error(`${name}: only ${frames.length} frames were painted`);
  const dir = path.dirname(frames[0].file), seq = path.join(dir, "out");
  /* SIXTY A SECOND, EACH ONE A PICTURE. Output frame k (k / 60 s into the film) is the picture taken nearest that
     moment of the film (a picture's moment is its time since the first, times RATE); the last
     is held to the film's own end (the moment the hand stopped). They go to ffmpeg as a numbered sequence at exactly
     60: the concat demuxer, which this used before, sets each picture's time on the image reader's 1/25 s clock, and
     every film came out as 25 pictures a second inside 60 — a new one, then one or two repeats. */
  const t0 = frames[0].t, end = until || frames[frames.length - 1].t + 0.05, n = Math.max(2, Math.round((end - t0) * RATE * 60));
  fs.rmSync(seq, { recursive: true, force: true }); fs.mkdirSync(seq);
  for (let k = 0, j = 0; k < n; k++) {
    /* the picture nearest that moment */
    while (j + 1 < frames.length && Math.abs((frames[j + 1].t - t0) * RATE - k / 60) <= Math.abs((frames[j].t - t0) * RATE - k / 60)) j++;
    fs.symlinkSync(frames[j].file, path.join(seq, `o${String(k).padStart(5, "0")}.jpg`));
  }
  fs.writeFileSync(path.join(dir, "frames.json"), JSON.stringify(frames.map((f) => [path.basename(f.file), +((f.t - t0) * RATE).toFixed(4)])));
  const bar = Math.round(L.BAR * SCALE);
  const size = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", frames[0].file]).toString().trim();
  if (size !== `${W * SCALE},${H * SCALE}`) throw new Error(`${name}: the take's pictures are ${size}, not ${W * SCALE} x ${H * SCALE}`);
  /* at the size it was filmed, 780 x 1688 (the phone's whole screen at 2x): a phone shows it 723 device pixels across,
     so nothing is ever enlarged and the app's words stay as sharp as the HTML clock over them */
  const vf = `pad=iw:ih+${bar}:0:${bar}:color=0xFFFFFF,fillborders=top=${bar}:mode=smear,scale=${W * SCALE}:${844 * SCALE}:flags=lanczos,setsar=1`;
  const mp4 = path.join(OUT, `demo-${name}.mp4`), poster = path.join(OUT, `demo-${name}-poster.webp`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "60", "-i", path.join(seq, "o%05d.jpg"), "-vf", `${vf},format=yuv420p`, "-r", "60",
    "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-bf", "0", "-profile:v", "high", "-level", "4.0", "-g", "120", "-movflags", "+faststart", mp4], { stdio: "inherit" });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", frames[0].file, "-vf", vf, "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", poster], { stdio: "inherit" });
  const secs = ((end - frames[0].t) * RATE).toFixed(1);
  console.log(`${name}: ${frames.length} frames over ${secs} s -> ${path.relative(ROOT, mp4)} (${(fs.statSync(mp4).size / 1048576).toFixed(2)} MB), poster ${Math.round(fs.statSync(poster).size / 1024)} KB`);
}

/* ---------- the three films ---------- */
const FILMS = {
  /* the plus, Log a lesson, the face on now, two areas, Log it, Logged; a tap on the burst puts the day back */
  log: { role: "coach", db: () => D.buildDb("golf"), play: async (page, h) => {
    /* a person's pace (9 December): a look at each screen before the finger moves, a longer one on what it brought */
    await h.hold(1.1);
    await h.tap('[data-tour="quick"]', "the plus", { wait: '[data-tour="quick-log"]' }); await h.hold(1.3);
    await h.tap('[data-tour="quick-log"]', "Log a lesson", { wait: '[data-tour="wiz-who"]' }); await h.hold(1.5);
    await h.tap(page.locator('[data-tour="wiz-who"]').first(), "Cian", { wait: "text=Log it" }); await h.hold(1.45);
    await h.tap(page.locator("button", { hasText: /^\s*Chipping\s*$/ }), "Chipping"); await h.hold(0.95);
    await h.tap(page.locator("button", { hasText: /^\s*Putting\s*$/ }), "Putting"); await h.hold(1.25);
    await h.tap(page.locator("button", { hasText: /^\s*Log it\s*$/ }), "Log it", { wait: "text=Logged" }); await h.hold(2.6);
    await h.tap(page.locator("text=Logged"), "the burst, away"); await h.hold(1.1);
  } },
  /* the Diary's month: Monday the 30th opened, Ciara's request accepted, and today again */
  diary: { role: "coach", db: () => D.buildDb("golf"), prep: async (page) => {
    await page.locator('[aria-label="Diary"]').first().dispatchEvent("click"); await page.waitForTimeout(1300);
    await page.locator('[data-tour="cal-view"] button', { hasText: "Calendar" }).first().dispatchEvent("click"); await page.waitForTimeout(1300);
    await L.scrollTo(page, 0); await page.waitForTimeout(600);
  }, play: async (page, h) => {
    const day = (d) => page.locator(`[data-tour="cal-month"] button[data-day="${d}"]`);
    await h.hold(1.1);
    await h.tap(day(30), "Mon 30", { wait: '[data-tour="cal-accept"]' }); await h.hold(1.4);
    /* the day's column brought up under the month, as a thumb does, until the request stands clear of the tab bar
       (a slow thumb loses its first few points to the browser's slop, so it goes again for what is left) */
    const scroller = () => page.evaluate(() => { const s = [...document.querySelectorAll('[data-scroll="screen"]')].pop(); return s ? s.scrollTop : 0; });
    const top0 = await scroller();
    for (let i = 0; i < 3; i++) {
      const b = await page.locator('[data-tour="cal-accept"]').first().boundingBox();
      const need = b ? b.y + b.height - (H - 130) : 0;
      if (need <= 4) break;
      await h.flick(-(need + 14), { y: H * 0.7 }); await h.hold(i ? 0.5 : 1.2);
    }
    await h.tap('[data-tour="cal-accept"]', "Accept"); await h.hold(2.2);
    /* and down again to the month, today tapped */
    for (let i = 0; i < 3; i++) {
      const back = (await scroller()) - top0;
      if (back <= 4) break;
      await h.flick(back + 24, { y: H * 0.3 }); await h.hold(i ? 0.45 : 0.9);
    }
    await h.tap(day(26), "today"); await h.hold(1.3);
  } },
  /* Mark it up on the swing: the spine's angle, the shaft plane, a ring round the hands, each drawn at a hand's pace; Clear, and it starts again */
  markup: { role: "coach", db: () => {
    /* Cian's newest lesson is a full swing, so its clip is the swing (lib.cjs, realFiles) */
    const db = D.buildDb("golf");
    db.lessons.filter((l) => l.player_id === D.IDS.cian).sort((a, b) => b.lesson_date.localeCompare(a.lesson_date))[0].focus = "Full swing";
    return db;
  }, prep: async (page) => {
    await page.locator('[aria-label="Roster"]').first().dispatchEvent("click"); await page.waitForTimeout(1300);
    await page.locator("[data-person-row]", { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(1300);
    await page.locator("button", { hasText: "Full swing" }).first().click(); await page.waitForTimeout(1500);
    await page.locator('[data-tour="lesson-markup"]').first().dispatchEvent("click"); await page.waitForTimeout(1300);
    await page.waitForFunction(() => { const c = document.querySelector('[data-tour="markup-stage"] canvas'); return !!c && c.width > 2; }, null, { timeout: 10000 });
    /* the tools as the film leaves them (the ring, in red), so its last picture is its first and the loop does not jump */
    const last = MARKUP[MARKUP.length - 1];
    await page.locator(`[aria-label="${last.tool}"]`).first().dispatchEvent("click"); await page.waitForTimeout(200);
    await page.locator('[aria-label="Colour"]').nth(last.ink).dispatchEvent("click"); await page.waitForTimeout(1000);
  }, play: async (page, h) => {
    const box = await page.locator('[data-tour="markup-stage"] canvas').boundingBox();
    const at = ([x, y]) => [box.x + box.width * x, box.y + box.height * y];
    await h.hold(1.0);
    let ink = null;
    for (const s of MARKUP) {
      await h.tap(`[aria-label="${s.tool}"]`, s.tool); await h.hold(0.6);
      /* the ink only when it changes: a hand does not pick the colour it already holds */
      if (s.ink !== ink) { await h.tap(page.locator('[aria-label="Colour"]').nth(s.ink), "ink " + s.ink); await h.hold(0.55); ink = s.ink; }
      /* a stroke of three quarters of a second, eased at both ends as a hand draws, with a point every frame, so the
         line grows on every one of the film's frames — and the finger on it the whole way */
      const pts = s.pts || Array.from({ length: 45 }, (_, i) => { const k = i / 44, e = k * k * (3 - 2 * k); return [s.from[0] + (s.to[0] - s.from[0]) * e, s.from[1] + (s.to[1] - s.from[1]) * e]; });
      const [x0, y0] = at(pts[0]);
      await page.evaluate(([x, y]) => window.__touch && window.__touch.down(x, y), [x0, y0]); await page.waitForTimeout(160 * SLOW);
      await page.mouse.move(x0, y0); await page.mouse.down();
      for (const p of pts.slice(1)) { const [x, y] = at(p); await page.mouse.move(x, y); await page.evaluate(([a, b]) => window.__touch && window.__touch.move(a, b), [x, y]); await page.waitForTimeout(16.5 * SLOW); }
      await page.mouse.up(); await page.waitForTimeout(90 * SLOW); await page.evaluate(() => window.__touch && window.__touch.up());
      await h.hold(0.85);
    }
    await h.hold(1.8);
    await h.tap('[aria-label="Clear"]', "Clear"); await h.hold(1.0);
  } },
};

/* ---------- the further phones: one still a function, shot at 3x under the bar as shoot.cjs shoots ----------
   Each opens a fresh phone, goes where a person would, and is taken only while no control of the app comes near the
   island (lib.cjs, islandClashes). `dark` stills (a clip) are saved at the higher quality their gradients need. */
const I = D.IDS;
const tapEl = async (page, loc, ms = 1200) => { await (typeof loc === "string" ? page.locator(loc).first() : loc.first()).dispatchEvent("click"); await page.waitForTimeout(ms); };
const toPlayer = async (page, name = "Cian Murphy") => {
  await tapEl(page, '[aria-label="Roster"]', 1300);
  await page.locator("[data-person-row]", { hasText: name }).first().click(); await page.waitForTimeout(1300);
};
/* Cian's newest lesson made a full swing, so its clip is the swing, portrait, filling the stage */
const swingDb = () => { const db = D.buildDb("golf"); db.lessons.filter((l) => l.player_id === I.cian).sort((a, b) => b.lesson_date.localeCompare(a.lesson_date))[0].focus = "Full swing"; return db; };
const STILLS = {
  /* Set drills from Cian's file, two ticked (the By row opens on his next lesson) */
  drills: { role: "coach", go: async (page) => {
    await toPlayer(page);
    await tapEl(page, page.locator('[data-tour="player-actions"] button', { hasText: "Drills" }), 1500);
    for (const d of ["Gate drill", "Clock drill"]) { await page.getByText(d, { exact: true }).first().click(); await page.waitForTimeout(450); }
  } },
  /* Settings › Coaching › Away, two spans ahead */
  away: { role: "coach", db: () => { const db = D.buildDb("golf"); db.prefs[I.coach].availability.away = [{ from: D.dayFrom(25), to: D.dayFrom(31) }, { from: D.dayFrom(52), to: D.dayFrom(55) }]; return db; },
    go: async (page) => { await tapEl(page, '[data-tour="profile-pill"]', 1100); await tapEl(page, page.locator("button", { hasText: /^\s*Coaching/ }), 1100); await tapEl(page, '[data-tour="settings-away"]', 1500); } },
  /* the Diary's Recurring lessons, four running */
  recurring: { role: "coach", db: () => {
    const db = D.buildDb("golf");
    M.addRecurring(db, { coachId: I.coach, playerId: I.cian, weekday: 4, time: "11:00 am", cadence: "weekly" });
    M.addRecurring(db, { coachId: I.coach, playerId: I.aoife, weekday: 2, time: "2:00 pm", cadence: "fortnightly" });
    M.addRecurring(db, { coachId: I.coach, playerId: I.saoirse, weekday: 1, time: "4:00 pm", cadence: "weekly" });
    M.addRecurring(db, { coachId: I.coach, groupName: "Thursday clinic", weekday: 4, time: "5:00 pm", cadence: "weekly" });
    return db;
  }, go: async (page) => { await tapEl(page, '[aria-label="Diary"]', 1500); await tapEl(page, page.locator("button", { hasText: /^\s*Recurring lessons/ }).last(), 1500); } },
  /* the clinic's page, two of its sessions logged with their clips */
  group: { role: "coach", db: () => {
    const db = D.buildDb("golf");
    [[-7, "Short game"], [-14, "Putting"]].forEach(([n, focus]) => {
      const l = M.addLesson(db, { coachId: I.coach, groupName: "Thursday clinic", date: D.dayFrom(n), focus, notes: `${focus}. Good session.`, unread: false });
      [I.meabh, I.oisin, I.tadhg, I.ciara].forEach((p) => M.addAttendee(db, { lessonId: l.id, playerId: p }));
      M.addMedia(db, { lessonId: l.id, kind: "video", path: `${I.coach}/${l.id}/clip-1.mp4`, createdAt: `${D.dayFrom(n)}T18:00:00Z` });
    });
    return db;
  }, go: async (page) => {
    await tapEl(page, '[aria-label="Roster"]', 1300);
    await tapEl(page, page.locator("button", { hasText: /^\s*Groups\s*$/ }), 900);
    await page.locator("[data-person-row]", { hasText: "Thursday clinic" }).first().click(); await page.waitForTimeout(1500);
  } },
  /* Study on the swing: a span marked for the loop, slowed to a half */
  study: { role: "coach", dark: true, db: swingDb, go: async (page) => {
    await toPlayer(page);
    await page.locator("button", { hasText: "Full swing" }).first().click(); await page.waitForTimeout(1500);
    await tapEl(page, '[data-tour="lesson-study"]', 1600);
    await page.waitForFunction(() => { const v = document.querySelector('[data-tour="study-stage"] video'); return !!v && v.readyState >= 2; }, null, { timeout: 10000 }).catch(() => {});
    const f = page.locator('button[aria-label^="On a frame"]');
    const step = async (n) => { for (let i = 0; i < n; i++) { if (await f.count()) { await f.first().click().catch(() => {}); await page.waitForTimeout(70); } } };
    await step(40); await tapEl(page, '[data-tour="study-loop"]', 500); await step(24); await tapEl(page, '[data-tour="study-loop"]', 500);
    await tapEl(page, '[data-tour="study-rate"]', 900);
  } },
  /* the WhatsApp import's opening page (Settings › Coaching › Import) */
  import: { role: "coach", db: () => { const db = D.buildDb("golf"); db.importReady = true; return db; },
    go: async (page) => { await tapEl(page, '[data-tour="profile-pill"]', 1100); await tapEl(page, page.locator("button", { hasText: /^\s*Coaching/ }), 1100); await tapEl(page, '[data-tour="settings-import"]', 1600); } },
  /* a player asking for a lesson in the coach's free hours, with a note */
  book: { role: "cian", go: async (page) => {
    await tapEl(page, '[aria-label="Diary"]', 1500);
    await tapEl(page, '[data-tour="agenda-book"]', 1300);
    const note = page.locator('[data-tour="ask-note"] textarea, [data-tour="ask-note"] input').first();
    if (await note.count()) { await note.fill("Bunker play before the medal"); await page.evaluate(() => document.activeElement && document.activeElement.blur()); }
  } },
  /* a practice filmed for the coach, and her answer in words, in their thread */
  clip: { role: "cian", dark: true, db: () => {
    const db = D.buildDb("golf"), day = D.dayFrom(-2);
    const l = M.addLesson(db, { coachId: I.coach, playerId: I.cian, date: day, focus: "Chipping", notes: "Is the wrist right on this one?", sentBy: I.cian, createdAt: `${day}T18:05:00Z`, unread: false });
    M.addMedia(db, { lessonId: l.id, kind: "video", path: `${I.cian}/${l.id}/chip-1.mp4`, createdAt: `${day}T18:05:00Z` });
    M.addMessage(db, { coachId: I.coach, playerId: I.cian, senderId: I.cian, body: "Sent a clip", lessonId: l.id, createdAt: `${day}T18:06:00Z`, readAt: `${day}T18:30:00Z` });
    M.addMessage(db, { coachId: I.coach, playerId: I.cian, senderId: I.coach, body: "Wrists quiet, that's it. Let the shoulders rock it and keep the follow-through short.", lessonId: l.id, createdAt: `${day}T19:12:00Z`, readAt: `${day}T19:20:00Z` });
    db.messages = db.messages.filter((m) => !(m.player_id === I.cian && m.created_at > `${day}T19:13:00Z`));
    return db;
  }, go: async (page) => {
    await tapEl(page, '[aria-label="Chat"]', 1300);
    const row = page.locator("[data-person-row]").first(); if (await row.count()) { await row.click(); await page.waitForTimeout(1500); }
    await page.waitForFunction(() => [...document.querySelectorAll('[data-tour="thread-clip-card"] img')].every((i) => i.complete), null, { timeout: 8000 }).catch(() => {});
  } },
  /* two lessons brought onto the phone, then Saved's Downloads */
  downloads: { role: "cian", go: async (page) => {
    await page.locator("button", { hasText: /^\s*List\s*$/ }).first().dispatchEvent("click").catch(() => {}); await page.waitForTimeout(1200);
    const discs = page.locator('[aria-label^="Download"]');
    for (let i = 0; i < Math.min(2, await discs.count()); i++) { await discs.nth(i).dispatchEvent("click"); await page.waitForTimeout(2500); }
    await tapEl(page, '[data-tour="saved"]', 1500);
    await tapEl(page, page.locator('[data-tour="saved-kind"] button', { hasText: "Downloads" }), 1500);
  } },
  /* a practice logged in words, two areas worked on */
  practice: { role: "cian", go: async (page) => {
    await tapEl(page, '[aria-label="Drills"]', 1300);
    await tapEl(page, '[data-tour="drills-log-practice"]', 1400);
    for (const w of ["Putting", "Chipping"]) await tapEl(page, page.locator("button", { hasText: new RegExp(`^\\s*${w}\\s*$`) }), 450);
    const note = page.locator("textarea").last();
    if (await note.count()) { await note.fill("Twenty minutes on the gate drill, then chips to the towel"); await page.evaluate(() => document.activeElement && document.activeElement.blur()); }
  } },
};
/* the shot (1170 x 2370) -> fx-<name>.webp, 780 x 1688: the bar laid above it as the app's own top row carried up */
const WEBP = `
import sys
from PIL import Image
src, out, q = sys.argv[1], sys.argv[2], int(sys.argv[3])
im = Image.open(src).convert("RGB"); bar = 54 * 3
if im.size != (1170, 2532 - bar): raise SystemExit(f"{src} is {im.size}, not 1170 x {2532 - bar}")
whole = Image.new("RGB", (1170, 2532), (255, 255, 255)); whole.paste(im, (0, bar))
whole.paste(im.crop((0, 0, 1170, 1)).resize((1170, bar)), (0, 0))
whole.resize((780, 1688), Image.LANCZOS).save(out, "WEBP", quality=q, method=6)
`;
async function still(browser, name) {
  const st = STILLS[name];
  const { ctx, page, errors } = await phone(browser, (st.db || (() => D.buildDb("golf")))(), st.role, 3);
  try {
    await st.go(page);
    await page.waitForTimeout(800);
    const clash = await L.islandClashes(page);
    if (clash.length) throw new Error(`under the island: ${clash.join(", ")}`);
    const png = path.join(FRAMES, `fx-${name}.png`), webp = path.join(OUT, `fx-${name}.webp`);
    fs.mkdirSync(FRAMES, { recursive: true });
    await page.screenshot({ path: png });
    /* the same as WEBP above with ffmpeg alone (no Pillow needed): the bar is the app's own top row carried up */
    const size = execFileSync("ffprobe", ["-v", "error", "-show_entries", "stream=width,height", "-of", "csv=p=0", png]).toString().trim();
    if (size !== `1170,${2532 - 54 * 3}`) throw new Error(`${png} is ${size}, not 1170 x ${2532 - 54 * 3}`);
    execFileSync("ffmpeg", ["-v", "error", "-y", "-i", png, "-vf", `format=rgb24,pad=1170:2532:0:${54 * 3}:color=0xFFFFFF,fillborders=top=${54 * 3}:mode=smear,scale=780:1688:flags=lanczos,setsar=1`,
      "-frames:v", "1", "-c:v", "libwebp", "-quality", st.dark ? "94" : "86", "-compression_level", "6", "-preset", "picture", webp], { stdio: "inherit" });
    console.log(`${name}: ${path.relative(ROOT, webp)} (${Math.round(fs.statSync(webp).size / 1024)} KB)`);
  } finally {
    const e = L.noise(errors); if (e.length) console.warn(`  page errors: ${e.slice(0, 3).join(" | ")}`);
    await ctx.close();
  }
}

(async () => {
  let dist = opt("dist");
  if (!dist) {
    dist = path.join(os.tmpdir(), "nosca-site-mock");
    fs.rmSync(dist, { recursive: true, force: true });
    console.log(`building the app against the mock into ${dist}`);
    execFileSync("npx", ["vite", "build", "--outDir", dist], { cwd: ROOT, stdio: "inherit", env: { ...process.env, VITE_SUPABASE_URL: "https://mock.supabase.co", VITE_SUPABASE_ANON_KEY: "mock", VITE_SUPPORT_EMAIL: "help@nosca.ie" } });
  }
  const server = await L.serve(path.resolve(dist), PORT);
  const browser = await L.launch();
  fs.mkdirSync(OUT, { recursive: true });
  let failed = 0;
  for (const name of WANT) {
    console.log(`── ${name}`);
    if (STILLS[name]) { try { await still(browser, name); } catch (e) { failed++; console.error(`${name} FAILED: ${e.message}`); } continue; }
    const f = FILMS[name];
    const { ctx, page, cdp, errors } = await phone(browser, f.db(), f.role);
    try {
      if (f.prep) await f.prep(page);
      /* the caret blinks on the browser's own clock, which no rate slows: in a take played a tenth as fast it would
         flicker ten times too fast, so a field's caret is not drawn while the film is taken */
      await page.addStyleTag({ content: "*{caret-color:transparent!important}" });
      await page.evaluate((r) => window.__setRate(r), RATE);
      await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: RATE });
      const r = await roll(cdp, path.join(FRAMES, name));
      await page.waitForTimeout(120 * SLOW);
      await f.play(page, hand(page, cdp));
      /* the film runs to the moment the hand stopped */
      const until = Date.now() / 1000;
      await r.stop();
      encode(name, r.frames, until);
    } catch (e) { failed++; console.error(`${name} FAILED: ${e.message}`); await page.screenshot({ path: path.join(FRAMES, `${name}-failed.png`) }).catch(() => {}); }
    const e = L.noise(errors); if (e.length) console.warn(`  page errors: ${e.slice(0, 3).join(" | ")}`);
    await ctx.close();
  }
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
