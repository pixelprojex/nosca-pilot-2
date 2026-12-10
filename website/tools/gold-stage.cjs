#!/usr/bin/env node
/* THE CAST GOLD ON THE STAGE, AS A PICTURE (10 December). The opening's two rings are the very piece the page draws
   live on a computer (js/index.js, CastLight: the shader of scripts/cast-mark.py, every pixel lit from its own normal),
   lit by the stage it stands on: the room's light a little lower and the far faces taking the bottle green back
   (--room, --tint, --key). A phone, Reduce Motion and a browser with no WebGL show this picture of it instead, drawn by
   the same shader from the same file, so the picture and the live piece are one and the change between them is never
   seen. Writes website/assets/gold/stage.webp (2000 x 1250) and stage-960.webp (960 x 600): the mark's own box
   (40 x 25 units), transparent round the metal, no shadow; and shadow.webp (700 x 513), the shadow the piece
   casts on the green, already soft: the box and a fifth of its width more on every side, so the page lays it under
   the piece as a picture and never blurs anything while a film plays or the page glides (a CSS drop-shadow on the
   live canvas was redrawn on every frame it moved).
     node website/tools/gold-stage.cjs [--room .82] [--tint .55] [--key 1.08] [--yaw -.1] [--pitch .05] [--out <dir>]
   Needs Playwright (PLAYWRIGHT_MODULE, else the global one) and python3 with Pillow. */
const path = require("path"), fs = require("fs"), os = require("os");
const { execFileSync } = require("child_process");
const PW = process.env.PLAYWRIGHT_MODULE || path.join(execFileSync("npm", ["root", "-g"]).toString().trim(), "playwright");
const { chromium } = require(PW);
const ROOT = path.resolve(__dirname, "../..");
const argv = process.argv.slice(2);
const opt = (k, d) => { const i = argv.indexOf("--" + k); return i > -1 && argv[i + 1] ? argv[i + 1] : d; };
/* the light the opening uses (index.html's data-room, data-tint, data-key): keep the two in step */
const room = +opt("room", ".82"), tint = +opt("tint", ".55"), key = +opt("key", "1.08"), yaw = +opt("yaw", "-.1"), pitch = +opt("pitch", ".05");
const OUT = path.resolve(opt("out", path.join(ROOT, "website", "assets", "gold")));
/* the shader is index.js's own, read out of it */
const src = fs.readFileSync(path.join(ROOT, "website", "src", "js", "index.js"), "utf8");
const VERT = src.match(/const VERT = ("[^"]+");/)[1];
const FRAG = src.match(/const FRAG = `([\s\S]*?)`;/)[1];
const page = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:transparent}canvas{display:block;width:1000px;height:625px}</style></head>
<body><canvas id="cv" width="2000" height="1250"></canvas><script>
const VERT = ${VERT}, FRAG = ${JSON.stringify(FRAG)};
const cv = document.getElementById("cv"), gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false, preserveDrawingBuffer: true });
const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
const pr = gl.createProgram(); gl.attachShader(pr, sh(gl.VERTEX_SHADER, VERT)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, FRAG)); gl.linkProgram(pr); gl.useProgram(pr);
const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
const U = (n) => gl.getUniformLocation(pr, n);
window.draw = (o) => {
  gl.viewport(0, 0, cv.width, cv.height);
  gl.uniform2f(U("uRes"), cv.width, cv.height); gl.uniform4f(U("uBox"), 0, 0, 40, 25); gl.uniform1f(U("uPpu"), cv.width / 40); gl.uniform1f(U("uA"), 1.3);
  gl.uniform2f(U("uTurn"), o.yaw, o.pitch); gl.uniform3f(U("uLight"), o.room, o.tint, o.key);
  gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); gl.drawArrays(gl.TRIANGLES, 0, 3);
  return cv.toDataURL("image/png");
};
</script></body></html>`;
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nosca-gold-"));
  fs.writeFileSync(path.join(tmp, "gold.html"), page);
  const b = await chromium.launch({ args: ["--use-gl=angle", "--use-angle=swiftshader", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader"] });
  const p = await b.newPage({ viewport: { width: 1000, height: 625 } });
  const errs = []; p.on("pageerror", (e) => errs.push(String(e)));
  await p.goto("file://" + path.join(tmp, "gold.html"));
  if (errs.length) throw new Error(errs.join(" | "));
  const url = await p.evaluate((o) => window.draw(o), { room, tint, key, yaw, pitch });
  await b.close();
  const png = path.join(tmp, "stage.png");
  fs.writeFileSync(png, Buffer.from(url.split(",")[1], "base64"));
  fs.mkdirSync(OUT, { recursive: true });
  /* the canvas hands back its pixels premultiplied the way a PNG is not: Pillow writes the two sizes from it */
  execFileSync(process.env.PYTHON || "python3", ["-c", `
import sys
from PIL import Image
im = Image.open(sys.argv[1]).convert("RGBA")
im.save(sys.argv[2], "WEBP", quality=90, method=6)
im.resize((960, 600), Image.LANCZOS).save(sys.argv[3], "WEBP", quality=90, method=6)
print(im.size, im.getbbox())
# the shadow, at a box 1000 wide (gw): the two drop-shadows the page gave the piece, a long soft fall (down .068 gw,
# sigma .031 gw, 50%) and a short dark one under the metal (down .011 gw, sigma .0065 gw, 42%), in the green's black
from PIL import ImageChops, ImageFilter
W, H, P = 1000, 625, 200
a = im.resize((W, H), Image.LANCZOS).getchannel("A")
def fall(dy, sigma, k):
    c = Image.new("L", (W + 2 * P, H + 2 * P), 0)
    c.paste(a, (P, P + dy))
    return c.filter(ImageFilter.GaussianBlur(sigma)).point(lambda v: int(v * k + .5))
a1, a2 = fall(68, 31, .5), fall(11, 6.5, .42)
# the two together: 1 - (1 - a1)(1 - a2), on 0 to 255
al = ImageChops.subtract(ImageChops.add(a1, a2), ImageChops.multiply(a1, a2))
sh = Image.new("RGBA", al.size, (2, 14, 10, 0)); sh.putalpha(al)
sh = sh.resize((700, 513), Image.LANCZOS)   # it is soft all over: half the size does
sh.save(sys.argv[4], "WEBP", quality=82, method=6)
print("shadow", sh.size)
`, png, path.join(OUT, "stage.webp"), path.join(OUT, "stage-960.webp"), path.join(OUT, "shadow.webp")], { stdio: "inherit" });
  for (const f of ["stage.webp", "stage-960.webp", "shadow.webp"]) console.log(`${f}: ${Math.round(fs.statSync(path.join(OUT, f)).size / 1024)} KB`);
  fs.rmSync(tmp, { recursive: true, force: true });
})().catch((e) => { console.error(e); process.exit(1); });
