/* CORE LOOP. A session is injected per role against the shared mock
   (mock.cjs): lessons open by id with real media, a lesson log downloads,
   chat is real, attendance and live capture read today's bookings, the
   wizard logs a lesson with a typed note — and, since families and
   requests: the coach's player file lists that player's real lessons, and
   attached files upload in parallel with a status strip that names a
   refused file and retries it.
   Usage: node core-loop.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4193), BASE = `http://localhost:${PORT}`, SB = M.SB;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17", parent: "00000000-0000-4000-8000-000000pa4e07", junior: "00000000-0000-4000-8000-00000000c41d" };
const FAM = "fa000000-0000-4000-8000-00000000fa01";
const LESSON = { new: "10000000-0000-4000-8000-00000000ae01", old: "10000000-0000-4000-8000-00000000ae02", jun: "10000000-0000-4000-8000-00000000ae03" };
const TODAY = M.ymd(new Date());

function freshDb() {
  const db = M.emptyDb();
  M.addUser(db, { id: IDS.coach, email: "coach@t.ie" }); M.addUser(db, { id: IDS.adult, email: "adult@t.ie" });
  M.addUser(db, { id: IDS.parent, email: "parent@t.ie" }); M.addUser(db, { id: IDS.junior, email: "junior@t.ie" });
  M.addFamily(db, { id: FAM, code: "KEL7Y2", createdBy: IDS.parent });
  M.addProfile(db, { id: IDS.coach, role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M" });
  M.addProfile(db, { id: IDS.adult, role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  M.addProfile(db, { id: IDS.parent, role: "player", name: "Orla Kelly", type: "parent", familyId: FAM });
  M.addProfile(db, { id: IDS.junior, role: "player", name: "Saoirse Kelly", type: "junior", coachId: IDS.coach, familyId: FAM, dob: "2013-09-09" });
  M.addLesson(db, { id: LESSON.new, coachId: IDS.coach, playerId: IDS.adult, date: "2026-09-01", focus: "Short game", subs: ["Chipping"], notes: "Cleaner contact from the fringe." });
  M.addLesson(db, { id: LESSON.old, coachId: IDS.coach, playerId: IDS.adult, date: "2026-08-20", focus: "Putting", subs: ["Lag putting"], notes: "Pace on the long ones first." });
  M.addLesson(db, { id: LESSON.jun, coachId: IDS.coach, playerId: IDS.junior, date: "2026-08-28", focus: "Grip", notes: "Left hand a touch stronger." });
  M.addMedia(db, { lessonId: LESSON.old, kind: "video", path: `${IDS.coach}/${LESSON.old}/1-swing.mp4`, createdAt: "2026-08-20T10:01:00Z" });
  M.addMedia(db, { lessonId: LESSON.old, kind: "audio", path: `${IDS.coach}/${LESSON.old}/2-note.webm`, createdAt: "2026-08-20T10:02:00Z" });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.adult, senderId: IDS.coach, body: "See you Tuesday at nine.", readAt: "2026-09-01T09:00:00Z", createdAt: "2026-09-01T08:00:00Z" });
  M.addMessage(db, { coachId: IDS.coach, playerId: IDS.adult, senderId: IDS.adult, body: "Grand, thanks Niamh.", createdAt: "2026-09-01T08:30:00Z" });
  /* hours, so the diary draws the day and a register can be reached from a row */
  M.setPrefs(db, IDS.coach, { availability: M.weekOf(["9:00 am", "10:30 am", "4:00 pm"], [0, 1, 2, 3, 4, 5, 6]) });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: TODAY, time: "9:00 am" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.junior, date: TODAY, time: "10:30 am" });
  M.addBooking(db, { coachId: IDS.coach, playerId: IDS.adult, date: TODAY, time: "4:00 pm", status: "requested" });
  /* the one file the storage refuses, once */
  db.failUpload = (p) => (/-big-clip\.mp4$/.test(p) && !db.refusedOnce ? (db.refusedOnce = true, {}) : null);
  return db;
}

const allowedFor = { coach: ["Niamh Byrne", "Cian Murphy", "Saoirse Kelly", "Orla Kelly", "QW7X2M"], adult: ["Cian Murphy", "Niamh Byrne"], parent: ["Orla Kelly", "Saoirse Kelly", "Niamh Byrne"], junior: ["Saoirse Kelly", "Orla Kelly", "Niamh Byrne"] };
/* THE FILE IS THE APP'S WHITE PAGE (11 December, the design audit): its colours only the app's neutral ink and greys,
   no capitals spaced out, and the name a word in its prose — it was a cream page with warm greys and spaced capitals */
