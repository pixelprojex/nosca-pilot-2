/* Nosca's website: THE OPENING'S FILM (index.html, part 1; 6 December, a preview).
   One continuous camera move at first light, as a real film (assets/film/open-p.mp4 on a portrait screen, open-l.mp4
   otherwise; tools/film/open-video.py), played by the visitor's own decoder: the one way a phone draws a moving
   picture smoothly. ONE SWIPE PLAYS IT THROUGH:
   - the page opens on the still of the film's first frame, the mark and NOSCA, and Scroll; the film is asked for at once;
   - the first move down (a swipe, a wheel or a trackpad, Space, Page Down or the down arrow, a tap on Scroll) holds the
     page where it is and plays the film (a swipe starts it inside touchend, which is the visitor's own act, so it plays
     even in an iPhone's Low Power Mode); the proposition comes up a line at a time with it (index.css, .is-run);
   - as the film ends the page glides on by itself, by the browser's own smooth scroll, to the app (#product);
   - while it plays NO scroll skips it (7 December, the founder: a visitor who kept scrolling "just popped straight down
     to the next section … and they missed the whole thing"): every further swipe, fling, wheel or trackpad push and
     scroll key is swallowed and the film carries on to its own glide. The way out is Skip, a quiet key where Scroll
     was (or Escape), which brings every line up at once and glides on;
   - the page is never left held: a film that has not started 1.5 s after the swipe, one that will not play, one that
     stalls, the page put away, or fourteen seconds in all, and it lets go (every line up, the glide);
   - once played (or when the page is opened, or scrolled, anywhere but the top), the opening is the still of the film's
     last frame with every word, and nothing is held again.
   Where the film is not to play (Reduce Motion, Save-Data, a screen too short for the words over it), shell.html sets
   no html.film, or this script marks the opening done, and the page is the still and every word, scrolling as ever;
   should this script not start, html.film-safe (shell.html) does the same. */
