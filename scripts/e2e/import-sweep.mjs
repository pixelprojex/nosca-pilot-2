#!/usr/bin/env node
/* THE HOURLY SWEEP, WITHOUT A NETWORK.
 *
 *   node scripts/e2e/import-sweep.mjs
 *
 * netlify/functions/import-sweep.mjs is built with makeSweep({ fetch, env,
 * log, now, budgetMs }): fetch here is a little Supabase — the sweep's
 * functions (import_sweep_due, import_expire, import_refs, import_swept,
 * sweep_named, sweep_batches) answering as nosca.sql's do, and the Storage
 * API's list (one level of a folder, files with their dates, folders with
 * none) and delete over two in-memory buckets — so the test reads exactly
 * which calls were made, in which order, and what was removed.
 *
 * The first pass is the import's batches (11 November); the second, every
 * file no row names in every account's folder and every import folder whose
 * batch row has gone, two days old or more (11 December).
 */
import { makeSweep, HOLD_MS } from "../../netlify/functions/import-sweep.mjs";

let pass = 0, fail = 0;
const check = (name, ok, got) => { if (ok) { pass++; console.log("PASS ", name); } else { fail++; console.log("FAIL ", name, got === undefined ? "" : ` — ${JSON.stringify(got).slice(0, 300)}`); } };
const ENV = { SUPABASE_URL: "https://mock.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "service-role" };
const B1 = "11111111-1111-4111-8111-111111111111";
const B2 = "22222222-2222-4222-8222-222222222222";
const name = (i) => `${String(i).padStart(8, "0")}-0000-4000-8000-000000000000.mp4`;
const NOW = Date.parse("2026-12-11T15:17:00Z");
const OLD = new Date(NOW - 30 * 86400000).toISOString();          // a month ago
const RECENT = new Date(NOW - 3 * 3600000).toISOString();         // three hours ago

/* a world: the batches due, the files in the buckets (each with the date Storage keeps), the paths a row still
   names, and the batch rows still there */
function world({ due = [], files = {}, refs = {}, expire = {}, failDelete = false, env = ENV, objects = [], named = [], live = null, now = NOW, budgetMs } = {}) {
  const calls = [];
  const store = { media: new Map(), avatars: new Map() };
  for (const [id, n] of Object.entries(files)) for (let i = 0; i < n; i++) store.media.set(`import/${id}/${name(i)}`, { created_at: OLD });
  for (const o of objects) store[o.bucket || "media"].set(o.path, { created_at: o.created_at === undefined ? OLD : o.created_at, updated_at: o.updated_at || null });
  const namedSet = new Set(named);
  /* a batch row is there for every batch with files or due, unless the world says which are */
  const liveSet = new Set(live || [...Object.keys(files), ...due.map((b) => b.id)]);
  const ok = (body) => new Response(body === undefined ? "" : JSON.stringify(body), { status: 200, headers: { "content-type": "application/json" } });
  const fetch = async (url, init = {}) => {
    const u = new URL(String(url)); const body = init.body ? JSON.parse(init.body) : {};
    calls.push({ path: u.pathname, method: init.method, body, auth: init.headers && (init.headers.Authorization || init.headers.authorization), apikey: init.headers && init.headers.apikey });
    if (u.pathname === "/rest/v1/rpc/import_sweep_due") return ok(due);
    if (u.pathname === "/rest/v1/rpc/import_expire") return ok(expire[body.p_id] === undefined ? "done" : expire[body.p_id]);
    if (u.pathname === "/rest/v1/rpc/import_refs") return ok(refs[body.p_id] || []);
    if (u.pathname === "/rest/v1/rpc/import_swept") return ok();
    /* sweep_named, as nosca.sql's: a lesson's file, or a .jpg beside one (its poster); a profile's picture */
    if (u.pathname === "/rest/v1/rpc/sweep_named") return ok((body.p_paths || []).filter((p) => namedSet.has(p) || (body.p_bucket === "media" && p.endsWith(".jpg") && namedSet.has(p.slice(0, -4)))));
    if (u.pathname === "/rest/v1/rpc/sweep_batches") return ok((body.p_ids || []).filter((id) => liveSet.has(id)));
    const listing = /^\/storage\/v1\/object\/list\/(media|avatars)$/.exec(u.pathname);
    if (listing) {
      const b = store[listing[1]]; const pre = body.prefix || ""; const seen = new Map();
      for (const [p, f] of b) {
        if (!p.startsWith(pre)) continue;
        const [head, ...more] = p.slice(pre.length).split("/");
        if (!head) continue;
        if (more.length) { if (!seen.has(head)) seen.set(head, { name: head, id: null, created_at: null, updated_at: null }); }
        else seen.set(head, { name: head, id: "x", created_at: f.created_at, updated_at: f.updated_at });
      }
      const all = [...seen.values()].sort((a, c) => (a.name < c.name ? -1 : a.name > c.name ? 1 : 0));
      return ok(all.slice(body.offset, body.offset + body.limit));
    }
    const del = /^\/storage\/v1\/object\/(media|avatars)$/.exec(u.pathname);
    if (del && init.method === "DELETE") {
      if (failDelete) return new Response("{}", { status: 500 });
      for (const p of body.prefixes) store[del[1]].delete(p);
      return ok(body.prefixes.map((p) => ({ name: p })));
    }
    return new Response("{}", { status: 404 });
  };
  const logs = [];
  const sweep = makeSweep({ fetch, env, log: (...a) => logs.push(a.join(" ")), now: () => now, ...(budgetMs === undefined ? {} : { budgetMs }) });
  const bucket = { get size() { return store.media.size; }, has: (p) => store.media.has(p), [Symbol.iterator]: () => store.media.keys() };
  return { calls, bucket, store, logs, run: async (context) => { const r = await sweep(new Request("https://x/.netlify/functions/import-sweep", { method: "POST" }), context); return { status: r.status, body: await r.json() }; } };
}
/* the first pass's calls: everything before the second pass lists a bucket's top */
const firstPass = (w) => { const i = w.calls.findIndex((c) => /\/list\//.test(c.path) && c.body.prefix === ""); return i < 0 ? w.calls : w.calls.slice(0, i); };
const batchLists = (w, id) => w.calls.filter((c) => c.path.endsWith("/list/media") && c.body.prefix === `import/${id}/`);

{
  const app = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 }, env: { ...ENV, SITE_NAME: "nosca" } });
  const r = await app.run();
  const byUrl = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 }, env: { ...ENV, URL: "https://nosca.netlify.app" } });
  const r2 = await byUrl.run();
  const byCtx = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 } });
  const r3 = await byCtx.run({ site: { name: "nosca", url: "https://nosca.netlify.app" } });
  check("on the app's own site it does nothing at all, by its name, its address or the handler's context", [r, r2, r3].every((x) => x.status === 200 && x.body.skipped) && !app.calls.length && !byUrl.calls.length && !byCtx.calls.length, [r, r2, r3]);
  /* 12 December: the app's site answers at nosca.ie, the URL Netlify hands a site with a domain of its own */
  const byDomain = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 }, env: { ...ENV, URL: "https://nosca.ie" } });
  const rd = await byDomain.run();
  const byDomainCtx = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 } });
  const rdc = await byDomainCtx.run({ site: { url: "https://www.nosca.ie" } });
  check("…and at nosca.ie, by the domain as URL or in the handler's context: exactly one site sweeps", [rd, rdc].every((x) => x.status === 200 && x.body.skipped) && !byDomain.calls.length && !byDomainCtx.calls.length, [rd, rdc]);
  const first = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 }, env: { ...ENV, SITE_NAME: "nosca-pilot-2", URL: "https://nosca-pilot-2.netlify.app" } });
  const rf = await first.run();
  const single = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 }, env: { ...ENV, SITE_NAME: "nosca-coach" } });
  const rs = await single.run();
  check("the first site sweeps, and so does a single site", rf.body.removed === 3 && rs.body.removed === 3 && first.bucket.size === 0 && single.bucket.size === 0, [rf, rs]);
}
{
  const w = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 3 }, env: { SUPABASE_URL: "https://mock.supabase.co" } });
  const r = await w.run();
  check("without the service key it says so and asks nothing", r.body.skipped && !w.calls.length, r);
}
{
  const w = world({ due: [], files: { [B1]: 3 } });
  const r = await w.run();
  check("nothing due: one question of the batches, none of them asked about, nothing removed — the batch's folder is the first pass's while its row is there",
    w.calls[0].path === "/rest/v1/rpc/import_sweep_due" && !w.calls.some((c) => /import_expire|import_refs|import_swept/.test(c.path)) && !batchLists(w, B1).length
    && r.status === 200 && r.body.due === 0 && r.body.removed === 0 && r.body.orphaned === 0 && w.bucket.size === 3, r);
  check("every call carries the service key", w.calls.every((c) => c.apikey === "service-role" && /^Bearer service-role$/.test(c.auth || "")), w.calls[0]);
}
{
  const w = world({ due: [{ id: B1, status: "adding" }], files: { [B1]: 4 }, refs: { [B1]: [`import/${B1}/${name(0)}`, `import/${B1}/${name(1)}`] } });
  const r = await w.run();
  const order = w.calls.map((c) => c.path.replace(/^\/rest\/v1\/rpc\/|^\/storage\/v1\/object\//, ""));
  check("an idle batch is finished first, then swept", order[1] === "import_expire" && w.calls[1].body.p_id === B1 && r.body.expired === 1 && r.body.removed === 2 && w.bucket.has(`import/${B1}/${name(0)}`) && !w.bucket.has(`import/${B1}/${name(2)}`), { order, r });
  const t = world({ due: [{ id: B1, status: "adding" }], files: { [B1]: 4 }, expire: { [B1]: null } });
  const rt = await t.run();
  check("a batch touched since it was found is not expired and nothing of it is removed", rt.body.expired === 0 && rt.body.removed === 0 && t.bucket.size === 4 && !batchLists(t, B1).length && !t.calls.some((c) => /import_swept|import_refs/.test(c.path)), rt);
}
{
  const refs = Array.from({ length: 20 }, (_, i) => `import/${B1}/${name(i * 10)}`);
  const w = world({ due: [{ id: B1, status: "removed" }, { id: B2, status: "done" }], files: { [B1]: 250, [B2]: 2 }, refs: { [B1]: refs, [B2]: [`import/${B2}/${name(0)}`, `import/${B2}/${name(1)}`] } });
  const r = await w.run();
  const dels = w.calls.filter((c) => c.method === "DELETE");
  const b1 = dels.filter((c) => c.body.prefixes.every((p) => p.includes(B1)));
  const sweptAt = w.calls.findIndex((c) => c.path.endsWith("import_swept") && c.body.p_id === B1);
  const lastDel = w.calls.map((c, i) => (c.method === "DELETE" && c.body.prefixes[0].includes(B1) ? i : -1)).filter((i) => i >= 0).pop();
  check("only the unreferenced are removed: 230 of 250, the 20 named kept", r.body.removed === 230 && refs.every((p) => w.bucket.has(p)) && [...w.bucket].filter((p) => p.includes(B1)).length === 20, r);
  check("a hundred at a time", b1.length === 3 && b1[0].body.prefixes.length === 100 && b1[1].body.prefixes.length === 100 && b1[2].body.prefixes.length === 30, b1.map((c) => c.body.prefixes.length));
  check("import_swept comes last for each batch, after its every removal", sweptAt > lastDel && w.calls.filter((c) => c.path.endsWith("import_swept")).length === 2, { sweptAt, lastDel });
  check("a batch whose files are all named loses none", [...w.bucket].filter((p) => p.includes(B2)).length === 2 && !dels.some((c) => c.body.prefixes.some((p) => p.includes(B2))));
  const fp = firstPass(w);
  check("the first pass asks for nothing outside a batch's own folder", fp.filter((c) => c.path.endsWith("/list/media")).every((c) => /^import\/[0-9a-f-]{36}\/$/.test(c.body.prefix))
    && fp.filter((c) => c.method === "DELETE").every((c) => c.body.prefixes.every((p) => /^import\/[0-9a-f-]{36}\/[^/]+$/.test(p))) && fp.length < w.calls.length);
}
{
  const w = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 1000 } });
  const r = await w.run();
  const lists = batchLists(w, B1);
  check("a page of exactly 1,000 asks for the next, and all 1,000 go", lists.length === 2 && lists[0].body.limit === 1000 && lists[1].body.offset === 1000 && r.body.removed === 1000 && w.bucket.size === 0, { lists: lists.map((c) => c.body), r });
  const w2 = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 1005 }, refs: { [B1]: [`import/${B1}/${name(1004)}`] } });
  const r2 = await w2.run();
  check("1,005 files over two pages: 1,004 removed, the one named kept", r2.body.removed === 1004 && w2.bucket.size === 1 && w2.bucket.has(`import/${B1}/${name(1004)}`), r2);
}
{
  const w = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 5 }, failDelete: true });
  const r = await w.run();
  check("a refused removal is a 500 and the batch is not marked swept, so the next hour finds it again", r.status === 500 && !w.calls.some((c) => c.path.endsWith("import_swept")), r);
  check("the log holds counts, never a path", w.logs.length === 1 && !/import\/[0-9a-f]/.test(w.logs.join("")) && /"due":1/.test(w.logs[0]), w.logs);
  const ok = world({ due: [{ id: B1, status: "done" }], files: { [B1]: 5 } }); await ok.run();
  check("a clean run logs its counts in one line", ok.logs.length === 1 && /"removed":5/.test(ok.logs[0]) && !/import\//.test(ok.logs[0]), ok.logs);
}

