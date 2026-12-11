/* THE OPENING'S FILM, one swipe (index.html, part 1; js/index.js). A phone (390 x 844, a touch screen at two pixels a
   point, a real touch swipe) and a laptop (1440 x 900, a trackpad's push of the wheel):
   - ONE SWIPE: the page is held at the top while the film plays (painted only once it is playing), every line of the
     proposition comes up with it, and as it ends the page glides on by itself and lands the app (#product) under the
     header, in many small steps (never a jump), and lets go;
   - MORE SWIPES (or wheel pushes) while it plays change nothing: the page stays held, the film plays to its end and
     the page glides on by itself;
   - SCROLL, the note at the opening's foot (the opening of 6 December, back on 11 December with its note, the founder:
     "it even had a scroll note so people knew to scroll"): it stands there while the film waits, whole on the screen
     and a key a finger can find (44 and over each way); a tap on it (a click on a laptop) plays the film, the page
     held, and the note goes while it plays; as the film ends the page glides on to the app;
   - ESCAPE on a keyboard: every line up at once and the glide, at once (there is no Skip key: the founder had it
     taken off on 6 December, "messy … I don't think we need it");
   - A FILM THAT WILL NOT PLAY (its file refused): it plays as the still film (6 December, .is-still): the page stays
     held, every line comes up, the film is never painted, and the page glides on by itself at 8.6 s;
   - REDUCE MOTION: nothing held, the swipe scrolls the page, every line in place, and no Scroll note (nothing plays);
   and in every path no layout shift and no console error or warning.
   Usage: node website/tools/film/film-check.cjs <base> [outDir]   (Chrome at /usr/bin/google-chrome; CHROME= to change) */
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || require('child_process').execSync('npm root -g').toString().trim() + '/playwright');
const fs = require('fs');
const [base, out = '/tmp/film-check'] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
let pass = 0, fail = 0;
const check = (n, ok, d = '') => { ok ? pass++ : fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${d ? '  — ' + d : ''}`); };
const INIT = () => {
  window.__cls = 0; window.__ys = [];
  try { new PerformanceObserver((l) => l.getEntries().forEach((e) => { if (!e.hadRecentInput) window.__cls += e.value; })).observe({ type: 'layout-shift', buffered: true }); } catch (e) { /* none */ }
  const tick = () => { window.__ys.push([performance.now(), scrollY]); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
};
const STATE = `(() => { const s = document.querySelector('.op'), v = s.querySelector('video'), p = document.getElementById('product'), hd = document.querySelector('.hdr').offsetHeight;
  const lines = [...s.querySelectorAll('[data-line]')].map((el) => { let o = 1; for (let e = el.matches('.ln') ? el.firstElementChild : el; e && e.nodeType === 1; e = e.parentElement) o *= +getComputedStyle(e).opacity; return o; });
  return { y: scrollY, cls: s.className, held: document.documentElement.classList.contains('film-hold'), playing: v.classList.contains('is-playing') && !v.paused, painted: +getComputedStyle(v).opacity, t: v.currentTime, dur: v.duration,
    src: (v.currentSrc || '').split('/').pop(), lines: Math.min(...lines), productTop: Math.round(p.getBoundingClientRect().top), hd, events: window.__filmEvents || [] }; })()`;

(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME || '/usr/bin/google-chrome' });
  for (const dev of [
    { tag: 'phone', vp: { width: 390, height: 844 }, dpr: 2, touch: true },
    { tag: 'laptop', vp: { width: 1440, height: 900 }, dpr: 1, touch: false }]) {
    const open = async (opts = {}, block) => {
      const ctx = await b.newContext({ viewport: dev.vp, deviceScaleFactor: dev.dpr, isMobile: dev.touch, hasTouch: dev.touch, ...opts });
      const page = await ctx.newPage(); const errs = [];
      await page.addInitScript(INIT);
      page.on('pageerror', (e) => errs.push(String(e.message || e)));
      page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ': ' + m.text()); });
      if (block) await page.route(/assets\/film\/open-[pl]\.mp4/, (r) => r.abort());
      await page.goto(`${base}/index.html`, { waitUntil: 'load' });
      await page.waitForTimeout(1500);
      return { ctx, page, errs, cdp: await ctx.newCDPSession(page) };
    };
    /* a swipe: a finger up the glass, quick, then lifted; or a trackpad's push down the wheel */
    const swipe = async ({ page, cdp }) => {
      if (dev.touch) {
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 200, y: 650 }] });
        for (let i = 1; i <= 8; i++) { await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 200, y: 650 - i * 22 }] }); await page.waitForTimeout(16); }
        await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      } else { await page.mouse.move(720, 450); for (let i = 0; i < 14; i++) { await page.mouse.wheel(0, 24); await page.waitForTimeout(16); } }
    };
    /* the page's own frames from the moment the glide began: how far it moved in each, and how many frames it took */
    const glideOf = (st, ys) => { const g = st.events.find((e) => e.what === 'glide'); if (!g) return null; const f = ys.filter(([t]) => t >= g.t); let max = 0, frames = 0; for (let i = 1; i < f.length; i++) { const d = f[i][1] - f[i - 1][1]; if (d > 0) { frames++; max = Math.max(max, d); } } return { max: Math.round(max), frames }; };

    /* ── one swipe ── */
    {
      const s = await open(); const { page } = s;
      const st0 = await page.evaluate(STATE);
      check(`${dev.tag}: the page opens on the still, the film asked for (${st0.src}) and not painted, the proposition waiting`, st0.y === 0 && st0.painted === 0 && st0.lines < 0.01 && !st0.held, JSON.stringify({ painted: st0.painted, lines: st0.lines }));
      await swipe(s);
      const t0 = Date.now(); let heldOk = true, sawPlay = 0, maxT = 0, st;
      for (;;) {
        await page.waitForTimeout(100); st = await page.evaluate(STATE);
        const glided = st.events.some((e) => e.what === 'glide');
        if (!glided && st.y > 2) heldOk = false;
        if (st.playing && st.painted > 0.99 && !sawPlay) sawPlay = Date.now() - t0;
        maxT = Math.max(maxT, st.t);
        if (glided && Math.abs(st.productTop - st.hd) <= 3) break;
        if (Date.now() - t0 > 16000) break;
      }
      await page.waitForTimeout(1200); st = await page.evaluate(STATE);
      const ys = await page.evaluate(() => window.__ys); const gl = glideOf(st, ys);
      const ev = st.events.map((e) => e.what).join(' > ');
      const play = st.events.find((e) => e.what.startsWith('play')), glide = st.events.find((e) => e.what === 'glide');
      check(`${dev.tag}, one swipe: the page is held at the top while the film plays (it was painted, playing, ${sawPlay} ms after the swipe, and ran to ${maxT.toFixed(1)} of ${(st.dur || 0).toFixed(1)} s)`, heldOk && sawPlay > 0 && sawPlay < 1500 && maxT > (st.dur || 9) - 1.2, ev);
      check(`${dev.tag}, one swipe: as the film ends the page glides on by itself (${glide && play ? ((glide.t - play.t) / 1000).toFixed(1) : '?'} s after the swipe) and lands the app under the header (${st.productTop} at ${st.hd}), in ${gl ? gl.frames : 0} steps of at most ${gl ? gl.max : '?'} px, and lets go`,
        !!glide && Math.abs(st.productTop - st.hd) <= 3 && gl && gl.frames >= 8 && gl.max < dev.vp.height * 0.35 && !st.held && st.lines > 0.99, ev);
      /* back to the top: the last frame and every word, nothing held again */
      await page.evaluate(() => scrollTo(0, 0)); await page.waitForTimeout(900);
      const back = await page.evaluate(STATE);
      check(`${dev.tag}, back at the top: the still of the last frame and every word, nothing held, no replay`, /is-end/.test(back.cls) && back.lines > 0.99 && !back.held && !back.playing, back.cls);
      await page.screenshot({ path: `${out}/${dev.tag}-back.png` });
      const cls = await page.evaluate(() => window.__cls);
      check(`${dev.tag}, one swipe: no layout shift (${cls.toFixed(4)}), no console error or warning`, cls < 0.001 && !s.errs.length, s.errs.slice(0, 3).join(' | '));
      await s.ctx.close();
    }
    /* ── more swipes while it plays change nothing ── */
    {
      const s = await open(); const { page } = s;
      await swipe(s); const t0 = Date.now(); let heldOk = true, maxT = 0, st;
      for (const at of [2000, 3500, 5000]) { await page.waitForTimeout(Math.max(0, at - (Date.now() - t0))); await swipe(s); }
      for (;;) {
        await page.waitForTimeout(100); st = await page.evaluate(STATE);
        const glided = st.events.some((e) => e.what === 'glide');
        if (!glided && st.y > 2) heldOk = false;
        maxT = Math.max(maxT, st.t);
        if ((glided && Math.abs(st.productTop - st.hd) <= 3) || Date.now() - t0 > 16000) break;
      }
      await page.waitForTimeout(1200); st = await page.evaluate(STATE);
      const ev = st.events.map((e) => e.what).join(' > ');
      check(`${dev.tag}, three more ${dev.touch ? 'swipes' : 'wheel pushes'} at 2, 3.5 and 5 s: the page stays held, the film plays to ${maxT.toFixed(1)} of ${(st.dur || 0).toFixed(1)} s and the page glides on by itself to the app (${st.productTop} at ${st.hd})`,
        heldOk && !/skip/.test(ev) && maxT > (st.dur || 9) - 1.2 && Math.abs(st.productTop - st.hd) <= 3 && !st.held && st.lines > 0.99 && !s.errs.length, ev + ' ' + s.errs.slice(0, 2).join(' | '));
      await s.ctx.close();
    }
    /* ── Scroll: the note at the opening's foot plays the film (11 December) ── */
    {
      const s = await open(); const { page } = s;
      const cue = await page.evaluate(() => { const k = document.querySelector('.op__cue'); if (!k) return null; const r = k.getBoundingClientRect(), cs = getComputedStyle(k);
        return { w: Math.round(r.width), h: Math.round(r.height), o: +cs.opacity, vis: cs.visibility, shown: cs.display !== 'none', whole: r.top >= 0 && r.bottom <= innerHeight && r.left >= 0 && r.right <= innerWidth, text: k.textContent.trim() }; });
      if (cue && cue.shown) { if (dev.touch) await page.tap('.op__cue'); else await page.click('.op__cue'); }
      const t0 = Date.now(); let heldOk = true, sawPlay = 0, maxT = 0, gone = false, st;
      for (;;) {
        await page.waitForTimeout(100); st = await page.evaluate(STATE);
        const glided = st.events.some((e) => e.what === 'glide');
        if (!glided && st.y > 2) heldOk = false;
        if (st.playing && st.painted > 0.99 && !sawPlay) sawPlay = Date.now() - t0;
        if (sawPlay && !glided && !gone) gone = await page.evaluate(() => { const cs = getComputedStyle(document.querySelector('.op__cue')); return +cs.opacity < 0.05 && cs.pointerEvents === 'none'; });
        maxT = Math.max(maxT, st.t);
        if ((glided && Math.abs(st.productTop - st.hd) <= 3) || Date.now() - t0 > 16000) break;
      }
      await page.waitForTimeout(1200); st = await page.evaluate(STATE);
      const ev = st.events.map((e) => e.what).join(' > ');
      check(`${dev.tag}, Scroll (${cue ? `"${cue.text}", ${cue.w} x ${cue.h}, showing ${cue.o}` : 'no note'}): a ${dev.touch ? 'tap' : 'click'} on it plays the film (painted ${sawPlay} ms after, run to ${maxT.toFixed(1)} of ${(st.dur || 0).toFixed(1)} s), the page held, the note gone while it plays, and the app landed under the header (${st.productTop} at ${st.hd})`,
        !!cue && cue.shown && cue.o > 0.99 && cue.vis === 'visible' && cue.whole && cue.w >= 44 && cue.h >= 44 && /^scroll$/i.test(cue.text) && /play cue/.test(ev) &&
        heldOk && sawPlay > 0 && sawPlay < 1500 && gone && maxT > (st.dur || 9) - 1.2 && Math.abs(st.productTop - st.hd) <= 3 && !st.held && st.lines > 0.99 && !s.errs.length,
        ev + ' ' + s.errs.slice(0, 2).join(' | '));
      await s.ctx.close();
    }
    /* ── Escape (a keyboard's; there is no Skip key since 6 December) ── */
    for (const how of dev.touch ? [] : ['Escape']) {
      const s = await open(); const { page } = s;
      await swipe(s); await page.waitForTimeout(2600);
      const mid = await page.evaluate(STATE);
      await page.keyboard.press('Escape');
      const t0 = Date.now(); let st;
      for (;;) { await page.waitForTimeout(100); st = await page.evaluate(STATE); if (Math.abs(st.productTop - st.hd) <= 3 || Date.now() - t0 > 4000) break; }
      const took = Date.now() - t0; await page.waitForTimeout(1300); st = await page.evaluate(STATE);
      check(`${dev.tag}, ${how} 2.6 s in: every line up and the app landed ${took} ms later, nothing held`,
        mid.held && mid.y === 0 && Math.abs(st.productTop - st.hd) <= 3 && st.lines > 0.99 && !st.held && took < 2500 && !s.errs.length,
        JSON.stringify({ lines: +st.lines.toFixed(3), held: st.held }) + ' ' + st.events.map((e) => e.what).join(' > ') + ' ' + s.errs.slice(0, 2).join(' | '));
      await s.ctx.close();
    }
    /* ── a film that will not play: the still film (6 December) ── */
    {
      const s = await open({}, true); const { page } = s;
      await swipe(s); const t0 = Date.now(); let st, heldOk = true, still = false, linesAt = 0;
      for (;;) {
        await page.waitForTimeout(100); st = await page.evaluate(STATE);
        const glided = st.events.some((e) => e.what === 'glide');
        if (!glided && st.y > 2) heldOk = false;
        if (/is-still/.test(st.cls)) still = true;
        if (!linesAt && st.lines > 0.99) linesAt = Date.now() - t0;
        if ((glided && Math.abs(st.productTop - st.hd) <= 3 && !st.held) || Date.now() - t0 > 13000) break;
      }
      const took = Date.now() - t0; await page.waitForTimeout(600); st = await page.evaluate(STATE);
      const errs = s.errs.filter((e) => !/Failed to load resource|ERR_FAILED/.test(e));
      check(`${dev.tag}, the film refused: the still film (${still ? 'is-still' : 'not shown'}), the page held, every line up ${linesAt} ms in, the film never painted, and the app landed ${took} ms after the swipe`,
        still && heldOk && linesAt > 0 && Math.abs(st.productTop - st.hd) <= 3 && !st.held && st.lines > 0.99 && st.painted === 0 && took > 7500 && took < 12000 && !errs.length,
        st.events.map((e) => e.what).join(' > ') + ' ' + errs.slice(0, 2).join(' | '));
      await s.ctx.close();
    }
    /* ── Reduce Motion ── */
    {
      const s = await open({ reducedMotion: 'reduce' }); const { page } = s;
      await swipe(s); await page.waitForTimeout(900);
      const st = await page.evaluate(STATE);
      const note = await page.evaluate(() => { const k = document.querySelector('.op__cue'); return !!k && getComputedStyle(k).display !== 'none'; });
      check(`${dev.tag}, Reduce Motion: nothing held, the swipe scrolls the page (${st.y} px), every line in place, the film never painted, no Scroll note`, st.y > 40 && !st.held && st.lines > 0.99 && st.painted === 0 && !note && !s.errs.length, s.errs.slice(0, 2).join(' | '));
      await s.ctx.close();
    }
  }
  await b.close();
  console.log(`film-check: ${pass}/${pass + fail} passed`);
  process.exitCode = fail ? 1 : 0;
})();
