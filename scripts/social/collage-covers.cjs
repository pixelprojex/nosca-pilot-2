// The grid's covers (12 December 2026): every Reel a tile of one collage.
//   node grid.cjs [id ...]        renders the covers named (all when none) into OUT/covers and OUT/tiles
// A cover is 1080 x 1920; Instagram's grid shows its middle 1080 x 1440 (y 240 to 1680) and lays the
// view count over the bottom fifth of that (y 1392 to 1680), so the words stand on y 960 and nothing
// that matters goes below y 1392.
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");

const REPO = process.env.REPO || path.resolve(__dirname, "../..");      // the repository: scripts/social is two down
const OUT = path.resolve(process.env.OUT || "collage-out");
const KIT = path.resolve(process.env.KIT || path.join(REPO, "docs/social/collage"));   // where gold-still.png is
const FONT = `file://${REPO}/src/fonts/fraunces-latin.woff2`;
const photoUrl = (n) => `file://${REPO}/website/assets/photo/${n}-2400.webp`;   // licensed, credited in its CREDITS.md
const screenUrl = (n) => `file://${REPO}/website/assets/${n}.webp`;          // the app's own screens, demo data

// the palette, said once
const C = {
  green: "#123C30", ivory: "#F4F1E8",
  paper: "radial-gradient(130% 85% at 32% 28%, #F9F6EF 0%, #F4F0E6 52%, #EBE5D8 100%)",
  fields: {
    green:  "radial-gradient(120% 72% at 50% 38%, #1F5746 0%, #123C30 44%, #0A231C 100%)",
    claret: "radial-gradient(120% 72% at 50% 38%, #7C3141 0%, #642533 46%, #34111A 100%)",
    river:  "radial-gradient(120% 72% at 50% 38%, #2B4B6E 0%, #1F3A58 46%, #0D1B2C 100%)",
  },
};

const base = `
@font-face{font-family:"F";src:url("${FONT}") format("woff2");font-weight:100 900;font-display:block}
html,body{margin:0;padding:0}
body{width:1080px;height:1920px;overflow:hidden;position:relative;font-family:"F",Georgia,serif;
  font-variation-settings:"opsz" 144,"SOFT" 0,"WONK" 0;-webkit-font-smoothing:antialiased;text-rendering:geometricPrecision}
.grain{position:absolute;inset:0;background:url("file://${REPO}/website/assets/grain.webp");background-size:420px;opacity:.10;mix-blend-mode:soft-light;pointer-events:none}
.c{position:absolute;left:96px;right:96px;top:960px;transform:translateY(-50%)}
.w{margin:0;font-weight:420;font-size:196px;line-height:.98;letter-spacing:-0.012em}
.s{margin:0;font-weight:430;font-size:128px;line-height:1.02;letter-spacing:-0.012em}
.m{margin:30px 0 0;font-weight:420;font-size:76px;line-height:1.1;letter-spacing:0;font-variation-settings:"opsz" 40,"SOFT" 0,"WONK" 0}
.t{position:absolute;left:96px;right:96px;top:470px}
.h{margin:0;font-weight:460;font-size:104px;line-height:1.04;letter-spacing:-0.01em}
`;

// L · a word or a sentence on ivory
const ivory = ({ word, meaning, sentence }) => `<style>${base}
body{background:${C.paper};color:${C.green}} .m{color:rgba(18,60,48,.62)}</style>
<div class="grain"></div>
<div class="c">${sentence ? `<p class="s">${sentence}</p>` : `<p class="w">${word}</p>`}${meaning ? `<p class="m">${meaning}</p>` : ""}</div>`;