/* ================================================================ THE SECOND PASS: EVERY FILE NO ROW NAMES */
const K = "aaaaaaaa-0000-4000-8000-00000000000a", P = "bbbbbbbb-0000-4000-8000-00000000000b";
const L1 = "1e000000-0000-4000-8000-000000000001", L2 = "1e000000-0000-4000-8000-000000000002";
const GONE = "33333333-3333-4333-8333-333333333333", LIVE = "44444444-4444-4444-8444-444444444444";
{
  const objects = [
    { path: `${K}/${L1}/1-clip.mp4` },                       // a lesson names it
    { path: `${K}/${L1}/1-clip.mp4.jpg` },                   // …and this is its poster
    { path: `${K}/${L2}/2-clip.mp4` },                       // its lesson has gone: a month old, nobody names it
    { path: `${K}/${L2}/2-clip.mp4.jpg` },                   // …and its poster
    { path: `${K}/${L2}/3-new.mp4`, created_at: RECENT },    // nobody names it yet: three hours old (the outbox, a row about to be written)
    { path: `${K}/${L2}/4-undated.mp4`, created_at: null },  // Storage gives no date: never deleted
    { path: `${K}/${L2}/5-yesterday.mp4`, created_at: new Date(NOW - HOLD_MS + 60000).toISOString() },   // a minute short of two days
    { path: `${K}/stray.mp4` },                              // a file straight in an account's folder, nobody's
    { path: `${K}/${L2}/deep/6-deeper.mp4` },                // deeper than a lesson's folder: not ours to judge
    { path: `${K}/${L2}/.emptyFolderPlaceholder` },          // the dashboard's own placeholder
    { path: "branding/logo.png" },                           // not an account's folder at all
    { path: `${P}/${L1}/7-sent.mp4` },                       // a parent's clip for a child, still named by the child's lesson
    { path: `import/${GONE}/a.mp4` },                        // a batch whose row has gone: nobody names it
    { path: `import/${GONE}/b.mp4` },                        // …a lesson still names this one (its coach deleted, the player kept it)
    { path: `import/${GONE}/c.mp4`, created_at: RECENT },    // …and this one is young
    { path: `import/${LIVE}/d.mp4` },                        // a batch still there: the first pass's, never listed here
    { bucket: "avatars", path: `${K}/avatar-1.jpg` },        // the picture a profile shows
    { bucket: "avatars", path: `${K}/avatar-0.jpg` },        // the one it replaced, a month ago
    { bucket: "avatars", path: `${P}/avatar-9.jpg`, created_at: RECENT },   // a deleted account's, three hours old: left for now
  ];
  const named = [`${K}/${L1}/1-clip.mp4`, `${P}/${L1}/7-sent.mp4`, `import/${GONE}/b.mp4`, `${K}/avatar-1.jpg`];
  const w = world({ objects, named, live: [LIVE] });
  const r = await w.run();
  const removed = w.calls.filter((c) => c.method === "DELETE").flatMap((c) => c.body.prefixes.map((p) => `${c.path.split("/").pop()}:${p}`)).sort();
  const want = [`avatars:${K}/avatar-0.jpg`, `media:${K}/${L2}/2-clip.mp4`, `media:${K}/${L2}/2-clip.mp4.jpg`, `media:${K}/stray.mp4`, `media:import/${GONE}/a.mp4`].sort();
  check("the second pass removes exactly the files no row names that are two days old: a gone lesson's clip and its poster, a stray in an account's folder, a gone batch's file, a replaced picture",
    JSON.stringify(removed) === JSON.stringify(want) && r.status === 200 && r.body.orphaned === 5 && !r.body.partial, { removed, r: r.body });
  const asked = w.calls.filter((c) => c.path.endsWith("/rpc/sweep_named")).flatMap((c) => c.body.p_paths);
  check("…and keeps every file a row names (a lesson's file, its poster, a parent's clip for a child, a gone batch's file a lesson still names, the picture a profile shows), asked of the database first",
    [`${K}/${L1}/1-clip.mp4`, `${K}/${L1}/1-clip.mp4.jpg`, `${P}/${L1}/7-sent.mp4`, `import/${GONE}/b.mp4`].every((p) => w.store.media.has(p) && asked.includes(p)) && w.store.avatars.has(`${K}/avatar-1.jpg`) && r.body.kept === 5, { asked, kept: r.body.kept });
  check("…never a file under two days old or one Storage gives no date — they are not even asked about",
    [`${K}/${L2}/3-new.mp4`, `${K}/${L2}/4-undated.mp4`, `${K}/${L2}/5-yesterday.mp4`, `import/${GONE}/c.mp4`].every((p) => w.store.media.has(p) && !asked.includes(p)) && w.store.avatars.has(`${P}/avatar-9.jpg`) && r.body.young === 5, r.body);
  const lists = w.calls.filter((c) => /\/list\//.test(c.path)).map((c) => c.body.prefix);
  check("…and leaves alone what it cannot judge: a folder deeper than a lesson's, a dot-file, a folder that is no account's, an import folder whose batch is still there (never listed)",
    w.store.media.has(`${K}/${L2}/deep/6-deeper.mp4`) && w.store.media.has(`${K}/${L2}/.emptyFolderPlaceholder`) && w.store.media.has("branding/logo.png") && w.store.media.has(`import/${LIVE}/d.mp4`)
      && !lists.includes(`${K}/${L2}/deep/`) && !lists.includes("branding/") && !lists.includes(`import/${LIVE}/`) && lists.includes(`import/${GONE}/`), lists);
  check("…and the import folders are asked about by their batch ids, once", w.calls.filter((c) => c.path.endsWith("/rpc/sweep_batches")).length === 1
    && JSON.stringify(w.calls.find((c) => c.path.endsWith("/rpc/sweep_batches")).body.p_ids.sort()) === JSON.stringify([GONE, LIVE].sort()));
}
{
  /* a thousand and five files in one lesson's folder, every hundredth still named */
  const objects = Array.from({ length: 1005 }, (_, i) => ({ path: `${K}/${L2}/${name(i)}` }));
  const named = objects.filter((_, i) => i % 100 === 0).map((o) => o.path);
  const w = world({ objects, named });
  const r = await w.run();
  const lists = w.calls.filter((c) => c.path.endsWith("/list/media") && c.body.prefix === `${K}/${L2}/`);
  const asks = w.calls.filter((c) => c.path.endsWith("/rpc/sweep_named"));
  const dels = w.calls.filter((c) => c.method === "DELETE");
  check("1,005 files in a folder: listed a thousand at a time, asked about a thousand at a time, removed a hundred at a time — 994 gone, the 11 named kept",
    lists.length === 2 && lists[1].body.offset === 1000 && asks.length === 2 && asks.every((c) => c.body.p_paths.length <= 1000)
      && dels.every((c) => c.body.prefixes.length <= 100) && r.body.orphaned === 994 && w.store.media.size === 11 && named.every((p) => w.store.media.has(p)), { lists: lists.length, asks: asks.length, r: r.body });
}
{
  /* the ceiling: with no time left the second pass lists nothing more and says it stopped; the next hour starts elsewhere */
  const objects = [{ path: `${K}/${L2}/2-clip.mp4` }, { path: `${P}/${L2}/8-clip.mp4` }];
  const w = world({ objects, budgetMs: -1 });
  const r = await w.run();
  check("a pass the function's ceiling cuts short removes nothing it has not judged, and says it stopped", r.status === 200 && r.body.partial === true && r.body.orphaned === 0 && w.store.media.size === 2, r.body);
  const firstAccount = (hourShift) => { const x = world({ objects, now: NOW + hourShift * 3600000 }); return x.run().then(() => x.calls.find((c) => c.path.endsWith("/list/media") && /^[0-9a-f-]{36}\/$/.test(c.body.prefix)).body.prefix); };
  const [h0, h1] = [await firstAccount(0), await firstAccount(1)];
  check("the hour says which account's folder comes first, so a pass cut short goes on elsewhere the next hour", h0 !== h1 && [h0, h1].sort().join() === [`${K}/`, `${P}/`].sort().join(), [h0, h1]);
}
{
  const objects = [{ path: `${K}/${L2}/2-clip.mp4` }];
  const w = world({ objects, failDelete: true });
  const r = await w.run();
  check("a refused removal in the second pass is a 500, its file left for the next hour, and the log names no path", r.status === 500 && w.store.media.has(`${K}/${L2}/2-clip.mp4`)
    && w.logs.length === 1 && !new RegExp(K).test(w.logs[0]) && !/clip/.test(w.logs[0]), { r, logs: w.logs });
}
console.log(`\nimport-sweep: ${pass}/${pass + fail} passed`);
