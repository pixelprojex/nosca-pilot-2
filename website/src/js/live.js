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
      if (!glide || reduced) { v.removeAttribute('autoplay'); try { v.pause(); } catch (e) { /* not started */ } if (!v.hasAttribute('data-bg') && !v.closest('.phone')) v.controls = true; return; }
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
    const warm = new IntersectionObserver((ents) => ents.forEach((e) => { if (e.isIntersecting && e.target.preload !== 'auto') e.target.preload = 'auto'; }), { rootMargin: '150% 0px 150% 0px' });
    const near = new IntersectionObserver((ents) => ents.forEach((e) => { e.target._near = e.isIntersecting; sync(e.target); }), { rootMargin: '66% 0px 66% 0px' });
    vids.forEach((v) => { warm.observe(v); near.observe(v); });
    D.addEventListener('visibilitychange', () => { vids.forEach(sync); });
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

  function start() {
    if (started) return;
    try { keys(); anchors(); menu(); films(); clocks(); } catch (e) { console.error(e); }
    started = true;
    queue.splice(0).forEach((fn) => { try { fn(Site); } catch (e) { console.error(e); } });
    H.classList.add('site-ready');
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
