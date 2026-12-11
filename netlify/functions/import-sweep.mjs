/* THE HOURLY SWEEP — a Netlify scheduled function (docs/import/SPEC.md;
 * the design of 11 December, part 3).
 *
 * Deleting a file is the server's job and nobody else's once its row has
 * gone. Two passes, every hour, with the service key:
 *
 * 1. THE IMPORT'S BATCHES. It asks the database which batches are due —
 *    finished or removed and touched since their last sweep, or left
 *    filling for a week — finishes a week-idle one with what is in (its one
 *    notice goes then), lists the batch's folder, and removes every file
 *    there that no lesson_media row names: Remove, one lesson, a coach's own
 *    delete, a cascade, Mark it up replacing an original, uploads never
 *    committed, files the server skipped. Then the batch is marked swept —
 *    last, so a touch since makes it due again — and a removed batch with
 *    nothing left goes.
 *
 * 2. EVERY FILE NO ROW NAMES (11 December). A deleted lesson's files, a
 *    deleted account's, an import whose batch row has gone, a picture of an
 *    account that is gone: the database deletes an account in one go and
 *    leaves the files to this (the app deleting them first lost every
 *    player's clips when the connection dropped between the two). It lists
 *    every account's folder in "media" and "avatars", and every folder under
 *    import/ whose batch row has gone, a thousand at a time, asks the
 *    database which of the files a row still names (sweep_named: a lesson's
 *    file, a clip's poster, the picture a profile shows) and removes the
 *    rest in hundreds — only a file two days old or more (the outbox's files
 *    on a phone land well inside that) and never one it cannot date. A
 *    folder that is not an account's, a folder deeper than a lesson's, a
 *    name that starts with a dot and an import folder whose batch is still
 *    there (the first pass's) are left alone. A pass the function's ceiling
 *    cuts short says so, and the next hour starts at another folder.
 *
 * Storage is deleted through the Storage API only, never from SQL. It logs
 * counts, never a path.
 *
 * One database is swept once an hour, not twice: like digest.mjs it runs
 * on the first site, whose service key has done every server job there
 * has been, and returns at once on the app's own site (lib/signpost.mjs);
 * a single site built from this repository sweeps.
 */
import { json, projectUrl, restHeaders } from "./lib/push-shared.mjs";
import { isAppSite } from "./lib/signpost.mjs";

export const config = { schedule: "17 * * * *" };
const PAGE = 1000, CHUNK = 100;
/* a file younger than this is left, whatever names it: a phone's outbox, a row written a moment after its upload */
export const HOLD_MS = 48 * 3600 * 1000;
/* the second pass stops listing here; a scheduled function has a ceiling, and the import's pass came first */
const BUDGET_MS = 20000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
/* the newest date Storage gives a file; none is no date, and a file with no date is never deleted */
const dated = (f) => Math.max(Date.parse(f && f.created_at) || 0, Date.parse(f && f.updated_at) || 0);

