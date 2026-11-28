/* ADD TO HOME SCREEN. The guide that puts Nosca on a phone — the page
   the business card's code opens (/install), the Settings row and the
   arrival screen's line. This suite proves: /install with no account is
   the guide and not sign-up; the page is the card laid on paper (the
   card, one line saying what Nosca is, the steps, the quiet way out —
   Continue in the browser — and About Nosca); ONLY THIS DEVICE'S STEPS are shown, read off the user agent —
   an iOS 27 Safari gets the three lines at the left of the address bar,
   an iOS 26 one the three dots, an older one Share on the toolbar,
   Chrome its three dots, Samsung its three lines — DRAWN, each as that
   phone draws it (the founder's iPhone read "three dots" over three
   lines) — step one names
   the control that version of Safari shows by default and draws Share
   beside it, its second line sending Share straight to step 3; every other
   device is behind one quiet row (install-device) that unfolds the
   platform and the version, and folds again; every step is a numeral, a
   few words and a drawn picture with the thing to tap ringed, and no
   symbol is typed into a sentence; on a 375 × 667 phone step one —
   numeral, words and picture — is on the first screen under the card;
   on a computer the page is two columns, composed; a Chrome that offers to install gets one Install
   Nosca button that opens the browser's own sheet, and a dismissed sheet
   says Not installed; an app's own browser is sent to Safari; an iPad is
   named an iPad; the way out and the X
   land on sign-up for a stranger and on the app for a member; the
   Settings row opens the same guide in the app's own dress and is gone
   once the app runs from a Home Screen; the arrival screen's line opens
   the guide with Home under it; the gold that is read as a figure or a
   word measures 4.5:1; Reduce Motion lands the page whole at once;
   nothing under 12px, and nothing cut at 320.
   TIDIED (28 November): the founder said people pressed the drawn keys and
   read too much, so a step's control is a glyph in its words, step one
   alone carries a picture (the browser's bar, the spot ringed), four
   steps at most, nothing in the steps drawn as a key; the page has one
   key (Install Nosca where offered, the steps then behind Or by hand;
   else Continue in the browser, filled); the cards are small and still;
   a computer reads one column; and Continue and the X hand over in the
   page, to sign-up's Join as.
   THE RENDER (28 November): the hero is the card itself — the two cards
   resting on the card's own deep green with its gold pinstripe wedges, no
   photograph and nothing fetched for it; the paper is warm; from 720 wide
   the green ground is the whole left half with the cards on it.
   THE CARDS ON THE PAPER (28 November, the evening): no green field — the
   cards lie on the page's own paper with a contact shadow, a light moving
   over their foil as the page scrolls; the first screen is the cards, the
   sentence and the three choices, and the guide opens in place under Add
   to your phone (guide() opens it for the reads of the steps).
   And it leads with three choices (o): Add to your phone, Continue in the
   browser and About Nosca, whole on the first screen at 320 and 390, each
   going where it says.
   Usage: node install.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium, devices } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4351), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const IDS = { coach: "00000000-0000-4000-8000-00000000c0ac", adult: "00000000-0000-4000-8000-0000000adu17" };
function freshDb() {
  const db = M.emptyDb();
  const person = (key, email, prof) => { M.addUser(db, { id: IDS[key], email }); return M.addProfile(db, { id: IDS[key], ...prof }); };
  person("coach", "coach@t.ie", { role: "coach", name: "Niamh Byrne", inviteCode: "QW7X2M", club: "Portmarnock" });
  person("adult", "adult@t.ie", { role: "player", name: "Cian Murphy", type: "adult", coachId: IDS.coach, dob: "1991-04-04" });
  return db;
}
const SAMSUNG = "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S918B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/24.0 Chrome/117.0.0.0 Mobile Safari/537.36";
/* Safari freezes the OS in its user agent (18_6, 18_7) from iOS 26 on: its own Version/ is the truth */
const IOS27 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1";
const IOS26 = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";
const IOS17 = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1";
/* Chrome on an iPhone: no Version/, and its own Share carries Add to Home Screen */
const CRIOS = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1";
/* an app's own browser (a link opened inside a social or messaging app): WebKit, and no Safari, Chrome, Edge or Firefox */
const INAPP = "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/22G86 Instagram 400.0.0.25.94";
const IPAD27 = "Mozilla/5.0 (iPad; CPU OS 18_7 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/27.1 Mobile/15E148 Safari/604.1";
const MACSAFARI = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/19.1 Safari/605.1.15";
const DESKTOP = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/141.0.0.0 Safari/537.36";
const IGNORED = /Failed to load resource|Blocked call to navigator\.vibrate/;
/* a symbol standing in for a control: never in a step's words */
const SYMBOLS = /[⋯⋮☰≡…]/;

