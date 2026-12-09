#!/usr/bin/env node
/* THE FEED, IN USE: a player going through their lessons on a phone, the website's centrepiece film. One command:

     node website/tools/feed-demo.cjs [--dist <build>] [--port 5851] [--sport golf] [--frames <dir>] [--out <dir>]
                                      [--quick] [--crf 23] [--preset slow]

   It builds the app against the mocked Supabase (unless --dist names a build: see lib.cjs), seeds Cian Murphy's six
   newest lessons with real coaching clips, a different one on every lesson (fixtures/: for golf an iron from the
   fairway, a pitch onto a green, a wood at the ball, a chip and a putt on one lesson, an iron seen from the turf, a
   pitch from behind; a forehand for tennis, a rider over a pole for equestrian), signs in as Cian on a 390 x 844 phone
   (the feed running under the status bar, as an installed app's does), and films the screen through the DevTools
   screencast while the app's own feed is used AS A PERSON USES IT, which is unevenly: the newest lesson watched and
   starred; the next watched, slowed to half speed for its swing and put back; a lesson flicked past in under a
   second; one watched and its second clip swiped to; another watched and starred; one more watched; then a tap on
   the Home tab, which takes the feed back to its top (the app's own way), where the film ends on the picture it began
   on, so it loops. Nothing is compared, no sheet opens, the sound stays off. It writes website/assets/feed-demo.mp4
   (H.264, 900 x 1948, sixty new pictures a second, about 28 s, at most 9 MB) and feed-demo-poster.webp, the film's
   own first frame. Run it again after the app changes: the website's "Shared with your player" plays whatever it makes.
   The session below is golf's (six lessons); the other sports have three and would want a session of their own.
   --quick is a rehearsal: the rests cut to a third, to see every tap land before a four-minute take.
   Needs Playwright (PLAYWRIGHT_MODULE, else the global one) and ffmpeg. */
const path = require("path"), fs = require("fs"), os = require("os");
const { execFileSync } = require("child_process");
if (!process.env.PLAYWRIGHT_MODULE) { try { process.env.PLAYWRIGHT_MODULE = path.join(execFileSync("npm", ["root", "-g"]).toString().trim(), "playwright"); } catch (e) { /* the default */ } }
const L = require("./lib.cjs");
const { M, D } = L;

const ROOT = path.resolve(__dirname, "../.."), FIX = path.join(__dirname, "fixtures");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i > -1 && argv[i + 1] ? argv[i + 1] : d; };
const SPORT = opt("sport", "golf"), PORT = +opt("port", "5851"), OUT = path.resolve(opt("out", path.join(ROOT, "website", "assets")));
const FRAMES = path.resolve(opt("frames", path.join(os.tmpdir(), "nosca-feed-demo")));
/* the phone's screen, 390 x 844; the app in the 790 under its status bar (lib.cjs, BAR), the bar laid above every
   frame blank in the app's own ground, where the website draws the visitor's own time over the film as HTML */
const QUICK = argv.includes("--quick");
const W = 390, H = 844, SCALE = +opt("scale", "1.5"), DPR = +opt("dpr", "2.4"), SLOW = +opt("slow", QUICK ? "2" : "8");   /* the take runs SLOW times slower and is sped up again, so every frame of the film is a real one */   /* the whole screen: the feed runs under the status bar, as an installed app's does */

/* each sport's newest lessons and what the coach filmed at them, newest first: [kind, fixture]. Golf's six carry a
   different clip each (no clip is seen twice in the film), and the fourth carries two, so a swipe across has
   somewhere to go */
const PLAN = {
  golf: [
    { focus: "Full swing", notes: "Tempo held all the way to the top. Feel the left side lead the way down.", files: [["video", "swing2"]] },
    { focus: "Chipping", notes: "Weight forward and let the loft do the work.", files: [["video", "pitch"]] },
    { focus: "Driving", notes: "Tee it a touch higher and sweep it away.", files: [["video", "tee"]] },
    { focus: "Short game · Putting", notes: "Land it on the towel and let it run. Pace first, then line.", files: [["video", "chip"], ["video", "putt"]] },
    { focus: "Pitching", notes: "One swing length per club inside 100 yards.", files: [["video", "iron"]] },
    { focus: "On course", notes: "Played nine. Pick the target, then commit to the club.", files: [["video", "approach"]] },
  ],
  tennis: [
    { focus: "Forehand", notes: "Earlier preparation and a full finish over the shoulder.", files: [["video", "forehand"], ["photo", "forehand"]] },
    { focus: "Forehand · Movement", notes: "Split step as the ball leaves their racket.", files: [["photo", "forehand"], ["video", "forehand"]] },
    { focus: "Rally", files: [["video", "forehand"]] },
  ],
  equestrian: [
    { focus: "Pole work", notes: "Rhythm held all the way down the line. Look up to the next pole.", files: [["video", "rider"], ["photo", "rider"]] },
    { focus: "Gridwork · Showjumping", notes: "Sit up through the turn and keep the leg on.", files: [["photo", "rider"], ["video", "rider"]] },
    { focus: "Flatwork", files: [["video", "rider"]] },
  ],
};
if (!PLAN[SPORT]) { console.error(`--sport ${Object.keys(PLAN).join("|")}`); process.exit(2); }

