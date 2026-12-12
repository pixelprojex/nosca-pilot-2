/* Nosca's website: THE OPENING'S FILM (index.html, part 1; 6 December, a preview; back as it was on 11 December, the
   founder: "I actually really liked the first section of the old about page … it even had a scroll note").
   One continuous camera move at first light, as a real film (assets/film/open-p.mp4 on a portrait screen, open-l.mp4
   otherwise; tools/film/open-video.py), played by the visitor's own decoder: the one way a phone draws a moving
   picture smoothly. ONE SWIPE PLAYS IT THROUGH:
   - the page opens on the still of the film's first frame, the mark and NOSCA, and Scroll; the film is asked for at once;
   - the first move down (a swipe, a wheel or a trackpad, Space, Page Down or the down arrow, a tap on Scroll or on the
     stage) holds the page where it is and plays the film (a swipe starts it inside touchend, which is the visitor's own
     act, so it plays even in an iPhone's Low Power Mode); the proposition comes up a line at a time with it (index.css,
     .is-run);
   - as the film ends the page glides on by itself, by the browser's own smooth scroll, to the app (#product);
   - while it plays NO scroll skips it (7 December, the founder: a visitor who kept scrolling "just popped straight down
     to the next section … and they missed the whole thing"): every further swipe, fling, wheel or trackpad push and
     scroll key is swallowed and the film carries on to its own glide. Escape on a keyboard brings every line up at once
     and glides on; there is no Skip key (the founder, the same evening: "messy … I don't think we need it");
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
  const vid = sec.querySelector('[data-film-video]'), end = sec.querySelector('.fs__end'), cue = sec.querySelector('.op__cue');
  if (!vid) { H.classList.add('film-safe'); return; }
  W.__filmOn = true;

  const tall = W.matchMedia('(min-height: 500px)');
  let state = 'ready', started = false, playAt = 0, lastWheel = 0, swallow = false;
  let tStart = 0, tGlide = 0, tStall = 0, tCap = 0, tLines = 0, warmOn = false;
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
  function clear() { [tStart, tGlide, tStall, tCap, tLines].forEach(clearTimeout); }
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
  /* Escape: every line up at once, and the glide */
  function skip(why) { say('skip ' + (why || '')); allUp(); glide(); }
  /* THE STILL FILM. A phone that will not play the film for a swipe — Low Power Mode or Low Data Mode on an iPhone
     refuses a film started by anything but a tap, and a swipe is not a tap — or a film that is slow to come: the
     opening plays all the same, from its stills. The page stays held; the first frame pushes slowly in, as the drone
     does (index.css, .is-still); the lines come up on their own clock; the last frame's sunrise comes up over it; and
     the page glides on as the film's end would. (6 December, the founder on an iPhone: "the second that I press it, it
     just skips through all of it" — the refused film let every line up at once and the page go.) */
  function stillFilm(why) {
    if (state !== 'playing' || sec.classList.contains('is-still')) return;
    say('still ' + (why || ''));
    clearTimeout(tStart); clearTimeout(tStall);
    sec.classList.add('is-still', 'is-run');
    try { vid.pause(); } catch (e) { /* */ }
    vid.classList.remove('is-playing');
    showEnd();
    clearTimeout(tGlide);
    tGlide = setTimeout(() => { if (state === 'playing') glide(); }, 8600);
  }

  function play(how) {
    if (state !== 'ready') return;
    state = 'playing'; playAt = performance.now(); hold(true); askEnd(); sec.classList.add('is-play'); say('play ' + how);
    let p = null;
    /* a swipe in the moment the warm-up is still running: the film is already going, so it starts from the top and
       is taken as playing (no second 'playing' will come) */
    if (warmOn && !vid.paused) { try { vid.currentTime = 0; } catch (e) { /* */ } onPlaying(); }
    try { p = vid.play(); } catch (e) { stillFilm('refused'); return; }
    if (p && p.catch) p.catch(() => { if (state === 'playing' && !started) stillFilm('refused'); });
    /* a film still on its way: the lines come up over the still on their own clock, so the opening is alive at once,
       and the film joins them when it can */
    tLines = setTimeout(() => { if (state === 'playing' && !started) sec.classList.add('is-run'); }, 900);
    tStart = setTimeout(() => { if (state === 'playing' && !started) stillFilm('slow'); }, 2500);
    tCap = setTimeout(() => { if (state === 'playing') { allUp(); glide(); } }, 20000);
  }
  vid.addEventListener('playing', () => { if (state === 'ready') warmOn = true; onPlaying(); });
  vid.addEventListener('pause', () => { warmOn = false; });
  function onPlaying() {
    if (state === 'ready') return; /* the warm-up as the page opens (below): never painted, the still stands */
    if (sec.classList.contains('is-still')) { try { vid.pause(); } catch (e) { /* */ } return; } /* the still film is showing */
    vid.classList.add('is-playing'); clearTimeout(tStall);
    if (state !== 'playing') return;
    if (!started) { started = true; clearTimeout(tStart); sec.classList.add('is-run'); say('playing'); }
    /* glide as the film comes to its end, so the camera is still settling as the page moves on */
    clearTimeout(tGlide);
    const left = ((vid.duration || 9) - vid.currentTime) / (vid.playbackRate || 1);
    tGlide = setTimeout(() => { if (state === 'playing') glide(); }, Math.max(0, (left - 0.8) * 1000));
  }
  vid.addEventListener('waiting', () => { if (state !== 'playing' || !started) return; clearTimeout(tGlide); clearTimeout(tStall); tStall = setTimeout(() => { if (state === 'playing') { allUp(); glide(); } }, 4000); });
  vid.addEventListener('ended', () => { say('ended'); if (state === 'playing') glide(); showEnd(); });
  vid.addEventListener('error', () => { if (state !== 'playing') return; if (started) { allUp(); glide(); } else stillFilm('error'); }, true);

  /* where the page starts anywhere but the top (a link to a part, a reload part way down), or on a screen too short,
     the opening is done before anything is held */
  const armed = () => state === 'ready' && top() && tall.matches;
  if (!top() || (location.hash && location.hash !== '#top') || !tall.matches) { letGo(false); showEnd(); }
  else {
    vid.preload = 'auto'; try { vid.load(); } catch (e) { /* the film is asked for when it plays */ }
    /* Safari on an iPhone fetches nothing of a film for preload: it is warmed by being played, muted and unseen, and
       stopped at once on its first frame, so the first swipe finds it ready. Where it may not play by itself (Low
       Power Mode) this is refused quietly and the swipe's own play fetches it. */
    try {
      const warm = vid.play();
      if (warm && warm.then) warm.then(() => { if (state === 'ready') { vid.pause(); try { vid.currentTime = 0; } catch (e) { /* */ } } }, () => { /* refused: the swipe plays it */ });
    } catch (e) { /* the swipe plays it */ }
  }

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
  /* a tap anywhere on the stage plays it too (10 December), as a tap on Scroll does: a tap is the visitor's own act, so
     the real film plays even where an iPhone's Low Power Mode refuses one a swipe started */
  sec.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('a,button,summary,input,textarea')) return; if (armed()) play('tap'); });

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

