/* The website, in the only mode it has (html.glide), at a phone and at a desk:
   - the class and no scroll library loaded; nothing fixed but the header, and NOTHING STICKY BUT A DECLARED STAGE: since
     5 December a part may be a pinned scene ([data-pin], site.css 15c: the founder asked for a page whose picture plays
     with the scroll), whose stage is held by position: sticky, and Features keeps its index of the three under the
     header the same way. A scene must hold exactly one screen, be no longer than three and a half screens of scroll,
     and leave the page no longer than seventeen screens on a phone; while it holds, its stage must stand at the top of
     the screen to the pixel, mid-fling and at the stop; and a stop anywhere inside it must show a beat's words;
   - nothing left waiting after a slow read, after a flick, and after a jump; every film that can be seen playing when
     it is seen (in a scene, the film of the beat that is showing); nothing whose transform changes for 2 s after a
     stop; the header's words land their parts, and the old addresses of the first two beats land on their beats;
     console clean, no sideways scroll;
   - AN IPHONE'S MOMENTUM SCROLL (index and features): IntersectionObserver callbacks and requestAnimationFrame held
     from the first frame of each fling until it has stopped, then let go, as iOS Safari may hold them. Nothing may
     change when they are let go (a piece that waited on a script would jump into the frame then: what the founder saw
     on his phone, 28 Nov): no piece may move, appear or change its strength. One thing is let through, and only it: a
     film may START then (the film of the beat the flick stopped on), because its still stands in its place until it
     does, so nothing on the screen changes but that the picture begins to move. Outside the scenes every piece of
     content wholly on the screen, mid-fling and at the stop, is fully opaque and exactly where it stands in its part
     with motion off; and nothing shifts while the pictures load late;
   - A STATEMENT THAT LIGHTS AS IT PASSES (data-light): every word on the screen reads 3:1 or more on its ground,
     dim or lit, mid-fling and at the stop, and stands in its place;
   - A FLING STRAIGHT TO A PART, on a fast 4G line (index and features): the page is jumped at once to where its phones
     are and looked at 450 ms later, and every phone is its picture or that picture's blurred placeholder, painted (its
     screen is never one flat colour: never a white screen in a black case); and after six seconds of the opening
     every screen a phone can show is in, so a jump lands on finished phones;
   - A TOUCH SCREEN (html.tap: the phone's contexts here are isMobile and hasTouch; site.css 15e, since 5 December,
     late): no scene is pinned and nothing moves with the scroll; a piece arrives when it comes on the screen and plays
     its own entrance once, so where the callbacks are held through a fling the page is read once the entrances the
     stop let go have played: every piece whole and in its place, and nothing changing for a second more; no stage
     ever holds the screen; #coach and #feed land their beats under the header;
   - THE PHONES' CLOCKS: every phone's status bar reads the visitor's own time, the same in each, in the iPhone's form
     for the locale (2:07 in en-US, 14:07 in en-GB at 14:07), and 9:41 with no script; each phone is brought to where
     the page shows it (a beat's phone to its beat) and its clock must be seen there;
   - EVERY WORD SHOWS (12 December, the arrivals): with no script, with Reduce Motion, with Save-Data, and on a phone
     read slowly to the foot, every piece of text is at full strength and home.
   Usage: node website/tools/glide-check.cjs <base> <outDir>   (WIDTHS=320,390,1440; the default is 390 and 1440)
   Playwright as the e2e suites take it: PLAYWRIGHT_MODULE, else the global one. */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const fs = require("fs");
