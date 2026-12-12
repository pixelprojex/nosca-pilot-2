#!/usr/bin/env node
/* Nosca's website: the build. Plain Node, no dependencies.
   src/pages/*.html + src/partials/* + site.config.json  ->  dist/
   Every URL it writes is relative, so dist/ works at a domain root or under a folder.
   Usage: node build.mjs            (build once, with the kit page)
          node build.mjs --out <dir> [--kit]   (a release build; --kit keeps the kit page)
          node build.mjs --watch    (rebuild when src/ changes)                          */
import fs from 'node:fs';
import path from 'node:path';
import url from 'node:url';

const ROOT = path.dirname(url.fileURLToPath(import.meta.url));
const SRC = path.join(ROOT, 'src');
/* --out <dir>: where to write (default website/dist). --release, or any --out, leaves the kit page out:
   pages, styles and scripts whose name starts with an underscore are for working on the site, not for visitors. */
const outAt = process.argv.indexOf('--out');
const DIST = outAt > -1 && process.argv[outAt + 1] ? path.resolve(process.cwd(), process.argv[outAt + 1]) : path.join(ROOT, 'dist');
const RELEASE = (outAt > -1 || process.argv.includes('--release')) && !process.argv.includes('--kit');   /* --kit keeps the kit page with --out */
const shown = (n) => !(RELEASE && n.startsWith('_'));
const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => fs.existsSync(p);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------- the geometry the pages share ---------- */
const RING_L = 'M18.651 19.734 A 8.6 8.6 0 1 1 21.108 17.341';
const RING_R = 'M21.349 5.266 A 8.6 8.6 0 1 1 18.892 7.659';
const CIRC = 'M8.6 0 A 8.6 8.6 0 1 1 -8.6 0 A 8.6 8.6 0 1 1 8.6 0'; /* a whole ring from its east point, clockwise */

/* The card's pinstripe wedge (top right), in the card's own millimetres: the boundary runs from
   (39.85, 0) on the top edge to (84, 30.52) on the right edge; the stripes cross it at 45 degrees,
   4.24 mm apart along the top edge. Each stripe is its own path so it can be drawn in line by line. */
function wedge(cls, flip) {
  const W = 44.15, H = 30.52, m = H / W, step = 4.24;
  const f = (n) => +n.toFixed(2);
  let i = 0, out = '';
  for (let c = 2.9; c < W + H - 0.6; c += step) {
    const px = c / (1 + m), py = m * px;
    const ex = c <= W ? c : W, ey = c <= W ? 0 : c - W;
    out += `<path class="pins__s" style="--i:${i++}" pathLength="1" d="M${f(px)} ${f(py)}L${f(ex)} ${f(ey)}"/>`;
  }
  /* the bottom-left wedge is the top-right one turned half a turn, inside the drawing, so CSS transforms stay free */
  return `<svg class="pins__w ${cls}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true" focusable="false">` +
    `<g${flip ? ` transform="rotate(180 ${W / 2} ${H / 2})"` : ''}><path class="pins__edge" pathLength="1" d="M0 0L${W} ${H}"/>${out}</g></svg>`;
}

/* THE DEEP GREEN CARD'S STRIPES, as the first print file drew them (src/pages/Install.jsx, BAND): the lines
   x + y = c, 3.6 mm apart (c steps 3.6 * sqrt 2 from 0.909), across the top 15 mm and the foot 15 mm of the 84 x 55
   card, a clear band through the middle where the mark and NOSCA stand, and no gold edge. */
const CARD_W = 84, CARD_H = 55, PITCH = 3.6 * Math.SQRT2, PHASE = 0.909, BAND_TOP = 15, BAND_FOOT = 40;
const f2 = (n) => +n.toFixed(2);
function cardBand() {
  const top = [], foot = [];
  for (let c = PHASE; c < CARD_W + CARD_H; c += PITCH) {
    const ts = Math.min(BAND_TOP, c), te = Math.max(0, c - CARD_W);
    if (ts > te) top.push(`M${f2(c - ts)} ${f2(ts)}L${f2(c - te)} ${f2(te)}`);
    const fs = Math.max(BAND_FOOT, c - CARD_W), fe = Math.min(CARD_H, c);
    if (fe > fs) foot.push(`M${f2(c - fs)} ${f2(fs)}L${f2(c - fe)} ${f2(fe)}`);
  }
  return [...top, ...foot];
}
/* the same stripes as a band along a section's edge: a strip 15 units tall and 400 wide, sliced to the strip's
   height so the stripes keep the card's angle and spacing at any width; each stripe drawn outward from the band */
function edgeBand(where) {
  const W = 400, H = 15, out = [];
  for (let c = PHASE; c < W + H; c += PITCH) {
    const a = Math.min(H, c), b = Math.max(0, c - W);
    if (a <= b) continue;
    /* top: from the band's inner edge (y = 15) up; foot: from its inner edge (y = 0) down */
    out.push(where === 'top' ? `M${f2(c - a)} ${f2(a)}L${f2(c - b)} ${f2(b)}` : `M${f2(c - a)} ${f2(H - a)}L${f2(c - b)} ${f2(H - b)}`);
  }
  /* the strip is a window (.band__top / .band__foot) with the stripes laid inside it (.band__lay): on arrival the window
     slides across while the stripes inside it hold still, so the gold is laid from one side by two transforms on the
     compositor (eighty-odd stroke draws were a style and a paint every frame) */
  /* .band__win, the window that moves; .band__lay, the stripes that move against it; .band__drift, their slow drift
     along the band (an HTML box, so the compositor carries it: a transform on the <svg> itself is painted) */
  return `<span class="band__${where}"><span class="band__win"><span class="band__lay"><span class="band__drift"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">` +
    out.map((d) => `<path d="${d}"/>`).join('') + '</svg></span></span></span></span>';
}

