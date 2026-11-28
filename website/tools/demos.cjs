#!/usr/bin/env node
/* THE FEATURES PAGE'S FILMS AND ITS FURTHER PHONES: the app itself in use, filmed from a mock build, one short silent
   loop a feature; and the stills of the functions that have a phone of their own there (fx-*.webp).

     node website/tools/demos.cjs [films|stills|name,name,...] [--dist <build>] [--port 5852] [--frames <dir>] [--out <dir>]

   films (demo-<name>.mp4 and demo-<name>-poster.webp):
     log      the coach logs a lesson: the plus, Log a lesson, a face, two areas, Log it, Logged, and back to the day
     diary    the coach's Diary: a day opened on the month, its request accepted, and back to today
     markup   Mark it up on a full swing: the spine's angle, the shaft plane, a ring round the hands, then Clear
   (the player's feed is the feed's own film, tools/feed-demo.cjs)
   stills (fx-<name>.webp, 780 x 1688, shot at 3x as shoot.cjs shoots, never over the island):
     drills, away, recurring, group, study, import (the coach's); book, clip, downloads, practice (the player's)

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
const STILL_NAMES = ["drills", "away", "recurring", "group", "study", "import", "book", "clip", "downloads", "practice"];
const ask = argv[0] && !argv[0].startsWith("--") ? argv[0] : "films,stills";
const WANT = ask.split(",").flatMap((n) => n === "films" ? FILM_NAMES : n === "stills" ? STILL_NAMES : [n]).filter((n) => FILM_NAMES.includes(n) || STILL_NAMES.includes(n));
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

async function phone(browser, db, role, scale = SCALE) {
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "en-IE", timezoneId: "Europe/Dublin" });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 0, bottom: 34, left: 0, right: 0 } });
  await page.clock.setFixedTime(new Date(D.FIXED));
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
  const hold = (s) => page.waitForTimeout(s * 1000);
  const tap = async (loc, label, { wait } = {}) => {
    const el = typeof loc === "string" ? page.locator(loc).first() : loc.first();
    await el.waitFor({ state: "visible", timeout: 8000 });
    const b = await el.boundingBox();
    if (!b || b.y < 0 || b.y + b.height > H) throw new Error(`${label}: not on the screen (${b ? Math.round(b.y) : "none"})`);
    const pt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }];
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt }); await page.waitForTimeout(95);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    if (wait) await page.locator(wait).first().waitFor({ state: "visible", timeout: 6000 }).catch(() => { throw new Error(`${label}: ${wait} did not come`); });
    console.log(`  tap ${label}`);
  };
  const flick = async (dy, { x = W * 0.5, y = H * 0.62, ms = 260 } = {}) => {
    const n = 14, ease = (k) => 0.5 * k + 0.5 * k * k;
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= n; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y + dy * ease(i / n) }] }); await page.waitForTimeout(ms / n); }
    await page.waitForTimeout(60);   /* a slow drag that comes to rest, not a fling */
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  return { hold, tap, flick };
}

