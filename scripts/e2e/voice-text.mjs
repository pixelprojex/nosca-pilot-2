/* voice-text.mjs's handler with its fetch and environment injected: node scripts/e2e/voice-text.mjs */
import { makeHandler, providerOf, cleanText, MAX_BYTES, TEXT_MAX } from "../../netlify/functions/voice-text.mjs";
let pass = 0, fail = 0;
const check = (name, ok, detail = "") => { if (ok) pass += 1; else { fail += 1; console.log(`FAIL ${name} ${detail}`); } };
const PLAYER = "11111111-1111-4111-8111-111111111111";
const ENV = { GROQ_API_KEY: "gk", SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "svc" };
const req = ({ body = new Uint8Array([1, 2, 3]), headers = {}, method = "POST" } = {}) => new Request("https://n/.netlify/functions/voice-text", { method, body: method === "GET" ? undefined : body,
  headers: { authorization: "Bearer aaa.bbb.ccc", "x-nosca-player": PLAYER, "x-nosca-ext": "opus", ...headers } });
const world = ({ gate = "ok", gateStatus = 200, said = { text: "  Keep your   head still. " }, status = 200, env = ENV, down = false } = {}) => {
  const calls = [];
  const h = makeHandler({ env, log: () => {}, fetch: async (url, opts) => {
    calls.push({ url: String(url), opts });
    if (/import_gate/.test(String(url))) return new Response(JSON.stringify(gate), { status: gateStatus });
    if (down) throw new Error("down");
    return new Response(JSON.stringify(said), { status, headers: status === 429 ? { "retry-after": "7" } : {} });
  } });
  return { h, calls };
};
const J = async (r) => ({ s: r.status, b: await r.json() });

{ const a = await J(await world().h(req({ method: "GET" }))); const b = await J(await world({ env: { ...ENV, GROQ_API_KEY: "" } }).h(req({ method: "GET" })));
  check("(a) ready only with a speech key, the database's address and its key", a.b.ready === true && b.b.ready === false, JSON.stringify([a, b])); }
{ const w = world(); const a = await J(await w.h(req()));
  const svc = w.calls[1] || {}; const form = svc.opts && svc.opts.body; const file = form && form.get ? form.get("file") : null;
  check("(b) the words come back tidied", a.s === 200 && a.b.status === "ok" && a.b.text === "Keep your head still.", JSON.stringify(a));
  check("(b2) the gate is asked first, as the user, for that player", w.calls.length === 2 && /rest\/v1\/rpc\/import_gate$/.test(w.calls[0].url) && w.calls[0].opts.headers.authorization === "Bearer aaa.bbb.ccc" && JSON.parse(w.calls[0].opts.body).p_player === PLAYER, JSON.stringify(w.calls.map((c) => c.url)));
  check("(b3) the service gets the file under a name it reads, the model and the key", svc.url === "https://api.groq.com/openai/v1/audio/transcriptions" && svc.opts.headers.authorization === "Bearer gk" && !!file && file.name === "voice.ogg" && file.type === "audio/ogg" && file.size === 3 && form.get("model") === "whisper-large-v3-turbo" && form.get("language") === "en", `${svc.url} ${file && file.name}`); }
{ const w = world(); const a = await J(await w.h(req({ headers: { authorization: "" } })));
  check("(c) no bearer is 401 and nothing is asked", a.s === 401 && w.calls.length === 0, JSON.stringify(a)); }
{ const w = world(); const a = await J(await w.h(req({ headers: { "x-nosca-ext": "exe" } }))); const b = await J(await w.h(req({ headers: { "x-nosca-player": "me" } })));
  check("(d) a file type or a player that is not one is 400, nothing asked", a.s === 400 && b.s === 400 && w.calls.length === 0, JSON.stringify([a, b])); }
{ const w = world(); const a = await J(await w.h(req({ body: new Uint8Array(MAX_BYTES + 1) })));
  check("(e) over 4 MB is skipped, never sent", a.s === 413 && a.b.status === "skip" && w.calls.length === 0, JSON.stringify(a)); }
{ const a = await J(await world({ gate: "no" }).h(req())); const b = await J(await world({ gate: "over" }).h(req())); const c = await J(await world({ gateStatus: 401 }).h(req()));
  check("(f) the gate's no is 403, over is over, a dead token 401", a.s === 403 && b.b.status === "over" && c.s === 401, JSON.stringify([a, b, c])); }
{ const st = async (status) => (await J(await world({ status }).h(req()))).b; const [u, p, b, s5, bad] = [await st(401), await st(402), await st(429), await st(503), await st(400)];
  const dn = (await J(await world({ down: true }).h(req()))).b;
  check("(g) the service's answers: a refused key is unavailable, 402 paused, 429 busy for as long as it says, 5xx busy, a file it cannot read skip, no answer busy",
    u.status === "unavailable" && p.status === "paused" && b.status === "busy" && b.retryAfter === 7 && s5.status === "busy" && bad.status === "skip" && dn.status === "busy", JSON.stringify([u, p, b, s5, bad, dn])); }
{ const none = await J(await world({ env: { SUPABASE_URL: "https://x.supabase.co", SUPABASE_SERVICE_ROLE_KEY: "svc" } }).h(req()));
  const o = providerOf({ OPENAI_API_KEY: "ok", OPENAI_BASE_URL: "https://gw.example/v1/" }); const both = providerOf({ GROQ_API_KEY: "g", OPENAI_API_KEY: "o", NOSCA_VOICE_MODEL: "m2" });
  check("(h) no key is unavailable; OpenAI's address and model, its base honoured; an override wins", none.b.status === "unavailable" && o.url === "https://gw.example/v1/audio/transcriptions" && o.model === "gpt-4o-mini-transcribe" && both.key === "g" && both.model === "m2", JSON.stringify([none, o, both])); }
check("(i) the words are capped", cleanText("x".repeat(TEXT_MAX + 50)).length === TEXT_MAX && cleanText(null) === "");
console.log(`voice-text: ${pass}/${pass + fail} passed`); process.exit(fail ? 1 : 0);
