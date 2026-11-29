/* A VOICE NOTE INTO WORDS — a Netlify function (docs/import/SPEC.md, "Voice notes").
 *
 * The phone sends one of the coach's voice notes from a chat it is
 * importing; this hands it to a speech-to-text service and answers its
 * words. Nothing is kept here: the words go back to the phone, which puts
 * them in the day it sorts and on the file's own row.
 *
 * GET  (no sign-in) { ready, via } — ready only with a speech key, the
 *      database's address and its service key all set; via is the host
 *      of the service that would be asked.
 * POST the audio's bytes as the body, 4 MB at most; authorization: the
 *      person's own bearer; x-nosca-player: who the import is for;
 *      x-nosca-ext: opus · ogg · m4a · mp3. Checked in the sorter's order:
 *      no key → unavailable · no bearer → 401 · a header that is not what
 *      it should be → 400 · too big → 413 skip · the address's bucket →
 *      busy · the gate (import_gate, AS THE USER) → 401 · 403 · over ·
 *      then one call to the service, inside this function's deadline.
 * What is logged: the size, the service's status, the time. Never a word.
 *
 * Environment: GROQ_API_KEY (whisper-large-v3-turbo) or OPENAI_API_KEY
 * (gpt-4o-mini-transcribe; OPENAI_BASE_URL honoured) — Functions only,
 * never VITE_; NOSCA_VOICE_URL and NOSCA_VOICE_MODEL override either;
 * SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, NOSCA_FN_LIMIT_MS.
 */
import { json, projectUrl } from "./lib/push-shared.mjs";

export const MAX_BYTES = 4 * 1024 * 1024;
export const TEXT_MAX = 4000;
export const BUCKET_PER_MINUTE = 90;
/* the name tells the service what the file is: WhatsApp's .opus is Ogg Opus, and is refused under its own extension */
export const FILE_OF = { opus: ["voice.ogg", "audio/ogg"], ogg: ["voice.ogg", "audio/ogg"], m4a: ["voice.m4a", "audio/mp4"], mp3: ["voice.mp3", "audio/mpeg"] };

export function providerOf(env) {
  const url = env.NOSCA_VOICE_URL, model = env.NOSCA_VOICE_MODEL;
  if (env.GROQ_API_KEY) return { key: env.GROQ_API_KEY, url: url || "https://api.groq.com/openai/v1/audio/transcriptions", model: model || "whisper-large-v3-turbo" };
  if (env.OPENAI_API_KEY) return { key: env.OPENAI_API_KEY, url: url || `${String(env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "")}/audio/transcriptions`, model: model || "gpt-4o-mini-transcribe" };
  return null;
}
export const cleanText = (s) => String(s == null ? "" : s).replace(/\s+/g, " ").trim().slice(0, TEXT_MAX);

const BEARER = /^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/* makeHandler({ fetch, now, env }) — the node tests inject all three */
export function makeHandler({ fetch: doFetch = (...a) => fetch(...a), now = () => Date.now(), env = process.env, log = (...a) => console.log(...a) } = {}) {
  const buckets = new Map();
  const take = (ip) => {
    const t = now(), b = buckets.get(ip) || { n: BUCKET_PER_MINUTE, at: t };
    b.n = Math.min(BUCKET_PER_MINUTE, b.n + ((t - b.at) / 60000) * BUCKET_PER_MINUTE); b.at = t;
    if (b.n < 1) { buckets.set(ip, b); return false; }
    b.n -= 1; buckets.set(ip, b); return true;
  };
  return async (req) => {
    const started = now(); const p = providerOf(env);
    const set = !!(p && env.SUPABASE_URL && env.SUPABASE_SERVICE_ROLE_KEY);
    /* via: which service would be asked — its host, never a key */
    if (req.method === "GET") return json({ ready: set, via: set ? new URL(p.url).host : null });
    if (req.method !== "POST") return json({ status: "failed" }, 405);
    try {
      if (!set) return json({ status: "unavailable" });
      const auth = req.headers.get("authorization") || "";
      if (!BEARER.test(auth)) return json({ status: "failed" }, 401);
      const player = req.headers.get("x-nosca-player") || "";
      const file = FILE_OF[String(req.headers.get("x-nosca-ext") || "").toLowerCase()];
      if (!UUID.test(player) || !file) return json({ status: "failed" }, 400);
      const said = Number(req.headers.get("content-length"));
      if (Number.isFinite(said) && said > MAX_BYTES) return json({ status: "skip" }, 413);
      const ip = req.headers.get("x-nf-client-connection-ip") || "unknown";
      if (!take(ip)) return json({ status: "busy", retryAfter: 30 });
      const bytes = new Uint8Array(await req.arrayBuffer());
      if (!bytes.length) return json({ status: "failed" }, 400);
      if (bytes.length > MAX_BYTES) return json({ status: "skip" }, 413);

      /* the gate, as the user: the same rights and the same day's cap as sorting */
      const gate = await doFetch(`${projectUrl(env)}/rest/v1/rpc/import_gate`, {
        method: "POST", headers: { apikey: env.SUPABASE_SERVICE_ROLE_KEY, authorization: auth, "content-type": "application/json" },
        body: JSON.stringify({ p_player: player }),
      });
      if (gate.status === 401) return json({ status: "failed" }, 401);
      if (!gate.ok) return json({ status: "busy", retryAfter: 2 });
      const may = await gate.json().catch(() => null);
      if (may === "no") return json({ status: "failed" }, 403);
      if (may === "over") return json({ status: "over" });
      if (may !== "ok") return json({ status: "busy", retryAfter: 2 });

      const deadline = (Number(env.NOSCA_FN_LIMIT_MS) || 10000) - (now() - started) - 1200;
      if (deadline < 2500) return json({ status: "busy", retryAfter: 2 });
      const form = new FormData();
      form.append("file", new Blob([bytes], { type: file[1] }), file[0]);
      form.append("model", p.model);
      form.append("response_format", "json");
      form.append("language", "en");
      form.append("temperature", "0");
      const stop = new AbortController(); const timer = setTimeout(() => stop.abort(), deadline);
      let res;
      try { res = await doFetch(p.url, { method: "POST", headers: { authorization: `Bearer ${p.key}` }, body: form, signal: stop.signal }); }
      catch (e) { log("voice-text", JSON.stringify({ bytes: bytes.length, error: "no answer", ms: now() - started })); return json({ status: "busy", retryAfter: 2 }); }
      finally { clearTimeout(timer); }
      log("voice-text", JSON.stringify({ bytes: bytes.length, status: res.status, ms: now() - started }));
      if (res.status === 401 || res.status === 403) return json({ status: "unavailable" });
      if (res.status === 402) return json({ status: "paused" });
      if (res.status === 429) { const ra = Number(res.headers && res.headers.get ? res.headers.get("retry-after") : NaN); return json({ status: "busy", retryAfter: Number.isFinite(ra) && ra > 0 ? Math.min(ra, 60) : 10 }); }
      if (res.status >= 500) return json({ status: "busy", retryAfter: 2 });
      if (!res.ok) return json({ status: "skip" });
      const out = await res.json().catch(() => null);
      return json({ status: "ok", text: cleanText(out && out.text) });
    } catch (e) {
      log("voice-text", JSON.stringify({ error: e && e.constructor ? e.constructor.name : "error", ms: now() - started }));
      return json({ status: "busy" }, 500);
    }
  };
}

export default makeHandler();
