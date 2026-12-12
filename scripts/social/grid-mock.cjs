// The profile as a visitor sees it (12 December 2026): the highlights, the tabs, the pinned word across the first
// row, then every Reel newest first, in Instagram's grid: three columns, 3:4 tiles, 1 pt between them (measured off
// the founder's own screenshot of 10 December: 388 x 517 px tiles and 3 px gaps at 1170 px, an iPhone at 3x).
//   node mock.cjs <state> <out.jpg> [phone]      state: today | week   ("phone" clips to 390 x 844 pt)
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const REPO = process.env.REPO || path.resolve(__dirname, "../..");      // the repository: scripts/social is two down
const OUT = path.resolve(process.env.OUT || "collage-out");
const [, , state = "week", out = `${OUT}/mock.jpg`, phone] = process.argv;

const T = (id) => `file://${OUT}/tiles/${id}.png`;
const PIN = ["pinned-1", "pinned-2", "pinned-3"].map((id) => ({ src: `file://${OUT}/pinned/${id}.png`, pin: true }));
// GRID ORDER, newest first: put each new Reel's id at the front
const REELS = ["r13-log-a-lesson", "r12-gold", "r11-watch-again", "r10-nascadh", "r09-misneach", "r08-cleachtadh",
  "r07-foighne", "r06-head-still", "r05-ceacht", "r04-christmas", "r03-three-findings", "r02-message-us", "r01-six-sports"];
const shown = state === "today" ? REELS.slice(REELS.indexOf("r06-head-still")) : REELS;
const tiles = [...PIN, ...shown.map((id) => ({ src: T(id), reel: true }))];