// D · a word or a sentence over its photograph, graded the same way every time
const pic = ({ photo, src = photoUrl(photo), pos = "50% 50%", word, meaning, sentence, scale = 1, size }) => `<style>${base}${size ? `.s{font-size:${size}px}` : ""}
body{background:#0B1712;color:${C.ivory}}
.ph{position:absolute;inset:0;background:url("${src}") ${pos}/cover no-repeat;filter:saturate(.82) contrast(1.05) brightness(.9);transform:scale(${scale})}
.sc{position:absolute;inset:0;background:radial-gradient(95% 62% at 28% 50%,rgba(7,18,14,.58) 0%,rgba(7,18,14,.30) 60%,rgba(7,18,14,.16) 100%)}
.m{color:rgba(244,241,232,.80)}</style>
<div class="ph"></div><div class="sc"></div><div class="grain"></div>
<div class="c">${sentence ? `<p class="s">${sentence}</p>` : `<p class="w">${word}</p>`}${meaning ? `<p class="m">${meaning}</p>` : ""}</div>`;

// D · a word or a sentence on a deep colour, lit from above
const field = ({ colour, word, meaning, sentence }) => `<style>${base}
body{background:${C.fields[colour]};color:${C.ivory}} .m{color:rgba(244,241,232,.78)}</style>
<div class="grain" style="opacity:.14"></div>
<div class="c">${sentence ? `<p class="s">${sentence}</p>` : `<p class="w">${word}</p>`}${meaning ? `<p class="m">${meaning}</p>` : ""}</div>`;

// D · the cast gold rings on the green
const gold = () => `<style>${base}
body{background:${C.fields.green}}
.g{position:absolute;left:50%;top:960px;width:820px;transform:translate(-50%,-50%);
  filter:drop-shadow(0 34px 38px rgba(0,0,0,.34)) drop-shadow(0 4px 6px rgba(0,0,0,.22))}</style>
<div class="grain" style="opacity:.14"></div><img class="g" src="file://${KIT}/gold-still.png">`;

// L · a line and the real app on a phone, on ivory; the phone stands clear of the view count
const phone = ({ line, shot }) => `<style>${base}
body{background:${C.paper};color:${C.green}}
.stage{position:absolute;left:430px;top:780px;width:560px;perspective:2200px}
.phone{width:560px;height:1212px;border-radius:84px;background:#0E1110;padding:18px;box-sizing:border-box;
  transform:rotateY(-16deg) rotateX(5deg) rotateZ(1deg);transform-origin:50% 30%;
  box-shadow:0 2px 4px rgba(0,0,0,.10),0 60px 120px -40px rgba(10,30,24,.38),inset 0 0 0 3px #2A2E2C}
.scr{width:100%;height:100%;border-radius:67px;background:url("${screenUrl(shot)}") top/cover no-repeat}</style>
<div class="grain"></div>
<div class="t"><p class="h">${line}</p></div><div class="stage"><div class="phone"><div class="scr"></div></div></div>`;

