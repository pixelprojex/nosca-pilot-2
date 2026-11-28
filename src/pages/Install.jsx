import React, { useEffect, useRef, useState } from "react";
import { ChevronDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { ThemeCtx, NEUTRAL, CLUB, tr, ui, serif, TYPE, MOTION, InstallGuide, INSTALL_CSS, haptic, openAbout, press3d, LIP, KEY_RING, TINT_LIP, FOIL_LIGHT, FOIL as FOIL_GOLD } from "../Nosca";
import { RING_L, RING_R, BRAND, Mark } from "../lib/brandmark.jsx";
import { registerSw } from "../lib/push";
import { isStandalone, platformOf } from "../lib/install";

/* ADD TO HOME SCREEN — https://<site>/install
 *
 * The page the business card's code opens: the first thing anyone sees
 * of Nosca after being handed the card. The two cards the founder hands
 * out, drawn from the print files' numbers, resting on the card's own
 * green over the warm paper. Under them one line says
 * what Nosca is, and then the guide (InstallGuide in Nosca, in its card
 * dress) shows this phone's steps and no other.
 *
 * TIDIED (28 November, the morning): the steps draw no key, four at
 * most, one key — InstallGuide says how.
 *
 * THE RENDER (28 November). The founder: "it's really still not there
 * yet … Visuals is a huge importance", then of the photograph that led it
 * for an afternoon: "I don't really like that photo at the top … maybe we
 * actually don't need a photo up there." So the hero is the card itself:
 * the two cards resting on the card's own deep green, lit softly from the
 * top left, with its gold pinstripe wedges in two opposing corners and a
 * hairline of foil where it meets the warm paper; they fan into place as
 * a sheen crosses their foil. Then one sentence, and three choices nobody
 * misses (the founder: "very easy to spot all of them") — Add to your
 * phone, Continue in the browser or Open Nosca, About Nosca — and the
 * guide under them, its numerals the title's serif in a deeper gold. From
 * 720 wide the green ground is the whole left half with the cards on it,
 * and the page the right. Nothing is fetched; everything that moves is
 * transform and opacity.
 *
 * Continue and the X hand over to the app IN THIS PAGE (App.jsx's
 * `leaveInstall`: the address becomes "/" and the gate swaps the page
 * for sign-up, or the app for a member, under a cross-fade where the
 * browser has view transitions) — no reload, no white page between. The
 * worker is registered here too: Chrome's install criteria want one, and
 * the app registers it only once somebody is signed in. */

/* the card, in its own millimetres */
const CARD_W = 84, CARD_H = 55;
/* the top-right wedge's inner edge runs (39.85, 0) → (84, 30.52); the
   bottom-left wedge is the same one turned half a turn. The stripes
   cross at 45°, 3.6 mm apart: every one is the line x + y = c. */
const SLOPE = 30.52 / 44.15, PITCH = 3.6 * Math.SQRT2, PHASE = 0.909;
const STRIPES = (() => {
  const out = [], f = (n) => Number(n.toFixed(2));
  for (let c = PHASE; c < CARD_W + CARD_H; c += PITCH) {
    /* each from the wedge's gold edge out to the card's own edge, so it is drawn outward */
    if (c > 39.85 && c < 114.52) { const k = (c - 39.85) / (1 + SLOPE); out.push(`M${f(39.85 + k)} ${f(SLOPE * k)}L${f(Math.min(c, 84))} ${f(Math.max(0, c - 84))}`); }
    if (c > 24.48 && c < 99.15) { const k = (c - 24.48) / (1 + SLOPE); out.push(`M${f(k)} ${f(24.48 + SLOPE * k)}L${f(Math.max(0, c - 55))} ${f(Math.min(c, 55))}`); }
  }
  return out;
})();
/* THE DEEP GREEN'S FRONT is the first print file's (scripts/business-card.py
   as it was first committed, the files the founder printed the deep green
   from): the same stripes — the lines x + y = c, 3.6 mm apart, the same
   phase — across the top 15 mm and the foot 15 mm, and a clear band through
   the middle where the mark and NOSCA stand; no gold edge. Each stripe is
   drawn outward from the band. */
const BAND_TOP = 15, BAND_FOOT = 40;
const BAND = (() => {
  const top = [], foot = [], f = (n) => Number(n.toFixed(2));
  for (let c = PHASE; c < CARD_W + CARD_H; c += PITCH) {
    /* above the band: from its edge (y = 15) up to the card's top, clipped to the card's sides */
    const ts = Math.min(BAND_TOP, c), te = Math.max(0, c - CARD_W);
    if (ts > te) top.push(`M${f(c - ts)} ${f(ts)}L${f(c - te)} ${f(te)}`);
    /* under it: from its edge (y = 40) down to the card's foot */
    const fs = Math.max(BAND_FOOT, c - CARD_W), fe = Math.min(CARD_H, c);
    if (fe > fs) foot.push(`M${f(c - fs)} ${f(fs)}L${f(c - fe)} ${f(fe)}`);
  }
  return [...top, ...foot];
})();
/* the foil, lit from the top left as the print preview lights it */
const FOIL = [[0, "#B08630"], [0.38, "#E2BE60"], [0.5, "#FAE6A0"], [0.62, "#DEB85A"], [1, "#A07626"]];
const TRACK = 0.42 * 3.53;   // NOSCA at 10 pt, tracked 0.42 em, in the card's millimetres
const face = { position: "absolute", inset: 0, overflow: "hidden", borderRadius: "4.17% / 6.36%" };

/* THE TWO CARDS (24 November). The founder hands out two designs, and
   each is drawn as it was printed: the deep green with the pinstripes
   across its top and its foot and the band clear through the middle (the
   first print file), and the olive with the two wedges in opposite
   corners — the same white back, the same code. Both are laid on the
   paper, the deep green in front and the olive behind it, so whichever
   was scanned is the card on the screen; each comes over from its white
   side in its turn. The founder, 24 November: "our original design for
   the business cards was the darker color with the vertical lines, not
   diagonal lines … I don't know why they both have the same diagonal
   lines" — both had been drawn with the olive's wedges. The deep green is
   the press's own render of its ground (scripts/business-card.py's GREEN,
   CMYK 0.85/0.35/0.55/0.60), the olive the app's own CLUB.olive. */
const CARD_GREEN = "#183D3A";
/* THE FOIL CATCHES THE LIGHT (28 November, the founder: "when you're
   scrolling, the shine kind of changes on them, so that the gold is like
   reflecting the light, because that's how they are in real life"). Over
   each card's foil lies a bright copy of the foil and nothing else — the
   pinstripes and their edges in one layer, the mark and the word in
   another — seen only through a band of light. The band moves and the foil
   copy holds still: the layer that carries the band slides one way and the
   copy inside it the other way by as much, two transforms that cancel for
   the gold and not for the light. The scroll drives them (CSS scroll-driven
   animation, on the compositor, never a script listening to the scroll —
   iOS holds a script back through a momentum scroll and the light would
   jump); the two layers and the two cards run on slightly different
   ranges, so the stripes, the mark and the word catch the light at
   slightly different moments, as real foil does. Where a browser has no
   scroll-driven animation the light crosses once, slowly, on arrival.
   Under Reduce Motion there is no light at all. */
const SHINE_FOIL = [[0, "#FFF3CC"], [0.5, "#FFFBEA"], [1, "#F7DE93"]];
function FoilShine({ id, design, layer }) {
  const shine = `url(#ins-shine-${id}-${layer})`;
  return (
    <div className={`ins-shine ins-shine-${layer} ins-shine-${id}`} aria-hidden="true">
      <div className="ins-shine-in">
        <svg viewBox={`0 0 ${CARD_W} ${CARD_H}`} width="100%" height="100%" style={{ display: "block" }} focusable="false">
          <defs>
            <linearGradient id={`ins-shine-${id}-${layer}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={CARD_W} y2={CARD_H}>
              {SHINE_FOIL.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
            </linearGradient>
          </defs>
          {layer === "stripes" ? (
            <g fill="none" stroke={shine}>
              {design === "band"
                ? BAND.map((d) => <path key={d} d={d} strokeWidth="0.45" />)
                : (<>
                    <path d="M39.85 0L84 30.52" strokeWidth="0.55" />
                    <path d="M44.15 55L0 24.48" strokeWidth="0.55" />
                    {STRIPES.map((d) => <path key={d} d={d} strokeWidth="0.45" />)}
                  </>)}
            </g>
          ) : (<>
            <g fill="none" stroke={shine} transform="translate(31 17.5) scale(0.55)" strokeWidth="2.75" strokeLinecap="round"><path d={RING_L} /><path d={RING_R} /></g>
            <text x={CARD_W / 2 + TRACK / 2} y="36.72" textAnchor="middle" fill={shine} style={{ fontFamily: ui, fontSize: 3.53, fontWeight: 500, letterSpacing: TRACK }}>NOSCA</text>
          </>)}
        </svg>
      </div>
    </div>
  );
}
/* each card lies still, its front up, on the paper as on a desk: a real
   contact shadow — tight and dark where the card meets the paper, broad and
   soft further out — under the card's own corners. It fans into its place
   on arrival (`--fan`, on the face, so the card's own resting turn is
   never touched) */
function OneCard({ ground, id, design, style, fan, delay }) {
  const foil = `url(#ins-foil-${id})`;
  return (
    <div data-card={id} data-design={design} className="absolute" style={{ aspectRatio: `${CARD_W} / ${CARD_H}`, ...style }}>
      <div className="ins-face" style={{ ...face, "--fan": fan, animationDelay: `${delay}ms` }}>
        <svg viewBox={`0 0 ${CARD_W} ${CARD_H}`} width="100%" height="100%" style={{ display: "block" }} focusable="false" aria-hidden="true">
          <defs>
            <linearGradient id={`ins-foil-${id}`} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2={CARD_W} y2={CARD_H}>
              {FOIL.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
            </linearGradient>
          </defs>
          <rect width={CARD_W} height={CARD_H} fill={ground} />
          <g fill="none" stroke={foil}>
            {design === "band"
              ? BAND.map((d) => <path key={d} data-stripe="" d={d} strokeWidth="0.4" />)
              : (<>
                  <path data-edge="" d="M39.85 0L84 30.52" strokeWidth="0.5" />
                  <path data-edge="" d="M44.15 55L0 24.48" strokeWidth="0.5" />
                  {STRIPES.map((d) => <path key={d} data-stripe="" d={d} strokeWidth="0.4" />)}
                </>)}
            {/* the mark, 22 mm wide and centred */}
            <g transform="translate(31 17.5) scale(0.55)" strokeWidth="2.75" strokeLinecap="round"><path d={RING_L} /><path d={RING_R} /></g>
          </g>
          <text data-tour="wordmark" x={CARD_W / 2 + TRACK / 2} y="36.72" textAnchor="middle" fill={foil}
                style={{ fontFamily: ui, fontSize: 3.53, fontWeight: 500, letterSpacing: TRACK }}>NOSCA</text>
        </svg>
        <FoilShine id={id} design={design} layer="stripes" />
        <FoilShine id={id} design={design} layer="mark" />
      </div>
    </div>
  );
}
/* the two, laid on the paper: the deep green in front, the olive behind
   with its mark in sight. The box is drawn at its full size from the first
   frame, so nothing under it moves */
function InstallCard() {
  return (
    <div data-tour="install-card" role="img" aria-label={tr("The two Nosca cards: two woven rings and NOSCA in gold, one on deep green with gold pinstripes across its top and foot, one on olive green with gold pinstripes in two corners")}
         className="ins-card relative mx-auto" style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}>
      <OneCard id="olive" ground={CLUB.olive} design="wedges" fan="-7deg" delay={120} style={{ left: 0, top: 0, width: "66%", transform: "rotate(-7deg)", zIndex: 1 }} />
      <OneCard id="green" ground={CARD_GREEN} design="band" fan="6deg" delay={200} style={{ right: 0, bottom: 0, width: "66%", transform: "rotate(3deg)", zIndex: 2 }} />
    </div>
  );
}

/* THE THREE CHOICES (28 November, the founder): after the card's code,
   "very easy to spot all of them so that people don't miss it" — putting
   Nosca on the phone, opening it, and the website ("I would love people to
   see this website"). Each is a finished key, never a quiet line: the
   first the one deep key, the brand's bottle green with its words in the
   paper's ivory, its direction in the foil's light gold and a hairline of
   the foil round it; the other two the paper's white key, a warm hairline
   round it, a short warm ledge under it and a long soft shadow. Each says
   where it goes with its glyph at the right: down into the steps, on into
   the app, out to the website. */
function Choice({ tour, lead, onClick, glyph: Glyph, children, expanded, controls, turn }) {
  /* the paper key is the app's own (its ring and its ledge are the system's, so the page's keys are sign-in's keys) */
  const lip = lead ? LIP(BRAND) : TINT_LIP(NEUTRAL);
  /* crisp (the final hour): a key stands on its solid ledge and casts nothing soft under it */
  const p = press3d(lip, 4, 3);
  return (
    <button type="button" data-tour={tour} data-lead={lead ? "" : undefined} onClick={onClick} {...p.handlers} className="ins-choice"
            aria-expanded={expanded} aria-controls={controls}
            style={{ background: lead ? BRAND : "#FFFFFF", color: lead ? PAPER : NEUTRAL.ink, border: `1.5px solid ${lead ? "rgba(194,162,76,.42)" : KEY_RING(NEUTRAL)}`, boxShadow: p.rest }}>
      <span className="min-w-0 text-left">{children}</span>
      <Glyph size={20} strokeWidth={2.1} aria-hidden="true" className="ins-glyph" data-turned={turn ? "" : undefined} style={{ flexShrink: 0, color: lead ? FOIL_LIGHT : GOLD_READ }} />
    </button>
  );
}

/* THE GUIDE, IN PLACE: out of sight until Add to your phone is tapped,
   then opening under the key — its rows grow from nothing to their
   height while the words rise in — and the key's chevron turns. Closed,
   it is not in the page at all (kept only while it closes); the key is the
   way back to it */
const FOLD_MS = 420;
function Fold({ open, id, children }) {
  const [kept, setKept] = useState(open);
  useEffect(() => {
    if (open) { setKept(true); return undefined; }
    const x = setTimeout(() => setKept(false), FOLD_MS);
    return () => clearTimeout(x);
  }, [open]);
  return (
    <div id={id} className="ins-fold" data-open={open ? "" : undefined}>
      <div aria-hidden={open ? undefined : true} className="ins-fold-in">{(open || kept) && children}</div>
    </div>
  );
}

/* THE PAGE'S OWN LOOK AND MOTION. Every arrival is transform and opacity
   and fills `backwards`, so the element's own style is the finished page —
   and all there ever is under Reduce Motion. The cards rise and fan into
   place, then the sentence and the three choices rise in their turn, all
   of it over inside a second and a half; after that only the scroll moves
   the light on the foil.

   THE LAYOUT (28 November, the founder: "Continue to simplify it … have
   the same kind of color background as all the rest of it, so that the
   business cards are just sitting on the background"). On a phone the
   first screen is the two cards on the paper, the one sentence and the
   three choices, nothing else; the guide unfolds under its key; and under
   the first screen the paper goes on a little way to the woven mark in
   gold, as a card's back ends, so there is a scroll for the light to move
   with. From 720 wide (an iPad, a computer) it is two halves on the one
   paper: the cards on the left, standing still, and the sentence, the
   choices and the guide on the right, hung from a fixed top. */
/* THE PAPER IS WHITE (28 November, the final hour): the founder asked for "the same kind of color background as all
   the rest of it", and the rest is the white page — never cream. The cards lie on it as on the card's own white back. */
const PAPER = NEUTRAL.page, WASH_WARM = NEUTRAL.wash, HAIR_WARM = NEUTRAL.hair;
/* the gold that is read — a numeral, Change — on the white paper: 5.9:1 */
const GOLD_READ = "#7A5D1C";
const PAGE_CSS = `
@keyframes insFadeIn{from{opacity:0}to{opacity:1}}
@keyframes insCardIn{from{opacity:0;transform:translateY(26px) scale(.965)}to{opacity:1;transform:none}}
@keyframes insFan{from{transform:rotate(var(--fan,0deg))}to{transform:none}}
@keyframes insPulse{0%{transform:scale(1)}38%{transform:scale(1.2)}100%{transform:scale(1)}}
@keyframes insShineA{from{transform:translateX(-36%)}to{transform:translateX(74%)}}
@keyframes insShineAIn{from{transform:translateX(36%)}to{transform:translateX(-74%)}}
@keyframes insShineB{from{transform:translateX(-50%)}to{transform:translateX(62%)}}
@keyframes insShineBIn{from{transform:translateX(50%)}to{transform:translateX(-62%)}}
.calm *, .calm *::before, .calm *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
.ins-page{background:${PAPER};--cw:min(300px, 78vw)}
.ins-grid{display:flex;flex-direction:column}
.ins-first{min-height:100svh;display:flex;flex-direction:column}
/* the hero: the two cards on the paper, in the middle of their own room */
.ins-stage{position:relative;min-height:calc(env(safe-area-inset-top, 0px) + clamp(210px, 40svh, 360px));padding:calc(env(safe-area-inset-top, 0px) + 20px) 24px 8px;display:flex;align-items:center;justify-content:center}
.ins-card{position:relative;z-index:1;width:var(--cw);animation:insCardIn 900ms cubic-bezier(.22,1,.36,1) 120ms backwards}
.ins-face{animation:insFan 1000ms cubic-bezier(.22,1,.36,1) backwards;
  box-shadow:0 0 0 .5px rgba(30,24,10,.10),0 1px 1.5px rgba(30,24,10,.26),0 3px 6px -1px rgba(30,24,10,.16),0 22px 34px -14px rgba(40,30,10,.34)}
/* the light on the foil: the band rides on .ins-shine, the bright foil inside it rides back the other way */
.ins-shine{position:absolute;inset:0;pointer-events:none;transform:translateX(150%);
  -webkit-mask-image:linear-gradient(102deg,transparent 32%,#000 47%,#000 53%,transparent 68%);mask-image:linear-gradient(102deg,transparent 32%,#000 47%,#000 53%,transparent 68%)}
.ins-shine-in{position:absolute;inset:0;transform:translateX(-150%)}
.ins-shine-mark{opacity:.95}
.ins-shine-stripes{opacity:.8}
/* the light crosses the cards over the first part of the scroll, while they are still in sight; the mark's layer and the
   olive card run on a range a little behind the stripes', so each catches the light in its own moment */
@supports (animation-timeline: scroll()){
  .ins-shine{animation:insShineA linear both;animation-timeline:scroll(root block);animation-range:0px 260px}
  .ins-shine .ins-shine-in{animation:insShineAIn linear both;animation-timeline:scroll(root block);animation-range:0px 260px}
  .ins-shine-mark,.ins-shine-mark .ins-shine-in{animation-range:24px 300px}
  .ins-shine-mark,.ins-shine-olive.ins-shine-stripes{animation-name:insShineB}
  .ins-shine-mark .ins-shine-in,.ins-shine-olive.ins-shine-stripes .ins-shine-in{animation-name:insShineBIn}
  .ins-shine-olive.ins-shine-mark{animation-name:insShineA}
  .ins-shine-olive.ins-shine-mark .ins-shine-in{animation-name:insShineAIn}
}
@supports not (animation-timeline: scroll()){
  /* no scroll-driven animation here: the light crosses once, slowly, on arrival, and leaves the card */
  .ins-shine{animation:insShineA 2600ms cubic-bezier(.45,0,.25,1) 700ms backwards}
  .ins-shine .ins-shine-in{animation:insShineAIn 2600ms cubic-bezier(.45,0,.25,1) 700ms backwards}
  .ins-shine-mark{animation-delay:900ms}
  .ins-shine-mark .ins-shine-in{animation-delay:900ms}
}
@media (prefers-reduced-motion: reduce){ .ins-shine{display:none} }
.calm .ins-shine{display:none}
.ins-lead{position:relative;z-index:1;padding:0 24px}
.ins-what{margin-top:12px}
.ins-choices{display:flex;flex-direction:column;gap:8px;margin-top:20px}
.ins-choice{width:100%;min-height:56px;margin-bottom:4px;border-radius:18px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 18px 0 20px;scroll-margin-top:12px;
  font-family:${ui};font-size:17px;font-weight:600;letter-spacing:-.012em;line-height:1.2;transition:transform .15s cubic-bezier(.2,.7,.3,1),box-shadow .15s cubic-bezier(.2,.7,.3,1)}
.ins-glyph{transition:transform ${FOLD_MS}ms cubic-bezier(.22,1,.36,1)}
.ins-glyph[data-turned]{transform:rotate(180deg)}
.ins-fold{display:grid;grid-template-rows:0fr;transition:grid-template-rows ${FOLD_MS}ms cubic-bezier(.22,1,.36,1)}
.ins-fold[data-open]{grid-template-rows:1fr}
.ins-fold-in{min-height:0;overflow:hidden}
.ins-fold[data-open] .ins-fold-in{overflow:visible}
.ins-main{padding:16px 0 22px;outline:none}
.ins-flash [data-ins-num]{animation:insPulse 640ms cubic-bezier(.22,1,.36,1) backwards}
.ins-sign{display:flex;align-items:center;justify-content:center;min-height:36svh;padding:24px 0 calc(env(safe-area-inset-bottom, 0px) + 24px)}
.ins-page [data-ins-num]{font-family:var(--ins-serif) !important;font-size:17px !important;font-weight:700 !important;color:${GOLD_READ} !important}
.ins-page [data-tour="install-device"] > span:last-child{color:${GOLD_READ} !important}
/* from 720 wide: the cards on the left half, standing still, and the page on the right half — the one paper */
@media (min-width:720px) and (min-height:520px){
  .ins-page{--cw:min(440px, 36vw)}
  .ins-grid{width:50vw;margin-left:50vw;align-items:center;padding:0 clamp(32px,5vw,80px)}
  .ins-grid > *{width:100%;max-width:440px}
  .ins-first{min-height:100dvh}
  .ins-stage{position:fixed;left:0;top:0;bottom:0;width:50vw;min-height:0;padding:48px;z-index:1}
  .ins-lead{padding:clamp(56px,28vh,260px) 0 0}
  .ins-what{margin-top:0}
}
`;
/* the app's own Reduce motion switch (Settings), kept on the phone; the
   system's setting is honoured by index.css and INSTALL_CSS */
const appCalm = () => { try { return window.localStorage.getItem("nosca.ui.reduceMotion") === "true"; } catch (e) { return false; } };
/* the card's world: the warm paper, its wash and its hairline; the one key
   the brand's bottle green, as sign-up's keys are — the page hands over to
   them — with the paper's own greys */
const PAGE = { ...NEUTRAL, page: PAPER, wash: WASH_WARM, hair: HAIR_WARM, accent: BRAND, mark: BRAND };
const rise = (delay) => ({ animation: `insRise 560ms ${MOTION.curve} ${delay}ms backwards` });

export default function InstallPage({ onLeave }) {
  useEffect(() => { registerSw(); }, []);
  /* the status bar takes the paper on a phone while the page is open, and the white back after */
  useEffect(() => {
    const meta = typeof document !== "undefined" && document.querySelector('meta[name="theme-color"]');
    if (!meta || typeof window.matchMedia !== "function" || !window.matchMedia("(max-width: 719px)").matches) return undefined;
    const was = meta.getAttribute("content");
    meta.setAttribute("content", PAPER);
    return () => { if (was) meta.setAttribute("content", was); };
  }, []);
  /* into the app in this page (the gate's hand-over); on its own, a plain load of the app */
  const open = () => { haptic(10); if (onLeave) onLeave(); else window.location.assign("/"); };
  const about = () => { haptic(10); openAbout(); };
  /* Add to your phone: the guide opens under the key and the key comes up to the top of the screen, so the steps are
     in sight under it; tapped again it closes, and the key is the way back */
  const key = useRef(null);
  const [guideOpen, setGuideOpen] = useState(false);
  const [flash, setFlash] = useState(0);
  useEffect(() => { if (!flash) return undefined; const x = setTimeout(() => setFlash(0), 900); return () => clearTimeout(x); }, [flash]);
  const toGuide = () => {
    haptic(10);
    const opening = !guideOpen;
    setGuideOpen(opening);
    if (!opening) return;
    setFlash(Date.now());
    let calm = appCalm(), narrow = true;
    try { calm = calm || window.matchMedia("(prefers-reduced-motion: reduce)").matches; narrow = window.matchMedia("(max-width: 719px)").matches; } catch (e) { /* fine */ }
    /* once the fold has room under it: on a phone the key comes up to the top, the steps under it; on a wide screen the
       page moves only as far as the steps need, and not at all where they are already in sight */
    clearTimeout(scrollTimer.current);
    scrollTimer.current = setTimeout(() => {
      const el = narrow ? key.current && key.current.querySelector('[data-tour="install-add"]') : document.getElementById("ins-guide");
      if (el) el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: narrow ? "start" : "nearest" });
    }, calm ? 0 : Math.round(FOLD_MS * 0.45));
  };
  const scrollTimer = useRef(null);
  useEffect(() => () => clearTimeout(scrollTimer.current), []);
  /* once the app is on a Home Screen there is nothing left to add */
  const [done, setDone] = useState(isStandalone);
  const standalone = isStandalone();
  const computer = platformOf() === "computer";
  return (
    <ThemeCtx.Provider value={PAGE}>
      <div className={`ins ins-page relative${appCalm() ? " calm" : ""}`} data-tour="install-page" style={{ minHeight: "100dvh", overflowX: "clip", "--ins-serif": serif }}>
        <style>{INSTALL_CSS}{PAGE_CSS}</style>
        <div className="ins-grid">
          <div className="ins-first">
            <div className="ins-stage" data-tour="install-hero">
              <InstallCard />
            </div>
            <div className="ins-lead" ref={key}>
              {/* what Nosca is, for somebody who has only the card */}
              <p data-tour="install-what" className="ins-what text-center mx-auto" style={{ ...TYPE.body, color: PAGE.sub, textWrap: "balance", ...rise(260) }}>
                {tr("One coaching app for lessons, video and drills.")}
              </p>
              <nav data-tour="install-three" aria-label={tr("Choose")} className="ins-choices" style={rise(320)}>
                {!done && (
                  <Choice tour="install-add" lead onClick={toGuide} glyph={ChevronDown} expanded={guideOpen} controls="ins-guide" turn={guideOpen}>
                    {computer ? tr("Add to your computer") : tr("Add to your phone")}
                  </Choice>
                )}
                <Fold open={guideOpen || done} id="ins-guide">
                  <section tabIndex={-1} aria-label={tr("Add to Home Screen")} data-tour="install-guide" className={`ins-main${flash ? " ins-flash" : ""}`}>
                    {/* a quiet heading over the steps (the final hour): the key above already says what this is, so it is a
                        section's head, never a second page title */}
                    {!done && <h1 style={{ ...TYPE.screen, fontSize: 22, lineHeight: 1.2, color: PAGE.ink, ...rise(40) }}>{tr("Add to Home Screen")}</h1>}
                    <div style={rise(80)}>
                      <InstallGuide dress="card" onDone={() => setDone(true)} />
                    </div>
                  </section>
                </Fold>
                <Choice tour="install-open" lead={done} onClick={open} glyph={ArrowRight}>{standalone ? tr("Open Nosca") : tr("Continue in the browser")}</Choice>
                <Choice tour="install-about" onClick={about} glyph={ArrowUpRight}>{tr("About Nosca")}</Choice>
              </nav>
            </div>
          </div>
          {/* the paper goes on to the woven mark in gold, as the card's back ends: a scroll for the light to move with */}
          <div className="ins-sign" aria-hidden="true"><Mark size={44} color={FOIL_GOLD} /></div>
        </div>
      </div>
    </ThemeCtx.Provider>
  );
}
