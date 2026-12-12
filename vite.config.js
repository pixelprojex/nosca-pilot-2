import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, readdirSync, existsSync, rmSync } from "node:fs";
import { resolve, join, relative } from "node:path";
import { FIRST_SITE, settingsFromSite, forwardScript, cleanUrl, usable, secretNamed } from "./scripts/public-settings.mjs";

/* THE BUILD KNOWS WHEN IT WAS MADE. The time is stamped into the bundle
   (Settings › Version reads it) and written to /version.json beside
   index.html, which the running app compares itself against whenever
   it comes back to the front. A home-screen app that is only
   backgrounded resumes the bundle it was opened with, so a deploy
   appeared to do nothing until the phone killed and relaunched it —
   and the founder reported the fix missing in between, three times. */
const BUILT = new Date().toISOString();
/* THE SHELL, LISTED FOR THE PHONE. /precache.json names this build's
   files so the service worker can keep a copy for when there is no
   network — the fallback behind a download, never what an online open
   is served (sw.js goes to the network first for every navigation, so
   a deploy still shows up the moment the app is relaunched). The
   hashed assets are immutable, so a cached one is never wrong. */
const SHELL_EXTRAS = ["/", "/index.html", "/manifest.webmanifest", "/icons/icon-192.png", "/icons/icon-512.png", "/icons/apple-touch-icon.png", "/icons/favicon.svg", "/icons/badge-96.png"];
/* A BUILD THAT KNOWS ITS DATABASE SAYS SO. /ready.png is written only
   when the build was given the Supabase address and key; without them
   the bundle throws "supabaseUrl is required" on its first line and the
   app is a blank page. The printed business cards' first address hops
   to the app's own only once /ready.png loads there (index.html, the
   signpost): on 24 November the second Netlify site went public built
   without its environment, every scanned card was sent to a blank page,
   and the old probe — a picture every build ships — had said all was
   well. A picture, because a picture loads across sites where a fetch
   may not; a missing one is the catch-all's index.html, which no <img>
   takes for a picture. */
const READY = "ready.png";
/* A BUILD WITH NO DATABASE NEVER SHOWS A BLANK PAGE AT THE APP'S OWN
   ADDRESS: it forwards that address to the first site, where the app
   works (scripts/public-settings.mjs). */
const forwardUnlessConfigured = (configured) => ({
  name: "nosca-forward-unconfigured",
  transformIndexHtml(html) {
    return configured ? html : html.replace(/<head>/i, (head) => head + "\n    " + forwardScript());
  },
});
/* THE ADMIN PANEL IS ITS OWN PAGE (12 December): admin.html and src/admin/, served at /admin (netlify.toml). It is a
   second entry of the web build and nothing of the App Store and Google Play shell's: a NOSCA_NATIVE build has no
   admin entry, and the panel's own manifest and icons (public/admin/) are taken out of that bundle too (nativeNoAdmin),
   so the shell carries no hidden screen (App Store Review Guideline 2.3.1) and the panel keeps working in a browser
   and on a Home Screen whatever the stores carry. Its files are left out of /precache.json: the app's worker keeps the
   app for a plane, and the panel needs the network for every answer anyway. */
const ADMIN_HTML = "admin.html";
/* what the app's own page reaches — its entry chunk, every chunk that one imports or loads later, and their styles
   and assets — so the panel's own chunks are known by being nobody else's */
const appReach = (bundle) => {
  const seen = new Set();
  const entry = Object.values(bundle).find((c) => c.type === "chunk" && c.isEntry && /index\.html$/.test(c.facadeModuleId || ""));
  const walk = (name) => {
    const c = bundle[name]; if (!c || seen.has(name)) return; seen.add(name);
    if (c.type !== "chunk") return;
    [...(c.imports || []), ...(c.dynamicImports || [])].forEach(walk);
    const meta = c.viteMetadata || {};
    [...(meta.importedCss || []), ...(meta.importedAssets || [])].forEach((f) => seen.add(f));
  };
  if (entry) walk(entry.fileName);
  return entry ? seen : null;
};
const nativeNoAdmin = () => {
  let outDir = null;
  return {
    name: "nosca-native-no-admin",
    apply: "build",
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() { if (NATIVE && outDir) rmSync(join(outDir, "admin"), { recursive: true, force: true }); },
  };
};
const buildStamp = (env) => ({
  name: "nosca-build-stamp",
  generateBundle(_, bundle) {
    this.emitFile({ type: "asset", fileName: "version.json", source: JSON.stringify({ built: BUILT }) });
    if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) this.emitFile({ type: "asset", fileName: READY, source: readFileSync(new URL("./public/icons/icon-192.png", import.meta.url)) });
    /* the About page's pilot feedback posts its few words to the database with
       the public address and key (both already in every bundle; the table takes
       inserts only, supabase/nosca.sql) */
    if (env.VITE_SUPABASE_URL && env.VITE_SUPABASE_ANON_KEY) this.emitFile({ type: "asset", fileName: "public-config.json", source: JSON.stringify({ url: env.VITE_SUPABASE_URL, key: env.VITE_SUPABASE_ANON_KEY }) });
    /* the admin panel's own files are not the app's to keep (ADMIN_HTML, above) */
    const reach = appReach(bundle);
    const panelOnly = (f) => f === ADMIN_HTML || (!!reach && !reach.has(f) && /\.(js|css)$/.test(f));
    const built = Object.keys(bundle).filter((f) => !/^(version|precache)\.json$/.test(f) && f !== "sw.js" && !panelOnly(f)).map((f) => "/" + f);
    const files = Array.from(new Set([...SHELL_EXTRAS, ...built]));
    this.emitFile({ type: "asset", fileName: "precache.json", source: JSON.stringify({ built: BUILT, files }) });
  },
});

