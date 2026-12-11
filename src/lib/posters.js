import { useEffect, useState } from "react";
import * as store from "./offline";

/* POSTERS — a picture for every clip and photo, at once, never black.
 *
 * A clip's poster is a small JPEG (480 on the long side, quality 0.7) of
 * a frame near its start that is not black. It is made on the phone the
 * moment the file is attached (`makePoster`, from the File itself) and
 * goes up beside the clip as `<clip path>.jpg` — the same folder, so the
 * storage rules that hold the clip hold the poster — after the clip has
 * landed, quietly, and again later if it fails: a poster never blocks a
 * clip and is never said to anyone. A photo gets one the same way, so a
 * row never pulls a phone camera's full-size picture to draw 56 pixels.
 *
 * Every poster is kept on the phone after its first view (IndexedDB,
 * `posters` in offline.js, keyed by the clip's storage path), read the
 * moment the bundle runs, so a second open draws every row's picture on
 * its first paint, before a single URL is signed. A row whose files have
 * not been asked for yet reads its lesson's lead file off the phone too
 * (`lead:<owner>:<lesson>`). A clip that went up before posters existed
 * has none on the server: the phone makes it once from the clip, keeps
 * it, and — where the person looking is the one who uploaded it — sends
 * it up so nobody else has to. Object URLs are made once a sitting.
 */
const LONG = 480, QUALITY = 0.7, DARK = 24, CAP = 2500;
export const posterPathOf = (path) => (path ? `${path}.jpg` : null);
export const isVisual = (it) => !!it && (it.type === "video" || it.type === "photo");

const urls = new Map();     // clip path → the phone's poster as an object url
const leads = new Map();    // lesson id → { path, type } of the file its row shows
const subs = new Map();     // "p:<path>" | "l:<lesson id>" → listeners
let owner = null;
let uploader = null;        // (posterPath, blob) => Promise<{ error }>, the data layer's

const emit = (key) => { const s = subs.get(key); if (s) [...s].forEach((fn) => { try { fn(); } catch (e) { /* a listener gone */ } }); };
const listen = (key, fn) => {
  let s = subs.get(key); if (!s) subs.set(key, (s = new Set()));
  s.add(fn);
  return () => { s.delete(fn); if (!s.size) subs.delete(key); };
};

/* the phone's posters, read as the bundle runs — long before the first load lands */
let boot = null;
const readAll = () => (store.offlineSupported() ? store.allPosters().catch(() => []) : Promise.resolve([]));
try { boot = readAll(); } catch (e) { boot = Promise.resolve([]); }

let opened = Promise.resolve();
export function openPosters(id) {
  if (!id || owner === id) return opened;
  const first = owner === null;
  owner = id;
  leads.clear();
  const src = first && boot ? boot : readAll();
  boot = null;
  opened = src.then((rows) => {
    if (owner !== id) return;
    let n = 0;
    for (const r of rows || []) {
      if (r && r.blob) { n += 1; if (!urls.has(r.key)) urls.set(r.key, URL.createObjectURL(r.blob)); }
      else if (r && r.owner === id && r.lessonId != null && r.path) leads.set(String(r.lessonId), { path: r.path, type: r.type });
    }
    [...subs.keys()].forEach(emit);
    if (n > CAP) store.trimPosters(CAP).catch(() => {});
  }).catch(() => {});
  return opened;
}
export const setPosterUploader = (fn) => { uploader = fn || null; };
export const posterOnPhone = (path) => (path ? urls.get(path) || null : null);

/* a poster onto the phone, and to everyone drawing that clip */
export function keepPoster(path, lessonId, blob) {
  if (!path || !blob) return;
  urls.set(path, URL.createObjectURL(blob));
  emit("p:" + path);
  store.putPoster({ key: path, owner, lessonId: lessonId == null ? null : String(lessonId), blob, at: Date.now() }).catch(() => {});
}

/* a lesson that has left the phone (useDownloads' purge) takes its pictures
   with it: the posters of its files, and the note of which one its row shows */
