/* THE SPLASH'S CAST GOLD, DRAWN ONCE INTO A PICTURE (28 November). The splash pours the gold by growing a mask
   along the pen's path over a picture of the finished piece, so nothing is lit while it moves. This renders that
   picture from the piece's own SVG (the same source as CAST_SVG in src/Nosca.jsx — change them together) in the
   test browser, on nothing, at two and a half times the mark's size on the screen (at four the lighting banded: its normals come from an 8-bit alpha) (192px for 40 units, the box 3 units wider
   all round for the shadow), and writes src/assets/splash-cast.webp. Usage: node scripts/splash-cast.cjs */
const path = require("path");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const sharpless = require("child_process");
const SVG = (w, h) => `<svg xmlns='http://www.w3.org/2000/svg' viewBox='-3 -3 46 33' width='${w}' height='${h}'><defs><linearGradient id='g' gradientUnits='userSpaceOnUse' x1='4' y1='2' x2='36' y2='23'><stop offset='0' stop-color='#F2D98F'/><stop offset='0.32' stop-color='#DDB65A'/><stop offset='0.62' stop-color='#C39236'/><stop offset='1' stop-color='#9C6C22'/></linearGradient><filter id='m' x='-25%' y='-35%' width='150%' height='185%' color-interpolation-filters='sRGB'><feGaussianBlur in='SourceAlpha' stdDeviation='0.62' result='surface'/><feDiffuseLighting in='surface' surfaceScale='2.2' diffuseConstant='1.15' lighting-color='#FFFFFF' result='diffuse'><feDistantLight azimuth='228' elevation='50'/></feDiffuseLighting><feComposite in='SourceGraphic' in2='diffuse' operator='arithmetic' k1='0.4' k2='0.6' k3='0' k4='0' result='shaded'/><feDiffuseLighting in='surface' surfaceScale='2.2' diffuseConstant='0.55' lighting-color='#E0A24A' result='bounce'><feDistantLight azimuth='90' elevation='18'/></feDiffuseLighting><feComposite in='bounce' in2='SourceAlpha' operator='in' result='bounceIn'/><feSpecularLighting in='surface' surfaceScale='2.2' specularConstant='0.75' specularExponent='7' lighting-color='#FFF0C8' result='spec'><feDistantLight azimuth='228' elevation='50'/></feSpecularLighting><feComposite in='spec' in2='SourceAlpha' operator='in' result='specIn'/><feComposite in='bounceIn' in2='shaded' operator='arithmetic' k1='0' k2='0.16' k3='1' k4='0' result='warm'/><feComposite in='specIn' in2='warm' operator='arithmetic' k1='0' k2='0.5' k3='1' k4='0' result='metal'/><feGaussianBlur in='SourceAlpha' stdDeviation='1.8' result='shadowBlur'/><feOffset in='shadowBlur' dx='0' dy='1.4' result='shadowOff'/><feFlood flood-color='#000000' flood-opacity='0.14'/><feComposite in2='shadowOff' operator='in' result='shadow'/><feMerge><feMergeNode in='shadow'/><feMergeNode in='metal'/></feMerge></filter></defs><g filter='url(#m)'><circle cx='14' cy='12.5' r='8.6' fill='none' stroke='url(#g)' stroke-width='2.6'/><circle cx='26' cy='12.5' r='8.6' fill='none' stroke='url(#g)' stroke-width='2.6'/></g></svg>`;
(async () => {
  const k = (192 / 40) * 2.5, w = Math.round(46 * k), h = Math.round(33 * k);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(`<html><body style="margin:0;background:transparent">${SVG(w, h)}</body></html>`);
  const png = path.join(__dirname, "..", "src", "assets", "splash-cast.png");
  await page.screenshot({ path: png, omitBackground: true, clip: { x: 0, y: 0, width: w, height: h } });
  sharpless.execFileSync("python3", ["-c", `from PIL import Image; Image.open(${JSON.stringify(png)}).save(${JSON.stringify(png.replace(/\.png$/, ".webp"))}, "WEBP", quality=94, method=6)`]);
  require("fs").unlinkSync(png);
  console.log("wrote src/assets/splash-cast.webp", w, "×", h);
  /* THE HEADER'S MARK (28 November, late): the same piece small — the mark's own box (0 0 40 25), no shadow (on white
     it read as dirt under the gold), drawn at four times and brought down to 136 by 85, three times the 45 it is shown
     at, so it is sharp on the phone; Mark in src/lib/brandmark.jsx draws it wherever the foil mark is drawn small */
  const S = 4, mw = 136 * S, mh = 85 * S;
  const small = SVG(mw, mh).replace("viewBox='-3 -3 46 33'", "viewBox='0 0 40 25'").replace("<feMergeNode in='shadow'/>", "");
  await page.setViewportSize({ width: mw, height: mh });
  await page.setContent(`<html><body style="margin:0;background:transparent">${small}</body></html>`);
  const big = path.join(__dirname, "..", "src", "assets", "mark-cast-big.png");
  await page.screenshot({ path: big, omitBackground: true, clip: { x: 0, y: 0, width: mw, height: mh } });
  await browser.close();
  sharpless.execFileSync("python3", ["-c", `from PIL import Image; Image.open(${JSON.stringify(big)}).convert("RGBa").resize((136, 85), Image.LANCZOS).convert("RGBA").save(${JSON.stringify(big.replace(/-big\.png$/, ".webp"))}, "WEBP", lossless=True, method=6)`]);
  require("fs").unlinkSync(big);
  console.log("wrote src/assets/mark-cast.webp 136 × 85");
})();
