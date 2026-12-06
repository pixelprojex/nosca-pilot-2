/* Nosca's website: THE OPENING'S FILM (index.html, part 1; 6 December, a preview).
   One continuous camera move at first light, drawn frame by frame to a canvas on a stage that stays put
   (position: sticky, the browser's own: the stage never moves against the page), so on a phone whose screen runs at
   120 Hz nothing on the screen moves relative to it: only the picture inside the canvas changes, at the rate the page
   can draw. This is how Apple's own product pages play a film under the scroll.
   - WHERE: one requestAnimationFrame loop, while the opening is on the screen, reads the page's scroll and turns it into
     how far through the film the stage is (0 to 1 over the part's --run screens), draws the frame for it, and, as the
     page passes a line's point (data-from, data-to), gives that line .is-on or .is-off: the line then comes up, or goes,
     on its own clock (index.css), so a scroll that stops never leaves half a word. It never scrolls the page.
   - THE PICTURES: two sequences of WebP frames (assets/film/open-l/ for a landscape screen, open-p/ for a portrait one;
     tools/film/open-film.py), fetched every eighth frame first (so the film scrubs at once, coarsely), then every fourth,
     every second and the rest; kept as their small files and decoded off the page's thread (createImageBitmap) only
     around where the page is (and every eighth, so a fast flick always has a frame close by), the rest let go, so a
     phone never holds a hundred and fifty decoded pictures. Until a frame is decoded the nearest one that is stands in.
   - FRAME 0 is the plain picture under the canvas (the page's first paint, the preloaded image): the canvas shows only
     once it has drawn, the same frame over it, so nothing is ever blank.
   Under Reduce Motion, with Save-Data on, or where a canvas cannot be fed decoded pictures, shell.html never sets
   html.film, and the opening is one still screen with every word in it; should this script not start, html.film-safe
   (shell.html) puts it back the same way. */
