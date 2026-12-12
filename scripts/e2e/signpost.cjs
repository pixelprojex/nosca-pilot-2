/* THE SIGNPOST. The business cards are printed, and the code on them
   opens the site's first address — nosca-pilot-2.netlify.app/install —
   for good. The app lives at nosca.ie now (12 December: the app's own
   site under its domain; it was nosca.netlify.app, which still serves
   the app and never hops), so the first address is a signpost:
   index.html sends whatever page of it is opened to the same page of
   the app's own address, before the app loads. This plays a scanned card. The built page is served under
   the old host's name (the browser's requests for that host are
   answered from the local build), and the new host answers with a
   page that only says where it was reached — so what is checked is
   where a phone ends up, not what a string in a file says.

   The hop is made only once the new address WORKS: the old page first
   asks it for /ready.png, a picture only a build given its database
   writes (vite.config.js), and anything but a picture — a build made
   without its Supabase settings (whose app is a blank page: the new
   site went public that way on 24 November and every scanned card was
   sent to it), a login wall in front of the site (Netlify's site
   protection, which the new site had on the day of the move), the site
   down, no network — leaves the person on the old address, which still
   carries the whole app. So the new host is played four ways here:
   well, built without its settings, behind a wall, and gone.

   Also here, because the same names decide it: the daily digest (a
   scheduled function Netlify runs on both sites) sends from the first
   site and does nothing on the app's own — known by every address it
   answers at, nosca.ie as much as its Netlify name, since Netlify hands
   a site with a domain that domain as its URL — and the signpost's
   resub answers the app's own origins across sites, and no other.

   Usage: node signpost.cjs <distDir> <port> <outDir> */
const path = require("path"), fs = require("fs");
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || "playwright");
const M = require("./mock.cjs");
const [distDir, portArg, outDir] = process.argv.slice(2);
const PORT = Number(portArg || 4321), BASE = `http://localhost:${PORT}`;
fs.mkdirSync(outDir, { recursive: true });

/* the printed card's host; the app's address since 12 December; the app's own site under its Netlify name, which still serves it */
const OLD = "nosca-pilot-2.netlify.app", NEW = "nosca.ie", NETLIFY = "nosca.netlify.app";
const { check, summary } = M.checker("signpost");