export function forgetPosters(lessonId, paths) {
  for (const p of paths || []) {
    const u = urls.get(p);
    if (u) { try { URL.revokeObjectURL(u); } catch (e) { /* fine */ } urls.delete(p); emit("p:" + p); }
    store.removePoster(p).catch(() => {});
  }
  if (lessonId == null) return;
  const id = String(lessonId);
  if (leads.delete(id)) emit("l:" + id);
  if (owner) store.removePoster(`lead:${owner}:${id}`).catch(() => {});
}

/* which file a lesson's row shows, remembered for the next open */
export function noteLead(lessonId, item) {
  if (lessonId == null) return;
  const id = String(lessonId);
  const next = item && item.path ? { path: item.path, type: item.type } : null;
  const was = leads.get(id) || null;
  if ((was ? was.path + was.type : "") === (next ? next.path + next.type : "")) return;
  if (next) leads.set(id, next); else leads.delete(id);
  emit("l:" + id);
  if (!owner) return;
  const key = `lead:${owner}:${id}`;
  if (next) store.putPoster({ key, owner, lessonId: id, path: next.path, type: next.type, at: Date.now() }).catch(() => {});
  else store.removePoster(key).catch(() => {});
}

/* ---------- the hooks every picture reads ---------- */
/* re-render when one of `keys` changes; `now()` is what the render read,
   so anything that landed between the render and the subscription is
   caught without a second render for every picture that mounts */
function useBump(keys, now) {
  const [, set] = useState(0);
  const sig = keys.filter(Boolean).join("|");
  const seen = now();
  useEffect(() => {
    if (!sig) return undefined;
    const bump = () => set((n) => n + 1);
    const offs = sig.split("|").map((k) => listen(k, bump));
    if (now() !== seen) bump();
    return () => offs.forEach((off) => off());
  }, [sig]);
}
export function usePosterUrl(path) {
  const read = () => posterOnPhone(path);
  useBump([path ? "p:" + path : null], read);
  return read();
}
/* the phone's picture for a lesson whose files have not been asked for yet */
export function useLeadPoster(lessonId) {
  const id = lessonId == null ? null : String(lessonId);
  const read = () => { const l = id ? leads.get(id) : null; return l ? `${l.path}|${l.type}|${urls.get(l.path) || ""}` : ""; };
  const lead = id ? leads.get(id) || null : null;
  useBump([id ? "l:" + id : null, lead ? "p:" + lead.path : null], read);
  return lead && urls.get(lead.path) ? { type: lead.type, path: lead.path, url: urls.get(lead.path) } : null;
}

/* ---------- near the screen ---------- */
const nearFns = new Map();
let nearObs = null;
export function whenNear(el, fn) {
  if (!el) return () => {};
  if (typeof IntersectionObserver === "undefined") { fn(); return () => {}; }
  if (!nearObs) nearObs = new IntersectionObserver((entries) => entries.forEach((e) => {
    if (!e.isIntersecting) return;
    const f = nearFns.get(e.target);
    nearFns.delete(e.target); nearObs.unobserve(e.target);
    if (f) f();
  }), { rootMargin: "600px 0px" });
  nearFns.set(el, fn); nearObs.observe(el);
  return () => { nearFns.delete(el); if (nearObs) nearObs.unobserve(el); };
}

