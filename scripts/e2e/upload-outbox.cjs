/* THE OUTBOX: A CLIP ON ITS WAY UP SURVIVES THE APP BEING CLOSED (5 December).
   A file attached to a lesson lived only in the tab's memory until it had
   landed. A reload, a dead battery or a phone that put the app away
   mid-upload left the lesson logged with no clip and nothing said — and a
   clip filmed in the app was gone for good. Each file is kept on the phone
   now (IndexedDB, the offline store's `outbox`) until it has landed, and
   the next open sends what is still there.

   (a) a clip refused when the lesson is logged: the strip says why; after a
       reload, with the refusal lifted, it goes up by itself — one file on
       the lesson, one object in the bucket, nothing left in the outbox
   (b) the app reloaded while the clip was still going up: sent again on the
       next open, under the same path, landed once
   (c) the file went up and its answer was lost: Retry writes the row and
       sends no second copy
   (d) Dismiss on a failed file takes it off the phone: the next open sends
       nothing
   (e) a file whose lesson has since been deleted is let go
   (f) somebody else signing in on the same phone is sent nothing of it
   (g) an ordinary upload leaves nothing behind
   (h) a newer build on the server does not reload the app while a file is
       still going up; with nothing going up it does
   (i) a file refused for want of room says Storage is full, not too big

   Usage: node upload-outbox.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4387), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17" };
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  M.addLesson(db, { coachId: IDS.coach, playerId: IDS.adult, date: "2026-09-20", focus: "Short game", notes: "Keep it low.", unread: false });
  return db;
}
const TOO_BIG = () => ({ status: 413, body: { statusCode: "413", error: "Payload too large", message: "The object exceeded the maximum allowed size" } });

const { check, summary } = M.checker("upload-outbox");
const until = async (fn, ms = 12000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await new Promise((r) => setTimeout(r, 200)); } return !!(await fn()); };
/* what the phone's outbox holds: the keys, each with its lesson and its path */
const outbox = (page) => page.evaluate(() => new Promise((res) => {
  const r = indexedDB.open("nosca-offline"); r.onerror = () => res(null);
  r.onsuccess = () => { try { const t = r.result.transaction("outbox", "readonly"); const g = t.objectStore("outbox").getAll();
    g.onsuccess = () => { res((g.result || []).map((x) => ({ key: x.key, owner: x.owner, lessonId: x.lessonId, path: x.path, name: x.name, hasBlob: !!x.blob }))); r.result.close(); }; g.onerror = () => res(null); } catch (e) { res(null); } };
})).catch(() => null);
const clipUps = (db) => db.uploads.filter((u) => u.bucket === "media" && /\.mov$/.test(u.path));
const clipObjects = (db) => Object.keys(db.files.media).filter((p) => /\.mov$/.test(p));
const clipRows = (db) => db.media.filter((m) => /\.mov$/.test(m.storage_path));

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const open = async (db, role = "coach", ctx0 = null) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = ctx0 || await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(`${role}: ${String(e.message || e)}`));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { ctx, page, text: () => M.rootText(page), shot };
  };
  const { tap } = M;
  /* log a lesson for Cian with one clip attached, named as an iPhone names it */
  const logWithClip = async (page, note) => {
    await tap(page, '[data-tour="quick"]', 900); await tap(page, '[data-tour="quick-log"]', 900);
    await page.locator('button[aria-label="Cian Murphy"]').first().click(); await page.waitForTimeout(500);
    await page.getByRole("button", { name: "Chipping", exact: true }).click(); await page.waitForTimeout(300);
    await page.fill('textarea[placeholder="Notes"]', note);
    await page.locator('input[type="file"]').first().setInputFiles([{ name: "swing.mov", mimeType: "video/quicktime", buffer: M.MP4 }]);
    await page.waitForTimeout(600);
    await page.getByRole("button", { name: "Log it", exact: true }).click(); await page.waitForTimeout(2600);
    /* the burst waits for a tap while it has a rating to offer */
    await page.locator('[aria-live="polite"]').first().click({ position: { x: 20, y: 20 } }).catch(() => {}); await page.waitForTimeout(900);
  };
  const strip = async (page) => M.norm(await page.locator('[data-tour="upload-status"]').innerText().catch(() => ""));
  const reload = async (page) => { await page.reload({ waitUntil: "networkidle" }); await M.settle(page); };

  try {
    /* ---------- (a) refused, then the app is reopened ---------- */
    {
      const db = freshDb(); db.failUpload = (p) => (/\.mov$/.test(p) ? TOO_BIG() : null);
      const { ctx, page, shot } = await open(db);
      await logWithClip(page, "A clip that will not go up.");
      const lesson = db.lessons.find((l) => l.notes === "A clip that will not go up.");
      const s1 = await strip(page); const box1 = await outbox(page); await shot("a1-refused");
      check("(a) a clip refused when the lesson is logged: the lesson is written, the strip says the file did not upload and why, with Retry",
        !!lesson && /1 file didn't upload/.test(s1) && /Retry/.test(s1) && /swing\.mov: Too big/.test(s1) && clipRows(db).length === 0, s1);
      check("(a2) …and the file is kept on the phone for that lesson, under the path it was sent to", !!box1 && box1.length === 1 && box1[0].lessonId === (lesson && lesson.id) && box1[0].owner === IDS.coach && box1[0].hasBlob && clipUps(db).length === 1 && box1[0].path === clipUps(db)[0].path, JSON.stringify(box1));
      db.failUpload = null;
      await reload(page);
      const landed = await until(() => clipRows(db).length === 1);
      await page.waitForTimeout(700); await shot("a3-reopened");
      const rows = clipRows(db), ups = clipUps(db);
      check("(a3) reopened with the refusal lifted, the clip goes up by itself: one file on the lesson, as a video, under the same path, one object in the bucket",
        landed && rows.length === 1 && rows[0].lesson_id === lesson.id && rows[0].kind === "video" && clipObjects(db).length === 1 && ups.length === 2 && ups[1].path === ups[0].path && rows[0].storage_path === ups[0].path,
        `${rows.length} rows · ${clipObjects(db).length} objects · ${ups.map((u) => `${u.path.split("/").pop()}${u.refused ? " refused" : ""}`).join(" | ")}`);
      check("(a4) …and nothing is left in the outbox", await until(async () => { const b = await outbox(page); return !!b && b.length === 0; }, 6000), JSON.stringify(await outbox(page)));
      await reload(page); await page.waitForTimeout(1500);
      check("(a5) a further open sends nothing more", clipUps(db).length === 2 && clipRows(db).length === 1, `${clipUps(db).length} uploads, ${clipRows(db).length} rows`);
      await ctx.close();
    }

    /* ---------- (b) reloaded mid-upload ---------- */
    {
      const db = freshDb(); db.hangUpload = (p) => /\.mov$/.test(p);
      const { ctx, page, shot } = await open(db);
      await logWithClip(page, "Put away mid-upload.");
      const lesson = db.lessons.find((l) => l.notes === "Put away mid-upload.");
      const s1 = await strip(page); await shot("b1-uploading");
      check("(b) while the clip is going up the strip says Uploading, and the lesson is already written", !!lesson && /Uploading 1 file/.test(s1) && clipRows(db).length === 0 && clipObjects(db).length === 0, s1);
      db.hangUpload = null;
      await reload(page);
      const landed = await until(() => clipRows(db).length === 1);
      const ups = clipUps(db), rows = clipRows(db);
      check("(b2) the app reloaded mid-upload sends the clip again on the next open: landed once, on its lesson, under the path it first took",
        landed && rows.length === 1 && rows[0].lesson_id === lesson.id && clipObjects(db).length === 1 && ups.length === 2 && ups[0].hung && ups[1].path === ups[0].path,
        `${rows.length} rows · ${clipObjects(db).length} objects · ${ups.map((u) => `${u.path.split("/").pop()}${u.hung ? " hung" : ""}`).join(" | ")}`);
      check("(b3) …and the coach's lesson page shows it: the lesson reads one clip", await until(() => { const v = M.lessonsView(db).find((l) => l.id === lesson.id); return !!v && v.videos === 1; }, 4000), JSON.stringify(M.lessonsView(db).map((l) => l.videos)));
      check("(b4) …with the outbox empty", await until(async () => { const b = await outbox(page); return !!b && b.length === 0; }, 6000), JSON.stringify(await outbox(page)));
      await ctx.close();
    }

    /* ---------- (c) the file went up, the answer did not come back ---------- */
    {
      const db = freshDb(); let lost = false; db.uploadLostResponse = (p) => { if (lost || !/\.mov$/.test(p)) return false; lost = true; return true; };
      const { ctx, page, shot } = await open(db);
      await logWithClip(page, "The answer was lost.");
      const s1 = await strip(page); await shot("c1-lost");
      check("(c) the file went up and its answer was lost: the strip says it did not upload — the connection dropped — and the bucket holds it", /1 file didn't upload/.test(s1) && /connection dropped/i.test(s1) && clipObjects(db).length === 1 && clipRows(db).length === 0, s1);
      await page.locator('[data-tour="upload-retry"]').click();
      const landed = await until(() => clipRows(db).length === 1);
      await page.waitForTimeout(600);
      const ups = clipUps(db);
      check("(c2) Retry writes its row and sends no second copy: one object, one row, the path it first took",
        landed && clipObjects(db).length === 1 && clipRows(db).length === 1 && clipRows(db)[0].storage_path === ups[0].path && new Set(ups.map((u) => u.path)).size === 1,
        `${clipRows(db).length} rows · ${clipObjects(db).length} objects · paths ${[...new Set(ups.map((u) => u.path.split("/").pop()))].join(" | ")}`);
      check("(c3) …the strip no longer says anything failed", !/didn't upload/.test(await strip(page)), await strip(page));
      await ctx.close();
    }

    /* ---------- (d) Dismiss takes it off the phone ---------- */
    {
      const db = freshDb(); db.failUpload = (p) => (/\.mov$/.test(p) ? TOO_BIG() : null);
      const { ctx, page } = await open(db);
      await logWithClip(page, "Given up on.");
      await until(async () => { const b = await outbox(page); return !!b && b.length === 1; }, 5000);
      await page.locator('[data-tour="upload-dismiss"]').click(); await page.waitForTimeout(700);
      const after = await outbox(page);
      db.failUpload = null; const n0 = clipUps(db).length;
      await reload(page); await page.waitForTimeout(2000);
      check("(d) Dismiss on a failed file takes it off the phone, and the next open sends nothing", !!after && after.length === 0 && clipUps(db).length === n0 && clipRows(db).length === 0, `${JSON.stringify(after)} · uploads ${n0}→${clipUps(db).length}`);
      await ctx.close();
    }

    /* ---------- (e) its lesson gone, (f) somebody else on the same phone ---------- */
    {
      const db = freshDb(); db.failUpload = (p) => (/\.mov$/.test(p) ? TOO_BIG() : null);
      const { ctx, page } = await open(db);
      await logWithClip(page, "For another account's eyes.");
      await until(async () => { const b = await outbox(page); return !!b && b.length === 1; }, 5000);
      db.failUpload = null; const n0 = clipUps(db).length;
      /* the player signs in on the same phone: the coach's file is not theirs to send */
      await page.close();
      const p2 = await ctx.newPage(); await M.attach(p2, db);
      p2.on("pageerror", (e) => errors.push(`adult: ${String(e.message || e)}`));
      await M.injectSession(p2, M.session(Object.values(db.users).find((x) => x.id === IDS.adult), db));
      await p2.goto(BASE, { waitUntil: "networkidle" }); await M.settle(p2); await p2.waitForTimeout(1800);
      const kept = await outbox(p2);
      check("(f) somebody else signing in on the same phone is sent nothing of it: no upload, the coach's file still kept for the coach", clipUps(db).length === n0 && !!kept && kept.length === 1 && kept[0].owner === IDS.coach, `uploads ${n0}→${clipUps(db).length} · ${JSON.stringify(kept)}`);
      await p2.close();
      /* the coach's lesson is deleted before they come back: the file has nowhere to go */
      const lesson = db.lessons.find((l) => l.notes === "For another account's eyes.");
      db.lessons.splice(db.lessons.indexOf(lesson), 1);
      const p3 = await ctx.newPage(); await M.attach(p3, db);
      await M.injectSession(p3, M.session(Object.values(db.users).find((x) => x.id === IDS.coach), db));
      await p3.goto(BASE, { waitUntil: "networkidle" }); await M.settle(p3);
      const gone = await until(async () => { const b = await outbox(p3); return !!b && b.length === 0; }, 6000);
      check("(e) a file whose lesson has since been deleted is let go: nothing sent, nothing kept", gone && clipUps(db).length === n0 && clipRows(db).length === 0, `uploads ${n0}→${clipUps(db).length} · ${JSON.stringify(await outbox(p3))}`);
      await ctx.close();
    }

    /* ---------- (g) an ordinary upload ---------- */
    {
      const db = freshDb();
      const { ctx, page } = await open(db);
      await logWithClip(page, "Nothing in the way.");
      const landed = await until(() => clipRows(db).length === 1);
      check("(g) an ordinary upload lands once and leaves nothing behind on the phone", landed && clipUps(db).length === 1 && clipObjects(db).length === 1 && (await until(async () => { const b = await outbox(page); return !!b && b.length === 0; }, 6000)), `${clipUps(db).length} uploads · ${JSON.stringify(await outbox(page))}`);
      await ctx.close();
    }

    /* ---------- (i) no room in the project's storage ---------- */
    {
      const db = freshDb(); db.failUpload = (p) => (/\.mov$/.test(p) ? { status: 400, body: { statusCode: "400", error: "quota_exceeded", message: "Storage quota exceeded" } } : null);
      const { ctx, page } = await open(db);
      await logWithClip(page, "No room left.");
      const s1 = await strip(page);
      check("(i) a file refused for want of room says Storage is full — never that the file is too big", /swing\.mov: Storage is full/.test(s1) && !/Too big/.test(s1), s1);
      await ctx.close();
    }

    /* ---------- (h) a newer build waits for the upload ---------- */
    {
      const db = freshDb(); db.hangUpload = (p) => /\.mov$/.test(p);
      const { ctx, page } = await open(db);
      let mode = "same";
      await page.route("**/version.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ built: mode === "newer" ? "2999-01-01T00:00:00.000Z" : "2000-01-01T00:00:00.000Z" }) }));
      await logWithClip(page, "A deploy lands mid-upload.");
      mode = "newer";
      const navs = []; page.on("framenavigated", (f) => { if (f === page.mainFrame()) navs.push(f.url()); });
      await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
      await page.waitForTimeout(2500);
      check("(h) a newer build does not reload the app while a file is still going up", navs.length === 0 && /Uploading 1 file/.test(await strip(page)), `${navs.length} reloads · ${await strip(page)}`);
      await ctx.close();
    }
    {
      /* …and with nothing going up, the same return to the front does take the new build (the guard is the upload's alone) */
      const db = freshDb();
      const { ctx, page } = await open(db);
      await page.route("**/version.json*", (r) => r.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ built: "2999-01-01T00:00:00.000Z" }) }));
      const navs = []; page.on("framenavigated", (f) => { if (f === page.mainFrame()) navs.push(f.url()); });
      await page.evaluate(() => { document.dispatchEvent(new Event("visibilitychange")); window.dispatchEvent(new Event("focus")); });
      await page.waitForTimeout(2500);
      check("(h2) …and with nothing going up the same return takes the new build", navs.length >= 1, `${navs.length} reloads`);
      await ctx.close();
    }

    check("(z) no page errors", errors.filter((e) => !/vibrate/.test(e)).length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    console.log("RUN ERROR", e && e.stack || e); check("run completed", false, String(e && e.message || e));
  } finally { await browser.close(); M.stopServer(server); }
  const out = summary();
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(out, null, 2));
  process.exit(0);
})();
