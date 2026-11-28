import React, { useEffect, useRef, useState } from "react";
import { X, ChevronDown, ArrowRight, ArrowUpRight } from "lucide-react";
import { ThemeCtx, NEUTRAL, CLUB, tr, ui, serif, TYPE, MOTION, InstallGuide, INSTALL_CSS, haptic, openAbout, press3d, LIP, FOIL_LIGHT } from "../Nosca";
import { RING_L, RING_R, BRAND } from "../lib/brandmark.jsx";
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
/* each card lies still, its front up: the stripes, the mark and NOSCA in the
   foil. It fans into its place on arrival (`--fan`, on the face, so the
   card's own resting turn is never touched), and a sheen of light crosses
   the foil once, as it does when a printed card is tilted under a lamp —
   transform and opacity only, and the sheen's own style is off the card,
   so what stays is the card */
function OneCard({ ground, id, design, style, fan, delay }) {
  const foil = `url(#ins-foil-${id})`;
  return (
    <div data-card={id} data-design={design} className="absolute" style={{ aspectRatio: `${CARD_W} / ${CARD_H}`, ...style }}>
      {/* what the card rests on: a long, low shadow on its ground */}
      <span aria-hidden="true" className="absolute" style={{ left: "6%", right: "6%", top: "22%", bottom: "2%", borderRadius: 12, boxShadow: "0 22px 34px -10px rgba(0,0,0,0.62), 0 6px 12px -4px rgba(0,0,0,0.4)" }} />
      <div aria-hidden="true" className="ins-face" style={{ ...face, "--fan": fan, animationDelay: `${delay}ms`, boxShadow: "inset 0 0 0 1px rgba(255,255,255,0.14)" }}>
        <svg viewBox={`0 0 ${CARD_W} ${CARD_H}`} width="100%" height="100%" style={{ display: "block" }} focusable="false">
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
        <span className="ins-sheen" style={{ animationDelay: `${delay + 420}ms` }} />
      </div>
    </div>
  );
}
/* the two, resting on their ground: the deep green in front, the olive
   behind with its mark in sight. The box is drawn at its full size from
   the first frame, so nothing under it moves */
function InstallCard() {
  return (
    <div data-tour="install-card" role="img" aria-label={tr("The two Nosca cards: two woven rings and NOSCA in gold, one on deep green with gold pinstripes across its top and foot, one on olive green with gold pinstripes in two corners")}
         className="ins-card relative mx-auto" style={{ aspectRatio: `${CARD_W} / ${CARD_H}` }}>
      <OneCard id="olive" ground={CLUB.olive} design="wedges" fan="-7deg" delay={120} style={{ left: 0, top: 0, width: "66%", transform: "rotate(-7deg)", zIndex: 1 }} />
      <OneCard id="green" ground={CARD_GREEN} design="band" fan="6deg" delay={200} style={{ right: 0, bottom: 0, width: "66%", transform: "rotate(3deg)", zIndex: 2 }} />
    </div>
  );
}

/* THE HERO IS THE CARD (28 November, the evening). The founder, of the
   photograph that led the page for an afternoon: "I don't really like that
   photo at the top … maybe we actually don't need a photo up there." So
   nothing is fetched and nothing is borrowed: the two cards rest on the
   card's own ground — the deep bottle green, lit softly from the top left
   as the print preview lights it, with the gold pinstripe wedges in two
   opposing corners and the clear band between them where the cards lie —
   and a hairline of foil where the ground meets the paper. */
const GROUND = "#102B23", GROUND_TOP = "#163A30";
/* the card's pinstripes as the page's ornament: a wedge of the card's own
   hairlines at 45°, 8 apart, in its gold, closed by a stronger gold edge,
   laid in a corner as they lie in the card's */
