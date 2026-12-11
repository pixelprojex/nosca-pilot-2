/* The harness behind every picture of the app on the website: a plain static server for a mock build of the app
   (no vite, nothing written in the repository), the repository's own mocked Supabase (scripts/e2e/mock.cjs) seeded
   with the people in fixtures/db.cjs, and a phone: 390 x 844, the iPhone's status bar (BAR, 54 points: the Dynamic
   Island's) across its top and the app below it, as a Home Screen app lays itself out under a `default` status bar
   (the bar is the phone's own, so the app has no top safe area; the home indicator's 34 points stay over its foot).
   The app is shot in the 390 x 790 under the bar, and the bar is left blank in the picture (the app's own ground):
   the website draws the time, the signal, the Wi-Fi and the battery over it as HTML, so the time is the visitor's
   own, and nothing of the app ever sits under the island. Stills are shot at 3x and saved at 2x; the sequences and
   the plus video at 2x.

   The build it serves (from the repository's root; the folder is any you like):
     VITE_SUPABASE_URL=https://mock.supabase.co VITE_SUPABASE_ANON_KEY=mock VITE_SUPPORT_EMAIL=help@nosca.ie \
       npx vite build --outDir /tmp/nosca-site-mock
   Playwright as the e2e suites take it: PLAYWRIGHT_MODULE, else a global `playwright`. */
const http = require("http"), fs = require("fs"), path = require("path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("../../scripts/e2e/mock.cjs");
const D = require("./fixtures/db.cjs");

/* WHAT THE LESSONS CARRY. "real" (the default): every lesson's files are real coaching clips and their stills, filmed
   as a coach films them (fixtures/: a full swing, a chip, a putt; a forehand; a rider over a pole), chosen by the sport
   and by what was worked on, and served by name. "synthetic": the e2e suite's own stylised ball flight. ("green", the
   putting green seen from above that stood here once, is the real clips now: never a drone shot in the app's screens.) */
const FIX = path.join(__dirname, "fixtures");
const CLIPS = { synthetic: null };
const REAL = /\/(swing|chip|putt|forehand|rider)-\d+\.(mp4|jpg)$/;
function realFiles(sport, focus) {
  const f = String(focus || "");
  if (sport === "tennis") return [["video", "forehand"], ["photo", "forehand"]];
  if (sport === "equestrian") return [["video", "rider"], ["photo", "rider"]];
  if (/Putting/.test(f)) return [["video", "putt"], ["photo", "putt"], ["video", "chip"]];
  if (/Chipping|Pitching|Bunker|Short game/.test(f)) return [["video", "chip"], ["photo", "chip"]];
  return [["video", "swing"], ["photo", "swing"]];
}
/* every lesson that has a file gets the real ones instead, in the same order of time */
function realMedia(db, sport) {
  const had = [...new Set(db.media.map((m) => m.lesson_id))];
  db.media = db.media.filter((m) => !had.includes(m.lesson_id));
  had.forEach((id) => {
    const l = db.lessons.find((x) => x.id === id); if (!l) return;
    realFiles(sport, l.focus).forEach(([kind, name], k) => M.addMedia(db, { lessonId: id, kind, path: `${l.coach_id}/${id}/${name}-${k + 1}.${kind === "video" ? "mp4" : "jpg"}`, createdAt: `${l.lesson_date}T11:${String(40 + k)}:00Z` }));
  });
  return db;
}
const serveReal = (page) => page.route(`${M.SB}/storage/v1/object/sign/**`, (route) => {
  const r = route.request(), m = new URL(r.url()).pathname.match(REAL);
  if (r.method() !== "GET" || !m) return route.fallback();
  const video = m[2] === "mp4";
  return route.fulfill({ status: 200, contentType: video ? "video/webm" : "image/jpeg", headers: { "access-control-allow-origin": "*", "accept-ranges": "bytes" }, body: fs.readFileSync(path.join(FIX, m[1] + (video ? ".webm" : ".jpg"))) });
});

const TYPES = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".webp": "image/webp",
  ".webmanifest": "application/manifest+json", ".ico": "image/x-icon", ".pdf": "application/pdf", ".woff2": "font/woff2", ".webm": "video/webm", ".mp4": "video/mp4", ".txt": "text/plain" };