const NEUTRAL_INK = ["#FFFFFF", "#1C1C1E", "#5F5F65", "#6E6E73", "#EBEBF0"];
const fileLook = (h) => {
  const cols = [...new Set((h.match(/#[0-9A-Fa-f]{6}\b/g) || []).map((c) => c.toUpperCase()))];
  return { white: /body\{[^}]*background:#FFFFFF/.test(h), other: cols.filter((c) => !NEUTRAL_INK.includes(c)),
           shout: /text-transform|letter-spacing:\s*(0?\.\d*[1-9]|[1-9])|rgba\(/i.test(h), name: /Saved from Nosca/.test(h) && !/NOSCA/.test(h) };
};
const plainPage = (lk) => lk.white && lk.other.length === 0 && !lk.shout && lk.name;
const { check, results, summary } = M.checker("core-loop");
const leaks = [];

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errorsByRole = {};
  const boot = async (role, db = freshDb()) => {
    const u = Object.values(db.users).find((x) => x.id === IDS[role]);
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true, acceptDownloads: true });
    const page = await ctx.newPage();
    /* the day is real but the hour is pinned to 08:00, so the two morning bookings are always still ahead and the register offers both */
    await page.clock.setFixedTime(new Date(`${TODAY}T08:00:00`)); await M.attach(page, db);
    errorsByRole[role] = errorsByRole[role] || []; page.on("pageerror", (e) => errorsByRole[role].push(String(e.message || e)));
    await M.injectSession(page, M.session(u, db));
    await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
    const text = () => M.rootText(page);
    const leak = async (label) => { const tx = await text(); for (const s of M.SEEDED) if (tx.includes(s) && !(allowedFor[role] || []).includes(s)) leaks.push({ role, screen: label, seeded: s }); return tx; };
    const shot = (name) => page.screenshot({ path: path.join(outDir, `${name}.png`) });
    return { db, ctx, page, text, leak, shot };
  };
  const { tap, byText } = M;

  try {
    /* ---------- (a)+(b) adult player: second lesson, real media, download ---------- */
    {
      const { db, ctx, page, text, leak, shot } = await boot("adult");
      await leak("adult home"); await shot("adult-home");
      await tap(page, '[aria-label="Home"], [aria-label="Lessons"]');
      if (await page.locator('[aria-label="List"]').count()) await tap(page, '[aria-label="List"]', 800);
      const listText = await leak("adult lessons list"); await shot("adult-lessons");
      check("(a) list shows both lessons, newest first", /Short game.*Putting/.test(listText), listText.slice(0, 200));
      await page.locator("button", { hasText: "20 AUG" }).first().click(); await page.waitForTimeout(1200);
      const t1 = await leak("adult lesson (second)"); await shot("adult-lesson-putting");
      check("(a) opened the SECOND lesson (Putting), not the newest", /Putting/.test(t1) && t1.includes("Pace on the long ones first.") && !t1.includes("Cleaner contact"), t1.slice(0, 240));
      const vid = page.locator("video[playsinline]");
      await vid.first().waitFor({ timeout: 8000 }).catch(() => {});
      const vsrc = (await vid.count()) ? await vid.first().getAttribute("src") : null;
      check("(a) a real <video playsinline> with the signed URL, no browser chrome at rest", !!vsrc && vsrc.includes(`${SB}/storage/v1/object/sign/media/`) && vsrc.includes("1-swing.mp4") && (await vid.first().getAttribute("playsinline")) !== null, String(vsrc));
      const pill = page.getByRole("button", { name: "Voice note" });
      /* since 29 November a voice note is in its own list under the clips, never a thumbnail among them */
      check("(a) the voice note in its own list, not a thumbnail among the clips", (await page.locator('[data-tour="lesson-voice"]').count()) === 1 && (await pill.count()) === 0);
      if (await pill.count()) { await pill.first().click(); await page.waitForTimeout(500); }
      const aud = page.locator("audio[controls]");
      const asrc = (await aud.count()) ? await aud.first().getAttribute("src") : null;
      check("(a) a real <audio controls> for the voice note", !!asrc && asrc.includes("2-note.webm"), String(asrc));
      check("(a) signed URLs were requested once per lesson (cached)", db.posts.filter((x) => x.table === "sign").length === 1, JSON.stringify(db.posts.filter((x) => x.table === "sign").map((x) => x.rows)));
      await shot("adult-lesson-audio");
      /* the foot's Download saves the lesson onto the phone, every part of it; the file leaves through the sheet */
      await page.locator('[data-tour="lesson-save"]').first().click();
      await page.waitForSelector('[data-tour="lesson-save"][data-download="saved"]', { timeout: 15000 }).catch(() => {});
      const footWord = await page.locator('[data-tour="lesson-save"]').first().innerText();
      check("(b) Download saves the lesson onto the phone: the foot reads Downloaded with its size", /Downloaded · \d+ (KB|MB)/.test(footWord), footWord);
      await page.locator('[data-tour="lesson-save"]').first().click(); await page.waitForTimeout(600);
      check("(b) the downloaded lesson's foot opens its sheet, with no Open on the lesson itself", (await page.locator('[data-tour="download-sheet"]').count()) === 1 && (await page.locator('[data-tour="download-sheet"]').getByRole("button", { name: "Open" }).count()) === 0, (await text()).slice(-160));
      const [dl] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.getByRole("button", { name: "Share as a file" }).first().click()]);
      const file = dl ? await dl.path() : null; const html = file ? fs.readFileSync(file, "utf8") : "";
      check("(b) Share as a file fires a download of an .html file", !!dl && /\.html$/.test(dl.suggestedFilename()), dl ? dl.suggestedFilename() : "no download");
      check("(b) the file carries the lesson's focus, notes, coach and media links", html.includes("Putting") && html.includes("Pace on the long ones first.") && html.includes("Niamh Byrne") && html.includes("1-swing.mp4") && html.includes("Voice note"), html.slice(0, 200));
      check("(b) the file carries no seeded text", !M.SEEDED.some((s) => html.includes(s)), M.SEEDED.filter((s) => html.includes(s)).join(","));
      check("(b) …and it is the app's white page: the neutral ink and greys alone, its labels in sentence case, Nosca a word in its prose", plainPage(fileLook(html)), JSON.stringify(fileLook(html)));
      if (dl) fs.copyFileSync(file, path.join(outDir, "lesson-log.html"));
      await page.waitForTimeout(600);
      check("(1) the opened lesson has a Back control (pop is wired)", (await page.locator('[aria-label="Back"]').count()) === 1);
      await shot("adult-after-download");
      /* You → Lesson logs */
      await tap(page, '[aria-label="Back"]'); await tap(page, '[aria-label="Your profile"]');
      /* a player's pill opens the switcher; Settings is a row on it */
      if (await page.locator('[data-tour="sheet-settings"]').count()) await tap(page, '[data-tour="sheet-settings"]', 800);
      await M.toSetting(page, "settings-lessonlogs"); await byText(page, "Lesson logs").click(); await page.waitForTimeout(700);
      const t2 = await leak("adult lesson logs"); await shot("adult-lesson-logs");
      check("(b) You → Lesson logs lists the person's lessons with a disc each — Putting's already a tick", t2.includes("Short game") && t2.includes("Putting") && (await page.getByRole("button", { name: "Downloaded Putting" }).count()) === 1 && (await page.getByRole("button", { name: "Download Short game" }).count()) === 1, t2.slice(0, 200));
      await page.getByRole("button", { name: "Download Short game" }).click();
      await page.waitForSelector('button[aria-label="Downloaded Short game"]', { timeout: 15000 }).catch(() => {});
      check("(b) a Download from the list saves that lesson onto the phone", (await page.getByRole("button", { name: "Downloaded Short game" }).count()) === 1, (await text()).slice(0, 160));
      await page.getByRole("button", { name: "Downloaded Short game" }).click(); await page.waitForTimeout(600);
      const [dl2] = await Promise.all([page.waitForEvent("download", { timeout: 8000 }).catch(() => null), page.getByRole("button", { name: "Share as a file" }).first().click()]);
      const html2 = dl2 ? fs.readFileSync(await dl2.path(), "utf8") : "";
      check("(b) Share as a file from the list makes the right file", html2.includes("Short game") && html2.includes("Cleaner contact from the fringe."), dl2 ? dl2.suggestedFilename() : "no download");
      await page.waitForTimeout(400);
      /* adult Chat: the coach, real thread */
      await tap(page, '[aria-label="Back"]'); await tap(page, '[aria-label="Chat"]');
      const t3 = await leak("adult chat"); await shot("adult-chat");
      check("(c) adult Chat lists their coach only", t3.includes("Niamh Byrne") && t3.includes("Grand, thanks Niamh."), t3.slice(0, 200));
      await byText(page, "Niamh Byrne").click(); await page.waitForTimeout(900);
      const t4 = await leak("adult thread");
      check("(c) adult thread shows the real messages, no canned reply", t4.includes("See you Tuesday at nine.") && !t4.includes("No problem, I'll sort it"), t4.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (c) coach chat, (d) attendance, (e) log a lesson, (g) the player file, (h) uploads ---------- */
    {
      const { db, ctx, page, text, leak, shot } = await boot("coach");
      await leak("coach today"); await shot("coach-today");
      await tap(page, '[aria-label="Chat"]');
      const t1 = await leak("coach chat"); await shot("coach-chat");
      /* conversations only: the plus offers the rest of the roster, and everyone at once */
      check("(c) coach Chat lists the conversations, not the whole roster", t1.includes("Cian Murphy") && t1.includes("Grand, thanks Niamh.") && !t1.includes("Saoirse Kelly"), t1.slice(0, 200));
      await tap(page, '[data-tour="chat-new"]', 500);
      const tn = await text();
      check("(c) the plus offers Everyone and every player on the roster", tn.includes("Everyone") && tn.includes("Cian Murphy") && tn.includes("Saoirse Kelly"), tn.slice(0, 200));
      /* a sheet closes by tapping outside it, the way a coach closes one */
      await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 } }); await page.waitForTimeout(600);
      await byText(page, "Cian Murphy").click(); await page.waitForTimeout(1000);
      const t2 = await leak("coach thread"); await shot("coach-thread");
      check("(c) opening the thread shows the mocked messages", t2.includes("See you Tuesday at nine.") && t2.includes("Grand, thanks Niamh."), t2.slice(0, 200));
      /* the thread's own unread lines by id (since 11 December a thread is one coach's, so "every line to this
         player" would read another coach's too), and never the reader's own: or=(sender_id.is.null,sender_id.neq.<me>),
         a line with no sender now being a parent's whose account has gone — the mock reads the or as PostgREST does */
      const patch = db.patches.find((x) => x.table === "messages" && x.body && x.body.read_at);
      const theirs = db.messages.find((m) => m.sender_id === IDS.adult && m.body === "Grand, thanks Niamh.");
      const q = patch ? decodeURIComponent(patch.query) : "";
      check("(c) read_at patched for the other side's unread message: that line by its id, never the coach's own, and it reads read",
        !!patch && patch.n === 1 && !!theirs && q.includes(`id=in.(${theirs.id})`) && q.includes(`or=(sender_id.is.null,sender_id.neq.${IDS.coach})`) && !!theirs.read_at
          && (db.messages.find((m) => m.body === "See you Tuesday at nine.") || {}).read_at === "2026-09-01T09:00:00Z",
        patch ? `${q} · n=${patch.n} · read_at=${theirs && theirs.read_at}` : "no PATCH");
      await page.fill('input[placeholder="Message"]', "Bring a wedge on Saturday.");
      await tap(page, '[aria-label="Send"]'); await page.waitForTimeout(1200);
      const post = db.posts.find((x) => x.table === "messages");
      const r = post && post.rows[0];
      check("(c) send posts to /rest/v1/messages with the right ids", !!r && r.coach_id === IDS.coach && r.player_id === IDS.adult && r.sender_id === IDS.coach && r.body === "Bring a wedge on Saturday.", JSON.stringify(r));
      const t3 = await text();
      check("(c) the sent message appears from the database, no canned reply", t3.includes("Bring a wedge on Saturday.") && !t3.includes("Grand, that works."), t3.slice(-200));
      check("(c) the message trigger told the player (kind message, screen thread)", db.notifications.some((n) => n.user_id === IDS.adult && n.kind === "message" && n.data.screen === "thread" && n.data.id === IDS.adult), JSON.stringify(db.notifications.slice(-1)));
      await shot("coach-thread-sent");
      /* Message everyone */
      await tap(page, '[aria-label="Back"]');
      await tap(page, '[data-tour="chat-new"]'); await page.waitForTimeout(400);
      await byText(page, "Everyone").click(); await page.waitForTimeout(600);
      await page.fill('textarea[placeholder="Message"]', "Range is closed Friday.");
      await page.getByRole("button", { name: "Send", exact: true }).click(); await page.waitForTimeout(1200);
      const bc = db.posts.filter((x) => x.table === "messages").pop();
      check("(c) Message everyone posts one row per roster player", !!bc && bc.rows.length === 2 && bc.rows.every((x) => x.sender_id === IDS.coach && x.body === "Range is closed Friday.") && new Set(bc.rows.map((x) => x.player_id)).size === 2, JSON.stringify(bc && bc.rows.map((x) => x.player_id)));

      /* (d) attendance, reached the way a coach reaches it: the diary
         row for the lesson, then Register on its peek sheet */
      await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 }, timeout: 4000 }).catch(() => {});
      await page.waitForTimeout(500);
      await tap(page, '[aria-label="Diary"]');
      await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).first().dispatchEvent("click"); await page.waitForTimeout(800);
      await tap(page, '[data-tour="peek-register"]', 900);
      const t4 = await leak("coach attendance"); await shot("coach-attendance");
      /* Register on a lesson opens that lesson's register — no second
         pick. Its way back goes to the day's list, the sheet's own
         Register · Today, and says so: "Today" (24 November; it read "All
         lessons", the archive's name, which it never opened). */
      const sheet4 = await page.locator("[data-sheet]").first().innerText();
      const back4 = page.locator('[data-sheet] [data-tour="register-back"]');
      check("(d) Register on a lesson opens that lesson's roll, already chosen, its way back reading Today", sheet4.includes("Cian Murphy") && sheet4.includes("9:00 am") && sheet4.includes("Present") && (await back4.count()) === 1 && M.norm(await back4.innerText()) === "Today" && !sheet4.includes("All lessons"), sheet4.slice(0, 240));
      await back4.first().click(); await page.waitForTimeout(500);
      const sheet4b = await page.locator("[data-sheet]").first().innerText();
      /* a lesson merely asked for is answered in the diary, so 4:00 pm
         is not on the day's register list */
      check("(d) Today lists today's real confirmed bookings by name", /^Register\s*Today/.test(sheet4b.trim()) && sheet4b.includes("Cian Murphy") && sheet4b.includes("9:00 am") && sheet4b.includes("Saoirse Kelly") && sheet4b.includes("10:30 am") && !sheet4b.includes("4:00 pm"), sheet4b.slice(0, 240));
      await page.locator("div.z-40").getByRole("button", { name: /Cian Murphy/ }).first().click(); await page.waitForTimeout(500);
      /* A PRIVATE LESSON'S REGISTER IS ONE TAP (24 November): Present is the register — no Submit, no tally */
      check("(d) a private lesson's register carries no Submit and no tally: the row is the register", (await page.locator("[data-sheet] button", { hasText: /Submit register/ }).count()) === 0 && (await page.locator('[data-sheet] [data-tour="register-tally"]').count()) === 0, (await page.locator("[data-sheet]").first().innerText()).slice(0, 200));
      await page.locator("div.z-40").getByRole("button", { name: "Present", exact: true }).first().click(); await page.waitForTimeout(1400);
      const sess = db.posts.find((x) => x.table === "attendance_sessions"); const marks = db.posts.find((x) => x.table === "attendance_marks");
      check("(d) one tap on Present posts attendance_sessions + attendance_marks with real ids", !!sess && sess.rows[0].label === "Cian Murphy" && sess.rows[0].coach_id === IDS.coach && !!marks && marks.rows[0].player_id === IDS.adult && marks.rows[0].state === "in", JSON.stringify({ sess: sess && sess.rows[0], marks: marks && marks.rows }));
      const toast4 = M.norm(await page.locator("[data-toast]").innerText().catch(() => ""));
      const row4 = await page.locator('[data-sheet] [data-reg-row="Cian Murphy"]').getAttribute("data-mark").catch(() => null);
      check("(d) …the toast names the person and the mark — Register taken · Cian Murphy · Present — and the row stays marked Present", /Register taken\s*Cian Murphy · Present/.test(toast4) && row4 === "in", JSON.stringify({ toast4, row4 }));
      /* a second tap, on Absent, is a correction: written in place of the first, never a second register */
      await page.locator("div.z-40").getByRole("button", { name: "Absent", exact: true }).first().click();
      /* the toast comes with the write and goes again: watched for, not read once */
      let toast4b = "";
      for (let i = 0; i < 30 && !/Cian Murphy · Absent/.test(toast4b); i++) { await page.waitForTimeout(100); toast4b = M.norm(await page.locator("[data-toast]").innerText().catch(() => "")); }
      await page.waitForTimeout(600);
      const today4 = TODAY;   /* the page's clock is pinned to it */
      const regs = db.sessions.filter((x) => x.label === "Cian Murphy" && x.coach_id === IDS.coach && x.session_date === today4);
      const regMarks = regs.length ? db.marks.filter((mk) => mk.session_id === regs[0].id) : [];
      check("(d2) a second tap, Absent, is written in place of the first: one register for the lesson today, Cian absent, the row marked Absent, the toast Cian Murphy · Absent — never 0 present",
        regs.length === 1 && regMarks.length === 1 && regMarks[0].player_id === IDS.adult && regMarks[0].state === "out" && (await page.locator('[data-sheet] [data-reg-row="Cian Murphy"]').getAttribute("data-mark")) === "out" && /Register taken\s*Cian Murphy · Absent/.test(toast4b),
        JSON.stringify({ regs: regs.length, regMarks, toast4b }));
      await page.waitForTimeout(2200);

      /* Live capture sheet: real day, holding pile */
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap(page, '[aria-label="Diary"]');
      await page.locator('[data-tour="agenda-row"]', { hasText: "Cian Murphy" }).first().dispatchEvent("click"); await page.waitForTimeout(800);
      await byText(page, "Capture").click(); await page.waitForTimeout(800);
      const t5 = await leak("coach live capture"); await shot("coach-live-capture");
      /* the camera fills the screen; what it files under is a pill up top
         that cycles today's real bookings, opened from a booking on Cian */
      const pill5 = page.locator('[aria-label="Filing under"]');
      const pillText = async () => ((await pill5.count()) ? M.norm(await pill5.innerText()) : "");
      const p0 = await pillText(); await pill5.click().catch(() => {}); await page.waitForTimeout(300);
      const p1 = await pillText(); await pill5.click().catch(() => {}); await page.waitForTimeout(300);
      const p2 = await pillText();
      const seen = [p0, p1, p2].join(" | ");
      check("(5) Live capture files under today's real bookings or nobody", (await page.locator('[data-tour="capture"]').count()) === 1 && /Cian · 9:00 am/.test(seen) && /Saoirse · 10:30 am/.test(seen) && /Nobody yet/.test(seen), seen);
      await page.locator('[data-tour="capture"] [aria-label="Close"]').first().click().catch(() => {}); await page.waitForTimeout(400);

      /* (e) log a lesson with a typed note — one screen, no pages */
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap(page, '[data-tour="quick"]', 900);
      await tap(page, '[data-tour="quick-log"]', 900);
      const tw0 = await leak("log who"); await shot("coach-log-who");
      check("(e) Log a lesson opens on Who, today's person as a face, searchable", tw0.includes("Who") && tw0.includes("Cian") && (await page.locator('[data-tour="wiz-who"]').count()) === 1, tw0.slice(0, 260));
      await page.locator('[data-tour="wiz-who"]').first().click(); await page.waitForTimeout(500);
      const tw1 = await leak("log"); await shot("coach-log");
      check("(e) one tap on a face opens the whole log: the name, Today, the level they are on, the areas, Video/Photo/Voice, a note, Drills and the quiet Add a tip line (the tip optional since the 22:00 release of 28 November) — never a raw date or a time", tw1.includes("Cian Murphy") && tw1.includes("Today") && tw1.includes("Set level") && tw1.includes("Chipping") && (await page.locator('button[aria-label="Video"]').count()) === 1 && (await page.locator('button[aria-label="Photo"]').count()) === 1 && (await page.locator('button[aria-label="Voice note"]').count()) === 1 && tw1.includes("Drills") && tw1.includes("Add a tip") && (await page.locator('input[type="date"]').count()) === 1 && (await page.locator('input[type="time"]').count()) === 0 && !/\d\d\/\d\d\/\d{4}|\d{4}-\d\d-\d\d/.test(tw1), tw1.slice(0, 300));
      await tap(page, '[data-tour="wiz-stage"]', 700);
      const tws = await leak("level page");
      check("(e) the level page is golf's real ladder — Handicap Index and the Passport levels — not an invented one", tws.includes("Level") && tws.includes("Handicap Index") && tws.includes("Passport") && !tws.includes("Long game"), tws.slice(0, 260));
      await tap(page, '[aria-label="Back"]', 500);
      await page.getByRole("button", { name: "Chipping", exact: true }).click(); await page.waitForTimeout(300);
      check("(e) the note is on the log itself, not behind a tap", (await page.locator('textarea[placeholder="Notes"]').count()) === 1, String(await page.locator("textarea").count()));
      await page.fill('textarea[placeholder="Notes"]', "Worked on tempo from a hundred yards.");
      await page.waitForTimeout(250); await shot("coach-log-note");
      await page.getByRole("button", { name: "Log it", exact: true }).click();
      await page.waitForTimeout(1500);
      const lp = db.posts.find((x) => x.table === "lessons"); const lrow = lp && lp.rows[0];
      check("(e) the lessons insert carries today's date and the typed note only", !!lrow && lrow.lesson_date === TODAY && lrow.notes === "Worked on tempo from a hundred yards." && lrow.focus === "Chipping" && lrow.player_id === IDS.adult && lrow.coach_id === IDS.coach, JSON.stringify(lrow));
      check("(e) the lesson trigger told the player (kind lesson, screen lesson, the new id)", db.notifications.some((n) => n.user_id === IDS.adult && n.kind === "lesson" && n.data.screen === "lesson" && lrow && n.data.id === lrow.id), JSON.stringify(db.notifications.filter((n) => n.kind === "lesson")));
      const t8 = await leak("published burst"); await shot("coach-burst");
      check("(e) the burst offers no seeded 'Log next' or rating pretence", !t8.includes("Dan Okafor") && !t8.includes("4 left"), t8.slice(0, 200));
      /* it waits for a tap while it has a rating to offer */
      await page.locator('[aria-live="polite"]').first().click({ position: { x: 20, y: 20 } }).catch(() => {});
      await page.waitForTimeout(1200);

      /* (g) Roster → the player's real file */
      await tap(page, '[aria-label="Roster"]');
      const tr0 = await leak("coach roster"); await shot("coach-roster");
      /* the row reads where the player stands — the last lesson's day here, nothing booked ahead — never a total */
      const rowG = M.norm(await page.locator('[data-tour="roster-row"]', { hasText: "Cian Murphy" }).innerText());
      /* Cian has a lesson booked today in this fixture, so the line is that lesson's day and time */
      check("(g) the roster row reads where the player stands — the next lesson's day and time here — not a total", /\w{3} \d{1,2} \w{3} · \d{1,2}:\d\d [ap]m/.test(rowG) && !/\d+ lessons?\b/.test(rowG), rowG);
      await page.locator('[data-tour="roster-row"]', { hasText: "Cian Murphy" }).first().click(); await page.waitForTimeout(900);
      const tg = await leak("coach player file"); await shot("coach-player-file");
      check("(g) the player's file carries the real lesson count", /All lessons\s*3/.test(tg), tg.slice(0, 240));
      /* every row carries its own Download disc now — count the rows, not the discs */
      const fileRows = page.locator('[data-tour="player-lessons"] button:not([data-tour="player-all-lessons"]):not([aria-label^="Download"])');
      const rowTexts = await fileRows.allInnerTexts();
      /* the two seeded plus the one just logged, newest first */
      check("(g) the player file lists that player's real lessons, newest first, with the way to them all", /All lessons\s*3/.test(tg) && rowTexts.length === 3 && /Chipping/.test(rowTexts[0]) && /Short game/.test(rowTexts[1]) && /20 Aug/i.test(rowTexts[2]) && /Putting/.test(rowTexts[2]) && !tg.includes("Grip"), JSON.stringify(rowTexts));
      check("(g) the file's rows are the coach's own — nothing seeded (14 Jun, Driving)", !tg.includes("14 Jun") && !tg.includes("Held the finish"), tg.slice(0, 200));
      /* the archive is one tap away whether or not there are more than
         the few shown — three lessons still get a way through to all */
      /* the archive is the first thing on the file now, at the size of
         the thing it opens, rather than a thin outline at the foot of a list */
      check("(g) the whole archive is one button under the rows", (await page.locator('[data-tour="player-all-lessons"]').count()) === 1 && /All lessons\s*3/.test(tg), tg.slice(0, 200));
      await fileRows.filter({ hasText: "Putting" }).first().click(); await page.waitForTimeout(1200);
      await page.locator('[data-tour="lesson-clip"] video').first().waitFor({ timeout: 8000 }).catch(() => {});
      const t10 = await leak("coach lesson view"); await shot("coach-lesson-view");
      check("(g) tapping a row opens the coach lesson view by id with its real notes and media", t10.includes("Putting") && t10.includes("Pace on the long ones first.") && !t10.includes("Distance control") && (await page.locator('[data-tour="lesson-clip"] video').count()) >= 1 && (await page.locator('[data-tour="lesson-clip"] video[controls]').count()) === 0 && t10.includes("Download"), t10.slice(0, 240));
      /* You → Lesson logs (coach) */
      await tap(page, '[aria-label="Back"]'); await tap(page, '[aria-label="Back"]'); await tap(page, '[aria-label="Your profile"]');
      await M.toSetting(page, "settings-lessonlogs"); await byText(page, "Lesson logs").click(); await page.waitForTimeout(700);
      const t11 = await leak("coach lesson logs"); await shot("coach-lesson-logs");
      check("(3) coach Lesson logs lists every lesson with who", t11.includes("Putting") && t11.includes("Cian Murphy") && t11.includes("Grip") && t11.includes("Saoirse Kelly"), t11.slice(0, 200));

      /* (h) two files, one refused by the storage limit, retried from Today */
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await tap(page, '[data-tour="quick"]', 900); await tap(page, '[data-tour="quick-log"]', 900);
      await page.locator('button[aria-label="Saoirse Kelly"]').first().click(); await page.waitForTimeout(500);
      await page.getByRole("button", { name: "Putting", exact: true }).click(); await page.waitForTimeout(300);
      await page.fill('textarea[placeholder="Notes"]', "Two clips attached.");
      await page.locator('input[type="file"]').first().setInputFiles([
        { name: "swing.mp4", mimeType: "video/mp4", buffer: M.MP4 },
        { name: "big-clip.mp4", mimeType: "video/mp4", buffer: M.MP4 },
      ]);
      await page.waitForTimeout(600);
      const th0 = await text(); await shot("coach-wizard-two-files");
      check("(h) both clips are on the lesson, two rows", (th0.match(/Video/g) || []).length >= 2, th0.slice(0, 200));
      await page.getByRole("button", { name: "Log it", exact: true }).click();
      /* the burst waits for a tap while it has a rating to offer; Today,
         and the upload strip on it, is behind it until then */
      await page.waitForTimeout(2600);
      await page.locator('[aria-live="polite"]').first().click({ position: { x: 20, y: 20 } }).catch(() => {});
      await page.waitForTimeout(1800);
      const strip = page.locator('[data-tour="upload-status"]');
      await strip.waitFor({ timeout: 6000 }).catch(() => {});
      const th1 = (await strip.count()) ? M.norm(await strip.innerText()) : ""; await shot("coach-upload-strip");
      const ups = db.uploads.filter((u) => u.bucket === "media");
      check("(h) every attached file was uploaded at once (two POSTs to the media bucket)", ups.length === 2 && ups.some((u) => /-swing\.mp4$/.test(u.path) && !u.refused) && ups.some((u) => /-big-clip\.mp4$/.test(u.path) && u.refused), JSON.stringify(ups.map((u) => [u.path.split("/").pop(), u.refused])));
      check("(h) Today shows the upload strip naming the refused file and the reason", th1.includes("1 file didn't upload") && th1.includes("1 in") && th1.includes("big-clip.mp4") && /Too big for the storage limit \(50 MB\)/.test(th1), th1);
      const retry = strip.getByRole("button", { name: "Retry", exact: true });
      check("(h) the strip offers Retry", (await retry.count()) === 1);
      /* 18 November (A18): Retry 36 drawn and 44 to a finger; the cross 44 to a finger (they answered 30 and 21). Since the Pavilion
         (12 December) a key that acts is a capsule, where it stood on the control's corner */
      const reach = await page.evaluate(() => {
        const hit = (el, dy, dx = 0) => { const r = el.getBoundingClientRect(); const x = r.left + r.width / 2 + dx, y = r.top + r.height / 2 + dy; const at = document.elementFromPoint(x, y); return !!at && (at === el || el.contains(at)); };
        const rt = document.querySelector('[data-tour="upload-retry"]'), dx = document.querySelector('[data-tour="upload-dismiss"]');
        if (!rt || !dx) return null;
        return { h: Math.round(rt.getBoundingClientRect().height), radius: getComputedStyle(rt).borderRadius, rUp: hit(rt, -20), rDown: hit(rt, 20), xUp: hit(dx, -20), xDown: hit(dx, 20), xL: hit(dx, 0, -20), xR: hit(dx, 0, 18) };
      });
      check("(h) Retry is 36 tall, a capsule as every key that acts is, and answers a finger 44 tall; the cross answers 44 square", !!reach && reach.h >= 36 && parseFloat(reach.radius) >= reach.h / 2 && reach.rUp && reach.rDown && reach.xUp && reach.xDown && reach.xL && reach.xR, JSON.stringify(reach));
      const lessonH = db.posts.filter((x) => x.table === "lessons").pop().rows[0];
      check("(h) the lesson itself was written before the uploads, with one media row so far", !!lessonH && lessonH.player_id === IDS.junior && db.media.filter((m) => m.lesson_id === lessonH.id).length === 1, JSON.stringify(db.media.filter((m) => lessonH && m.lesson_id === lessonH.id).map((m) => m.storage_path)));
      if (await retry.count()) { await retry.click(); await page.waitForTimeout(1800); }
      const th2 = (await strip.count()) ? M.norm(await strip.innerText()) : ""; await shot("coach-upload-retried");
      const ups2 = db.uploads.filter((u) => u.bucket === "media" && /-big-clip\.mp4$/.test(u.path));
      check("(h) Retry uploads only the failed file again and it lands", ups2.length === 2 && !ups2[1].refused && db.uploads.filter((u) => u.bucket === "media").length === 3 && db.media.filter((m) => m.lesson_id === lessonH.id).length === 2, JSON.stringify(db.uploads.map((u) => [u.path.split("/").pop(), u.refused])));
      /* the retry reports on the files it retried — one — and nothing failed; it then clears itself */
      check("(h) the strip then reads attached, with nothing failed", /\d files? attached/.test(th2) && !/didn't upload/.test(th2) || th2 === "", th2);
      check("(h) the junior's lesson told the junior and every adult in the family", db.notifications.some((n) => n.user_id === IDS.junior && n.kind === "lesson" && n.data.id === lessonH.id) && db.notifications.some((n) => n.user_id === IDS.parent && n.kind === "lesson" && n.data.screen === "family" && n.data.id === lessonH.id), JSON.stringify(db.notifications.filter((n) => n.kind === "lesson").map((n) => [n.user_id.slice(-4), n.title])));

      /* (h2) THE IPHONE CASE. Every camera capture comes back called
         "image.jpg" or "video.mp4". These used to share one storage
         path — one Date.now() for the whole batch — so upsert:false
         kept the first and 409'd the rest: three clips, one clip in the
         lesson. This is the regression test for that. */
      db.failUpload = null;
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page, { carryOn: true });
      const before = db.uploads.filter((u) => u.bucket === "media").length;
      /* the plus, then Log a lesson — Today's empty state is gone now
         that this coach has something to log */
      await M.tap(page, '[data-tour="quick"]', 900); await M.tap(page, '[data-tour="quick-log"]', 900);
      await page.locator('button[aria-label="Saoirse Kelly"]').first().click(); await page.waitForTimeout(500);
      await page.getByRole("button", { name: "Putting", exact: true }).click(); await page.waitForTimeout(300);
      await page.fill('textarea[placeholder="Notes"]', "Three captures, all called the same thing.");
      await page.locator('input[type="file"]').first().setInputFiles([
        { name: "image.jpg", mimeType: "image/jpeg", buffer: M.PNG },
        { name: "image.jpg", mimeType: "image/jpeg", buffer: M.PNG },
        { name: "image.jpg", mimeType: "image/jpeg", buffer: M.PNG },
      ]);
      await page.waitForTimeout(600);
      await page.getByRole("button", { name: "Log it", exact: true }).click();
      await page.waitForTimeout(4600);
      const sameUps = db.uploads.filter((u) => u.bucket === "media").slice(before);
      const samePaths = sameUps.map((u) => u.path);
      check("(h2) three files with the SAME name all upload, to three different paths, none refused",
            sameUps.length === 3 && new Set(samePaths).size === 3 && sameUps.every((u) => !u.refused),
            JSON.stringify(samePaths.map((x) => x.split("/").pop())));
      const sameLesson = db.lessons.filter((l) => l.coach_id === IDS.coach).pop();
      const sameRows = db.media.filter((m) => m.lesson_id === sameLesson.id);
      check("(h2) …and all three are attached to the lesson", sameRows.length === 3 && new Set(sameRows.map((r) => r.storage_path)).size === 3, JSON.stringify(sameRows.map((r) => r.storage_path.split("/").pop())));
      await ctx.close();
    }

    /* ---------- (f) junior: lessons by id, nothing seeded ---------- */
    {
      const { ctx, page, leak, shot } = await boot("junior");
      await leak("junior home"); await shot("junior-home");
      await tap(page, '[aria-label="Home"], [aria-label="Lessons"]');
      if (await page.locator('[aria-label="List"]').count()) await tap(page, '[aria-label="List"]', 800);
      await leak("junior lessons");
      await page.locator("button", { hasText: "28 AUG" }).first().click(); await page.waitForTimeout(1000);
      const t = await leak("junior lesson"); await shot("junior-lesson");
      check("(f) junior opens their own lesson by id", t.includes("Grip") && t.includes("Left hand a touch stronger."), t.slice(0, 200));
      await ctx.close();
    }
    /* ---------- (i) a group lesson counts for everyone who was at it ---------- */
    {
      const gdb = freshDb();
      const squad = M.addLesson(gdb, { coachId: IDS.coach, groupName: "Tuesday squad", date: "2026-09-03", focus: "Serve", notes: "Toss out in front." });
      M.addAttendee(gdb, { lessonId: squad.id, playerId: IDS.adult });
      M.addAttendee(gdb, { lessonId: squad.id, playerId: IDS.junior });

      {
        const { ctx, page, leak } = await boot("coach", gdb);
        await tap(page, '[aria-label="Roster"]', 900);
        const row = page.locator('[data-tour="roster-row"]').filter({ hasText: "Cian Murphy" }).first();
        const rowText = (await row.count()) ? M.norm(await row.innerText()) : "";
        check("(i) the roster row carries where the player stands and no total", /Last lesson|No lessons yet|Drifting|\d{1,2}:\d\d [ap]m/.test(rowText) && !/\d+ lessons?\b/.test(rowText), rowText);
        await row.click(); await page.waitForTimeout(1200);
        const t = await leak("coach player file with a group");
        /* two private in the fixture, plus the squad they were marked at: the file counts the group session for the players who were at it */
        check("(i) …and the file counts the group session, named, with no 'private' hedge", t.includes("Serve") && /All lessons\s*3/.test(t) && !t.includes("private"), t.slice(0, 240));
        await ctx.close();
      }
      {
        /* the same session, from the other side: the player's own log */
        const { ctx, page, leak } = await boot("adult", gdb);
        await tap(page, '[aria-label="Home"], [aria-label="Lessons"]', 900);
        if (await page.locator('[aria-label="List"]').count()) await tap(page, '[aria-label="List"]', 800);
        const t = await leak("player log with a group");
        check("(i) the player's own log carries the group session they attended", t.includes("Serve"), t.slice(0, 240));
        await ctx.close();
      }
      {
        /* and somebody who was NOT at it does not get it */
        const { ctx, page, leak } = await boot("parent", gdb);
        const t = await leak("parent, not at the squad");
        check("(i) a person who was not marked at it never sees it", !t.includes("Toss out in front."), t.slice(0, 200));
        await ctx.close();
      }
    }

    /* (j) TWO PLAYERS WITH THE SAME NAME.
       Everything used to resolve a person by their display name, so the
       second Cian Murphy on a roster was the first one as far as every
       write was concerned: the lesson, the drills and the tip all
       landed on whoever the roster listed first. */
    {
      const ndb = freshDb();
      const TWIN = "00000000-0000-4000-8000-00000000tw1n";
      M.addUser(ndb, { id: TWIN, email: "twin@t.ie" });
      M.addProfile(ndb, { id: TWIN, role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1990-01-01" });
      const { ctx, page } = await boot("coach", ndb);
      await M.tap(page, '[data-tour="quick"]', 900); await M.tap(page, '[data-tour="quick-log"]', 900);
      const rows = page.locator('button[aria-label="Cian Murphy"]');
      check("(j) both people called Cian Murphy are offered, not one", (await rows.count()) >= 2, String(await rows.count()));
      /* the LAST one — the second of that name in Everyone, which a name lookup would never reach */
      await rows.last().click(); await page.waitForTimeout(500);
      await page.getByRole("button", { name: "Putting", exact: true }).click(); await page.waitForTimeout(300);
      await page.fill('textarea[placeholder="Notes"]', "The other Cian.");
      await page.getByRole("button", { name: "Log it", exact: true }).click();
      await page.waitForTimeout(1500);
      const lp = ndb.posts.filter((x) => x.table === "lessons").pop();
      const lrow = lp && lp.rows[0];
      check("(j) the lesson was written against the person who was ticked, not the first of that name",
            !!lrow && lrow.player_id === TWIN, JSON.stringify(lrow && { player_id: lrow.player_id, expected: TWIN }));
      check("(j) …and the notification went to them", ndb.notifications.some((n) => n.user_id === TWIN && n.kind === "lesson"),
            JSON.stringify(ndb.notifications.filter((n) => n.kind === "lesson").map((n) => n.user_id)));
      await ctx.close();
    }

  } catch (e) {
    console.log("RUN ERROR", e && e.stack || e);
    results.push({ name: "run completed", ok: false, detail: String(e && e.message || e) });
  } finally { await browser.close(); M.stopServer(server); }

  for (const [r, es] of Object.entries(errorsByRole)) { const real = es.filter((e) => !/vibrate/.test(e)); check(`(f) no page errors as ${r}`, real.length === 0, real.slice(0, 3).join(" | ")); }
  check("(f) no seeded string on any screen touched", leaks.length === 0, leaks.map((l) => `${l.role}:${l.screen}:${l.seeded}`).join(" ; "));
  const out = summary();
  fs.writeFileSync(path.join(outDir, "core.json"), JSON.stringify({ ...out, leaks }, null, 2));
  process.exit(0);
})();