/* THE SIX SPORTS ON A PHONE OR A TABLET (index.html, part 3; 6 December, a preview). On a touch screen (html.tap) the
   part is one screen that plays through the six by itself, like a film (index.css, "the six play as a film"): one CSS
   animation a piece, on the browser's own clock. This only says when it may play:
   - as the part nears the screen (a screen and a half off) it lays out the other five grounds and asks for their
     pictures (.is-film): the first paint of the page is no heavier, and a page never read that far never fetches them;
   - while the part holds the middle of the screen it plays (.is-run); it pauses where it is as it leaves, and while
     the page is put away; coming back, it carries on from the sport it was showing;
   - a ground that is a film plays only while that ground can be seen (live.js plays a film while it is on the screen
     and its beat is the one showing: _beat), and the next ground's film is asked for a beat before it is wanted.
   Nothing here reads the scroll or moves the page. Not with Reduce Motion (no html.glide), with Save-Data, or where
   live.js has not started (html.tap-safe): the part is then golf with every name. */
(function () {
  'use strict';
  const W = window, D = document, H = D.documentElement, C = H.classList;
  const sec = D.querySelector('.sx');
  if (!sec || !C.contains('tap') || !C.contains('glide') || !W.Site || !('IntersectionObserver' in W)) return;
  if ((W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches) || (navigator.connection && navigator.connection.saveData)) return;
  /* the cycle (index.css): six beats of 2.6 s, each ground taking .9 s to come up */
  const S = 2600, F = 900, N = 6, T = S * N;
  W.Site.ready((Site) => {
    if (C.contains('tap-safe')) return;
    const grounds = Array.prototype.slice.call(sec.querySelectorAll('.sx__bg'));
    const films = grounds.map((g) => Array.prototype.slice.call(g.querySelectorAll('video[data-video]')));
    const lead = sec.querySelector('.sx__n');
    let on = false, run = false, inBand = false, tick = 0, ref = null, acc = 0, t0 = 0;
    /* where the film is: the cycle's own time, read off the first name's animation (every piece began with it and
       pauses with it), else kept here */
    const clock = () => {
      if (!ref && lead.getAnimations) ref = lead.getAnimations().filter((a) => a.animationName === 'sx-name')[0] || null;
      const ct = ref ? ref.currentTime : null;
      return (ct !== null && ct !== undefined ? +ct : acc + (run ? performance.now() - t0 : 0)) + F;
    };
    /* a ground's film plays while its ground can be seen: from its beat until the next has covered it (golf's, under
       them all, until tennis has covered it, and again as the sixth draws back off it); the next is asked for a beat ahead */
    const cue = () => {
      const t = clock();
      films.forEach((vs, i) => {
        const at = (((t - i * S) % T) + T) % T, want = at < S + F, soon = at > T - S;
        vs.forEach((v) => {
          if (soon && v.preload !== 'auto') v.preload = 'auto';
          if (v._beat !== want) { v._beat = want; if (Site.film) Site.film(v); }
        });
      });
    };
    const loop = () => { cue(); tick = setTimeout(loop, 200); };
    const play = (yes) => {
      yes = !!(yes && on && !D.hidden);
      if (yes === run) return;
      if (yes) { t0 = performance.now(); run = true; sec.classList.add('is-run'); loop(); }
      else { acc += performance.now() - t0; run = false; sec.classList.remove('is-run'); clearTimeout(tick); cue(); }
    };
    const start = () => {
      if (on) return; on = true;
      films.forEach((vs, i) => vs.forEach((v) => { v._beat = i === 0; if (Site.film) Site.film(v); }));
      sec.classList.add('is-film');
      grounds.slice(1).forEach((g) => g.querySelectorAll('img[loading="lazy"]').forEach((im) => { im.loading = 'eager'; }));
      cue();
    };
    const near = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { near.disconnect(); start(); play(inBand); } }, { rootMargin: '150% 0px 150% 0px' });
    near.observe(sec);
    new IntersectionObserver((es) => { inBand = es[es.length - 1].isIntersecting; if (inBand) start(); play(inBand); }, { rootMargin: '-30% 0px -30% 0px' }).observe(sec);
    D.addEventListener('visibilitychange', () => play(inBand));
  });
})();