const { check, results, summary } = M.checker("install");
const one = (s) => s.replace(/\s+/g, " ").trim();
const device = async (page) => one(await page.locator('[data-tour="install-device"]').first().innerText());
/* the platform and the version are behind the one quiet row */
const choices = async (page) => { if (!(await page.locator('[data-tour="install-platform"]').count())) await M.tap(page, '[data-tour="install-device"]', 400); };
const pressed = async (page, which = "platform") => { await choices(page); return page.locator(`[data-tour="install-${which}"] button[aria-pressed="true"]`).first().getAttribute("aria-label"); };
const pick = async (page, label, which = "platform") => { await choices(page); await M.tap(page, `[data-tour="install-${which}"] [aria-label="${label}"]`, 500); };
/* each step whole (its words, then what its picture draws), and its words alone */
const steps = async (page) => (await page.locator('[data-tour="install-steps"] > *').allInnerTexts()).map(one);
const words = async (page) => (await page.locator('[data-tour="install-steps"] [data-ins-text]').allInnerTexts()).map(one);
/* what each picture is, for somebody who cannot see it */
const alts = (page) => page.locator('[data-tour="install-steps"] [data-ins-pic]').evaluateAll((els) => els.map((el) => el.getAttribute("aria-label") || ""));
const pictures = (page) => page.evaluate(() => Array.from(document.querySelectorAll('[data-tour="install-steps"] > *')).map((li) => {
  const pic = li.querySelector("[data-ins-pic]"), num = li.querySelector("[data-ins-num]");
  /* `glyphs`: what each ringed key draws, in order — "" for a key that is a word */
  return { n: num ? num.textContent.trim() : "", role: pic ? pic.getAttribute("role") : "", alt: pic ? (pic.getAttribute("aria-label") || "") : "", taps: pic ? pic.querySelectorAll("[data-ins-tap]").length : 0, drawn: pic ? pic.querySelectorAll("svg").length : 0,
           glyphs: pic ? Array.from(pic.querySelectorAll("[data-ins-tap]")).map((k) => { const g = k.querySelector("svg[data-glyph]"); return g ? g.getAttribute("data-glyph") : ""; }) : [],
           seen: pic ? (() => { const r = pic.getBoundingClientRect(); return r.width > 60 && r.height > 40 && getComputedStyle(pic).visibility !== "hidden"; })() : false };
}));
/* the controls drawn inside each step's words (28 November): their glyphs, step by step */
const inlineGlyphs = (page) => page.evaluate(() => Array.from(document.querySelectorAll('[data-tour="install-steps"] > *')).map((li) => Array.from(li.querySelectorAll("[data-glyph-in]")).map((g) => g.getAttribute("data-glyph-in"))));
/* anything in the steps drawn as a key: a face on a ledge, a cast shadow (an inset outline is a picture's line, not a key) */
const keysDrawn = (page) => page.evaluate(() => Array.from(document.querySelectorAll('[data-tour="install-steps"] *')).filter((el) => { const b = getComputedStyle(el).boxShadow; return b && b !== "none" && !/inset/.test(b); }).length);
const lum = (rgb) => { const [r, g, b] = rgb.match(/[\d.]+/g).slice(0, 3).map((v) => { const c = Number(v) / 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const openSettings = async (page) => {
  await M.tap(page, '[data-tour="profile-pill"], [aria-label="Your profile"]', 800);
  if (await page.locator('[data-tour="sheet-settings"]').count()) await M.tap(page, '[data-tour="sheet-settings"]', 900);
};

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const db = freshDb();
  const errors = [];
  const userOf = (key) => Object.values(db.users).find((x) => x.id === IDS[key]);
  const boot = async ({ device: dev, ua, session, init, width = 390, reduce = false } = {}) => {
    const base = dev ? devices[dev] : { viewport: { width, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true };
    const ctx = await browser.newContext({ ...base, ...(ua ? { userAgent: ua } : {}), ...(reduce ? { reducedMotion: "reduce" } : {}) });
    const page = await ctx.newPage(); await M.attach(page, db);
    page.on("pageerror", (e) => errors.push(String(e.message || e)));
    page.on("console", (m) => { if (m.type() === "error" && !IGNORED.test(m.text())) errors.push("console: " + m.text()); });
    if (init) await page.addInitScript(init);
    if (session) await M.injectSession(page, M.session(session, db));
    return { ctx, page, text: () => M.rootText(page), shot: (n) => page.screenshot({ path: path.join(outDir, `${n}.png`) }) };
  };
  /* the arrival (the card turning over, the steps rising in their turn) is over well inside two seconds */
  /* the page as it lands: the cards, the sentence and the three choices — the guide out of sight (28 November, the evening) */
  const land = async (page) => { await page.goto(`${BASE}/install`, { waitUntil: "networkidle" }); await page.waitForTimeout(2300); };
  /* the page with its guide open, as Add to your phone opens it, for the suite's reads of the steps */
  const guide = async (page) => {
    await land(page);
    if (!(await page.locator('[data-tour="install-steps"]').count()) && (await page.locator('[data-tour="install-add"]').count())) await M.tap(page, '[data-tour="install-add"]', 1100);
  };

  try {
    /* ---------- (a) a stranger on a computer ---------- */
    {
      const { ctx, page, text, shot } = await boot();
      await guide(page);
      const t = await text();
      check("(a) /install with no account is the guide, not sign-up", /Add to Home Screen/.test(t) && !/Create account/.test(t) && (await page.locator('[data-tour="install-steps"]').count()) === 1, t.slice(0, 200));
      /* the card laid on paper: the card, then one line of what Nosca is, then the title and the steps */
      const lay = await page.evaluate(() => {
        const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right }; };
        const card = document.querySelector('[data-tour="install-card"]');
        return { card: box('[data-tour="install-card"]'), what: box('[data-tour="install-what"]'), h1: box("h1"), steps: box('[data-tour="install-steps"]'),
                 role: card && card.getAttribute("role"), label: card && card.getAttribute("aria-label"), stripes: card ? card.querySelectorAll("svg path").length : 0,
                 word: card ? Array.from(card.querySelectorAll('[data-tour="wordmark"]')).map((el) => el.textContent).join(",") : "", vw: window.innerWidth };
      });
      check("(a) the card lies at the top of the page — the mark, NOSCA and the pinstripes, drawn — over the line, the title and the steps",
        !!lay.card && lay.role === "img" && /card/i.test(lay.label || "") && lay.stripes > 20 && /NOSCA/.test(lay.word) && lay.card.left >= 0 && lay.card.right <= lay.vw
        && lay.card.top < lay.what.top && lay.what.bottom <= lay.h1.top && lay.h1.bottom <= lay.steps.top, JSON.stringify(lay));
      const what = one(await page.locator('[data-tour="install-what"]').innerText());
      check("(a) one short line says what Nosca is: a coaching app — lessons, video, drills", /coaching app/.test(what) && /lessons/.test(what) && /video/.test(what) && /drills/.test(what) && what.length <= 60 && !/!/.test(what), what);
      /* only this device's steps: every other device is behind one quiet row */
      const d0 = await device(page);
      check("(a) only this device's steps: one quiet row names the device and offers Change; no platform or version control until it is tapped",
        /^Computer · Chrome or Edge/.test(d0) && /Change$/.test(d0) && (await page.locator('[data-tour="install-platform"]').count()) === 0 && (await page.locator('[data-tour="install-version"]').count()) === 0 && (await page.locator('[data-tour="install-hint"]').count()) === 0, d0);
      const s0 = await steps(page), w0 = await words(page), a0 = await alts(page), p0 = await pictures(page);
      check("(a) a computer's Chrome reads: click the install icon in the address bar — drawn in the words, Edge's under them, the bar pictured with the icon ringed — then Install",
        s0.length === 2 && w0[0] === "Click the install icon in the address bar" && /In Edge it looks like/.test(s0[0]) && p0[0].role === "img" && /address bar/.test(a0[0]) && p0[0].taps === 1 && p0[0].glyphs.join(",") === "monitorDown" && w0[1] === "Click Install", s0.join(" | "));
      check("(a) three platforms behind Change, opened on Computer for a desktop browser", (await pressed(page)) === "Computer" && (await page.locator('[data-tour="install-platform"] button').count()) === 3 && /Done$/.test(await device(page)), await pressed(page));
      await pick(page, "iPhone"); const s1 = await steps(page), w1 = await words(page), a1 = await alts(page), p1 = await pictures(page);
      check("(a) iPhone opens on the newest, iOS 27, in four steps: the three lines then Share, View More then Add to Home Screen, Add, then Nosca from the Home Screen — sign up or sign in there, on a page read by people with no account yet",
        (await pressed(page, "version")) === "iOS 27" && s1.length === 4 && w1[0] === "Tap the three lines, then Share" && /Or tap Share if you see it/.test(s1[0]) && p1[0].glyphs.join(",") === "lines" && /left of the address bar/.test(a1[0])
        && w1[1] === "Tap View More, then Add to Home Screen" && w1[2] === "Tap Add" && w1[3] === "Open Nosca from your Home Screen" && /Sign up or sign in there/.test(s1[3]) && !/Sign in there once/.test(s1[3])
        && /iOS Version/.test(one(await page.locator('[data-tour="install-hint"]').innerText())), s1.join(" | "));
      const inl1 = await inlineGlyphs(page), keys1 = await keysDrawn(page);
      check("(a) the controls are drawn inside the words — the three lines and Share, then the chevron and the plus — and NOTHING in the steps is drawn as a key: no face on a ledge, no shadow; step one alone carries a picture, its one spot ringed (28 November: people pressed the drawn keys)",
        inl1[0].join(",") === "lines,share,share" && inl1[1].join(",") === "chevDown,plusSquare" && inl1[3].join(",") === "app" && keys1 === 0 && p1[0].taps === 1 && p1.slice(1).every((p) => !p.role), JSON.stringify({ inl1, keys1, p1: p1.map((p) => p.role) }));
      /* STEP ONE IS TRUE BY SHAPE (24 November): the picture is there, drawn and seen; the words name the control THIS
         version shows by default — the founder's "three lines", never "three dots" on iOS 27 — and the second line sends
         a person who tapped Share straight to step 3, where the share sheet already is (they were told to tap Share twice) */
      check("(a) step one's picture is there and seen — the address bar with the control ringed in it — its words name iOS 27's own control and never the dots, and its second line is for the Share a toolbar may show",
        p1[0].seen && p1[0].drawn >= 2 && p1[0].role === "img" && w1[0] === "Tap the three lines, then Share" && !s1.some((x) => /three dots/i.test(x)) && /Or tap Share if you see it/.test(s1[0]), `${w1.join(" | ")} · ${JSON.stringify(p1[0])}`);
      /* the share sheet's last round button is View More, a chevron: one key, the one every source draws */
      check("(a) the last step names Nosca with its own icon in the words, and no step after the first carries a picture", inl1[3].join(",") === "app" && w1[3] === "Open Nosca from your Home Screen" && !p1[2].role && !p1[3].role, `${s1[2]} | ${s1[3]}`);
      await pick(page, "iOS 26", "version"); const s26 = await steps(page), w26 = await words(page), a26 = await alts(page), p26 = await pictures(page);
      check("(a) iOS 26: the three dots at the right of the address bar, named, drawn in the words and pictured — or Share — never three lines, then the same three steps", s26.length === 4 && w26[0] === "Tap the three dots, then Share" && /Or tap Share if you see it/.test(s26[0]) && p26[0].glyphs.join(",") === "dots" && p26[0].seen && /three dots, at the right of the address bar/i.test(a26[0]) && p26[0].taps === 1 && !s26.some((x) => /three lines/i.test(x)) && w26.slice(1).join("|") === w1.slice(1).join("|") && /^iPhone · iOS 26/.test(await device(page)), s26.join(" | "));
      await pick(page, "Earlier", "version"); const s1b = await steps(page), w1b = await words(page), a1b = await alts(page);
      check("(a) iOS 18 or earlier: Share on Safari's toolbar, then Add to Home Screen, Add, and Nosca from the Home Screen",
        s1b.length === 4 && w1b[0] === "Tap Share" && /toolbar/.test(a1b[0]) && w1b[1] === "Tap Add to Home Screen" && w1b[2] === "Tap Add" && w1b[3] === "Open Nosca from your Home Screen" && /Sign up or sign in there/.test(s1b[3]) && /^iPhone · iOS 18 or earlier/.test(await device(page)), s1b.join(" | "));
      await pick(page, "Android"); const s2 = await steps(page), w2 = await words(page), a2 = await alts(page), p2 = await pictures(page);
      /* Chrome 150 (July 2026) renamed the menu row: the new name and the old are both drawn, and the words name neither */
      check("(a) Android in Chrome: the three dots, then the menu row by its new name with the old one under it, then Install, then Nosca from the Home screen",
        s2.length === 4 && w2[0] === "Tap the three dots" && p2[0].glyphs[0] === "dotsV" && /top right/.test(a2[0]) && w2[1] === "Tap Install and create shortcut" && /Or Add to Home screen/.test(s2[1])
        && w2[2] === "Tap Install" && w2[3] === "Open Nosca from your Home screen" && !/Sign in/.test(s2[3]), s2.join(" | "));
      /* a step is a numeral, a few words and a picture: every platform and version, one after another */
      const bad = [];
      for (const [plat, subs] of [["iPhone", ["iOS 27", "iOS 26", "Earlier"]], ["Android", ["Chrome", "Samsung"]], ["Computer", ["Chrome or Edge", "Safari"]]]) {
        await pick(page, plat);
        for (const sub of subs) {
          await pick(page, sub, "version");
          const ws = await words(page), ps = await pictures(page), all = await steps(page);
          ps.forEach((p, i) => {
            if (p.n !== String(i + 1)) bad.push(`${sub} ${i + 1}: numeral "${p.n}"`);
            if (i === 0 && (p.role !== "img" || p.alt.length < 3 || p.taps !== 1)) bad.push(`${sub} 1: step one's picture is not there, unnamed, or rings ${p.taps} spots`);
            if (i > 0 && p.role) bad.push(`${sub} ${i + 1}: a picture where the words say it`);
            if (!ws[i] || ws[i].split(" ").length > 8) bad.push(`${sub} ${i + 1}: "${ws[i]}" is not a few words`);
            if (SYMBOLS.test(all[i])) bad.push(`${sub} ${i + 1}: a symbol typed into "${all[i]}"`);
          });
          if (ps.length !== ws.length || ps.length < 2 || ps.length > 4) bad.push(`${sub}: ${ps.length} steps`);
          if (await keysDrawn(page)) bad.push(`${sub}: a step draws a key`);
        }
      }
      check("(a) every step, on every device, is a numeral and eight words at most with the control drawn in them; step one alone carries a picture, its one spot ringed; four steps at most; nothing drawn as a key; no symbol typed into a sentence", bad.length === 0, bad.join("; "));
      /* the card is a picture of the printed card (role img, its words in its label): its words are drawn at the card's scale, as the wordmark is */
      const small = await page.evaluate(() => Array.from(document.querySelectorAll("#root *"))
        .filter((el) => !el.children.length && el.textContent.trim() && el.dataset.tour !== "wordmark" && !el.closest('[data-tour="install-card"]') && parseFloat(getComputedStyle(el).fontSize) < 12)
        .map((el) => `${el.textContent.trim().slice(0, 24)} @ ${getComputedStyle(el).fontSize}`));
      const drawn = await page.evaluate(() => { const c = document.querySelector('[data-tour="install-card"]'); return c ? { role: c.getAttribute("role"), words: Array.from(c.querySelectorAll("text")).map((x) => x.textContent) } : null; });
      check("(a) nothing on the page under 12px — bar the wordmark and the words drawn on the picture of the card, which is one image with its own label", small.length === 0 && !!drawn && drawn.role === "img", small.join(", "));
      /* THE TWO CARDS (24 November): the founder hands out the deep green and the olive, so both lie on the page — the
         deep green in front, the olive behind it — each its own ground, each with its mark where a finger can see it */
      /* the cards as they lie at the top of the page (the open guide brought the steps up) */
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
      const pair = await page.evaluate(() => {
        const one = (id) => { const c = document.querySelector(`[data-card="${id}"]`); if (!c) return null;
          const rect = c.querySelector("svg rect"), mark = c.querySelector("svg g[transform] path"), r = c.getBoundingClientRect(), m = mark ? mark.getBoundingClientRect() : null;
          const hit = m ? document.elementFromPoint(m.left + m.width * 0.3, m.top + m.height / 2) : null;
          return { ground: rect ? rect.getAttribute("fill") : null, w: Math.round(r.width), markSeen: !!hit && c.contains(hit), z: Number(getComputedStyle(c).zIndex) }; };
        return { green: one("green"), olive: one("olive"), n: document.querySelectorAll("[data-card]").length };
      });
      check("(a3) the page lays both cards the founder hands out — the deep green in front, the olive behind it — each on its own ground, each mark in sight, staged at a size to be seen (28 November, the render)",
        pair.n === 2 && !!pair.green && !!pair.olive && pair.green.ground === "#183D3A" && /^#4F5B29$/i.test(pair.olive.ground) && pair.green.z > pair.olive.z && pair.green.markSeen && pair.olive.markSeen && pair.green.w >= 150 && pair.olive.w >= 150 && pair.green.w <= 240, JSON.stringify(pair));
      /* each card as it was printed (the founder, 24 November: "our original design … was the darker color with the
         vertical lines, not diagonal lines … I don't know why they both have the same diagonal lines"): the deep green
         is the first print file — pinstripes across its top and its foot, the band clear through the middle, no gold
         edge — and the olive keeps its two corner wedges, each closed by its gold edge */
      const designs = await page.evaluate(() => {
        const one = (id) => { const c = document.querySelector(`[data-card="${id}"]`); if (!c) return null;
          const boxes = Array.from(c.querySelectorAll("[data-stripe]")).map((p) => p.getBBox());
          return { design: c.dataset.design, n: boxes.length, edges: c.querySelectorAll("[data-edge]").length,
                   inBand: boxes.filter((b) => b.y < 39.9 && b.y + b.height > 15.1).length,
                   top: boxes.filter((b) => b.y + b.height <= 15.05).length, foot: boxes.filter((b) => b.y >= 39.95).length };
        };
        return { green: one("green"), olive: one("olive") };
      });
      check("(a4) each card is drawn as it was printed: the deep green's pinstripes across its top and its foot with the band clear through the middle, the olive's two corner wedges with their gold edges",
        !!designs.green && designs.green.design === "band" && designs.green.edges === 0 && designs.green.inBand === 0 && designs.green.top >= 15 && designs.green.foot >= 15
        && !!designs.olive && designs.olive.design === "wedges" && designs.olive.edges === 2 && designs.olive.n >= 20 && designs.olive.inBand > 0, JSON.stringify(designs));
      check("(a) the cards lie still, their fronts up: no back is drawn and nothing turns", !!drawn && drawn.words.every((x) => x === "NOSCA") && (await page.locator("[data-flip]").count()) === 0, JSON.stringify(drawn));
      /* the gold is a line's and a detail's; where it is read — a numeral, Change — it measures 4.5:1 on the paper */
      const gold = await page.evaluate(() => {
        const num = document.querySelector("[data-ins-num]"), dev = document.querySelector('[data-tour="install-device"]');
        const act = dev ? dev.lastElementChild : null, pg = document.querySelector('[data-tour="install-page"]');
        const key = document.querySelector('[data-tour="install-open"]'), whatEl = document.querySelector('[data-tour="install-what"]');
        const c = (el, p = "color") => (el ? getComputedStyle(el)[p] : "");
        return { num: c(num), act: c(act), page: c(pg, "backgroundColor"), key: c(key, "backgroundColor"), keyWord: c(key), what: c(whatEl) };
      });
      const rNum = ratio(gold.num, gold.page), rAct = ratio(gold.act, gold.page), rKey = ratio(gold.keyWord, gold.key), rWhat = ratio(gold.what, gold.page);
      check("(a) contrast, computed: the gold numerals and the gold Done 4.5:1 and over on the white paper, the line of what Nosca is and the key's word too",
        gold.page === "rgb(255, 255, 255)" && gold.num === "rgb(122, 93, 28)" && rNum >= 4.5 && rAct >= 4.5 && rKey >= 4.5 && rWhat >= 4.5, `numeral ${rNum.toFixed(2)} · action ${rAct.toFixed(2)} · key ${rKey.toFixed(2)} · line ${rWhat.toFixed(2)} · ${JSON.stringify(gold)}`);
      /* the new controls answer a finger 44 tall */
      const hits = await page.evaluate(() => ["install-device", "install-about", "install-open", "install-add"].map((n) => { const el = document.querySelector(`[data-tour="${n}"]`); const r = el ? el.getBoundingClientRect() : { width: 0, height: 0 }; return [n, Math.round(r.width), Math.round(r.height)]; }));
      check("(a) Change and the three choices are each 44 to a finger", hits.every(([, w, h]) => w >= 44 && h >= 44), JSON.stringify(hits));
      /* the foot's way out is the quiet key and says what it does: the steps are the page's one action */
      const out = await page.evaluate(() => { const k = document.querySelector('[data-tour="install-open"]'); const p = document.querySelector('[data-tour="install-page"]'); return { word: k ? k.innerText.trim() : "", bg: k ? getComputedStyle(k).backgroundColor : "", page: p ? getComputedStyle(p).backgroundColor : "" }; });
      const three = await page.evaluate(() => ["install-add", "install-open", "install-about"].map((n) => { const el = document.querySelector(`[data-tour="${n}"]`); return el ? { n, word: el.innerText.trim(), bg: getComputedStyle(el).backgroundColor, tag: el.tagName } : { n }; }));
      check("(a) THE THREE CHOICES (28 November, the founder): the page leads with three finished keys — Add to your computer the one deep key in the brand's bottle green, Continue in the browser and About Nosca the paper's white key", out.word === "Continue in the browser" && three[0].word === "Add to your computer" && three[0].bg === "rgb(18, 60, 48)" && three[1].bg === "rgb(255, 255, 255)" && three[2].word === "About Nosca" && three[2].bg === "rgb(255, 255, 255)" && three.every((k) => k.tag === "BUTTON"), JSON.stringify(three));
      /* THE CARDS ON THE PAPER (28 November, the evening: "the business cards are just sitting on the background"): no field
         under them, no wedges, no photograph, nothing fetched — a contact shadow under each, and a light on each card's foil */
      const hero = await page.evaluate(() => { const g = document.querySelector('[data-tour="install-hero"]'), pg = document.querySelector('[data-tour="install-page"]'), face = document.querySelector("[data-card] .ins-face");
        return { hero: !!g, bg: g ? getComputedStyle(g).backgroundColor : "", page: pg ? getComputedStyle(pg).backgroundColor : "", imgs: g ? g.querySelectorAll("img").length : -1, wedges: document.querySelectorAll(".ins-wedge, .ins-ground").length,
                 shadow: face ? getComputedStyle(face).boxShadow : "", shines: document.querySelectorAll("[data-card] .ins-shine").length, fetched: performance.getEntriesByType("resource").filter((e) => /\/about\/assets\//.test(e.name)).length }; });
      check("(a) the cards lie on the page's own white paper — no field, no wedges, no photograph, nothing fetched — each with a contact shadow under it and a light on its foil, the stripes and the mark each their own", hero.hero && hero.bg === "rgba(0, 0, 0, 0)" && hero.page === "rgb(255, 255, 255)" && hero.imgs === 0 && hero.wedges === 0 && /rgba\(30, 24, 10/.test(hero.shadow) && hero.shines === 4 && hero.fetched === 0, JSON.stringify(hero));
      await shot("a-install-computer");
      /* the website, for somebody who has only the card */
      await page.evaluate(() => { window.__opened = []; window.open = (u, target) => { window.__opened.push([u, target]); return null; }; });
      await M.tap(page, '[data-tour="install-about"]', 400);
      const aboutOpened = await page.evaluate(() => window.__opened);
      check("(a) About Nosca, a key of its own among the three choices, opens /about/ beside the page and the guide stays", /About Nosca/.test(await page.locator('[data-tour="install-about"]').innerText()) && aboutOpened.length === 1 && aboutOpened[0][0] === "/about/" && aboutOpened[0][1] === "_blank" && (await page.locator('[data-tour="install-steps"]').count()) === 1, JSON.stringify(aboutOpened));
      await page.evaluate(() => { window.__samePage = true; });
      await M.tap(page, '[data-tour="install-open"]', 300); await page.waitForTimeout(900);
      const t2 = await text();
      check("(a) Continue in the browser hands over IN THE PAGE — no reload — to sign-up's first question, Join as, at /", /Join as/.test(t2) && /Coach/.test(t2) && /Sign in/.test(t2) && new URL(page.url()).pathname === "/" && (await page.evaluate(() => window.__samePage === true)), `${page.url()} · ${t2.slice(0, 80)}`);
      /* the landing itself, at / */
      await page.goto(BASE, { waitUntil: "networkidle" }); await page.waitForTimeout(900);
      /* the front door carries the way to the company's website too, before an account exists */
      await page.evaluate(() => { window.__opened = []; window.open = (u, target) => { window.__opened.push([u, target]); return null; }; });
      const doorAbout = page.locator('[data-tour="auth-about"]');
      const doorBox = (await doorAbout.count()) ? await doorAbout.first().boundingBox() : null;
      if (await doorAbout.count()) { await doorAbout.first().dispatchEvent("click"); await page.waitForTimeout(400); }
      const doorOpened = await page.evaluate(() => window.__opened);
      check("(a2) the sign-in page carries About Nosca under its two keys, 44 to a finger, and it opens /about/ beside the app", !!doorBox && doorBox.height >= 44 && doorOpened.length === 1 && doorOpened[0][0] === "/about/" && /Create account/.test(await M.rootText(page)), JSON.stringify({ doorBox, doorOpened }));
      await ctx.close();
    }

    /* ---------- (b) an iPhone in Safari ---------- */
    {
      /* a real iOS 17 Safari (Playwright's iPhone profile reports Version/26) */
      const { ctx, page } = await boot({ device: "iPhone 13", ua: IOS17 });
      await guide(page);
      const d = await device(page), w = await words(page), a = await alts(page);
      check("(b) an older iPhone opens on its own platform and version: Share on Safari's toolbar", /^iPhone · iOS 18 or earlier/.test(d) && w[0] === "Tap Share" && /Safari's toolbar/.test(a[0]) && (await pressed(page)) === "iPhone" && (await pressed(page, "version")) === "Earlier", `${d} | ${w[0]} | ${a[0]}`);
      check("(b) no Install button on an iPhone — Safari never offers one", (await page.locator('[data-tour="install-now"]').count()) === 0);
      await ctx.close();
    }

    /* ---------- (c) Android Chrome, which offers to install ---------- */
    {
      const { ctx, page, text, shot } = await boot({ device: "Pixel 5", init: () => {
        window.__prompted = 0;
        window.addEventListener("load", () => setTimeout(() => {
          const e = new Event("beforeinstallprompt");
          e.prompt = () => { window.__prompted++; return Promise.resolve(); };
          e.userChoice = Promise.resolve({ outcome: "accepted" });
          window.dispatchEvent(e);
        }, 300));
      } });
      await guide(page); await page.waitForTimeout(600);

      const btn = page.locator('[data-tour="install-now"]');
      const foot = await page.evaluate(() => { const k = document.querySelector('[data-tour="install-open"]'); return k ? getComputedStyle(k).backgroundColor : ""; });
      check("(c) a Chrome that offers to install leads the guide with its one key, Install Nosca, the steps folded behind Or by hand, and Continue in the browser stays the paper's white key", (await btn.count()) === 1 && /Install Nosca/.test(await btn.innerText()) && (await page.locator('[data-tour="install-steps"]').count()) === 0 && (await page.locator('[data-tour="install-hand"]').count()) === 1 && foot === "rgb(255, 255, 255)", `${(await text()).slice(0, 220)} · ${foot}`);
      await M.tap(page, '[data-tour="install-hand"]', 600);
      check("(c) Or by hand opens this phone's steps: Android, Chrome, four of them", /^Android · Chrome/.test(await device(page)) && (await page.locator('[data-tour="install-platform"]').count()) === 0 && (await steps(page)).length === 4, await device(page));
      await shot("c-android-offer");
      await btn.click(); await page.waitForTimeout(700);
      const prompted = await page.evaluate(() => window.__prompted);
      check("(c) the button opens the browser's own sheet, and accepted reads Nosca is on your Home Screen", prompted === 1 && (await page.locator('[data-tour="install-done"]').count()) === 1 && /Nosca is on your Home Screen/.test(await text()) && (await page.locator('[data-tour="install-steps"]').count()) === 0 && (await page.locator('[data-tour="install-device"]').count()) === 0, `prompted ${prompted} · ${(await text()).slice(0, 120)}`);
      check("(c) …under the card, with the title gone — nothing is left to add — and the way out still at the foot", (await page.locator("h1").count()) === 0 && (await page.locator('[data-tour="install-card"]').count()) === 1 && (await page.locator('[data-tour="install-open"]').count()) === 1 && !/Add to Home Screen/.test(await text()), (await text()).slice(0, 160));
      await shot("c-android-installed");
      await ctx.close();
    }

    /* ---------- (d) Samsung Internet ---------- */
    {
      const { ctx, page } = await boot({ ua: SAMSUNG });
      await guide(page);
      const d = await device(page), s = await steps(page), w = await words(page), a = await alts(page);
      check("(d) Samsung's own browser opens on Samsung — the row says Samsung, a name true before and after it became Samsung Browser: the three lines bottom right, Add page to then Home screen, Add, then Nosca from the Home screen", /^Android · Samsung Change$/.test(d) && s.length === 4 && w[0] === "Tap the three lines" && /bottom right/.test(a[0]) && w[1] === "Tap Add page to, then Home screen" && w[2] === "Tap Add" && w[3] === "Open Nosca from your Home screen" && (await pictures(page))[0].glyphs.join(",") === "lines" && (await pressed(page)) === "Android" && (await pressed(page, "version")) === "Samsung", `${d} | ${s.join(" | ")}`);
      await ctx.close();
    }

    /* ---------- (b2) iOS 26 Safari: the OS reads 18_6 in its user agent, Version/26 is the truth ---------- */
    {
      const { ctx, page } = await boot({ ua: IOS26 });
      await guide(page);
      const w = await words(page), p26b = await pictures(page);
      check("(b2) an iOS 26 iPhone opens on iOS 26, whose first step names and draws the three dots — and no three lines anywhere in it", /^iPhone · iOS 26/.test(await device(page)) && w[0] === "Tap the three dots, then Share" && p26b[0].glyphs.join(",") === "dots" && !p26b[0].glyphs.includes("lines") && w.length === 4, `${w.join(" | ")} · ${JSON.stringify(p26b[0])}`);
      await M.tap(page, '[data-tour="install-open"]', 300); await page.waitForLoadState("networkidle"); await page.waitForTimeout(900);
      check("(k) Continue in the browser leaves the guide for the app in the page — the X it had is gone (28 November: the first screen is the cards, the sentence and the three choices): sign-up's first question for a stranger", new URL(page.url()).pathname === "/" && /Join as/.test(await M.rootText(page)), page.url());
      await ctx.close();
    }

    /* ---------- (b3) iOS 27 Safari — the founder's phone: three lines, never three dots ---------- */
    {
      const { ctx, page, shot } = await boot({ ua: IOS27 });
      await guide(page);
      const d = await device(page), s = await steps(page), w = await words(page), a = await alts(page), p27 = await pictures(page);
      check("(b3) an iOS 27 iPhone opens on iOS 27: the three lines at the left of the address bar — the Page Menu — named, drawn and pictured, and no step says three dots",
        /^iPhone · iOS 27/.test(d) && w[0] === "Tap the three lines, then Share" && p27[0].glyphs.join(",") === "lines" && /three lines, at the left of the address bar/i.test(a[0]) && !s.some((x) => /three dots/i.test(x)) && !a.some((x) => /three dots/i.test(x)) && w.length === 4, `${d} | ${s.join(" | ")}`);
      /* the three lines stand at the LEFT end of the address bar in the picture, as on the phone: ahead of the address, inside the bar */
      const place = await page.evaluate(() => {
        const pic = document.querySelector("[data-ins-pic]"), keys = Array.from(pic.querySelectorAll("[data-ins-tap]")).map((k) => k.getBoundingClientRect());
        const r = pic.getBoundingClientRect(), bar = keys[0] && pic.querySelector("[data-ins-bar]") ? pic.querySelector("[data-ins-bar]").getBoundingClientRect() : null;
        return { lines: keys[0] && [Math.round(keys[0].left), Math.round(keys[0].right)], share: keys[1] && [Math.round(keys[1].left), Math.round(keys[1].right)], bar: bar && [Math.round(bar.left), Math.round(bar.right)], pic: [Math.round(r.left), Math.round(r.right)], shown: r.top >= 0 && r.bottom <= window.innerHeight };
      });
      check("(b3) …in the picture the three lines sit inside the address bar at its left end, and the picture is on the first screen",
        !!place.bar && place.lines[0] >= place.bar[0] && place.lines[1] <= place.bar[0] + (place.bar[1] - place.bar[0]) / 2 && place.shown, JSON.stringify(place));
      check("(b3) …with no platform, version or hint above the steps, and the first step on the first screen", (await page.locator('[data-tour="install-platform"], [data-tour="install-version"], [data-tour="install-hint"]').count()) === 0
        && (await page.evaluate(() => { const r = document.querySelector("[data-ins-step]").getBoundingClientRect(); return r.top > 0 && r.bottom <= window.innerHeight; })));
      await shot("b3-ios27");
      /* THE CHANGE CONTROL: one quiet row, closed until asked; open, the platform and the version over the same steps; Done folds it */
      const dev = page.locator('[data-tour="install-device"]');
      const closed0 = { exp: await dev.getAttribute("aria-expanded"), text: await device(page), n: await page.locator('[data-tour="install-choices"]').count() };
      await M.tap(page, '[data-tour="install-device"]', 400);
      const open1 = await page.evaluate(() => {
        const top = (sel) => { const el = document.querySelector(sel); return el ? Math.round(el.getBoundingClientRect().top) : null; };
        const dv = document.querySelector('[data-tour="install-device"]');
        return { exp: dv.getAttribute("aria-expanded"), row: top('[data-tour="install-device"]'), plat: top('[data-tour="install-platform"]'), ver: top('[data-tour="install-version"]'), hint: top('[data-tour="install-hint"]'), steps: top('[data-tour="install-steps"]'),
                 small: Array.from(document.querySelectorAll('[data-tour="install-choices"] button')).filter((b) => b.getBoundingClientRect().height < 44).length,
                 over: document.documentElement.scrollWidth - document.documentElement.clientWidth };
      });
      check("(l) Change: closed, the row reads the device and Change and nothing else is drawn; open, it reads Done and the platform, the version and where to look the version up stand between the row and the steps, each choice 44 to a finger",
        closed0.exp === "false" && /^iPhone · iOS 27 Change$/.test(closed0.text) && closed0.n === 0 && open1.exp === "true" && /Done$/.test(await device(page))
        && open1.row < open1.plat && open1.plat < open1.ver && open1.ver < open1.hint && open1.hint < open1.steps && open1.small === 0 && open1.over <= 0, JSON.stringify({ closed0, open1 }));
      await pick(page, "iOS 26", "version");
      const mid = { text: await device(page), first: (await pictures(page))[0].glyphs.join(",") };
      await M.tap(page, '[data-tour="install-device"]', 400);
      const closed1 = { exp: await dev.getAttribute("aria-expanded"), text: await device(page), n: await page.locator('[data-tour="install-choices"], [data-tour="install-platform"], [data-tour="install-version"], [data-tour="install-hint"]').count(), first: (await pictures(page))[0].glyphs.join(","), steps: (await words(page)).length };
      check("(l) …a choice changes the steps at once (iOS 26: the dots), and Done folds the control away over the steps it chose",
        /^iPhone · iOS 26 Done$/.test(mid.text) && mid.first === "dots" && closed1.exp === "false" && /^iPhone · iOS 26 Change$/.test(closed1.text) && closed1.n === 0 && closed1.first === "dots" && closed1.steps === 4, JSON.stringify({ mid, closed1 }));
      await ctx.close();
    }

    /* ---------- (b4) Chrome on an iPhone: its own Share, under its own name ---------- */
    {
      const { ctx, page } = await boot({ ua: CRIOS });
      await guide(page);
      const d = await device(page), w = await words(page);
      check("(b4) Chrome on an iPhone reads the Share set under its own name — never an iOS it may not be on, never Safari's menu", /^iPhone · Chrome/.test(d) && w[0] === "Tap Share" && w.length === 4 && (await pictures(page))[0].glyphs.join(",") === "share" && (await page.locator('[data-tour="install-now"]').count()) === 0, `${d} | ${w.join(" | ")}`);
      /* Chrome's Share is at the right of its own address bar: no Safari toolbar is drawn round it, and its words never name Safari */
      const first = await page.evaluate(() => { const pic = document.querySelector("[data-ins-pic]"); return { alt: pic.getAttribute("aria-label"), glyphs: Array.from(pic.querySelectorAll("svg[data-glyph]")).map((g) => g.getAttribute("data-glyph")), bar: !!pic.querySelector("[data-ins-bar]") }; });
      check("(b4) …Share at the right of Chrome's own address bar — no back, forward, book or tabs of Safari's toolbar round it, and no Safari in its words", first.bar && first.glyphs.join(",") === "share" && !/Safari/.test(first.alt) && /right of the address bar/.test(first.alt), JSON.stringify(first));
      await ctx.close();
    }

    /* ---------- (b5) an app's own browser on an iPhone: it cannot add to the Home Screen, and says no version it cannot know ---------- */
    {
      const { ctx, page } = await boot({ ua: INAPP });
      await guide(page);
      const d = await device(page), w = await words(page), s = await steps(page), p = await pictures(page);
      check("(b5) an app's own browser reads iPhone · In an app, and its one step is to open the page in Safari — no iOS it cannot know, no steps it cannot do", /^iPhone · In an app Change$/.test(d) && w.length === 1 && w[0] === "Open this page in Safari" && /From this app's menu/.test(s[0]) && (await inlineGlyphs(page))[0].join(",") === "compass" && !/iOS/.test(d), `${d} | ${s.join(" | ")}`);
      await pick(page, "iOS 27", "version");
      check("(b5) …and a version picked by hand is that version's steps", (await words(page)).length === 4 && (await words(page))[0] === "Tap the three lines, then Share" && /^iPhone · iOS 27/.test(await device(page)), (await words(page)).join(" | "));
      await ctx.close();
    }

    /* ---------- (b6) an iPad is called an iPad ---------- */
    {
      const { ctx, page } = await boot({ ua: IPAD27, width: 768 });
      await guide(page);
      check("(b6) an iPad's row names it as one", /^iPad · iOS 27 Change$/.test(await device(page)), await device(page));
      await ctx.close();
    }

    /* ---------- (c2) a Chrome whose install sheet is dismissed says so, and the steps stay ---------- */
    {
      const { ctx, page, text } = await boot({ device: "Pixel 5", init: () => {
        window.addEventListener("load", () => setTimeout(() => {
          const e = new Event("beforeinstallprompt");
          e.prompt = () => Promise.resolve();
          e.userChoice = Promise.resolve({ outcome: "dismissed" });
          window.dispatchEvent(e);
        }, 300));
      } });
      await guide(page); await page.waitForTimeout(600);
      await page.locator('[data-tour="install-now"]').click(); await page.waitForTimeout(700);
      const t = await text();
      check("(c2) a dismissed install sheet leaves Not installed where the button was, over the steps — it vanished with the button on the same render", /Not installed/.test(t) && (await page.locator('[data-tour="install-now"]').count()) === 0 && (await words(page)).length === 4, t.slice(0, 200));
      await ctx.close();
    }

    /* ---------- (m) THE FIRST SCREEN, on a 375 × 667 phone: the card, the line, the title — and step one whole ---------- */
    {
      const ctx = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IOS27 });
      const page = await ctx.newPage(); await M.attach(page, db);
      page.on("pageerror", (e) => errors.push(String(e.message || e)));
      await land(page);
      const first = await page.evaluate(() => {
        const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) }; };
        return { vh: window.innerHeight, vw: window.innerWidth, y: window.scrollY, card: box(document.querySelector('[data-tour="install-card"]')), what: box(document.querySelector('[data-tour="install-what"]')),
                 add: box(document.querySelector('[data-tour="install-add"]')), open: box(document.querySelector('[data-tour="install-open"]')), about: box(document.querySelector('[data-tour="install-about"]')),
                 steps: document.querySelectorAll('[data-tour="install-steps"]').length, h1: document.querySelectorAll("h1").length, exp: document.querySelector('[data-tour="install-add"]').getAttribute("aria-expanded") };
      });
      check("(m) on a 375 × 667 phone, with nothing scrolled, the first screen is the two cards, the one sentence and the three choices, whole, inside the screen and in that order — and no guide until it is asked for (28 November, the evening)",
        first.y === 0 && first.card.top >= 0 && first.card.left >= 0 && first.card.right <= first.vw && first.card.bottom <= first.what.top + 12 && first.what.bottom <= first.add.top && first.add.bottom <= first.open.top && first.open.bottom <= first.about.top && first.about.bottom <= first.vh
        && first.steps === 0 && first.h1 === 0 && first.exp === "false", JSON.stringify(first));
      await page.screenshot({ path: path.join(outDir, "m-first-screen-375x667.png") });
      await M.tap(page, '[data-tour="install-add"]', 1300);
      const down = await page.evaluate(() => {
        const box = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
        const st = document.querySelector("[data-ins-step]"), add = document.querySelector('[data-tour="install-add"]');
        return { vh: window.innerHeight, y: window.scrollY, add: box(add), exp: add.getAttribute("aria-expanded"), turned: !!add.querySelector("[data-turned]"), h1: box(document.querySelector("h1")),
                 num: box(st.querySelector("[data-ins-num]")), text: box(st.querySelector("[data-ins-text]")), pic: box(st.querySelector("[data-ins-pic]")), key: box(st.querySelector("[data-ins-tap]")) };
      });
      check("(m) …and Add to your phone opens the guide in place under it, its chevron turned, and brings it up: the key at the top, then the title and step one whole — its numeral, its words and its picture with the ringed key — on the screen",
        down.exp === "true" && down.turned && down.y > 0 && down.add.top >= 0 && down.add.top <= 40 && down.add.bottom <= down.h1.top && down.h1.bottom <= down.num.top && down.num.top > 0 && down.text.bottom <= down.pic.top && down.pic.bottom <= down.vh && down.key.bottom <= down.pic.bottom, JSON.stringify(down));
      await page.screenshot({ path: path.join(outDir, "m-guide-open-375x667.png") });
      await M.tap(page, '[data-tour="install-add"]', 900);
      const shut = await page.evaluate(() => ({ steps: document.querySelectorAll('[data-tour="install-steps"]').length, exp: document.querySelector('[data-tour="install-add"]').getAttribute("aria-expanded") }));
      await M.tap(page, '[data-tour="install-add"]', 900);
      const back = await page.evaluate(() => ({ steps: document.querySelectorAll('[data-tour="install-steps"]').length, exp: document.querySelector('[data-tour="install-add"]').getAttribute("aria-expanded") }));
      check("(m) …tapped again the guide folds away, and the key is the way back to it", shut.steps === 0 && shut.exp === "false" && back.steps === 1 && back.exp === "true", JSON.stringify({ shut, back }));
      await ctx.close();
    }

    /* ---------- (o) THE THREE CHOICES (28 November, the founder: "very easy to spot all of them so that people don't miss it"):
       on the first screen at 320 and at 390, each a key nothing covers, each going where it says ---------- */
    for (const [w, h] of [[320, 568], [390, 844]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, userAgent: IOS27 });
      const page = await ctx.newPage(); await M.attach(page, db);
      page.on("pageerror", (e) => errors.push(String(e.message || e)));
      await land(page);
      const seen = await page.evaluate(() => ["install-add", "install-open", "install-about"].map((n) => {
        const el = document.querySelector(`[data-tour="${n}"]`); if (!el) return { n };
        const r = el.getBoundingClientRect(), hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return { n, word: el.innerText.trim(), top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), h: Math.round(r.height), hit: !!hit && el.contains(hit), vh: window.innerHeight, vw: window.innerWidth };
      }));
      check(`(o) at ${w}: the three choices — Add to your phone, Continue in the browser, About Nosca — are whole on the first screen, each a key a finger reaches with nothing over it and nothing cut`,
        seen.length === 3 && seen[0].word === "Add to your phone" && seen[1].word === "Continue in the browser" && seen[2].word === "About Nosca"
        && seen.every((k) => k.top >= 0 && k.bottom <= k.vh && k.left >= 0 && k.right <= k.vw && k.h >= 44 && k.hit), JSON.stringify(seen));
      check(`(o) at ${w}: the first screen holds no guide until it is asked for`, (await page.locator('[data-tour="install-steps"]').count()) === 0 && (await page.locator("h1").count()) === 0);
      await M.tap(page, '[data-tour="install-add"]', 1300);
      const down = await page.evaluate(() => { const r = (el) => el.getBoundingClientRect(), add = document.querySelector('[data-tour="install-add"]');
        return { y: window.scrollY, add: Math.round(r(add).top), exp: add.getAttribute("aria-expanded"), h1: Math.round(r(document.querySelector("h1")).top), step: Math.round(r(document.querySelector("[data-ins-step]")).top), steps: document.querySelectorAll("[data-ins-step]").length, vh: window.innerHeight }; });
      check(`(o) at ${w}: Add to your phone opens the guide in place under it and brings it up — the key at the top of the screen, the title and step one under it`, down.exp === "true" && down.steps === 4 && down.y > 0 && down.add >= 0 && down.add <= 40 && down.h1 > down.add && down.step > down.h1 && down.step < down.vh, JSON.stringify(down));
      await page.evaluate(() => window.scrollTo(0, 0)); await page.waitForTimeout(300);
      await page.evaluate(() => { window.__opened = []; window.open = (u, target) => { window.__opened.push([u, target]); return null; }; });
      await M.tap(page, '[data-tour="install-about"]', 400);
      const opened = await page.evaluate(() => window.__opened);
      check(`(o) at ${w}: About Nosca opens the website, /about/, beside the page`, opened.length === 1 && opened[0][0] === "/about/" && opened[0][1] === "_blank", JSON.stringify(opened));
      await page.screenshot({ path: path.join(outDir, `o-choices-${w}.png`) });
      await page.evaluate(() => { window.__samePage = true; });
      await M.tap(page, '[data-tour="install-open"]', 1000);
      check(`(o) at ${w}: Continue in the browser goes into the app in the page — sign-up's first question, at /`, new URL(page.url()).pathname === "/" && /Join as/.test(await M.rootText(page)) && (await page.evaluate(() => window.__samePage === true)), page.url());
      await ctx.close();
    }

    /* ---------- (n) a computer: two columns, composed ---------- */
    {
      const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, userAgent: DESKTOP });
      const page = await ctx.newPage(); await M.attach(page, db);
      page.on("pageerror", (e) => errors.push(String(e.message || e)));
      await land(page);
      const firstN = await page.evaluate(() => ["install-add", "install-open", "install-about"].map((n) => { const r = document.querySelector(`[data-tour="${n}"]`).getBoundingClientRect(); return { n, top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left) }; }).concat([{ vh: window.innerHeight, vw: window.innerWidth }]));
      const vN = firstN.pop();
      check("(n) on a computer the three choices are whole on the first screen, in the right half, before the guide is opened", firstN.every((k) => k.top >= 0 && k.bottom <= vN.vh && k.left >= vN.vw / 2), JSON.stringify(firstN));
      await M.tap(page, '[data-tour="install-add"]', 1100);
      const lay = await page.evaluate(() => {
        const box = (sel) => { const el = document.querySelector(sel); if (!el) return null; const r = el.getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), left: Math.round(r.left), right: Math.round(r.right), w: Math.round(r.width) }; };
        return { vw: window.innerWidth, vh: window.innerHeight, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, tall: document.documentElement.scrollHeight,
                 card: box('[data-tour="install-card"]'), what: box('[data-tour="install-what"]'), open: box('[data-tour="install-open"]'), about: box('[data-tour="install-about"]'), h1: box("h1"), steps: box('[data-tour="install-steps"]'), dev: box('[data-tour="install-device"]'),
                 hero: box('[data-tour="install-hero"]'), add: box('[data-tour="install-add"]') };
      });
      const mid = lay.vw / 2, right = lay.vw * 0.75;
      check("(n) on a computer the page is two halves of the one paper: the two cards standing in the middle of the left half; on the right, centred in it, the line, Add to your computer with its guide open under it — the title, the device, the steps — then Continue in the browser and About Nosca; no scroll across",
        lay.over <= 0 && lay.hero.left === 0 && lay.hero.top === 0 && Math.abs(lay.hero.right - mid) <= 1 && lay.hero.bottom === lay.vh
        && lay.card.right <= mid && Math.abs((lay.card.left + lay.card.right) / 2 - lay.vw / 4) <= 4 && lay.what.left >= mid && lay.h1.left >= mid
        && lay.what.bottom <= lay.add.top && lay.add.bottom <= lay.h1.top && lay.h1.bottom <= lay.dev.top && lay.dev.bottom <= lay.steps.top + 4 && lay.steps.bottom <= lay.open.top && lay.open.bottom <= lay.about.top
        && Math.abs((lay.open.left + lay.open.right) / 2 - right) <= 4, JSON.stringify(lay));
      check("(n) …with its controls a pointer's size and over: Change and the three choices 44 tall", [lay.dev, lay.add, lay.open, lay.about].every((b) => b.bottom - b.top >= 44), JSON.stringify([lay.dev, lay.add, lay.open, lay.about]));
      /* hung from a fixed top: opening Change pushes only what is under it — centred on its own height, the row just clicked jumped from under the pointer */
      const before = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect().top; return { dev: r('[data-tour="install-device"]'), card: r('[data-tour="install-card"]') }; });
      await M.tap(page, '[data-tour="install-device"]', 500);
      await pick(page, "iPhone"); await page.waitForTimeout(400);
      const after = await page.evaluate(() => { const r = (s) => document.querySelector(s).getBoundingClientRect().top; return { dev: r('[data-tour="install-device"]'), card: r('[data-tour="install-card"]') }; });
      check("(n) …opening Change and choosing the iPhone's four steps moves neither the row just clicked nor the card", Math.abs(after.dev - before.dev) <= 1 && Math.abs(after.card - before.card) <= 1, JSON.stringify({ before, after }));
      await page.evaluate(() => window.scrollTo(0, 500)); await page.waitForTimeout(400);
      const held = await page.evaluate(() => { const b = (s) => { const r = document.querySelector(s).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), mid: Math.round((r.left + r.right) / 2) }; }; return { steps: b('[data-tour="install-steps"]'), open: b('[data-tour="install-open"]'), hero: b('[data-tour="install-hero"]'), vw: window.innerWidth, vh: window.innerHeight, y: window.scrollY }; });
      check("(n) …and with the iPhone's steps chosen the way into the app still stands under them, centred in the right half, while the cards stand still beside the page as it scrolls", held.open.top >= held.steps.bottom && Math.abs(held.open.mid - held.vw * 0.75) <= 4 && held.hero.top === 0 && held.hero.bottom === held.vh, JSON.stringify(held));
      await page.screenshot({ path: path.join(outDir, "n-desktop-1280-iphone-scrolled.png") });
      await page.screenshot({ path: path.join(outDir, "n-desktop-1280.png") });
      await ctx.close();
    }

    /* ---------- (e) signed in: still the guide; the way out is the app ---------- */
    {
      const { ctx, page, text } = await boot({ session: userOf("adult") });
      await guide(page);
      check("(e) /install while signed in is still the guide", /Add to Home Screen/.test(await text()) && (await page.locator('[data-tour="install-steps"]').count()) === 1 && (await page.locator('[data-tour="install-card"]').count()) === 1 && (await page.locator('[aria-label="Diary"]').count()) === 0, (await text()).slice(0, 120));
      await M.tap(page, '[data-tour="install-open"]', 300); await page.waitForLoadState("networkidle"); await M.settle(page);
      const t = await text();
      check("(e) the way out opens the app for a member", (await page.locator('[aria-label="Diary"]').count()) === 1 && !/Create account/.test(t), t.slice(0, 160));
      await ctx.close();
    }

    /* ---------- (f) Settings › Add to Home Screen, in a browser tab ---------- */
    {
      const { ctx, page, text, shot } = await boot({ session: userOf("coach") });
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await openSettings(page);
      /* Settings is a first page of categories (28 November): Add to Home Screen is General's, Walkthrough Help & About's */
      const both = (await M.hasSetting(page, "settings-install")) && (await M.hasSetting(page, "settings-tour"));
      await M.toSetting(page, "settings-install");
      const row = page.locator('[data-tour="settings-install"]');
      check("(f) Settings carries Add to Home Screen in a browser tab, in General, and Walkthrough beside it in Help & About", (await row.count()) === 1 && /Add to Home Screen/.test(await row.innerText()) && both && (await page.locator('[data-settings-page="general"]').count()) === 1, await row.count());
      await M.back(page);
      const search = page.locator('input[aria-label="Search settings"]').first();
      if (await search.count()) {
        await search.fill("phone"); await page.waitForTimeout(500);
        check("(f) the search finds it by \"phone\"", (await page.locator('[data-tour="settings-install"]').count()) === 1 && (await page.locator('[data-tour="settings-tour"]').count()) === 0, (await text()).slice(0, 120));
        await search.fill(""); await page.waitForTimeout(400);
      } else check("(f) the search finds it by \"phone\"", false, "no search field found");
      /* ABOUT NOSCA (23 November): the company's website is a row of Settings, found by "about" or "website", and it
         opens /about/ beside the app — the founder: "a button that is easily findable … that says about on it" */
      await M.toSetting(page, "settings-about");
      const about = page.locator('[data-tour="settings-about"]');
      const firstOfHelp = M.norm(await page.locator('[data-settings-page="help"] [data-row-label]').first().innerText().catch(() => ""));
      check("(f2) Settings carries About Nosca, leading Help & About", (await about.count()) === 1 && /About Nosca/.test(await about.innerText()) && firstOfHelp === "About Nosca", `${await about.count()} · ${firstOfHelp}`);
      await M.back(page);
      if (await search.count()) {
        await search.fill("website"); await page.waitForTimeout(500);
        check("(f2) the search finds it by \"website\"", (await page.locator('[data-tour="settings-about"]').count()) === 1 && (await page.locator('[data-tour="settings-tour"]').count()) === 0, (await text()).slice(0, 120));
        await search.fill(""); await page.waitForTimeout(400);
      }
      await page.evaluate(() => { window.__opened = []; window.open = (u, target) => { window.__opened.push([u, target]); return null; }; });
      await M.toSetting(page, "settings-about");
      await page.locator('[data-tour="settings-about"]').first().dispatchEvent("click"); await page.waitForTimeout(500);
      const opened = await page.evaluate(() => window.__opened);
      check("(f2) the row opens the website at /about/ beside the app, and the app stays where it was", opened.length === 1 && opened[0][0] === "/about/" && opened[0][1] === "_blank" && (await page.locator('[data-tour="settings-about"]').count()) === 1, JSON.stringify(opened));
      await M.toSetting(page, "settings-install");
      await page.locator('[data-tour="settings-install"]').first().dispatchEvent("click"); await page.waitForTimeout(1300);
      const t = await text();
      check("(f) the row opens the guide as a screen titled Add to Home Screen", /^Add to Home Screen/.test(t.replace(/^.*?Add to Home Screen/, "Add to Home Screen")) && (await page.locator('[data-tour="install-steps"]').count()) === 1 && (await page.locator('[data-tour="install-device"]').count()) === 1 && (await page.locator('[aria-label="Back"]').count()) === 1, t.slice(0, 160));
      /* one guide, two dresses: inside the app it is the app's own page — no card, no gold — with the same pictures and words;
         the ink is the system's neutral #1C1C1E again since the 22:00 release of 28 November (for a day it was the
         design render's warm #1D1B17) */
      const dress = await page.evaluate(() => {
        const num = document.querySelector("[data-ins-num]"), dev = document.querySelector('[data-tour="install-device"]'), tap = document.querySelector("[data-ins-tap]");
        return { card: document.querySelectorAll('[data-tour="install-card"], [data-tour="install-what"], [data-tour="install-about"]').length, num: num ? getComputedStyle(num).color : "", act: dev && dev.lastElementChild ? getComputedStyle(dev.lastElementChild).color : "", ring: tap && tap.querySelector("svg:last-of-type path") ? getComputedStyle(tap.querySelector("svg:last-of-type path")).stroke : "" };
      });
      const wApp = await words(page), pApp = await pictures(page);
      check("(f) inside the app the guide is the app's own page: no card and no gold — the numerals in the ink, Change and the ring in the sport's colour — over the same steps and pictures",
        dress.card === 0 && dress.num === "rgb(28, 28, 30)" && dress.act !== "rgb(142, 110, 38)" && !/194, 162, 76/.test(dress.ring) && dress.ring.includes(dress.act) && wApp.length === 2 && wApp[0] === "Click the install icon in the address bar" && pApp[0].taps === 1 && pApp[0].role === "img" && pApp.slice(1).every((p) => !p.role), JSON.stringify(dress));
      await pick(page, "iPhone");
      check("(f) …and Change works there as it does on the page: iPhone, the newest iOS, four steps", (await pressed(page, "version")) === "iOS 27" && (await words(page)).length === 4 && /^iPhone · iOS 27/.test(await device(page)), await device(page));
      await shot("f-settings-install");
      await M.back(page);
      check("(f) Back returns to Settings", (await page.locator('[data-tour="settings-install"]').count()) === 1 && (await page.locator('[data-tour="install-steps"]').count()) === 0);
      await ctx.close();
    }

    /* ---------- (g) on a Home Screen already: no row ---------- */
    {
      const { ctx, page } = await boot({ session: userOf("coach"), init: () => { Object.defineProperty(navigator, "standalone", { get: () => true, configurable: true }); } });
      await page.goto(BASE, { waitUntil: "networkidle" }); await M.settle(page);
      await openSettings(page);
      check("(g) once the app runs from a Home Screen the row is not there, and Walkthrough still is", !(await M.hasSetting(page, "settings-install")) && (await M.hasSetting(page, "settings-tour")));
      await ctx.close();
    }

    /* ---------- (h) the arrival screen's line ---------- */
    {
      const { ctx, page, text, shot } = await boot({ session: userOf("adult"), init: () => { try { sessionStorage.setItem("nosca.arrival", "player"); } catch (e) { /* private mode */ } } });
      await page.goto(BASE, { waitUntil: "networkidle" }); await page.waitForTimeout(2500);
      const t = await text();
      const line = page.locator('[data-tour="arrival-install"]');
      check("(h) the arrival screen offers Add Nosca to your Home Screen, with Show me around and Skip", (await line.count()) === 1 && /Add Nosca to your Home Screen/.test(t) && /Show me around/.test(t) && /Skip/.test(t), t.slice(0, 200));
      const yLine = (await line.boundingBox() || {}).y, yBtn = (await page.getByRole("button", { name: "Show me around" }).boundingBox() || {}).y;
      check("(h) …as a quiet line above Show me around", yLine != null && yBtn != null && yLine < yBtn, `${yLine} ${yBtn}`);
      await shot("h-arrival");
      await line.dispatchEvent("click"); await M.settle(page);
      const t2 = await text();
      check("(h) the app opens on the guide, Home under it", (await page.locator('[data-tour="install-steps"]').count()) === 1 && /Add to Home Screen/.test(t2) && (await page.locator('[aria-label="Back"]').count()) === 1, t2.slice(0, 160));
      check("(h) the hand-off is consumed", (await page.evaluate(() => sessionStorage.getItem("nosca.install.now"))) === null);
      await M.back(page); await page.waitForTimeout(600);
      check("(h) Back is Home", (await page.locator('[aria-label="Diary"]').count()) === 1 && (await page.locator('[data-tour="install-steps"]').count()) === 0);
      await ctx.close();
    }

    /* ---------- (i) 320 ---------- */
    {
      const { ctx, page, shot } = await boot({ width: 320, ua: IOS27 });
      await guide(page);
      const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      await choices(page);
      const cut = await page.evaluate(() => Array.from(document.querySelectorAll('[data-tour="install-platform"] button, [data-tour="install-version"] button')).filter((b) => b.scrollWidth > b.clientWidth + 1).map((b) => b.textContent));
      check("(i) nothing cut at 320: no sideways scroll, every platform's and every version's name whole", over <= 0 && cut.length === 0, `over ${over} cut ${cut.join(",")}`);
      const openAt320 = await page.evaluate(() => { const vw = window.innerWidth; const out = Array.from(document.querySelectorAll('[data-tour="install-device"], [data-tour="install-choices"], [data-tour="install-choices"] *')).filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && (r.left < -0.5 || r.right > vw + 0.5); }).length;
        const dv = document.querySelector('[data-tour="install-device"]'); return { out, rowCut: dv.scrollWidth > dv.clientWidth + 1, over: document.documentElement.scrollWidth - document.documentElement.clientWidth, hint: (document.querySelector('[data-tour="install-hint"]') || {}).scrollWidth <= ((document.querySelector('[data-tour="install-hint"]') || {}).clientWidth + 1) }; });
      check("(i) the Change control open at 320: the row, both controls and the hint inside the screen, nothing cut and no sideways scroll", openAt320.out === 0 && !openAt320.rowCut && openAt320.over <= 0 && openAt320.hint, JSON.stringify(openAt320));
      /* every picture inside its panel, every ringed key inside its picture, on every device */
      const spill = [];
      for (const [plat, subs] of [["iPhone", ["iOS 27", "iOS 26", "Earlier"]], ["Android", ["Chrome", "Samsung"]], ["Computer", ["Chrome or Edge", "Safari"]]]) {
        await pick(page, plat);
        for (const sub of subs) {
          await pick(page, sub, "version");
          const out = await page.evaluate(() => {
            const bad = [], vw = window.innerWidth;
            document.querySelectorAll("[data-ins-pic]").forEach((pic, i) => {
              const r = pic.getBoundingClientRect();
              if (pic.scrollWidth > pic.clientWidth + 1) bad.push(`picture ${i + 1} runs ${pic.scrollWidth - pic.clientWidth}px over`);
              if (r.right > vw + 0.5 || r.left < 0) bad.push(`picture ${i + 1} off the screen`);
              pic.querySelectorAll("[data-ins-tap]").forEach((k) => { const q = k.getBoundingClientRect(); if (q.left < r.left - 0.5 || q.right > r.right + 0.5 || q.bottom > r.bottom + 0.5 || q.top < r.top - 0.5) bad.push(`a key leaves picture ${i + 1}`); });
            });
            document.querySelectorAll("[data-ins-text]").forEach((el, i) => { if (el.scrollWidth > el.clientWidth + 1) bad.push(`step ${i + 1}'s words are cut`); });
            return bad;
          });
          out.forEach((x) => spill.push(`${sub}: ${x}`));
        }
      }
      const cardBox = await page.evaluate(() => { const r = document.querySelector('[data-tour="install-card"]').getBoundingClientRect(); return [Math.round(r.left), Math.round(r.right), window.innerWidth]; });
      check("(i) at 320 every picture sits inside its panel with its keys whole, every step's words whole, on all seven sets of steps, and the card inside the screen", spill.length === 0 && cardBox[0] >= 0 && cardBox[1] <= cardBox[2], `${spill.join("; ")} card ${cardBox.join(",")}`);
      await shot("i-320");
      await ctx.close();
    }

    /* ---------- (j) Reduce Motion: the page is whole at once ---------- */
    {
      const still = async (page) => {
        await page.goto(`${BASE}/install`, { waitUntil: "domcontentloaded" });
        await page.waitForSelector('[data-tour="install-add"]'); await page.locator('[data-tour="install-add"]').dispatchEvent("click");
        await page.waitForSelector('[data-tour="install-steps"]'); await page.waitForTimeout(150);
        return page.evaluate(() => {
          const op = (el) => { let o = 1; for (let n = el; n && n.nodeType === 1; n = n.parentElement) o *= parseFloat(getComputedStyle(n).opacity); return o; };
          const stepsEls = Array.from(document.querySelectorAll("[data-ins-step]"));
          /* both cards: each one's turn, where it comes over from its white side */
          const card = document.querySelector('[data-tour="install-card"]'), flips = Array.from(card.querySelectorAll("[data-flip]"));
          const stripes = Array.from(card.querySelectorAll("svg path")).map((el) => parseFloat(getComputedStyle(el).strokeDashoffset) || 0);
          const turns = flips.map((f) => getComputedStyle(f).transform), still = turns.every((x) => x === "none" || /matrix\(1, 0, 0, 1, 0, 0\)/.test(x));
          return { running: document.getAnimations().filter((a) => a.playState === "running" || a.pending).length, faint: stepsEls.filter((el) => op(el) < 0.999).length, steps: stepsEls.length,
                   turn: still ? "none" : turns.join(" | "), undrawn: stripes.filter((v) => v > 0.001).length, h1: op(document.querySelector("h1")), word: op(card.querySelector('[data-tour="wordmark"]')),
                   shines: Array.from(document.querySelectorAll(".ins-shine")).filter((el) => getComputedStyle(el).display !== "none").length };
        });
      };
      const a = await boot({ ua: IOS27, reduce: true });
      const sys = await still(a.page); await a.shot("j-reduce-motion"); await a.ctx.close();
      check("(j) under the phone's Reduce Motion the page is whole 150ms in: nothing running, no light on the foil, the card on its green side with every stripe drawn, every step there", sys.running === 0 && sys.shines === 0 && sys.faint === 0 && sys.steps === 4 && (sys.turn === "none" || /matrix\(1, 0, 0, 1, 0, 0\)/.test(sys.turn)) && sys.undrawn === 0 && sys.h1 === 1 && sys.word === 1, JSON.stringify(sys));
      const b = await boot({ ua: IOS27, init: () => { try { localStorage.setItem("nosca.ui.reduceMotion", "true"); } catch (e) { /* private mode */ } } });
      const own = await still(b.page); await b.ctx.close();
      check("(j) …and under the app's own Reduce motion switch (.calm) the same", own.running === 0 && own.shines === 0 && own.faint === 0 && own.steps === 4 && (own.turn === "none" || /matrix\(1, 0, 0, 1, 0, 0\)/.test(own.turn)) && own.undrawn === 0 && own.h1 === 1, JSON.stringify(own));
      /* and with motion: the arrival is brief, and what it leaves is each element's own style (fill-mode backwards, never both) */
      const c = await boot({ ua: IOS27 });
      await c.page.goto(`${BASE}/install`, { waitUntil: "domcontentloaded" });
      await c.page.waitForSelector('[data-tour="install-add"]'); await c.page.locator('[data-tour="install-add"]').dispatchEvent("click");
      await c.page.waitForSelector('[data-tour="install-steps"]');
      /* the light on the foil runs on the scroll, not the clock: it is not part of the arrival */
      const moving = await c.page.evaluate(() => { const an = document.getAnimations().filter((a) => !(a.timeline && /Scroll|View/.test(a.timeline.constructor.name))); return { n: an.length, fills: Array.from(new Set(an.map((x) => x.effect.getComputedTiming().fill))), longest: Math.max(...an.map((x) => { const tm = x.effect.getComputedTiming(); return tm.delay + tm.duration; })) }; });
      await c.page.waitForTimeout(2600);
      const after = await c.page.evaluate(() => ({ running: document.getAnimations().filter((x) => x.playState === "running" && !(x.timeline && /Scroll|View/.test(x.timeline.constructor.name))).length, faint: Array.from(document.querySelectorAll("[data-ins-step]")).filter((el) => parseFloat(getComputedStyle(el).opacity) < 1).length }));
      /* THE LIGHT ON THE FOIL (28 November, the founder: "when you're scrolling, the shine kind of changes on them"): driven by the
         scroll itself, never a script — a scroll-driven animation — and it moves as the page moves */
      const shineAt = (y) => c.page.evaluate(async (y) => { window.scrollTo(0, y); await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
        const el = document.querySelector(".ins-shine-green.ins-shine-stripes"), an = el ? el.getAnimations() : [];
        return { t: el ? getComputedStyle(el).transform : "", scroll: an.length > 0 && an.every((a) => a.timeline && /Scroll/.test(a.timeline.constructor.name)), shown: el ? getComputedStyle(el).display !== "none" : false }; }, y);
      const lit0 = await shineAt(0), lit1 = await shineAt(160);
      check("(j) the light on the foil follows the scroll: a scroll-driven animation (no script listens to the scroll), moving as the page moves", lit0.shown && lit0.scroll && lit0.t !== lit1.t, JSON.stringify({ lit0, lit1 }));
      await c.ctx.close();
      check("(j) with motion the arrival is brief and calm — the cards rise once and lie still, the steps rise in their turn, all over inside 1.6s — and every animation fills backwards", moving.n >= 6 && moving.fills.length === 1 && moving.fills[0] === "backwards" && moving.longest <= 1600 && after.running === 0 && after.faint === 0, JSON.stringify({ moving, after }));
    }

    check("no page errors", errors.length === 0, errors.join(" | ").slice(0, 300));
  } catch (e) {
    check("(x) the suite ran to the end", false, String(e && e.stack || e).slice(0, 400));
  } finally {
    summary();
    fs.writeFileSync(path.join(outDir, "results.json"), JSON.stringify(results, null, 2));
    await browser.close(); M.stopServer(server); process.exit(0);
  }
})();