(async () => {
  const server = await M.startServer(distDir, PORT);
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined });
  try {
    /* a phone that scans the card: the old host is the local build, the new host a page that says where it was reached */
    /* the picture a build given its database writes: this build was given the mock's */
    const READY = path.join(distDir, "ready.png");
    check("(r) a build given its database writes /ready.png, and it is a picture", fs.existsSync(READY) && fs.readFileSync(READY).slice(1, 4).toString() === "PNG");
    const PROBE = fs.existsSync(READY) ? fs.readFileSync(READY) : Buffer.alloc(0);
    const visit = async (url, { wait = 2500, fresh: first = "well", init = null, user = false } = {}) => {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
      const state = { fresh: first };
      if (init) await ctx.addInitScript(init);
      const page = await ctx.newPage();
      const asked = { old: [], fresh: [], netlify: [] };
      /* routes are tried newest first: the catch-all is registered first so the two hosts' own routes win */
      await ctx.route("**/*", async (r) => {
        const u = new URL(r.request().url());
        if (u.hostname === "localhost") return r.continue();
        return r.fulfill({ status: 204, body: "" });   // the mock Supabase and anything else: quiet
      });
      /* an email link's token is good: the auth server knows whose it is, so an app that reads the link signs in with it */
      if (user) await ctx.route("**/auth/v1/user", (r) => r.fulfill({ status: 200, contentType: "application/json",
        body: JSON.stringify({ id: "u-link", aud: "authenticated", role: "authenticated", email: "link@nosca.test", app_metadata: {}, user_metadata: {} }) }));
      const local = async (r, list) => {
        const u = new URL(r.request().url());
        list.push(u.pathname + u.search);
        try {
          const res = await ctx.request.get(BASE + u.pathname + u.search, { failOnStatusCode: false });
          return r.fulfill({ status: res.status(), headers: { "content-type": res.headers()["content-type"] || "text/html" }, body: await res.body() });
        } catch (e) { return r.fulfill({ status: 502, body: String(e) }); }
      };
      await ctx.route(`http://${OLD}/**`, (r) => local(r, asked.old));
      await ctx.route(`https://${OLD}/**`, (r) => local(r, asked.old));
      await ctx.route(`http://deploy-preview-156--${OLD}/**`, (r) => local(r, asked.old));
      /* the app's own site under its Netlify name: the same build, served there as it is at nosca.ie */
      await ctx.route(`https://${NETLIFY}/**`, (r) => local(r, asked.netlify));
      await ctx.route(`https://${NEW}/**`, async (r) => {
        const u = new URL(r.request().url()), fresh = state.fresh;
        asked.fresh.push(u.pathname + (u.pathname === "/ready.png" ? "" : u.search));
        if (fresh === "gone") return r.abort("connectionrefused");
        /* Netlify's site protection: a 401 and a page of script, whatever was asked for */
        if (fresh === "wall") return r.fulfill({ status: 401, contentType: "text/html", body: `<!doctype html><title>Login Redirect</title><p>login</p>` });
        /* a build with no database settings has every other file, the icons too, and no /ready.png: the catch-all answers it with index.html */
        if (fresh === "bare" && u.pathname === "/ready.png") return r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>Nosca</title><div id="root"></div>` });
        if (u.pathname === "/icons/icon-192.png") return r.fulfill({ status: 200, contentType: "image/png", body: PROBE });
        /* slow: the picture comes a second and a half on, so the old page's app is up and running before the hop */
        if (fresh === "slow" && u.pathname === "/ready.png") await new Promise((done) => setTimeout(done, 1500));
        if (u.pathname === "/ready.png") return r.fulfill({ status: 200, contentType: "image/png", body: PROBE });
        return r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>new</title><p id="at">reached</p>` });
      });
      await page.goto(url, { waitUntil: "domcontentloaded" }).catch(() => {});
      await page.waitForTimeout(wait);
      const at = page.url();
      const hasRoot = await page.locator("#root").count();
      const rootLen = hasRoot ? await page.evaluate(() => document.getElementById("root").innerHTML.length) : 0;
      return { ctx, page, at, asked, hasRoot, rootLen, state };
    };
    /* a session as supabase-js keeps it under the app's storage key, its access token running `left` seconds more */
    const seed = (left) => `(() => { try { if (location.hostname !== "${OLD}" || sessionStorage.getItem("seeded")) return; sessionStorage.setItem("seeded", "1");
      const now = Math.round(Date.now() / 1000);
      localStorage.setItem("nosca.auth", JSON.stringify({ access_token: "aaa.bbb.ccc", refresh_token: "r3fr35h", token_type: "bearer", expires_in: 3600, expires_at: now + ${left}, user: { id: "u1" } }));
    } catch (e) {} })();`;

    /* ---------- the card ---------- */
    {
      const v = await visit(`http://${OLD}/install`);
      check("(a) the card's code — the old address's /install — lands on /install at the app's own address", v.at === `https://${NEW}/install`, v.at);
      /* a browser's preload scanner may fetch the bundle while the hop is under way; what matters is that the
         page asked of the old address was the card's, and that the new address was asked for the same page once */
      check("(a2) the old address was asked for the card's page first; the new address for its picture, and then for that same page, once",
        v.asked.old[0] === "/install" && v.asked.fresh[0] === "/ready.png" && v.asked.fresh.filter((p) => p === "/install").length === 1, `old ${JSON.stringify(v.asked.old.slice(0, 4))} · new ${JSON.stringify(v.asked.fresh)}`);
      await v.page.screenshot({ path: path.join(outDir, "01-card.png") });
      await v.ctx.close();
    }
    {
      const v = await visit(`http://${OLD}/`);
      check("(b) the old address's front page lands on the app's own front page", v.at === `https://${NEW}/`, v.at);
      await v.ctx.close();
    }
    {
      const v = await visit(`http://${OLD}/install?ref=card&x=1#steps`);
      check("(c) the path, the query and the fragment all travel with it", v.at === `https://${NEW}/install?ref=card&x=1#steps`, v.at);
      await v.ctx.close();
    }
    {
      /* a join link somebody was sent before the move: the code must arrive */
      const v = await visit(`http://${OLD}/?join=QW7X2M`);
      check("(d) a join link sent before the move keeps its code", v.at === `https://${NEW}/?join=QW7X2M`, v.at);
      await v.ctx.close();
    }
    {
      const v = await visit(`http://${OLD}/demo`);
      check("(e) any other page of the old address goes to the same page of the new", v.at === `https://${NEW}/demo`, v.at);
      await v.ctx.close();
    }

    /* ---------- the new address is not well: nobody is sent to it ---------- */
    {
      const v = await visit(`http://${OLD}/install`, { wait: 6500, fresh: "wall" });
      const guide = await v.page.locator('[data-tour="install-open"]').count();
      check("(w) a login wall in front of the new address: the card stays on the old one, and the guide is on the page", v.at === `http://${OLD}/install` && guide === 1 && v.rootLen > 0, `${v.at} · guide ${guide} · root ${v.rootLen}`);
      check("(w2) the new address was asked for its picture and for nothing else", v.asked.fresh.length >= 1 && v.asked.fresh.every((p) => p === "/ready.png"), JSON.stringify(v.asked.fresh));
      await v.page.screenshot({ path: path.join(outDir, "03-wall-stays.png") });
      await v.ctx.close();
    }
    {
      /* 24 November: the new site public, built without its Supabase settings — its icons load, its app is a blank page */
      const v = await visit(`http://${OLD}/install`, { wait: 6500, fresh: "bare" });
      const guide = await v.page.locator('[data-tour="install-open"]').count();
      check("(w5) the new address built without its database settings: the card stays on the old one, and the guide is on the page", v.at === `http://${OLD}/install` && guide === 1 && v.rootLen > 0 && v.asked.fresh.every((p) => p === "/ready.png"), `${v.at} · guide ${guide} · asked ${JSON.stringify(v.asked.fresh)}`);
      await v.ctx.close();
    }
    {
      const v = await visit(`http://${OLD}/install`, { wait: 6500, fresh: "gone" });
      const guide = await v.page.locator('[data-tour="install-open"]').count();
      check("(w3) the new address gone altogether: the card stays on the old one, and the guide is on the page", v.at === `http://${OLD}/install` && guide === 1, `${v.at} · guide ${guide}`);
      await v.ctx.close();
    }
    {
      const v = await visit(`http://${OLD}/`, { wait: 6500, fresh: "wall" });
      check("(w4) and the front page the same: the app, where it has always been", v.at === `http://${OLD}/` && v.rootLen > 0, `${v.at} · root ${v.rootLen}`);
      await v.ctx.close();
    }

    /* ---------- everything that is not the old address stays where it is ---------- */
    {
      const v = await visit(`http://deploy-preview-156--${OLD}/install`, { wait: 3500 });
      check("(f) a deploy preview of the old site is another host: it does not hop, and the page loads", v.at === `http://deploy-preview-156--${OLD}/install` && v.asked.fresh.length === 0 && v.hasRoot === 1 && v.rootLen > 0, `${v.at} · new asked ${v.asked.fresh.length} · root ${v.rootLen}`);
      await v.ctx.close();
    }
    {
      const v = await visit(`${BASE}/install`, { wait: 3500 });
      check("(g) the app at its own address (here, localhost) never hops, and the guide is on the page", v.at === `${BASE}/install` && v.asked.fresh.length === 0 && v.rootLen > 0 && (await v.page.locator('[data-tour="install-open"]').count()) === 1, `${v.at} · root ${v.rootLen}`);
      await v.page.screenshot({ path: path.join(outDir, "02-own-address.png") });
      await v.ctx.close();
    }
    {
      /* 12 December: nosca.ie is the app's address, and the app's site still answers at its Netlify name — where
         Home Screen apps were added since 24 November. It serves the app there and never hops */
      const v = await visit(`https://${NETLIFY}/install?ref=x#steps`, { wait: 3500 });
      check("(g2) the app's own site under its Netlify name serves the app and never hops — nosca.ie is not even asked", v.at === `https://${NETLIFY}/install?ref=x#steps` && v.asked.fresh.length === 0 && v.asked.netlify[0] === "/install?ref=x" && v.rootLen > 0 && (await v.page.locator('[data-tour="install-open"]').count()) === 1, `${v.at} · nosca.ie asked ${JSON.stringify(v.asked.fresh)} · root ${v.rootLen}`);
      await v.ctx.close();
    }
    {
      const v = await visit(`https://${NETLIFY}/`, { wait: 3500, init: seed(1800).replace(`location.hostname !== "${OLD}"`, `location.hostname !== "${NETLIFY}"`) });
      const kept = await v.page.evaluate(() => { try { return JSON.parse(localStorage.getItem("nosca.auth") || "null"); } catch (e) { return null; } }).catch(() => null);
      check("(g3) …and a tab signed in there stays signed in there: no session is handed anywhere", v.at === `https://${NETLIFY}/` && v.asked.fresh.length === 0 && !!kept && kept.refresh_token === "r3fr35h", `${v.at} · kept ${kept && kept.refresh_token}`);
      await v.ctx.close();
    }

    /* ---------- the move is seamless (24 November) ---------- */
    {
      /* an app on a Home Screen: iOS would open another address inside it as a sheet of browser, on every open */
      const v = await visit(`http://${OLD}/`, { wait: 4000, init: "Object.defineProperty(navigator, 'standalone', { get: () => true });" });
      check("(s) an app on a Home Screen at the old address stays there — it is never bounced into a browser sheet — and works", v.at === `http://${OLD}/` && v.asked.fresh.length === 0 && v.rootLen > 0, `${v.at} · new asked ${JSON.stringify(v.asked.fresh)} · root ${v.rootLen}`);
      await v.ctx.close();
    }
    {
      /* a browser tab signed in at the old address: it arrives at the new one signed in, and the old copy is gone */
      const v = await visit(`http://${OLD}/?join=QW7X2M`, { init: seed(1800) });
      const hand = (() => { try { return Object.fromEntries(new URLSearchParams(new URL(v.at).hash.slice(1))); } catch (e) { return {}; } })();
      check("(t) a signed-in tab arrives at the new address carrying its session the way Supabase's own links do — the path and the query kept",
        v.at.startsWith(`https://${NEW}/?join=QW7X2M#`) && hand.access_token === "aaa.bbb.ccc" && hand.refresh_token === "r3fr35h" && hand.token_type === "bearer" && Number(hand.expires_in) > 1700 && Number(hand.expires_in) <= 1800 && Number(hand.expires_at) > 0, v.at);
      v.state.fresh = "wall";
      await v.page.goto(`http://${OLD}/`, { waitUntil: "domcontentloaded" }).catch(() => {}); await v.page.waitForTimeout(800);
      const left = await v.page.evaluate(() => localStorage.getItem("nosca.auth")).catch(() => "unread");
      check("(t2) …and the old address's own copy of it is cleared as the tab leaves, so a token the new address has since rotated is never handed over, or refreshed, again", left === null, String(left).slice(0, 80));
      await v.ctx.close();
    }
    {
      /* a session about to run out is not carried: on the way, either side would refresh it */
      const v = await visit(`http://${OLD}/install`, { init: seed(60) });
      check("(t3) a session within two minutes of its end is not carried — the tab arrives as it was, and signs in there", v.at === `https://${NEW}/install`, v.at);
      await v.ctx.close();
    }
    {
      /* a password-reset link the database still addresses to the old site carries its own token: it travels untouched */
      const v = await visit(`http://${OLD}/#access_token=from-email&expires_in=3600&refresh_token=x&token_type=bearer&type=recovery`, { init: seed(1800) });
      check("(t4) an email link's own token travels with it untouched, and the stored session is not sent in its place",
        v.at === `https://${NEW}/#access_token=from-email&expires_in=3600&refresh_token=x&token_type=bearer&type=recovery`, v.at);
      await v.ctx.close();
    }
    const LINK = "#access_token=from-email&expires_in=3600&refresh_token=x&token_type=bearer&type=recovery";
    {
      /* the same link while the new address is slow to answer, the old page's app up and running first. It read the link,
         kept a copy and cleared it from the address — and the copy was then handed on as a plain sign-in, so a reset never
         reached "set a new password", and a copy kept at the old address could later be refreshed against the new one's */
      const v = await visit(`http://${OLD}/${LINK}`, { fresh: "slow", user: true, wait: 3500 });
      check("(t5) an email link while the new address is slow arrives there whole — its own token and its type, nothing in its place", v.at === `https://${NEW}/${LINK}`, v.at);
      v.state.fresh = "wall";
      await v.page.goto(`http://${OLD}/`, { waitUntil: "domcontentloaded" }).catch(() => {}); await v.page.waitForTimeout(800);
      const left = await v.page.evaluate(() => localStorage.getItem("nosca.auth")).catch(() => "unread");
      check("(t5b) …and the old address kept no copy of the link's sign-in", left === null, String(left).slice(0, 80));
      await v.ctx.close();
    }
    {
      /* a join code while the new address is slow: the old page's app takes the code out of its own address as it starts */
      const v = await visit(`http://${OLD}/?join=QW7X2M`, { fresh: "slow", wait: 3500 });
      check("(t6) a join link while the new address is slow keeps its code: what is handed on is the page as it was opened, not as the app under the hop tidied it", v.at === `https://${NEW}/?join=QW7X2M`, v.at);
      await v.ctx.close();
    }
    {
      /* the new address does not answer: the link goes back in the address and the page opens on it again, once, and the
         app where it has always been takes it — the reset still reaches its own screen */
      const v = await visit(`http://${OLD}/${LINK}`, { fresh: "wall", user: true, wait: 4500 });
      const stored = await v.page.evaluate(() => { try { return JSON.parse(localStorage.getItem("nosca.auth") || "null"); } catch (e) { return null; } }).catch(() => null);
      const opened = v.asked.old.filter((p) => p === "/").length;
      const setPw = await v.page.getByText("Confirm password").count().catch(() => 0);
      check("(t7) an email link while the new address does not answer: the page opens on it again, once, and the app at the old address takes it — the reset's own screen",
        v.at.startsWith(`http://${OLD}/`) && !!stored && stored.access_token === "from-email" && opened === 2 && v.asked.fresh.length === 1 && setPw > 0,
        `${v.at} · stored ${stored && stored.access_token} · opened ${opened} · new asked ${JSON.stringify(v.asked.fresh)} · set password ${setPw}`);
      await v.page.screenshot({ path: path.join(outDir, "04-link-stays.png") });
      await v.ctx.close();
    }

    /* ---------- the built page itself ---------- */
    const { pathToFileURL } = require("url");
    const ps = await import(pathToFileURL(path.join(M.ROOT, "scripts/public-settings.mjs")).href);
    {
      const html = fs.readFileSync(path.join(distDir, "index.html"), "utf8");
      const hop = html.indexOf(OLD), bundle = html.search(/<script[^>]+type="module"/);
      check("(h) the hop is in the built page's head, ahead of the app's bundle, and goes to nosca.ie", hop > 0 && bundle > 0 && hop < bundle && html.includes(`var to = "https://${NEW}"`) && !html.includes(`var to = "https://${NETLIFY}"`), `hop ${hop} · bundle ${bundle}`);
      check("(h2) a build given its database does not forward its own address anywhere", !html.includes(ps.forwardScript()));
      /* the four places that name the app's address change together (a real domain, 12 December): the hop, the
         shell's links, the no-database forward and the functions' site check */
      const sp0 = await import(pathToFileURL(path.join(M.ROOT, "netlify/functions/lib/signpost.mjs")).href);
      const native = fs.readFileSync(path.join(M.ROOT, "src/lib/native.js"), "utf8");
      const origin = (/export const PUBLIC_ORIGIN = "([^"]+)"/.exec(native) || [])[1];
      check("(h3) the hop, the shell's PUBLIC_ORIGIN, the forward and the functions name one address, nosca.ie, and the same hosts",
        origin === `https://${NEW}` && ps.APP_HOST === NEW && sp0.APP_HOST === NEW && JSON.stringify(ps.APP_HOSTS) === JSON.stringify(sp0.APP_HOSTS)
          && sp0.APP_HOSTS.includes(NETLIFY) && html.includes(`var to = "${origin}"`),
        JSON.stringify({ origin, ps: ps.APP_HOSTS, sp: sp0.APP_HOSTS }));
    }

    /* ---------- the app's own site, built with no variables: its three public settings read off the first site's app ---------- */
    {
      const b64 = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
      const jwt = (claims) => `${b64({ alg: "HS256", typ: "JWT" })}.${b64(claims)}.c2lnbmF0dXJl`;
      const REF = "abcdefghijklmnopqrst", URL1 = `https://${REF}.supabase.co`;
      const ANON = jwt({ iss: "supabase", ref: REF, role: "anon", iat: 1, exp: 2 });
      const SERVICE = jwt({ iss: "supabase", ref: REF, role: "service_role", iat: 1, exp: 2 });
      const OTHER = jwt({ iss: "supabase", ref: "zyxwvutsrqponmlkjihg", role: "anon", iat: 1, exp: 2 });
      const VAPID = Buffer.concat([Buffer.from([4]), Buffer.alloc(64, 7)]).toString("base64url");
      const bundle = (key) => `const a="${URL1}",b="${key}";const v="${VAPID}";export{a,b,v};`;
      const got = ps.settingsFromScripts([bundle(ANON)]);
      check("(p) the address, the anon key and the push key are read off the app's own scripts",
        got && got.VITE_SUPABASE_URL === URL1 && got.VITE_SUPABASE_ANON_KEY === ANON && got.VITE_VAPID_PUBLIC_KEY === VAPID, JSON.stringify(got));
      check("(p2) a service key is never taken for the anon key — nothing is taken at all", ps.settingsFromScripts([bundle(SERVICE)]) === null);
      check("(p3) nor another project's anon key beside this project's address", ps.settingsFromScripts([bundle(OTHER)]) === null);
      check("(p4) a page whose scripts carry no database gives nothing", ps.settingsFromScripts(["const x=1;"]) === null && ps.settingsFromScripts([]) === null);
      const page = `<!doctype html><head><script type="module" crossorigin src="/assets/index-AbC123.js"></script><link rel="modulepreload" crossorigin href="/assets/vendor-XyZ.js"></head>`;
      check("(p5) the page's scripts are the module and its preloads", JSON.stringify(ps.scriptsOf(page)) === JSON.stringify(["/assets/index-AbC123.js", "/assets/vendor-XyZ.js"]), JSON.stringify(ps.scriptsOf(page)));
      const served = { "/": page, "/assets/index-AbC123.js": bundle(ANON), "/assets/vendor-XyZ.js": "export const z=0;" };
      const fetcher = async (u) => { const p = new URL(u).pathname; return p in served ? new Response(served[p], { status: 200 }) : new Response("no", { status: 404 }); };
      const site = await ps.settingsFromSite("https://first.example", fetcher);
      check("(p6) read from the first site the way a browser reads it", site && site.VITE_SUPABASE_ANON_KEY === ANON && site.VITE_SUPABASE_URL === URL1, JSON.stringify(site));
      const down = await ps.settingsFromSite("https://first.example", async () => { throw new Error("down"); });
      const gone = await ps.settingsFromSite("https://first.example", async () => new Response("no", { status: 404 }));
      check("(p7) a first site down or missing gives nothing, and never throws", down === null && gone === null);
      /* the address as it is usually pasted, and what counts as a database at all — the app's own site's functions were
         given one that would not parse; a build counting that as named would write /ready.png over an app that cannot start */
      check("(p10) an address is tidied as it is usually pasted: a bare host, a trailing slash, the REST endpoint",
        ps.cleanUrl("abc.supabase.co") === "https://abc.supabase.co" && ps.cleanUrl(" https://abc.supabase.co/ ") === "https://abc.supabase.co"
        && ps.cleanUrl("abc.supabase.co/rest/v1/") === "https://abc.supabase.co" && ps.cleanUrl("") === "" && ps.cleanUrl("http://localhost:54321") === "http://localhost:54321");
      check("(p11) a database is usable only as an http(s) address that parses with a key beside it",
        ps.usable("https://abc.supabase.co", "k") === true && ps.usable("abc.supabase.co", "k") === false && ps.usable("https://abc.supabase.co", "") === false
        && ps.usable("https://abc.supabase.co", "  ") === false && ps.usable("ftp://abc.supabase.co", "k") === false && ps.usable("", "k") === false && ps.usable(undefined, undefined) === false);
      /* never a secret in a bundle every visitor is handed: a service key under the anon key's name, a private push key under the public one's */
      const PRIVATE = Buffer.alloc(32, 9).toString("base64url");
      check("(p12) a secret named where the bundle reads it is caught — a service key, a secret key, a private push key — and the public ones pass",
        /service_role/.test(ps.secretNamed({ VITE_SUPABASE_ANON_KEY: SERVICE }) || "") && /secret key/.test(ps.secretNamed({ VITE_SUPABASE_ANON_KEY: "sb_secret_abc123" }) || "")
        && /private key/.test(ps.secretNamed({ VITE_VAPID_PUBLIC_KEY: PRIVATE }) || "")
        && ps.secretNamed({ VITE_SUPABASE_ANON_KEY: ANON, VITE_VAPID_PUBLIC_KEY: VAPID }) === null && ps.secretNamed({ VITE_SUPABASE_ANON_KEY: "mock" }) === null && ps.secretNamed({}) === null);
    }
    {
      /* a build with no database at the app's own address — any of them: nosca.ie, its www, its Netlify name — lands
         the person on the same page of the first site */
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
      const page = await ctx.newPage();
      await ctx.route("**/*", (r) => r.fulfill({ status: 204, body: "" }));
      const bare = `<!doctype html><html><head>${ps.forwardScript()}</head><body><div id="root"></div></body></html>`;
      for (const h of [NEW, `www.${NEW}`, NETLIFY]) await ctx.route(`https://${h}/**`, (r) => r.fulfill({ status: 200, contentType: "text/html", body: bare }));
      await ctx.route(`https://${OLD}/**`, (r) => r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><title>first</title><p>the app</p>` }));
      await ctx.route(`https://deploy-preview-159--${NETLIFY.replace(".netlify.app", "")}.netlify.app/**`, (r) => r.fulfill({ status: 200, contentType: "text/html", body: `<!doctype html><html><head>${ps.forwardScript()}</head><body>preview</body></html>` }));
      const landed = [];
      for (const h of [NEW, `www.${NEW}`, NETLIFY]) {
        await page.goto(`https://${h}/install?ref=card#steps`, { waitUntil: "domcontentloaded" }).catch(() => {}); await page.waitForTimeout(800);
        landed.push(page.url());
      }
      check("(p8) the app's own addresses, built with no database, send a person to the same page of the first site — nosca.ie, its www and the Netlify name alike, never a blank page",
        landed.every((u) => u === `https://${OLD}/install?ref=card#steps`), JSON.stringify(landed));
      await page.goto(`https://deploy-preview-159--nosca.netlify.app/`, { waitUntil: "domcontentloaded" }).catch(() => {}); await page.waitForTimeout(500);
      check("(p9) …and only those: a preview of the site stays where it is", page.url() === `https://deploy-preview-159--nosca.netlify.app/`, page.url());
      await ctx.close();
    }

    /* ---------- the daily digest runs on one site ---------- */
    {
      const sp = await import(pathToFileURL(path.join(M.ROOT, "netlify/functions/lib/signpost.mjs")).href);
      check("(i) the signpost is recognised by its site name", sp.isSignpost({ SITE_NAME: "nosca-pilot-2" }) === true);
      check("(i2) … by its address", sp.isSignpost({ URL: "https://nosca-pilot-2.netlify.app" }) === true);
      check("(i3) … and by the newer handler context", sp.isSignpost({}, { site: { name: "nosca-pilot-2", url: "https://nosca-pilot-2.netlify.app" } }) === true);
      check("(j) the app's own site is not the signpost, by any of its addresses", sp.isSignpost({ SITE_NAME: "nosca", URL: "https://nosca.netlify.app" }) === false
        && sp.isSignpost({ SITE_NAME: "nosca", URL: "https://nosca.ie" }) === false && sp.isSignpost({ URL: "https://nosca.ie" }) === false && sp.isSignpost({ URL: "https://www.nosca.ie" }) === false);
      check("(j2) a site that says nothing of itself is not the signpost, so a single site still sends", sp.isSignpost({}) === false && sp.isSignpost() === false);
      check("(j3) a name that merely contains the old one is not it", sp.isSignpost({ SITE_NAME: "nosca-pilot-22", URL: "https://my-nosca-pilot-2.netlify.app.example.com" }) === false);

      check("(j4) the app's own site is recognised by its name, its address and the newer handler context — and the signpost is not it",
        sp.isAppSite({ SITE_NAME: "nosca" }) === true && sp.isAppSite({ URL: "https://nosca.netlify.app" }) === true
        && sp.isAppSite({}, { site: { name: "nosca", url: "https://nosca.netlify.app" } }) === true
        && sp.isAppSite({ SITE_NAME: "nosca-pilot-2", URL: "https://nosca-pilot-2.netlify.app" }) === false && sp.isAppSite({}) === false);
      /* 12 December: with nosca.ie its domain, Netlify hands the app's site https://nosca.ie as URL (the newer context
         carries the same). Read by its Netlify name alone, a runtime that offers only the URL would take the app's site
         for "neither", and the summary would go out from both sites */
      check("(j5) …and by nosca.ie, its www and the newer context's domain, the URL Netlify hands a site with a domain of its own — never a look-alike",
        sp.isAppSite({ URL: "https://nosca.ie" }) === true && sp.isAppSite({ URL: "https://www.nosca.ie" }) === true && sp.isAppSite({ URL: "nosca.ie" }) === true
        && sp.isAppSite({}, { site: { url: "https://nosca.ie" } }) === true && sp.isAppSite({ SITE_NAME: "nosca", URL: "https://nosca.ie" }) === true
        && sp.isAppSite({ URL: "https://nosca.ie.example.com" }) === false && sp.isAppSite({ URL: "https://notnosca.ie" }) === false && sp.isAppSite({ URL: "https://nosca.ie.netlify.app" }) === false
        && sp.APP_HOST === NEW && sp.APP_ORIGINS.includes(`https://${NEW}`) && sp.APP_ORIGINS.includes(`https://www.${NEW}`) && sp.APP_ORIGINS.includes(`https://${NETLIFY}`));

      /* the function itself: exactly one site sends (24 November) — the first site, whose keys have always sent, and
         never the app's own, whose keys were there on the day of the move while its database address would not parse */
      const keep = { ...process.env };
      const realFetch = global.fetch; let fetched = 0;
      global.fetch = async () => { fetched += 1; return new Response("[]", { status: 200, headers: { "content-type": "application/json" } }); };
      try {
        Object.assign(process.env, { SUPABASE_URL: "https://mock.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "k", VITE_VAPID_PUBLIC_KEY: "BPcZ0cGqVZ1W0n4oFqVY2rXl2bq0c2p8iX0b0m3mQ3bq5h8t5x0d6y1o2m3n4b5v6c7x8z9a0s1d2f3g4h5j6k", VAPID_PRIVATE_KEY: "k", VAPID_SUBJECT: "mailto:help@nosca.ie", PUSH_WEBHOOK_SECRET: "s" });
        const digest = (await import(pathToFileURL(path.join(M.ROOT, "netlify/functions/digest.mjs")).href)).default;
        const run = async (site, url) => {
          fetched = 0;
          if (site) { process.env.SITE_NAME = site; process.env.URL = url; } else { delete process.env.SITE_NAME; delete process.env.URL; }
          const r = await digest(new Request(`${url || "https://example.netlify.app"}/.netlify/functions/digest`), {});
          return { status: r.status, body: await r.json().catch(() => ({})), fetched };
        };
        const a = await run("nosca-pilot-2", "https://nosca-pilot-2.netlify.app");
        check("(k) on the first site the digest goes on to its work — it is not skipped", a.body.skipped === undefined, `${a.status} ${JSON.stringify(a.body).slice(0, 160)}`);
        const b = await run("nosca", "https://nosca.netlify.app");
        check("(k2) on the app's own site it does nothing, whatever keys it holds: it answers 200 skipped and reads no row", b.status === 200 && /^the app's own site/.test(b.body.skipped || "") && b.fetched === 0, `${b.status} ${JSON.stringify(b.body)} · fetched ${b.fetched}`);
        const b2 = await run("nosca", "https://nosca.ie");
        /* the same site known by its URL alone: the domain Netlify hands it, with no name beside it */
        fetched = 0; process.env.URL = "https://nosca.ie"; delete process.env.SITE_NAME;
        const b3r = await digest(new Request("https://nosca.ie/.netlify/functions/digest"), {});
        const b3 = { status: b3r.status, body: await b3r.json().catch(() => ({})), fetched };
        check("(k2b) …and so at nosca.ie: by its name with the domain as URL, and by the domain alone — exactly one site still sends",
          b2.status === 200 && /^the app's own site/.test(b2.body.skipped || "") && b2.fetched === 0 && b3.status === 200 && /^the app's own site/.test(b3.body.skipped || "") && b3.fetched === 0,
          `${JSON.stringify(b2.body)} · ${JSON.stringify(b3.body)} · fetched ${b2.fetched}/${b3.fetched}`);
        const c = await run(null, null);
        check("(k3) a single site that says nothing of itself still sends", c.body.skipped === undefined, `${c.status} ${JSON.stringify(c.body).slice(0, 160)}`);
        delete process.env.SUPABASE_SERVICE_ROLE_KEY;
        const d = await run("nosca-pilot-2", "https://nosca-pilot-2.netlify.app");
        check("(k4) a site without the keys says so, answers 200 and reads nothing — it was a 500", d.status === 200 && /no keys/.test(d.body.skipped || "") && d.fetched === 0, `${d.status} ${JSON.stringify(d.body)}`);
        check("(k5) nothing asks the app's own site anything any more: no armed endpoint is shipped",
          !fs.existsSync(path.join(M.ROOT, "netlify/functions/armed.mjs")) && sp.appSiteArmed === undefined);
      } catch (e) {
        check("(k) the digest could be run both ways", false, String(e && e.message || e));
      } finally {
        global.fetch = realFetch;
        for (const k of Object.keys(process.env)) if (!(k in keep)) delete process.env[k];
        Object.assign(process.env, keep);
      }
    }
    /* ---------- the signpost's resub answers the app's own origins across sites, and no other ---------- */
    {
      const resub = (await import(pathToFileURL(path.join(M.ROOT, "netlify/functions/resub.mjs")).href)).default;
      const pre = async (origin) => { const r = await resub(new Request(`https://${OLD}/.netlify/functions/resub`, { method: "OPTIONS", headers: origin ? { origin } : {} })); return r.headers.get("access-control-allow-origin"); };
      const allowed = await Promise.all([`https://${NEW}`, `https://www.${NEW}`, `https://${NETLIFY}`].map(pre));
      const refused = await Promise.all(["https://nosca.ie.example.com", "https://example.com", `http://${NEW}`, null].map(pre));
      check("(q) the signpost's resub answers nosca.ie, its www and the Netlify name across sites, each with its own origin, and no other origin",
        allowed[0] === `https://${NEW}` && allowed[1] === `https://www.${NEW}` && allowed[2] === `https://${NETLIFY}` && refused.every((x) => x === null),
        JSON.stringify({ allowed, refused }));
    }
  } catch (e) {
    check("the script ran to the end", false, String(e && e.stack || e));
  } finally {
    await browser.close();
    M.stopServer(server);
    summary();
  }
})();