const pinSvg = `<svg viewBox="0 0 24 24" width="17" height="17"><path fill="#fff" d="M15.6 2.4a1.4 1.4 0 0 1 2 0l4 4a1.4 1.4 0 0 1 0 2l-1 1a1.4 1.4 0 0 1-1.6.3l-3.3 3.3c.6 1.7.3 3.7-1 5l-.5.5a1 1 0 0 1-1.4 0L9.3 15 4.6 19.7a1 1 0 1 1-1.4-1.4L7.9 13.6 4.4 10.1a1 1 0 0 1 0-1.4l.5-.5c1.3-1.3 3.3-1.6 5-1l3.3-3.3a1.4 1.4 0 0 1 .3-1.6z"/></svg>`;
const reelSvg = `<svg viewBox="0 0 24 24" width="19" height="19"><rect x="2.5" y="2.5" width="19" height="19" rx="5.5" fill="#fff"/><path d="M10 8.2v7.6l6.2-3.8z" fill="#000" opacity=".86"/></svg>`;
const status = `<svg viewBox="0 0 74 14" width="74" height="14"><g fill="#000"><rect x="0" y="9" width="3" height="5" rx="1"/><rect x="5" y="6" width="3" height="8" rx="1"/><rect x="10" y="3" width="3" height="11" rx="1"/><rect x="15" y="0" width="3" height="14" rx="1"/>
<path d="M30 4.2a10 10 0 0 1 13 0l-1.6 1.7a7.7 7.7 0 0 0-9.8 0zM32.9 7.3a5.7 5.7 0 0 1 7.2 0l-1.7 1.7a3.3 3.3 0 0 0-3.8 0zM36.5 13.5l-2-2a2.7 2.7 0 0 1 4 0z"/>
<rect x="49" y="1" width="22" height="12" rx="3.5" fill="none" stroke="#000" stroke-opacity=".4"/><rect x="51" y="3" width="18" height="8" rx="2"/><rect x="72" y="5" width="1.6" height="4" rx=".8" opacity=".4"/></g></svg>`;

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@font-face{font-family:"F";src:url("file://${REPO}/src/fonts/fraunces-latin.woff2") format("woff2");font-weight:100 900;font-display:block}
@font-face{font-family:"IS";src:url("file://${REPO}/scripts/card/fonts/InstrumentSans-Regular.ttf");font-weight:400}
@font-face{font-family:"IS";src:url("file://${REPO}/scripts/card/fonts/InstrumentSans-SemiBold.ttf");font-weight:600}
html,body{margin:0;background:#fff}
body{width:390px;font-family:"IS",Helvetica,Arial,sans-serif;color:#000;-webkit-font-smoothing:antialiased}
.sb{height:54px;display:flex;align-items:center;justify-content:space-between;padding:0 30px 0 44px;box-sizing:border-box;font-weight:600;font-size:17px}
.top{height:44px;display:flex;align-items:center;gap:6px;padding:0 16px;font-weight:600;font-size:21px;letter-spacing:-.01em}
.top svg{margin-top:2px}
.hl{display:flex;gap:22px;padding:14px 16px 18px}
.h{display:flex;flex-direction:column;align-items:center;gap:7px;font-size:12.5px}
.ring{width:70px;height:70px;border-radius:50%;box-shadow:0 0 0 1.5px #DBDBDB;display:grid;place-items:center}
.disc{width:64px;height:64px;border-radius:50%;display:grid;place-items:center;
  background:radial-gradient(110% 80% at 50% 35%,#1F5746 0%,#123C30 55%,#0B2620 100%);
  font-family:"F";font-variation-settings:"opsz" 40,"SOFT" 0,"WONK" 0;font-weight:430;font-size:15px;color:#E9CF7E;letter-spacing:.01em}
.tabs{display:flex;height:46px;border-bottom:.5px solid #DBDBDB}
.tab{flex:1;display:grid;place-items:center;position:relative}
.tab.on::after{content:"";position:absolute;left:33px;right:33px;bottom:-.5px;height:1.5px;background:#000}
.grid{display:grid;grid-template-columns:repeat(3,1fr);gap:1px;background:#fff}
.t{position:relative;aspect-ratio:3/4;overflow:hidden;background:#eee}
.t img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.ic{position:absolute;top:7px;right:7px;filter:drop-shadow(0 0 2px rgba(0,0,0,.35))}
</style></head><body>
<div class="sb"><span>9:41</span>${status}</div>
<div class="top">noscasports<svg viewBox="0 0 12 12" width="12" height="12"><path d="M2.5 4.5l3.5 3.5 3.5-3.5" fill="none" stroke="#000" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg></div>
<div class="hl">${["Sports", "Pilot", "Story"].map((w) => `<div class="h"><div class="ring"><div class="disc">${w}</div></div>${w}</div>`).join("")}</div>
<div class="tabs"><div class="tab on"><svg viewBox="0 0 24 24" width="24" height="24"><g fill="#000">${[0, 1, 2].map((r) => [0, 1, 2].map((c) => `<rect x="${3 + c * 6.5}" y="${3 + r * 6.5}" width="5" height="5" rx="1.4"/>`).join("")).join("")}</g></svg></div>
<div class="tab"><svg viewBox="0 0 24 24" width="24" height="24"><rect x="3.5" y="3.5" width="17" height="17" rx="5" fill="none" stroke="#737373" stroke-width="1.8"/><path d="M10 8.6v6.8l5.6-3.4z" fill="none" stroke="#737373" stroke-width="1.6" stroke-linejoin="round"/></svg></div>
<div class="tab"><svg viewBox="0 0 24 24" width="24" height="24"><rect x="3.5" y="5" width="17" height="15.5" rx="3.5" fill="none" stroke="#737373" stroke-width="1.8"/><path d="M9.5 5 12 2.8 14.5 5" fill="none" stroke="#737373" stroke-width="1.8"/><circle cx="12" cy="11" r="2.6" fill="none" stroke="#737373" stroke-width="1.8"/><path d="M7 19.5c.8-2.4 2.8-3.6 5-3.6s4.2 1.2 5 3.6" fill="none" stroke="#737373" stroke-width="1.8"/></svg></div></div>
<div class="grid">${tiles.map((t) => `<div class="t"><img src="${t.src}">${t.pin ? `<span class="ic">${pinSvg}</span>` : t.reel ? `<span class="ic">${reelSvg}</span>` : ""}</div>`).join("")}</div>
<div style="height:40px"></div>
</body></html>`;

(async () => {
  const file = `${OUT}/html/mock-${state}.html`;
  fs.mkdirSync(`${OUT}/html`, { recursive: true });
  fs.writeFileSync(file, html);
  const b = await chromium.launch({ executablePath: "/usr/bin/google-chrome" });
  const p = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  await p.goto("file://" + file, { waitUntil: "load" });
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out, type: "jpeg", quality: 92, fullPage: !phone });
  console.log("mock", state, phone ? "phone" : "whole", out);
  await b.close();
})();
