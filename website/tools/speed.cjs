/* THE SPEED METER. A first visit from an iPhone on a mobile line, measured: 390 x 844 at DPR 3, the CPU held to a
   quarter (CDP Emulation.setCPUThrottlingRate 4), DevTools' "Fast 4G" line (165 ms, 8.1 Mbit/s down, 1.35 up) and no
   cache. For one page it prints one JSON line and a summary:
   - the bytes: before the first paint, by the load event, after the page has rested (live.js warms every picture once
     the browser is idle) and after a scroll through the whole page; and each request over 200 KB, with whether what
     asked for it is on the first screen;
   - FCP and LCP (the element and the picture), when every picture on the first screen and every font was in, and the
     layout shift while it loads and while it is scrolled;
   - the films: when the first one played, and how often one stopped for want of data while playing (a stall);
   - the page's own thread during the scroll: long tasks (count, total, worst), long animation frames, and rAF gaps.
   SPEED_NOSCROLL=1 stops after the rest and prints the opening's numbers alone (a quick run, for many of them).
   SPEED_ALL=<file> also writes every request (KB, the phase it began in, its priority, where its element stands, URL).
   A busy machine blurs the times: measure the two builds in turn, more than once.
   Usage: node website/tools/speed.cjs <base url> <page.html> [label] [rest-ms=8000]
   (serve a build with python3 -m http.server; the base is the folder the pages are in, e.g. http://127.0.0.1:5810/about) */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const [base, pageName = 'index.html', label = 'run', restArg] = process.argv.slice(2);
