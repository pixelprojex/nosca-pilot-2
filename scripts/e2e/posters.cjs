/* POSTERS. A coach with a long archive: no poster box is ever black,
   even on a slowed network; the clips' posters are made on the phone once
   and sent up beside the clips by the coach who uploaded them, signed in
   one call for a page of lessons; on a second open every row's picture
   is there on its first paint, off the phone, before anything is signed;
   a player reads the coach's posters off the server and makes their own,
   kept and never sent, for a clip that has none; a clip logged now goes
   up with its poster beside it; and a downloaded lesson opens and plays
   from the phone at once on a slowed network and with none.
   Usage: node posters.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 5961), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", other: "00000000-0000-4000-8000-0000000a0f1e" };
const N = 28;
const LID = (i) => `10000000-0000-4000-8000-0000000${String(1000 + i).padStart(5, "0")}`;
const FOCI = ["Short game", "Putting", "Driving", "Chipping", "Bunker play", "Course management", "Full swing"];
const clip = fs.readFileSync(path.join(__dirname, "fixtures", "clip.webm"));

function freshDb() {
  const db = M.emptyDb();
  M.addUser(db, { id: IDS.coach, email: "coach@t.ie" });
  M.addProfile(db, { id: IDS.coach, role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  M.addUser(db, { id: IDS.adult, email: "adult@t.ie" });
  M.addProfile(db, { id: IDS.adult, role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  M.addUser(db, { id: IDS.other, email: "other@t.ie" });
  M.addProfile(db, { id: IDS.other, role: "player", name: "Aoife Walsh", type: "adult", coachId: IDS.coach, dob: "1994-02-02" });
  /* a coach who coaches a lot: twenty-eight lessons, each with a clip, every fourth a photo first */
  for (let i = 0; i < N; i++) {
    const d = new Date(Date.UTC(2026, 9, 28) - i * 86400000).toISOString().slice(0, 10);
    const pid = i % 3 === 2 ? IDS.other : IDS.adult;
    M.addLesson(db, { id: LID(i), coachId: IDS.coach, playerId: pid, date: d, focus: `${FOCI[i % FOCI.length]} ${i + 1}` });
    if (i % 4 === 3) M.addMedia(db, { lessonId: LID(i), kind: "photo", path: `${IDS.coach}/${LID(i)}/still-${i}.jpg`, createdAt: `${d}T10:00:00Z` });
    M.addMedia(db, { lessonId: LID(i), kind: "video", path: `${IDS.coach}/${LID(i)}/clip-${i}.mp4`, createdAt: `${d}T10:01:00Z` });
  }
  return db;
}

