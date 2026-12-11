/* THE SPLASH: THE SKETCH, THE CAST, THE SHINE (28 November, the last of the night). The founder: "the rings in the
   background … the circles that are pulsing … get rid of them … they overcomplicate it"; and "a quick sketch of the 2
   rings pops up, and then they get filled with the cast … and then the shine goes across them … fast enough to happen
   within the time that a usual splash would happen in … no glitching, no faltering, no pausing". So this holds the new
   timeline: a fine gold line sketches both rings together (0.06–0.54 s), the lit cast-gold piece fades in over it
   (0.52–0.97 s), one shine sweeps across the piece by transform alone, masked to the mark (0.90–1.42 s), the word, the
   rule and the line under it rise in from 0.8 s, all at rest by 1.6 s, the lift at 2.4 s for the brand and a sport; a
   tap skips it; Reduce Motion shows the settled cast at once; no ripple, orbit or pool. It freezes four moments (the
   sketch, the cast, the shine, settled) for the brand (the ?demo harness, its frame stretched to the viewport) and a
   coach of golf, tennis and equestrian at 320, 375 and 430, and measures the sizes, the colours and that nothing
   crowds. Usage: node splash.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4391), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

const COACH = "00000000-0000-4000-8000-00000000c0ac";
const SIZES = [[320, 568], [375, 667], [430, 932]];
const VARIANTS = ["brand", "golf", "tennis", "equestrian"];
const HOLD = 4200, LIFT = 700;   // the lift at 4.2 s (a touch slower, late on 28 November; it was 3.3): the first 0.35 s hold still while the app mounts (28 November, the pour refined)
const MOMENTS = [["1-sketch", 1000], ["2-pour", 1750], ["3-glint", 3050], ["4-settled", 3900]];
/* the keyframes the opening is made of, as they are written */
const KEYFRAMES = [
  "@keyframes draw{from{stroke-dashoffset:var(--len)}to{stroke-dashoffset:0}}",
  "@keyframes fadeIn{from{opacity:0}to{opacity:1}}",
  "@keyframes splashOut{from{opacity:1}to{opacity:0}}",
  "@keyframes sketchGuide { 0% { opacity: 0; } 16% { opacity: 0.55; } 53% { opacity: 0.55; } 100% { opacity: 0; } }",
  "@keyframes pourRun { from { stroke-dashoffset: var(--a); } to { stroke-dashoffset: var(--b); } }",
  "@keyframes pourLift { from { stroke-width: 0; } to { stroke-width: 12px; } }",
  "@keyframes castGlint { from { transform: translateX(-170%) skewX(-16deg); } to { transform: translateX(330%) skewX(-16deg); } }",
];
/* name : delay : duration : iterations : fill, for every animation the opening runs — the same for the brand and a sport */
/* the pour is twenty-two strokes of the mask a ring, the hairline to the full band, and the soft lift under the piece once both are whole; the right ring runs a beat (120 ms) behind the left */
const SEQUENCE = ["sketchGuide:350:1900:1:both", "draw:500:1250:1:both", "draw:640:1250:1:both",
  ...Array(22).fill("pourRun:1150:1350:1:both"), ...Array(22).fill("pourRun:1290:1350:1:both"), "pourLift:2650:320:1:both", "pourLift:2650:320:1:both",
  "castGlint:2700:850:1:both", "fadeIn:2850:500:1:both", "fadeIn:2910:500:1:both", "fadeIn:2970:500:1:both", "fadeIn:2970:500:1:both"].sort();
/* 11 December: NOSCA is the card's own, 500 tracked 0.42em (it was 23 at 600 tracked 0.34em), and the lines under the
   rule the app's one serif, regular, in sentence case (they were bold tracked capitals) */
const MARK_W = 192, WEIGHT = 2.6, SKETCH = 0.19, WORD = 22, WORD_WEIGHT = "500", WORD_TRACK = 0.42, RULE = 64, RULE_H = 2, GUTTER = 16;