const WEDGE_W = 150, WEDGE_H = 104;
const WEDGE = (() => {
  /* the stripes are the lines x + y = c, 8 apart across the stripes; the clip keeps them to the corner */
  const out = [];
  for (let c = 8; c < WEDGE_W; c += 8 * Math.SQRT2) out.push(`M0 ${c.toFixed(1)}L${c.toFixed(1)} 0`);
  return out;
})();
function InsWedge({ corner = "tl" }) {
  const id = `ins-wedge-${corner}`;
  return (
    <svg className={`ins-wedge ins-wedge-${corner}`} width={WEDGE_W} height={WEDGE_H} viewBox={`0 0 ${WEDGE_W} ${WEDGE_H}`} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={`${id}-foil`} x1="0" y1="0" x2="1" y2="1">
          {FOIL.map(([o, c]) => <stop key={o} offset={o} stopColor={c} />)}
        </linearGradient>
        <clipPath id={`${id}-clip`}><path d={`M0 0H${WEDGE_W}L0 ${WEDGE_H}Z`} /></clipPath>
      </defs>
      <g clipPath={`url(#${id}-clip)`} stroke={`url(#${id}-foil)`} fill="none" strokeWidth="1">
        {WEDGE.map((d) => <path key={d} d={d} opacity="0.7" />)}
      </g>
      <path d={`M${WEDGE_W} 0L0 ${WEDGE_H}`} stroke={`url(#${id}-foil)`} strokeWidth="1.5" fill="none" />
    </svg>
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
   where it goes with its glyph at the right: down to the steps, on into
   the app, out to the website. */
function Choice({ tour, lead, onClick, glyph: Glyph, children }) {
  const lip = lead ? LIP(BRAND) : "#DCD3C2";
  const p = press3d(lip, 4, 3, lead ? "inset 0 1px 0 rgba(255,255,255,.07), 0 16px 28px -18px rgba(16,43,35,.7)" : "0 14px 28px -20px rgba(48,38,18,.34)");
  return (
    <button type="button" data-tour={tour} data-lead={lead ? "" : undefined} onClick={onClick} {...p.handlers} className="ins-choice"
            style={{ background: lead ? BRAND : "#FFFFFF", color: lead ? PAPER : NEUTRAL.ink, border: `1px solid ${lead ? "rgba(194,162,76,.42)" : "#E4DCCD"}`, boxShadow: p.rest }}>
      <span className="min-w-0 text-left">{children}</span>
      <Glyph size={20} strokeWidth={2.1} aria-hidden="true" style={{ flexShrink: 0, color: lead ? FOIL_LIGHT : GOLD_READ }} />
    </button>
  );
}

/* THE PAGE'S OWN LOOK AND MOTION. Every animation is transform and
   opacity, and fills `backwards`, so the element's own style is the
   finished page — and all there ever is under Reduce Motion. The arrival:
   the cards rise and fan into place on their ground, a sheen crosses their
   foil, the wedges come up, then the words, the three choices and the
   steps rise in their turn — all of it over inside a second and a half.

   THE LAYOUT. On a phone: the ground across the top with the two cards
   resting in its clear band, then the warm paper — the one sentence, the
   three choices, the card's gold rule, and under it the guide: the title
   and the steps. The three choices are on the first screen at 320 by 568,
   and at 390 by 844 step one is too. From 720 wide (an iPad, a computer)
   it is two halves: the ground the whole left half, the cards resting on
   it, standing still; on the right the sentence, the choices and the
   guide, hung from a fixed top, never centred on its own height
   (centred, opening Change moved the very row just clicked out from under
   the pointer). */
const PAPER = "#F8F5EE", WASH_WARM = "#EFEAE0", HAIR_WARM = "#E5DED0";
/* the gold that is read — a numeral, Change — on the warm paper: 5.3:1 */
const GOLD_READ = "#7A5D1C";
const FOIL_LINE = "linear-gradient(90deg,rgba(194,162,76,0),#C2A24C 18%,#E6D08A 50%,#C2A24C 82%,rgba(194,162,76,0))";
const PAGE_CSS = `
@keyframes insRule{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@keyframes insFadeIn{from{opacity:0}to{opacity:1}}
@keyframes insCardIn{from{opacity:0;transform:translateY(26px) scale(.965)}to{opacity:1;transform:none}}
@keyframes insFan{from{transform:rotate(var(--fan,0deg))}to{transform:none}}
@keyframes insPulse{0%{transform:scale(1)}38%{transform:scale(1.2)}100%{transform:scale(1)}}
@keyframes insSheen{from{transform:translateX(-140%) skewX(-18deg)}to{transform:translateX(160%) skewX(-18deg)}}
.calm *, .calm *::before, .calm *::after { animation-duration: 0.01ms !important; animation-iteration-count: 1 !important; transition-duration: 0.01ms !important; }
.ins-page{background:${PAPER};--cw:min(286px, 74vw)}
.ins-grid{display:flex;flex-direction:column;min-height:100dvh}
.ins-x{position:absolute;z-index:3;right:8px;top:calc(env(safe-area-inset-top, 0px) + 6px);width:44px;height:44px;display:flex;align-items:center;justify-content:center;color:#F8F5EE}
/* the hero: the cards resting on their ground, in the clear band between the two wedges */
.ins-stage{position:relative;overflow:hidden;padding:calc(env(safe-area-inset-top, 0px) + 54px) 24px 34px}
.ins-ground{position:absolute;inset:0;z-index:0;background:radial-gradient(130% 95% at 18% 0%,${GROUND_TOP} 0%,${GROUND} 62%)}
.ins-ground::after{content:"";position:absolute;left:0;right:0;bottom:0;height:1px;background:${FOIL_LINE}}
.ins-wedge{position:absolute;z-index:0;width:${WEDGE_W}px;height:${WEDGE_H}px;opacity:.5;animation:insFadeIn 900ms ease-out 200ms backwards}
.ins-wedge-tl{left:0;top:0}
.ins-wedge-br{right:0;bottom:0;transform:rotate(180deg)}
.ins-card{position:relative;z-index:1;width:var(--cw);animation:insCardIn 900ms cubic-bezier(.22,1,.36,1) 120ms backwards}
.ins-face{animation:insFan 1000ms cubic-bezier(.22,1,.36,1) backwards}
.ins-sheen{position:absolute;top:-10%;bottom:-10%;left:0;width:46%;pointer-events:none;transform:translateX(160%) skewX(-18deg);
  background:linear-gradient(90deg,rgba(255,236,190,0),rgba(255,236,190,.28) 50%,rgba(255,236,190,0));animation:insSheen 900ms cubic-bezier(.45,0,.2,1) backwards}
.ins-lead{position:relative;z-index:1;padding:0 24px}
.ins-what{margin-top:20px}
.ins-choices{display:flex;flex-direction:column;gap:8px;margin-top:18px}
.ins-choice{width:100%;min-height:56px;margin-bottom:4px;border-radius:18px;display:flex;align-items:center;justify-content:space-between;gap:12px;padding:0 18px 0 20px;
  font-family:${ui};font-size:17px;font-weight:600;letter-spacing:-.012em;line-height:1.2;transition:transform .15s cubic-bezier(.2,.7,.3,1),box-shadow .15s cubic-bezier(.2,.7,.3,1)}
.ins-rule{margin:16px auto 14px;width:48px}
.ins-main{padding:0 24px;scroll-margin-top:12px;outline:none;min-height:calc(100svh - 56px)}
.ins-flash [data-ins-num]{animation:insPulse 640ms cubic-bezier(.22,1,.36,1)}
.ins-foot{margin-top:auto;padding:16px 24px 0}
.ins-page [data-ins-num]{font-family:var(--ins-serif) !important;font-size:17px !important;font-weight:700 !important;color:${GOLD_READ} !important}
.ins-page [data-tour="install-device"] > span:last-child{color:${GOLD_READ} !important}
/* from 720 wide: the hero is the whole left half, standing still, and the page the right half */
@media (min-width:720px) and (min-height:520px){
  .ins-page{--cw:min(420px, 34vw)}
  .ins-grid{width:50vw;margin-left:50vw;align-items:center;padding:0 clamp(32px,5vw,80px)}
  .ins-grid > *{width:100%;max-width:440px}
  .ins-x{right:20px;top:16px;color:#1C1C1E}
  .ins-stage{position:fixed;left:0;top:0;bottom:0;width:50vw;max-width:none;padding:48px;display:flex;align-items:center;justify-content:center;z-index:1}
  .ins-ground::after{left:auto;right:0;top:0;bottom:0;width:1px;height:auto;background:${FOIL_LINE.replace("90deg", "180deg")}}
  .ins-wedge{width:${Math.round(WEDGE_W * 1.7)}px;height:${Math.round(WEDGE_H * 1.7)}px}
  .ins-lead{padding:clamp(48px,11vh,120px) 0 0}
  .ins-main{padding:0;scroll-margin-top:24px;min-height:0}
  .ins-foot{margin-top:0;padding:24px 0 32px}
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
  /* the status bar takes the hero's own colour on a phone while the page is open, and the paper back after */
  useEffect(() => {
    const meta = typeof document !== "undefined" && document.querySelector('meta[name="theme-color"]');
    if (!meta || typeof window.matchMedia !== "function" || !window.matchMedia("(max-width: 719px)").matches) return undefined;
    const was = meta.getAttribute("content");
    meta.setAttribute("content", GROUND_TOP);
    return () => { if (was) meta.setAttribute("content", was); };
  }, []);
  /* into the app in this page (the gate's hand-over); on its own, a plain load of the app */
  const open = () => { haptic(10); if (onLeave) onLeave(); else window.location.assign("/"); };
  const about = () => { haptic(10); openAbout(); };
  /* down to the steps: the guide comes up to the top of the screen and its numerals answer once, so the tap is seen to
     land even where the steps were already in sight; the guide takes the focus for a screen reader */
  const guide = useRef(null);
  const [flash, setFlash] = useState(0);
  useEffect(() => { if (!flash) return undefined; const x = setTimeout(() => setFlash(0), 900); return () => clearTimeout(x); }, [flash]);
  const toGuide = () => {
    haptic(10);
    const el = guide.current;
    if (!el) return;
    let calm = appCalm();
    try { calm = calm || window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch (e) { /* fine */ }
    el.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    try { el.focus({ preventScroll: true }); } catch (e) { /* fine */ }
    setFlash(Date.now());
  };
  /* once the app is on a Home Screen there is nothing left to add: the title goes */
  const [done, setDone] = useState(isStandalone);
  const standalone = isStandalone();
  const computer = platformOf() === "computer";
  return (
    <ThemeCtx.Provider value={PAGE}>
      <div className={`ins ins-page relative${appCalm() ? " calm" : ""}`} data-tour="install-page" style={{ minHeight: "100dvh", overflowX: "clip", "--ins-serif": serif }}>
        <style>{INSTALL_CSS}{PAGE_CSS}</style>
        {/* the way out to the app — sign-up, or the app for a member */}
        <button onClick={open} aria-label={tr("Close")} data-tour="install-close" className="ins-x active:opacity-60">
          <X size={22} color="currentColor" strokeWidth={2.2} />
        </button>
        <div className="ins-grid">
          <div className="ins-left">
            <div className="ins-stage" data-tour="install-ground">
              <span className="ins-ground" aria-hidden="true" />
              <InsWedge corner="tl" />
              <InsWedge corner="br" />
              <InstallCard />
            </div>
            <div className="ins-lead">
              {/* what Nosca is, for somebody who has only the card */}
              <p data-tour="install-what" className="ins-what text-center mx-auto" style={{ ...TYPE.body, color: PAGE.sub, textWrap: "balance", ...rise(260) }}>
                {tr("One coaching app for lessons, video and drills.")}
              </p>
              <nav data-tour="install-three" aria-label={tr("Choose")} className="ins-choices" style={rise(320)}>
                {!done && <Choice tour="install-add" lead onClick={toGuide} glyph={ChevronDown}>{computer ? tr("Add to your computer") : tr("Add to your phone")}</Choice>}
                <Choice tour="install-open" lead={done} onClick={open} glyph={ArrowRight}>{standalone ? tr("Open Nosca") : tr("Continue in the browser")}</Choice>
                <Choice tour="install-about" onClick={about} glyph={ArrowUpRight}>{tr("About Nosca")}</Choice>
              </nav>
              {/* the card's own rule, in its gold: the choices above it, the steps under it */}
              <span aria-hidden="true" className="ins-rule block" style={{ height: 2, borderRadius: 2,
                                                                           background: `linear-gradient(90deg, ${FOIL[0][1]}, ${FOIL[2][1]} 52%, ${CLUB.gold})`,
                                                                           animation: `insRule 700ms ${MOTION.curve} 420ms backwards` }} />
            </div>
          </div>
          <section ref={guide} tabIndex={-1} aria-label={tr("Add to Home Screen")} data-tour="install-guide" className={`ins-main${flash ? " ins-flash" : ""}`}>
            {!done && <h1 style={{ ...TYPE.screen, color: PAGE.ink, ...rise(460) }}>{tr("Add to Home Screen")}</h1>}
            <div style={rise(500)}>
              <InstallGuide dress="card" wait={520} onDone={() => setDone(true)} />
            </div>
          </section>
          <div className="ins-foot shrink-0" aria-hidden="true" style={{ paddingBottom: "max(16px, env(safe-area-inset-bottom, 16px))" }} />
        </div>
      </div>
    </ThemeCtx.Provider>
  );
}