// ---- The second nine (12 December 2026): a photograph of its own in every tile, edited one way for each kind ----
// The founder, 12 December: "bring more stock images in, and maybe you could do your own editing on the stock images
// ... we're repeating the same images over and over". Three treatments, one look a kind, the same every time:
//   editorial   (light)  the photograph washed toward ivory: lifted blacks, low saturation, warm; the ivory carries
//                        the words' side; the words in bottle green. With `shot`, the line and the app on a phone.
//   photography (dark)   the photograph graded cinematic and deep; the word and its meaning, or one small line.
//   campaign    (dark)   the photograph turned into bottle green or burgundy, keeping its texture; the words in
//                        ivory; the gold only as the cast rings.
// A tile names its photograph by `stock` (STOCK/<name>.webp: docs/social/collage/photo, licensed and credited in
// its CREDITS.md, 2400 px on the long side, 3000 for a 4:5 picture's), and places it with `pos` (background-position)
// and `zoom` (how much taller than the frame it is drawn). `at` moves the words' centre (a 4:5 picture's rings and
// sentence), `ratio: "4:5"` makes a carousel's first picture (2160 x 2700) instead of a Reel's cover: its words keep the
// reels' margin and size as the grid shows them (the grid crops it to its middle 3:4, x 34 to 1046).
// Per tile, after the review of 12 December: `veil: "none"` for a photograph light enough to carry the words itself
// (or "phone" / "top"), `grade: "print"` for a soft photograph that the wash would flatten, `dim` to deepen a dark
// beat that reads too light, `screen` for the app's own screen with a fresh clip under its chrome (feed-clip.py; the
// website's screens carry the Kampus golfer and the V29 forehand, both spent), and a `clip` box the size of the
// stage with `clipSize: "auto 100%"` for a portrait clip, pillarboxed on the stage's black as the app shows one.
// The second nine's tiles are collage-tiles-2.json:  TILES=collage-tiles-2.json node collage-covers.cjs
const STOCK = path.resolve(process.env.STOCK || path.join(REPO, "docs/social/collage/photo"));
const ITAL = `file://${REPO}/website/fonts/Fraunces-opsz-Italic.woff2`;
const srcOf = (t) => t.src || (t.stock ? `file://${STOCK}/${t.stock}.webp` : photoUrl(t.photo));
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
// a curve as an feComponentTransfer table: [[x, y], ...] sampled at 33 points
const curve = (pts) => Array.from({ length: 33 }, (_, i) => {
  const x = i / 32; let k = 0;
  while (k < pts.length - 2 && x > pts[k + 1][0]) k++;
  const [x0, y0] = pts[k], [x1, y1] = pts[k + 1];
  return (y0 + (y1 - y0) * Math.min(1, Math.max(0, (x - x0) / (x1 - x0)))).toFixed(4);
}).join(" ");
// a gradient map, luminance to colour: [[at, "#rrggbb"], ...]
const gmap = (stops) => [0, 1, 2].map((c) => curve(stops.map(([at, h]) => [at, hex(h)[c]])));
const LUMA = "0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0.2126 0.7152 0.0722 0 0 0 0 0 1 0";
const funcs = ([r, g, b]) => `<feComponentTransfer><feFuncR type="table" tableValues="${r}"/><feFuncG type="table" tableValues="${g}"/><feFuncB type="table" tableValues="${b}"/></feComponentTransfer>`;
const GRADE = {
  // ivory's own whites, a warm stone for the blacks, the mid tones held so the picture keeps its shape
  wash: { sat: 0.36, rgb: [[[0, .27], [.5, .66], [1, .962]], [[0, .26], [.5, .645], [1, .948]], [[0, .235], [.5, .60], [1, .912]]] },
  // the wash with its blacks held lower, for a photograph that is already soft (fog, mist): the picture keeps its shape
  print: { sat: 0.5, rgb: [[[0, .14], [.5, .60], [1, .962]], [[0, .135], [.5, .59], [1, .948]], [[0, .12], [.5, .55], [1, .912]]] },
  // a gentle S, the shadows drawn toward the bottle green and the highlights kept warm and short of white
  deep: { sat: 0.80, rgb: [[[0, .012], [.25, .13], [.5, .38], [.75, .66], [1, .90]], [[0, .026], [.25, .145], [.5, .385], [.75, .645], [1, .875]], [[0, .024], [.25, .13], [.5, .35], [.75, .60], [1, .81]]] },
  green: [[0, "#04140F"], [.30, "#0D3125"], [.58, "#1D5242"], [.85, "#4E806C"], [1, "#9DBBA9"]],
  claret: [[0, "#16050A"], [.30, "#3E1220"], [.58, "#682838"], [.85, "#9A5662"], [1, "#D2A6A8"]],
};
const FILTERS = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs>
<filter id="wash" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="${GRADE.wash.sat}"/>${funcs(GRADE.wash.rgb.map(curve))}</filter>
<filter id="print" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="${GRADE.print.sat}"/>${funcs(GRADE.print.rgb.map(curve))}</filter>
<filter id="deep" color-interpolation-filters="sRGB"><feColorMatrix type="saturate" values="${GRADE.deep.sat}"/>${funcs(GRADE.deep.rgb.map(curve))}</filter>
<filter id="green" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${LUMA}"/>${funcs(gmap(GRADE.green))}</filter>
<filter id="claret" color-interpolation-filters="sRGB"><feColorMatrix type="matrix" values="${LUMA}"/>${funcs(gmap(GRADE.claret))}</filter>
</defs></svg>`;
// the words, as every other kind says them; a meaning is set in the italic
const words = (t) => `<div class="c">${t.sentence ? `<p class="s">${t.sentence}</p>` : t.line ? `<p class="l">${t.line}</p>` : `<p class="w">${t.word}</p>`}${t.meaning ? `<p class="m i">${t.meaning}</p>` : ""}</div>`;
const photoBase = (t) => `${base}
@font-face{font-family:"FI";src:url("${ITAL}") format("woff2");font-weight:100 900;font-style:italic;font-display:block}
body{height:${t.ratio === "4:5" ? 1350 : 1920}px}
${t.ratio === "4:5" ? `.c{top:675px;left:${34 + 90}px;right:${34 + 90}px}.t{top:250px;left:124px;right:124px}
.w{font-size:184px}.s{font-size:120px}.m{font-size:71px;margin-top:28px}.l{font-size:79px}` : ""}
${t.size ? `.s{font-size:${t.size}px}` : ""}${t.at ? `.c{top:${t.at}px}` : ""}
.i{font-family:"FI",Georgia,serif;font-style:italic;font-weight:380;font-variation-settings:"opsz" 48}
.l{margin:0;font-weight:420;font-size:84px;line-height:1.08;letter-spacing:-0.008em;font-variation-settings:"opsz" 72,"SOFT" 0,"WONK" 0}
.ph{position:absolute;inset:0;background:url("${srcOf(t)}") ${t.pos || "50% 50%"}/${t.zoom ? `auto ${t.zoom * 100}%` : "cover"} no-repeat}`;

// the ivory that carries the words' side, over the washed photograph: solid where the words stand, the photograph
// coming up underneath them (`phone`: the line at the top, the photograph round the phone)
const VEIL = {
  top: "linear-gradient(180deg,rgba(244,241,232,1) 0%,rgba(244,241,232,.99) 30%,rgba(244,241,232,.93) 47%,rgba(244,241,232,.55) 60%,rgba(244,241,232,0) 76%)",
  phone: "linear-gradient(180deg,rgba(244,241,232,.97) 0%,rgba(244,241,232,.95) 36%,rgba(244,241,232,.6) 46%,rgba(244,241,232,0) 60%)",
  none: "radial-gradient(70% 22% at 34% 50%,rgba(244,241,232,.42) 0%,rgba(244,241,232,0) 100%)",
};

// L · the photograph washed toward ivory, the words in bottle green; with `shot` the line over the app on a phone
const editorial = (t) => `<style>${photoBase(t)}
body{background:${C.paper};color:${C.green}} .m{color:rgba(18,60,48,.70)}
.ph{filter:url(#${t.grade || "wash"})}
.veil{position:absolute;inset:0;background:${VEIL[t.veil || (t.shot ? "phone" : "top")]}}
${t.shot ? phoneCss(t) : ""}</style>${FILTERS}
<div class="ph"></div><div class="veil"></div><div class="grain"></div>
${t.shot ? `<div class="t"><p class="h">${t.line}</p></div>${phoneHtml(t)}` : words(t)}`;

// D · the photograph graded cinematic and deep; the words in ivory
const photography = (t) => `<style>${photoBase(t)}
body{background:#0A1210;color:${C.ivory}} .m{color:rgba(244,241,232,.82)}
.ph{filter:url(#deep)}
.sc{position:absolute;inset:0;background:radial-gradient(120% 80% at 50% 45%,rgba(5,12,10,0) 40%,rgba(5,12,10,.42) 100%),${t.scrim || "radial-gradient(80% 26% at 30% 50%,rgba(5,12,10,.40) 0%,rgba(5,12,10,0) 100%)"}}</style>${FILTERS}
<div class="ph"></div><div class="sc"></div>${t.dim ? `<div style="position:absolute;inset:0;background:rgba(5,12,10,${t.dim})"></div>` : ""}<div class="grain" style="opacity:.12"></div>
${words(t)}`;

// D · the photograph turned into bottle green or burgundy, lit from above as the colour tiles are; the words in ivory
const campaign = (t) => `<style>${photoBase(t)}
body{background:${t.colour === "claret" ? "#34111A" : "#0A231C"};color:${C.ivory}} .m{color:rgba(244,241,232,.80)}
.ph{filter:url(#${t.colour || "green"})}
.lit{position:absolute;inset:0;background:radial-gradient(120% 72% at 50% 38%,rgba(255,240,225,.07) 0%,rgba(0,0,0,0) 46%,rgba(0,0,0,.30) 100%),${t.scrim || "radial-gradient(80% 26% at 30% 50%,rgba(0,0,0,.34) 0%,rgba(0,0,0,0) 100%)"}}
.g{position:absolute;left:${t.ringsX || 96}px;top:${t.ringsY || 470}px;width:${t.rings || 0}px;
  filter:drop-shadow(0 18px 22px rgba(0,0,0,.36)) drop-shadow(0 3px 4px rgba(0,0,0,.24))}</style>${FILTERS}
<div class="ph"></div><div class="lit"></div><div class="grain" style="opacity:.14"></div>
${t.rings ? `<img class="g" src="file://${KIT}/gold-still.png">` : ""}${words(t)}`;

// the app on a phone, as `phone` draws it; `clip` lays another clip over the screen's own ([x, y, w, h] in the
// screenshot's 780 x 1688), `marks` draws over it in the app's own ink, and the screen is the app's real one
const phoneCss = (t) => `
.stage{position:absolute;left:430px;top:780px;width:560px;perspective:2200px}
.phone{width:560px;height:1212px;border-radius:84px;background:#0E1110;padding:18px;box-sizing:border-box;
  transform:rotateY(-16deg) rotateX(5deg) rotateZ(1deg);transform-origin:50% 30%;
  box-shadow:0 2px 4px rgba(0,0,0,.10),0 60px 120px -40px rgba(10,30,24,.42),0 24px 40px -24px rgba(10,30,24,.30),inset 0 0 0 3px #2A2E2C}
.scr{position:relative;width:100%;height:100%;border-radius:67px;overflow:hidden;background:#fff}
.app{position:absolute;left:-9.6px;top:0;width:780px;height:1688px;transform:scale(.69668);transform-origin:0 0}
.app img{position:absolute;inset:0;width:780px;height:1688px}
.clip{position:absolute;overflow:hidden;background:#0B0F10}
.clip i{position:absolute;inset:0;background-repeat:no-repeat}
.clip svg{position:absolute;inset:0}`;
const phoneHtml = (t) => {
  const [x, y, w, h] = t.clip || [];
  return `<div class="stage"><div class="phone"><div class="scr"><div class="app"><img src="${t.screen ? srcOf({ stock: t.screen }) : screenUrl(t.shot)}">${t.clip ? `<div class="clip" style="left:${x}px;top:${y}px;width:${w}px;height:${h}px">
<i style="background-image:url('${srcOf({ stock: t.clipStock })}');background-position:${t.clipPos || "50% 50%"};background-size:${t.clipSize || "cover"}"></i>
<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">${t.marks || ""}</svg></div>` : ""}</div></div></div></div>`;
};

const KINDS = { ivory, pic, field, gold, phone, editorial, photography, campaign };
const TILES = require(process.env.TILES || path.join(__dirname, "collage-tiles.json"));

(async () => {
  const want = process.argv.slice(2);
  fs.mkdirSync(`${OUT}/covers`, { recursive: true });
  fs.mkdirSync(`${OUT}/tiles`, { recursive: true });
  fs.mkdirSync(`${OUT}/html`, { recursive: true });
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  const pages = {};
  const pageFor = async (r) => pages[r] || (pages[r] = await b.newPage(r === "4:5"
    ? { viewport: { width: 1080, height: 1350 }, deviceScaleFactor: 2 }      // a carousel's first picture, 2160 x 2700
    : { viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 }));
  for (const t of TILES) {
    if (want.length && !want.includes(t.id)) continue;
    const p = await pageFor(t.ratio || "9:16");
    const H = t.ratio === "4:5" ? 1350 : 1920;
    const html = KINDS[t.kind](t);
    const file = `${OUT}/html/${t.id}.html`;
    fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"></head><body>${html}</body></html>`);
    await p.goto("file://" + file, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(120);
    await p.evaluate(() => Promise.all([...document.images].map((i) => i.decode().catch(() => {}))));
    // every photograph a tile draws must be there: a missing one renders as a plain ground and nothing else says so
    const missing = await p.evaluate(() => Promise.all([...document.querySelectorAll(".ph,.clip i,.app img")].map((e) => {
      const u = e.tagName === "IMG" ? e.src : (getComputedStyle(e).backgroundImage.match(/url\("?(.*?)"?\)/) || [])[1];
      return u && new Promise((ok) => { const i = new Image(); i.onload = () => ok(null); i.onerror = () => ok(u); i.src = u; });
    })).then((r) => r.filter(Boolean)));
    if (missing.length) console.log("  CHECK", t.id, JSON.stringify([["photograph missing", ...missing]]));
    const check = await p.evaluate((ratio) => {
      // a Reel's grid tile is y 240 to 1680 with the view count over its bottom fifth; a 4:5 picture shows whole
      // in height, its sides cut to 3:4 (34 px each), with the same fifth kept clear
      const [TOP, FIFTH, RIGHT] = ratio === "4:5" ? [0, 1080, 1080 - 34 - 60] : [240, 1392, 1080 - 60];
      const out = [];
      for (const e of document.querySelectorAll(".w,.s,.m,.h,.l")) {
        const r = e.getBoundingClientRect();
        // the text's own ink box, line by line
        const range = document.createRange(); range.selectNodeContents(e);
        const rects = [...range.getClientRects()];
        const right = Math.max(...rects.map((q) => q.right)), bottom = Math.max(...rects.map((q) => q.bottom)), top = Math.min(...rects.map((q) => q.top));
        if (e.scrollWidth > e.clientWidth + 1 || right > RIGHT) out.push(["too wide", e.textContent, Math.round(right)]);
        if (bottom > FIFTH) out.push(["in the view count's fifth", e.textContent, Math.round(bottom)]);
        if (top < TOP) out.push(["above the grid's crop", e.textContent, Math.round(top)]);
        // lines broken by hand stay as broken: a wrap the hand did not ask for leaves a word alone
        const lines = new Set(rects.map((q) => Math.round(q.top))).size;
        const asked = e.querySelectorAll("br").length + 1;
        if (lines !== asked) out.push(["wraps on its own", e.textContent, lines + " lines for " + asked]);
      }
      return out;
    }, t.ratio);
    if (check.length) console.log("  CHECK", t.id, JSON.stringify(check));
    await p.screenshot({ path: `${OUT}/covers/${t.id}.png`, type: "png" });
    await p.screenshot({ path: `${OUT}/tiles/${t.id}.png`, type: "png", clip: H === 1350
      ? { x: 34, y: 0, width: 1012, height: 1350 } : { x: 0, y: 240, width: 1080, height: 1440 } });
    console.log("cover", t.id);
  }
  await b.close();
})();
