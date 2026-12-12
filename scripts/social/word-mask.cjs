// The pinned word's shape: a word in Fraunces across three grid tiles (3 x 1080 by 1440), drawn white on black at
// twice the size, so the cast-gold renderer (cast-word.py) can light it. The ink is centred across the three tiles
// and its caps' top put on `top`; then each letter's span is read off the picture, to see where the two seams fall.
//   OPSZ=<optical size> node word-mask.cjs <out.png> <font px> <tracking em> <cap top px> <weight> [word]
const { chromium } = require("playwright");
const fs = require("fs");
const { execFileSync } = require("child_process");
const REPO = process.env.REPO || require("path").resolve(__dirname, "../..");   // the repository: scripts/social is two down
const [, , out, size = "800", track = "0.04", top = "330", weight = "440", word = "NOSCA"] = process.argv;
const K = 2;
const W = 3240 * K, H = 1440 * K;
const box = (f) => execFileSync("convert", [f, "-threshold", "50%", "-format", "%@", "info:"]).toString().match(/(\d+)x(\d+)\+(\d+)\+(\d+)/).slice(1).map(Number);

(async () => {
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  const p = await b.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  const html = `<!doctype html><meta charset="utf-8"><style>
@font-face{font-family:"F";src:url("file://${REPO}/src/fonts/fraunces-latin.woff2") format("woff2");font-weight:100 900;font-display:block}
html,body{margin:0;background:#000}
#w{position:absolute;left:0;top:0;white-space:pre;color:#fff;font-family:"F";font-weight:${weight};font-size:${size * K}px;line-height:1;
  letter-spacing:${track}em;font-variation-settings:"opsz" ${process.env.OPSZ || 144},"SOFT" 0,"WONK" 0;-webkit-font-smoothing:antialiased}
</style><span id="w">${word}</span>`;
  const file = require("path").resolve(out + ".html");
  fs.writeFileSync(file, html);
  await p.goto("file://" + file);
  await p.evaluate(() => document.fonts.ready);
  await p.screenshot({ path: out, type: "png" });
  const [w0, h0, x0, y0] = box(out);
  const dx = Math.round((W - w0) / 2 - x0), dy = Math.round(top * K - y0);
  await p.evaluate(([dx, dy]) => { const e = document.getElementById("w"); e.style.left = dx + "px"; e.style.top = dy + "px"; }, [dx, dy]);
  await p.screenshot({ path: out, type: "png" });
  const [w, h, x, y] = box(out);
  // each letter's span: the runs of columns that hold ink
  const cols = execFileSync("convert", [out, "-threshold", "50%", "-scale", `${W}x1!`, "-depth", "8", "gray:-"]);
  const spans = []; let start = -1;
  for (let i = 0; i <= cols.length; i++) {
    const on = i < cols.length && cols[i] > 0;
    if (on && start < 0) start = i;
    if (!on && start >= 0) { spans.push([Math.round(start / K), Math.round(i / K)]); start = -1; }
  }
  console.log(JSON.stringify({ size: +size, track: +track, weight, opsz: +(process.env.OPSZ || 144), ink: { x: x / K, y: y / K, w: w / K, h: h / K, right: (x + w) / K }, spans }));
  await b.close();
})();