function serve(dist, port) {
  const root = path.resolve(dist);
  if (!fs.existsSync(path.join(root, "index.html"))) throw new Error(`no build of the app at ${root} (see the top of website/tools/lib.cjs)`);
  const server = http.createServer((req, res) => {
    const p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = path.join(root, p);
    if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, "index.html");
    res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
    fs.createReadStream(f).pipe(res);
  });
  return new Promise((ok, no) => { server.once("error", no); server.listen(port, "127.0.0.1", () => ok(server)); });
}

const launch = (args = []) => chromium.launch({ args });

/* THE BAR AND THE ISLAND, in the phone's own points (the screen is 390 wide): the island where the website's phone
   draws it (.phone__island: 2.5em down a 94em screen, 27em by 7.6em, centred), and the margin nothing the app offers
   a finger may come within */
const BAR = 54, ISLAND = { x: 139, y: 10.4, w: 112, h: 31.5 }, ISLAND_MARGIN = 8;
/* every control of the app on the screen whose box, in the phone's points (the bar above it included), comes within
   the island's box and its margin: none, or the still is not taken */
const islandClashes = (page, bar = BAR) => page.evaluate(({ bar, I, m }) => {
  const sel = 'button, a[href], input, select, textarea, label, [role="button"], [role="tab"], [role="switch"], [tabindex]:not([tabindex="-1"])';
  const out = [];
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1 || r.bottom <= 0 || r.top >= innerHeight) continue;
    const cs = getComputedStyle(el); if (cs.visibility === "hidden" || cs.display === "none" || +cs.opacity === 0) continue;
    const top = Math.max(0, r.top) + bar, bottom = r.bottom + bar;
    if (r.right > I.x - m && r.left < I.x + I.w + m && bottom > I.y - m && top < I.y + I.h + m)
      out.push(`${(el.getAttribute("aria-label") || el.textContent || el.tagName).trim().slice(0, 40)} at ${Math.round(top)} pt`);
  }
  return out;
}, { bar, I: ISLAND, m: ISLAND_MARGIN });

/* A phone, signed in as `role` (a key of D.IDS, or null for nobody) on `db`, the clock pinned to `at` (default
   D.FIXED: Thursday 26 November 2026, 11:20 am). scale 3 for a still, 2 for a sequence. settle: wait out the
   splash and skip the walkthrough (false keeps the splash). clip: "synthetic" | "green". */
async function boot(browser, db, role, { port, scale = 3, settle = true, insets = true, at = D.FIXED, clip = "real", width = 390, height = 844, bar = BAR } = {}) {
  if (clip === "green") clip = "real";
  if (clip === "real") realMedia(db, (Object.values(db.profiles || {}).find((p) => p && p.sport) || {}).sport || "golf");
  /* the app's own viewport: the phone's screen less the status bar above it */
  const ctx = await browser.newContext({ viewport: { width, height: height - bar }, deviceScaleFactor: scale, isMobile: true, hasTouch: true, serviceWorkers: "block", locale: "en-IE", timezoneId: "Europe/Dublin" });
  const page = await ctx.newPage();
  const cdp = await ctx.newCDPSession(page);
  if (insets) await cdp.send("Emulation.setSafeAreaInsetsOverride", { insets: { top: bar ? 0 : 47, bottom: 34, left: 0, right: 0 } });
  await page.clock.setFixedTime(new Date(at));
  await M.attach(page, db);
  if (clip === "real") await serveReal(page);
  if (CLIPS[clip]) {
    /* registered after the mock's own route, so it is asked first: a video's bytes are the clip, anything else
       goes on to the mock */
    const body = fs.readFileSync(CLIPS[clip]);
    await page.route(`${M.SB}/storage/v1/object/sign/**`, (route) => {
      const r = route.request(), p = new URL(r.url()).pathname;
      if (r.method() === "GET" && (/\.mp4$/.test(p) || /(markup|compare)-\d+\.webm$/.test(p)))
        return route.fulfill({ status: 200, contentType: "video/webm", headers: { "access-control-allow-origin": "*", "accept-ranges": "bytes" }, body });
      return route.fallback();
    });
  }
  if (role) { const u = Object.values(db.users).find((x) => x.id === D.IDS[role]); await M.injectSession(page, M.session(u, db)); }
  const errors = [];
  page.on("pageerror", (e) => errors.push(String(e)));
  page.on("console", (m) => { if (m.type() === "error" || (m.type() === "warning" && !/Download the React DevTools/.test(m.text()))) errors.push(m.text()); });
  await page.goto(`http://127.0.0.1:${port}/`, { waitUntil: "networkidle" });
  if (settle) await M.settle(page, { carryOn: true });
  return { ctx, page, cdp, errors };
}