/* THE IMPORT'S MODEL KEY NEVER SHIPS (docs/import/SPEC.md). The key lives in the Functions'
   environment alone and the SDK is imported only under netlify/functions; a bundle is handed to every
   visitor, so a build whose output names either — the variable, the package, a key's own prefix —
   stops, and the last good deploy is still served. Every file written is read, the copied public ones
   too. */
const NEVER_SHIPPED = ["ANTHROPIC", "@anthropic-ai", "sk-ant-"];
const keyNeverShipped = () => {
  let outDir = null;
  const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(join(dir, d.name)) : [join(dir, d.name)]));
  return {
    name: "nosca-key-never-shipped",
    apply: "build",
    configResolved(c) { outDir = resolve(c.root, c.build.outDir); },
    closeBundle() {
      for (const file of walk(outDir)) {
        const text = readFileSync(file).toString("latin1");
        const hit = NEVER_SHIPPED.find((w) => text.includes(w));
        if (hit) throw new Error(`nosca: ${relative(outDir, file)} carries "${hit}". The import's model key and its SDK belong to the Functions alone, so this build stops; the last good deploy is still served.`);
      }
    },
  };
};

/* THE APP STORE AND GOOGLE PLAY SHELL (capacitor.config.json, ios/,
   android/; docs/native/README.md). `npm run native:sync` builds with
   NOSCA_NATIVE=1: the shell carries this bundle on the phone, so it reads
   the three public settings off the first site exactly as a Netlify build
   with none does, and a build that still has no database stops — a shell
   that throws on its first line would go to the stores as a blank page.
   Android's push library takes the app down without the app's Firebase
   file, so the bundle is told whether android/app/google-services.json
   was there (lib/native.js). */
const NATIVE = process.env.NOSCA_NATIVE === "1";
const ANDROID_PUSH = existsSync(new URL("./android/app/google-services.json", import.meta.url));

export default defineConfig(async ({ mode, command }) => {
  const files = loadEnv(mode, process.cwd(), "VITE_");
  /* The address as it is usually pasted is put right first (cleanUrl), wherever it was named. */
  const named = process.env.VITE_SUPABASE_URL || files.VITE_SUPABASE_URL;
  if (named) process.env.VITE_SUPABASE_URL = cleanUrl(named);
  /* A NETLIFY BUILD WITH NO USABLE DATABASE reads the three public settings from the first site's live
     app (scripts/public-settings.mjs) and takes them whole, or not at all; set into process.env, they
     reach the bundle by Vite's own VITE_ prefix, in place of whatever would not do. A build that names
     its own — the site's variables, the e2e mock, a .env file — reads nothing, and neither does a build
     off Netlify or `vite` on a laptop. */
  if (command === "build" && (process.env.NETLIFY === "true" || NATIVE)
      && !usable(process.env.VITE_SUPABASE_URL, process.env.VITE_SUPABASE_ANON_KEY || files.VITE_SUPABASE_ANON_KEY)) {
    const read = await settingsFromSite(FIRST_SITE);
    if (read) Object.assign(process.env, read);
    console.log(read
      ? `nosca: no usable database named — the public settings were read from ${FIRST_SITE}`
      : `nosca: no usable database named, and none could be read from ${FIRST_SITE} — this build sends its own address there`);
  }
  const env = { ...files, ...process.env };
  /* a secret named where the bundle reads it would be handed to every visitor: the build stops */
  const secret = command === "build" ? secretNamed(env) : null;
  if (secret) throw new Error(`nosca: ${secret}. A bundle is handed to every visitor, so this build stops; the last good deploy is still served.`);
  const configured = usable(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_ANON_KEY);
  if (NATIVE && command === "build" && !configured) throw new Error("nosca: the native shell's build has no database (VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY), and none could be read from the first site. Name them in the shell, a .env file or Codemagic's environment, and build again.");
  return {
    plugins: [react(), buildStamp(env), forwardUnlessConfigured(configured), keyNeverShipped(), nativeNoAdmin()],
    /* the app, and — on the web only — the admin panel (ADMIN_HTML, above) */
    build: NATIVE ? {} : { rollupOptions: { input: { index: resolve(process.cwd(), "index.html"), admin: resolve(process.cwd(), ADMIN_HTML) } } },
    define: {
      "import.meta.env.VITE_BUILD_TIME": JSON.stringify(BUILT),
      "import.meta.env.VITE_NATIVE_PUSH_ANDROID": JSON.stringify(ANDROID_PUSH ? "1" : ""),
    },
  };
});