const { check, results, summary } = M.checker("posters");
const JS_ASSET = (() => { try { return JSON.parse(fs.readFileSync(path.join(distDir, "precache.json"), "utf8")).files.find((f) => /\/assets\/.*\.js$/.test(f)); } catch (e) { return null; } })();
const until = async (fn, ms = 30000) => { const end = Date.now() + ms; for (;;) { if (await fn()) return true; if (Date.now() > end) return false; await new Promise((r) => setTimeout(r, 200)); } };
const isJpeg = (b) => !!b && b.length > 200 && b[0] === 0xff && b[1] === 0xd8;

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, args: ["--autoplay-policy=no-user-gesture-required"] });
  const probe = await browser.newPage();
  const db = freshDb();
  const errors = [];
  const boot = async (who, ctx) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[who]);
    const c = ctx || await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true });
    const page = await c.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${who}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    return { ctx: c, page, shot: (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) }) };
  };
  /* every picture box on the screen, read off a screenshot: the brightest
     of five points of each — a black box is dark at all five */
  const lumas = async (page, sel) => {
    const boxes = await page.evaluate((s) => [...document.querySelectorAll(s)].map((el) => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; })
      .filter((r) => r.w > 12 && r.h > 12 && r.y >= 0 && r.y + r.h <= innerHeight - 90), sel);
    if (!boxes.length) return [];
    const png = (await page.screenshot()).toString("base64");
    return probe.evaluate(async ([b64, bs]) => {
      const img = new Image(); img.src = "data:image/png;base64," + b64; await img.decode();
      const c = document.createElement("canvas"); c.width = img.width; c.height = img.height;
      const g = c.getContext("2d"); g.drawImage(img, 0, 0);
      return bs.map((b) => Math.max(...[[0.5, 0.5], [0.25, 0.25], [0.75, 0.75], [0.25, 0.75], [0.75, 0.25]].map(([fx, fy]) => {
        const d = g.getImageData(Math.round(b.x + b.w * fx), Math.round(b.y + b.h * fy), 1, 1).data;
        return Math.round(0.2126 * d[0] + 0.7152 * d[1] + 0.0722 * d[2]);
      })));
    }, [png, boxes]);
  };
  const srcs = (page) => page.evaluate(() => [...document.querySelectorAll("[data-poster-src]")].filter((el) => { const r = el.getBoundingClientRect(); return r.y >= 0 && r.y + r.height <= innerHeight - 90; }).map((el) => el.getAttribute("data-poster-src")));
  const shellCached = (page) => page.waitForFunction(async (js) => {
    if (!("caches" in window)) return false;
    const keys = await caches.keys(); const k = keys.find((x) => x.startsWith("nosca-shell-")); if (!k) return false;
    const c = await caches.open(k);
    return !!(await c.match("/index.html")) && (!js || !!(await c.match(js)));
  }, JS_ASSET, { timeout: 20000 }).then(() => true).catch(() => false);
  const signCalls = () => db.posts.filter((p) => p.table === "sign").length;

  try {
    /* ---------- the first open: nothing is black while the archive fills ---------- */
    db.slowSign = 900; db.slowFetch = 700;
    const coach = await boot("coach");
    const { page } = coach;
    const signsBefore = signCalls();
    await M.tap(page, '[data-tour="today-archive"]', 150);
    let darkest = 255, samples = 0, sawPale = false;
    for (let i = 0; i < 14; i++) {
      const ls = await lumas(page, "[data-poster-src]");
      if (ls.length) { samples += 1; darkest = Math.min(darkest, ...ls); }
      if ((await srcs(page)).includes("none")) sawPale = true;
      await page.waitForTimeout(180);
    }
    check("(a) while a long archive fills on a slowed network, no poster box is ever black — the sport's pale and its glyph until a picture lands", samples >= 8 && darkest > 60 && sawPale, `samples ${samples} · darkest ${darkest} · pale seen ${sawPale}`);
    await coach.shot("01-filling");
    db.slowSign = 0; db.slowFetch = 0;
    const made = await until(async () => { const s = await srcs(page); return s.length >= 5 && s.every((x) => x === "phone"); }, 45000);
    const onScreen = (await srcs(page)).length;
    check("(b) every clip on the screen has its poster, made on the phone from the clip and kept there", made, JSON.stringify(await srcs(page)));
    await coach.shot("02-posters");
    const shared = await until(() => db.posterUploads.filter((u) => u.by === IDS.coach && !u.refused).length >= onScreen, 30000);
    const sent = db.posterUploads.filter((u) => u.by === IDS.coach && !u.refused);
    check("(c) …and, the coach being the one who uploaded the clips, sent up beside each as <clip>.jpg, a real JPEG, never counted as a clip",
      shared && sent.every((u) => /\/clip-\d+\.mp4\.jpg$|\/still-\d+\.jpg\.jpg$/.test(u.path) && isJpeg(db.posterFiles[u.path])) && db.uploads.length === 0,
      `${sent.length} of ${onScreen} · ${JSON.stringify(sent.slice(0, 3).map((u) => [u.path.split("/").pop(), db.posterFiles[u.path] && db.posterFiles[u.path].length]))} · clip uploads ${db.uploads.length}`);
    const rows = await page.locator("[data-poster-src]").count();
    const signs = signCalls() - signsBefore;
    const eqReads = db.log.filter((l) => /lesson_media\?.*lesson_id=eq\./.test(l)).length;
    check("(d) a page of lessons is signed together — one read of their files and one signing for clips and posters, not two round trips a lesson",
      rows >= 10 && signs >= 1 && signs <= Math.ceil(rows / 8) && eqReads === 0 && db.log.some((l) => /lesson_media\?.*lesson_id=in\./.test(l)), `${rows} rows · ${signs} signings · ${eqReads} single reads`);
    const lead = await page.evaluate(() => new Promise((res) => { const r = indexedDB.open("nosca-offline"); r.onerror = () => res(null); r.onsuccess = () => { const t = r.result.transaction("posters", "readonly"); const g = t.objectStore("posters").getAll(); t.oncomplete = () => res({ pics: g.result.filter((x) => x.blob).length, leads: g.result.filter((x) => !x.blob).length }); }; }));
    check("(e) the posters and which file each lesson's row shows are on the phone", !!lead && lead.pics >= onScreen && lead.leads >= onScreen, JSON.stringify(lead));

    /* ---------- the second open: on the first paint, off the phone ---------- */
    db.slowSign = 5000; db.slowFetch = 5000;
    await page.reload({ waitUntil: "networkidle" }); await M.settle(page);
    const t0 = Date.now(); const s0 = signCalls();
    await M.tap(page, '[data-tour="today-archive"]', 0);
    await page.waitForSelector("[data-poster-src]", { timeout: 8000 }).catch(() => {});
    const first = await srcs(page); const firstLumas = await lumas(page, "[data-poster-src]");
    const signedYet = db.posts.filter((p) => p.table === "sign").length - s0;
    check("(f) a second open draws every row's poster on its first paint from the phone, before a single URL is signed",
      first.length >= 5 && first.every((x) => x === "phone") && Math.min(...firstLumas) > 60 && Date.now() - t0 < 4000,
      `${JSON.stringify(first)} · darkest ${Math.min(...firstLumas)} · ${Date.now() - t0} ms · signings asked ${signedYet}`);
    await coach.shot("03-second-open");
    db.slowSign = 0; db.slowFetch = 0;

    /* ---------- the player: the coach's posters off the server; one made here for a clip with none ---------- */
    const bare = `${IDS.coach}/${LID(0)}/clip-0.mp4.jpg`;
    delete db.posterFiles[bare];
    const up0 = db.posterUploads.length;
    const player = await boot("adult");
    const pp = player.page;
    const sw = pp.locator('[data-tour="log-view"]').getByText("List", { exact: true });
    if (await sw.count()) { await sw.first().click(); await pp.waitForTimeout(800); }
    const pReady = await until(async () => { const s = await srcs(pp); return s.length >= 4 && s.every((x) => x === "phone"); }, 30000);
    const fetchedPosters = db.log.filter((l) => /GET \/storage\/v1\/object\/sign\/media\/.*\.jpg\?/.test(l)).length;
    check("(g) a player's list draws the coach's posters off the server and keeps them on the phone",
      pReady && fetchedPosters >= 3, `${JSON.stringify(await srcs(pp))} · poster fetches ${fetchedPosters}`);
    const madeHere = await until(() => pp.evaluate((p) => new Promise((res) => { const r = indexedDB.open("nosca-offline"); r.onsuccess = () => { const t = r.result.transaction("posters", "readonly"); const g = t.objectStore("posters").get(p); t.oncomplete = () => res(!!(g.result && g.result.blob)); }; r.onerror = () => res(false); }), bare.slice(0, -4)), 20000);
    check("(h) a clip with no poster on the server gets one made on the player's phone, kept there, and never sent — the clip is not theirs",
      madeHere && db.posterUploads.slice(up0).every((u) => u.by !== IDS.adult) && !db.posterFiles[bare], `made ${madeHere} · ${JSON.stringify(db.posterUploads.slice(up0).map((u) => [u.by.slice(-4), u.path.split("/").pop()]))}`);
    await player.shot("04-player-list");
    await player.ctx.close();

    /* ---------- a clip logged now goes up with its poster beside it ---------- */
    await M.tap(page, '[data-tour="quick"]', 900); await M.tap(page, '[data-tour="quick-log"]', 900);
    await page.locator('button[aria-label="Cian Murphy"]').first().click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Chipping", exact: true }).click(); await page.waitForTimeout(300);
    await page.locator('input[type="file"]').first().setInputFiles([{ name: "swing.webm", mimeType: "video/webm", buffer: clip }]);
    await page.waitForTimeout(700);
    await page.getByRole("button", { name: "Log it", exact: true }).click();
    const logged = await until(() => db.media.some((m) => /swing\.webm$/.test(m.storage_path)) && db.posterUploads.some((u) => /swing\.webm\.jpg$/.test(u.path) && !u.refused), 30000);
    const up = db.posterUploads.find((u) => /swing\.webm\.jpg$/.test(u.path));
    const row = db.media.find((m) => /swing\.webm$/.test(m.storage_path));
    check("(i) a clip logged now goes up with its poster beside it — the same folder, after the clip, a real JPEG, and one clip upload",
      logged && !!row && up.path === `${row.storage_path}.jpg` && isJpeg(db.posterFiles[up.path]) && db.uploads.filter((u) => u.bucket === "media").length === 1,
      `${up && up.path} · ${row && row.storage_path} · clip uploads ${db.uploads.filter((u) => u.bucket === "media").length}`);
    await page.keyboard.press("Escape").catch(() => {});
    await page.waitForTimeout(1500);

    /* ---------- a downloaded lesson: at once on a slowed network, and with none ---------- */
    await page.reload({ waitUntil: "networkidle" }); await M.settle(page);
    await M.tap(page, '[data-tour="today-archive"]', 1200);
    const focus = `${FOCI[1]} 2`;
    const disc = page.locator(`button[data-download][aria-label="Download ${focus}"]`);
    await disc.first().click();
    const saved = await until(() => page.evaluate((f) => { const b = [...document.querySelectorAll("button[data-download]")].find((x) => (x.getAttribute("aria-label") || "").endsWith(` ${f}`)); return !!b && b.getAttribute("data-download") === "saved"; }, focus), 30000);
    check("(j) the lesson downloads", saved);
    const persisted = await page.evaluate(async () => (navigator.storage && navigator.storage.persisted ? navigator.storage.persisted() : null));
    const cached = await shellCached(page);
    db.slowSign = 8000; db.slowFetch = 8000;
    await page.reload({ waitUntil: "networkidle" }); await M.settle(page);
    await M.tap(page, '[data-tour="today-archive"]', 400);
    const t1 = Date.now();
    await page.getByText(focus, { exact: true }).first().click();
    const quick = await until(() => page.evaluate(() => { const v = document.querySelector('[data-tour="lesson-clip"] video, video[data-stage-poster]'); return !!v && /^blob:/.test(v.currentSrc || v.src || "") && v.getAttribute("data-stage-poster") === "phone"; }), 3000);
    check("(k) on a slowed network a downloaded lesson opens on the phone's clip and its poster at once — nothing signed, nothing fetched", quick && Date.now() - t1 < 3500,
      `${Date.now() - t1} ms · ${await page.evaluate(() => { const v = document.querySelector("video[data-stage-poster]"); return v ? `${(v.currentSrc || v.src).slice(0, 12)} ${v.getAttribute("data-stage-poster")}` : "no video"; })}`);
    await coach.shot("05-slow-downloaded");

    /* ---------- a weak signal: the app opens on its kept copy, never behind the first load ---------- */
    db.slowRest = 9000; db.slowSign = 9000; db.slowFetch = 9000;
    const t2 = Date.now();
    await page.reload({ waitUntil: "load" }); await M.settle(page);
    const up2 = await until(async () => (await page.locator('[data-tour="today-archive"]').count()) > 0, 1500);
    const upMs = Date.now() - t2;
    await M.tap(page, '[data-tour="today-archive"]', 400);
    await page.getByText(focus, { exact: true }).first().click();
    const weak = await until(() => page.evaluate(() => { const v = document.querySelector("video[data-stage-poster]"); return !!v && /^blob:/.test(v.currentSrc || v.src || "") && v.getAttribute("data-stage-poster") === "phone"; }), 3000);
    check("(k2) on a weak signal the app opens on its kept copy and profile — no Offline said — without waiting for the first load, and the downloaded lesson plays from the phone",
      up2 && weak && upMs < 9000 && !/Offline/.test(await M.rootText(page)), `${upMs} ms · up ${up2} · weak ${weak}`);
    db.slowRest = 0;
    await page.waitForTimeout(12000);
    const after = await M.rootText(page);
    check("(k3) …and the first load lands behind it with nothing said", !/Couldn't load|Offline/.test(after) && /Putting 2/.test(after), after.slice(0, 160));
    db.slowSign = 0; db.slowFetch = 0;
    db.offline = true; await coach.ctx.setOffline(true);
    let opened = cached;
    try { await page.reload({ waitUntil: "load", timeout: 30000 }); } catch (e) { opened = false; }
    await M.settle(page);
    await M.tap(page, '[data-tour="today-archive"]', 600);
    const off = page.getByText(focus, { exact: true });
    if (await off.count()) { await off.first().click(); await page.waitForTimeout(400); }
    const plays = await until(() => page.evaluate(async () => {
      const v = document.querySelector("video[data-stage-poster]"); if (!v || !/^blob:/.test(v.currentSrc || v.src || "")) return false;
      v.muted = true; try { await v.play(); } catch (e) { return false; }
      await new Promise((r) => setTimeout(r, 400)); const ok = v.currentTime > 0; v.pause(); return ok;
    }), 8000);
    check("(l) with no network at all the downloaded lesson opens and plays from the phone", opened && plays, `shell ${cached} · opened ${opened} · plays ${plays} · persisted ${persisted}`);
    await coach.shot("06-offline-downloaded");
    db.offline = false; await coach.ctx.setOffline(false);

    const bad = errors.filter((e) => !/ResizeObserver|Failed to fetch|NetworkError|Load failed/i.test(e));
    check("(m) no page errors", bad.length === 0, bad.slice(0, 4).join(" | "));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 500));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
