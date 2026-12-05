/* THE FRAME METER. A phone scrolling the whole page, measured: 390 x 844 at DPR 2, the CPU throttled 4x, touch flicks with their own
   momentum (CDP synthesizeScrollGesture, a wheel: the headless shell scrolls no synthetic touch), a breath between them as a reader takes. Recorded in the page from before
   its first script: every animation frame's interval, long tasks, long animation frames (LoAF), layout shift, and every
   video's decode (playing or not, frames decoded and dropped). Prints one JSON line and a summary.
   A machine that is busy with other work blurs these numbers: measure the two builds in turn, more than once.
   Usage: node website/tools/frames.cjs <base> [label] [rate=4] [page=index.html] */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const [base, label = 'run', rateArg, pageName = 'index.html'] = process.argv.slice(2);
const RATE = Number(rateArg || 4);
const INIT = () => {
  const R = (window.__perf = { frames: [], long: [], loaf: [], cls: 0, vids: [], t0: 0, on: false });
  const tick = (t) => { if (R.on) R.frames.push(t); requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => R.on && R.long.push(e.duration))).observe({ type: 'longtask', buffered: false }); } catch (e) {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => R.on && R.loaf.push({ d: e.duration, b: e.blockingDuration || 0, s: (e.scripts || []).map((x) => (x.sourceURL || '').split('/').pop() + ':' + (x.invoker || '').slice(0, 40) + ':' + Math.round(x.duration)).slice(0, 3) }))).observe({ type: 'long-animation-frame', buffered: false }); } catch (e) {}
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput && R.on) R.cls += e.value; })).observe({ type: 'layout-shift', buffered: false }); } catch (e) {}
  setInterval(() => { if (!R.on) return; const vs = [...document.querySelectorAll('video')]; R.vids.push(vs.filter((v) => !v.paused && v.readyState >= 2).length); }, 200);
};
(async () => {
  const b = await chromium.launch();
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.addInitScript(INIT);
  const cdp = await ctx.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE });
  await page.goto(`${base}/${pageName}`, { waitUntil: 'load' });
  await page.waitForTimeout(3000);
  /* the opening's own first seconds, measured on their own */
  await page.evaluate(() => { window.__perf.on = true; window.__perf.t0 = performance.now(); });
  const H = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
  let y = 0, n = 0;
  while (y < H - 4 && n < 40) {
    /* a flick of 700 to 1300 px at 1500 to 2600 px/s, its momentum left on, then a reader's breath */
    const d = 700 + ((n * 373) % 600), sp = 1500 + ((n * 541) % 1100);
    await cdp.send('Input.synthesizeScrollGesture', { x: 195, y: 600, yDistance: -d, speed: sp, gestureSourceType: 'mouse' });
    await page.waitForTimeout(500 + ((n * 211) % 700));
    y = await page.evaluate(() => scrollY); n++;
  }
  await page.waitForTimeout(800);
  const r = await page.evaluate(() => {
    const R = window.__perf; R.on = false;
    const f = R.frames, iv = []; for (let i = 1; i < f.length; i++) iv.push(f[i] - f[i - 1]);
    const span = f.length > 1 ? f[f.length - 1] - f[0] : 0;
    const missed = iv.reduce((a, x) => a + Math.max(0, Math.round(x / 16.667) - 1), 0);
    const sorted = [...iv].sort((a, b2) => a - b2), pct = (p) => sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))] : 0;
    const vq = [...document.querySelectorAll('video')].map((v) => { const q = v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : {}; return { src: (v.currentSrc || '').split('/').pop(), playing: !v.paused, total: q.totalVideoFrames || 0, dropped: q.droppedVideoFrames || 0 }; });
    return {
      seconds: +(span / 1000).toFixed(1), frames: f.length, fps: +(f.length / (span / 1000)).toFixed(1),
      missedFrames: missed, missedPct: +(100 * missed / (missed + f.length)).toFixed(1),
      janky50: iv.filter((x) => x > 50).length, worst: Math.round(sorted[sorted.length - 1] || 0), p95: Math.round(pct(0.95)), p99: Math.round(pct(0.99)),
      longTasks: R.long.length, longTaskMs: Math.round(R.long.reduce((a, x) => a + x, 0)),
      loaf: R.loaf.length, loafBlockingMs: Math.round(R.loaf.reduce((a, x) => a + x.b, 0)), loafTop: R.loaf.sort((a, b2) => b2.d - a.d).slice(0, 4),
      cls: +R.cls.toFixed(3), videosPlayingMax: Math.max(0, ...R.vids), videosPlayingAvg: +(R.vids.reduce((a, x) => a + x, 0) / Math.max(1, R.vids.length)).toFixed(1),
      video: vq
    };
  });
  console.log(JSON.stringify({ label, rate: RATE, ...r }));
  console.log(`${label}: ${r.seconds}s scrolled, ${r.fps} fps of rAF, ${r.missedFrames} frames missed (${r.missedPct}%), ${r.janky50} gaps over 50 ms, worst ${r.worst} ms, p95 ${r.p95} ms; long tasks ${r.longTasks} (${r.longTaskMs} ms); LoAF ${r.loaf} (blocking ${r.loafBlockingMs} ms); CLS ${r.cls}; videos playing at once max ${r.videosPlayingMax}, avg ${r.videosPlayingAvg}`);
  r.video.forEach((v) => console.log(`  video ${v.src}: ${v.playing ? 'playing' : 'paused'}, ${v.total} frames decoded, ${v.dropped} dropped`));
  await b.close();
})();