/* ---------- making one ---------- */
let host = null;
const hostEl = () => {
  if (host && host.isConnected) return host;
  host = document.createElement("div");
  host.setAttribute("aria-hidden", "true");
  host.style.cssText = "position:fixed;left:0;top:0;width:2px;height:2px;overflow:hidden;opacity:0.01;pointer-events:none;z-index:-1";
  document.body.appendChild(host);
  return host;
};
const once = (el, ev, ms) => new Promise((resolve, reject) => {
  const done = () => { clearTimeout(tm); el.removeEventListener(ev, done); el.removeEventListener("error", bad); resolve(); };
  const bad = () => { clearTimeout(tm); el.removeEventListener(ev, done); el.removeEventListener("error", bad); reject(new Error("media error")); };
  const tm = setTimeout(() => { el.removeEventListener(ev, done); el.removeEventListener("error", bad); reject(new Error("timeout")); }, ms);
  el.addEventListener(ev, done); el.addEventListener("error", bad);
});
const fit = (w, h) => { const k = Math.min(1, LONG / Math.max(w, h)); return [Math.max(1, Math.round(w * k)), Math.max(1, Math.round(h * k))]; };
const toJpeg = (canvas) => new Promise((resolve) => { try { canvas.toBlob((b) => resolve(b && b.size ? b : null), "image/jpeg", QUALITY); } catch (e) { resolve(null); } });
const luma = (src, w, h) => {
  try {
    const c = document.createElement("canvas"); c.width = 16; c.height = 16;
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(src, 0, 0, w, h, 0, 0, 16, 16);
    const d = g.getImageData(0, 0, 16, 16).data;
    let s = 0; for (let i = 0; i < d.length; i += 4) s += 0.2126 * d[i] + 0.7152 * d[i + 1] + 0.0722 * d[i + 2];
    return s / (d.length / 4);
  } catch (e) { return -1; }   // a tainted canvas: nothing can be read, so nothing can be made
};

async function photoPoster(src) {
  const blob = src instanceof Blob ? src : await (await fetch(src)).blob();
  let pic = null, w = 0, h = 0, url = null;
  try { pic = await createImageBitmap(blob); w = pic.width; h = pic.height; } catch (e) {
    url = URL.createObjectURL(blob);
    const img = new Image(); img.decoding = "async"; img.src = url;
    await img.decode(); pic = img; w = img.naturalWidth; h = img.naturalHeight;
  }
  try {
    if (!w || !h) return null;
    const [cw, ch] = fit(w, h);
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    c.getContext("2d").drawImage(pic, 0, 0, cw, ch);
    return await toJpeg(c);
  } finally { if (url) URL.revokeObjectURL(url); if (pic && pic.close) pic.close(); }
}

async function videoPoster(src) {
  const local = src instanceof Blob;
  const url = local ? URL.createObjectURL(src) : src;
  const v = document.createElement("video");
  v.muted = true; v.defaultMuted = true; v.playsInline = true;
  v.setAttribute("muted", ""); v.setAttribute("playsinline", ""); v.setAttribute("webkit-playsinline", "");
  if (!local && !/^(blob|data):/.test(url)) v.crossOrigin = "anonymous";
  /* the header and then only the frames asked for — a clip off the server
     is never pulled whole for one picture */
  v.preload = local ? "auto" : "metadata"; v.width = 2; v.height = 2;
  hostEl().appendChild(v);
  try {
    v.src = url;
    await once(v, "loadedmetadata", 12000).catch(async () => {
      /* a phone that will not load a clip it has not been asked to play: a muted play is allowed */
      const p = v.play(); if (p && p.then) await p.catch(() => {});
      if (v.readyState < 1) await once(v, "loadedmetadata", 6000);
    });
    if (!v.paused) v.pause();
    const w = v.videoWidth, h = v.videoHeight;
    if (!w || !h) return null;
    const dur = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : 0;
    const marks = [0.5, 1, 2, dur * 0.25, dur * 0.5].filter((x) => x > 0 && (!dur || x < dur - 0.05));
    if (!marks.length) marks.push(0);
    let best = -1, bestAt = marks[0];
    for (const at of [...new Set(marks.map((x) => Math.round(x * 100) / 100))]) {
      if (Math.abs(v.currentTime - at) > 0.01) { v.currentTime = at; await once(v, "seeked", 8000).catch(() => {}); }
      if (v.readyState < 2) await once(v, "canplay", 6000).catch(() => {});
      if (v.readyState < 2) continue;
      const l = luma(v, w, h);
      if (l < 0) return null;
      if (l > best) { best = l; bestAt = at; }
      if (l >= DARK) break;
    }
    if (best < 0) return null;
    if (Math.abs(v.currentTime - bestAt) > 0.01) { v.currentTime = bestAt; await once(v, "seeked", 8000).catch(() => {}); }
    const [cw, ch] = fit(w, h);
    const c = document.createElement("canvas"); c.width = cw; c.height = ch;
    c.getContext("2d").drawImage(v, 0, 0, cw, ch);
    return await toJpeg(c);
  } finally {
    try { v.pause(); v.removeAttribute("src"); v.load(); } catch (e) { /* fine */ }
    v.remove();
    if (local) URL.revokeObjectURL(url);
  }
}