const wait = (page, ms) => page.waitForTimeout(ms);
/* the DOM click, as the suites do: the tab bar swallows a synthetic tap that lands within 150 ms of its own pointerup */
const tap = async (page, sel, ms = 800) => { const el = page.locator(sel).first(); if (!(await el.count())) return false; await el.dispatchEvent("click"); await page.waitForTimeout(ms); return true; };
const tapText = async (page, t, ms = 800, scope = "button") => { const el = page.locator(scope, { hasText: t }).first(); if (!(await el.count())) return false; await el.dispatchEvent("click"); await page.waitForTimeout(ms); return true; };
/* the screen's own scroller (the last one mounted is the one on top) */
const scrollTo = (page, y) => page.evaluate((yy) => { const s = [...document.querySelectorAll('[data-scroll="screen"]')].pop(); if (s) s.scrollTop = yy; }, y);
/* the console's errors and warnings, less what a mock build always says */
const noise = (errors) => errors.filter((x) => !/Failed to load resource|favicon|Service Worker registration blocked/.test(x));

/* A film of the app in use, for the sequences and the plus video. The app's CSS motion is slowed by `rate` through
   the DevTools Animation domain, so a burst of screenshots samples every transition finely. Each distinct frame is
   written as raw-NNNN.png and listed in frames.json with its segment and `at`: its moment in the animation's own
   time (ms since its burst began) for a timed burst, else its place in the film. seq/seq-encode.py picks from them.
   dedupe: false keeps a frame that repeats the one before (a scroll that is the film's own clock). */
async function film(page, cdp, outDir, { rate = 0.1, timed = true, dedupe = true } = {}) {
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of fs.readdirSync(outDir)) if (/^raw-\d+\.png$|^frames\.json$/.test(f)) fs.unlinkSync(path.join(outDir, f));
  await cdp.send("Animation.enable"); await cdp.send("Animation.setPlaybackRate", { playbackRate: rate });
  const frames = []; let n = 0, last = "", count = 0;
  const hash = (buf) => require("crypto").createHash("md5").update(buf).digest("hex");
  /* one frame, kept only when it differs from the one before */
  const grab = async (seg, at) => {
    const t = Date.now(), buf = await page.screenshot({ type: "png" }), h = hash(buf);
    if (dedupe && h === last) return false; last = h;
    const f = `raw-${String(n++).padStart(4, "0")}.png`; fs.writeFileSync(path.join(outDir, f), buf);
    frames.push({ f, seg, at: at === undefined ? count++ : typeof at === "function" ? at(t) : at }); return true;
  };
  /* every distinct frame for `ms` of real time */
  const burst = async (seg, ms) => {
    const t0 = Date.now(); let kept = 0;
    while (Date.now() - t0 < ms) if (await grab(seg, timed ? (t) => ((t + Date.now()) / 2 - t0) * rate : undefined)) kept++;
    console.log(`${seg}: ${kept} distinct frames`); return kept;
  };
  const save = () => fs.writeFileSync(path.join(outDir, "frames.json"), JSON.stringify(frames, null, 1));
  /* the motion back at the app's own pace (1), or slowed again: a moment held by a JavaScript timer (a toast's 1.6 s)
     is not slowed with the CSS, so it is filmed at the pace it is read */
  const pace = async (r) => { rate = r; await cdp.send("Animation.setPlaybackRate", { playbackRate: r }); };
  return { frames, grab, burst, save, pace };
}

/* A PERSON'S PACE, AND NO FINGER (11 December). The founder, of these films on 9 December: "things are clicked in a
   very robotic manner and it is very orderly, and things are also clicked very, very, very fast"; so the hand keeps a
   person's pace (the films in demos.cjs and feed-demo.cjs: a beat to look before each tap, a breath before the press
   and one after it, a longer look at what it brought, a stroke of the pen over three quarters of a second). For two
   days a soft disc was drawn where the finger came down; of that, on 11 December: "I don't really like that you can
   see a shadow of where the finger is pointing. It just looks tacky and cheap." Nothing is drawn over the app now:
   every picture of a film is the app's own, and the pace alone says a person is using it. */

module.exports = { serve, launch, boot, wait, tap, tapText, scrollTo, noise, film, CLIPS, realMedia, realFiles, serveReal, BAR, ISLAND, ISLAND_MARGIN, islandClashes, M, D };
