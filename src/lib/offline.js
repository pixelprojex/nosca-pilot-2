/* THE OFFLINE STORE
 *
 * Everything the app keeps on the phone: a lesson downloaded whole
 * (its record and every file, as blobs), and the last good load of
 * the person's data, so the app opens on a plane the way Netflix
 * does. IndexedDB, one database, three stores — nothing else here
 * knows about React or Supabase. Every call resolves; a browser with
 * no IndexedDB (a private tab on an old Safari) makes `offlineSupported`
 * false and the app says downloads are not available rather than
 * failing quietly.
 *
 *   lessons    id → { id, owner, savedAt, bytes, lesson, who, coach, tip,
 *                     drills, attendance, files: [{ key, id, type, name, size }] }
 *   files      key ("<lessonId>/<mediaId>") → { key, lessonId, blob, type, name, size }
 *   snapshots  owner → { owner, at, data }
 *   posters    "<clip path>" → { key, owner, lessonId, blob, at } — a clip's or a
 *              photo's poster after its first view (posters.js); and
 *              "lead:<owner>:<lesson>" → { path, type }, the file a lesson's
 *              row shows, so the next open draws it before anything is signed
 *   imports    "<owner>|<chatHash>" → an import's manifest (docs/import/SPEC.md):
 *              the choices, the sorted verdicts, the batches, what is up
 *              and what is written, so a reload or a closed app picks up
 *              where it stopped once the same file is chosen again
 *   outbox     "<lesson>:<token>" → { key, owner, lessonId, path, name, type, size,
 *              blob, at } — a file on its way up to a lesson, kept until it
 *              has landed, so a reload, a dead battery or a phone that put
 *              the app away mid-upload loses no clip (useNoscaData,
 *              uploadFiles): the next open sends it again by itself
 *
 * Rows carry the account they belong to, and are listed per account:
 * a phone two people sign into never shows one the other's downloads.
 */
const DB_NAME = "nosca-offline";
const DB_VERSION = 4;
let opening = null;

export const offlineSupported = () => typeof indexedDB !== "undefined" && indexedDB !== null;

function open() {
  if (!offlineSupported()) return Promise.reject(new Error("IndexedDB is not available"));
  if (opening) return opening;
  opening = new Promise((resolve, reject) => {
    let req;
    try { req = indexedDB.open(DB_NAME, DB_VERSION); } catch (e) { opening = null; reject(e); return; }
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains("lessons")) db.createObjectStore("lessons", { keyPath: "id" }).createIndex("owner", "owner");
      if (!db.objectStoreNames.contains("files")) db.createObjectStore("files", { keyPath: "key" }).createIndex("lessonId", "lessonId");
      if (!db.objectStoreNames.contains("snapshots")) db.createObjectStore("snapshots", { keyPath: "owner" });
      if (!db.objectStoreNames.contains("imports")) db.createObjectStore("imports", { keyPath: "key" }).createIndex("owner", "owner");
      if (!db.objectStoreNames.contains("posters")) db.createObjectStore("posters", { keyPath: "key" });
      if (!db.objectStoreNames.contains("outbox")) db.createObjectStore("outbox", { keyPath: "key" }).createIndex("owner", "owner");
    };
    req.onsuccess = () => {
      const db = req.result;
      db.onversionchange = () => { try { db.close(); } catch (e) { /* fine */ } opening = null; };
      resolve(db);
    };
    req.onerror = () => { opening = null; reject(req.error || new Error("IndexedDB failed to open")); };
    req.onblocked = () => { /* another tab holds an older version; the open resolves when it lets go */ };
  });
  return opening;
}

/* one transaction, one store; `fn` issues the requests and returns the
   one whose result is wanted (or nothing) */
function run(store, mode, fn) {
  return open().then((db) => new Promise((resolve, reject) => {
    let t;
    try { t = db.transaction(store, mode); } catch (e) { reject(e); return; }
    let out;
    try { out = fn(t.objectStore(store), t); } catch (e) { try { t.abort(); } catch (x) { /* fine */ } reject(e); return; }
    t.oncomplete = () => resolve(out && typeof out === "object" && "result" in out ? out.result : out);
    t.onerror = () => reject(t.error || new Error("IndexedDB transaction failed"));
    t.onabort = () => reject(t.error || new Error("IndexedDB transaction aborted"));
  }));
}