/* two at a time: a phone decoding a dozen clips at once is a phone that stalls */
const queue = [];
let running = 0;
const pump = () => {
  while (running < 2 && queue.length) {
    const { job, resolve } = queue.shift();
    running += 1;
    Promise.resolve().then(job).catch(() => null).then((r) => { running -= 1; resolve(r); pump(); });
  }
};
const enqueue = (job) => new Promise((resolve) => { queue.push({ job, resolve }); pump(); });

/* a poster from a File, a Blob or a URL; null when nothing could be made */
export function makePoster(src, type) {
  if (!src || typeof document === "undefined") return Promise.resolve(null);
  const kind = type || (src instanceof Blob && /^image\//.test(src.type) ? "photo" : "video");
  return enqueue(() => (kind === "photo" ? photoPoster(src) : videoPoster(src))).catch(() => null);
}

/* ---------- up beside the clip, quietly ---------- */
const sent = new Set();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export function sharePoster(path, blob) {
  if (!path || !blob || !uploader || sent.has(path) || !owner || String(path).split("/")[0] !== owner) return;
  sent.add(path);
  (async () => {
    for (const wait of [0, 4000, 20000, 90000]) {
      if (wait) await sleep(wait);
      if (typeof navigator !== "undefined" && navigator.onLine === false) {
        await new Promise((r) => window.addEventListener("online", r, { once: true }));
      }
      try {
        const r = await uploader(posterPathOf(path), blob);
        if (!r || !r.error || /already exists|duplicate|409/i.test(String(r.error.message || r.error))) return;
      } catch (e) { /* tried again below */ }
    }
    sent.delete(path);   // a later view tries once more
  })();
}

/* A picture drawn near the screen asks for its poster: the server's,
   kept on the phone; or, where the server has none, one made here. */
const asked = new Set();
const failed = new Set();    // a clip this phone cannot decode is not tried again this sitting
export function ensurePoster(item, lessonId) {
  if (!isVisual(item) || !item.path) return;
  const path = item.path;
  if (urls.has(path)) {
    /* the uploader's phone holds one the server does not: send it up */
    if (item.poster === null && !sent.has(path) && owner && String(path).split("/")[0] === owner) {
      store.getPoster(path).then((r) => { if (r && r.blob) sharePoster(path, r.blob); }).catch(() => {});
    }
    return;
  }
  if (asked.has(path) || failed.has(path)) return;
  asked.add(path);
  (async () => {
    let blob = null;
    if (item.poster) { try { const res = await fetch(item.poster); if (res.ok) blob = await res.blob(); } catch (e) { blob = null; } }
    const made = !blob;
    if (!blob && item.url) blob = await makePoster(item.url, item.type);
    if (!blob) { asked.delete(path); if (typeof navigator === "undefined" || navigator.onLine !== false) failed.add(path); return; }
    keepPoster(path, lessonId, blob);
    if (made && item.poster === null) sharePoster(path, blob);
  })();
}

/* a downloaded file's poster, made from the copy already on the phone */
export function posterFromBlob(path, lessonId, blob, type) {
  if (!path || !blob || urls.has(path) || asked.has(path)) return Promise.resolve();
  asked.add(path);
  return makePoster(blob, type).then((b) => { if (b) keepPoster(path, lessonId, b); else asked.delete(path); });
}