/* THE APP ON A PHONE OR A TABLET (index.html, part 2; 7 December). On a touch screen the four beats are one screen that
   plays them one after another (index.css, "the app on a phone or a tablet plays as a film"). This says which beat is
   showing, and for how long:
   - each beat holds for its film's own length and a breath (the feed's, twenty-eight seconds, for eleven), its name's
     line filling as it goes; its film plays through once from its start and rests on its last frame (live.js plays a
     film while it is on the screen and its beat is the one showing: _beat); the next beat's film is asked for ahead;
   - the clock runs only while the part holds the middle of the screen and the page is in front: it stops where it is
     as the part leaves, and carries on from there as it comes back;
   - a tap on a name goes to that beat, a tap on the phone to the next; a link to #coach, #feed, #markup or #diary lands
     on the part with that beat showing.
   Not with Reduce Motion (no html.glide), where live.js has not started (html.tap-safe), or on a screen under 540 tall:
   the part is then its four beats down the page. Nothing here reads the scroll or moves the page by itself. */
(function () {
  'use strict';
  const W = window, D = document, H = D.documentElement, C = H.classList;
  const sec = D.getElementById('product');
  if (!sec || !C.contains('tap') || !C.contains('glide') || C.contains('tap-safe') || !('IntersectionObserver' in W)) return;
  if (W.matchMedia && !W.matchMedia('(min-height: 540px)').matches) return;
  const beats = Array.prototype.slice.call(sec.querySelectorAll('.beat'));
  const names = Array.prototype.slice.call(sec.querySelectorAll('.bar__names > b'));
  const vids = beats.map((b) => b.querySelector('video[data-video]'));
  const N = beats.length; if (N < 2) return;
  /* the films are 13.7, 31.3, 15.7 and 16.2 seconds long (taken again from the app of 12 December, the Pavilion look, at
     a person's pace: a look before each tap, a breath before and after it, and no finger drawn), and each beat holds its
     film and six tenths more; the feed's beat shows its first twelve seconds */
  const DWELL = [14300, 12000, 16300, 16800].slice(0, N);
  while (DWELL.length < N) DWELL.push(8000);
  let k = 0, run = false, inBand = false, t0 = 0, left = DWELL[0], fresh = true, timer = 0;
  const film = (v) => { if (v && W.Site && W.Site.film) W.Site.film(v); };
  const stop = () => {
    if (!run) return; run = false; clearTimeout(timer);
    left = Math.max(0, left - (performance.now() - t0)); sec.classList.remove('is-run');
  };
  const go = () => {
    if (run || !inBand || D.hidden) return;
    /* the first time the part is seen, its beat starts from the top, film and line together */
    if (fresh) { fresh = false; const v = vids[k]; if (v) { try { v.currentTime = 0; } catch (e) { /* not loaded yet */ } } left = DWELL[k]; }
    if (vids[k]) vids[k].loop = false;
    run = true; t0 = performance.now(); sec.classList.add('is-run');
    timer = setTimeout(() => { run = false; show((k + 1) % N); }, left);
  };
  const show = (i) => {
    stop();
    k = i; left = DWELL[i];
    sec.classList.toggle('at-first', i === 0);
    sec.style.setProperty('--dwell', DWELL[i] + 'ms');
    beats.forEach((b, j) => b.classList.toggle('is-on', j === i));
    names.forEach((n, j) => { n.classList.remove('is-on'); n.classList.toggle('is-done', j < i); });
    if (names[i]) { void names[i].offsetWidth; names[i].classList.add('is-on'); }
    vids.forEach((v, j) => {
      if (!v) return;
      if (j === i) { v.loop = false; try { v.currentTime = 0; } catch (e) { /* not loaded yet */ } v._beat = true; }
      else v._beat = false;
      film(v);
    });
    const nx = vids[(i + 1) % N]; if (nx && nx._near && nx.preload !== 'auto') nx.preload = 'auto';
    go();
  };
  /* a film that has played through rests on its last frame until its beat gives way */
  vids.forEach((v) => { if (v) v.addEventListener('ended', () => { if (v._beat) { v._beat = false; film(v); } }); });
  names.forEach((n, j) => n.addEventListener('click', () => show(j)));
  const stage = sec.querySelector('.app__beats');
  if (stage) stage.addEventListener('click', () => show((k + 1) % N));
  sec.classList.add('is-film');
  show(0);
  new IntersectionObserver((es) => { inBand = es[es.length - 1].isIntersecting; if (inBand) go(); else stop(); }, { rootMargin: '-30% 0px -30% 0px' }).observe(sec);
  D.addEventListener('visibilitychange', () => { if (D.hidden) stop(); else go(); });
  /* a link to a beat lands on the part, that beat showing */
  const ids = beats.map((b) => b.id);
  if (W.Site && W.Site.toHash) {
    const to = W.Site.toHash;
    W.Site.toHash = function (hash, instant) {
      const id = (hash || location.hash || '').replace(/^#/, '');
      const j = ids.indexOf(id);
      if (j < 0) return to.call(this, hash, instant);
      show(j);
      return to.call(this, '#product', instant);
    };
  }
})();
