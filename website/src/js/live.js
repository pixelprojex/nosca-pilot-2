/* Nosca's website: the one small script the pages run (no library, no scroll handler, and nothing it does ever shows,
   hides or moves a piece of the page). Every piece stands in its place from the first paint; what moves with the
   scroll, the browser moves itself (scroll-driven animation: site.css 15b, and the pinned scenes of 15c), and the
   opening has its own entrance as the page loads. This file only:
   - plays the films: each is set playing as it comes near the screen and rests when it has left (a film is its own
     first frame until it plays, so one that starts late is there all along, never blank); in a pinned scene only the
     film of the beat that is showing plays;
   - keeps the phones' clocks: the visitor's own time in each phone's status bar, in the iPhone's form, from one timer
     for the whole page that wakes once a minute (without a script the bars read 9:41);
   - glides a link to a part of the page and lands it under the header, and closes the menu once a link is chosen;
   - sinks a key under the finger.
   Under Reduce Motion (no html.glide) a film is its first frame. */
(function () {
  'use strict';
  const W = window, D = document, H = D.documentElement;
  const $ = (s, r) => (r || D).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || D).querySelectorAll(s));
  const glide = H.classList.contains('glide');
  const reduced = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const queue = []; let started = false;
  const Site = W.Site = {
    glide, reduced, $, $$,
    ready(fn) { if (started) { try { fn(Site); } catch (e) { console.error(e); } } else queue.push(fn); }
  };

  /* ───────── films: moving as they are seen, and only the ones that can be seen ─────────
     A film is asked for while it is still a screen and a half away and set playing as it comes within two thirds of a
     screen, so it is moving when it is seen; it rests again the moment it is further off than that. Until 5 December
     every film within two screens played, which on a page this short was all of them at once: three decoders running
     through the whole scroll (one of them 900 x 1948 at sixty a second) for one film on the screen. The still under a
     film is its own first frame, so a film that starts late is a still, never a blank box.
     A film that belongs to a beat of a pinned scene (beats(), below) plays only while its beat is the one showing. */
  function films() {
    const vids = $$('video[data-video]');
    vids.forEach((v) => {
      v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', '');
      v.loop = v.dataset.video !== 'once';
      v.disablePictureInPicture = true;
      if (!glide || reduced) {
        v.removeAttribute('autoplay'); try { v.pause(); } catch (e) { /* not started */ }
        /* a film given the browser's own controls is painted before it plays, so it is handed its still as its poster
           (the build gives a film none: every poster was fetched as the page was read, seen or not) */
        if (!v.hasAttribute('data-bg') && !v.closest('.phone')) { const st = $('.vid__still img', v.parentNode); if (st && !v.poster) v.poster = st.currentSrc || st.src; v.controls = true; }
        return;
      }
      v.addEventListener('playing', () => { v.classList.add('is-playing'); }, { once: true });
    });
    if (!glide || reduced || !('IntersectionObserver' in W)) return;
    /* a phone that refuses to play without a touch (an iPhone in Low Power Mode) is asked again at the first touch,
       click or key anywhere, for every film that should be playing */
    let armed = false;
    const wanted = (v) => v._near && v._beat !== false;
    const wake = () => { armed = false; vids.forEach((v) => { if (wanted(v) && v.paused) { const q = v.play(); if (q && q.catch) q.catch(() => {}); } }); };
    const arm = () => { if (armed) return; armed = true; ['touchend', 'click', 'keydown'].forEach((t) => D.addEventListener(t, wake, { once: true, passive: true })); };
    const sync = Site.film = (v) => {
      if (D.hidden || !wanted(v)) { if (!v.paused) v.pause(); return; }
      if (v.preload !== 'auto') v.preload = 'auto';
      if (v.paused) { const p = v.play(); if (p && p.catch) p.catch(arm); }
    };
    /* asked for while still a screen and a half away; but of a scene's films only the showing beat's and the next
       (beats(), below), or a stage would fetch every film on it at once for the one that plays */
    const warm = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting && e.target._beat !== false && e.target.preload !== 'auto') e.target.preload = 'auto'; }), { rootMargin: '150% 0px 150% 0px' });
    const near = new IntersectionObserver((ents) => ents.forEach((e) => { e.target._near = e.isIntersecting; sync(e.target); }), { rootMargin: '66% 0px 66% 0px' });
    vids.forEach((v) => { warm.observe(v); near.observe(v); });
    D.addEventListener('visibilitychange', () => { vids.forEach(sync); });
  }

  /* ───────── a pinned scene's beats: which film plays ─────────
     A scene whose stage changes with the scroll (site.css 15c) shows each beat by itself: the browser brings the
     beat's picture up as the page passes it, with no script. A film inside a beat plays only while its beat is the
     one showing, from its own start; this is all that is done here. Each beat has a mark in the section (.beat__at)
     that crosses the middle of the screen exactly while that beat shows. A mark has no box where the page is at rest
     (no scene is pinned there), and then every film simply plays when it is near the screen. If a phone holds these
     callbacks back through a flick, the film of the beat it stops on starts a moment late: its still stands until then. */
  function beats() {
    if (!glide || reduced || !('IntersectionObserver' in W)) return;
    $$('[data-pin]').forEach((scene) => {
      const marks = $$(':scope > .beat__at', scene); if (!marks.length) return;
      const groups = $$('[data-beat]', scene).map((b) => $$('video[data-video]', b));
      const all = (fn) => groups.forEach((vs, i) => vs.forEach((v) => fn(v, i)));
      /* the film that was playing rests at once; the new beat's film starts a fifth of a second after the page has
         come to that beat, from its own start, so a flick through a scene does not start and stop a film at every
         beat it passes (a decoder started for a third of a second is work done while the page is moving, for nothing) */
      let due = 0;
      const set = (k) => {
        if (scene._at === k) return; scene._at = k;
        if (scene._goBeat) scene._goBeat(k);
        all((v, i) => { if (i !== k) { v._beat = false; if (Site.film) Site.film(v); } });
        clearTimeout(due);
        due = setTimeout(() => {
          if (scene._at !== k) return;
          (groups[k] || []).forEach((v) => { if (v._beat === false) { try { v.currentTime = 0; } catch (e) { /* not loaded yet */ } } v._beat = true; if (Site.film) Site.film(v); });
          /* the film of the beat after this one is asked for now, so it is there when its beat comes */
          (groups[k + 1] || []).forEach((v) => { if (v._near && v.preload !== 'auto') v.preload = 'auto'; });
        }, 200);
      };
      let io = null;
      const arm = () => {
        const pinned = marks[0].offsetHeight > 0;
        if (pinned && !io) {
          scene._at = -1; all((v, i) => { v._beat = i === 0; });
          io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) set(marks.indexOf(e.target)); }), { rootMargin: '-50% 0px -50% 0px' });
          marks.forEach((m) => io.observe(m));
        } else if (!pinned && io) { io.disconnect(); io = null; all((v) => { v._beat = undefined; if (Site.film) Site.film(v); }); }
      };
      arm();
      let t = 0; W.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(arm, 200); }, { passive: true });
    });
  }

  /* ───────── a filmstrip is used once it is in ─────────
     A frame sequence on a pinned stage is one picture of all its frames (site.css 15c). Until every strip of a piece is
     loaded and decoded the piece plays without them (its first frame stands, index.css); .is-ready lets the strips take
     over. A strip that was not decoded would be decoded as its first frame was shown: a blank frame in the middle. */
  function strips() {
    $$('.lk').forEach((el) => {
      const imgs = $$('img[data-strip]', el); if (!imgs.length) return;
      const got = (im) => new Promise((ok, no) => {
        const dec = () => { if (im.decode) im.decode().then(ok, ok); else ok(); };
        if (im.complete && im.naturalWidth) dec(); else { im.addEventListener('load', dec, { once: true }); im.addEventListener('error', no, { once: true }); }
      });
      /* an opening a phone has already begun to play without its strips (drive()) plays out as it began: taking the
         strips in halfway changed which pieces show and how long each runs, and a ring vanished mid-pour */
      Promise.all(imgs.map(got)).then(() => { const sc = el.closest('[data-pin]'); if (!(sc && sc._played)) el.classList.add('is-ready'); }, () => {});
    });
  }

  /* ───────── pictures are in before they are reached ─────────
     Every picture below the first screen is lazy, so the opening is not kept waiting for them. Left at that, a
     picture is only asked for as the page nears it, and a flick (or a tap on a link to a part) arrives first. So:
     - as the page comes within a screen and a half of a part, all of that part's pictures are asked for together, the
       screens a phone will roll through included (the browser itself counts only the one in the phone's window as
       near, and would ask for each of the others as its sport came up);
     - once the page has loaded and the browser is idle, every picture the page shows is asked for, the phones'
       screens first and then the rest in the page's order, a few at a time (a picture in a part that is not laid out
       is left alone, so a page at rest never fetches a scene's frames).
     Until a picture is in, its own blurred placeholder stands in its place (build.mjs: a photograph's, a film's, and
     since 5 December every screen a phone holds), so a visitor who outruns all of this sees a screen out of focus,
     never a white one. With no script the pictures stay lazy. */
  function warm() {
    const lazy = (root) => $$('img[loading="lazy"]', root).filter((im) => im.getClientRects().length);
    if ('IntersectionObserver' in W) {
      const io = new IntersectionObserver((ents) => ents.forEach((e) => {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        lazy(e.target).forEach((im) => { im.loading = 'eager'; });
      }), { rootMargin: '150% 0px 150% 0px' });
      $$('main > *').forEach((part) => io.observe(part));
    }
    const go = () => {
      const all = lazy(D), imgs = all.filter((im) => im.closest('.phone')).concat(all.filter((im) => !im.closest('.phone')));
      let i = 0;
      const step = () => { for (let k = 0; k < 4 && i < imgs.length; k++, i++) imgs[i].loading = 'eager'; if (i < imgs.length) setTimeout(step, 140); };
      step();
    };
    const idle = () => (W.requestIdleCallback ? W.requestIdleCallback(go, { timeout: 2500 }) : setTimeout(go, 700));
    if (D.readyState === 'complete') idle(); else W.addEventListener('load', idle, { once: true });
  }

  /* ───────── the phones' clocks ─────────
     The iPhone's form: the hour and the minutes with no am or pm, in 12 or 24 hours as the visitor's own locale has
     it (Intl), the same in every phone on the page. One timer for the page, set for the turn of each minute. */
  function clocks() {
    const els = $$('[data-clock]'); if (!els.length) return;
    let fmt; try { fmt = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' }); } catch (e) { return; }
    const say = () => {
      const t = fmt.formatToParts(new Date()).filter((p) => p.type === 'hour' || p.type === 'minute' || (p.type === 'literal' && /^[:.]$/.test(p.value.trim()))).map((p) => p.value.trim()).join('');
      if (t) els.forEach((el) => { if (el.textContent !== t) el.textContent = t; });
    };
    let timer = 0;
    const arm = () => { say(); clearTimeout(timer); const n = new Date(); timer = setTimeout(arm, 60000 - n.getSeconds() * 1000 - n.getMilliseconds() + 25); };
    arm();
    D.addEventListener('visibilitychange', () => { if (!D.hidden) arm(); });
    Site.clock = say;
  }

  /* ───────── the menu: a <details> that opens and closes by itself; closed again once a link in it is chosen (the
     link then glides to its part), by Escape, and when the screen grows wide enough to carry the links itself ───────── */
  function menu() {
    const d = $('.hdr__more'); if (!d) return;
    d.addEventListener('click', (e) => { const a = e.target.closest && e.target.closest('.menu a'); if (a) d.open = false; });
    D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && d.open) { d.open = false; const s = $('summary', d); if (s) s.focus(); } });
    if (W.matchMedia) { const mq = W.matchMedia('(min-width:1100px)'); const shut = () => { if (mq.matches) d.open = false; }; if (mq.addEventListener) mq.addEventListener('change', shut); }
  }

  /* ───────── the pilot's feedback: Send, awake once there are words, posts them to the app's own database (the address
     and the public key the app's build writes beside it, /public-config.json); a 201 thanks the visitor, anything else
     says so and keeps the words */
  document.querySelectorAll('[data-fb-form]').forEach((f) => {
    const box = f.querySelector('textarea'), send = f.querySelector('button'), msg = f.querySelector('[data-fb-msg]');
    const sync = () => { send.disabled = !box.value.trim() || f.classList.contains('is-busy'); };
    box.addEventListener('input', () => { msg.textContent = ''; sync(); }); sync();
    f.addEventListener('submit', async (e) => {
      e.preventDefault();
      const words = box.value.trim(); if (!words || f.classList.contains('is-busy')) return;
      f.classList.add('is-busy'); sync(); msg.textContent = '';
      let ok = false;
      try {
        const cfg = await (await fetch('../public-config.json', { cache: 'no-store' })).json();
        const r = await fetch(`${String(cfg.url).replace(/\/+$/, '')}/rest/v1/pilot_feedback`, {
          method: 'POST',
          headers: { apikey: cfg.key, Authorization: 'Bearer ' + cfg.key, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
          body: JSON.stringify({ body: words.slice(0, 2000) })
        });
        ok = r.status === 201;
      } catch (err) { ok = false; }
      f.classList.remove('is-busy');
      if (ok) {
        const d = f.closest('details'); d.open = false; d.classList.add('is-sent');
        d.querySelector('[data-fb-q]').textContent = 'Thank you'; box.value = '';
      } else msg.textContent = 'Couldn\u2019t send. Try again';
      sync();
    });
  });

  /* ───────── keys sink under the finger ───────── */
  function keys() {
    let down = null, t0 = 0;
    const up = () => { if (!down) return; const k = down, wait = Math.max(0, 110 - (performance.now() - t0)); down = null; setTimeout(() => k.classList.remove('is-down'), wait); };
    D.addEventListener('pointerdown', (e) => { const k = e.target.closest && e.target.closest('.key'); if (!k) return; down = k; t0 = performance.now(); k.classList.add('is-down'); }, { passive: true });
    ['pointerup', 'pointercancel', 'dragend'].forEach((ev) => D.addEventListener(ev, up, { passive: true }));
    W.addEventListener('blur', up);
  }

  /* ───────── a link to a part glides there, and lands under the header ───────── */
  Site.toHash = function (hash, instant) {
    const id = (hash || location.hash || '').replace(/^#/, ''); if (!id) return null;
    let el = null; try { el = D.getElementById(decodeURIComponent(id)); } catch (e) { el = null; }
    if (!el) return null;
    /* a beat of a pinned scene has no box of its own there; its mark in the section stands where the page shows it */
    if (!el.getClientRects().length) { const at = $('[data-for="' + el.id + '"]'); if (at && at.getClientRects().length) el = at; }
    const hdr = $('.hdr'); const y = Math.max(0, Math.round(el.getBoundingClientRect().top + W.pageYOffset - (hdr ? hdr.offsetHeight : 60)));
    W.scrollTo({ top: y, behavior: instant !== false || reduced ? 'auto' : 'smooth' });
    return el;
  };
  function anchors() {
    D.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target.closest && e.target.closest('a[href*="#"]'); if (!a || a.target === '_blank') return;
      let u; try { u = new URL(a.href, location.href); } catch (err) { return; }
      if (u.origin !== location.origin || u.pathname !== location.pathname || u.search !== location.search || u.hash.length < 2) return;
      const el = Site.toHash(u.hash, false); if (!el) return;
      e.preventDefault();
      if (u.hash !== location.hash) history.pushState(null, '', u.hash);
      if (!el.hasAttribute('tabindex')) el.setAttribute('tabindex', '-1');
      el.focus({ preventScroll: true });
    });
    W.addEventListener('popstate', () => { if (location.hash) Site.toHash(location.hash); });
    /* a page opened on #somewhere lands again once the type and the pictures are in, unless the visitor has moved */
    if (location.hash) {
      let moved = false; const mark = () => { moved = true; };
      ['wheel', 'touchstart', 'keydown'].forEach((ev) => W.addEventListener(ev, mark, { once: true, passive: true }));
      const land = () => { if (!moved) Site.toHash(); };
      if (D.fonts && D.fonts.ready) D.fonts.ready.then(land);
      if (D.readyState === 'complete') land(); else W.addEventListener('load', land, { once: true });
    }
  }

  /* ───────── a piece in the page's flow plays as it arrives (html.tap: a phone or a tablet; site.css 15e) ─────────
     Each piece holds its first frame until it comes a little way up the screen, then plays on its own clock. */
  function arrivals() {
    W.__arrive = true;
    if (!H.classList.contains('tap')) return;
    const sel = '[data-lines] .ln, .phone, figure.photo, .plx, .bgv, .vid.sx__pic, .band__top, .band__foot, .bcard[data-card-turn], [data-light], [data-hair], .rl__fan';
    const all = $$(sel);
    if (!('IntersectionObserver' in W)) { all.forEach((el) => el.classList.add('go')); return; }
    const io = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('go'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -7% 0px' });
    all.forEach((el) => io.observe(el));
  }

  /* ───────── a pinned scene on a phone: beat to beat on its own clock (html.tap; site.css 15f) ─────────
     Every animation the scene ties to the scroll is handed to time (.tk): the scene's clock runs --T for its whole
     length (D_BEAT a beat), each piece over its own --s0 to --s1 of it. The scene rests at the middle of a beat; when
     the next beat's mark crosses the middle of the screen (beats(), below) it skips the still stretch to just before
     the change and plays the change, at the screen's own rate, to the next beat's middle. The opening plays through once. */
  const D_BEAT = 1000, SKIP = .35, OPEN_MS = 3600;
  function drive(scene) {
    const tied = (a) => a.timeline && a.timeline !== D.timeline && a.effect && a.effect.target && !a.effect.pseudoElement;
    const open = scene.classList.contains('op');
    scene.getAnimations({ subtree: true }).filter(tied).forEach((a) => a.effect.target.classList.add('tk'));
    /* the opening's pieces are on the clock from the first paint (site.css 15f), so none of them is tied any more */
    if (open) scene.querySelectorAll('.sd').forEach((el) => el.classList.add('tk'));
    const n = parseFloat(getComputedStyle(scene).getPropertyValue('--n')) || 1;
    const T = open ? OPEN_MS : n * D_BEAT;
    scene.style.setProperty('--T', T + 'ms');
    const mine = () => scene.getAnimations({ subtree: true }).filter((a) => a.effect && a.effect.target && a.effect.target.classList.contains('tk'));
    let t = 0, from = 0, to = 0, rate = 1, t0 = 0, timer = 0, moving = false;
    const now = () => (moving ? from + Math.sign(to - from) * Math.min(Math.abs(to - from), (performance.now() - t0) * rate) : t);
    const hold = (x) => { mine().forEach((a) => { a.pause(); a.currentTime = x; }); t = x; moving = false; };
    const play = (a0, a1, r) => {
      clearTimeout(timer); hold(a0);
      if (Math.abs(a1 - a0) < 1) return;
      const dir = a1 > a0 ? 1 : -1;
      mine().forEach((a) => {
        const end = a.effect.getComputedTiming().endTime;
        /* a piece already past its end (going on) or before its start (going back) only holds: play() would rewind it */
        if ((dir > 0 && a0 < end) || (dir < 0 && a0 > 0)) { a.playbackRate = dir * r; a.play(); } else a.currentTime = a1;
      });
      from = a0; to = a1; rate = r; t0 = performance.now(); moving = true;
      timer = setTimeout(() => hold(a1), Math.abs(a1 - a0) / r);
    };
    if (open) {
      hold(0);
      const go = () => { if (scene._played) return; scene._played = true; play(0, T, 1); };
      const lk = scene.querySelector('.lk');
      if (!lk || lk.classList.contains('is-ready')) go();
      else {
        new MutationObserver((m, o) => { if (lk.classList.contains('is-ready')) { o.disconnect(); go(); } }).observe(lk, { attributes: true, attributeFilter: ['class'] });
        setTimeout(go, 2500);
      }
      return;
    }
    hold(.5 * D_BEAT);
    scene._goBeat = (k) => {
      const x = now(), at = x / D_BEAT, target = (k + .5) * D_BEAT;
      if (Math.abs(target - x) < 1) return;
      const dir = target > x ? 1 : -1;
      /* the stretch either side of a beat's middle is still: skip it, so the change starts the moment it is asked for */
      const start = dir > 0 ? Math.max(x, (Math.floor(at) + .5 + SKIP) * D_BEAT) : Math.min(x, (Math.ceil(at) - .5 - SKIP) * D_BEAT);
      const a0 = dir > 0 ? Math.min(start, target) : Math.max(start, target);
      play(a0, target, Math.max(1, Math.abs(target - a0) / D_BEAT));
    };
  }
  function scenes() {
    if (!H.classList.contains('tap') || !glide || reduced) return;
    document.querySelectorAll('[data-pin]').forEach((scene) => { try { drive(scene); } catch (e) { console.error(e); } });
  }

  function start() {
    if (started) return;
    try { arrivals(); scenes(); keys(); anchors(); menu(); films(); beats(); strips(); warm(); clocks(); } catch (e) { console.error(e); }
    started = true;
    queue.splice(0).forEach((fn) => { try { fn(Site); } catch (e) { console.error(e); } });
    H.classList.add('site-ready');
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
