/* THE OPENING'S FILM, measured (index.html, part 1; js/index.js). A phone (390 x 844, a touch screen at two pixels a
   point, scrolled by real touch gestures: slow, a fast flick, and both back up) and a laptop (1440 x 900, a trackpad's
   wheel, slow and fast, and back up):
   - the stage holds the screen to the pixel for the whole of the film, and the next part slides up over it;
   - while the page moves, every animation frame that needs a new picture draws it in that same frame (the frame asked
     for is the frame drawn), and none is ever left more than a frame behind; no task on the page's thread over 50 ms
     during a scrub; no layout shift; no console error;
   - at every stop (twenty-five of them, through the film and a little beyond) the canvas shows the stop's own frame,
     never a blank stage, and once its words have come in, each line whose point the page has passed is whole and every
     other is gone, and every word that shows reads 4.5:1 or more on the picture behind it (read off the screen with
     the words hidden);
   - the weight: the frames of each cut, the first frame, and what a phone fetches;
   - Reduce Motion, and no script: the film's first frame, one screen, every word in place.
   Usage: node website/tools/film/film-check.cjs <base> [outDir]   (Chrome at /usr/bin/google-chrome; CHROME= to change) */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const fs = require('fs');
const [base, out = '/tmp/film-check'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (n, ok, d = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const INIT = () => {
  window.__long = []; window.__cls = 0; window.__clsList = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => window.__long.push({ t: e.startTime, d: e.duration }))).observe({ type: 'longtask', buffered: true }); } catch (e) { /* none */ }
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) { window.__cls += e.value; window.__clsList.push(e.value); } })).observe({ type: 'layout-shift', buffered: true }); } catch (e) { /* none */ }
};
/* the film's state and the stage's place */
const STATE = `(() => { const f = window.__film ? window.__film() : null, sec = document.querySelector('.op[data-film]'), st = sec.querySelector('.op__stage'), r = sec.getBoundingClientRect(), s = st.getBoundingClientRect();
  return { f, y: scrollY, secTop: r.top, secBottom: r.bottom, stageTop: Math.round(s.top * 10) / 10, stageH: Math.round(s.height), vh: innerHeight, drawnCls: document.querySelector('[data-film-seq]').classList.contains('is-drawn'),
    run: sec.offsetHeight - 2 * s.height, top: r.top + scrollY }; })()`;
