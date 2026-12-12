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

const KINDS = { ivory, pic, field, gold, phone };
const TILES = require(process.env.TILES || path.join(__dirname, "collage-tiles.json"));

(async () => {
  const want = process.argv.slice(2);
  fs.mkdirSync(`${OUT}/covers`, { recursive: true });
  fs.mkdirSync(`${OUT}/tiles`, { recursive: true });
  fs.mkdirSync(`${OUT}/html`, { recursive: true });
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  const p = await b.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  for (const t of TILES) {
    if (want.length && !want.includes(t.id)) continue;
    const html = KINDS[t.kind](t);
    const file = `${OUT}/html/${t.id}.html`;
    fs.writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"></head><body>${html}</body></html>`);
    await p.goto("file://" + file, { waitUntil: "load" });
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(120);
    const check = await p.evaluate(() => {
      const out = [];
      for (const e of document.querySelectorAll(".w,.s,.m,.h")) {
        const r = e.getBoundingClientRect();
        // the text's own ink box, line by line
        const range = document.createRange(); range.selectNodeContents(e);
        const rects = [...range.getClientRects()];
        const right = Math.max(...rects.map((q) => q.right)), bottom = Math.max(...rects.map((q) => q.bottom)), top = Math.min(...rects.map((q) => q.top));
        if (e.scrollWidth > e.clientWidth + 1 || right > 1080 - 60) out.push(["too wide", e.textContent, Math.round(right)]);
        if (bottom > 1392) out.push(["in the view count's fifth", e.textContent, Math.round(bottom)]);
        if (top < 240) out.push(["above the grid's crop", e.textContent, Math.round(top)]);
        // lines broken by hand stay as broken: a wrap the hand did not ask for leaves a word alone
        const lines = new Set(rects.map((q) => Math.round(q.top))).size;
        const asked = e.querySelectorAll("br").length + 1;
        if (lines !== asked) out.push(["wraps on its own", e.textContent, lines + " lines for " + asked]);
      }
      return out;
    });
    if (check.length) console.log("  CHECK", t.id, JSON.stringify(check));
    await p.screenshot({ path: `${OUT}/covers/${t.id}.png`, type: "png" });
    await p.screenshot({ path: `${OUT}/tiles/${t.id}.png`, type: "png", clip: { x: 0, y: 240, width: 1080, height: 1440 } });
    console.log("cover", t.id);
  }
  await b.close();
})();