const REST = Number(restArg || 8000);
const FAST_4G = { offline: false, latency: 60 * 2.75, downloadThroughput: 9 * 1000 * 1000 / 8 * 0.9, uploadThroughput: 1.5 * 1000 * 1000 / 8 * 0.9, connectionType: 'cellular4g' };
const UA = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.6 Mobile/15E148 Safari/604.1';
const INIT = () => {
  const R = (window.__sp = { lcp: [], fcp: 0, shifts: [], long: [], loaf: [], frames: [], scrolling: false });
  const po = (type, fn) => { try { new PerformanceObserver((l) => l.getEntries().forEach(fn)).observe({ type, buffered: true }); } catch (e) { /* none */ } };
  po('paint', (e) => { if (e.name === 'first-contentful-paint') R.fcp = e.startTime; });
  po('largest-contentful-paint', (e) => {
    const el = e.element; let what = '';
    if (el) what = el.tagName.toLowerCase() + (el.className && typeof el.className === 'string' ? '.' + el.className.split(' ')[0] : '');
    R.lcp.push({ t: e.startTime, size: e.size, el: what, url: (e.url || '').split('/').slice(-2).join('/') });
  });
  po('layout-shift', (e) => { if (!e.hadRecentInput) R.shifts.push({ t: e.startTime, v: e.value, scrolling: R.scrolling, src: (e.sources || []).map((s) => s.node ? (s.node.nodeName + '.' + String(s.node.className || '').split(' ')[0]) : '?').slice(0, 3) }); });
  po('longtask', (e) => R.long.push({ t: e.startTime, d: e.duration, scrolling: R.scrolling }));
  po('long-animation-frame', (e) => R.loaf.push({ t: e.startTime, d: e.duration, b: e.blockingDuration || 0, scrolling: R.scrolling,
    s: (e.scripts || []).map((x) => (x.sourceURL || '').split('/').pop() + ':' + (x.invoker || '').slice(0, 30) + ':' + Math.round(x.duration)).slice(0, 2) }));
  /* each film: when it first played, and every time it stopped for want of data while playing (a stall) */
  R.films = [];
  const film = (v) => { let f = R.films.find((x) => x.v === v); if (!f) R.films.push(f = { v, src: '', playing: 0, stalls: 0 }); f.src = (v.currentSrc || '').split('/').pop(); return f; };
  document.addEventListener('playing', (e) => { if (e.target.tagName !== 'VIDEO') return; const f = film(e.target); if (!f.playing) f.playing = performance.now(); }, true);
  document.addEventListener('waiting', (e) => { if (e.target.tagName !== 'VIDEO') return; const f = film(e.target); if (f.playing) f.stalls++; }, true);
  const tick = (t) => { if (R.scrolling) R.frames.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
};
(async () => {
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, screen: { width: 390, height: 844 }, deviceScaleFactor: 3, isMobile: true, hasTouch: true, userAgent: UA });
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Network.enable');
  await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
  await cdp.send('Network.emulateNetworkConditions', FAST_4G);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
  /* every request: its address, when its bytes came, and in which phase */
  const req = new Map(); let t0 = 0, w0 = 0, phase = 'load';
  const at = (ts) => (w0 + (ts - t0)) * 1000; /* a CDP monotonic time as epoch ms */
  cdp.on('Network.requestWillBeSent', (e) => {
    if (!t0 && e.type === 'Document') { t0 = e.timestamp; w0 = e.wallTime; }
    if (!req.has(e.requestId)) req.set(e.requestId, { url: e.request.url, type: e.type, chunks: [], fin: 0, phase, start: e.timestamp, prio: e.request.initialPriority });
  });
  cdp.on('Network.dataReceived', (e) => { const r = req.get(e.requestId); if (r) r.chunks.push([e.timestamp, e.encodedDataLength, phase]); });
  cdp.on('Network.loadingFinished', (e) => { const r = req.get(e.requestId); if (r) { r.fin = e.encodedDataLength; r.end = e.timestamp; } });
  cdp.on('Network.loadingFailed', (e) => { const r = req.get(e.requestId); if (r) r.failed = e.errorText; });
  const bytesOf = (r) => Math.max(r.fin || 0, r.chunks.reduce((a, c) => a + c[1], 0));
  const sumBy = (pred) => [...req.values()].reduce((a, r) => a + (r.fin && pred(r.end, phase) ? r.fin : r.chunks.filter((c) => pred(c[0], c[2])).reduce((x, c) => x + c[1], 0)), 0);

  const url = `${base.replace(/\/$/, '')}/${pageName}`;
  await page.goto(url, { waitUntil: 'load', timeout: 180000 });
  const nav = await page.evaluate(() => ({ origin: performance.timeOrigin, load: performance.getEntriesByType('navigation')[0].loadEventStart, dcl: performance.getEntriesByType('navigation')[0].domContentLoadedEventStart }));
  const loadMono = t0 + ((nav.origin + nav.load) / 1000 - w0);
  const bytesAtLoad = sumBy((ts) => ts <= loadMono);
  await page.waitForTimeout(REST);
  const rest = await page.evaluate(() => ({ ...window.__sp, films: undefined, opening: (() => { const f = window.__sp.films.filter((x) => x.playing).sort((a, b) => a.playing - b.playing)[0]; return f ? { src: f.src, t: Math.round(f.playing) } : null; })() }));
  const fcpMono = t0 + ((nav.origin + rest.fcp) / 1000 - w0);
  const bytesBeforePaint = sumBy((ts) => ts <= fcpMono);
  const bytesAtRest = sumBy(() => true);
  /* which of the big requests are for something on the first screen, read before anything is scrolled */
  const firstScreen = await page.evaluate(() => {
    const vh = innerHeight, out = {};
    const shown = (el) => { const r = el.getBoundingClientRect(); if (!el.getClientRects().length || !r.width || !r.height) return 'not drawn'; return r.bottom > 0 && r.top < vh && r.right > 0 && r.left < innerWidth ? 'first screen' : 'below (' + Math.round(r.top / vh * 10) / 10 + ' screens)'; };
    for (const el of document.querySelectorAll('img,video')) {
      const srcs = new Set([el.currentSrc, el.src].filter(Boolean));
      el.querySelectorAll && el.querySelectorAll('source').forEach((s) => s.src && srcs.add(s.src));
      for (const s of srcs) { const k = s.split('#')[0]; const v = shown(el.closest('picture') ? el : el); if (!out[k] || out[k] !== 'first screen') out[k] = v; }
    }
    return out;
  });
  /* the first screen whole: when the last picture drawn on it (and the last font the page asked for) had arrived */
  const whole = await page.evaluate(() => {
    const vh = innerHeight, at = (u) => { const e = performance.getEntriesByName(u)[0]; return e ? e.responseEnd : 0; };
    const pics = [...document.images].filter((im) => { const r = im.getBoundingClientRect(); return im.getClientRects().length && r.width > 4 && r.bottom > 0 && r.top < vh && im.currentSrc && !im.currentSrc.startsWith('data:'); });
    const fonts = performance.getEntriesByType('resource').filter((e) => /\.woff2$/.test(e.name));
    const last = pics.map((im) => [im.currentSrc.split('/').pop(), at(im.currentSrc)]).sort((a, b) => b[1] - a[1])[0] || ['', 0];
    return { picsIn: Math.round(last[1]), lastPic: last[0], fontsIn: Math.round(Math.max(0, ...fonts.map((e) => e.responseEnd))) };
  });
  if (process.env.SPEED_NOSCROLL) {
    console.log(JSON.stringify({ label, page: pageName, fcp: Math.round(rest.fcp), lcp: Math.round((rest.lcp[rest.lcp.length - 1] || {}).t || 0), load: Math.round(nav.load), ...whole, kbAtLoad: Math.round(bytesAtLoad / 1024), kbAtRest: Math.round(bytesAtRest / 1024), opening: rest.opening }));
    await browser.close(); return;
  }
  /* the scroll: flicks of a reader's size with their momentum, a breath between, to the foot of the page */
  phase = 'scroll';
  await page.evaluate(() => { window.__sp.scrolling = true; window.__sp.scrollT0 = performance.now(); });
  const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  let y = 0, n = 0;
  while (y < H - 4 && n < 90) {
    const d = 600 + ((n * 373) % 500), sp = 1400 + ((n * 541) % 1000);
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -d, speed: sp, gestureSourceType: 'mouse' });
    await page.waitForTimeout(450 + ((n * 211) % 500));
    y = await page.evaluate(() => scrollY); n++;
  }
  await page.waitForTimeout(1500);
  const done = await page.evaluate(() => { const R = window.__sp; R.scrolling = false; R.scrollT1 = performance.now(); return { ...R, films: R.films.map((f) => ({ src: f.src, playing: Math.round(f.playing), stalls: f.stalls })) }; });
  const bytesAfterScroll = sumBy(() => true);
  const scrollShifts = done.shifts.filter((s) => s.scrolling), loadShifts = done.shifts.filter((s) => !s.scrolling);
  const sl = done.long.filter((x) => x.scrolling), sloaf = done.loaf.filter((x) => x.scrolling);
  const f = done.frames, iv = []; for (let i = 1; i < f.length; i++) iv.push(f[i] - f[i - 1]);
  const big = [...req.values()].map((r) => ({ url: r.url.replace(/^https?:\/\/[^/]+/, '').replace(/^\/about\//, ''), kb: Math.round(bytesOf(r) / 1024), phase: r.phase, type: r.type, failed: r.failed || undefined,
    firstScreen: firstScreen[r.url] || (/\.(mp4|webp|avif|jpg|png)$/.test(r.url) ? 'no element (gone or css)' : '') }))
    .filter((r) => r.kb > 200).sort((a, b) => b.kb - a.kb);
  const lcp = done.lcp[done.lcp.length - 1] || {};
  const KB = (b) => Math.round(b / 1024);
  const res = {
    label, page: pageName, requests: req.size, scrolledScreens: +(H / 844 + 1).toFixed(1),
    kb: { beforeFirstPaint: KB(bytesBeforePaint), atLoad: KB(bytesAtLoad), atRest: KB(bytesAtRest), afterScroll: KB(bytesAfterScroll) },
    requestsBeforePaint: [...req.values()].filter((r) => r.start <= fcpMono).length,
    fcp: Math.round(rest.fcp), dcl: Math.round(nav.dcl), load: Math.round(nav.load),
    lcp: { t: Math.round(lcp.t || 0), el: lcp.el, url: lcp.url, size: lcp.size },
    cls: { load: +loadShifts.reduce((a, s) => a + s.v, 0).toFixed(4), scroll: +scrollShifts.reduce((a, s) => a + s.v, 0).toFixed(4), worst: done.shifts.sort((a, b) => b.v - a.v).slice(0, 3) },
    scroll: { seconds: +((done.scrollT1 - done.scrollT0) / 1000).toFixed(1), longTasks: sl.length, longTaskMs: Math.round(sl.reduce((a, x) => a + x.d, 0)), worstTask: Math.round(Math.max(0, ...sl.map((x) => x.d))),
      loaf: sloaf.length, loafBlockingMs: Math.round(sloaf.reduce((a, x) => a + x.b, 0)), rafGapsOver50: iv.filter((x) => x > 50).length, rafWorst: Math.round(Math.max(0, ...iv)),
      loafTop: sloaf.sort((a, b) => b.d - a.d).slice(0, 3).map((x) => ({ d: Math.round(x.d), s: x.s })) },
    firstScreenPicturesIn: whole.picsIn, firstScreenLastPicture: whole.lastPic, fontsIn: whole.fontsIn,
    firstFilmPlaying: rest.opening, filmStalls: done.films.reduce((a, f) => a + f.stalls, 0), films: done.films,
    loadLongTasks: { n: done.long.filter((x) => !x.scrolling).length, ms: Math.round(done.long.filter((x) => !x.scrolling).reduce((a, x) => a + x.d, 0)) },
    big
  };
  if (process.env.SPEED_ALL) require('fs').writeFileSync(process.env.SPEED_ALL, [...req.values()].map((r) => {
    const by = { load: 0, rest: 0, scroll: 0 }; r.chunks.forEach((c) => { const k = c[2] === 'scroll' ? 'scroll' : c[0] <= loadMono ? 'load' : 'rest'; by[k] += c[1]; });
    return [Math.round(bytesOf(r) / 1024), r.phase === 'scroll' ? 'scroll' : r.start <= fcpMono ? 'paint' : r.start <= loadMono ? 'load' : 'rest', r.prio, firstScreen[r.url] || '-', r.url.replace(/^https?:\/\/[^/]+/, ''), r.failed || ''].join('\t');
  }).join('\n') + '\n');
  console.log(JSON.stringify(res));
  console.log(`\n${label} ${pageName}: ${res.requests} requests; ${res.kb.beforeFirstPaint} KB before the first paint (${res.requestsBeforePaint} requests), ${res.kb.atLoad} KB by load, ${res.kb.atRest} KB after ${REST / 1000} s at rest, ${res.kb.afterScroll} KB after the scroll`);
  console.log(`  the first screen's pictures all in at ${res.firstScreenPicturesIn} ms (the last, ${res.firstScreenLastPicture}); the fonts in at ${res.fontsIn} ms`);
  console.log(`  the first film playing at ${res.firstFilmPlaying ? res.firstFilmPlaying.t + ' ms (' + res.firstFilmPlaying.src + ')' : 'never'}; ${res.filmStalls} stalls for want of data across ${res.films.filter((f) => f.playing).length} films that played`);
  console.log(`  FCP ${res.fcp} ms, LCP ${res.lcp.t} ms (${res.lcp.el} ${res.lcp.url || ''}), load ${res.load} ms; CLS while loading ${res.cls.load}, while scrolling ${res.cls.scroll}`);
  console.log(`  scroll ${res.scroll.seconds} s over ${res.scrolledScreens} screens: ${res.scroll.longTasks} long tasks (${res.scroll.longTaskMs} ms, worst ${res.scroll.worstTask}), LoAF ${res.scroll.loaf} (blocking ${res.scroll.loafBlockingMs} ms), rAF gaps over 50 ms ${res.scroll.rafGapsOver50} (worst ${res.scroll.rafWorst})`);
  res.big.forEach((r) => console.log(`  ${String(r.kb).padStart(6)} KB  ${r.phase.padEnd(6)} ${r.firstScreen.padEnd(22)} ${r.url}${r.failed ? '  (' + r.failed + ')' : ''}`));
  await browser.close();
})().catch((e) => { console.error(e); process.exit(1); });
