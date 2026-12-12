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
   - sinks a key under the finger;
   - on a phone or a tablet (html.tap, shell.html), where nothing is pinned and nothing moves with the scroll: marks
     each piece as it arrives, so it plays its entrance once on its own clock (reveals, 12 December), plays a film only
     while it is on the screen, and never scrolls the page (settle does nothing there);
   - runs a living thing (the light over the story's gold) only while it is on the screen (ambient).
   Under Reduce Motion (no html.glide) a film is its first frame. */
(function () {
  'use strict';
  const W = window, D = document, H = D.documentElement;
  const $ = (s, r) => (r || D).querySelector(s);
  const $$ = (s, r) => Array.prototype.slice.call((r || D).querySelectorAll(s));
  const glide = H.classList.contains('glide');
  const reduced = !!(W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches);
  /* a phone or a tablet (shell.html): nothing pinned, nothing moved by the scroll, no scroll but the reader's own */
  const tap = H.classList.contains('tap');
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
       (beats(), below), or a stage would fetch every film on it at once for the one that plays.
       ONE AT A TIME, AND AFTER THE PICTURES (5 December, the founder: the site "slow and glitchy" on his iPhone). A film
       is most of a megabyte, the feed's seven; fetched all at once, with each other and with the pictures, on a phone's
       line they kept the film on the screen and every phone's picture waiting. So a film that is only a screen and a
       half off waits until the page's pictures are in (warm(), below, opens the gate), or the visitor starts to
       scroll, or six seconds after the load, whichever comes first; then the films that wait are asked for one at a
       time, the nearest first, each once the one before can play through (or has had eight seconds). A film that comes
       within two thirds of a screen plays at once whatever is waiting (sync, above: play() asks for it), and one the
       page has passed before its turn is not asked for at all. */
    const line = []; let gate = false, cur = null, curT = 0, tick = 0;
    const pump = () => {
      clearTimeout(tick);
      if (!gate) return;
      if (cur && cur.readyState < 4 && !cur.error && performance.now() - curT < 8000) { tick = setTimeout(pump, 8000 - (performance.now() - curT)); return; }
      cur = null;
      for (let i = line.length - 1; i >= 0; i--) if (line[i].preload === 'auto' || line[i]._beat === false) line.splice(i, 1);
      if (!line.length) return;
      const off = (v) => Math.abs(v.getBoundingClientRect().top);
      line.sort((a, b) => off(a) - off(b));
      cur = line.shift(); curT = performance.now(); cur.preload = 'auto';
      const v = cur, go = () => { if (cur === v) pump(); };
      ['canplaythrough', 'error'].forEach((t) => v.addEventListener(t, go, { once: true }));
      tick = setTimeout(pump, 8000);
    };
    Site.filmsMay = () => { if (gate) return; gate = true; pump(); };
    const opened = () => setTimeout(Site.filmsMay, 6000);
    W.addEventListener('scroll', Site.filmsMay, { once: true, passive: true });
    if (D.readyState === 'complete') opened(); else W.addEventListener('load', opened, { once: true });
    const warm = new IntersectionObserver((ents) => ents.forEach((e) => {
      const v = e.target, at = line.indexOf(v);
      if (e.isIntersecting && v._beat !== false && v.preload !== 'auto') { if (at < 0) line.push(v); pump(); } else if (!e.isIntersecting && at > -1) line.splice(at, 1);
    }), { rootMargin: '150% 0px 150% 0px' });
    /* ON A PHONE OR A TABLET (5 December, late) a film plays only while it is on the screen, where on a desk it starts
       two thirds of a screen away so that it is moving when it is seen: its still is its own first frame, so a film that
       starts as it comes on is a picture that begins to move, and a phone never runs a decoder for a film it cannot show. */
    const near = new IntersectionObserver((ents) => ents.forEach((e) => { e.target._near = e.isIntersecting; sync(e.target); }), { rootMargin: tap ? '0px' : '66% 0px 66% 0px' });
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
    if (tap || !glide || reduced || !('IntersectionObserver' in W)) return; /* no scene is pinned on a phone or a tablet */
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
      /* once every one of them is in (or has failed), the films that only wait may be asked for (films(), above) */
      let left = imgs.length;
      const one = () => { if (--left === 0 && Site.filmsMay) Site.filmsMay(); };
      imgs.forEach((im) => { if (im.complete) one(); else { im.addEventListener('load', one, { once: true }); im.addEventListener('error', one, { once: true }); } });
      if (!imgs.length && Site.filmsMay) Site.filmsMay();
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
    /* the phones read the visitor's own time. (For a day from 5 December they kept 9:41: the time arrived a moment
       after the first paint and jumped on the phones then in the first screen. Since the opening became a film, no
       phone stands in the first screen, so the time is set long before one is seen; the founder asked for it back.) */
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

  /* ───────── a scene comes to rest on a whole beat (5 December) ─────────
     The founder's recording, on an iPhone: a scroll that stopped on the seam between two beats of a scene showed two
     names half rolled and two screens in one phone. Only there, in the tenth of a beat either side of a seam, the page
     glides on, by the browser's own smooth scroll, to the middle of the beat the reader was heading for; anywhere else
     a scene rests exactly where the reader left it, so a short scroll is never pulled back. Nothing runs while a finger
     is on the screen or while the page is moving: it is asked once, when the scroll has ended. */
  function settle() {
    if (tap || !glide || reduced) return; /* on a phone or a tablet no script ever scrolls the page */
    const scenes = $$('[data-pin]').filter((sc) => $$(':scope > .beat__at', sc).length >= 3);
    if (!scenes.length) return;
    let lastY = W.scrollY, dir = 1, touching = false, quiet = 0, ours = 0;
    const EDGE = .16;
    /* where a scene stands is read the way the browser reads it for the scene's own animations (site.css 15c, the
       section's view timeline): the cover range runs from the section's top at the screen's foot to its foot at the
       top of the scrollport, and the scrollport is the screen less the page's scroll-padding (the header). Read off
       the beat marks instead, the stops just before a seam were judged a whole beat and left half drawn (the audit of
       5 December: 9 stops in 128, every seam of both scenes). */
    const beatAt = (sc, y) => {
      const len = parseFloat(getComputedStyle(sc).getPropertyValue('--len')), n = parseFloat(getComputedStyle(sc).getPropertyValue('--n'));
      if (!(len > 0 && n > 0)) return null;
      const pad = parseFloat(getComputedStyle(H).scrollPaddingTop) || 0, vp = W.innerHeight;
      const top = sc.getBoundingClientRect().top + y, R = sc.offsetHeight + vp - pad;
      const pa = 1 / (len + 3), span = len / (len + 3);
      return { n, at: (((y + vp - top) / R) - pa) / span * n, yOf: (b) => Math.round((pa + b / n * span) * R - vp + top) };
    };
    const check = () => {
      if (touching || performance.now() < ours) return;
      const y = W.scrollY;
      for (const sc of scenes) {
        const marks = $$(':scope > .beat__at', sc);
        if (!marks[0].offsetHeight) return; /* not pinned here (a short screen, Reduce Motion): nothing to settle */
        const b = beatAt(sc, y); if (!b || b.at < 0 || b.at > b.n) continue;
        const i = Math.floor(b.at), f = b.at - i;
        let to = null;
        if (f > 1 - EDGE && i + 1 < b.n) to = dir > 0 ? i + 1.5 : i + .5;
        else if (f < EDGE && i > 0) to = dir > 0 ? i + .5 : i - .5;
        if (to === null) return;
        ours = performance.now() + 900;
        W.scrollTo({ top: b.yOf(to), behavior: 'smooth' });
        return;
      }
    };
    W.addEventListener('touchstart', () => { touching = true; }, { passive: true });
    W.addEventListener('touchend', () => { touching = false; clearTimeout(quiet); quiet = setTimeout(check, 180); }, { passive: true });
    W.addEventListener('touchcancel', () => { touching = false; }, { passive: true });
    W.addEventListener('scroll', () => { const y = W.scrollY; if (y !== lastY) dir = y > lastY ? 1 : -1; lastY = y; clearTimeout(quiet); quiet = setTimeout(check, 180); }, { passive: true });
  }

  /* ───────── on a phone or a tablet, a piece arrives once, on its own clock (5 December, late) ─────────
     The founder, recording on his iPhone: the page "was just glitching so much and jumping around the place". There
     (html.tap) nothing is tied to the scroll: what the scroll played on the desk, a piece plays by itself, once, as it
     comes on at the foot of the screen (site.css 15e: a headline's lines rise, a phone stands up, a photograph settles,
     a card turns over, a statement lights, a hairline draws), and then stands still for good. It holds its first frame
     until then; a piece the page has already passed (a page opened part way down) is let go at once. This only adds a
     class; nothing here reads the scroll or moves the page. Once it is watching, the shell's fail-safe (html.tap-safe,
     which lets every piece stand) stands down. */
  function arrivals() {
    if (!tap) return;
    if (!glide || reduced || !('IntersectionObserver' in W)) { H.classList.add('tap-safe'); return; }
    if (H.classList.contains('tap-safe')) return;
    /* 10 December: nothing arrives any more. The founder found the page "jumpy and jittery and messy" as he scrolled
       up and down, and the Premium Design Directive asks that content "simply be there" (no entrance animation on
       ordinary content): every piece stands where it is from the first paint. This only tells the shell's fail-safe
       that the page's script is running, so the two phone films (the app, the six sports) still play. */
    W.__tapOn = true;
  }

  /* ───────── on a phone or a tablet, a part arrives once, on its own clock (12 December) ─────────
     The founder, 11 December: "the dynamics are just not there whatsoever on the About page". On a touch screen nothing
     moves with the scroll (15e), so a part plays its own entrance once, in time, as it comes up the screen: its headline's
     words rise out of their line, a photograph comes up out of the dark, the phones fan out, the steps come one after
     another down their gold thread, the printed cards are dealt (site.css 15f, index.css). Transform and opacity only,
     each done well inside two seconds, and then it stands still for good. This only adds a class:
     - .rv-in the moment a piece comes on at the screen's foot, the page coming down onto it (it plays: so whatever is
       wholly on the screen has always begun, and the last line of the page is never left waiting below a line it
       cannot be scrolled past);
     - .rv-done for a piece the page has gone past without showing it (a link to a part, a page opened lower down, a
       fling that skipped it): it is simply there, so a scroll back up never sets anything moving under the thumb (on 10
       December that is what the founder saw: "jumpy and jittery and messy" going up and down the page);
     - and nothing else, ever: a piece is told once and never watched again, and nothing is undone on the way back up.
     The observers' root reaches far above the screen (100,000 px): a piece is reported the moment it comes on at the
     foot OR goes above the screen by any road, so nothing is ever left waiting above the reader. Not with
     Reduce Motion (no html.glide), with no script, or where live.js has not started (html.tap-safe): every piece stands. */
  function reveals() {
    if (!tap || !glide || reduced || !('IntersectionObserver' in W) || H.classList.contains('tap-safe')) return;
    const els = $$('[data-rv]'); if (!els.length) return;
    /* A piece that waits lowered (a line 22px, a small one 16px, a phone 56px: site.css 15f) is seen by the observer
       where it waits, so the foot of the screen is let down by as much for it: it arrives the moment its own place
       comes on the screen, never a moment late with its first line already showing as a gap. */
    const by = (el) => (el.dataset.rv === 'phone' ? 56 : el.dataset.rv === 'up' ? ('rvS' in el.dataset ? 16 : 22) : 0);
    const ios = {};
    els.forEach((el) => {
      const m = by(el);
      const io = ios[m] || (ios[m] = new IntersectionObserver((ents) => ents.forEach((e) => {
        if (!e.isIntersecting) return;
        const t = e.target; ios[m].unobserve(t);
        t.classList.add(e.boundingClientRect.top - m < 0 ? 'rv-done' : 'rv-in');
      }), { rootMargin: `100000px 0px ${m}px 0px`, threshold: 0 }));
      io.observe(el);
    });
  }

  /* ───────── a living thing, only while it can be seen (12 December) ─────────
     A piece marked data-ambient (the light passing over the story's cast gold, index.css) is .is-lit while it is within
     half a screen of the screen, and its picture is asked for then; while it is on the screen a light passes over it
     a moment after it comes on and then every seven seconds: a class (.pa, then .pb, then .pa …) starts one pass of
     under two seconds, so between passes nothing at all is running, and nothing runs once it has gone (or the page is
     put away). With Reduce Motion it is the still. */
  function ambient() {
    const els = $$('[data-ambient]'); if (!els.length || !('IntersectionObserver' in W)) return;
    const live = glide && !reduced;
    els.forEach((el) => {
      let every = 0, first = 0, b = false;
      const pass = () => { if (D.hidden) return; b = !b; el.classList.toggle('pa', !b); el.classList.toggle('pb', b); };
      el._seen = (on) => { clearInterval(every); clearTimeout(first); if (on && live) { first = setTimeout(pass, 900); every = setInterval(pass, 7000); } };
    });
    const near = new IntersectionObserver((ents) => ents.forEach((e) => e.target.classList.toggle('is-lit', e.isIntersecting)), { rootMargin: '50% 0px 50% 0px' });
    const seen = new IntersectionObserver((ents) => ents.forEach((e) => e.target._seen(e.isIntersecting)), { rootMargin: '0px' });
    els.forEach((el) => { near.observe(el); seen.observe(el); });
  }

  /* ───────── Features' index on a phone or a tablet: the chapter the page is in ─────────
     On the desk the gold line under a chapter's name is drawn by that chapter's own timeline as it crosses the line under
     the index (features.css). On a touch screen it is the same line, set here (.is-here) as the chapter crosses that
     line and drawn by its own transition: a mark that comes and goes, never one the scroll holds half drawn. */
  function here() {
    if (!tap || !('IntersectionObserver' in W)) return;
    const links = $$('.fx-idx a[href^="#"]'); if (!links.length) return;
    const chOf = (a) => D.getElementById(a.getAttribute('href').slice(1));
    const on = new Set(); let io = null;
    const arm = () => {
      if (io) io.disconnect(); on.clear();
      const hdr = $('.hdr'), line = Math.round((hdr ? hdr.offsetHeight : 60) + 52);
      io = new IntersectionObserver((ents) => {
        ents.forEach((e) => { if (e.isIntersecting) on.add(e.target); else on.delete(e.target); });
        links.forEach((a) => a.classList.toggle('is-here', on.has(chOf(a))));
      }, { rootMargin: `-${line}px 0px -${Math.max(0, W.innerHeight - line - 1)}px 0px` });
      links.forEach((a) => { const ch = chOf(a); if (ch) io.observe(ch); });
    };
    arm();
    let t = 0; W.addEventListener('resize', () => { clearTimeout(t); t = setTimeout(arm, 250); }, { passive: true });
  }

  function start() {
    if (started) return;
    try { arrivals(); reveals(); } catch (e) { H.classList.add('tap-safe'); console.error(e); }
    try { keys(); anchors(); menu(); films(); beats(); settle(); warm(); clocks(); here(); ambient(); } catch (e) { console.error(e); }
    started = true;
    queue.splice(0).forEach((fn) => { try { fn(Site); } catch (e) { console.error(e); } });
    H.classList.add('site-ready');
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else start();
})();