const [base, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (n, ok, d = "") => { ok ? pass++ : fail++; console.log(`${ok ? "PASS" : "FAIL"}  ${n}${ok ? "" : "  — " + d}`); };
const WAITING = `(() => {
  const vh = innerHeight, bad = [];
  const sel = '[data-reveal],[data-reveal-group]>*,[data-rise],[data-ink],[data-lit],.g-wait,[data-rule],[data-stripes] path,[data-pins] path,[data-draw] path';
  for (const el of document.querySelectorAll(sel)) {
    const r = el.getBoundingClientRect(); if (r.width === 0 || r.height === 0) continue;
    if (r.bottom < 0 || r.top > vh * 0.86) continue;
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden') continue;
    let o = 1, e = el; while (e && e !== document.documentElement) { o *= parseFloat(getComputedStyle(e).opacity); e = e.parentElement; }
    const dash = el.tagName === 'path' ? parseFloat(cs.strokeDashoffset) || 0 : 0;
    const tf = cs.transform; const sx = tf && tf.startsWith('matrix(') ? parseFloat(tf.slice(7)) : 1;
    if (o < 0.95 || dash > 0.02 || (el.matches('[data-rule]') && sx < 0.98)) bad.push(el.tagName + '.' + String(el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0] + ' o=' + o.toFixed(2) + (dash ? ' dash=' + dash.toFixed(2) : '') + ' @' + Math.round(r.top));
  }
  for (const w of document.querySelectorAll('.split-word, .split-line, .ink-fill')) {
    const r = w.getBoundingClientRect(); if (r.bottom < 0 || r.top > vh * 0.86 || !r.width) continue;
    bad.push('split "' + w.textContent.slice(0, 24) + '" @' + Math.round(r.top));
  }
  return bad;
})()`;
/* every element's transform, as the compositor would draw it (the transform and the individual properties) */
const MOVES = `(() => { const m = {}; let i = 0;
  for (const el of document.querySelectorAll('body *')) { i++;
    const cs = getComputedStyle(el); if (cs.display === 'none') continue;
    const k = cs.transform + '|' + cs.translate + '|' + cs.scale + '|' + cs.rotate;
    if (k !== 'none|none|none|none') m[i + ':' + el.tagName + '.' + String(el.className.baseVal !== undefined ? el.className.baseVal : el.className).split(' ')[0]] = k; }
  return m; })()`;
/* ── an iPhone's momentum scroll: the callbacks held through each fling, let go at its stop ── */
const SIZES = { 320: [320, 640], 390: [390, 844], 1440: [1440, 900] };
const HOLD = () => {
  const W = window; W.__held = false;
  const rafQ = [], realRaf = W.requestAnimationFrame.bind(W);
  W.__realRaf = realRaf;
  W.requestAnimationFrame = function (cb) { if (W.__held) { rafQ.push(cb); return 1e9 + rafQ.length; } return realRaf(cb); };
  const RealIO = W.IntersectionObserver, held = [];
  if (RealIO) {
    const IO = function (cb, opts) { const io = new RealIO((entries) => { if (W.__held) held.push(() => cb(entries, io)); else cb(entries, io); }, opts); return io; };
    IO.prototype = RealIO.prototype; W.IntersectionObserver = IO;
  }
  W.__hold = () => { W.__held = true; };
  W.__let = () => { W.__held = false; held.splice(0).forEach((f) => { try { f(); } catch (e) { console.error(e); } }); rafQ.splice(0).forEach((cb) => realRaf(cb)); };
  W.__cls = 0;
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) W.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); } catch (e) { /* none */ }
};
/* every piece that can be seen, keyed once, with its box and the opacity it is drawn at */
const SAMPLE = () => {
  const H = innerHeight, out = {};
  const SEL = 'main h1, main h2, main h3, main h4, main p:not([data-light]), main [data-light] .w, main li, main dt, main dd, main blockquote, main figcaption, main img, main video, main .phone, main .key, main .bcard, main .ln>span, main .seal, main [class*="__fig"], main [class*="__name"], footer a, footer p';
  let n = window.__n || 0;
  for (const el of document.querySelectorAll(SEL)) {
    if (el.__k === undefined) el.__k = n++;
    const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
    if (!window.__all && (r.bottom < -40 || r.top > H + 40)) continue;
    let o = 1, p = el; while (p && p.nodeType === 1) { const cs = getComputedStyle(p); o *= +cs.opacity; if (cs.visibility === 'hidden' || cs.display === 'none') o = 0; p = p.parentElement; }
    /* what plays by itself for good: its own animation loops, or it is a piece of a part that does (the six sports on a
       touch screen play as a film, index.css: a ground's picture comes and goes with its layer, 6 December) */
    const loops = (e) => e.getAnimations && e.getAnimations().some((a) => a.effect && a.effect.getTiming && a.effect.getTiming().iterations === Infinity);
    let forever = false; for (let q = el; q && q.nodeType === 1 && !forever; q = q.parentElement) forever = !!loops(q);
    /* what moves with the scroll by design, all the way across the screen or as its own picture turns: a loop or a
       photograph behind a part, a phone (it rises as it passes), a printed card (it turns over as it comes up) */
    const drift = !!(el.closest('.bgv') || el.closest('.phone') || el.closest('.bcard') || el.matches('.plx img, .plx picture img, .sx__pic video, .plx video'));
    /* a word that lights as it passes (data-light): its contrast on its ground, its own colour at the opacity it is drawn at */
    let lit = null;
    if (el.closest('[data-light]')) {
      const lin = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
      const rgb = (str) => (str.match(/[\d.]+/g) || []).map(Number);
      const Lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
      let g = el.parentElement, bg = null; while (g && g !== document.documentElement) { const c = rgb(getComputedStyle(g).backgroundColor); if (c.length >= 3 && (c.length < 4 || c[3] > 0.5)) { bg = c; break; } g = g.parentElement; }
      const fg = rgb(getComputedStyle(el).color);
      if (bg) { let op = 1, q = el; while (q && q.nodeType === 1) { op *= +getComputedStyle(q).opacity; q = q.parentElement; } const mix = fg.slice(0, 3).map((v, i) => op * v + (1 - op) * bg[i]); const a = Lum(mix), b2 = Lum(bg); lit = (Math.max(a, b2) + 0.05) / (Math.min(a, b2) + 0.05); }
    }
    const deco = !!el.closest('[aria-hidden="true"]');
    /* where it stands in its own part of the page (the page with motion off is shorter where a scene is pinned, so
       places are compared part by part), and whether it is on a pinned stage, where the scene's own rules hold */
    const part = el.closest('main > *, footer'); const pin = !!el.closest('[data-pin]');
    const film = el.tagName === 'VIDEO';
    out[el.__k] = { t: Math.round(r.top * 10) / 10, l: Math.round(r.left * 10) / 10, w: Math.round(r.width), h: Math.round(r.height), o: Math.round(o * 1000) / 1000,
      rel: part ? Math.round((r.top - part.getBoundingClientRect().top) * 10) / 10 : null, pin, film,
      forever, drift, deco, lit: lit === null ? null : Math.round(lit * 100) / 100, name: (el.tagName.toLowerCase() + '.' + String(el.className && el.className.baseVal !== undefined ? el.className.baseVal : el.className || '').split(' ')[0] + ' "' + (el.textContent || el.getAttribute('alt') || '').trim().slice(0, 24) + '"') };
  }
  /* every pinned stage: is it holding (its section spans the screen), and does it stand at the top of the screen;
     and the strength of each beat's words on it */
  const pins = [...document.querySelectorAll('[data-pin]')].map((sec) => {
    const st = sec.querySelector(':scope > .pin'); if (!st || getComputedStyle(st).position !== 'sticky') return null;
    const a = sec.getBoundingClientRect(), b = st.getBoundingClientRect();
    /* how much of a beat's words shows: each beat's words roll through their own window (or, the six names on a desk,
       light in place), so what shows is the part of the words inside their window, at the strength they are drawn */
    const caps = [...sec.querySelectorAll('.beat__words, .sx__nn')].map((c) => {
      let o2 = 1; for (let q = c; q && q !== sec; q = q.parentElement) o2 *= +getComputedStyle(q).opacity;
      const w = c.parentElement.getBoundingClientRect(), r2 = c.getBoundingClientRect();
      const clipped = getComputedStyle(c.parentElement).overflowY !== 'visible';
      const part = clipped ? Math.max(0, Math.min(w.bottom, r2.bottom) - Math.max(w.top, r2.top)) / Math.max(1, w.height) : 1;
      return o2 * part; });
    return { id: sec.id, holding: a.top <= 0.5 && a.bottom >= H - 0.5, top: Math.round(b.top * 10) / 10, h: Math.round(b.height), caps: caps.length ? caps.reduce((x, y2) => x + y2, 0) : null };
  }).filter(Boolean);
  window.__n = n; return { H, y: scrollY, s: out, pins };
};