export function makeSweep({ fetch: doFetch = (...a) => fetch(...a), env = process.env, log = (...a) => console.log(...a), now = () => Date.now(), budgetMs = BUDGET_MS } = {}) {
  const base = () => projectUrl(env);
  const rpc = async (fn, args) => {
    const r = await doFetch(`${base()}/rest/v1/rpc/${fn}`, { method: "POST", headers: restHeaders(env.SUPABASE_SERVICE_ROLE_KEY), body: JSON.stringify(args || {}) });
    if (!r.ok) throw new Error(`${fn} ${r.status}`);
    const t = await r.text(); return t ? JSON.parse(t) : null;
  };
  /* one level of a folder, a thousand at a time until a short page: files carry an id, folders none */
  const listLevel = async (bucket, prefix) => {
    const out = [];
    for (let offset = 0; ; offset += PAGE) {
      const r = await doFetch(`${base()}/storage/v1/object/list/${bucket}`, { method: "POST", headers: restHeaders(env.SUPABASE_SERVICE_ROLE_KEY),
        body: JSON.stringify({ prefix, limit: PAGE, offset, sortBy: { column: "name", order: "asc" } }) });
      if (!r.ok) throw new Error(`list ${r.status}`);
      const page = await r.json();
      for (const f of page || []) if (f && f.name) out.push(f);
      if (!page || page.length < PAGE) return out;
    }
  };
  const remove = async (bucket, paths) => {
    for (let i = 0; i < paths.length; i += CHUNK) {
      const r = await doFetch(`${base()}/storage/v1/object/${bucket}`, { method: "DELETE", headers: restHeaders(env.SUPABASE_SERVICE_ROLE_KEY), body: JSON.stringify({ prefixes: paths.slice(i, i + CHUNK) }) });
      if (!r.ok) throw new Error(`remove ${r.status}`);
    }
  };

  /* ---- the first pass: the import's due batches ---- */
  const batchPass = async (out) => {
    const due = (await rpc("import_sweep_due")) || [];
    out.due = due.length;
    for (const b of due) {
      /* a batch filling is swept only once it is finished: touched since it was found, it is left alone */
      if (b.status === "adding") { const st = await rpc("import_expire", { p_id: b.id }); if (!st) continue; out.expired += 1; }
      const refs = new Set((await rpc("import_refs", { p_id: b.id })) || []);
      const files = (await listLevel("media", `import/${b.id}/`)).filter((f) => f.id !== null).map((f) => `import/${b.id}/${f.name}`);
      /* a file's small poster (<path>.jpg) lives as long as the file a lesson names */
      const gone = files.filter((p) => !refs.has(p) && !(p.endsWith(".jpg") && refs.has(p.slice(0, -4))));
      await remove("media", gone);
      out.removed += gone.length;
      await rpc("import_swept", { p_id: b.id });
      out.swept += 1;
    }
  };

  /* ---- the second pass: every file no row names ---- */
  const orphanPass = async (out, deadline) => {
    const t = now();
    const waiting = [];          // old enough, not yet asked about
    const flush = async (bucket) => {
      while (waiting.length) {
        const ask = waiting.splice(0, PAGE);
        const named = new Set((await rpc("sweep_named", { p_bucket: bucket, p_paths: ask })) || []);
        const gone = ask.filter((p) => !named.has(p));
        out.kept += ask.length - gone.length;
        await remove(bucket, gone);
        out.orphaned += gone.length;
      }
    };
    /* a folder's files, and its folders while `depth` allows: an account's own (1), a lesson's in it (2) */
    const walk = async (bucket, prefix, depth) => {
      if (now() > deadline) { out.partial = true; return; }
      out.listed += 1;
      for (const f of await listLevel(bucket, prefix)) {
        if (f.name.startsWith(".")) continue;
        if (f.id === null) { if (depth < 2) await walk(bucket, `${prefix}${f.name}/`, depth + 1); continue; }
        const at = dated(f);
        if (!at || t - at < HOLD_MS) { out.young += 1; continue; }
        waiting.push(`${prefix}${f.name}`);
        if (waiting.length >= PAGE) await flush(bucket);
      }
    };
    for (const bucket of ["media", "avatars"]) {
      const roots = (await listLevel(bucket, "")).filter((f) => f.id === null).map((f) => f.name).sort();
      /* the hour says where to start, so a pass the ceiling cut short goes on elsewhere next time */
      const at = roots.length ? Math.floor(t / 3600000) % roots.length : 0;
      for (const top of [...roots.slice(at), ...roots.slice(0, at)]) {
        if (out.partial) break;
        if (bucket === "media" && top === "import") {
          /* a batch's folder is the first pass's while its row is there; once the row has gone, it is this one's */
          const ids = (await listLevel("media", "import/")).filter((f) => f.id === null && UUID.test(f.name)).map((f) => f.name);
          const live = new Set(ids.length ? ((await rpc("sweep_batches", { p_ids: ids })) || []) : []);
          for (const id of ids) { if (!live.has(id)) await walk("media", `import/${id}/`, 2); if (out.partial) break; }
          continue;
        }
        if (!UUID.test(top)) continue;
        await walk(bucket, `${top}/`, 1);
      }
      await flush(bucket);
      if (out.partial) break;
    }
  };

  return async (_req, context) => {
    if (isAppSite(env, context)) return json({ skipped: "the app's own site: the first site sweeps" });
    if (!env.SUPABASE_URL || !env.SUPABASE_SERVICE_ROLE_KEY) return json({ skipped: "no database keys on this site" });
    const out = { due: 0, expired: 0, removed: 0, swept: 0, listed: 0, kept: 0, young: 0, orphaned: 0, partial: false };
    const deadline = now() + budgetMs;
    const errors = [];
    const quiet = (e) => String((e && e.message) || e).replace(/(import\/|[0-9a-f]{8}-)\S+/g, "…");
    try { await batchPass(out); } catch (e) { errors.push(quiet(e)); }
    try { await orphanPass(out, deadline); } catch (e) { errors.push(quiet(e)); }
    log("import-sweep", JSON.stringify(errors.length ? { ...out, error: errors.join("; ") } : out));
    return errors.length ? json({ ...out, error: true }, 500) : json(out);
  };
}

export default makeSweep();
