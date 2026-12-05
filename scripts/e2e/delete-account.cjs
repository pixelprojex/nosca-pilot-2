/* ACCOUNT DELETION, end to end: You → Account (the first row) → Delete account →
   wrong password refused → right password: files removed by full path
   from both buckets, delete_my_account called, signed out, landing.
   Usage: node delete-account.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4197), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const UID = "00000000-0000-4000-8000-00000000c0ac";
const LESSON_A = "10000000-0000-4000-8000-0000000000aa", LESSON_B = "10000000-0000-4000-8000-0000000000bb";
const MANY = 130;
function freshDb() {
  const db = M.emptyDb();
  M.addUser(db, { id: UID, email: "coach@t.ie" });
  M.addProfile(db, { id: UID, role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", avatar: `${UID}/avatar-1725000000000.jpg` });
  M.addLesson(db, { id: LESSON_A, coachId: UID, date: "2026-08-20", focus: "Putting", groupName: "Tuesday group" });
  M.addLesson(db, { id: LESSON_B, coachId: UID, date: "2026-08-27", focus: "Driving", groupName: "Tuesday group" });
  M.addMedia(db, { lessonId: LESSON_A, kind: "video", path: `${UID}/${LESSON_A}/1-clip.mp4` });
  M.addMedia(db, { lessonId: LESSON_A, kind: "audio", path: `${UID}/${LESSON_A}/2-note.m4a` });
  M.addMedia(db, { lessonId: LESSON_B, kind: "photo", path: `${UID}/${LESSON_B}/3-photo.jpg` });
  db.files.avatars[`${UID}/avatar-1725000000000.jpg`] = { size: 10 };
  /* A HUNDRED AND THIRTY MORE LESSONS, A CLIP AND ITS POSTER ON EACH (5 December). A storage listing answers a
     hundred entries unless asked for more (the mock's does too), and the delete asked once: every folder past
     the hundredth kept its files after the account had gone. */
  for (let i = 0; i < MANY; i++) {
    const id = `11000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
    M.addLesson(db, { id, coachId: UID, date: "2026-07-01", focus: "Chipping", groupName: "Tuesday group" });
    M.addMedia(db, { lessonId: id, kind: "video", path: `${UID}/${id}/1-clip.mp4` });
    db.files.media[`${UID}/${id}/1-clip.mp4.jpg`] = { size: 10 };
  }
  return db;
}
const { check, summary } = M.checker("delete-account");

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  try {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
    const page = await ctx.newPage(); const errors = []; page.on("pageerror", (e) => errors.push(String(e.message || e)));
    await M.attach(page, db);
    await M.injectSession(page, M.session(db.users["coach@t.ie"], db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const text = () => M.rootText(page);
    /* WHAT THE PHONE KEEPS OF THE ACCOUNT (5 December): the last load, and the keys filed under the account's id —
       here the view it opens on, and a coach's notes on players where the project has no column for them */
    await page.evaluate((id) => { localStorage.setItem(`nosca.view.${id}`, "list"); localStorage.setItem(`nosca.notes.${id}`, JSON.stringify({ someone: "Left-handed. Nervous on the first tee." })); localStorage.setItem("nosca.ui.reduceMotion", "false"); }, UID);
    const kept = () => page.evaluate((id) => new Promise((res) => {
      const keys = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.endsWith(`.${id}`)) keys.push(k); }
      const r = indexedDB.open("nosca-offline"); r.onerror = () => res({ keys, snap: null });
      r.onsuccess = () => { try { const g = r.result.transaction("snapshots", "readonly").objectStore("snapshots").get(id); g.onsuccess = () => { res({ keys, snap: !!g.result, lessons: g.result && g.result.data ? (g.result.data.lessons || []).length : 0 }); r.result.close(); }; g.onerror = () => res({ keys, snap: null }); } catch (e) { res({ keys, snap: null }); } };
    }), UID);
    let before = null; for (let i = 0; i < 20 && !(before && before.snap); i++) { before = await kept(); if (!before.snap) await page.waitForTimeout(300); }
    check("(k) signed in, the phone keeps the account's last load and the keys under its id", !!before && before.snap === true && before.lessons > 100 && before.keys.length >= 2, JSON.stringify(before));
    /* header avatar → You */
    await M.tap(page, 'button[aria-label="Your profile"]', 800);
    let t = await text();
    /* the first row is the person and opens Account (28 November): it names the rows Account holds, Delete account among them, and no category is called Account */
    check("You opens on the person's own row and its categories: Delete account is not on the first page — it is Account's, the page the first row opens", t.includes("Sign out") && !t.includes("Delete account") && !t.includes("Account & Privacy") && (await page.locator('[data-tour="settings-profile"]').count()) === 1 && (await M.hasSetting(page, "settings-delete")), t.slice(0, 160));
    await M.tap(page, '[data-tour="settings-profile"]', 900);
    t = await text(); await page.screenshot({ path: path.join(outDir, "profile.png") });
    check("Account reached; Delete account row present once, the last thing on the page, under Sign out", /^Account/.test(t.trim()) && (t.match(/Delete account/g) || []).length === 1 && t.indexOf("Sign out") > 0 && t.indexOf("Sign out") < t.indexOf("Delete account") && (await page.locator('[data-tour="settings-delete"]').count()) === 1, t.slice(0, 160));
    await page.locator('[data-tour="profile-delete"]').click(); await page.waitForTimeout(600);
    await page.screenshot({ path: path.join(outDir, "confirm-sheet.png") });
    const pw = page.locator('input[type="password"]');
    check("the confirm sheet asks for the password", (await pw.count()) === 1);
    if (await pw.count()) {
      await pw.first().fill("wrongpass"); await page.locator("div.z-40").getByRole("button", { name: /Delete/ }).last().click(); await page.waitForTimeout(900);
      t = await text();
      check("a wrong password is refused by the server and the account is untouched", db.alive && db.auth.some((a) => a.grant === "password" && a.password === "wrongpass") && /isn't right|not right|wrong/i.test(t) && !db.rpcs.some((r) => r.fn === "delete_my_account"), t.slice(0, 120));
      await pw.first().fill("secret12"); await page.locator("div.z-40").getByRole("button", { name: /Delete/ }).last().click(); await page.waitForTimeout(3000);
      t = await text();
      check("delete_my_account is called with the right password", !db.alive && db.rpcs.some((r) => r.fn === "delete_my_account"), JSON.stringify(db.rpcs.map((r) => r.fn)));
      const gone = db.deletes.filter((d) => d.table === "storage:media").flatMap((d) => d.rows);
      const want = [`${UID}/${LESSON_A}/1-clip.mp4`, `${UID}/${LESSON_A}/2-note.m4a`, `${UID}/${LESSON_B}/3-photo.jpg`];
      check("all three media files were listed by folder and removed by full path", want.every((w) => gone.includes(w)) && Object.keys(db.files.media).length === 0, JSON.stringify(gone));
      const left = Object.keys(db.files.media);
      check(`a coach with more than a hundred lessons leaves no file behind: ${3 + MANY * 2} files in ${2 + MANY} folders, every one removed, a hundred at a time at most`,
        left.length === 0 && gone.length === 3 + MANY * 2 && db.deletes.filter((d) => d.table === "storage:media").every((d) => d.rows.length <= 100), `${left.length} left of ${3 + MANY * 2}, ${gone.length} removed · ${left.slice(0, 2).join(" ")}`);
      const pics = db.deletes.filter((d) => d.table === "storage:avatars").flatMap((d) => d.rows);
      check("the profile picture was removed from the avatars bucket too", pics.includes(`${UID}/avatar-1725000000000.jpg`) && Object.keys(db.files.avatars).length === 0, JSON.stringify(pics));
      check("the storage removals happened before the account call", db.log.findIndex((l) => /DELETE \/storage\/v1\/object\/media/.test(l)) < db.log.findIndex((l) => /rpc\/delete_my_account/.test(l)), db.log.filter((l) => /storage|delete_my/.test(l)).join(" ; "));
      const after = await kept(); const ui = await page.evaluate(() => localStorage.getItem("nosca.ui.reduceMotion"));
      check("(k2) the account gone, the phone keeps nothing of it: no last load, no key under its id — and the phone's own settings are untouched", !!after && after.snap === false && after.keys.length === 0 && ui === "false", `${JSON.stringify(after)} · ui ${ui}`);
      check("signed out", db.log.some((c) => c.includes("/auth/v1/logout")));
      check("back on the landing screen", /Create account/.test(t), t.slice(0, 100));
      await page.screenshot({ path: path.join(outDir, "after-delete.png") });
    }
    check("no page errors", errors.filter((e) => !/vibrate/.test(e)).length === 0, errors.join(" | ").slice(0, 200));
    await ctx.close();
  } catch (e) {
    console.log("RUN ERROR", e && e.stack || e); check("run completed", false, String(e && e.message || e));
  } finally { await browser.close(); M.stopServer(server); }
  const out = summary();
  fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify({ ...out, log: db.log }, null, 2));
  process.exit(0);
})();