/* ---------- downloaded lessons ---------- */
export const listSaved = (owner) => run("lessons", "readonly", (s) => s.getAll()).then((rows) => (rows || []).filter((r) => !owner || r.owner === owner));
export const getSaved = (id) => run("lessons", "readonly", (s) => s.get(String(id))).then((r) => r || null);
export const putSaved = (record) => run("lessons", "readwrite", (s) => s.put(record));
export const removeSaved = async (id) => {
  const keys = await fileKeysFor(id);
  await run("files", "readwrite", (s) => { keys.forEach((k) => s.delete(k)); });
  await run("lessons", "readwrite", (s) => s.delete(String(id)));
};

/* ---------- the files ---------- */
export const putFile = (file) => run("files", "readwrite", (s) => s.put(file));
export const getFile = (key) => run("files", "readonly", (s) => s.get(key)).then((r) => r || null);
export const removeFile = (key) => run("files", "readwrite", (s) => s.delete(key));
export const fileKeysFor = (lessonId) => run("files", "readonly", (s) => s.index("lessonId").getAllKeys(String(lessonId))).then((k) => k || []);
export const filesFor = (lessonId) => run("files", "readonly", (s) => s.index("lessonId").getAll(String(lessonId))).then((r) => r || []);

/* ---------- the last good load ---------- */
export const putSnapshot = (owner, data) => run("snapshots", "readwrite", (s) => s.put({ owner, at: Date.now(), data }));
export const getSnapshot = (owner) => run("snapshots", "readonly", (s) => s.get(owner)).then((r) => r || null);
export const clearSnapshot = (owner) => run("snapshots", "readwrite", (s) => s.delete(owner));

/* ---------- posters ---------- */
export const allPosters = () => run("posters", "readonly", (s) => s.getAll()).then((r) => r || []);
export const putPoster = (rec) => run("posters", "readwrite", (s) => s.put(rec));
export const getPoster = (key) => run("posters", "readonly", (s) => s.get(key)).then((r) => r || null);
export const removePoster = (key) => run("posters", "readwrite", (s) => s.delete(key));
/* the oldest pictures go once there are more than `cap` */
export const trimPosters = async (cap) => {
  const rows = (await allPosters()).filter((r) => r.blob).sort((a, b) => (a.at || 0) - (b.at || 0));
  const gone = rows.slice(0, Math.max(0, rows.length - cap)).map((r) => r.key);
  if (gone.length) await run("posters", "readwrite", (s) => { gone.forEach((k) => s.delete(k)); });
};
export const clearPosters = async (owner) => {
  const gone = (await allPosters()).filter((r) => r.owner === owner).map((r) => r.key);
  if (gone.length) await run("posters", "readwrite", (s) => { gone.forEach((k) => s.delete(k)); });
};

/* ---------- an import's manifest ---------- */
export const putImport = (rec) => run("imports", "readwrite", (s) => s.put(rec));
export const getImport = (key) => run("imports", "readonly", (s) => s.get(key)).then((r) => r || null);
export const removeImport = (key) => run("imports", "readwrite", (s) => s.delete(key));
export const listImports = (owner) => run("imports", "readonly", (s) => s.getAll()).then((rows) => (rows || []).filter((r) => !owner || r.owner === owner));
export const clearImports = async (owner) => { for (const r of await listImports(owner)) await removeImport(r.key); };

/* ---------- files on their way up ---------- */
export const putOutbox = (rec) => run("outbox", "readwrite", (s) => s.put(rec));
export const listOutbox = (owner) => run("outbox", "readonly", (s) => s.index("owner").getAll(owner)).then((r) => r || []);
export const removeOutbox = (key) => run("outbox", "readwrite", (s) => s.delete(key));
export const clearOutbox = async (owner) => { const rows = await listOutbox(owner); if (rows.length) await run("outbox", "readwrite", (s) => { rows.forEach((r) => s.delete(r.key)); }); };

/* everything of one account's, for a deleted account */
export const clearOwner = async (owner) => {
  const rows = await listSaved(owner);
  for (const r of rows) await removeSaved(r.id);
  try { await clearSnapshot(owner); } catch (e) { /* fine */ }
  try { await clearImports(owner); } catch (e) { /* fine */ }
  try { await clearPosters(owner); } catch (e) { /* fine */ }
  try { await clearOutbox(owner); } catch (e) { /* fine */ }
};

/* Ask the browser to keep this origin's storage rather than evict it
   under pressure. iOS grants it to a home-screen app; a browser tab
   may say no, and the downloads still work until the phone needs the
   room. Best effort, never awaited by anything that matters. */
export const requestPersist = async () => {
  try { if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.persist) return await navigator.storage.persist(); } catch (e) { /* fine */ }
  return false;
};
export const storageEstimate = async () => {
  try { if (typeof navigator !== "undefined" && navigator.storage && navigator.storage.estimate) return await navigator.storage.estimate(); } catch (e) { /* fine */ }
  return null;
};