/* every frame the compositor paints, with its time */
async function roll(cdp, dir) {
  fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(dir, { recursive: true });
  const frames = [];
  const on = (f) => {
    const file = path.join(dir, `f${String(frames.length).padStart(5, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp, got: Date.now() / 1000 });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  };
  cdp.on("Page.screencastFrame", on);
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 92, maxWidth: W * SCALE, maxHeight: H * SCALE, everyNthFrame: 1 });
  return { frames, stop: async () => { await cdp.send("Page.stopScreencast"); cdp.off("Page.screencastFrame", on); } };
}

function encode(name, frames, until) {
  if (frames.length < 40) throw new Error(`${name}: only ${frames.length} frames were painted`);
  const dir = path.dirname(frames[0].file), list = path.join(dir, "list.txt");
  /* each frame held until the next; the last held to the film's own end (the moment the hand stopped) */
  const end = until || frames[frames.length - 1].t + 0.05;
  fs.writeFileSync(list, frames.map((f, i) => `file '${f.file}'\nduration ${Math.max(0.001, ((frames[i + 1] ? frames[i + 1].t : end) - f.t)).toFixed(4)}`).join("\n") + `\nfile '${frames[frames.length - 1].file}'\n`);
  const bar = Math.round(L.BAR * SCALE);
  /* at the size it was filmed, 780 x 1688 (the phone's whole screen at 2x): a phone shows it 723 device pixels across,
     so nothing is ever enlarged and the app's words stay as sharp as the HTML clock over them */
  const vf = `pad=iw:ih+${bar}:0:${bar}:color=0xFFFFFF,fillborders=top=${bar}:mode=smear,scale=${W * SCALE}:${844 * SCALE}:flags=lanczos`;
  const mp4 = path.join(OUT, `demo-${name}.mp4`), poster = path.join(OUT, `demo-${name}-poster.webp`);
  execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "concat", "-safe", "0", "-i", list, "-vf", `fps=60,${vf},format=yuv420p`,
    "-an", "-c:v", "libx264", "-preset", "slow", "-crf", "20", "-profile:v", "high", "-level", "4.0", "-g", "120", "-movflags", "+faststart", mp4], { stdio: "inherit" });
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", frames[0].file, "-vf", vf, "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", poster], { stdio: "inherit" });
  const secs = (end - frames[0].t).toFixed(1);
  console.log(`${name}: ${frames.length} frames over ${secs} s -> ${path.relative(ROOT, mp4)} (${(fs.statSync(mp4).size / 1048576).toFixed(2)} MB), poster ${Math.round(fs.statSync(poster).size / 1024)} KB`);
}

/* ---------- the three films ---------- */
const FILMS = {
  /* the plus, Log a lesson, the face on now, two areas, Log it, Logged; a tap on the burst puts the day back */
  log: { role: "coach", db: () => D.buildDb("golf"), play: async (page, h) => {
    await h.hold(0.7);
    await h.tap('[data-tour="quick"]', "the plus", { wait: '[data-tour="quick-log"]' }); await h.hold(0.75);
    await h.tap('[data-tour="quick-log"]', "Log a lesson", { wait: '[data-tour="wiz-who"]' }); await h.hold(0.85);
    await h.tap(page.locator('[data-tour="wiz-who"]').first(), "Cian", { wait: "text=Log it" }); await h.hold(0.75);
    await h.tap(page.locator("button", { hasText: /^\s*Chipping\s*$/ }), "Chipping"); await h.hold(0.45);
    await h.tap(page.locator("button", { hasText: /^\s*Putting\s*$/ }), "Putting"); await h.hold(0.7);
    await h.tap(page.locator("button", { hasText: /^\s*Log it\s*$/ }), "Log it", { wait: "text=Logged" }); await h.hold(2.3);
    await h.tap(page.locator("text=Logged"), "the burst, away"); await h.hold(0.9);
  } },
  /* the Diary's month: Monday the 30th opened, Ciara's request accepted, and today again */
  diary: { role: "coach", db: () => D.buildDb("golf"), prep: async (page) => {
    await page.locator('[aria-label="Diary"]').first().dispatchEvent("click"); await page.waitForTimeout(1300);
    await page.locator('[data-tour="cal-view"] button', { hasText: "Calendar" }).first().dispatchEvent("click"); await page.waitForTimeout(1300);
    await L.scrollTo(page, 0); await page.waitForTimeout(600);
  }, play: async (page, h) => {
    const day = (d) => page.locator(`[data-tour="cal-month"] button[data-day="${d}"]`);
    await h.hold(0.7);
    await h.tap(day(30), "Mon 30", { wait: '[data-tour="cal-accept"]' }); await h.hold(0.8);
    /* the day's column brought up under the month, as a thumb does, until the request stands clear of the tab bar */
    const b = await page.locator('[data-tour="cal-accept"]').first().boundingBox();
    const need = b ? b.y + b.height - (H - 120) : 0;
    if (need > 0) { await h.flick(-need, { y: H * 0.7 }); await h.hold(0.75); }
    await h.tap('[data-tour="cal-accept"]', "Accept"); await h.hold(1.9);
    if (need > 0) { await h.flick(need + 40, { y: H * 0.3 }); await h.hold(0.6); }
    await h.tap(day(26), "today"); await h.hold(0.9);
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
    await page.waitForTimeout(1200);
  }, play: async (page, h) => {
    const box = await page.locator('[data-tour="markup-stage"] canvas').boundingBox();
    const at = ([x, y]) => [box.x + box.width * x, box.y + box.height * y];
    await h.hold(0.5);
    let ink = null;
    for (const s of MARKUP) {
      await h.tap(`[aria-label="${s.tool}"]`, s.tool); await h.hold(0.28);
      /* the ink only when it changes: a hand does not pick the colour it already holds */
      if (s.ink !== ink) { await h.tap(page.locator('[aria-label="Colour"]').nth(s.ink), "ink " + s.ink); await h.hold(0.3); ink = s.ink; }
      const pts = s.pts || Array.from({ length: 22 }, (_, i) => [s.from[0] + (s.to[0] - s.from[0]) * i / 21, s.from[1] + (s.to[1] - s.from[1]) * i / 21]);
      const [x0, y0] = at(pts[0]); await page.mouse.move(x0, y0); await page.mouse.down();
      for (const p of pts.slice(1)) { const [x, y] = at(p); await page.mouse.move(x, y, { steps: 2 }); await page.waitForTimeout(16); }
      await page.mouse.up(); await h.hold(0.45);
    }
    await h.hold(1.1);
    await h.tap('[aria-label="Clear"]', "Clear"); await h.hold(0.7);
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
    execFileSync("python3", ["-c", WEBP, png, webp, st.dark ? "94" : "86"], { stdio: "inherit" });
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
      const r = await roll(cdp, path.join(FRAMES, name));
      await page.waitForTimeout(120);
      await f.play(page, hand(page, cdp));
      /* the film runs to the moment the hand stopped, the last picture held until then (a still screen paints nothing) */
      const lastF = r.frames[r.frames.length - 1], until = lastF ? lastF.t + (Date.now() / 1000 - lastF.got) : 0;
      await r.stop();
      encode(name, r.frames, until);
    } catch (e) { failed++; console.error(`${name} FAILED: ${e.message}`); await page.screenshot({ path: path.join(FRAMES, `${name}-failed.png`) }).catch(() => {}); }
    const e = L.noise(errors); if (e.length) console.warn(`  page errors: ${e.slice(0, 3).join(" | ")}`);
    await ctx.close();
  }
  await browser.close(); server.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