const { check, summary } = M.checker("splash");
const near = (a, b, tol = 0.6) => Math.abs(a - b) <= tol;
const deepColour = (rgb) => { const [r, g, b] = (rgb.match(/\d+/g) || []).map(Number).map((x) => x / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn;
  const sat = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1)); return l >= 0.08 && l <= 0.3 && sat >= 0.25; };

const IN_PAGE = () => {
  window.__splash = () => [...document.querySelectorAll('button[aria-label="Skip"]')].find((b) => b.style.zIndex === "60") || null;
  window.__seek = (t) => { const s = window.__splash(); document.getAnimations().filter((a) => a.effect && s.contains(a.effect.target)).forEach((a) => { a.pause(); a.currentTime = t; }); };
  window.__box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height }; };
  window.__read = () => {
    const s = window.__splash(); if (!s) return null;
    const mark = s.querySelector('[data-splash="mark"]'), sketch = [...mark.querySelectorAll('[data-splash="sketch"] circle')], cast = mark.querySelector('[data-splash="cast"]');
    const castRings = sketch, pours = [...mark.querySelectorAll("[data-splash-pour]")], piece = mark.querySelector('[data-splash="piece"]');
    const word = s.querySelector('[data-splash="word"]'), rule = s.querySelector('[data-splash="rule"]');
    const kids = [...s.children], sub = kids[kids.indexOf(rule) + 1], foot = kids[kids.length - 1], cs = (el) => getComputedStyle(el);
    const wedges = [...s.querySelectorAll("[data-splash-wedge]")].map((w) => ({ at: w.getAttribute("data-splash-wedge"), ...window.__box(w) }));
    const bl = wedges.find((w) => w.at === "bottom"), fb = window.__box(foot), edgeX = bl ? bl.l + (fb.b - bl.t) / bl.h * bl.w : 0;
    return {
      vw: innerWidth, vh: innerHeight, splash: window.__box(s), mark: window.__box(mark), ringL: window.__box(castRings[0]), ringR: window.__box(castRings[1]),
      sketchW: sketch.map((c) => cs(c).strokeWidth), sketchDash: sketch.map((c) => parseFloat(cs(c).strokeDashoffset)), castW: pours.map((c) => cs(c).strokeWidth), pourDash: pours.map((c) => parseFloat(cs(c).strokeDashoffset)), pourEnd: pours.map((c) => parseFloat(cs(c).getPropertyValue("--b"))), pourHead: pours.map((c) => cs(c).strokeLinecap), lift: [...mark.querySelectorAll("[data-splash-lift]")].map((c) => cs(c).strokeWidth),
      castOpacity: cs(cast).opacity, piece: piece ? (piece.getAttribute("href") || "") : null, pieceMask: piece ? piece.getAttribute("mask") : null,
      shine: !!mark.querySelector('[data-splash="glint"]'),
      word: window.__box(word), wordSize: cs(word).fontSize, wordWeight: cs(word).fontWeight, wordSpace: cs(word).letterSpacing, wordOpacity: cs(word).opacity, wordColour: cs(word).color,
      rule: window.__box(rule), sub: window.__box(sub), subOpacity: cs(sub).opacity, subText: sub.textContent, foot: fb, footText: foot.textContent,
      lines: [sub, foot].map((el) => ({ family: cs(el).fontFamily, weight: cs(el).fontWeight, track: cs(el).letterSpacing, caps: cs(el).textTransform })),
      spans: kids.filter((k) => k.tagName === "SPAN").length, orbit: !!s.querySelector("svg[aria-hidden]"), bg: cs(s).backgroundColor,
      wedges: wedges.length, corners: wedges.map((w) => w.at).join(","), clear: fb.l - edgeX, leaving: s.style.animation.includes("splashOut"),
    };
  };
};
const NO_HOLD = () => { const st = window.setTimeout; window.setTimeout = function (fn, ms, ...a) { if (ms === 4200 || ms === 4900) return 0; return st.call(window, fn, ms, ...a); }; };

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const errors = [];
  const open = async (v, [w, h], { hold = false, reduce = false } = {}) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, reducedMotion: reduce ? "reduce" : "no-preference" });
    const page = await ctx.newPage();
    page.on("pageerror", (e) => errors.push(`${v} ${w}: ${e.message}`));
    await page.addInitScript(IN_PAGE); if (!hold) await page.addInitScript(NO_HOLD);
    if (v === "brand") await page.goto(`${BASE}/?demo`, { waitUntil: "load" });
    else {
      const db = M.emptyDb(); const u = M.addUser(db, { id: COACH, email: "coach@t.ie" });
      M.addProfile(db, { id: COACH, role: "coach", name: "Niamh Byrne", sport: v, inviteCode: "QW7X2M", club: "Hollow Lane" }); M.setPrefs(db, COACH, {});
      await M.attach(page, db); await M.injectSession(page, M.session(u, db));
      await page.goto(BASE, { waitUntil: "load" });
    }
    await page.waitForFunction(() => window.__splash && window.__splash() !== null, null, { timeout: 20000, polling: "raf" });
    const seen = Date.now();
    if (v === "brand") {
      await page.evaluate(() => { const frame = window.__splash().parentElement; [...frame.parentElement.children].forEach((k) => { if (k !== frame) k.style.display = "none"; });
        Object.assign(frame.style, { position: "fixed", inset: "0", width: "100%", height: "100%", maxWidth: "none", border: "none", borderRadius: "0", boxShadow: "none", zIndex: "9999" }); });
      await page.waitForFunction((ww) => innerWidth === ww, w, { timeout: 5000 }).catch(() => {});
    } else await page.waitForFunction(() => { const s = window.__splash(); return !!s && getComputedStyle(s).backgroundColor !== "rgb(18, 60, 48)"; }, null, { timeout: 6000, polling: 50 }).catch(() => {});
    const seek = async (t) => { await page.evaluate((x) => window.__seek(x), t); await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))); };
    return { ctx, page, seen, seek, read: () => page.evaluate(() => window.__read()) };
  };

  try {
    /* (a) the keyframes are in the build as they are written */
    { const js = fs.readdirSync(path.join(distDir, "assets")).filter((f) => f.endsWith(".js")).map((f) => fs.readFileSync(path.join(distDir, "assets", f), "utf8")).join("\n");
      const gone = KEYFRAMES.filter((k) => !js.includes(k));
      check("(a) the opening's keyframes are in the build as written — draw, sketchGuide, penOut, fadeIn, splashOut", gone.length === 0, gone.join(" | ")); }

    for (const size of SIZES) for (const v of VARIANTS) {
      const [w, h] = size, tag = `${v} ${w}×${h}`;
      const { ctx, page, seek, read } = await open(v, size);
      for (const [name, at] of MOMENTS) { await seek(at); await page.screenshot({ path: path.join(outDir, `${v}-${w}x${h}-${name}.png`) }); }
      /* (b) the timeline: every animation's name, delay, duration, count and fill */
      if (w === 375) {
        const got = await page.evaluate(() => { const s = window.__splash(); return document.getAnimations().filter((a) => a.effect && s.contains(a.effect.target)).map((a) => { const x = a.effect.getTiming(); return [a.animationName, x.delay, x.duration, x.iterations === Infinity ? "inf" : x.iterations, x.fill].join(":"); }).sort(); });
        check(`(b) ${v}: the timeline — nothing moves for the first 0.35 s; the construction marks up and dissolving (0.35–1.85 s), a fine pen drawing the rings a beat apart (0.5–1.57 s), the gold pouring along the pen's path behind a drawn-out head (0.9–2.07 s, never a fade), one slow glint (2.1–2.8 s), the words last by opacity (2.25–2.8 s); nothing loops`, JSON.stringify(got) === JSON.stringify(SEQUENCE), `got ${got.join(" ")} — want ${SEQUENCE.join(" ")}`);
      }
      await seek(4000); const f = await read();
      const px = f.mark.w / 40, sw = WEIGHT * px, ink = { l: f.ringL.l - sw / 2, r: f.ringR.r + sw / 2 }, INK_W = (29.2 + WEIGHT) * px;
      /* (c) the mark: its box, the cast's weight, the sketch's fine line, the piece centred */
      check(`(c) ${tag}: the mark's box is ${MARK_W} across, 40 by 25; the pen's line ${SKETCH} of its units; the pour run all the way round both rings and on over their start — twenty-two butt-ended strokes a ring, then the lift past the piece and its shadow`, near(f.mark.w, MARK_W) && near(f.mark.h, MARK_W * 0.625) && f.castW.length === 44 && f.lift.length === 2 && f.lift.every((x) => x === "12px") && f.pourHead.every((x) => x === "butt") && f.pourDash.every((d, i) => Math.abs(d - f.pourEnd[i]) < 0.01 && d <= 14.01) && f.sketchW.every((x) => x === `${SKETCH}px`), `${f.mark.w} × ${f.mark.h} · ${f.castW.length} strokes, ends ${f.pourDash.map((d) => d.toFixed(2)).join(" ")} · lift ${f.lift} · pen ${f.sketchW}`);
      check(`(c) ${tag}: the piece stands about ${INK_W.toFixed(0)} across, centred on the screen`, near(ink.r - ink.l, INK_W, 1) && near((ink.l + ink.r) / 2, f.vw / 2, 1), `${(ink.r - ink.l).toFixed(1)} wide, centre ${((ink.l + ink.r) / 2).toFixed(1)} of ${f.vw}`);
      /* (d) nothing in the background: no ripple, no orbit, no pool */
      check(`(d) ${tag}: no ripple, no orbit and no pool behind the mark`, f.spans === 0 && !f.orbit, `spans ${f.spans} orbit ${f.orbit}`);
      /* (e) the word and the rule */
      check(`(e) ${tag}: the wordmark is ${WORD}px at ${WORD_WEIGHT}, tracked ${WORD_TRACK}em as the card's, narrower than the piece over it`, f.wordSize === `${WORD}px` && f.wordWeight === WORD_WEIGHT && near(parseFloat(f.wordSpace), WORD * WORD_TRACK, 0.05) && f.wordOpacity === "1" && f.word.w < ink.r - ink.l, `${f.wordSize} ${f.wordWeight} ${f.wordSpace} · ${f.word.w.toFixed(1)}`);
      check(`(e) ${tag}: the line under the rule and the foot are the app's serif at 400, in sentence case and untracked`, f.lines.every((x) => /Fraunces/.test(x.family) && x.weight === "400" && x.caps === "none" && (x.track === "normal" || x.track === "0px")), JSON.stringify(f.lines));
      check(`(e) ${tag}: the rule is ${RULE} by ${RULE_H}, centred under the word`, near(f.rule.w, RULE) && near(f.rule.h, RULE_H, 0.2) && near((f.rule.l + f.rule.r) / 2, f.vw / 2, 1), `${f.rule.w} × ${f.rule.h}`);
      /* (f) nothing crowds */
      const order = f.mark.b < f.word.t && f.word.b + 8 <= f.rule.t && f.rule.b + 8 <= f.sub.t && f.sub.b + 24 <= f.foot.t && f.foot.b <= f.vh - 16;
      check(`(f) ${tag}: the column holds — the mark, the word, the rule, "${f.subText}", and "${f.footText}" at the foot`, order && f.mark.t >= 32, `mark ${f.mark.t.toFixed(0)}–${f.mark.b.toFixed(0)} word ${f.word.t.toFixed(0)} rule ${f.rule.t.toFixed(0)} sub ${f.sub.t.toFixed(0)} foot ${f.foot.t.toFixed(0)} of ${f.vh}`);
      const inside = [["word", f.word], ["rule", f.rule], ["sub", f.sub], ["foot", f.foot]].filter(([, b]) => b.l < GUTTER || b.r > f.vw - GUTTER).map(([n, b]) => `${n} ${b.l.toFixed(0)}–${b.r.toFixed(0)}`);
      check(`(f) ${tag}: every line of it is whole on the screen, ${GUTTER}px clear of both edges`, inside.length === 0 && f.vw === w, inside.join(", "));
      /* (j) the colours: the ground, the cast lit once, the word ivory, the wedges in two corners clear of the foot */
      check(`(j) ${tag}: the ground is ${v === "brand" ? "the brand's green" : "the sport's deep lead"}, the gold the approved piece seen through the pour, the word ivory, the pinstripes in two opposing corners clear of the foot`,
        (v === "brand" ? f.bg === "rgb(18, 60, 48)" : deepColour(f.bg)) && /splash-cast/.test(f.piece || "") && f.pieceMask === "url(#nsc-splash-pour)" && f.castOpacity === "1" && f.wordColour === "rgb(243, 236, 219)" && f.wedges === 2 && f.corners === "top,bottom" && f.clear >= 4, JSON.stringify({ bg: f.bg, piece: (f.piece || "").slice(0, 40), mask: f.pieceMask, castOpacity: f.castOpacity, word: f.wordColour, wedges: f.wedges, clear: f.clear }));
      await ctx.close();
    }

    /* (g) the hold: the opening lifts by itself at 2.4 s, brand or sport, and is gone 700 ms on */
    for (const v of ["brand", "golf"]) {
      const { ctx, page, seen } = await open(v, [375, 667], { hold: true });
      await page.waitForFunction(() => { const s = window.__splash(); return !s || s.style.animation.includes("splashOut"); }, null, { timeout: 15000, polling: 50 }).catch(() => {});
      const lifted = Date.now() - seen, wasThere = await page.evaluate(() => window.__splash() !== null);
      await page.waitForFunction(() => window.__splash() === null, null, { timeout: 5000, polling: 50 }).catch(() => {});
      const gone = Date.now() - seen, isGone = await page.evaluate(() => window.__splash() === null);
      check(`(g) ${v}: the opening holds ${HOLD / 1000} s and no less, then lifts by itself and is gone ${LIFT} ms on`, wasThere && isGone && lifted >= HOLD - 150 && lifted <= HOLD + 2500 && gone - lifted >= 500 && gone - lifted <= 1100, `began to lift at ${lifted} ms, gone at ${gone} ms`);
      await ctx.close();
    }
    /* (h) a tap skips it */
    { const { ctx, page, read } = await open("tennis", [375, 667]); await page.waitForTimeout(400);
      await page.evaluate(() => window.__splash().click()); await page.waitForTimeout(700);
      check("(h) a tap on the opening skips it", (await read()) === null, "still there 700 ms after the tap"); await ctx.close(); }
    /* (i) Reduce Motion: the settled cast at once — the piece, the word, the rule, no shine */
    for (const v of ["brand", "equestrian"]) {
      const { ctx, page, read } = await open(v, [320, 568], { reduce: true }); await page.waitForTimeout(200); const f = await read();
      await page.screenshot({ path: path.join(outDir, `${v}-320x568-reduce.png`) });
      check(`(i) ${v}, Reduce Motion: the settled mark at once — the piece whole and unmasked, the word in, the rule drawn, the line under it read, no glint`, !!f && f.castOpacity === "1" && /splash-cast/.test(f.piece || "") && !f.pieceMask && f.wordOpacity === "1" && near(f.rule.w, RULE) && f.subOpacity === "1" && !f.shine, f ? JSON.stringify({ cast: f.castOpacity, piece: (f.piece || "").slice(0, 30), mask: f.pieceMask, word: f.wordOpacity, rule: f.rule.w, sub: f.subOpacity, glint: f.shine }) : "no splash");
      await ctx.close();
    }
    check("no page error on the way", errors.length === 0, errors.join(" | "));
  } catch (e) { check("the run finished", false, String(e && e.stack || e).slice(0, 600)); } finally { await browser.close(); M.stopServer(server); }
  summary();
})();