function seed() {
  const db = D.buildDb(SPORT);
  const mine = db.lessons.filter((l) => l.player_id === D.IDS.cian).sort((a, b) => b.lesson_date.localeCompare(a.lesson_date));
  const ids = new Set(mine.map((l) => l.id));
  db.media = db.media.filter((m) => !ids.has(m.lesson_id));
  PLAN[SPORT].forEach((p, i) => {
    const l = mine[i]; if (!l) return;
    l.focus = p.focus; if (p.notes) l.notes = p.notes;
    p.files.forEach(([kind, name], k) => M.addMedia(db, { lessonId: l.id, kind, path: `${D.IDS.coach}/${l.id}/${name}-${k + 1}.${kind === "video" ? "mp4" : "jpg"}`, createdAt: `${l.lesson_date}T11:${String(40 + k)}:00Z` }));
  });
  /* only what the film is about: the other lessons carry no file, and nothing on the bell */
  mine.slice(PLAN[SPORT].length).forEach((l) => { db.media = db.media.filter((m) => m.lesson_id !== l.id); });
  return db;
}

async function main() {
  let dist = opt("dist");
  if (!dist) {
    dist = path.join(os.tmpdir(), "nosca-site-mock");
    fs.rmSync(dist, { recursive: true, force: true });
    console.log(`building the app against the mock into ${dist}`);
    execFileSync("npx", ["vite", "build", "--outDir", dist], { cwd: ROOT, stdio: "inherit", env: { ...process.env, VITE_SUPABASE_URL: "https://mock.supabase.co", VITE_SUPABASE_ANON_KEY: "mock", VITE_SUPPORT_EMAIL: "help@nosca.ie" } });
  }
  const server = await L.serve(path.resolve(dist), PORT);
  /* the screencast paints at the browser's own scale, so the film is taken at the phone's: 2.4 a point, 936 x 2026 */
  const browser = await L.launch([`--force-device-scale-factor=${DPR}`]);
  const db = seed();
  const ctx = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: SCALE, isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "en-IE", timezoneId: "Europe/Dublin" });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: 59, bottom: 34, left: 0, right: 0 } });   /* a Dynamic Island iPhone's, as an installed app: the picture to the top, the header clear of the island */
  await page.clock.setFixedTime(new Date(D.FIXED));
  /* slowed: every clip plays at 1/SLOW of the rate the app asks for (the app reads back its own), and every CSS
     animation and transition runs at 1/SLOW */
  await page.addInitScript(L.TOUCH);
  await page.addInitScript((k) => {
    const d = Object.getOwnPropertyDescriptor(HTMLMediaElement.prototype, "playbackRate");
    Object.defineProperty(HTMLMediaElement.prototype, "playbackRate", { configurable: true, get() { return d.get.call(this) * k; }, set(v) { this.__slow = true; d.set.call(this, v / k); } });
    document.addEventListener("play", (e) => { const v = e.target; if (v instanceof HTMLMediaElement && !v.__slow) { v.__slow = true; d.set.call(v, d.get.call(v) / k); } }, true);
  }, SLOW);
  await M.attach(page, db);
  /* the coach's files: registered after the mock's own route, so it is asked first */
  await page.route(`${M.SB}/storage/v1/object/sign/**`, (route) => {
    const r = route.request(), m = new URL(r.url()).pathname.match(/\/([a-z0-9]+)-\d+\.(mp4|jpg)$/);
    if (r.method() !== "GET" || !m || !fs.existsSync(path.join(FIX, m[1] + (m[2] === "mp4" ? ".webm" : ".jpg")))) return route.fallback();
    const video = m[2] === "mp4";
    return route.fulfill({ status: 200, contentType: video ? "video/webm" : "image/jpeg", headers: { "access-control-allow-origin": "*", "accept-ranges": "bytes" }, body: fs.readFileSync(path.join(FIX, m[1] + (video ? ".webm" : ".jpg"))) });
  });
  const u = Object.values(db.users).find((x) => x.id === D.IDS.cian);
  await M.injectSession(page, M.session(u, db));
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: "networkidle" });
  await M.settle(page, { carryOn: true });
  await page.waitForSelector('[data-feed-card="0"] video, [data-feed-card="0"] img', { timeout: 20000 });
  await page.waitForTimeout(2600);
  /* the feed's header row is placed for a browser tab (26 + its top air); on the website's phone the status bar and the
     island stand over the top 59 points, so the row goes below them, as it would under an iPhone's top inset */
  await page.addStyleTag({ content: '[style*="top: 38px"][style*="z-index: 30"]{top:71px!important}[style*="top: 88px"][style*="z-index: 30"]{top:121px!important}' });
  await page.waitForTimeout(200);

  if (argv.includes("--probe")) return probe(page, cdp, browser, server);
  /* THE LOOP. The film ends back on the first lesson, whose clip has by then started again and played T_LOOP seconds;
     so it BEGINS the same way: the take is slowed first, that clip is put back to its start and left to play T_LOOP
     seconds, and only then is the first picture taken, so the last picture runs on into the first, the strip under
     the panel included (its line follows the clip a quarter of a second behind, and a clip merely set to T_LOOP had
     its line somewhere else). And a tap on the Home tab sends the feed to its top with the browser's own smooth
     scroll, which no setting slows with the take: the app's word for it (nosca:top) is caught here and the same
     journey is drawn by glide() at the take's pace. */
  const T_LOOP = 1.3;
  const clip0 = () => page.evaluate(() => { const v = document.querySelector('[data-feed-card="0"] video'); return v ? v.currentTime : -1; });
  const untilLoop = async () => { for (let i = 0; i < 4000; i++) { const t = await clip0(); if (t < 0 || t >= T_LOOP - 0.012) break; await page.waitForTimeout(12); } };
  await page.evaluate(() => { window.__top = 0; window.addEventListener("nosca:top", (e) => { e.stopImmediatePropagation(); window.__top++; }, true); });
  await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: 1 / SLOW });
  await page.evaluate(() => { const v = document.querySelector('[data-feed-card="0"] video'); if (v) v.currentTime = 0; });
  await untilLoop();
  /* the film: every frame the compositor paints, with its time */
  fs.rmSync(FRAMES, { recursive: true, force: true }); fs.mkdirSync(FRAMES, { recursive: true });
  const frames = [];
  cdp.on("Page.screencastFrame", (f) => {
    const file = path.join(FRAMES, `f${String(frames.length).padStart(5, "0")}.jpg`);
    fs.writeFileSync(file, Buffer.from(f.data, "base64"));
    frames.push({ file, t: f.metadata.timestamp });
    cdp.send("Page.screencastFrameAck", { sessionId: f.sessionId }).catch(() => {});
  });
  await cdp.send("Page.startScreencast", { format: "jpeg", quality: 90, maxWidth: Math.round(W * DPR), maxHeight: Math.round(H * DPR), everyNthFrame: 1 });

  const hold = (s) => page.waitForTimeout(s * 1000 * SLOW * (QUICK ? 0.34 : 1));
  /* a thumb across the picture (clear of the glass panel and its strip, which would take the touch as a scrub), as real touch events: the app's own scroll-snap and momentum take it from there
     (the DevTools' synthetic scroll gesture lands on the picture's pause button and moves nothing) */
  const swipe = async (dx, dy, ms = 180) => {
    const x0 = dx < 0 ? W * 0.74 : dx > 0 ? W * 0.2 : W * 0.5, y0 = dy ? H * 0.56 : H * 0.36, n = 14, ease = (k) => 0.35 * k + 0.65 * k * k;   /* a flick: the thumb gathers speed and lifts while moving, so the snap carries on to the next */
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    for (let i = 1; i <= n; i++) { const k = ease(i / n); await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + dx * k, y: y0 + dy * k }] }); await page.waitForTimeout(ms / n); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  /* a tap is a touch where the control stands on the screen now (Playwright's own tap would scroll the card into view
     first, a jump no thumb makes) */
  const tapIn = async (card, sel) => {
    const b = await page.locator(`[data-feed-card="${card}"] ${sel}`).first().boundingBox({ timeout: 600 }).catch(() => null);
    if (!b || b.y < 0 || b.y + b.height > H) { console.warn(`  no ${sel} on screen on card ${card}`); return; }
    const pt = [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }];
    /* the finger comes down a breath before the press, and lifts after it (lib.cjs, TOUCH) */
    await page.evaluate(([x, y]) => window.__touch && window.__touch.down(x, y), [pt[0].x, pt[0].y]); await page.waitForTimeout(170 * SLOW);
    await page.evaluate(() => window.__touch && window.__touch.press(true));
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt }); await page.waitForTimeout(60);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.evaluate(() => window.__touch && window.__touch.press(false)); await page.waitForTimeout(120 * SLOW);
    await page.evaluate(() => window.__touch && window.__touch.up());
  };

  /* where each gesture left the feed (the lesson on screen) and that lesson's rail (the file on screen) */
  const where = (label) => page.evaluate(() => {
    const c = document.querySelector('[data-feed-card="0"]'); let sc = c && c.parentElement;
    while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    const i = sc ? Math.round(sc.scrollTop / sc.clientHeight) : -1, card = document.querySelector(`[data-feed-card="${i}"]`);
    const rail = card && [...card.querySelectorAll("div")].find((d) => /auto|scroll/.test(getComputedStyle(d).overflowX) && d.scrollWidth > d.clientWidth + 4);
    return `lesson ${i + 1}, file ${rail ? Math.round(rail.scrollLeft / rail.clientWidth) + 1 : 1}`;
  }).then((w) => console.log(`  ${label}: ${w}`));

  /* A PERSON'S SESSION, as the founder asked on 28 November: "have them actually stay for a while on each video
     rather than just quickly flicking through them … favoriting videos or starring them … slowing down the video …
     take their time and actually watch some of them, and then some of them they just flick through". Every move is
     one eased motion drawn frame by frame in the page (snap held off while it moves, so the browser adds no step of
     its own): down the feed, ONE quick flick that glides and settles on the next lesson (400 ms, a single ease-out);
     across a lesson's files, one slower full swipe (800 ms, ease-in-out); calm rests of uneven length between, each
     as long as the clip under it asks. */
  const glide = (axis, steps, ms, how) => page.evaluate(({ axis, steps, ms, how }) => new Promise((done) => {
    const c = document.querySelector('[data-feed-card="0"]'); let sc = c && c.parentElement;
    while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    let el = sc;
    if (axis === "x") {
      const i = Math.round(sc.scrollTop / sc.clientHeight), card = document.querySelector(`[data-feed-card="${i}"]`);
      el = card && [...card.querySelectorAll("div")].find((d) => /auto|scroll/.test(getComputedStyle(d).overflowX) && d.scrollWidth > d.clientWidth + 4);
      if (!el) return done("no rail");
    }
    const size = axis === "x" ? el.clientWidth : el.clientHeight, from = axis === "x" ? el.scrollLeft : el.scrollTop;
    const to = Math.max(0, Math.round(from / size + steps) * size);
    const ease = how === "out" ? (p) => 1 - Math.pow(1 - p, 3) : (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
    const snap = el.style.scrollSnapType, beh = el.style.scrollBehavior; el.style.scrollSnapType = "none"; el.style.scrollBehavior = "auto";
    const t0 = performance.now();
    const tick = (t) => {
      const p = Math.min(1, (t - t0) / ms), v = from + (to - from) * ease(p);
      if (axis === "x") el.scrollLeft = v; else el.scrollTop = v;
      if (p < 1) requestAnimationFrame(tick); else { el.style.scrollSnapType = snap; el.style.scrollBehavior = beh; done("ok"); }
    };
    requestAnimationFrame(tick);
  }), { axis, steps, ms: ms * SLOW, how });
  /* a thumb on the glass for each glide: it comes down, travels with the first part of the move and lifts while the
     page carries on, as a flick does (lib.cjs, TOUCH) */
  const thumb = async (axis, ms, lift, go) => {
    const [x0, y0, dx, dy] = axis === "x" ? [W * 0.76, H * 0.36, -W * 0.5, 0] : [W * 0.56, H * 0.64, 0, -H * 0.28];
    await page.evaluate(([x, y]) => window.__touch && window.__touch.down(x, y), [x0, y0]); await page.waitForTimeout(130 * SLOW);
    const run = go();
    const n = 14;
    for (let i = 1; i <= n; i++) { const k = i / n; await page.evaluate(([x, y]) => window.__touch && window.__touch.move(x, y), [x0 + dx * k, y0 + dy * k]); await page.waitForTimeout(ms * lift * SLOW / n); }
    await page.evaluate(() => window.__touch && window.__touch.up());
    return run;
  };
  const flick = (n = 1) => thumb("y", 400, 0.55, () => glide("y", n, 400, "out")), across = (n) => thumb("x", 800, 0.85, () => glide("x", n, 800, "inout"));
  const STAR = '[data-tour="feed-star"]', HALF = 'button[aria-label="Slow motion"]', WHOLE = 'button[aria-label="Normal speed"]';   /* the one control, by the name it carries at each speed */
  const state = (card, sel) => page.evaluate(({ card, sel }) => { const b = document.querySelector(`[data-feed-card="${card}"] ${sel}`); return b ? b.getAttribute("aria-pressed") : "absent"; }, { card, sel });

  await hold(3.8); await tapIn(0, STAR); await hold(0.9); console.log(`  the newest lesson watched and starred (star: ${await state(0, STAR)})`);
  await flick(); await where("a flick");
  /* the first lesson's star is taken off again while it is off the screen, so the film ends as it began */
  console.log("  off the screen:", await page.evaluate((sel) => { const b = document.querySelector(`[data-feed-card="0"] ${sel}`); if (!b) return "the first card is not mounted"; if (b.getAttribute("aria-pressed") !== "true") return "the first lesson was not starred"; b.click(); return "the first lesson's star taken off"; }, STAR));
  await hold(2.8); await tapIn(1, HALF); await hold(0.1); console.log(`  half speed: ${await state(1, WHOLE) === "true" ? "on" : "NOT ON"}`);
  await hold(2.9); await tapIn(1, WHOLE); await hold(0.5); console.log(`  and back: ${await state(1, HALF) === "false" ? "off" : "NOT OFF"}`);
  await flick(); await hold(0.3); await where("a lesson flicked past");
  await flick(); await where("the next, to watch");
  await hold(4.3); await across(1); await hold(2.0); await where("its second clip");
  await flick(); await where("a flick");
  await hold(2.6); await tapIn(4, STAR); await hold(0.9); console.log(`  watched and starred (star: ${await state(4, STAR)})`);
  await flick(); await where("a flick");
  await hold(2.9);
  /* home: a tap on the tab the person is on takes its screen to the top */
  const home = await page.evaluate(() => { const b = document.querySelector('[data-tour="tabbar"] [aria-current="page"]') || document.querySelector('[data-tour^="tab-"]'); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2, label: b.getAttribute("aria-label") }; });
  if (home) {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: home.x, y: home.y }] }); await page.waitForTimeout(60);
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    for (let i = 0; i < 60 && !(await page.evaluate(() => window.__top)); i++) await page.waitForTimeout(25);
  }
  const asked = await page.evaluate(() => window.__top);
  console.log(asked ? `  a tap on ${home.label}: the app sends its feed to the top` : "  THE HOME TAB DID NOT ANSWER: gliding back regardless");
  await hold(0.12);
  await glide("y", -9, 1000, "inout"); await where("back at the top");
  /* the rest on the first lesson lasts until its clip stands where the film began */
  await untilLoop();
  console.log(`  the first clip at ${(await clip0()).toFixed(2)} s, as on the first frame (${T_LOOP} s); its star: ${await state(0, STAR)}`);

  await cdp.send("Page.stopScreencast");
  await page.waitForTimeout(300);
  await browser.close(); server.close();
  if (errors.length) console.warn("page errors:", errors.slice(0, 3).join(" | "));
  if (frames.length < 60) throw new Error(`only ${frames.length} frames were painted`);

  /* SIXTY A SECOND, EACH ONE A PICTURE (the demos' own way): output frame k, k / 60 s into the film, is the last
     picture taken at or before that moment of the film (its time since the first, over SLOW), laid out as a numbered
     sequence and read at exactly 60. The concat demuxer this used before put every picture on the image reader's 1/25 s
     clock, so a take came out as 25 pictures a second inside 60: a new one, then one or two repeats. */
  const seq = path.join(FRAMES, "out"); fs.rmSync(seq, { recursive: true, force: true }); fs.mkdirSync(seq);
  const t0 = frames[0].t, n = Math.max(2, Math.round((frames[frames.length - 1].t + 0.05 - t0) / SLOW * 60));
  for (let k = 0, j = 0; k < n; k++) {
    while (j + 1 < frames.length && (frames[j + 1].t - t0) / SLOW <= k / 60 + 1e-6) j++;
    fs.symlinkSync(frames[j].file, path.join(seq, `o${String(k).padStart(5, "0")}.jpg`));
  }
  fs.mkdirSync(OUT, { recursive: true });
  const mp4 = path.join(OUT, "feed-demo.mp4"), poster = path.join(OUT, "feed-demo-poster.webp");
  /* the whole screen, the feed under the status bar (the website draws the clock in white over it), 900 x 1948; the
     quality steps down a notch at a time until the film is under 9 MB, never its size or its sixty a second */
  const encode = (crf) => execFileSync("ffmpeg", ["-v", "error", "-y", "-framerate", "60", "-i", path.join(seq, "o%05d.jpg"), "-vf", "scale=900:1948:flags=lanczos,setsar=1,format=yuv420p", "-r", "60",
    "-an", "-c:v", "libx264", "-preset", opt("preset", "slow"), "-crf", String(crf), "-maxrate", "6000k", "-bufsize", "12000k", "-profile:v", "high", "-level", "4.2", "-g", "120", "-movflags", "+faststart", mp4], { stdio: "inherit" });
  let crf = +opt("crf", "23"); encode(crf);
  while (fs.statSync(mp4).size > 9 * 1048576 && crf < 28) { console.log(`  ${(fs.statSync(mp4).size / 1048576).toFixed(2)} MB at crf ${crf}: again at ${crf + 1}`); encode(++crf); }
  execFileSync("ffmpeg", ["-v", "error", "-y", "-i", mp4, "-vf", "select=eq(n\\,0)", "-frames:v", "1", "-c:v", "libwebp", "-quality", "82", poster], { stdio: "inherit" });
  const secs = ((frames[frames.length - 1].t - frames[0].t) / SLOW).toFixed(1);
  console.log(`${frames.length} frames over ${secs} s -> ${path.relative(ROOT, mp4)} (${(fs.statSync(mp4).size / 1048576).toFixed(2)} MB), ${path.relative(ROOT, poster)} (${Math.round(fs.statSync(poster).size / 1024)} KB)`);
}
/* --probe: try the gestures and say where each one left the feed and the card's rail, filming nothing */
async function probe(page, cdp, browser, server) {
  const where = () => page.evaluate(() => {
    const c0 = document.querySelector('[data-feed-card="0"]'); const feed = c0 && c0.parentElement;
    let sc = feed; while (sc && sc !== document.body && !(sc.scrollHeight > sc.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(sc).overflowY))) sc = sc.parentElement;
    const rails = [...document.querySelectorAll('[data-feed-card]')].map((c) => { const r = [...c.querySelectorAll('div')].find((d) => /auto|scroll/.test(getComputedStyle(d).overflowX) && d.scrollWidth > d.clientWidth + 4); return r ? r.scrollLeft : null; });
    return { top: sc ? Math.round(sc.scrollTop) : null, ta: sc ? getComputedStyle(sc).touchAction : null, rails, hit: (document.elementFromPoint(255, 354) || {}).tagName };
  });
  console.log('start', JSON.stringify(await where()));
  await cdp.send("Input.synthesizeScrollGesture", { x: 255, y: 354, xDistance: -260, yDistance: 0, speed: 1500, gestureSourceType: "touch" }); await page.waitForTimeout(900);
  console.log('scrollGesture x', JSON.stringify(await where()));
  const drag = async (x0, y0, x1, y1, ms = 220) => {
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x: x0, y: y0 }] });
    const n = 12; for (let i = 1; i <= n; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x: x0 + (x1 - x0) * i / n, y: y0 + (y1 - y0) * i / n }] }); await page.waitForTimeout(ms / n); }
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  };
  await drag(300, 354, 90, 360); await page.waitForTimeout(900);
  console.log('touch drag x', JSON.stringify(await where()));
  await drag(200, 560, 205, 260); await page.waitForTimeout(1200);
  console.log('touch drag y', JSON.stringify(await where()));
  await cdp.send("Input.synthesizeScrollGesture", { x: 195, y: 354, xDistance: 0, yDistance: -560, speed: 1500, gestureSourceType: "touch" }); await page.waitForTimeout(1200);
  console.log('scrollGesture y', JSON.stringify(await where()));
  await browser.close(); server.close();
}
main().catch((e) => { console.error(e); process.exit(1); });