(function () {
  'use strict';
  const W = window, D = document, H = D.documentElement;
  const sec = D.querySelector('.op[data-film]');
  if (!sec || !H.classList.contains('film') || H.classList.contains('film-safe')) return;
  const vid = sec.querySelector('[data-film-video]'), end = sec.querySelector('.fs__end'), cue = sec.querySelector('.op__cue'), skipKey = sec.querySelector('.op__skip');
  if (!vid) { H.classList.add('film-safe'); return; }
  W.__filmOn = true;

  const tall = W.matchMedia('(min-height: 500px)');
  let state = 'ready', started = false, playAt = 0, lastWheel = 0, swallow = false;
  let tStart = 0, tGlide = 0, tStall = 0, tCap = 0;
  const top = () => W.pageYOffset <= 2;
  const log = W.__filmEvents = [];
  const say = (what) => log.push({ t: Math.round(performance.now()), what, y: Math.round(W.pageYOffset) });

  /* the still of the last frame, asked for only once it can be wanted */
  function askEnd() {
    if (!end || end.dataset.asked) return; end.dataset.asked = '1';
    const s = end.querySelector('source'), im = end.querySelector('img');
    if (s && s.dataset.srcset) s.srcset = s.dataset.srcset;
    if (im && im.dataset.src) im.src = im.dataset.src;
  }
  function showEnd() {
    askEnd();
    const im = end && end.querySelector('img'); if (!im) return;
    const on = () => { sec.classList.add('is-end'); if (!vid.paused) vid.pause(); };
    if (im.complete && im.naturalWidth) on(); else im.addEventListener('load', on, { once: true });
  }
  /* (where a scrollbar takes room, its room is kept while it is hidden, so nothing on the page moves) */
  function hold(on) { if (on) H.classList.toggle('film-gutter', W.innerWidth - H.clientWidth > 0); H.classList.toggle('film-hold', on); }
  function clear() { [tStart, tGlide, tStall, tCap].forEach(clearTimeout); }
  /* every line up at once: a line still waiting for its moment (its transition is in its delay, which a class cannot
     shorten once it has begun) comes up now instead, one after another, a fraction of a second apart */
  function allUp() {
    sec.classList.add('is-run', 'is-now');
    let k = 0;
    sec.querySelectorAll('[data-line]').forEach((el) => {
      const t = el.matches('.ln') ? el.firstElementChild : el;
      if (!t || !t.getAnimations || !t.animate) return;
      const waiting = t.getAnimations().filter((a) => a.currentTime !== null && a.effect && a.currentTime < a.effect.getTiming().delay);
      if (!waiting.length && parseFloat(getComputedStyle(t).opacity) > 0.02) return;
      waiting.forEach((a) => a.cancel());
      t.animate(el.matches('.ln') ? [{ opacity: 0, transform: 'translate3d(0,108%,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }]
        : [{ opacity: 0, transform: 'translate3d(0,22px,0)' }, { opacity: 1, transform: 'translate3d(0,0,0)' }],
      { duration: 700, delay: 70 * k++, easing: 'cubic-bezier(.16,1,.3,1)', fill: 'backwards' });
    });
  }
  /* the page is let go, every line up */
  function letGo(now) {
    if (state === 'done') return;
    state = 'done'; clear(); hold(false); sec.classList.remove('is-play');
    if (now) sec.classList.add('is-now');
    sec.classList.add('is-done');
    say('done');
  }
  /* on, by itself, to the app */
  function glide() {
    letGo(false); swallow = true; say('glide');
    const to = D.getElementById('product');
    if (W.Site && W.Site.toHash) W.Site.toHash('#product', false);
    else if (to) to.scrollIntoView({ behavior: 'smooth' });
  }
  /* Skip (or a release): every line up at once, and the glide */
  function skip(why) { say('skip ' + (why || '')); allUp(); glide(); }

  function play(how) {
    if (state !== 'ready') return;
    state = 'playing'; playAt = performance.now(); hold(true); askEnd(); sec.classList.add('is-play'); say('play ' + how);
    let p = null;
    try { p = vid.play(); } catch (e) { skip('refused'); return; }
    if (p && p.catch) p.catch(() => { if (state === 'playing') skip('refused'); });
    tStart = setTimeout(() => { if (state === 'playing' && !started) skip('slow'); }, 1500);
    tCap = setTimeout(() => { if (state === 'playing') skip('cap'); }, 14000);
  }
  vid.addEventListener('playing', () => {
    vid.classList.add('is-playing'); clearTimeout(tStall);
    if (state !== 'playing') return;
    if (!started) { started = true; clearTimeout(tStart); sec.classList.add('is-run'); say('playing'); }
    /* glide as the film comes to its end, so the camera is still settling as the page moves on */
    clearTimeout(tGlide);
    const left = ((vid.duration || 9) - vid.currentTime) / (vid.playbackRate || 1);
    tGlide = setTimeout(() => { if (state === 'playing') glide(); }, Math.max(0, (left - 0.8) * 1000));
  });
  vid.addEventListener('waiting', () => { if (state !== 'playing' || !started) return; clearTimeout(tGlide); clearTimeout(tStall); tStall = setTimeout(() => { if (state === 'playing') skip('stalled'); }, 2500); });
  vid.addEventListener('ended', () => { say('ended'); if (state === 'playing') glide(); showEnd(); });
  vid.addEventListener('error', () => { if (state === 'playing') skip('error'); }, true);

  /* where the page starts anywhere but the top (a link to a part, a reload part way down), or on a screen too short,
     the opening is done before anything is held */
  const armed = () => state === 'ready' && top() && tall.matches;
  if (!top() || (location.hash && location.hash !== '#top') || !tall.matches) { letGo(false); showEnd(); }
  else { vid.preload = 'auto'; try { vid.load(); } catch (e) { /* the film is asked for when it plays */ } }

  /* ── the first move down plays the film; a second, while it plays, skips; while it plays the page is held ── */
  let ty = null, moved = false;
  W.addEventListener('touchstart', (e) => { ty = e.touches.length ? e.touches[0].clientY : null; moved = false; }, { passive: true });
  W.addEventListener('touchmove', (e) => {
    if (ty === null || !e.touches.length) return;
    const dy = e.touches[0].clientY - ty;
    if (state === 'playing' || (armed() && dy < 0)) {
      if (e.cancelable) e.preventDefault();
      if (Math.abs(dy) > 12) moved = true;
    }
  }, { passive: false });
  W.addEventListener('touchend', () => {
    if (moved && state === 'ready' && armed()) play('swipe');
    ty = null; moved = false;
  }, { passive: true });
  W.addEventListener('wheel', (e) => {
    const now = performance.now(), gap = now - lastWheel; lastWheel = now;
    if (state === 'playing') { if (e.cancelable) e.preventDefault(); return; }
    /* the tail of the fling that started the film, still coming as the glide begins, is not let stop the glide */
    if (swallow) { if (gap < 250) { if (e.cancelable) e.preventDefault(); return; } swallow = false; }
    if (armed() && e.deltaY > 0) { if (e.cancelable) e.preventDefault(); play('wheel'); }
  }, { passive: false });
  const DOWN = (e) => (e.key === ' ' && !e.shiftKey) || e.key === 'PageDown' || e.key === 'ArrowDown';
  const MOVES = (e) => DOWN(e) || [' ', 'PageUp', 'ArrowUp', 'Home', 'End'].indexOf(e.key) > -1;
  W.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    if (state === 'playing' && e.key === 'Escape') { e.preventDefault(); skip('escape'); return; }
    const t = e.target, own = t && t.closest && t.closest('input,textarea,select,[contenteditable],button,summary');
    if (own) return;
    if (state === 'playing') { if (MOVES(e)) e.preventDefault(); return; }
    if (swallow && e.repeat && MOVES(e)) { e.preventDefault(); return; }
    if (armed() && DOWN(e)) { e.preventDefault(); play('key'); }
  });
  if (cue) cue.addEventListener('click', () => { if (armed()) play('cue'); });
  if (skipKey) skipKey.addEventListener('click', () => { if (state === 'playing') skip('key'); });

  /* the page moved some other way (the scrollbar, a link to a part, find in page): the opening is done; and once it is
     done and off the screen, the still of the last frame stands in it and the film rests */
  W.addEventListener('scroll', () => {
    if (state === 'ready' && !top()) { letGo(false); showEnd(); }
    else if (state === 'playing' && W.pageYOffset > 40) { allUp(); letGo(true); }
  }, { passive: true });
  if ('IntersectionObserver' in W) new IntersectionObserver((es) => { if (!es[es.length - 1].isIntersecting && state === 'done') showEnd(); }).observe(sec);
  D.addEventListener('visibilitychange', () => { if (D.hidden && state === 'playing') { allUp(); letGo(true); showEnd(); } });
  W.addEventListener('pagehide', () => { if (state === 'playing') { allUp(); letGo(true); } });
})();