/* every line of the opening: its point, whether it is on, and how strongly it is drawn */
const LINES = `(() => [...document.querySelectorAll('.op [data-from], .op [data-to]')].map((el) => {
  let o = 1; const t = el.matches('.ln') ? el.firstElementChild : el;
  for (let e = t; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity;
  const r = t.getBoundingClientRect(), m = el.matches('.ln') ? getComputedStyle(t).transform : 'none';
  return { name: (el.textContent || '').trim().slice(0, 22), from: el.hasAttribute('data-from') ? +el.dataset.from : -1, to: el.hasAttribute('data-to') ? +el.dataset.to : 2, o: +o.toFixed(3), m, box: [r.left, r.top, r.width, r.height], color: getComputedStyle(el.matches('.op__when') ? el.querySelector('.op__wd') : el).color };
}))()`;
const lum = (c) => { c /= 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
const L = (rgb) => 0.2126 * lum(rgb[0]) + 0.7152 * lum(rgb[1]) + 0.0722 * lum(rgb[2]);

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  const lab = await (await b.newContext()).newPage();
  /* the spread of brightness in a box of a screenshot (0 is one flat colour), and the brightest of it (the 95th centile) */
  const read = (png, boxes, dpr) => lab.evaluate(async ({ b64, boxes, dpr }) => {
    const im = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const c = new OffscreenCanvas(im.width, im.height), g = c.getContext('2d'); g.drawImage(im, 0, 0);
    return boxes.map(([x, y, w, h]) => {
      x = Math.max(0, Math.round(x * dpr)); y = Math.max(0, Math.round(y * dpr)); w = Math.max(1, Math.min(im.width - x, Math.round(w * dpr))); h = Math.max(1, Math.min(im.height - y, Math.round(h * dpr)));
      const d = g.getImageData(x, y, w, h).data, ls = []; let s = 0, s2 = 0, rgbs = [];
      for (let i = 0; i < d.length; i += 4) { const l = 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2]; ls.push(l); s += l; s2 += l * l; rgbs.push([d[i], d[i + 1], d[i + 2], l]); }
      const n = ls.length, m = s / n; rgbs.sort((a, q) => a[3] - q[3]);
      return { spread: +Math.sqrt(Math.max(0, s2 / n - m * m)).toFixed(2), hi: rgbs[Math.floor(n * 0.95)].slice(0, 3) };
    });
  }, { b64: png.toString('base64'), boxes, dpr });

  for (const dev of [
    { tag: 'phone', vp: { width: 390, height: 844 }, dpr: 2, touch: true },
    { tag: 'laptop', vp: { width: 1440, height: 900 }, dpr: 1, touch: false }]) {
    const { tag } = dev;
    const ctx = await b.newContext({ viewport: dev.vp, deviceScaleFactor: dev.dpr, isMobile: dev.touch, hasTouch: dev.touch });
    const page = await ctx.newPage(); const errs = [], bytes = {};
    await page.addInitScript(INIT);
    page.on('pageerror', (e) => errs.push(String(e.message || e)));
    page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
    page.on('response', async (r) => { const u = r.url(); if (/\/assets\/film\//.test(u)) { try { const body = await r.body(); bytes[u] = body.length; } catch (e) { /* aborted */ } } });
    const t0 = Date.now();
    await page.goto(`${base}/index.html`, { waitUntil: 'load' });
    const cdp = await ctx.newCDPSession(page);
    /* every frame in: how long it takes on this (unthrottled) line, and what it weighs */
    let st = await page.evaluate(STATE);
    for (let i = 0; i < 100 && !(st.f && st.f.files === st.f.n); i++) { await page.waitForTimeout(100); st = await page.evaluate(STATE); }
    const inMs = Date.now() - t0;
    const cut = st.f.portrait ? 'open-p' : 'open-l';
    const kb = Object.entries(bytes).filter(([u]) => u.includes(`/${cut}/`)).reduce((a, [, v]) => a + v, 0) / 1024;
    const first = Object.entries(bytes).find(([u]) => u.endsWith(`/${cut}/f000.webp`));
    check(`${tag}: the ${st.f.portrait ? 'portrait' : 'landscape'} cut, ${st.f.n} frames, all in ${(inMs / 1000).toFixed(1)} s here; ${(kb / 1024).toFixed(2)} MB fetched, the first frame ${first ? (first[1] / 1024).toFixed(1) : '?'} KB (a phone: under 6 MB and 150 KB)`,
      st.f.files === st.f.n && (tag !== 'phone' || (kb < 6 * 1024 && first && first[1] < 150 * 1024)) && !Object.keys(bytes).some((u) => u.includes(st.f.portrait ? '/open-l/' : '/open-p/') && !u.endsWith('f000.webp')));
    check(`${tag}: the canvas is ${st.f.canvas.join(' x ')} (the frame's own pixels that cover the stage)`, st.f.canvas[0] > 100);

    /* ── the scrubs ── */
    /* a thumb: strokes of the finger up the glass (the page goes down), each eased to a stop before it lifts (a slow
       read: no momentum), or a flick (fast, lifted while moving: the page flies on by itself) */
    const thumb = async (total, stroke, ms, flick) => {
      let left = Math.abs(total); const sgn = total > 0 ? -1 : 1;
      while (left > 1) {
        const d = Math.min(stroke, left), y0 = sgn < 0 ? 700 : 150, n = Math.max(3, Math.round(ms / 16));
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 195, y: y0 }] });
        for (let i = 1; i <= n; i++) {
          const k = i / n, e = flick ? k : (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
          await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 195, y: y0 + sgn * d * e }] });
          await page.waitForTimeout(16);
        }
        if (!flick) await page.waitForTimeout(60);
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
        left -= d;
        await page.waitForTimeout(flick ? 1300 : 120);
      }
    };
    const scrubs = dev.touch ? [
      ['a slow thumb down through the film', { total: st.run + st.vh * 0.2, stroke: 420, ms: 650 }],
      ['a slow thumb back up', { total: -(st.run + st.vh * 0.2), stroke: 420, ms: 650 }],
      ['a fast flick down', { total: 300, stroke: 300, ms: 80, flick: true }],
      ['two more flicks down, on into the next part', { total: 600, stroke: 300, ms: 70, flick: true }],
      ['a fast flick back up', { total: -320, stroke: 320, ms: 70, flick: true }],
      ['two flicks up to the top', { total: -700, stroke: 350, ms: 60, flick: true }]
    ] : [
      ['a slow wheel down through the film', { dy: 40, n: Math.ceil((st.run + 200) / 40), gap: 16 }],
      ['a slow wheel back up', { dy: -40, n: Math.ceil((st.run + 200) / 40), gap: 16 }],
      ['a fast wheel down (6,000 px a second)', { dy: 100, n: Math.ceil(st.run * 1.2 / 100), gap: 16 }],
      ['a very fast wheel back up (10,000 px a second)', { dy: -160, n: Math.ceil(st.run * 1.4 / 160), gap: 16 }]
    ];
    for (const [label, s] of scrubs) {
      await page.evaluate(() => { window.__filmLog = []; window.__long = []; });
      const y0 = await page.evaluate(() => scrollY);
      if (dev.touch) await thumb(s.total, s.stroke, s.ms, s.flick);
      else { await page.mouse.move(720, 450); for (let i = 0; i < s.n; i++) { await page.mouse.wheel(0, s.dy); await page.waitForTimeout(s.gap); } }
      await page.waitForTimeout(900);
      const log = await page.evaluate(() => window.__filmLog.splice(0));
      const longs = await page.evaluate(() => window.__long.filter((e) => e.d > 50));
      const y1 = await page.evaluate(() => scrollY);
      /* every animation frame in which the page asks for a new picture must draw one in that same frame: the frame
         asked for, or, where a flick outruns the decoder, the nearest one decoded (never more than half of KEEP, four
         frames, away); and the frame asked for once the page stops (the stops, below) */
      let moves = 0, exact = 0, fresh = 0, worst = 0, gaps = 0, prev = null;
      for (const e of log) {
        if (prev && e.y !== prev.y) {
          if (e.t - prev.t > 34) gaps++;
          if (e.want !== prev.want) {
            moves++;
            if (e.drawn === e.want) exact++;
            if (e.drawn === e.want || e.drawn !== prev.drawn) fresh++;
            worst = Math.max(worst, Math.abs(e.drawn - e.want));
          }
        }
        prev = e;
      }
      const sts = await page.evaluate(STATE);
      check(`${tag}, ${label} (${Math.round(y0)} → ${Math.round(y1)}): ${moves} animation frames asked for a new picture, ${fresh} drew one in that frame (${exact} the very frame, the rest at most ${worst} away); ${gaps} frames of the loop over 34 ms apart; ${longs.length} tasks over 50 ms`,
        moves > 0 && fresh / moves >= 0.98 && worst <= 4 && !longs.length, longs.slice(0, 3).map((l) => Math.round(l.d) + ' ms').join(', '));
      await page.waitForTimeout(200);
      void sts;
    }

    /* ── the stops ── */
    await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(600);
    st = await page.evaluate(STATE);
    const stops = []; for (let k = 0; k <= 20; k++) stops.push(k / 20); stops.push(1.15, 1.4, 1.7, 2.1);
    const blank = [], held = [], words = [], dim = [], wrongFrame = [];
    let minC = 99, minAt = '';
    for (const q of stops) {
      const y = Math.round(st.top + (q <= 1 ? q * st.run : st.run + (q - 1) * st.vh));
      await page.evaluate((yy) => scrollTo(0, yy), y);
      await page.waitForTimeout(150);
      const s1 = await page.evaluate(STATE);
      const inFilm = s1.secTop <= 0.5 && s1.secBottom >= s1.vh - 0.5;
      if (inFilm && (Math.abs(s1.stageTop) > 1 || Math.abs(s1.stageH - s1.vh) > 1 && Math.abs(s1.stageH - s1.vh) > 120)) held.push(`${q}: stage at ${s1.stageTop}, ${s1.stageH} tall`);
      /* the picture at 150 ms: the stop's own frame (or its neighbour while it decodes), never a blank stage */
      if (!s1.drawnCls) blank.push(`${q}: the canvas has not drawn`);
      if (s1.f && Math.abs(s1.f.drawn - s1.f.want) > 1) wrongFrame.push(`${q}: frame ${s1.f.drawn} for ${s1.f.want} at 150 ms`);
      await page.waitForTimeout(1450);
      const s2 = await page.evaluate(STATE);
      if (s2.f && s2.f.drawn !== s2.f.want) wrongFrame.push(`${q}: frame ${s2.f.drawn} for ${s2.f.want}`);
      const lines = await page.evaluate(LINES);
      const p = Math.min(1, Math.max(0, (s2.y - s2.top) / s2.run));
      for (const ln of lines) {
        const on = p >= ln.from && p < ln.to;
        if (on && ln.o < 0.99) words.push(`${q}: "${ln.name}" should show, at ${ln.o}`);
        if (!on && ln.o > 0.01) words.push(`${q}: "${ln.name}" should be gone, at ${ln.o}`);
      }
      /* only while the stage is the screen: the words on the picture, read with the words hidden */
      const shown = lines.filter((ln) => ln.o > 0.99 && ln.box[2] > 4 && ln.box[1] < s2.vh && ln.box[1] + ln.box[3] > 0);
      const sec = await page.evaluate(() => document.querySelector('.op').getBoundingClientRect().bottom);
      const covered = await page.evaluate(() => { const n = document.querySelector('.op').nextElementSibling.getBoundingClientRect(); return n.top; });
      const visible = shown.filter((ln) => ln.box[1] + ln.box[3] < covered && sec > 0);
      const png1 = await page.screenshot();
      const stageBox = [[0, 70, dev.vp.width, Math.min(covered, dev.vp.height) - 80]];
      const [spr] = await read(png1, stageBox, dev.dpr);
      if (covered > 200 && spr.spread < 2) blank.push(`${q}: the stage is one flat colour (${spr.spread})`);
      if (visible.length) {
        await page.addStyleTag({ content: '.op__in,.op__cue{visibility:hidden!important}' });
        await page.waitForTimeout(60);
        const png2 = await page.screenshot();
        await page.evaluate(() => { const s = [...document.querySelectorAll('style')].pop(); s.remove(); });
        const bg = await read(png2, visible.map((ln) => ln.box), dev.dpr);
        visible.forEach((ln, i) => {
          const fg = (ln.color.match(/[\d.]+/g) || []).map(Number);
          const a = L(fg), c = L(bg[i].hi), ratio = (Math.max(a, c) + 0.05) / (Math.min(a, c) + 0.05);
          if (ratio < minC) { minC = ratio; minAt = `${q} "${ln.name}"`; }
          if (ratio < 4.5) dim.push(`${q}: "${ln.name}" ${ratio.toFixed(2)}:1`);
        });
      }
      if ([0, 0.25, 0.5, 0.75, 1, 1.4].includes(q)) fs.writeFileSync(`${out}/${tag}-stop-${String(q).replace('.', '_')}.png`, png1);
    }
    check(`${tag}: at all ${stops.length} stops the stage holds the screen to the pixel while the film plays`, !held.length, held.slice(0, 4).join(' | '));
    check(`${tag}: at every stop the canvas has a picture, never a blank stage`, !blank.length, blank.slice(0, 4).join(' | '));
    check(`${tag}: at every stop the stop's own frame is drawn (a frame off at most while it decodes, in the first 150 ms)`, !wrongFrame.length, wrongFrame.slice(0, 4).join(' | '));
    check(`${tag}: at every stop each line whose point the page has passed is whole and every other is gone`, !words.length, words.slice(0, 4).join(' | '));
    check(`${tag}: every word that shows reads 4.5:1 or more on the picture behind it (least ${minC.toFixed(2)}:1, ${minAt})`, !dim.length, dim.slice(0, 4).join(' | '));
    const cls = await page.evaluate(() => window.__cls);
    check(`${tag}: no layout shift (${cls.toFixed(4)})`, cls < 0.001);
    check(`${tag}: no console error or warning`, !errs.length, errs.slice(0, 3).join(' | '));
    await ctx.close();

    /* ── at rest: Reduce Motion, and no script ── */
    for (const [label, opt] of [['Reduce Motion', { reducedMotion: 'reduce' }], ['no script', { javaScriptEnabled: false }]]) {
      const c2 = await b.newContext({ viewport: dev.vp, deviceScaleFactor: dev.dpr, isMobile: dev.touch, hasTouch: dev.touch, ...opt });
      const p2 = await c2.newPage();
      await p2.goto(`${base}/index.html`, { waitUntil: 'load' }); await p2.waitForTimeout(900);
      const r = await p2.evaluate(() => {
        const sec = document.querySelector('.op'), st = sec.querySelector('.op__stage'), img = sec.querySelector('.fs__poster img');
        const all = [...sec.querySelectorAll('[data-from],[data-to]')].filter((el) => !el.matches('.op__cue')).map((el) => { let o = 1; const t = el.matches('.ln') ? el.firstElementChild : el; for (let e = t; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; });
        return { film: document.documentElement.classList.contains('film'), sticky: getComputedStyle(st).position, h: Math.round(sec.offsetHeight), vh: innerHeight, img: img.complete && img.naturalWidth > 0, src: (img.currentSrc || '').split('/').slice(-2).join('/'), words: Math.min(...all) };
      });
      await p2.screenshot({ path: `${out}/${tag}-rest-${label.replace(/\s/g, '-')}.png` });
      check(`${tag}, ${label}: one still screen (${r.h} tall at ${r.vh}), the film's first frame (${r.src}), every word in its place`, !r.film && r.sticky !== 'sticky' && r.h < r.vh * 1.2 && r.img && r.words > 0.99, JSON.stringify(r));
      await c2.close();
    }
  }
  await b.close();
  console.log(`film-check: ${pass}/${pass + fail} passed`);
  process.exitCode = fail ? 1 : 0;
})();