/* an image sequence's manifest (assets/seq/<name>/manifest.json, written by the capture tools) */
const frameName = (m, i) => m.pattern.replace(/%0(\d)d/, (_, n) => String(i).padStart(+n, '0'));
function seqOf(name) {
  const f = path.join(ROOT, 'assets', 'seq', name, 'manifest.json');
  if (!exists(f)) throw new Error(`no image sequence called "${name}" (assets/seq/${name}/manifest.json)`);
  return JSON.parse(read(f));
}
/* a photograph's entry in assets/photo/MANIFEST.json (the imagery engineer's file), found by name, id or file */
function photoOf(name, kind) {
  const f = path.join(ROOT, 'assets', 'photo', 'MANIFEST.json');
  if (!exists(f)) return null;
  const raw = JSON.parse(read(f)); const list = kind === 'loop' ? (raw.loops || []) : Array.isArray(raw) ? raw : (raw.photos || raw.images || raw.items || Object.entries(raw).map(([k, v]) => ({ name: k, ...v })));
  const base = (s) => String(s || '').replace(/^.*\//, '').replace(/\.[a-z0-9]+$/i, '').replace(/-(\d{3,4})w?$/, '');
  return list.find((e) => e && (e.name === name || e.id === name || e.slug === name || e.file === name || base(e.file || e.src) === name)) || null;
}

/* A FILMSTRIP'S KEYFRAMES (site.css 15c). Frame k of n stands from k/n of the range until just short of (k+1)/n, and
   the move to the next frame takes a ten-thousandth of the range: an ordinary keyframe animation of a transform that
   reads as a step, with no steps() easing anywhere (so it stays on whichever fast path a browser has). The picture is
   a grid of cols by rows frames; the translate is in percentages of the picture itself. */
function stepFrames(name, cols, rows, n) {
  const f = (x) => +x.toFixed(4); let out = '';
  for (let k = 0; k < n; k++) {
    const x = -(k % cols) / cols * 100, y = -Math.floor(k / cols) / rows * 100;
    out += `${f(k / n * 100)}%,${k === n - 1 ? 100 : f((k + 1) / n * 100 - 0.01)}%{transform:translate3d(${f(x)}%,${f(y)}%,0)}`;
  }
  return `@keyframes ${name}{${out}}`;
}
/* what the includes of a page ask to have written into its head (keyframes made from a manifest) */
let HEAD_CSS = [];
/* THE APP'S SCREENS' PLACEHOLDERS (assets/lqip.json, written by tools/photos.py): a few hundred bytes of blurred WebP
   for each still a phone can hold. The build paints it under the still (--lqip on the picture itself, and under a
   film's first frame), so a phone whose picture has not arrived shows the screen out of focus, never a white screen
   in a black case (5 December: a visitor who flings straight to a scene arrives before its pictures do). */
const LQIP = exists(path.join(ROOT, 'assets', 'lqip.json')) ? JSON.parse(read(path.join(ROOT, 'assets', 'lqip.json'))) : {};
const lqipOf = (file) => (/^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(LQIP[file] || '') ? LQIP[file] : '');

const GEN = {
  /* <!-- @include seq name="log" alt="…" poster="0|last|N" class="…" attrs="…" --> frames of the real app, scrubbed by the scroll (Site.sequence) */
  seq: (a) => {
    const m = seqOf(a.name);
    const at = a.poster === 'last' ? m.frames - 1 : +a.poster || 0;
    return `<div class="seq${a.class ? ' ' + a.class : ''}" style="--ar:${m.w}/${m.h}" data-sequence="assets/seq/${m.name}/" data-frames="${m.frames}" data-pattern="${m.pattern}" data-w="${m.w}" data-h="${m.h}"${a.attrs ? ' ' + a.attrs : ''}>` +
      `<img src="assets/seq/${m.name}/${frameName(m, at)}" width="${m.w}" height="${m.h}" alt="${esc(a.alt || '')}" decoding="async"${a.eager ? ' fetchpriority="high"' : ' loading="lazy"'}></div>`;
  },
  /* <!-- @include photo name="fairway-dawn" class="photo--tall" attrs="data-settle" sizes="(min-width:900px) 50vw, 100vw" alt="…" credit="1" eager="1" -->
     Reads width, height, alt, the sizes on disk and the credit from assets/photo/MANIFEST.json. */
  photo: (a) => {
    const e = photoOf(a.name) || {};
    const dir = 'assets/photo/';
    const file = (f) => (/^assets\//.test(f) ? f : dir + String(f).replace(/^.*photo\//, ''));
    const vars = (e.variants || e.sizes || e.srcset || e.files || []).filter((v) => v && (v.file || v.src) && (v.w || v.width));
    const big = vars.slice().sort((x, y) => (y.w || y.width) - (x.w || x.width))[0];
    const src = a.src || (e.file || e.src ? file(e.file || e.src) : big ? file(big.file || big.src) : '');
    if (!src) throw new Error(`no photograph called "${a.name}" in assets/photo/MANIFEST.json (and no src given)`);
    const w = a.w || e.w || e.width || (big && (big.w || big.width)), h = a.h || e.h || e.height || (big && (big.h || big.height));
    const srcset = vars.length > 1 ? ` srcset="${vars.map((v) => `${file(v.file || v.src)} ${v.w || v.width}w`).join(', ')}" sizes="${esc(a.sizes || '100vw')}"` : '';
    const alt = a.alt !== undefined ? a.alt : (e.alt || '');
    const focus = a.focus || e.focus || e.position;
    const credit = a.credit && (e.credit || e.by || e.author) ? `<p class="photo__credit">${esc(typeof (e.credit || e.by || e.author) === 'string' ? (e.credit || e.by || e.author) : '')}</p>` : '';
    const tone = /^#[0-9a-f]{3,8}$/i.test(e.dominant || e.tone || '') ? (e.dominant || e.tone) : '';
    const lqip = /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(e.lqip || '') ? e.lqip : '';
    const avif = vars.filter((v) => v.avif);
    const img = `<img src="${src}"${srcset}${w ? ` width="${w}"` : ''}${h ? ` height="${h}"` : ''} alt="${esc(alt)}" decoding="async"${a.eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;
    const pic = avif.length ? `<picture><source type="image/avif" srcset="${avif.map((v) => `${file(v.avif)} ${v.w || v.width}w`).join(', ')}" sizes="${esc(a.sizes || '100vw')}">${img}</picture>` : img;
    const fig = `<figure class="photo${a.class ? ' ' + a.class : ''}" style="${w && h ? `--ar:${w}/${h};` : ''}${focus ? `--focus:${esc(focus)};` : ''}${tone ? `--tone:${tone};` : ''}${lqip ? `--lqip:url(${lqip});` : ''}"${a.attrs ? ' ' + a.attrs : ''}>` +
      pic + `</figure>`;
    return credit ? `<div class="photo-wrap">${fig}${credit}</div>` : fig;
  },
  /* <!-- @include loop name="loop-golf-green-1" class="…" attrs="…" alt="…" scrub="1" credit="1" -->
     A clip from assets/photo/MANIFEST.json's loops: muted, inline, its poster the still. It plays only while it is on
     screen (data-video); with scrub="1" it never plays and the scroll is its play head (data-scrub-video). */
  loop: (a) => {
    const e = photoOf(a.name, 'loop') || photoOf('loop-' + a.name, 'loop');
    if (!e) throw new Error(`no loop called "${a.name}" in assets/photo/MANIFEST.json`);
    const dir = 'assets/photo/', w = e.width, h = e.height, alt = a.alt !== undefined ? a.alt : (e.alt || '');
    const tone = /^#[0-9a-f]{3,8}$/i.test(e.dominant || '') ? e.dominant : '';
    const credit = a.credit && typeof e.credit === 'string' ? `<p class="photo__credit">${esc(e.credit)}</p>` : '';
    const focus = a.focus || e.focus;
    const lqip = /^data:image\/webp;base64,[A-Za-z0-9+/=]+$/.test(e.lqip || '') ? e.lqip : '';
    /* a portrait cut beside it (<file>-portrait.mp4) plays on a portrait screen, where cropping the landscape one enlarged it */
    const portrait = exists(path.join(ROOT, dir, e.file.replace(/\.mp4$/, '-portrait.mp4'))) ? e.file.replace(/\.mp4$/, '-portrait.mp4') : '';
    /* and its own first frame as the poster on a portrait screen, set before the first paint, so nothing shifts when it starts */
    const portraitPoster = portrait && exists(path.join(ROOT, dir, portrait.replace(/\.mp4$/, '-poster.webp'))) ? portrait.replace(/\.mp4$/, '-poster.webp') : '';
    /* THE STILL UNDER A FILM is a picture of its own (<picture>, the portrait cut's first frame on a portrait screen):
       it stands from the first paint, the browser's own preloader finds it, and its address is read against the page.
       It was a url() handed to site.css in a custom property, which the browser read against css/ and never found, so
       until a film started only its blurred placeholder stood there (5 December).
       THE FILM ITSELF CARRIES NO POSTER: it is not painted until it plays (site.css), so a poster on it was never seen,
       and the browser fetched every one of them as it read the page: the wide still on an upright phone beside the
       upright one, and the stills of films seven screens down, all in the opening's first second. (Under Reduce Motion a
       film that is given the browser's controls is painted, and live.js hands it the still's own address then.) */
    const still = `<picture class="vid__still">${portraitPoster ? `<source media="(orientation: portrait)" srcset="${dir}${portraitPoster}">` : ''}` +
      `<img src="${dir}${e.poster.file}" width="${w}" height="${h}" alt="" decoding="async"${a.first ? ' fetchpriority="high"' : ' loading="lazy"'}></picture>`;
    const fig = `<figure class="vid${a.class ? ' ' + a.class : ''}" style="--ar:${w}/${h};${focus ? `--focus:${esc(focus)};` : ''}${tone ? `--tone:${tone};` : ''}${lqip ? `--lqip:url(${lqip});` : ''}"${a.attrs ? ' ' + a.attrs : ''}>` +
      /* .vid__in carries the loop's drift with the scroll: a transform on the <video> itself is painted on every frame */
      `<span class="vid__in">${still}<video ${a.scrub ? 'data-scrub-video' : 'data-video'}${a.bg ? ' data-bg' : ''} muted playsinline${a.scrub ? '' : ' loop'}${a.first ? ' autoplay' : ''} disablepictureinpicture disableremoteplayback preload="${a.first ? 'auto' : 'none'}" width="${w}" height="${h}"${a.scrub ? ` poster="${dir}${e.poster.file}"` : ''}${portrait ? '' : ` src="${dir}${e.file}"`}${alt ? ` aria-label="${esc(alt)}"` : ' aria-hidden="true"'}>${portrait ? `<source media="(orientation: portrait)" src="${dir}${portrait}" type="video/mp4"><source src="${dir}${e.file}" type="video/mp4">` : ''}</video></span></figure>`;
    return credit ? `<div class="photo-wrap">${fig}${credit}</div>` : fig;
  },
  /* <!-- @include rings --> THE RINGS THAT LINK (the opening): the two cast-gold rings, each a filmstrip of its turn
     over its own first frame, the filmstrip of the two meeting and pouring into one, and the finished piece. Every
     number is tools/rings.py's (assets/rings/manifest.json): the grids, the stage's box, where each ring stands in it.
     The strips are lazy, so a page at rest (where .lk is not shown) never fetches them; where they are shown they are
     the first screen's own picture, so they are asked for ahead of everything below it (fetchpriority). */
  rings: () => {
    const m = JSON.parse(read(path.join(ROOT, 'assets', 'rings', 'manifest.json')));
    const d = 'assets/rings/', [uw, uh] = m.units, t = m.half * 2;
    const pc = (x) => +(x * 100).toFixed(3) + '%';
    HEAD_CSS.push(stepFrames('lk-turn', m.cols, m.rows, m.frames), stepFrames('lk-pour', m.pair_cols, m.pair_rows, m.pair_frames));
    const ring = (side, c) => `<span class="lk__ring lk__ring--${side} sd" style="left:${pc((c[0] - m.box[0] - m.half) / uw)};top:${pc((c[1] - m.box[1] - m.half) / uh)}"><b class="lk__who sd">${side === 'l' ? 'Coach' : 'Player'}</b><span class="lk__body sd">` +
      `<img class="lk__first sd" src="${d}ring-${side}-0.webp" width="${m.first}" height="${m.first}" alt="" decoding="async" fetchpriority="high">` +
      `<span class="strip lk__turn" style="--cols:${m.cols};--rows:${m.rows}"><picture><source media="(min-width:900px)" srcset="${d}ring-${side}.webp" width="${m.cols * m.tile}" height="${m.rows * m.tile}">` +
      `<img class="sd" data-strip src="${d}ring-${side}-s.webp" width="${m.cols * m.tile_s}" height="${m.rows * m.tile_s}" alt="" decoding="async" loading="lazy" fetchpriority="high"></picture></span></span></span>`;
    return `<span class="lk sd" aria-hidden="true" style="--lk-ar:${uw}/${uh};--lk-ring:${pc(t / uw)};--lk-apart:${pc(m.apart / t)};--lk-one:${(1 / m.frames).toFixed(5)}"><span class="lk__in sd">` +
      ring('l', m.left) + ring('r', m.right) +
      `<span class="strip lk__pour sd" style="--cols:${m.pair_cols};--rows:${m.pair_rows}"><picture class="sd"><source media="(min-width:900px)" srcset="${d}pair.webp" width="${m.pair_cols * m.pair_tile[0]}" height="${m.pair_rows * m.pair_tile[1]}">` +
      `<img class="sd" data-strip src="${d}pair-s.webp" width="${m.pair_cols * m.pair_tile_s[0]}" height="${m.pair_rows * m.pair_tile_s[1]}" alt="" decoding="async" loading="lazy" fetchpriority="high"></picture></span>` +
      `<img class="lk__mark sd" data-strip src="${d}mark.webp" width="${m.mark[0]}" height="${m.mark[1]}" alt="" decoding="async" loading="lazy" fetchpriority="high"></span></span>`;
  },
  /* <!-- @include film name="open" class="…" --> THE OPENING'S FILM (6 December): a real film, played by the visitor's
     own decoder when they first swipe down (js/index.js), the portrait cut on a portrait screen. Under it the still of
     its first frame (the first paint, and the page at rest); over it, once it has played, the still of its last frame
     (asked for only by the script). The film is asked for by the script alone (preload="none" here), so a page that
     will never play it (Reduce Motion, Save-Data, no script) never fetches it. Sizes from assets/film/video.json
     (tools/film/open-video.py). */
  film: (a) => {
    const m = JSON.parse(read(path.join(ROOT, 'assets', 'film', 'video.json')));
    const l = m.l, p = m.p, d = `assets/film/${a.name}`;
    if (!l || !p) throw new Error(`no film called "${a.name}" in assets/film/video.json`);
    /* still="low": the first frame is not the first screen's picture (10 December: the opening's green stage stands over
       it until the film plays), so it is asked for after what the stage shows. end="0": no still of the last frame
       (the stage itself is the film's ending). */
    return `<div class="fs${a.class ? ' ' + a.class : ''}">` +
      `<picture class="fs__still"><source media="(orientation: portrait)" srcset="${d}-p.webp" width="${p.w}" height="${p.h}">` +
      `<img src="${d}-l.webp" width="${l.w}" height="${l.h}" alt="" decoding="async" fetchpriority="${a.still === 'low' ? 'low' : 'high'}"></picture>` +
      `<video class="fs__vid" data-film-video muted playsinline preload="none" disablepictureinpicture disableremoteplayback aria-hidden="true" width="${l.w}" height="${l.h}">` +
      `<source media="(orientation: portrait)" src="${d}-p.mp4" type="video/mp4"><source src="${d}-l.mp4" type="video/mp4"></video>` +
      (a.end === '0' ? '' : `<picture class="fs__end" aria-hidden="true"><source media="(orientation: portrait)" data-srcset="${d}-p-end.webp" width="${p.w}" height="${p.h}">` +
      `<img data-src="${d}-l-end.webp" width="${l.w}" height="${l.h}" alt="" decoding="async"></picture>`) + `</div>`;
  },
  /* <!-- @include mark class="…" --> the woven mark, two paths that can be drawn */
  mark: (a) => {
    const st = '';
    /* cast="1": the cast-gold piece, a picture (assets/mark-cast.webp, from scripts/cast-mark.py), wherever the mark
       stands as the logo: the header and the seals. The drawn mark stays for the printed card and the pages' own drawings. */
    if (a.cast) return `<img class="mark mark--cast${a.class ? ' ' + a.class : ''}" src="assets/mark-cast.webp" width="240" height="150" alt="${a.label ? esc(a.label) : ''}"${a.label ? '' : ' aria-hidden="true"'} decoding="async"${a.attrs ? ' ' + a.attrs : ''}>`;
    return `<svg class="mark${a.foil ? ' mark--gold' : ''}${a.class ? ' ' + a.class : ''}" viewBox="0 0 40 25"${a.label ? ` role="img" aria-label="${esc(a.label)}"` : ' aria-hidden="true"'} focusable="false"${a.attrs ? ' ' + a.attrs : ''}>` +
      `<path class="mark__l" pathLength="1"${st} d="${RING_L}"/><path class="mark__r" pathLength="1"${st} d="${RING_R}"/></svg>`;
  },
  /* <!-- @include weave class="…" --> two whole rings that travel and weave (Site.weave) */
  weave: (a) => {
    const st = '';
    return `<svg class="weave${a.foil ? ' weave--gold' : ''}${a.class ? ' ' + a.class : ''}" viewBox="0 0 40 25"${a.label ? ` role="img" aria-label="${esc(a.label)}"` : ' aria-hidden="true"'} focusable="false"${a.attrs ? ' ' + a.attrs : ''}>` +
      `<g class="weave__l" transform="translate(14 12.5)"><path${st} d="${CIRC}" stroke-dasharray="50.583 3.452" stroke-dashoffset="45.441"/></g>` +
      `<g class="weave__r" transform="translate(26 12.5)"><path${st} d="${CIRC}" stroke-dasharray="50.583 3.452" stroke-dashoffset="18.423"/></g></svg>`;
  },
  /* <!-- @include band edge="both|top|foot" class="…" --> the deep green card's stripes along a section's top and foot */
  band: (a) => {
    const e = a.edge || 'both';
    return `<div class="band band--${e}${a.class ? ' ' + a.class : ''}" aria-hidden="true" data-stripes${a.attrs ? ' ' + a.attrs : ''}>` +
      (e !== 'foot' ? edgeBand('top') : '') + (e !== 'top' ? edgeBand('foot') : '') + '</div>';
  },
  /* <!-- @include bcard world="green|olive" class="…" attrs="…" --> the business card as an object, both faces.
     The deep green's front is the first print file's (the band); the olive's is the two corner wedges. */
  bcard: (a) => {
    const world = a.world === 'olive' ? 'olive' : 'green';
    const ring = `<path d="${RING_L}"/><path d="${RING_R}"/>`;
    const front = world === 'green'
      ? `<div class="bcard__face bcard__front bcard__front--band" role="img" aria-label="The front of the deep green Nosca card: gold pinstripes across its top and foot, the two woven rings and NOSCA in gold">` +
        `<svg class="bcard__art" viewBox="0 0 ${CARD_W} ${CARD_H}" aria-hidden="true" focusable="false"><rect width="${CARD_W}" height="${CARD_H}" class="bcard__ground"/>` +
        `<g class="bcard__band">${cardBand().map((d) => `<path pathLength="1" d="${d}"/>`).join('')}</g>` +
        `<g class="bcard__rings" transform="translate(31 17.5) scale(0.55)">${ring}</g>` +
        `<text class="bcard__nosca" x="${f2(CARD_W / 2 + 0.42 * 3.53 / 2)}" y="36.72" text-anchor="middle">NOSCA</text></svg><i class="sheen" aria-hidden="true"></i></div>`
      : `<div class="bcard__face bcard__front" role="img" aria-label="The front of the olive Nosca card: gold pinstripes in two corners, the two woven rings and NOSCA in gold">` +
        `<div class="pins" aria-hidden="true">${wedge('pins__tr')}${wedge('pins__bl', true)}</div>` +
        `<div class="bcard__lock" aria-hidden="true">${GEN.mark({ class: 'bcard__mark', foil: 'd' })}<span class="wordmark bcard__word">NOSCA</span></div><i class="sheen" aria-hidden="true"></i></div>`;
    const back = render(read(path.join(SRC, 'partials', 'cardback.html')), {});
    return `<div class="bcard${a.class ? ' ' + a.class : ''}" data-world="${world}"${a.attrs ? ' ' + a.attrs : ''}><div class="bcard__flip">${front}${back}</div></div>`;
  },
  /* <!-- @include pins class="…" --> the two opposing wedges of gold pinstripes */
  pins: (a) => `<div class="pins${a.class ? ' ' + a.class : ''}" aria-hidden="true"${a.attrs ? ' ' + a.attrs : ''}>${wedge('pins__tr')}${wedge('pins__bl', true)}</div>`,
  /* <!-- @include phone screens="coach-today-golf,coach-plus-golf" alts="…|…" mode="fade" class="…" eager="1" --> */
  phone: (a) => {
    const names = String(a.screens || a.src || '').split(',').map((s) => s.trim()).filter(Boolean);
    const alts = String(a.alts || a.alt || '').split('|');
    const seq = a.seq ? seqOf(a.seq) : null;
    const lead = seq ? `<div class="screen seq is-on" data-sequence="assets/seq/${seq.name}/" data-frames="${seq.frames}" data-pattern="${seq.pattern}" data-w="${seq.w}" data-h="${seq.h}"${a.seqattrs ? ' ' + a.seqattrs : ''}>` +
      `<img src="assets/seq/${seq.name}/${frameName(seq, a.poster === 'last' ? seq.frames - 1 : +a.poster || 0)}" width="${seq.w}" height="${seq.h}" alt="${esc(a.seqalt || alts[0] || '')}" decoding="async"${a.eager ? ' fetchpriority="high"' : ' loading="lazy"'}></div>` : '';
    /* A PHONE'S FILM: its first frame is a picture of its own under it (a still like any other: lazy, on its blurred
       placeholder), and the film over it is asked for only as the page nears it (preload="none"; live.js). It was
       preload="metadata" with the first frame as the screen's background and as the film's poster, and a browser on a
       good line took four films (three of them whole) and their four stills while the opening was loading. */
    const film = a.film && exists(path.join(ROOT, 'assets', a.film + '.mp4')) ?
      `<img class="screen is-on" src="assets/${a.film}-poster.webp" width="780" height="1688" alt="" aria-hidden="true" decoding="async" loading="lazy"${lqipOf(a.film + '-poster.webp') ? ` style="--lqip:url(${lqipOf(a.film + '-poster.webp')})"` : ''}>` +
      `<video class="screen is-on" data-video muted playsinline loop preload="none" width="600" height="1298" src="assets/${a.film}.mp4"${a.alt ? ` aria-label="${esc(a.alt)}"` : ' aria-hidden="true"'}></video>` : '';
    if (film) return `<div class="phone${a.class ? ' ' + a.class : ''}"${a.attrs ? ' ' + a.attrs : ''} data-phone><div class="phone__lift">` +
      `<div class="phone__body"><div class="phone__screen" style="background:#0B0F10">${film}</div>` +
      STATUS_BAR + `<i class="phone__island" aria-hidden="true"></i></div><i class="phone__floor" aria-hidden="true"></i></div></div>`;
    /* sizes="…" (and small="480|600", 480 if not said): the width this phone's screen is drawn at. A phone drawn small
       (the three that fan, Features' further functions, the six sports' two) then offers its screens at that width
       beside the 780 (assets/<name>-<small>.webp, tools/screens-small.py), and the browser takes the small one wherever
       it covers the screen's own pixels: on an iPhone the fan's 118 px screen took the 780 for 354 pixels. The pages
       say 780px from 600 wide up, so a desk and a tablet keep the 780 they always drew (at one or two pixels a point
       the 780 drawn small is a touch crisper than a small copy; at an iPhone's three the two cannot be told apart). */
    const small = a.small === '600' ? 600 : 480;
    const set = (n) => (a.sizes && exists(path.join(ROOT, 'assets', `${n}-${small}.webp`)) ? ` srcset="assets/${n}-${small}.webp ${small}w, assets/${n}.webp 780w" sizes="${esc(a.sizes)}"` : '');
    const imgs = lead + names.map((n, i) => `<img class="screen${i === 0 && !seq ? ' is-on' : ''}" src="assets/${n}.webp"${set(n)} width="780" height="1688" alt="${esc(seq ? '' : alts[i] || '')}"${(i > 0 || seq) && !(alts[i] && !seq) ? ' aria-hidden="true"' : ''} decoding="async"${a.eager && i === 0 ? ' fetchpriority="high"' : ' loading="lazy"'}${lqipOf(n + '.webp') ? ` style="--lqip:url(${lqipOf(n + '.webp')})"` : ''}>`).join('');
    /* .phone__lift: the phone and its shadow, which rise a little as they pass (site.css 15b) */
    /* roll="1": the screens stand in one column (.phone__roll) that a pinned scene rolls a screen at a time, one layer
       for the whole phone; at rest the first screen shows, as in any phone */
    const inner = a.roll ? `<div class="phone__roll" style="--screens:${names.length}">${imgs}</div>` : imgs;
    return `<div class="phone${a.class ? ' ' + a.class : ''}"${a.attrs ? ' ' + a.attrs : ''}${a.settle ? ` data-phone="${esc(a.settle)}"` : ' data-phone'}><div class="phone__lift">` +
      `<div class="phone__body"><div class="phone__screen"${names.length + (seq ? 1 : 0) > 1 || a.mode ? ` data-screens="${esc(a.mode || 'fade')}"` : ''}${a.autoplay ? ` data-autoplay="${esc(a.autoplay)}"` : ''}>${inner}</div>` +
      STATUS_BAR + `<i class="phone__island" aria-hidden="true"></i><i class="phone__sheen" aria-hidden="true"><b></b></i></div><i class="phone__floor" aria-hidden="true"></i></div></div>`;
  }
};

/* THE PHONE'S STATUS BAR, as an iPhone draws it: the time in the left ear, the signal, the Wi-Fi and the battery in
   the right, the island between them, in the screen's own ink over the blank bar the stills and the film carry above
   the app (tools/lib.cjs, BAR). HTML over the picture, never in it: live.js sets the visitor's own time in the
   iPhone's own form, and without a script it reads 9:41. */
const STATUS_BAR = '<span class="phone__bar" aria-hidden="true"><b class="phone__time" data-clock>9:41</b><span class="phone__sys">' +
  '<svg class="phone__sig" viewBox="0 0 17 11"><rect x="0" y="7" width="3" height="4" rx=".8"/><rect x="4.6" y="5" width="3" height="6" rx=".8"/><rect x="9.2" y="2.6" width="3" height="8.4" rx=".8"/><rect x="13.8" y="0" width="3" height="11" rx=".8"/></svg>' +
  '<svg class="phone__wifi" viewBox="0 0 15.4 11"><path d="M7.7 2.3c2.2 0 4.3.8 5.9 2.3l1.2-1.3A10.3 10.3 0 0 0 7.7.5 10.3 10.3 0 0 0 .6 3.3l1.2 1.3a8.5 8.5 0 0 1 5.9-2.3Zm0 3.4c1.3 0 2.5.5 3.5 1.3l1.2-1.3a6.8 6.8 0 0 0-9.4 0L4.2 7a5.1 5.1 0 0 1 3.5-1.3ZM7.7 11l2.4-2.5a3.5 3.5 0 0 0-4.8 0Z"/></svg>' +
  '<svg class="phone__batt" viewBox="0 0 25.5 12"><rect class="phone__batt-case" x=".5" y=".5" width="22" height="11" rx="3.4"/><rect x="2" y="2" width="16.4" height="8" rx="2"/><path class="phone__batt-cap" d="M24 4.1v3.8c.8-.3 1.4-1.1 1.4-1.9s-.6-1.6-1.4-1.9Z"/></svg>' +
  '</span></span>';

/* THE HIGHLIGHT, as Apple's pages light a statement: an element marked data-light (optionally data-light="16 52", the
   part of its view timeline, in cover percentages, over which its words light) has each word wrapped in
   <span class="w">, with the slice of that range in which it lights (--a, --b), each a step after the last and a
   little overlapping, so the words light one after another as the page scrolls through them (site.css 15b). Tags
   inside it (an <i lang="ga">) are kept; a word is whatever stands between spaces, &nbsp; included. */
function lightWords(html) {
  return html.replace(/<(p|h2|h3|blockquote)(\s[^>]*?\bdata-light(?:="([^"]*)")?[^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, range, inner) => {
    const [r0, r1] = (range || '16 52').split(/\s+/).map(Number);
    const parts = inner.split(/(<[^>]+>)/);
    const isWord = (t) => t && !/^\s+$/.test(t);
    const n = parts.filter((p) => !p.startsWith('<')).reduce((k, p) => k + p.split(/(\s+)/).filter(isWord).length, 0) || 1;
    const span = r1 - r0; let i = 0;
    const out = parts.map((p) => p.startsWith('<') ? p : p.split(/(\s+)/).map((t) => {
      if (!isWord(t)) return t;
      /* --k, the word's place in the statement (0 to 1): on a touch screen the words light on their own clock, one
         after another, once the statement has arrived (site.css 15e); the desk reads --a and --b alone */
      const a = r0 + span * i / n, b = Math.min(r1, a + span * 3 / n), k = n > 1 ? i / (n - 1) : 0; i++;
      return `<span class="w" style="--a:${a.toFixed(1)}%;--b:${b.toFixed(1)}%;--k:${+k.toFixed(3)}">${t}</span>`;
    }).join('')).join('');
    return `<${tag}${attrs}>${out}</${tag}>`;
  });
}

/* A HEADLINE WHOSE WORDS RISE (12 December): an element marked data-words has each word wrapped in a mask of its own
   (<span class="wd"><span style="--w:i;--a;--b">word</span></span>), so the words can rise out of their own line one
   after another: on a phone by their own clock as the headline arrives (live.js, reveals; site.css 15f), on a desk with
   the scroll (the headline's own view timeline, word i over [--a, --b] of its entry, all of them home by the time the
   headline is wholly on the screen). A word is whatever stands between spaces (an &nbsp; joins two into one); tags
   inside (an <i lang="ga">, a nowrap span) are kept round their words. */
function riseWords(html) {
  return html.replace(/<(h1|h2|h3|p)(\s[^>]*?\bdata-words\b[^>]*)>([\s\S]*?)<\/\1>/g, (all, tag, attrs, inner) => {
    const parts = inner.split(/(<[^>]+>)/);
    const isWord = (t) => t && !/^\s+$/.test(t);
    const n = parts.filter((p) => !p.startsWith('<')).reduce((k, p) => k + p.split(/(\s+)/).filter(isWord).length, 0) || 1;
    /* on a desk, word i rises over its own slice of the headline's entry: each starts a step after the one before and
       takes about half the entry, and the last is home at 96% */
    const step = n > 1 ? Math.min(12, 46 / (n - 1)) : 0, len = 96 - step * (n - 1);
    let i = 0;
    const out = parts.map((p) => p.startsWith('<') ? p : p.split(/(\s+)/).map((t) => {
      if (!isWord(t)) return t;
      const a = step * i; i++;
      return `<span class="wd"><span style="--w:${i - 1};--a:${a.toFixed(1)}%;--b:${(a + len).toFixed(1)}%">${t}</span></span>`;
    }).join('')).join('');
    return `<${tag}${attrs}>${out}</${tag}>`;
  });
}

/* ---------- the template language: includes, variables, conditions ---------- */
function attrsOf(str) {
  const out = {};
  String(str || '').replace(/([\w-]+)\s*=\s*"([^"]*)"/g, (_, k, v) => { out[k] = v; return ''; });
  return out;
}
function render(text, vars, depth = 0) {
  if (depth > 8) throw new Error('includes nested too deep');
  /* <!-- @if key --> … <!-- @else --> … <!-- @endif -->   (key may be !key; not nested) */
  text = text.replace(/<!--\s*@if\s+(!?)([\w.]+)\s*-->([\s\S]*?)<!--\s*@endif\s*-->/g, (_, not, key, body) => {
    const [yes, no = ''] = body.split(/<!--\s*@else\s*-->/);
    const v = vars[key];
    const on = !(v === undefined || v === null || v === '' || v === false || v === '0');
    return (not ? !on : on) ? yes : no;
  });
  /* <!-- @include name key="value" --> */
  text = text.replace(/<!--\s*@include\s+([\w-]+)([^>]*?)-->/g, (_, name, rest) => {
    const a = attrsOf(rest);
    if (GEN[name]) return GEN[name](a);
    const file = path.join(SRC, 'partials', name + '.html');
    if (!exists(file)) throw new Error(`no partial or generator called "${name}"`);
    return render(read(file), { ...vars, ...a }, depth + 1);
  });
  /* {{key}}  {{key|fallback}}  {{cur:page}} */
  text = text.replace(/\{\{\s*cur:([\w-]+)\s*\}\}/g, (_, p) => (vars.page === p ? ' aria-current="page"' : ''));
  text = text.replace(/\{\{\s*([\w.]+)\s*(?:\|([^}]*))?\}\}/g, (_, key, fb) => {
    const v = vars[key];
    return v === undefined || v === null || v === '' ? (fb !== undefined ? fb : '') : String(v);
  });
  return text;
}
/* A page starts with one comment of "key: value" lines (title, description, world, header, theme). */
function frontMatter(src) {
  const m = src.match(/^\s*<!--([\s\S]*?)-->/);
  const meta = {};
  if (!m) return { meta, body: src };
  m[1].split('\n').forEach((line) => {
    const k = line.match(/^\s*([\w-]+)\s*:\s*(.*?)\s*$/);
    if (k) meta[k[1]] = k[2];
  });
  return { meta, body: src.slice(m[0].length) };
}

/* ---------- files ---------- */
function put(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const buf = Buffer.isBuffer(data) ? data : Buffer.from(data);
  if (exists(file) && fs.readFileSync(file).equals(buf)) return false;
  fs.writeFileSync(file, buf);
  return true;
}
function copyDir(from, to, keep = () => true) {
  if (!exists(from)) return 0;
  let n = 0;
  for (const e of fs.readdirSync(from, { withFileTypes: true })) {
    const a = path.join(from, e.name), b = path.join(to, e.name);
    if (e.isDirectory()) n += copyDir(a, b, keep);
    else if (keep(e.name)) { put(b, fs.readFileSync(a)); n++; }
  }
  return n;
}
const WORLD = { olive: '#123C30', green: '#123C30' };

function build() {
  const t0 = Date.now();
  const config = JSON.parse(read(path.join(ROOT, 'site.config.json')));
  copyDir(path.join(SRC, 'css'), path.join(DIST, 'css'), (n) => n.endsWith('.css') && shown(n));
  /* the pages run on live.js; the old engine (site.js on GSAP and SplitText, in vendor/) is the kit's alone, so a
     release, which leaves the kit out, ships neither */
  copyDir(path.join(SRC, 'js'), path.join(DIST, 'js'), (n) => n.endsWith('.js') && shown(n) && !(RELEASE && n === 'site.js'));
  if (!RELEASE) copyDir(path.join(ROOT, 'vendor'), path.join(DIST, 'vendor'), (n) => /\.(js|css)$/.test(n));
  copyDir(path.join(ROOT, 'fonts'), path.join(DIST, 'fonts'), (n) => /\.(woff2|txt)$/.test(n));
  copyDir(path.join(ROOT, 'assets'), path.join(DIST, 'assets'), (n) => !/\.(json|md|py|cjs)$/.test(n) && shown(n));

  const shell = read(path.join(SRC, 'partials', 'shell.html'));
  const pagesDir = path.join(SRC, 'pages');
  const built = [];
  for (const f of fs.readdirSync(pagesDir).filter((n) => n.endsWith('.html') && shown(n)).sort()) {
    const page = f.replace(/\.html$/, '');
    const { meta, body } = frontMatter(read(path.join(pagesDir, f)));
    const world = meta.world === 'green' ? 'green' : 'olive';
    const vars = {
      ...config,
      title: 'Nosca · The coaching app for lessons, video and bookings',
      description: 'Nosca brings lesson notes, video, drills and bookings into one app for coaches, players and parents, in golf, tennis, rowing, squash, padel and equestrian. In pilot in Ireland and open to all coaches from February 2027.',
      header: 'paper',
      ...meta,
      page, world,
      /* the home page's own parts are '#part' on it, 'index.html#part' from any other page */
      home: page === 'index' ? '' : 'index.html',
      theme: meta.theme || (/^(dark|world|green)$/.test(meta.header || '') ? WORLD[world] : meta.header === 'rest' ? '#F4F1E8' : '#F4F1E8'),
      worldColor: WORLD[world],
      pageCss: exists(path.join(SRC, 'css', page + '.css')) ? `<link rel="stylesheet" href="css/${page}.css">` : '',
      /* engine: gsap — the kit page alone, which still shows the old engine's film and vignette (html.old-engine scopes
         its waiting states, so no page of the site ever waits on a script to be seen) */
      engineClass: meta.engine === 'gsap' ? ' old-engine' : '',
      engine: meta.engine === 'gsap'
        ? ['vendor/gsap.min.js', 'vendor/SplitText.min.js', 'js/site.js'].map((u) => `<script defer src="${u}"></script>`).join('\n')
        : '<script defer src="js/live.js"></script>',
      pageJs: exists(path.join(SRC, 'js', page + '.js')) ? `<script defer src="js/${page}.js"></script>` : '',
      /* the opening's still, asked for before anything else: the portrait cut's own on a portrait screen (<name>-portrait-poster.webp) */
      preloadImage: (() => {
        const f = meta.preloadImage; if (!f || !exists(path.join(ROOT, f))) return '';
        /* preloadPortrait: the picture a portrait screen paints first instead (the opening film's upright cut) */
        const pf = meta.preloadPortrait || f.replace(/-poster\.webp$/, '-portrait-poster.webp');
        if (pf !== f && exists(path.join(ROOT, pf))) return `<link rel="preload" as="image" href="${esc(pf)}" media="(orientation: portrait)" fetchpriority="high">\n<link rel="preload" as="image" href="${esc(f)}" media="(orientation: landscape)" fetchpriority="high">`;
        return `<link rel="preload" as="image" href="${esc(f)}" fetchpriority="high">`;
      })(),
      /* preload: InstrumentSerif-Italic, … — a font the page's first screen sets large, fetched with the two the shell always preloads */
      preload: (meta.preload || '').split(',').map((n) => n.trim()).filter((n) => /^[\w-]+$/.test(n) && exists(path.join(ROOT, 'fonts', n + '.woff2')))
        .map((n) => `<link rel="preload" href="fonts/${n}.woff2" as="font" type="font/woff2" crossorigin>`).join('\n')
    };
    vars.title = esc(vars.title); vars.description = esc(vars.description);
    HEAD_CSS = [];
    let html = meta.raw ? render(body.trim() + '\n', vars) : render(shell, { ...vars, content: '%%CONTENT%%' });
    if (!meta.raw) html = html.replace('%%CONTENT%%', () => render(body, vars));
    html = html.replace('<!--%%HEAD_CSS%%-->', () => (HEAD_CSS.length ? `<style>${[...new Set(HEAD_CSS)].join('')}</style>` : ''));
    html = html.replace(/\n[ \t]*\n[ \t]*\n+/g, '\n\n');
    html = riseWords(lightWords(html));
    /* guard rails: nothing absolute, nothing third-party but the app's own links */
    const bad = [...html.matchAll(/(?:src|href)="(\/[^"]*|https?:\/\/[^"]*)"/g)].map((m) => m[1])
      .filter((u) => !(config.appUrl && u.startsWith(config.appUrl.replace(/\/$/, ''))))
      /* the one way out the site names: the pilot's door, a message to Nosca on Instagram (a link; nothing is loaded from it) */
      .filter((u) => u !== config.instagramUrl);
    if (bad.length) console.warn(`  ! ${f}: not relative: ${[...new Set(bad)].join(', ')}`);
    if (/\[[A-Z][^\]\n<>]{2,40}\]|lorem ipsum|coming soon/i.test(html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' '))) console.warn(`  ! ${f}: looks like a placeholder is showing`);
    put(path.join(DIST, f), html);
    built.push(f);
  }
  console.log(`built ${built.join(' ')} in ${Date.now() - t0} ms`);
}

try { build(); } catch (e) { console.error('build failed: ' + e.message); process.exitCode = 1; }
if (process.argv.includes('--watch')) {
  let t = 0;
  fs.watch(SRC, { recursive: true }, () => { clearTimeout(t); t = setTimeout(() => { try { build(); } catch (e) { console.error('build failed: ' + e.message); } }, 120); });
  console.log('watching src/ …');
}