(function () {
  'use strict';
  const W = window, D = document, H = D.documentElement;
  const sec = D.querySelector('.op[data-film]');
  if (!sec || !H.classList.contains('film') || H.classList.contains('film-safe')) return;
  const stage = sec.querySelector('.op__stage'), seq = sec.querySelector('[data-film-seq]');
  const canvas = seq && seq.querySelector('canvas');
  const g = canvas && canvas.getContext('2d', { alpha: false });
  if (!stage || !g) { H.classList.add('film-safe'); return; }
  W.__filmOn = true;

  const KEEP = 8;              /* every eighth frame stays decoded, so a fling always has a frame near */
  const AHEAD = 10, BEHIND = 4, LET_GO = 16, DECODES = 4, FETCHES = 4;
  const lines = Array.prototype.map.call(sec.querySelectorAll('[data-from],[data-to]'), (el) => ({
    el, from: el.hasAttribute('data-from') ? +el.dataset.from : -1, to: el.hasAttribute('data-to') ? +el.dataset.to : 2, off: el.hasAttribute('data-to'), on: null
  }));
  const portraitQ = W.matchMedia('(orientation: portrait)');
  const name = (i) => seq.dataset.pattern.replace(/%0(\d)d/, (_, k) => String(i).padStart(+k, '0'));

  let set = null, top = 0, run = 1, crop = null;
  let p = -1, want = 0, drawn = -1, dir = 1, vel = 0;
  let seen = false, raf = 0, idle = 0, lastY = -1, active = false;

  /* ───────── the frames ───────── */
  function makeSet(portrait) {
    const d = seq.dataset, k = portrait ? 'p' : 'l', n = +d[k + 'n'];
    const s = { portrait, dir: d[k], n, w: +d[k + 'w'], h: +d[k + 'h'], files: new Array(n), bmps: new Map(), decoding: new Set(), order: [], at: 0, fetching: 0 };
    const mark = new Uint8Array(n);
    for (const step of [8, 4, 2, 1]) {
      for (let i = 0; i < n; i += step) if (!mark[i]) { mark[i] = 1; s.order.push(i); }
      if (!mark[n - 1]) { mark[n - 1] = 1; s.order.push(n - 1); }
    }
    return s;
  }
  const kept = (s, i) => i % KEEP === 0 || i === s.n - 1;
  function fetchMore(s) {
    while (s === set && s.fetching < FETCHES && s.at < s.order.length) {
      const i = s.order[s.at++]; if (s.files[i]) continue;
      s.fetching++;
      fetch(s.dir + name(i)).then((r) => { if (!r.ok) throw new Error(r.status); return r.blob(); })
        .then((b) => { if (s !== set) return; s.files[i] = b; wake(); })
        .catch(() => { /* a frame that will not come is passed over: its neighbours stand in */ })
        .then(() => { s.fetching--; fetchMore(s); });
    }
  }
  function decode(s, i) {
    if (s.bmps.has(i) || s.decoding.has(i) || !s.files[i] || s.decoding.size >= DECODES) return;
    s.decoding.add(i);
    createImageBitmap(s.files[i]).then((bmp) => {
      s.decoding.delete(i);
      if (s !== set || !seen) { bmp.close && bmp.close(); return; }
      s.bmps.set(i, bmp); wake();
    }, () => { s.decoding.delete(i); });
  }
  /* decode what the page is about to show: the frame it is on, then the frames it will reach in the next few frames at
     the pace it is going (a flick passes ten frames in one), then its neighbours the way it is heading, then every
     eighth; and let go of what it has left behind */
  function tend(s) {
    const need = [want];
    if (Math.abs(vel) > 0.6) for (let j = 1; j <= 8; j++) need.push(Math.round(want + vel * j));
    for (let k = 1; k <= AHEAD; k++) need.push(want + k * dir);
    for (let k = 1; k <= BEHIND; k++) need.push(want - k * dir);
    for (let i = 0; i < s.n; i += KEEP) need.push(i);
    need.push(s.n - 1);
    for (const i of need) { if (s.decoding.size >= DECODES) break; if (i >= 0 && i < s.n) decode(s, i); }
    const far = Math.max(LET_GO, Math.ceil(Math.abs(vel) * 10));
    s.bmps.forEach((bmp, i) => { const d = (i - want) * dir; if (!kept(s, i) && (d > far || d < -LET_GO)) { bmp.close && bmp.close(); s.bmps.delete(i); } });
  }
  function letGo(s) { s.bmps.forEach((bmp) => bmp.close && bmp.close()); s.bmps.clear(); }

  /* ───────── the picture: the part of the frame that covers the stage, at the frame's own pixels ───────── */
  function draw(force) {
    const s = set; if (!s || !crop) return;
    let i = want, bmp = s.bmps.get(i);
    for (let k = 1; !bmp && k < s.n; k++) {       /* the nearest frame that is in, the one already passed first */
      bmp = s.bmps.get(i - k * dir); if (bmp) { i -= k * dir; break; }
      bmp = s.bmps.get(i + k * dir); if (bmp) { i += k * dir; break; }
    }
    if (!bmp || (i === drawn && !force)) return;
    g.drawImage(bmp, crop.x, crop.y, crop.w, crop.h, 0, 0, canvas.width, canvas.height);
    drawn = i;
    if (!seq.classList.contains('is-drawn')) seq.classList.add('is-drawn');
  }
  function measure() {
    /* the film plays only where its stage holds (index.css: a screen tall enough for the words over it); elsewhere the
       opening is the still screen, its first frame and every word, and nothing here runs */
    active = getComputedStyle(stage).position === 'sticky';
    if (!active) { if (raf) { W.cancelAnimationFrame(raf); raf = 0; } seq.classList.remove('is-drawn'); drawn = -1; return; }
    const r = sec.getBoundingClientRect(), sr = stage.getBoundingClientRect();
    top = r.top + W.pageYOffset;
    run = Math.max(1, sec.offsetHeight - 2 * sr.height);
    const portrait = portraitQ.matches;
    if (!set || set.portrait !== portrait) {
      if (set) letGo(set);
      set = makeSet(portrait); drawn = -1; seq.classList.remove('is-drawn');
      fetchMore(set);
    }
    const sc = Math.max(sr.width / set.w, sr.height / set.h), cw = sr.width / sc, ch = sr.height / sc;
    crop = { x: (set.w - cw) / 2, y: (set.h - ch) / 2, w: cw, h: ch };
    const k = Math.min(1, (sr.width * Math.min(W.devicePixelRatio || 1, 3)) / cw);
    const cwPx = Math.max(1, Math.round(cw * k)), chPx = Math.max(1, Math.round(ch * k));
    if (canvas.width !== cwPx || canvas.height !== chPx) { canvas.width = cwPx; canvas.height = chPx; g.imageSmoothingQuality = 'high'; draw(true); }
    lastY = -1; wake();
  }

  /* ───────── the loop ───────── */
  function frame() {
    raf = 0;
    const y = W.pageYOffset;
    if (y !== lastY) {
      lastY = y; idle = 0;
      const q = Math.min(1, Math.max(0, (y - top) / run));
      if (q !== p) {
        if (p >= 0) dir = q > p ? 1 : -1;
        const was = want;
        p = q; want = Math.round(p * (set.n - 1));
        vel = vel * 0.5 + (want - was) * 0.5;
        for (const L of lines) {
          const on = p >= L.from && p < L.to;
          if (on !== L.on) { L.on = on; L.el.classList.toggle(L.off ? 'is-off' : 'is-on', L.off ? !on : on); }
        }
      }
    } else { idle++; vel *= 0.5; }
    tend(set);
    draw(false);
    /* what a test reads (tools/film/film-check.cjs): where the page is, the frame it asks for and the frame drawn */
    if (W.__filmLog) W.__filmLog.push({ t: performance.now(), y, want, drawn });
    /* a still page asks for nothing: the loop rests after half a second of it, and the scroll, a frame coming in or the
       stage changing size wakes it */
    if (seen && active && (idle < 30 || (drawn !== want && idle < 240))) raf = W.requestAnimationFrame(frame);
  }
  function wake() { if (seen && active && !raf) raf = W.requestAnimationFrame(frame); }

  W.__film = () => (!set ? null : { active, p, want, drawn, n: set.n, portrait: set.portrait, decoded: set.bmps.size, files: set.files.filter(Boolean).length, canvas: [canvas.width, canvas.height] });
  measure();
  const io = new IntersectionObserver((es) => {
    const on = es[es.length - 1].isIntersecting;
    if (on === seen) return;
    seen = on;
    if (on) { idle = 0; lastY = -1; wake(); } else { if (raf) { W.cancelAnimationFrame(raf); raf = 0; } if (set) letGo(set); }
  }, { rootMargin: '50% 0px 50% 0px' });
  io.observe(sec);
  W.addEventListener('scroll', () => { idle = 0; wake(); }, { passive: true });
  if ('ResizeObserver' in W) new ResizeObserver(() => measure()).observe(stage);
  else W.addEventListener('resize', measure, { passive: true });
  if (portraitQ.addEventListener) portraitQ.addEventListener('change', measure);
  W.addEventListener('pageshow', () => { lastY = -1; wake(); });
  /* the type comes in after this script starts and may move nothing above the film, but the part's own height is in
     screens: read it again once everything is in */
  W.addEventListener('load', measure, { once: true });
})();