const PINNED = `(() => [...document.querySelectorAll('body *')].filter((el) => {
  const cs = getComputedStyle(el); if (!/^(fixed|sticky)$/.test(cs.position) || cs.display === 'none' || cs.visibility === 'hidden') return false;
  const r = el.getBoundingClientRect(); if (!r.width || !r.height) return false;
  if (el.closest('.hdr')) return false;   /* the header, and the menu it opens (a <details>, opened by a tap) */
  /* a declared scene's stage, and Features' index of the three: held by the browser (sticky), never fixed */
  if (cs.position === 'sticky' && (el.matches('[data-pin] > .pin') || el.matches('.fx-idx'))) return false;
  return true;
}).map((el) => el.tagName + '.' + el.className + ' ' + getComputedStyle(el).position))()`;
/* every scene: one screen of stage, a length a thumb can cross, and the next part lying over its last screen */
const SCENES = `(() => [...document.querySelectorAll('[data-pin]')].map((sec) => {
  const st = sec.querySelector(':scope > .pin'); const cs = st ? getComputedStyle(st) : null;
  return { id: sec.id, pinned: !!cs && cs.position === 'sticky', len: parseFloat(getComputedStyle(sec).getPropertyValue('--len')), stage: st ? Math.round(st.getBoundingClientRect().height) : 0,
    tall: Math.round(sec.getBoundingClientRect().height), vh: innerHeight, beats: sec.querySelectorAll(':scope > .beat__at').length };
}))()`;
(async () => {
  const b = await chromium.launch();
  /* WIDTHS=320,390,1440 runs those; the default is a phone and a desk */
  for (const [w, h] of (process.env.WIDTHS ? process.env.WIDTHS.split(',').map(Number).map((x) => [x, x < 500 ? 844 : 900]) : [[390, 844], [1440, 900]])) {
    const tag = w < 500 ? (w === 390 ? 'phone' : 'phone' + w) : (w === 1440 ? 'desk' : 'desk' + w);
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 500, hasTouch: w < 500 });
    const page = await ctx.newPage(); const errs = [];
    page.on("pageerror", (e) => errs.push(String(e.message || e)));
    page.on("console", (m) => { if (m.type() === "error" || m.type() === "warning") errs.push(m.type() + ": " + m.text()); });
    await page.goto(`${base}/index.html`, { waitUntil: "load" }); await page.waitForTimeout(1600);
    const st = await page.evaluate(() => ({ cls: document.documentElement.className, st: typeof window.ScrollTrigger, lenis: typeof window.Lenis, scripts: [...document.scripts].map((s) => s.src.replace(/^.*\//, '')).filter(Boolean) }));
    check(`${tag}: one mode, html.glide (no html.motion); ScrollTrigger and Lenis not loaded`, /\bglide\b/.test(st.cls) && !/\bmotion\b/.test(st.cls) && st.st === 'undefined' && st.lenis === 'undefined', JSON.stringify(st));
    const H = await page.evaluate(() => document.documentElement.scrollHeight);
    /* the founder asked for a page whose picture plays with the scroll (5 December): three scenes hold their stage, and
       the page is as long as they need and no longer: at most 17 screens on a phone */
    if (w < 500) check(`${tag}: the page is ${(H / h).toFixed(1)} screens (at most 17)`, H / h <= 17.2, H + 'px');
    const pinned = await page.evaluate(PINNED);
    check(`${tag}: nothing fixed but the header, nothing sticky but a declared stage`, !pinned.length, pinned.slice(0, 4).join(' | '));
    const scenes = await page.evaluate(SCENES);
    /* a touch screen (html.tap, site.css 15e) pins nothing: every scene is its finished part at rest */
    const tap = await page.evaluate(() => document.documentElement.classList.contains('tap'));
    if (tap) check(`${tag}: a touch screen (html.tap): no scene is pinned, each is its part at rest (${scenes.map((sc) => sc.id).join(', ')})`, scenes.length > 0 && scenes.every((sc) => !sc.pinned && sc.stage === sc.tall), JSON.stringify(scenes.filter((sc) => sc.pinned)));
    else {
    /* (12 December) the two scenes of the page as it stands: the app's four beats and the six sports. The check read an
       older page: three scenes (the opening was one until it became the film of 6 December, back on 11 December) and
       none longer than three and a half screens, where since 5 December the six sports take a screen each at the
       founder's word (a flick skipped them all). A length a thumb can cross is now held a beat at a time: no beat of
       a scene longer than one screen of scroll, nor shorter than 0.4 of one. */
    const badScene = scenes.filter((sc) => !sc.pinned || Math.abs(sc.stage - sc.vh) > 1 || !(sc.len > 0 && sc.beats > 0 && sc.len / sc.beats <= 1) || Math.abs(sc.tall - (sc.len + 2) * sc.vh) > 2 || (sc.beats && sc.len / sc.beats < 0.4));
    check(`${tag}: ${scenes.length} scenes, each one screen of stage, a beat no longer than a screen of scroll nor shorter than 0.4 of one (${scenes.map((sc) => sc.id + ' ' + sc.len + ' for ' + sc.beats).join(', ')})`, scenes.length === 2 && !badScene.length, JSON.stringify(badScene));
    }
    let slowBad = [], stillLoops = [], seenLoops = 0;
    for (let y = 0; y < H; y += Math.round(h * 0.83)) {
      await page.evaluate((yy) => scrollTo(0, yy), y); await page.waitForTimeout(1700);
      const bad = await page.evaluate(WAITING); if (bad.length) slowBad.push(`y${y}: ${bad.slice(0, 3).join(", ")}`);
      /* every loop on the screen is playing (moving, never its poster) when it is seen */
      const loops = await page.evaluate(async () => {
        /* a film that can be seen: on the screen, and not the film of a beat that is not showing (those rest, by design) */
        const vs = [...document.querySelectorAll('video[data-video]')].filter((v) => { const r = v.getBoundingClientRect(); if (!(r.bottom > 40 && r.top < innerHeight - 40 && r.width > 0)) return false;
          if (v._beat === false) return false; let o = 1; for (let e = v.parentElement; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o > 0.5; });
        const t0 = vs.map((v) => v.currentTime); await new Promise((r) => setTimeout(r, 400));
        return vs.map((v, i) => ({ src: (v.currentSrc || '').split('/').pop(), playing: !v.paused && v.readyState >= 2 && v.currentTime !== t0[i] }));
      });
      seenLoops += loops.length; loops.filter((l) => !l.playing).forEach((l) => stillLoops.push(`y${y}: ${l.src}`));
    }
    check(`${tag}: a slow read leaves nothing waiting on any screen`, !slowBad.length, slowBad.slice(0, 4).join(" | "));
    check(`${tag}: every film that can be seen is playing when it is seen (${seenLoops} seen)`, !stillLoops.length && seenLoops > 0, stillLoops.slice(0, 4).join(" | "));
    /* a flick: three screens in one go, then the thumb stops; the arrivals play out, and then nothing moves for 2 s */
    const pinnedAfter = await page.evaluate(PINNED);
    check(`${tag}: still nothing fixed but the header and nothing sticky but a declared stage, after a read`, !pinnedAfter.length, pinnedAfter.slice(0, 4).join(' | '));
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(400);
    let flickBad = [], still = [];
    for (let y = 0; y < H; y += Math.round(h * 3.1)) {
      await page.evaluate((yy) => scrollTo(0, yy), y); await page.waitForTimeout(1900);
      const bad = await page.evaluate(WAITING); if (bad.length) flickBad.push(`y${y}: ${bad.slice(0, 3).join(", ")}`);
      const a = await page.evaluate(MOVES); await page.waitForTimeout(2000); const z = await page.evaluate(MOVES);
      const moved = Object.keys({ ...a, ...z }).filter((k) => a[k] !== z[k]);
      if (moved.length) still.push(`y${y}: ${moved.slice(0, 3).map((k) => k + ' ' + (a[k] || '-') + ' → ' + (z[k] || '-')).join(', ')}`);
    }
    check(`${tag}: after each flick the screen is whole once the scroll stops`, !flickBad.length, flickBad.slice(0, 4).join(" | "));
    check(`${tag}: once the arrivals have played, no transform changes for 2 s after a stop`, !still.length, still.slice(0, 3).join(" | "));
    /* a jump to the foot (the footer's link to the top, the header's anchors) */
    await page.evaluate(() => scrollTo(0, document.documentElement.scrollHeight)); await page.waitForTimeout(1800);
    const footBad = await page.evaluate(WAITING);
    check(`${tag}: a jump to the foot lands on a finished screen`, !footBad.length, footBad.slice(0, 3).join(', '));
    /* Open Nosca stands in the header at every width */
    const key = await page.evaluate(() => { const k = document.querySelector('.hdr__key'); if (!k) return null; const r = k.getBoundingClientRect(), cs = getComputedStyle(k); return { w: Math.round(r.width), vis: cs.display !== 'none' && cs.visibility !== 'hidden' && r.right <= innerWidth + 1 && r.left >= -1 }; });
    check(`${tag}: Open Nosca stands in the header`, !!(key && key.vis && key.w > 40), JSON.stringify(key));
    /* every part of the page from the header, straight there: the header's words on a desk, its menu under 1100 (and the
       menu closes behind the link). The WhatsApp import is on Features alone, so nothing on the home page names it */
    for (const part of ['product', 'sports', 'story', 'pilot']) {
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(350);
      const words = await page.evaluate(() => getComputedStyle(document.querySelector('.hdr__nav')).display !== 'none');
      if (words) await page.click(`.hdr__nav a[href="#${part}"]`);
      else { await page.click('.hdr__menu'); await page.waitForTimeout(500); await page.click(`.menu a[href="#${part}"]`); }
      await page.waitForTimeout(1700);
      const r = await page.evaluate((i) => { const el = document.getElementById(i); const hd = document.querySelector('.hdr').offsetHeight; const d = document.querySelector('.hdr__more'); return { top: Math.round(el.getBoundingClientRect().top), hd, menuOpen: !!(d && d.open) }; }, part);
      check(`${tag}: the header's ${part} (${words ? 'a word in the header' : 'the menu'}) lands its part under the header`, Math.abs(r.top - r.hd) <= 3 && !r.menuOpen, JSON.stringify(r));
    }
    /* the old addresses of the coach's part and the player's part land on their beats of the one scene, that beat showing */
    for (const [hash, beat] of [['#coach', 0], ['#feed', 1]]) {
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(300);
      await page.evaluate((hh) => window.Site.toHash(hh), hash); await page.waitForTimeout(900);
      /* on a touch screen whose part plays as a film (7 December, index.js): the link lands on the part, that beat showing */
      if (tap && await page.evaluate(() => !!document.querySelector('#product.is-film'))) {
        await page.waitForTimeout(1200);
        const f = await page.evaluate((hh) => { const s = document.getElementById('product'), wd = document.querySelector(hh + ' .beat__words'), hd = document.querySelector('.hdr').offsetHeight; let o = 1; for (let e = wd; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; let c = 1; for (let e = document.querySelector(hh + ' .beat__copy'); e && e.nodeType === 1; e = e.parentElement) c *= +getComputedStyle(e).opacity; return { top: Math.round(s.getBoundingClientRect().top), hd, words: +(o * c).toFixed(2), on: document.querySelector(hh).classList.contains('is-on') }; }, hash);
        check(`${tag}: ${hash} lands on the app's part with its beat showing (the part plays as a film)`, Math.abs(f.top - f.hd) <= 3 && f.words > 0.99 && f.on, JSON.stringify(f));
        continue;
      }
      /* on a touch screen the beat is a block of the page at rest: it lands under the header, its words whole */
      if (tap) {
        const q = await page.evaluate((hh) => { const el = document.querySelector(hh), wd = el.querySelector('.beat__words'), hd = document.querySelector('.hdr').offsetHeight; let o = 1; for (let e = wd; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return { top: Math.round(el.getBoundingClientRect().top), hd, words: +o.toFixed(2) }; }, hash);
        await page.waitForTimeout(1200);
        const q2 = await page.evaluate((hh) => { const wd = document.querySelector(hh + ' .beat__words'); let o = 1; for (let e = wd; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return +o.toFixed(2); }, hash);
        check(`${tag}: ${hash} lands its beat under the header, its words showing`, Math.abs(q.top - q.hd) <= 3 && q2 > 0.99, JSON.stringify({ ...q, after: q2 }));
        continue;
      }
      const r = await page.evaluate(() => { const caps = [...document.querySelectorAll('#product .beat__words')].map((c) => { const w = c.parentElement.getBoundingClientRect(), q = c.getBoundingClientRect(); return +(Math.max(0, Math.min(w.bottom, q.bottom) - Math.max(w.top, q.top)) / Math.max(1, w.height)).toFixed(2); }); const st = document.querySelector('#product > .pin').getBoundingClientRect(); return { caps, top: Math.round(st.top), hd: document.querySelector('.hdr').offsetHeight }; });
      check(`${tag}: ${hash} lands on its beat of the scene, its words showing`, r.caps[beat] > 0.95 && r.caps.every((o, i) => i === beat || o < 0.05) && r.top <= r.hd + 1, JSON.stringify(r));
    }
    /* 7 December: the founder asked for "Moving from WhatsApp to Nosca" on the home page, so WhatsApp is named in that
       one part (#whatsapp) and nowhere else on the page, and nothing links to an import screen. */
    const wa = await page.evaluate(() => ({ part: !!document.querySelector('main #whatsapp'), links: document.querySelectorAll('main a[href*="import"], .hdr a[href*="import"], #import').length, elsewhere: [...document.querySelectorAll('main section')].filter((x) => x.id !== 'whatsapp' && /whatsapp/i.test(x.textContent)).map((x) => x.id || x.className) }));
    check(`${tag}: the home page names WhatsApp in its own part alone (Moving from WhatsApp)`, wa.part && wa.links === 0 && !wa.elsewhere.length, JSON.stringify(wa));
    const wide = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    check(`${tag}: console clean, no sideways scroll`, !errs.length && wide <= 1, errs.slice(0, 3).join(" | ") + " · wide " + wide);
    await page.screenshot({ path: `${out}/${tag}-pilot.png` });
    await ctx.close();
  }
  /* ── an iPhone's momentum scroll, on both pages: IntersectionObserver and requestAnimationFrame held through each
     fling of about a screen and let go only at its stop. Every picture and loop is held back a second, so a box that
     is not reserved shows as a shift. Each piece's own place is read off the same page with motion off. */
  const WIDTHS_N = process.env.WIDTHS ? process.env.WIDTHS.split(',').map(Number) : [390, 1440];
  for (const pageName of ['index.html', 'features.html']) for (const wv of WIDTHS_N) {
    const [w, h] = SIZES[wv] || [wv, wv < 500 ? 844 : 900];
    const tag = `${pageName.replace('.html', '')} ${w}, iPhone's scroll`;
    const ctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 800, hasTouch: w < 800 });
    const page = await ctx.newPage();
    await page.addInitScript(HOLD);
    await page.route(/\.(webp|avif|jpg|png|mp4)(\?|$)/, async (route) => { await new Promise((r) => setTimeout(r, 1000)); route.continue(); });
    const errs = []; page.on('pageerror', (e) => errs.push(String(e)));
    await page.goto(`${base}/${pageName}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5500);   /* the opening's own entrance, which plays as the page loads, is over */
    const total = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    const tapM = await page.evaluate(() => document.documentElement.classList.contains('tap'));
    const rctx = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 800, hasTouch: w < 800, reducedMotion: 'reduce' });
    const ref = await rctx.newPage();
    await ref.goto(`${base}/${pageName}`, { waitUntil: 'load' }); await ref.waitForTimeout(800);
    /* where every piece stands in its own part with motion off, read once for the whole page */
    await ref.evaluate(() => { window.__all = true; });
    const fin = await ref.evaluate(SAMPLE);
    const A = [], B = [], P = []; let held = 0;
    let y = 0, flings = 0;
    while (y < total - 2 && flings < 60) {
      const to = Math.min(total, y + Math.round(h * 1.05)), steps = 12;
      await page.evaluate(() => window.__hold());
      let mid = null;
      for (let i = 1; i <= steps; i++) {
        const k = i / steps, e = 1 - Math.pow(1 - k, 2.4);     /* a fling: fast, then easing to the stop */
        await page.evaluate((yy) => window.scrollTo(0, yy), Math.round(y + (to - y) * e));
        await page.waitForTimeout(34);
        if (i === Math.round(steps / 2)) mid = await page.evaluate(SAMPLE);
      }
      await page.waitForTimeout(120);
      let s1 = await page.evaluate(SAMPLE);                         /* the stop, the callbacks still held */
      await page.evaluate(() => window.__let());
      await page.waitForTimeout(tapM ? 1900 : 1500);
      let s2 = await page.evaluate(SAMPLE);                         /* 1.5 s after they were let go */
      /* ON A TOUCH SCREEN (html.tap) a piece ARRIVES when the callbacks are let go: it plays its own entrance once, on
         its own clock (site.css 15e), and may hold its first frame through a fling until then. So there the page is
         read once those entrances have played (1.9 s after the stop): every piece wholly on the screen whole and in its
         place, and then nothing at all changes for a second more. */
      if (tapM) { await page.waitForTimeout(1000); s1 = s2; s2 = await page.evaluate(SAMPLE); mid = null; }
      /* (12 December) A STOP ON A SEAM GLIDES ON TO THE WHOLE BEAT (live.js settle, 5 December: seen by the founder as a
         recording and said yes to): the one thing that may move the page after a stop is the page itself, gliding on by
         the browser's smooth scroll to the beat it was heading for, inside a pinned scene. The check read the page from
         before it. So where the page has moved since the stop, it is read again where the glide landed, and from there
         nothing may change at all. */
      else if (Math.abs(s2.y - s1.y) > 1) { await page.waitForTimeout(1200); s1 = await page.evaluate(SAMPLE); await page.waitForTimeout(1500); s2 = await page.evaluate(SAMPLE); }
      for (const k of Object.keys(s1.s)) {
        const a = s1.s[k], c = s2.s[k]; if (!c || a.forever) continue;
        /* a film may start when the callbacks are let go (its still stands in its place until then); it may not move */
        const strength = a.film ? 0 : Math.abs(a.o - c.o);
        if (Math.abs(a.t - c.t) > 1 || Math.abs(a.l - c.l) > 1 || strength > 0.02) A.push(`y${s1.y}: ${a.name} ${a.o}→${c.o} @${a.t}→${c.t}`);
      }
      /* a scene that is holding: its stage at the top of the screen to the pixel, mid-fling and at the stop, and at the
         stop a beat's words showing (never a stage with nothing said) */
      for (const [label, smp] of [['stop', s1], ['mid', mid]]) for (const pn of (smp ? smp.pins : [])) {
        if (!pn.holding) continue; held++;
        if (Math.abs(pn.top) > 1 || Math.abs(pn.h - smp.H) > 1) P.push(`${label} y${smp.y}: #${pn.id} stage at ${pn.top}, ${pn.h} tall`);
        if (label === 'stop' && pn.caps !== null && pn.caps < 0.85) P.push(`stop y${smp.y}: #${pn.id} a beat's words not showing (${pn.caps.toFixed(2)} of a window filled)`);
      }
      for (const k of Object.keys(s2.s)) if (!s1.s[k] && !s2.s[k].forever && s2.s[k].t > -1 && s2.s[k].t < s2.H) A.push(`y${s2.y}: ${s2.s[k].name} appeared after the stop`);
      for (const [label, smp] of [['stop', s1], ['mid', mid]]) {
        if (!smp) continue;
        for (const k of Object.keys(smp.s)) {
          const a = smp.s[k]; if (a.forever || a.drift || a.deco) continue;
          if (a.pin) continue;                                     /* on a stage the scene's own rules hold (above) */
          if (a.t < 0 || a.t + a.h > smp.H) continue;
          if (a.lit !== null) { if (a.lit < 3) B.push(`${label} y${smp.y}: ${a.name} lit word at ${a.lit}:1, under 3:1 @${a.t}`); }
          else if (a.o < 0.99) B.push(`${label} y${smp.y}: ${a.name} at opacity ${a.o} @${a.t}`);
          if (label === 'stop') { const f = fin.s[k]; if (f && f.rel !== null && a.rel !== null && (Math.abs(f.rel - a.rel) > 1 || Math.abs(f.l - a.l) > 1)) B.push(`stop y${smp.y}: ${a.name} ${Math.round(a.rel - f.rel)}px off its place in its part @${a.t}`); }
        }
      }
      y = s1.y; flings++;
      if (to >= total) break;
    }
    const cls = await page.evaluate(() => window.__cls);
    if (tapM) {
      check(`${tag} (touch): once the pieces a stop let go have arrived, nothing changes for a second more (${flings} flings${A.length ? ', ' + A.length + ' pieces moved or appeared' : ''})`, !A.length, A.slice(0, 5).join(' | '));
      check(`${tag} (touch): after each stop and the entrances it lets go, every piece wholly on the screen is whole and in its place${B.length ? ' (' + B.length + ' not)' : ''}`, !B.length, B.slice(0, 5).join(' | '));
      if (pageName === 'index.html') check(`${tag} (touch): no stage ever holds the screen`, !held && !P.length, P.slice(0, 5).join(' | '));
    } else {
    check(`${tag}: nothing changes when the held callbacks are let go at the stop (${flings} flings${A.length ? ', ' + A.length + ' pieces moved or appeared' : ''})`, !A.length, A.slice(0, 5).join(' | '));
    check(`${tag}: every piece wholly on the screen is whole and in its place, mid-fling and at the stop${B.length ? ' (' + B.length + ' not)' : ''}`, !B.length, B.slice(0, 5).join(' | '));
    if (pageName === 'index.html') check(`${tag}: a holding stage stands at the top of the screen to the pixel and shows a beat's words (${held} looks at one)${P.length ? ' (' + P.length + ' not)' : ''}`, !P.length && held > 0, P.slice(0, 5).join(' | '));
    }
    check(`${tag}: nothing shifts while the pictures load a second late (layout shift ${cls.toFixed(4)})`, cls < 0.001);
    check(`${tag}: no script errors`, !errs.length, errs.slice(0, 2).join(' | '));
    await ctx.close(); await rctx.close();
  }

  /* ── A VISITOR WHO FLINGS STRAIGHT TO A PART (5 December: the three phones that fan were seen as white screens in
     black cases when the page was jumped to them). On a fast 4G line (170 ms a round trip, 9 Mbit/s down) the page is
     opened and jumped AT ONCE to where its phones are (the home page: the three that fan, the middle of the six
     sports, the middle of the app in the hand; Features: each of its three), and looked at 450 ms later: every phone
     on the screen shows its picture or, until that is in, the picture's own blurred placeholder, and is painted so
     (the middle of its screen is never one flat colour). Then the page is opened again and its opening read for six
     seconds: by then every screen a phone can show is in, wherever on the page it stands, and a jump lands on
     finished phones. */
  const PLACES = {
    'index.html': [
      ['the three phones that fan', `(() => { const f = document.querySelector('.rl__fan'); return f.getBoundingClientRect().top + scrollY - innerHeight * 0.25; })()`],
      ['the middle of the six sports', `(() => { const s = document.querySelector('#sports'); return s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * 0.5; })()`],
      ['the middle of the app in the hand', `(() => { const s = document.querySelector('#product'); return s.getBoundingClientRect().top + scrollY + (s.offsetHeight - innerHeight) * 0.5; })()`]],
    'features.html': ['coach', 'player', 'parent'].map((id) => [`the ${id}'s screens`, `(() => { const s = document.querySelector('#${id} .phone'); return s.getBoundingClientRect().top + scrollY - innerHeight * 0.3; })()`])
  };
  /* every phone showing on the screen: the pictures it shows (in, or on a placeholder) and the middle of its screen */
  const PHONES = `(() => { const out = [];
    for (const sc of document.querySelectorAll('.phone__screen')) {
      const r = sc.getBoundingClientRect(); if (r.width < 40) continue;
      const vis = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0)) * Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
      if (vis < r.width * r.height * 0.6) continue;
      const strength = (el) => { let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); o *= +cs.opacity; if (cs.visibility === 'hidden' || cs.display === 'none') o = 0; } return o; };
      if (strength(sc) < 0.9) continue;
      /* a phone on a held stage that the next part has already slid over is not on the screen */
      const cx = r.left + r.width / 2, cy = r.top + r.height / 2; let under = false;
      for (let n = (sc.closest('main > *') || {}).nextElementSibling; n && !under; n = n.nextElementSibling) { const q = n.getBoundingClientRect(); under = q.top <= cy && q.bottom >= cy && q.left <= cx && q.right >= cx; }
      if (under) continue;
      const pics =[...sc.querySelectorAll('img')].filter((im) => { const q = im.getBoundingClientRect(); return q.width > 8 && strength(im) > 0.05 && q.bottom > r.top + 6 && q.top < r.bottom - 6; })
        .map((im) => ({ f: (im.currentSrc || im.src).split('/').pop(), in: !!(im.complete && im.naturalWidth), ph: /^url\\("data:image/.test(getComputedStyle(im).backgroundImage) }));
      out.push({ name: pics.map((p) => p.f).join('+') || 'no picture', pics, box: [Math.round(r.left + r.width * 0.3), Math.round(r.top + r.height * 0.25), Math.round(r.width * 0.4), Math.round(r.height * 0.5)] });
    }
    return out; })()`;
  /* how far from one flat colour each box of a screenshot is (the standard deviation of its brightness, 0 to 255) */
  const lab = await (await b.newContext()).newPage();
  const spread = (png, boxes) => lab.evaluate(async ({ b64, boxes }) => {
    const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    return boxes.map(([x, y, w, h]) => { const d = g.getImageData(x, y, w, h).data; let n = 0, s = 0, s2 = 0;
      for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; n++; s += l; s2 += l * l; }
      const m = s / n; return +Math.sqrt(Math.max(0, s2 / n - m * m)).toFixed(2); });
  }, { b64: png.toString('base64'), boxes });
  const line4g = async (ctx, page) => { const cdp = await ctx.newCDPSession(page); await cdp.send('Network.enable'); await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 170, downloadThroughput: 9e6 / 8, uploadThroughput: 1.5e6 / 8 }); };
  for (const pageName of ['index.html', 'features.html']) for (const wv of WIDTHS_N) {
    const [w, h] = SIZES[wv] || [wv, wv < 500 ? 844 : 900];
    const tag = `${pageName.replace('.html', '')} ${w}, a fling straight to a part`;
    const opts = { viewport: { width: w, height: h }, deviceScaleFactor: 1, isMobile: w < 800, hasTouch: w < 800 };
    const look = async (page, bad, place, mustBeIn) => {
      const phones = await page.evaluate(PHONES);
      const flat = phones.length ? await spread(await page.screenshot(), phones.map((p) => p.box)) : [];
      phones.forEach((p, i) => {
        if (!p.pics.length) bad.push(`${place}: a phone with no picture`);
        for (const pic of p.pics) { if (mustBeIn ? !pic.in : !(pic.in || pic.ph)) bad.push(`${place}: ${pic.f} ${mustBeIn ? 'not in' : 'neither in nor on a placeholder'}`); }
        if (flat[i] < 1) bad.push(`${place}: ${p.name} is one flat colour (spread ${flat[i]})`);
      });
      return phones;
    };
    /* at once */
    const badA = []; let seenA = 0, waiting = 0;
    for (const [place, at] of PLACES[pageName]) {
      const ctx = await b.newContext(opts); const page = await ctx.newPage(); await line4g(ctx, page);
      await page.goto(`${base}/${pageName}`, { waitUntil: 'domcontentloaded' });
      await page.evaluate(`scrollTo(0, ${at})`); await page.waitForTimeout(450);
      const phones = await look(page, badA, place, false);
      seenA += phones.length; waiting += phones.filter((p) => p.pics.some((x) => !x.in)).length;
      if (!phones.length) badA.push(`${place}: no phone on the screen`);
      await page.screenshot({ path: `${out}/fling-${pageName.replace('.html', '')}-${w}-${place.replace(/[^a-z]+/g, '-')}.png` });
      await ctx.close();
    }
    check(`${tag}: at once, on a fast 4G line, every phone on the screen (${seenA}, ${waiting} of them still waiting for a picture 450 ms after landing) is its picture or its blurred placeholder, never a blank screen`, !badA.length && seenA > 0, badA.slice(0, 4).join(' | '));
    /* after the opening has been read for six seconds */
    const badB = []; let seenB = 0;
    const ctx = await b.newContext(opts); const page = await ctx.newPage(); await line4g(ctx, page);
    await page.goto(`${base}/${pageName}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(6000);
    const late = await page.evaluate(() => [...document.querySelectorAll('.phone img')].filter((im) => im.getClientRects().length && !(im.complete && im.naturalWidth)).map((im) => (im.currentSrc || im.src).split('/').pop()));
    for (const [place, at] of PLACES[pageName]) {
      await page.evaluate(`scrollTo(0, ${at})`); await page.waitForTimeout(450);
      seenB += (await look(page, badB, place, true)).length;
    }
    check(`${tag}: after six seconds of the opening every screen a phone can show is in (${late.length} are not), and a jump lands on finished phones (${seenB} looked at)`, !late.length && !badB.length && seenB > 0, late.slice(0, 4).concat(badB.slice(0, 4)).join(' | '));
    await ctx.close();
  }
  await lab.context().close();

  /* ── the phones' clocks: the visitor's own time in every phone, in the iPhone's form for the locale; 9:41 with no
     script. The clock stands at 14:07 on 28 November. */
  for (const [locale, want] of [['en-US', '2:07'], ['en-GB', '14:07']]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, locale });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(2026, 10, 28, 14, 7, 30));
    for (const pageName of ['index.html', 'features.html']) {
      await page.goto(`${base}/${pageName}`, { waitUntil: 'load' }); await page.waitForTimeout(600);
      const t = await page.evaluate(() => [...document.querySelectorAll('[data-clock]')].map((e) => e.textContent));
      const same = t.length > 1 && t.every((x) => x === t[0]);
      check(`${pageName} ${locale}: every phone (${t.length}) shows the same live time, ${want}, not 9:41`, same && t[0] === want && t[0] !== '9:41', JSON.stringify([...new Set(t)]));
    }
    await ctx.close();
  }
  /* ── and in every phone it can be seen: each phone brought into view at 390 and 1440 carries its clock, at full
     strength, drawn over its screen (hit-tested with the clock's own pointer events on), never 9:41 */
  for (const w of [390, 1440]) {
    const ctx = await b.newContext({ viewport: { width: w, height: w >= 1000 ? 900 : 844 }, isMobile: w < 800, hasTouch: w < 800 });
    const page = await ctx.newPage();
    await page.clock.setFixedTime(new Date(2026, 10, 28, 14, 7, 30));   /* one minute for the whole walk, or a phone read at 7:59 differs from one read at 7:58 */
    for (const pageName of ['index.html', 'features.html']) {
      await page.goto(`${base}/${pageName}`, { waitUntil: 'load' }); await page.waitForTimeout(700);
      const n = await page.evaluate(() => document.querySelectorAll('.phone').length); const seen = [];
      for (let i = 0; i < n; i++) {
        await page.evaluate((k) => {
          const el = document.querySelectorAll('.phone')[k];
          /* a phone of the app's part where it plays as a film (a touch screen, 7 December): its beat is shown by its
             name, as a visitor's tap shows it, and the part is looked at whole under the header */
          const film = el.closest('.app.is-film');
          if (film) {
            const j = [...film.querySelectorAll('.beat')].indexOf(el.closest('.beat'));
            const nm = film.querySelectorAll('.bar__names > b')[j]; if (nm) nm.click();
            scrollTo(0, film.getBoundingClientRect().top + scrollY - document.querySelector('.hdr').offsetHeight);
            return;
          }
          /* a phone that belongs to a beat of a pinned scene is looked at where the page shows it: in its beat */
          const beat = el.closest('[data-beat]'), sec = el.closest('[data-pin]');
          const marks = sec ? [...sec.querySelectorAll(':scope > .beat__at')] : [];
          const at = beat && marks.length ? marks[[...sec.querySelectorAll('[data-beat]')].indexOf(beat)] : null;
          if (at && at.getClientRects().length) { const r = at.getBoundingClientRect(); scrollTo(0, r.top + scrollY + r.height / 2 - innerHeight / 2); }
          else if (sec && getComputedStyle(sec.querySelector(':scope > .pin')).position === 'sticky') scrollTo(0, sec.getBoundingClientRect().top + scrollY + innerHeight * 0.5);
          else scrollTo(0, el.getBoundingClientRect().top + scrollY - innerHeight * 0.25);
        }, i);
        await page.waitForTimeout(1200);
        seen.push(await page.evaluate((k) => {
          const t = document.querySelectorAll('.phone')[k].querySelector('[data-clock]'); if (!t) return 'none';
          const r = t.getBoundingClientRect(); let o = 1; for (let e = t; e && e !== document.body; e = e.parentElement) { const cs = getComputedStyle(e); o *= +cs.opacity; if (cs.visibility === 'hidden' || cs.display === 'none') o = 0; }
          const pe = t.style.pointerEvents; t.style.pointerEvents = 'auto'; const hit = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); t.style.pointerEvents = pe;
          return (hit && (hit === t || t.contains(hit))) && o > 0.95 && r.width > 8 ? t.textContent : `hidden ${t.textContent} o${o.toFixed(2)}`;
        }, i));
      }
      const ok = n > 1 && seen.every((x) => x === seen[0]) && /^\d{1,2}:\d\d$/.test(seen[0]) && seen[0] !== '9:41';
      check(`${pageName} ${w}: the live time can be seen in every phone (${n})`, ok, JSON.stringify([...new Set(seen)]));
    }
    await ctx.close();
  }
  {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, javaScriptEnabled: false });
    const page = await ctx.newPage();
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    const t = await page.evaluate(() => [...document.querySelectorAll('[data-clock]')].map((e) => e.textContent));
    check(`index.html with no script: every phone reads 9:41`, t.length > 1 && t.every((x) => x === '9:41'), JSON.stringify([...new Set(t)]));
    await ctx.close();
  }

  /* ── EVERY WORD SHOWS (12 December: on a phone a part arrives once, on its own clock, and waits for it as its FROM
     frame, site.css 15f). With no script, with Reduce Motion, with Save-Data, and on a phone read slowly to the foot:
     every piece of text in the page and its foot is at full strength and home (a headline's word risen, nothing left
     on its way), the parts that play as films on a phone (the app, the six sports) apart. */
  const WORDS = () => {
    const bad = []; let n = 0;
    for (const el of document.querySelectorAll('main h1, main h2, main h3, main p, main li, main dt, main dd, main a, main .wd > span, footer a, footer p')) {
      const r = el.getBoundingClientRect(); if (r.width < 2 || r.height < 2) continue;
      if (el.closest('[aria-hidden="true"]') && !el.closest('.wd')) continue;
      if (el.closest('#product.is-film, html.tap #sports')) continue;
      n++;
      let o = 1; for (let e = el; e && e.nodeType === 1; e = e.parentElement) { const cs = getComputedStyle(e); o *= +cs.opacity; if (cs.visibility === 'hidden' || cs.display === 'none') o = 0; }
      const tf = getComputedStyle(el).transform;
      if (o < 0.99 || (tf !== 'none' && tf !== 'matrix(1, 0, 0, 1, 0, 0)')) bad.push(`${el.tagName}.${String(el.className).split(' ')[0]} "${(el.textContent || '').trim().slice(0, 24)}" o=${o.toFixed(2)} ${tf}`);
    }
    return { n, bad };
  };
  for (const [label, opts, saveData] of [['no script', { javaScriptEnabled: false }], ['Reduce Motion', { reducedMotion: 'reduce' }], ['Save-Data', {}, true], ['a phone read slowly to the foot', {}]]) {
    const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, ...opts });
    const page = await ctx.newPage();
    if (saveData) await page.addInitScript(() => { Object.defineProperty(navigator, 'connection', { value: { saveData: true }, configurable: true }); });
    await page.goto(`${base}/index.html`, { waitUntil: 'load' }); await page.waitForTimeout(800);
    const tall = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let y = 0; y < tall; y += 400) { await page.evaluate((yy) => scrollTo(0, yy), y); await page.waitForTimeout(opts.javaScriptEnabled === false || opts.reducedMotion ? 40 : 260); }
    await page.waitForTimeout(2200);
    const r = await page.evaluate(WORDS);
    check(`index.html, ${label}: every word whole and home (${r.n} pieces of text)`, r.n > 40 && !r.bad.length, r.bad.slice(0, 4).join(' | '));
    await ctx.close();
  }

  /* the old pages' addresses still land */
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 } }); const page = await ctx.newPage();
  for (const [from, to] of [['product.html', 'index.html#product'], ['story.html', 'index.html#story'], ['partners.html', 'index.html']]) {
    await page.goto(`${base}/${from}`, { waitUntil: 'load' }); await page.waitForTimeout(900);
    const u = page.url().replace(base + '/', '');
    check(`${from} sends to ${to}`, u === to, u);
  }
  await ctx.close();
  await b.close();
  console.log(`glide-check: ${pass}/${pass + fail} passed`);
})();
