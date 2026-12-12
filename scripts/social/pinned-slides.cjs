// The pinned three's second slides (12 December 2026): each pinned post is a carousel of two, its piece of the
// word first (the grid shows only that), then one line on the same green under the cast gold rings, so a tapped
// fragment says what it is. 1080 x 1440, the grid's own shape, so the carousel keeps it.
//   node slides.cjs
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const REPO = process.env.REPO || path.resolve(__dirname, "../..");      // the repository: scripts/social is two down
const OUT = path.resolve(process.env.OUT || "collage-out");
const KIT = path.resolve(process.env.KIT || path.join(REPO, "docs/social/collage"));   // where gold-still.png is

const SLIDES = [
  { id: "pinned-1b", line: "The coaching app for lessons, video and bookings.", small: "Golf, tennis, rowing, squash, padel and equestrian" },
  { id: "pinned-2b", line: "From the Irish nascadh, linking.", small: "A coach, their players and the players’ parents, in one app" },
  { id: "pinned-3b", line: "Open to all coaches from February 2027.", small: "Coaches can test the pilot now: message us for an access code" },
];

const page = (s) => `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"F";src:url("file://${REPO}/src/fonts/fraunces-latin.woff2") format("woff2");font-weight:100 900;font-display:block}
@font-face{font-family:"IS";src:url("file://${REPO}/scripts/card/fonts/InstrumentSans-Regular.ttf");font-weight:400;font-display:block}
html,body{margin:0;padding:0}
body{width:1080px;height:1440px;overflow:hidden;position:relative;color:#F4F1E8;-webkit-font-smoothing:antialiased;
  background:radial-gradient(120% 78% at 50% 34%, #1F5746 0%, #123C30 46%, #0A231C 100%)}
.grain{position:absolute;inset:0;background:url("file://${REPO}/website/assets/grain.webp");background-size:420px;opacity:.14;mix-blend-mode:soft-light}
.g{position:absolute;left:50%;top:430px;width:500px;transform:translate(-50%,-50%);
  filter:drop-shadow(0 24px 28px rgba(0,0,0,.34)) drop-shadow(0 3px 5px rgba(0,0,0,.22))}
.l{position:absolute;left:110px;right:110px;top:690px;margin:0;text-align:center;font-family:"F";font-weight:420;font-size:82px;line-height:1.1;
  letter-spacing:-0.008em;font-variation-settings:"opsz" 96,"SOFT" 0,"WONK" 0;text-wrap:balance}
.l i{font-style:normal;color:#E9CF7E}
.s{position:absolute;left:130px;right:130px;top:1010px;margin:0;text-align:center;font-family:"IS";font-size:36px;line-height:1.35;color:rgba(244,241,232,.74);text-wrap:balance}
</style></head><body><div class="grain"></div><img class="g" src="file://${KIT}/gold-still.png"><p class="l">${s.line}</p><p class="s">${s.small}</p></body></html>`;

(async () => {
  fs.mkdirSync(`${OUT}/pinned`, { recursive: true });
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  const p = await b.newPage({ viewport: { width: 1080, height: 1440 }, deviceScaleFactor: 1 });
  for (const s of SLIDES) {
    const file = `${OUT}/html/${s.id}.html`;
    fs.mkdirSync(`${OUT}/html`, { recursive: true });
    fs.writeFileSync(file, page(s));
    await p.goto("file://" + file);
    await p.evaluate(() => document.fonts.ready);
    await p.waitForTimeout(120);
    const over = await p.evaluate(() => { const e = document.querySelector(".s"); const l = document.querySelector(".l"); return { l: l.getBoundingClientRect().bottom, s: e.getBoundingClientRect().bottom }; });
    if (over.l > 990 || over.s > 1180) console.log("  CHECK", s.id, JSON.stringify(over));
    await p.screenshot({ path: `${OUT}/pinned/${s.id}.png`, type: "png" });
    console.log("slide", s.id);
  }
  await b.close();
})();
