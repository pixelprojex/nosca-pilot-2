/* THE MOCKED SUPABASE, shared by every script in this folder.
 *
 * Shaped like the real project after supabase/nosca.sql: the tables the
 * app reads (profiles, families, coach_requests, notifications, lessons
 * through lessons_view, lesson_media, drills, tips, attendance,
 * bookings, competitions, recurring, preferences, messages, reviews,
 * push_subscriptions), the RPCs of sections 6, 8 and 9, the sign-up
 * trigger of section 5 with the pilot's door of section 5b (a coach's
 * access code, the founder's four functions, the switch), the
 * notification triggers of section 10, and the media / avatars buckets.
 *
 * Every read is filtered the way the row-level security policies
 * filter it, from the caller's JWT — a player never receives a row the
 * database would not give them, so a leak the app has is a leak these
 * tests can see. Every write is checked the way the with-check
 * policies check it and answered 403 when it would be refused.
 *
 * Nothing here talks to the network: attach() answers every request to
 * the mock URL inside page.route, and swallows the realtime socket.
 */
const path = require("path");
const { spawn } = require("child_process");

const SB = "https://mock.supabase.co";
const ROOT = path.resolve(__dirname, "../..");
const b64u = (o) => Buffer.from(JSON.stringify(o)).toString("base64url");
let seq = 0;
const uuid = (prefix = "40000000") => `${prefix}-0000-4000-8000-${String(++seq).padStart(12, "0")}`;
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const code6 = () => { let s = ""; for (let i = 0; i < 6; i++) s += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)]; return s; };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const pad = (n) => String(n).padStart(2, "0");
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/* tiny real files, served for signed and public URLs */
const MP4 = Buffer.from("AAAAGGZ0eXBpc29tAAAAAGlzb21tcDQxAAAACGZyZWU=", "base64");   // ftyp + free boxes
/* A real two-second clip (VP8 in WebM, recorded from a canvas by
   mkclip in the session scratchpad), so the feed's autoplay, sound and
   progress are exercised on something that actually plays. Chromium
   has no H.264, so the .mp4 paths are answered with this and its true
   type; a <video> follows the Content-Type, not the file name. */
let CLIP = null;
try { CLIP = require("fs").readFileSync(require("path").join(__dirname, "fixtures", "clip.webm")); } catch (e) { CLIP = null; }
const WEBM = Buffer.from("GkXfo0AgQoaBAUL3gQFC8oEEQvOBCEKChHdlYm1Ch4ECQoWBAhhTgGcBAAAAAAAB", "base64");
/* the sports' areas, the same list nosca.sql's import_areas block is generated from */
const IMPORT_FOCUS = (() => {
  try { const src = require("fs").readFileSync(path.join(ROOT, "src/lib/taxonomy.js"), "utf8");
        return new Function(src.replace("export const FOCUS =", "return "))(); } catch (e) { return {}; }
})();
const IMPORT_AREAS = Object.entries(IMPORT_FOCUS).flatMap(([sport, list]) => list.map((a) => `${sport}|${a.label}`));
const sha256 = (s) => require("crypto").createHash("sha256").update(String(s), "utf8").digest("hex");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAEklEQVR42mNk+M9Qz8DAwMAAAA0BAgD8A9wJAAAAAElFTkSuQmCC", "base64"); // 2×2

/* GROWING UP (11 December; nosca.sql irish_today, junior_by, adult_by, manages_self_of, section 10d): the day on
   Ireland's calendar, whole years on it (a 29 February birthday counts from 1 March), who is a junior — the date of
   birth first, what they chose only with none — who looks after one, and the sixteen step */
const irishDay = (at = Date.now()) => {
  const d = new Date(at);
  try { const p = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d); const v = (k) => p.find((x) => x.type === k).value; return `${v("year")}-${v("month")}-${v("day")}`; }
  catch (e) { return d.toISOString().slice(0, 10); }
};
const yearsOld = (dob, at = Date.now()) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || "")); if (!m) return null;
  const [ny, nm, nd] = irishDay(at).split("-").map(Number), by = Number(m[1]), bm = Number(m[2]), bd = Number(m[3]);
  let a = ny - by;
  if (nm < bm || (nm === bm && nd < bd)) a -= 1;
  return a;
};
const juniorRow = (p, at) => !!p && p.role === "player" && (p.date_of_birth ? (yearsOld(p.date_of_birth, at) ?? 99) < 18 : p.account_type === "junior");
const adultRow = (p, at) => !!p && !juniorRow(p, at) && p.account_type !== "junior";
const stepAllowed = (p) => !!p && !!p.self_ok_at && (!p.self_no_at || Date.parse(p.self_no_at) < Date.parse(p.self_ok_at));
const managesSelfRow = (p, at) => !!p && (!juniorRow(p, at) || (!!p.date_of_birth && (yearsOld(p.date_of_birth, at) ?? 0) >= 16 && stepAllowed(p)));
const growDay = (dob, years) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || "")); if (!m) return null; const y = Number(m[1]) + years, leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0; return m[2] === "02" && m[3] === "29" && !leap ? `${y}-03-01` : `${y}-${m[2]}-${m[3]}`; };
const shiftDay = (ymd, n) => { const d = new Date(`${ymd}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
/* the columns of their own profile row a signed-in person may update (nosca.sql section 12's grant) */
const PROFILE_OWN = ["name", "sport", "date_of_birth", "phone", "club", "avatar_path", "bio"];

/* ---------------------------------------------------------------- the database */
function emptyDb() {
  return {
    /* player_coaches (11 December): every coach a player has; db.oneCoach plays a project whose SQL has not
       been re-run — no such table, a second coach refused, a yes the one coach */
    links: [], oneCoach: false,
    /* PARTING WAYS (11 December, nosca.sql sections 1 and 8): the ended links (former_links: player, coach, when,
       who ended it) and the earlier lessons a player shared with a coach they have now (lesson_shares). db.noParting
       plays a project whose SQL has not been re-run: no such tables, leave_coach as it was, no end_coaching,
       past_people or sharing (db.oneCoach implies it — that project has none of 11 December) */
    formerLinks: [], shares: [], noParting: false,
    users: {},            // email -> { id, email, password, meta }
    profiles: {},         // id -> row
    families: {},         // id -> { id, code, name, created_by, created_at }
    /* THE FAMILY'S DOOR (nosca.sql 11 December): an adult entering the code of a family with a junior asks, and an
       adult in it answers. db.noFamilyDoor plays a project whose SQL has not been re-run: no table, a code joins at
       once, the lookup has no state, and the door's functions are PGRST202 */
    familyRequests: [],   // { id, family_id, person_id, status, family_name, created_at, decided_at, decided_by }
    noFamilyDoor: false,
    requests: [],         // coach_requests rows
    notifications: [],
    lessons: [], media: [], attendees: [], drills: [], tips: [], sessions: [], marks: [],
    bookings: [], competitions: [], recurring: [], messages: [], reviews: [], pushSubs: [], absences: [],
    prefs: {},            // id -> preferences row
    files: { media: {}, avatars: {} },   // bucket -> path -> { size, type }
    feedback: [],         // pilot_feedback: { id, body, created_at, who }
    posterFiles: {},      // <clip path>.jpg -> the JPEG's bytes, as uploaded
    posterUploads: [],    // { path, by, refused } — a poster sent up beside its clip
    posterPolicy: true,   // the storage policy reads a poster beside a clip you can see (nosca.sql since 28 November)
    /* what happened, for the checks */
    log: [], posts: [], patches: [], deletes: [], rpcs: [], signups: [], emails: [], userPuts: [], auth: [], uploads: [], signed: [],
    /* knobs */
    now: () => Date.now(),
    confirmEmail: false,
    failUpload: null,     // (path) => response spec | null — a way to refuse one upload
    hangUpload: null,     // (path) => true — an upload that never answers and stores nothing (the app put away mid-upload)
    failRest: null,       // (table, method) => "drop" (the request never arrives) | { status, body } (the database's own refusal)
    failFetch: null,      // (path) => true — a signed file that will not come down (a 500)
    slowFetch: 0,         // ms — every signed file takes this long to start coming down
    offline: false,       // true: every request to the mock fails as a lost connection
    alive: true,
    /* THE IMPORT (supabase/nosca.sql section 10c): its batches, what sorting
       has cost, and the sports' areas read from src/lib/taxonomy.js */
    imports: [], importUsage: {}, importTotal: {}, importAreas: IMPORT_AREAS,
    noImport: false,      // a project whose SQL has not been re-run: every import RPC is PGRST202, the table 42P01
    importReady: false,   // the function's GET answers { ready } — false, so no existing suite ever sees Import
    importPlan: null,     // canned verdicts: (body) => answer, or { "<weekday>|<segments>": answer }
    importFail: null,     // per call index: busy · paused · over · review · retry · timeout · hang · 500
    importPosts: [],      // every POST body the function was handed, for the privacy checks
    uploadLostResponse: null, // (path) => true: the upload is stored, and its answer lost on the way back
    zipReadFail: null,    // N: the page's zip reader throws NotReadableError reading entry N
    uploadCalls: 0,       // media uploads asked for, counted
    /* THE PILOT'S DOOR (supabase/nosca.sql section 5b): a coach's account is made only with an access code the
       founder issued, until the switch says open */
    accessCodes: [],      // { code, label, created_by, created_at, expires_at, revoked_at, used_by, used_at }
    accessMisses: [],     // { at, who, kind } — a code that matched nothing, counted against a guesser ('access' or 'family')
    coachSignup: "code",  // app_settings.coach_signup: "code" (as a project starts) or "open" (no code asked for)
    noAccess: false,      // a project whose SQL has not been re-run: no door — its functions are PGRST202, profiles carry no is_admin, any coach signs up
    /* where netlify/functions/import-sweep.mjs would have run: the import's batches, then every file no row names
       that is two days old (db.now() says when "now" is) */
    sweep() { const a = importSweep(this); const b = orphanSweep(this); return { ...a, ...b }; },
    noExport: false,      // a project whose SQL has not been re-run: export_my_data is PGRST202
    /* THE ADMIN PANEL (section 13b): the accounts named in admin_accounts, the audit log, and db.noAdmin — a project
       whose SQL has not been re-run, where every admin_* function is PGRST202 */
    admins: [], adminAudit: [], noAdmin: false,
  };
}
const nowIso = (db) => new Date(db.now()).toISOString();

/* ---------------------------------------------------------------- fixtures */
function addUser(db, { id, email, password = "secret12", meta = {}, createdAt = null, confirmedAt, lastSignInAt = null, seenAt = null, bannedUntil = null }) {
  /* auth.users as the admin panel reads it (13b): when the account was made and confirmed, its last sign-in, the last
     time a session of it was renewed (auth.sessions, `seenAt`), a ban, and its second factors (the MFA endpoints) */
  const at = createdAt || nowIso(db);
  const u = { id, email: email.toLowerCase(), password, meta, created_at: at, email_confirmed_at: confirmedAt === undefined ? at : confirmedAt,
    last_sign_in_at: lastSignInAt, seen_at: seenAt, banned_until: bannedUntil, factors: [] };
  db.users[u.email] = u; return u;
}
/* a player's coaches, as player_coaches and profiles.coach_id hold them (nosca.sql 11 December): the first is the
   profile's own coach_id, the rest rows of db.links. db.oneCoach: the one coach_id, as before */
function isCoachOf(db, pid, cid) {
  if (!pid || !cid) return false;
  if ((db.profiles[pid] || {}).coach_id === cid) return true;
  return !db.oneCoach && db.links.some((l) => l.player_id === pid && l.coach_id === cid);
}
function coachIdsOf(db, pid) {
  const first = (db.profiles[pid] || {}).coach_id || null;
  const rest = db.oneCoach ? [] : db.links.filter((l) => l.player_id === pid).map((l) => l.coach_id);
  return [...new Set([first, ...rest].filter(Boolean))];
}
function addLink(db, { playerId, coachId, createdAt = null }) {
  if (!playerId || !coachId || playerId === coachId || db.links.some((l) => l.player_id === playerId && l.coach_id === coachId)) return;
  db.links.push({ player_id: playerId, coach_id: coachId, created_at: createdAt || nowIso(db) });
  const pl = db.profiles[playerId]; if (pl && !pl.coach_id) pl.coach_id = coachId;
}
/* a row taken away: the next of the player's coaches becomes the first (trg_coach_unlink) */
function dropLink(db, playerId, coachId) {
  db.links = db.links.filter((l) => !(l.player_id === playerId && l.coach_id === coachId));
  const pl = db.profiles[playerId];
  if (pl && (pl.coach_id === coachId || !pl.coach_id)) { const next = db.links.filter((l) => l.player_id === playerId).sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)))[0]; pl.coach_id = next ? next.coach_id : null; }
}
/* the project carries parting ways (nosca.sql 11 December); a project whose SQL has not been re-run does not */
const partingOn = (db) => !db.oneCoach && !db.noParting;
/* an ended link, as part_ways() keeps it — a fixture's way to say two people have parted */
function addFormerLink(db, { playerId, coachId, endedBy = null, endedAt = null }) {
  db.formerLinks = db.formerLinks.filter((f) => !(f.player_id === playerId && f.coach_id === coachId));
  const row = { player_id: playerId, coach_id: coachId, ended_at: endedAt || nowIso(db), ended_by: endedBy };
  db.formerLinks.push(row); return row;
}
/* a lesson shared with a coach, as share_lessons() writes it */
function addShare(db, { lessonId, coachId, sharedBy = null }) {
  if (db.shares.some((s) => s.lesson_id === lessonId && s.coach_id === coachId)) return null;
  const row = { lesson_id: lessonId, coach_id: coachId, shared_by: sharedBy, created_at: nowIso(db) }; db.shares.push(row); return row;
}
function addProfile(db, { id, role, name, sport = "golf", type = null, coachId = null, familyId = null, inviteCode = null, dob = null, phone = null, club = null, avatar = null, bio = null, createdAt = null, established = true, admin = false }) {
  /* `admin`: the pilot's own account (profiles.is_admin), set in the SQL editor and nowhere else */
  const row = { id, role, name, sport, account_type: type || (role === "coach" ? "coach" : null), coach_id: coachId, family_id: familyId, invite_code: role === "coach" ? (inviteCode || code6()) : null,
    date_of_birth: dob, phone, club, avatar_path: avatar, bio, is_admin: !!admin, created_at: createdAt || nowIso(db),
    /* the sixteen step (growing up, 11 December): written only by its functions */
    self_ok_at: null, self_ok_by: null, self_no_at: null, self_no_by: null, self_asked_at: null };
  db.profiles[id] = row;
  /* A coach a fixture puts in the database is one who has been using
     Nosca — they have a roster and lessons behind them — so they are
     past "set yourself up". A coach who arrives through the sign-up
     trigger has no preferences row at all, which is what the app reads
     as brand new. */
  if (role === "coach" && established) setPrefs(db, id, { setup_done: true });
  return row;
}
/* an access code as the founder issued it: `days` it lasts (null: for good), or the instants themselves */
function addAccessCode(db, { code = code6(), label = null, createdBy = null, createdAt = null, days = null, expiresAt = null, revokedAt = null, usedBy = null, usedAt = null } = {}) {
  const row = { code: String(code).toUpperCase(), label, created_by: createdBy, created_at: createdAt || nowIso(db),
    expires_at: expiresAt || (days ? new Date(db.now() + days * 86400000).toISOString() : null), revoked_at: revokedAt, used_by: usedBy, used_at: usedAt || (usedBy ? nowIso(db) : null) };
  db.accessCodes.push(row); return row;
}
/* code_of(): a code as it is kept, however it was typed — upper case, its letters and digits only */
const codeOf = (v) => String(v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
/* where a code stands: used · revoked · expired, else `fresh` (the check's "ok", the founder's list's "unused") */
const accessState = (db, c, fresh) => (c.used_at ? "used" : c.revoked_at ? "revoked" : c.expires_at && new Date(c.expires_at).getTime() <= db.now() ? "expired" : fresh);
/* claim_access_code(): taken only if still unused, unrevoked and unexpired at that instant */
function claimAccessCode(db, raw, userId) {
  const c = db.accessCodes.find((x) => x.code === codeOf(raw));
  if (!c || !userId || accessState(db, c, "ok") !== "ok") return false;
  c.used_by = userId; c.used_at = nowIso(db); return true;
}
function addFamily(db, { id = uuid("fa000000"), code = code6(), name = null, createdBy = null }) { const f = { id, code, name, created_by: createdBy, created_at: nowIso(db) }; db.families[id] = f; return f; }
function addLesson(db, { id = uuid("1e000000"), coachId, playerId = null, groupName = null, date, focus, subs = [], notes = null, unread = true, ratingRequested = false, sentBy = null, createdAt = null, kind = null, importId = null, importKey = null }) {
  const row = { id, coach_id: coachId, player_id: playerId, group_name: groupName, kind: kind || (groupName ? "group" : "private"), focus, subs, notes, lesson_date: date, unread, rating_requested: ratingRequested, sent_by: sentBy, created_at: createdAt || `${date}T10:00:00Z`, import_id: importId, import_key: importKey };
  db.lessons.push(row); return row;
}
/* who was at a group lesson — lessons carry a name, not a player */
function addAttendee(db, { lessonId, playerId }) { const row = { lesson_id: lessonId, player_id: playerId, created_at: nowIso(db) }; db.attendees.push(row); return row; }
function addMedia(db, { id = uuid("2e000000"), lessonId, kind, path: p, createdAt, importId = null, importHash = null }) { const row = { id, lesson_id: lessonId, kind, storage_path: p, created_at: createdAt || nowIso(db), import_id: importId, import_hash: importHash }; db.media.push(row); db.files.media[p] = db.files.media[p] || { size: 10, type: kind, created_at: row.created_at }; return row; }
function addRequest(db, { id = uuid("ce000000"), playerId, coachId, status = "pending", createdAt, notify: tell = false }) {
  const row = { id, player_id: playerId, coach_id: coachId, status, created_at: createdAt || nowIso(db), decided_at: status === "pending" ? null : nowIso(db) };
  db.requests.push(row); if (tell) onRequestInsert(db, row); return row;
}
function addNotification(db, { id = uuid("aa000000"), userId, kind, title, body = null, data = {}, readAt = null, createdAt }) {
  const row = { id, user_id: userId, kind, title, body, data, read_at: readAt, created_at: createdAt || nowIso(db) }; db.notifications.push(row); return row;
}
/* `recurringId`: the arrangement that booked it (bookings.recurring_id,
   on delete set null). Leave it out for a one-off — or for a project
   whose SQL has not been re-run, where db.missingColumns.bookings names
   "recurring_id" and every read drops the key. */
function addBooking(db, { id = uuid("b0000000"), coachId, playerId = null, groupName = null, date, time, duration = 45, status = "confirmed", recurringId = null, note = null }) {
  const row = { id, coach_id: coachId, player_id: playerId, group_name: groupName, booking_date: date, start_time: time, duration, kind: groupName ? "group" : "private", status, logged_id: null, recurring_id: recurringId, note, created_at: nowIso(db) };
  db.bookings.push(row); return row;
}
/* a standing arrangement, the row of public.recurring: `weekday` is the
   database's, Sunday 0 (the interface's Monday-first day is (weekday + 6) % 7) */
function addRecurring(db, { id = uuid("7e000000"), coachId, playerId = null, groupName = null, weekday, time, cadence = "weekly", until = null, createdAt = null }) {
  const row = { id, coach_id: coachId, player_id: groupName ? null : playerId, group_name: groupName, weekday, start_time: time, cadence, until_date: until, created_at: createdAt || nowIso(db) };
  db.recurring.push(row); return row;
}
function addDrill(db, { id = uuid("d0000000"), coachId, playerId, title, done = false }) { const row = { id, coach_id: coachId, player_id: playerId, title, done, created_at: nowIso(db) }; db.drills.push(row); return row; }
function addMessage(db, { id = uuid("30000000"), coachId, playerId, senderId, body, readAt = null, createdAt, lessonId = null }) { const row = { id, coach_id: coachId, player_id: playerId, sender_id: senderId, sender_name: (db.profiles[senderId] || {}).name || null, body, read_at: readAt, lesson_id: lessonId, created_at: createdAt || nowIso(db) }; db.messages.push(row); return row; }
function setPrefs(db, id, patch) { db.prefs[id] = { id, log_view: "feed", cal_view: "list", notify: "instant", attendance: "all", show_record: true, show_comps: true, reduce_data: false, ask_for_review: true, custom_drills: {}, custom_tips: {}, extra_sports: [], setup_done: false, availability: {}, groups: [], layout: {}, starred: [], binned: null, player_notes: {}, default_view: null, reminder_time: null, player_imports: false, updated_at: nowIso(db), ...(db.prefs[id] || {}), ...patch }; return db.prefs[id]; }

/* a week of hours in the shape the app saves: Monday-first day keys */
const weekOf = (times = ["9:00 am", "10:00 am", "11:00 am", "2:00 pm", "3:00 pm"], days = [0, 1, 2, 3, 4]) =>
  ({ days: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, days.includes(d) ? times : []])), duration: 45, slots: times, blocked: [] });

/* group_members(): the members of a coach's group as the coach saved it
   on their preferences — the ids it keeps, or for an older group its
   names where exactly one of the coach's players carries the name — and
   only players the coach still coaches */
const groupMembers = (db, coachId, groupName) => {
  const want = String(groupName || "").trim().toLowerCase(); if (!want) return [];
  const g = (((db.prefs[coachId] || {}).groups) || []).find((x) => x && String(x.name || "").trim().toLowerCase() === want);
  if (!g) return [];
  /* whoever the coach coaches, by the links (a coach who is somebody's player too stays in their groups, 12 December) */
  const roster = Object.values(db.profiles).filter((p) => p.id !== coachId && isCoachOf(db, p.id, coachId));
  const ids = Array.isArray(g.memberIds) && g.memberIds.length ? g.memberIds.map(String) : null;
  if (ids) return roster.filter((p) => ids.includes(p.id)).map((p) => p.id);
  return [...new Set((Array.isArray(g.members) ? g.members : []).map((n) => roster.filter((p) => p.name === n)).filter((xs) => xs.length === 1).map((xs) => xs[0].id))];
};
/* a factor as the auth server shows it on the user (never its secret) */
const factorOut = (f) => ({ id: f.id, friendly_name: f.friendly_name, factor_type: f.factor_type, status: f.status, created_at: f.created_at, updated_at: f.updated_at });
/* `aal`: what the token says the sign-in proved — aal1 a password, aal2 a password and a second factor (Supabase's
   MFA). A refresh token carries it, so a renewed session keeps it, as the auth server's does. */
function session(u, db, { aal = "aal1", sid = null } = {}) {
  const at = db ? db.now() : Date.now();
  const exp = Math.floor(at / 1000) + 86400;
  const sessionId = sid || `5e550000-0000-4000-8000-${String(u.id).replace(/[^0-9a-f]/gi, "").slice(-12).padStart(12, "0")}`;
  const amr = [{ method: "password", timestamp: Math.floor(at / 1000) }].concat(aal === "aal2" ? [{ method: "totp", timestamp: Math.floor(at / 1000) }] : []);
  const token = `${b64u({ alg: "HS256", typ: "JWT" })}.${b64u({ sub: u.id, email: u.email, role: "authenticated", aud: "authenticated", exp, aal, amr, session_id: sessionId })}.sig`;
  const user = { id: u.id, aud: "authenticated", role: "authenticated", email: u.email, email_confirmed_at: "2026-01-01T00:00:00Z", app_metadata: { provider: "email" }, user_metadata: u.meta || {},
    identities: [{ id: u.id, user_id: u.id, provider: "email", identity_data: { email: u.email } }], created_at: "2026-01-01T00:00:00Z", updated_at: "2026-01-01T00:00:00Z" };
  if (u.factors && u.factors.length) user.factors = u.factors.map(factorOut);
  return { access_token: token, token_type: "bearer", expires_in: 86400, expires_at: exp, refresh_token: "rt_" + u.id + (aal === "aal2" ? "~aal2" : ""), user };
}

/* ---------------------------------------------------------------- section 10: telling people */
const nameOf = (db, id) => (db.profiles[id] || {}).name || "Someone";
const firstOf = (db, id) => nameOf(db, id).split(" ")[0];
const niceDate = (iso) => { const d = new Date(iso); return `${["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"][d.getDay()]} ${d.getDate()} ${MON[d.getMonth()][0] + MON[d.getMonth()].slice(1).toLowerCase()}`; };
const adultsFor = (db, playerId) => { const j = db.profiles[playerId]; if (!j || !j.family_id || !juniorRow(j, db.now())) return []; return Object.values(db.profiles).filter((a) => a.family_id === j.family_id && a.id !== j.id && adultRow(a, db.now())).sort((x, y) => String(x.created_at).localeCompare(String(y.created_at)) || String(x.id).localeCompare(String(y.id))).map((a) => a.id); };
function notify(db, userId, kind, title, body, data) { if (!userId) return null; return addNotification(db, { userId, kind, title, body: body || null, data: data || {} }); }

/* ---------------------------------------------------------------- the family's door (nosca.sql 11 December) */
/* is_family_adult(): a member who is not a junior and does not carry account_type 'junior' */
const isFamilyAdult = (db, id) => { const p = db.profiles[id]; return !!p && !juniorRow(p, db.now()) && p.account_type !== "junior"; };
const familyMembers = (db, fid) => Object.values(db.profiles).filter((x) => fid && x.family_id === fid);
const familyHasJunior = (db, fid) => familyMembers(db, fid).some((x) => juniorRow(x, db.now()));
const familyHasAdult = (db, fid) => familyMembers(db, fid).some((x) => isFamilyAdult(db, x.id));
/* family_name_of(): its own name, else its maker's; null with neither */
const familyNameOf = (db, fid) => { const f = db.families[fid]; if (!f) return null; return f.name || (f.created_by && db.profiles[f.created_by] ? `${firstOf(db, f.created_by)}'s family` : null); };
/* family_answerers(): its adults — or, with a junior and no adult left, everybody in it */
const familyAnswerers = (db, fid) => { const adult = familyHasAdult(db, fid); return familyMembers(db, fid).filter((x) => adult ? isFamilyAdult(db, x.id) : true).map((x) => x.id); };
/* code_wait() / code_missed(): eight from one address in ten minutes, two hundred from everywhere in an hour */
function codeWait(db, kind, who) {
  const at = db.now(); db.accessMisses = db.accessMisses.filter((x) => at - x.at < 3600000);
  const mineK = db.accessMisses.filter((x) => (x.kind || "access") === kind);
  return mineK.length >= 200 || (!!who && mineK.filter((x) => x.who === who && at - x.at < 600000).length >= 8);
}
const codeMissed = (db, kind, who) => db.accessMisses.push({ at: db.now(), who: who || null, kind });
/* trg_family_requests_notify(): an ask tells whoever answers; an answer tells the asker; an ask closed with nobody
   answering takes the family's "asked to join" lines with it */
function addFamilyRequest(db, { familyId, personId, createdAt = null }) {
  const r = { id: uuid("f4000000"), family_id: familyId, person_id: personId, status: "pending", family_name: familyNameOf(db, familyId),
              created_at: createdAt || nowIso(db), decided_at: null, decided_by: null };
  db.familyRequests.push(r);
  familyAnswerers(db, familyId).forEach((a) => notify(db, a, "family", `${nameOf(db, personId)} asked to join the family`, null, { screen: "family", request: r.id }));
  return r;
}
function closeFamilyRequest(db, r, status, by = null) {
  if (!r || r.status !== "pending") return;
  r.status = status; r.decided_at = nowIso(db); r.decided_by = by;
  if (status === "cancelled") db.notifications = db.notifications.filter((n) => !(n.kind === "family" && n.data && n.data.request === r.id));
  else if (status === "accepted") notify(db, r.person_id, "family", `You joined ${familyNameOf(db, r.family_id) || "the family"}`, by && by !== r.person_id ? `${firstOf(db, by)} accepted` : null, { screen: "family" });
  else if (status === "declined") notify(db, r.person_id, "family", "Your request to join wasn't accepted", familyNameOf(db, r.family_id) || r.family_name, { screen: "family" });
}
/* trg_family_requests_close(): joining a family however closes the asks a person has out */
const closeAsksOf = (db, personId) => db.familyRequests.filter((r) => r.person_id === personId && r.status === "pending").forEach((r) => closeFamilyRequest(db, r, "cancelled"));

function onLessonInsert(db, l) {
  if (l.import_id) return;   /* an import is told once, when it is done */
  if (!l.player_id) return;
  /* a clip the player sent: the coach is told, nobody else */
  if (l.sent_by) {
    /* a practice the player logged: the coach is told once that they practised */
    if (l.kind === "practice") notify(db, l.coach_id, "practice", `${firstOf(db, l.player_id)} practised`, l.focus, { screen: "lesson", id: l.id });
    else notify(db, l.coach_id, "clip", `${firstOf(db, l.player_id)} sent a clip`, l.focus, { screen: "lesson", id: l.id });
    return;
  }
  notify(db, l.player_id, "lesson", "Lesson logged", `${l.focus} · ${nameOf(db, l.coach_id)}`, { screen: "lesson", id: l.id });
  adultsFor(db, l.player_id).forEach((a) => notify(db, a, "lesson", `${firstOf(db, l.player_id)}'s lesson logged`, `${l.focus} · ${nameOf(db, l.coach_id)}`, { screen: "family", id: l.id }));
}
/* the coach asks for a rating after the fact: the player (each attendee
   of a group) is told, named, and lands on the lesson */
function onRatingAsk(db, l) {
  const who = l.player_id ? [l.player_id] : (db.attendees || []).filter((a) => a.lesson_id === l.id).map((a) => a.player_id);
  who.forEach((p) => notify(db, p, "rating", `${firstOf(db, l.coach_id)} asked for a rating`, l.focus, { screen: "lesson", id: l.id }));
}
/* trg_lesson_attendees_notify: a group lesson is logged before its
   attendees, so they are told as they are written — "Lesson logged" to
   each person marked there, and a junior's adults the child's line */
function onAttendeesInsert(db, rows) {
  const seen = new Set();
  rows.forEach((r) => {
    const l = db.lessons.find((x) => x.id === r.lesson_id); const k = `${r.lesson_id}|${r.player_id}`;
    if (!l || l.player_id || l.sent_by || l.import_id || seen.has(k)) return; seen.add(k);
    notify(db, r.player_id, "lesson", "Lesson logged", `${l.focus} · ${nameOf(db, l.coach_id)}`, { screen: "lesson", id: l.id });
    adultsFor(db, r.player_id).forEach((a) => notify(db, a, "lesson", `${firstOf(db, r.player_id)}'s lesson logged`, `${l.focus} · ${nameOf(db, l.coach_id)}`, { screen: "family", id: l.id }));
  });
}
/* a clip added to a lesson more than half an hour after it was logged —
   to the player, or for a group lesson to everybody marked there */
function onMediaInsert(db, m) {
  if (m.import_id) return;   /* a file the import carried in is part of its one notice */
  const l = db.lessons.find((x) => x.id === m.lesson_id); if (!l) return;
  /* a sent clip: the sender's own upload says nothing; the coach's reply is told at once */
  if (l.sent_by) { if (String(m.storage_path).split("/")[0] === l.sent_by) return; }
  else if (l.created_at && new Date(m.created_at) - new Date(l.created_at) < 30 * 60 * 1000) return;
  const what = `${m.kind === "video" ? "New clip" : m.kind === "photo" ? "New photo" : "New voice note"} on ${l.focus}`;
  const who = [...new Set([l.player_id, ...(db.attendees || []).filter((a) => a.lesson_id === l.id).map((a) => a.player_id)].filter(Boolean))];
  who.forEach((p) => {
    notify(db, p, "lesson", what, nameOf(db, l.coach_id), { screen: "lesson", id: l.id });
    adultsFor(db, p).forEach((a) => notify(db, a, "lesson", `${what} for ${firstOf(db, p)}`, nameOf(db, l.coach_id), { screen: "family", id: l.id }));
  });
}
/* trg_requests_notify: the coach is told of an ask, the player of the answer — and since 11 December a junior's
   adults of both, on the child's own screen (parting ways §2.7) */
function onRequestInsert(db, r) {
  notify(db, r.coach_id, "request", `${nameOf(db, r.player_id)} asked to join`, null, { screen: "requests", id: r.id });
  if (partingOn(db)) adultsFor(db, r.player_id).forEach((a) => notify(db, a, "request", `${firstOf(db, r.player_id)} asked to join ${nameOf(db, r.coach_id)}`, null, { screen: "family", id: r.player_id }));
}
function onRequestDecided(db, r) {
  const kids = partingOn(db) ? adultsFor(db, r.player_id) : [];
  if (r.status === "accepted") { notify(db, r.player_id, "accepted", `${nameOf(db, r.coach_id)} accepted you`, null, { screen: "home", id: r.id });
    kids.forEach((a) => notify(db, a, "accepted", `${nameOf(db, r.coach_id)} accepted ${firstOf(db, r.player_id)}`, null, { screen: "family", id: r.player_id })); }
  else if (r.status === "declined") { notify(db, r.player_id, "declined", `${nameOf(db, r.coach_id)} can't take you on`, null, { screen: "home", id: r.id });
    kids.forEach((a) => notify(db, a, "declined", `${nameOf(db, r.coach_id)} can't take ${firstOf(db, r.player_id)} on`, null, { screen: "family", id: r.player_id })); }
  /* trg_requests_notify: a request that closed with nobody acting on it takes the coach's "asked to join" with it */
  else if (r.status === "cancelled") db.notifications = db.notifications.filter((n) => !(n.user_id === r.coach_id && n.kind === "request" && n.data && n.data.id === r.id));
}
/* trg_bookings_group_notify: a group's run, told once per statement —
   "Saturday clinic booked" · "6 lessons · from Sat 24 Oct 9:00 am" */
function onBookingsInsert(db, rows, actor) {
  rows.filter((b) => b.player_id).forEach((b) => onBookingInsert(db, b, actor));
  const runs = {};
  rows.filter((b) => !b.player_id && String(b.group_name || "").trim() && b.status === "confirmed")
    .forEach((b) => { const k = `${b.coach_id}|${String(b.group_name).trim().toLowerCase()}`; (runs[k] = runs[k] || []).push(b); });
  Object.values(runs).forEach((run) => {
    run.sort((x, y) => String(x.booking_date).localeCompare(String(y.booking_date)));
    const first = run[0], grp = String(first.group_name).trim().slice(0, 60), n = run.length;
    const whn = `${niceDate(first.booking_date)} ${first.start_time}`, what = n === 1 ? whn : `${n} lessons · from ${whn}`;
    groupMembers(db, first.coach_id, first.group_name).forEach((m) => {
      notify(db, m, "booking", `${grp} booked`, n === 1 ? `${whn} · ${nameOf(db, first.coach_id)}` : what, { screen: "calendar", id: first.id });
      adultsFor(db, m).forEach((a) => notify(db, a, "booking", `${firstOf(db, m)}'s ${grp} booked`, what, { screen: "family", id: first.id }));
    });
  });
}
/* trg_bookings_group_status_notify: a group's lessons change status, told
   once per member for each group, status and reason in the statement —
   "Saturday clinic cancelled" · "Course closed · Sat 24 Oct 9:00 am, Sat
   7 Nov 9:00 am" for two or three, "6 lessons · Sat 24 Oct – Sat 28 Nov"
   for more, the private words with the group named for one */
function onGroupBookingsUpdate(db, rows, befores) {
  const sets = {};
  rows.forEach((b, i) => {
    const old = befores[i] || {}, name = String(b.group_name || "").trim();
    if (b.player_id || !name || b.status === old.status || !["confirmed", "weather", "cancelled"].includes(b.status)) return;
    const reason = b.cancel_reason && String(b.cancel_reason).trim() ? String(b.cancel_reason).trim() : "";
    const k = `${b.coach_id}|${name.toLowerCase()}|${b.status}|${reason}`;
    (sets[k] = sets[k] || { rows: [], reason }).rows.push(b);
  });
  Object.values(sets).forEach(({ rows: run, reason }) => {
    run.sort((x, y) => String(x.booking_date).localeCompare(String(y.booking_date)) || String(x.created_at || "").localeCompare(String(y.created_at || "")));
    const b = run[0], n = run.length, grp = String(b.group_name).trim().slice(0, 60), coach = nameOf(db, b.coach_id);
    /* the days themselves for three or fewer — a call-off can skip a week */
    const whn = `${niceDate(b.booking_date)} ${b.start_time}`;
    const what = n <= 3 ? run.map((x) => `${niceDate(x.booking_date)} ${x.start_time}`).join(", ") : `${n} lessons · ${niceDate(b.booking_date)} – ${niceDate(run[n - 1].booking_date)}`;
    const why = reason ? `${reason} · ` : "", own = n === 1 ? `${whn} · ${coach}` : what;
    const cal = { screen: "calendar", id: b.id }, fam = { screen: "family", id: b.id };
    groupMembers(db, b.coach_id, b.group_name).forEach((m) => {
      const tell = (kind, title, body) => adultsFor(db, m).forEach((a) => notify(db, a, kind, `${firstOf(db, m)}'s ${grp} ${title}`, body, fam));
      if (b.status === "confirmed") { notify(db, m, "booking", `${grp} confirmed`, own, cal); tell("booking", "confirmed", what); }
      else if (b.status === "weather") { notify(db, m, "weather", `${grp} called off — weather`, own, cal); tell("weather", "called off", `${what} · weather`); }
      else { notify(db, m, "booking", `${grp} cancelled`, why ? `${why}${what}` : own, cal); tell("booking", "cancelled", `${why}${what}`); }
    });
  });
}
function onBookingInsert(db, b, actor) {
  if (!b.player_id) return;
  const whn = `${niceDate(b.booking_date)} ${b.start_time}`;
  if (b.status === "requested") {
    /* the player's note rides on the asking line, as trg_bookings_notify writes it */
    notify(db, b.coach_id, "booking", `${nameOf(db, b.player_id)} asked for a lesson`, `${whn}${String(b.note || "").trim() ? ` · ${String(b.note).trim()}` : ""}`, { screen: "today", id: b.id });
    /* asked for on their behalf — the child is told it happened */
    if (actor && actor !== b.player_id) {
      notify(db, b.player_id, "booking", "Lesson asked for", `${whn} · ${nameOf(db, b.coach_id)}`, { screen: "calendar", id: b.id });
    }
  }
  else if (b.status === "confirmed") {
    notify(db, b.player_id, "booking", "Lesson booked", `${whn} · ${nameOf(db, b.coach_id)}`, { screen: "calendar", id: b.id });
    adultsFor(db, b.player_id).forEach((a) => notify(db, a, "booking", `${firstOf(db, b.player_id)}'s lesson booked`, whn, { screen: "family", id: b.id }));
  }
}
function onBookingUpdate(db, b, old, actor) {
  if (!b.player_id) return;   /* a group's lesson is told per statement, onGroupBookingsUpdate */
  const whn = `${niceDate(b.booking_date)} ${b.start_time}`;
  /* a lesson moved (move_booking): the coach's move keeps it and the player
     reads where it is now and where it was; a player's move is a request at
     the new time, the coach's earlier asking line goes and one line says
     what is asked — as trg_bookings_notify writes it. An offer (a request
     moved and confirmed in one write) is the confirmed branch's, below. */
  const moved = (b.booking_date !== old.booking_date || b.start_time !== old.start_time) && !(old.status === "requested" && b.status === "confirmed");
  if (moved) {
    const was = `${niceDate(old.booking_date)} ${old.start_time}`;
    if (actor === b.coach_id) {
      const req = b.status === "requested";
      notify(db, b.player_id, "booking", req ? "Request moved" : "Lesson moved", `${whn} · was ${was}`, { screen: "calendar", id: b.id });
      adultsFor(db, b.player_id).forEach((a) => notify(db, a, "booking", `${firstOf(db, b.player_id)}'s ${req ? "request" : "lesson"} moved`, `${whn} · was ${was}`, { screen: "family", id: b.id }));
    } else {
      for (let i = db.notifications.length - 1; i >= 0; i--) { const n = db.notifications[i]; if (n.user_id === b.coach_id && n.kind === "booking" && n.data && n.data.id === b.id) db.notifications.splice(i, 1); }
      if (old.status === "confirmed") notify(db, b.coach_id, "booking", `${nameOf(db, b.player_id)} asked to move a lesson`, `${whn} · was ${was}`, { screen: "today", id: b.id });
      else notify(db, b.coach_id, "booking", `${nameOf(db, b.player_id)} asked for a lesson`, `${whn}${b.note && String(b.note).trim() ? ` · ${String(b.note).trim()}` : ""}`, { screen: "today", id: b.id });
      if (actor && actor !== b.player_id) notify(db, b.player_id, "booking", "Move asked for", `${whn} · was ${was}`, { screen: "calendar", id: b.id });
    }
    return;
  }
  if (b.status === old.status) return;
  const tellAdults = (title, body) => adultsFor(db, b.player_id).forEach((a) => notify(db, a, b.status === "weather" ? "weather" : "booking", title, body, { screen: "family", id: b.id }));
  if (b.status === "confirmed") {
    /* an offer is one write: the request's row moved and confirmed, the line naming both hours */
    const offered = old.status === "requested" && old.start_time !== b.start_time;
    notify(db, b.player_id, "booking", "Lesson confirmed", offered ? `${whn} · asked for ${old.start_time}` : `${whn} · ${nameOf(db, b.coach_id)}`, { screen: "calendar", id: b.id });
    tellAdults(`${firstOf(db, b.player_id)}'s lesson confirmed`, offered ? `${whn} · asked for ${old.start_time}` : whn);
  }
  else if (b.status === "weather" && old.status === "requested") {
    /* a request caught by a weather call-off was never a lesson: the decline's shape, Weather as the reason */
    notify(db, b.player_id, "booking", "Request declined", `Weather · ${whn}`, { screen: "calendar", id: b.id });
    adultsFor(db, b.player_id).forEach((a) => notify(db, a, "booking", `${firstOf(db, b.player_id)}'s request declined`, `Weather · ${whn}`, { screen: "family", id: b.id }));
  }
  else if (b.status === "weather") { notify(db, b.player_id, "weather", "Called off — weather", `${whn} · ${nameOf(db, b.coach_id)}`, { screen: "calendar", id: b.id }); tellAdults(`${firstOf(db, b.player_id)}'s lesson called off`, `${whn} · weather`); }
  else if (b.status === "cancelled") {
    /* the reason leads the line when there is one, as trg_bookings_notify writes it */
    const why = b.cancel_reason && String(b.cancel_reason).trim() ? `${String(b.cancel_reason).trim()} · ` : "";
    const toPlayer = why ? `${why}${whn}` : `${whn} · ${nameOf(db, b.coach_id)}`;
    if (old.status === "requested") {
      /* nothing was booked: the coach's no is "Request declined"; a withdrawal is
         said to the coach as what it is and takes their "asked for a lesson" with
         it, as trg_bookings_notify does */
      if (actor === b.coach_id) { notify(db, b.player_id, "booking", "Request declined", toPlayer, { screen: "calendar", id: b.id }); tellAdults(`${firstOf(db, b.player_id)}'s request declined`, `${why}${whn}`); return; }
      for (let i = db.notifications.length - 1; i >= 0; i--) { const n = db.notifications[i]; if (n.user_id === b.coach_id && n.kind === "booking" && n.data && n.data.id === b.id) db.notifications.splice(i, 1); }
      notify(db, b.coach_id, "booking", `${nameOf(db, b.player_id)} withdrew a request`, `${why}${whn}`, { screen: "calendar", id: b.id });
      if (actor && actor !== b.player_id) notify(db, b.player_id, "booking", "Request withdrawn", `${whn} · ${nameOf(db, b.coach_id)}`, { screen: "calendar", id: b.id });
      return;
    }
    if (actor === b.coach_id) { notify(db, b.player_id, "booking", "Lesson cancelled", toPlayer, { screen: "calendar", id: b.id }); tellAdults(`${firstOf(db, b.player_id)}'s lesson cancelled`, `${why}${whn}`); }
    else {
      notify(db, b.coach_id, "booking", `${nameOf(db, b.player_id)} cancelled`, `${why}${whn}`, { screen: "calendar", id: b.id });
      if (actor && actor !== b.player_id) {
        notify(db, b.player_id, "booking", "Lesson cancelled", toPlayer, { screen: "calendar", id: b.id });
      }
    }
  }
}
function onMessageInsert(db, m) {
  /* trg_messages_sender_name: the writer's name as the line is written, whatever a client sent */
  m.sender_name = (db.profiles[m.sender_id] || {}).name || null;
  const snip = String(m.body || "").slice(0, 80);
  if (m.sender_id === m.coach_id) {
    /* the coach's reply on a sent clip lands on the clip: the player is
       told "replied" with the words; a junior's adults on the thread */
    if (m.lesson_id) {
      adultsFor(db, m.player_id).forEach((a) => notify(db, a, "message", `${nameOf(db, m.coach_id)} replied to ${firstOf(db, m.player_id)}`, snip, { screen: "thread", id: m.player_id, coach: m.coach_id }));
      notify(db, m.player_id, "message", `${nameOf(db, m.coach_id)} replied`, snip, { screen: "lesson", id: m.lesson_id, coach: m.coach_id });
      return;
    }
    /* a junior's messages are told to the adults who look after them,
       named as theirs; the junior only hears directly if there are none */
    const adults = adultsFor(db, m.player_id);
    adults.forEach((a) => notify(db, a, "message", `${nameOf(db, m.coach_id)} messaged ${firstOf(db, m.player_id)}`, snip, { screen: "thread", id: m.player_id, coach: m.coach_id }));
    /* …and a junior with the sixteen step reads their own thread, so is told as an adult player is */
    if (!adults.length || managesSelfRow(db.profiles[m.player_id], db.now())) notify(db, m.player_id, "message", nameOf(db, m.coach_id), snip, { screen: "thread", id: m.player_id, coach: m.coach_id });
    /* the child is told THAT it happened and never what it said */
    else notify(db, m.player_id, "message", `${nameOf(db, m.coach_id)} messaged your family`, null, { screen: "home" });
  } else {
    /* the "Sent a clip" line says nothing more: the clip itself told the coach */
    if (m.lesson_id) return;
    notify(db, m.coach_id, "message", nameOf(db, m.sender_id), snip, { screen: "thread", id: m.player_id });
  }
}
function onDrillsInsert(db, rows) {
  const groups = {}; rows.forEach((r) => { (groups[`${r.player_id}|${r.coach_id}`] = groups[`${r.player_id}|${r.coach_id}`] || []).push(r); });
  Object.values(groups).forEach((g) => { const r = g[0], n = g.length;
    /* the day rides in the body, as trg_drills_notify writes it */
    const dueOn = g.map((x) => x.due).filter(Boolean).sort()[0] || null;
    notify(db, r.player_id, "drill", n === 1 ? "New drill" : `${n} new drills`,
      n === 1 ? `${r.title}${dueOn ? ` · by ${niceDate(dueOn)}` : ""} · ${nameOf(db, r.coach_id)}` : `${dueOn ? `by ${niceDate(dueOn)} · ` : ""}${nameOf(db, r.coach_id)}`, { screen: "practice", coach: r.coach_id });
    adultsFor(db, r.player_id).forEach((a) => notify(db, a, "drill", `${firstOf(db, r.player_id)} has ${n === 1 ? "a new drill" : `${n} new drills`}`, nameOf(db, r.coach_id), { screen: "family", id: r.player_id })); });
}
function onTipInsert(db, t) {
  notify(db, t.player_id, "tip", "Something to work on", `${t.title} · ${nameOf(db, t.coach_id)}`, { screen: "tips", coach: t.coach_id });
  adultsFor(db, t.player_id).forEach((a) => notify(db, a, "tip", `${firstOf(db, t.player_id)} has something to work on`, t.title, { screen: "family", id: t.player_id }));
}
/* trg_family_notify(): everybody else in the family is told, never the one who did it; an adult who let somebody in
   is named ("Orla accepted"). A join closes the person's other asks (trg_family_requests_close). */
function onFamilyJoin(db, p, actor = null, how = "") {
  if (!p.family_id) return;
  if (!db.noFamilyDoor) closeAsksOf(db, p.id);
  Object.values(db.profiles).filter((m) => m.family_id === p.family_id && m.id !== p.id && m.id !== actor)
    .forEach((m) => notify(db, m.id, "family", `${p.name} joined your family`, how === "accepted" && actor ? `${firstOf(db, actor)} accepted` : null, { screen: "family" }));
}

/* ---------------------------------------------------------------- parting ways (nosca.sql section 8, 11 December) */
/* manages_self_of(): anybody who is not a junior, and a junior of 16 or over whose 16 step an adult allowed */
const managesSelfOf = (db, id) => managesSelfRow(db.profiles[id], db.now());
/* "9:00 am" as minutes of the day, or null where it cannot be read (an unreadable start counts as the day's end) */
const startMins = (t) => { const m = /^(\d{1,2}):(\d{2})\s*(am|pm)$/i.exec(String(t || "").trim()); if (!m) return null; let h = Number(m[1]) % 12; if (m[3].toLowerCase() === "pm") h += 12; return h * 60 + Number(m[2]); };
/* cancel_ahead(): every booking still ahead — asked for or confirmed, not begun — between a player and a coach
   (both), every one of a coach's, groups too (no player), or every one of a player's (no coach); cancelled with the
   reason, quietly: the booking triggers tell nobody (nosca.quiet), whoever called this says it once */
function cancelAhead(db, playerId, coachId, reason) {
  if (!playerId && !coachId) return 0;
  const now = new Date(db.now()), today = ymd(now), mins = now.getHours() * 60 + now.getMinutes();
  const ahead = db.bookings.filter((b) => ["requested", "confirmed"].includes(b.status) && b.booking_date >= today
    && (!playerId || b.player_id === playerId) && (!coachId || b.coach_id === coachId)
    && !(b.booking_date === today && (startMins(b.start_time) == null ? 23 * 60 + 59 : startMins(b.start_time)) <= mins));
  ahead.forEach((b) => { b.status = "cancelled"; b.cancel_reason = String(reason || "").trim().slice(0, 120) || null; });
  return ahead.length;
}
/* part_ways(): the lessons ahead cancelled with "Coaching ended", their standing arrangements ended, an ask left
   open closed (its "asked to join" with it), the link gone (the next coach the first), the ended link kept, and one
   notice a side in the trigger's own words — never one a lesson */
function partWays(db, playerId, coachId, byId) {
  if (!playerId || !coachId) return 0;
  const n = cancelAhead(db, playerId, coachId, "Coaching ended");
  db.recurring = db.recurring.filter((r) => !(r.coach_id === coachId && r.player_id === playerId));
  db.requests.filter((r) => r.player_id === playerId && r.coach_id === coachId && r.status === "pending").forEach((r) => { r.status = "cancelled"; r.decided_at = nowIso(db); onRequestDecided(db, r); });
  dropLink(db, playerId, coachId);
  addFormerLink(db, { playerId, coachId, endedBy: byId });
  const body = n === 0 ? null : n === 1 ? "1 lesson ahead cancelled" : `${n} lessons ahead cancelled`;
  const dt = { screen: "ended", id: playerId, coach: coachId };
  const adults = adultsFor(db, playerId);
  if (byId === coachId) {
    notify(db, playerId, "ended", `${nameOf(db, coachId)} ended your coaching`, body, dt);
    adults.forEach((a) => notify(db, a, "ended", `${nameOf(db, coachId)} ended ${firstOf(db, playerId)}'s coaching`, body, dt));
  } else {
    notify(db, coachId, "ended", `${nameOf(db, playerId)} left`, body, dt);
    if (byId === playerId) adults.forEach((a) => notify(db, a, "ended", `${firstOf(db, playerId)} left ${nameOf(db, coachId)}`, body, dt));
    else {
      notify(db, playerId, "ended", `${firstOf(db, byId)} ended coaching with ${nameOf(db, coachId)}`, body, dt);
      adults.filter((a) => a !== byId).forEach((a) => notify(db, a, "ended", `${firstOf(db, byId)} ended ${firstOf(db, playerId)}'s coaching with ${nameOf(db, coachId)}`, body, dt));
    }
  }
  return n;
}
/* a name kept after parting: somebody the reader, or a junior they look after, has parted from (past_name_of) */
const pastNameOf = (db, meId, looked, id) => (id && db.formerLinks.some((f) => (f.coach_id === id && (f.player_id === meId || looked.includes(f.player_id))) || (f.player_id === id && f.coach_id === meId))
  ? ((db.profiles[id] || {}).name || null) : null);
/* the lessons shared with this coach, while they coach the player (my_shared_lesson_ids) */
const sharedWith = (db, meId, l) => !!l && !l.deleted_at && !!l.player_id && db.shares.some((s) => s.lesson_id === l.id && s.coach_id === meId) && isCoachOf(db, l.player_id, meId);

/* ---------------------------------------------------------------- section 10c: importing a chat */
const IMPORT_PATH = (b) => new RegExp(`^import/${b}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\\.(mp4|m4v|mov|3gp|jpg|jpeg|png|webp|opus|ogg|m4a|mp3|aac)$`);
const IMPORT_FOLDER = /^import\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\//;
const importKey = (coachId, playerId, day) => sha256(`nosca-import|${coachId}|${playerId}|${day}`);
const monYear = (iso) => { if (!iso) return ""; const [y, m] = String(iso).split("-").map(Number); return `${MON[m - 1]} ${y}`; };
const importSpan = (d1, d2) => (!d1 ? "" : monYear(d1) === monYear(d2) ? monYear(d1) : `${monYear(d1)} – ${monYear(d2)}`);
/* import_may(): the coach; the adult player or an adult for a junior they look after now, once the coach allows it */
function importMay(db, meId, pid) {
  const me = db.profiles[meId]; if (!me || !pid || juniorRow(me, db.now())) return null;
  if (pid !== meId && isCoachOf(db, pid, meId)) return "coach";
  const coach = (db.profiles[pid] || {}).coach_id || null; if (!coach) return null;
  if (coach === meId) return pid !== meId ? "coach" : null;
  if (!((db.prefs[coach] || {}).player_imports)) return null;
  if (pid === meId) return "player";
  if (scopeFor(db, meId).looked.includes(pid)) return "adult";
  return null;
}
/* a lesson whose import is still filling is read by its importer alone (the restrictive policy) */
const importHeld = (db, l, meId) => { if (!l || !l.import_id) return false; const b = (db.imports || []).find((x) => x.id === l.import_id); return !!b && b.status === "adding" && b.imported_by !== meId; };
/* trg_import_media_gone: any file row of an import gone wakes the sweep for its batch */
function dropMedia(db, pred) {
  const gone = db.media.filter(pred); if (!gone.length) return gone;
  db.media = db.media.filter((m) => !gone.includes(m));
  gone.forEach((m) => { const hit = IMPORT_FOLDER.exec(String(m.storage_path)); const b = hit && (db.imports || []).find((x) => x.id === hit[1]); if (b) b.touched_at = nowIso(db); });
  return gone;
}
function dropLessons(db, ids) {
  const set = new Set(ids); db.lessons = db.lessons.filter((l) => !set.has(l.id));
  dropMedia(db, (m) => set.has(m.lesson_id)); db.attendees = db.attendees.filter((a) => !set.has(a.lesson_id));
  db.messages.forEach((m) => { if (set.has(m.lesson_id)) m.lesson_id = null; });
}
/* trg_lesson_imports_notify, word for word: one per recipient when done, never the importer; a finished import removed tells everyone told but the remover */
function onImportStatus(db, b, oldStatus) {
  if (b.status === oldStatus) return;
  const adults = adultsFor(db, b.player_id);
  if (b.status === "removed") {
    if (oldStatus !== "done") return;
    const n = b.lessons > 0 ? `${b.lessons} imported ${b.lessons === 1 ? "lesson" : "lessons"}` : `${b.files} imported ${b.files === 1 ? "file" : "files"}`;
    const span = importSpan(b.first_day, b.last_day) || null;
    [...new Set([b.coach_id, b.player_id, ...adults])].filter((x) => x && x !== b.removed_by).forEach((a) =>
      notify(db, a, "lesson", `${nameOf(db, b.removed_by)} removed ${n}`, span,
        a === b.coach_id ? { screen: "player", id: b.player_id } : a === b.player_id ? { screen: "home" } : { screen: "family", id: b.player_id }));
    return;
  }
  if (b.status !== "done" || b.lessons + b.files < 1) return;
  const n = b.lessons > 0 ? `${b.lessons} ${b.lessons === 1 ? "lesson" : "lessons"}` : `${b.files} ${b.files === 1 ? "file" : "files"}`;
  const span = importSpan(b.first_day, b.last_day);
  const mine = (l) => l.import_id === b.id || db.media.some((m) => m.import_id === b.id && m.lesson_id === l.id);
  const newest = db.lessons.filter(mine).sort((x, y) => String(y.lesson_date).localeCompare(String(x.lesson_date)) || String(y.created_at).localeCompare(String(x.created_at)))[0];
  const dl = newest ? { screen: "lesson", id: newest.id, import: b.id } : { screen: "home" };
  const df = { screen: "family", id: newest ? newest.id : null, import: b.id };
  const ws = (...xs) => xs.filter(Boolean).join(" · ") || null;
  if (b.coach_id !== b.imported_by) notify(db, b.coach_id, "lesson", b.imported_by === b.player_id ? `${nameOf(db, b.player_id)} imported ${n}` : `${n} imported for ${nameOf(db, b.player_id)}`,
    b.imported_by === b.player_id ? (span || null) : ws(nameOf(db, b.imported_by), span), dl);
  if (b.player_id !== b.imported_by) notify(db, b.player_id, "lesson", `${n} imported`, ws(span, nameOf(db, b.imported_by)), dl);
  adults.filter((a) => a !== b.imported_by).forEach((a) => notify(db, a, "lesson", `${firstOf(db, b.player_id)}'s lessons imported`, ws(n, span), df));
}
function setImportStatus(db, b, status, extra = {}) { const old = b.status; Object.assign(b, { status, touched_at: nowIso(db), ...extra }); onImportStatus(db, b, old); }
const importDays = (db, b) => { const days = db.lessons.filter((l) => l.import_id === b.id || db.media.some((m) => m.import_id === b.id && m.lesson_id === l.id)).map((l) => l.lesson_date).sort(); return [days[0] || null, days[days.length - 1] || null]; };
/* the RPCs of section 10c: import_targets, import_begin, import_lessons, undo_import, import_gate — the checks, the words, the idempotence */
function importRpc(db, fn, args, meId) {
  const S = scopeFor(db, meId); const fail = (msg) => ({ error: msg });
  if (fn === "import_targets") {
    const ids = [...new Set([...Object.values(db.profiles).filter((p) => isCoachOf(db, p.id, meId)).map((p) => p.id), meId, ...S.looked])];
    return { data: ids.map((id) => ({ player_id: id, role: importMay(db, meId, id) })).filter((r) => r.role) };
  }
  if (fn === "import_gate") {
    if (!meId || !importMay(db, meId, args.p_player)) return { data: "no" };
    const d = ymd(new Date(db.now()));
    if ((db.importTotal[d] || 0) >= 10000) return { data: "over" };
    db.importTotal[d] = (db.importTotal[d] || 0) + 1;
    const k = `${meId}|${d}`;
    if ((db.importUsage[k] || 0) >= 2000) { db.importTotal[d] -= 1; return { data: "over" }; }
    db.importUsage[k] = (db.importUsage[k] || 0) + 1;
    return { data: "ok" };
  }
  if (fn === "import_begin") {
    if (!args.p_id) return { data: null };
    if (!meId) return fail("Sign in first");
    if (!importMay(db, meId, args.p_player)) return fail("Not yours to import");
    if (!["golf", "tennis", "rowing", "squash", "padel", "equestrian"].includes(args.p_sport)) return fail("Unknown sport");
    if ((args.p_source || "whatsapp") !== "whatsapp") return fail("Unknown source");
    const held = db.lessons.filter((x) => x.player_id === args.p_player && x.import_id).length;
    let b = db.imports.find((x) => x.id === args.p_id);
    if (!b) { b = { id: args.p_id, coach_id: isCoachOf(db, args.p_player, meId) ? meId : (db.profiles[args.p_player] || {}).coach_id, player_id: args.p_player, imported_by: meId, removed_by: null, source: "whatsapp", sport: args.p_sport,
                    status: "adding", lessons: 0, files: 0, first_day: null, last_day: null, created_at: nowIso(db), touched_at: nowIso(db), done_at: null, swept_at: null }; db.imports.push(b); }
    else if (b.status === "adding" && b.imported_by === meId) b.touched_at = nowIso(db);
    if (b.imported_by !== meId || b.player_id !== args.p_player) return fail("Not your import");
    return { data: { status: b.status, lessons: b.lessons, room: Math.max(600 - held, 0) } };
  }
  if (fn === "import_lessons") {
    if (!args.p_id) return { data: null };
    if (!meId) return fail("Sign in first");
    const b = db.imports.find((x) => x.id === args.p_id);
    if (!b || b.imported_by !== meId) return fail("Not your import");
    if (b.status === "removed") return fail("That import was removed");
    if (b.status === "done") return { data: { status: "done", total: b.lessons, lessons: [] } };
    const r = importMay(db, meId, b.player_id); if (!r) return fail("Not yours to import");
    if (!isCoachOf(db, b.player_id, b.coach_id)) return fail(`${firstOf(db, b.player_id)} is with another coach now`);
    const arr = args.p_lessons == null ? [] : args.p_lessons;
    if (!Array.isArray(arr)) return fail("Nothing to import");
    if (arr.length > 50) return fail("Too many lessons at once");
    if (arr.reduce((n, l) => n + ((l && l.files) || []).length, 0) > 600) return fail("Too many files at once");
    if (db.lessons.filter((x) => x.player_id === b.player_id && x.import_id).length + arr.length > 600) return fail("Too many lessons");
    /* all or nothing, as the function's transaction is: checked first, written after */
    const today = ymd(new Date(db.now())), re = IMPORT_PATH(b.id), plan = [];
    for (const l of arr) {
      const d = /^\d{4}-\d{2}-\d{2}$/.test(String(l.day || "")) ? l.day : null, knd = l.kind || "private";
      if (!d || d < "2009-01-01" || d > today) return fail("A lesson needs a day");
      if (!["private", "practice"].includes(knd)) return fail("Unknown kind");
      const focus = String(l.focus || "").trim(); if (!focus) return fail("A lesson needs an area");
      if (String(l.note || "").length > 4000) return fail("Too long");
      if ((l.files || []).length > 200) return fail("Too many files on one day");
      if (focus.split(" · ").some((part) => !["Lesson", "Practice"].includes(part) && !(db.importAreas || []).includes(`${b.sport}|${part}`))) return fail("Unknown area");
      for (const f of (l.files || [])) {
        if (!["video", "photo", "audio"].includes(f.kind)) return fail("Unknown file kind");
        if (!re.test(String(f.path || ""))) return fail("A file outside this import");
        if (!/^[0-9a-f]{64}$/.test(String(f.hash || ""))) return fail("A file needs its hash");
        if (!db.files.media[f.path]) return fail("A file that isn't uploaded");
      }
      plan.push({ l, d, knd, focus });
    }
    const out = []; let nl = 0, nf = 0; const now = nowIso(db);
    const clamp = (at) => { const t = at ? new Date(at) : null; return t && !isNaN(t) && t.getTime() < db.now() ? t.toISOString() : now; };
    for (const { l, d, knd, focus } of plan) {
      const k = importKey(b.coach_id, b.player_id, d);
      let lesson = db.lessons.find((x) => x.import_key === k), st;
      if (!lesson) {
        lesson = addLesson(db, { id: uuid("1e000000"), coachId: b.coach_id, playerId: b.player_id, date: d, focus, notes: String(l.note || "").trim() || null, unread: false,
          sentBy: knd === "practice" ? b.player_id : r === "coach" ? null : meId, createdAt: clamp(l.at || `${d}T12:00:00Z`), kind: knd, importId: b.id, importKey: k });
        st = "added"; nl += 1;
      } else if (l.add) st = "appended";
      else { out.push({ day: d, state: "skipped" }); continue; }
      let n = 0;
      (l.files || []).forEach((f, i) => {
        if (db.media.some((m) => m.lesson_id === lesson.id && m.import_hash === f.hash)) return;
        const mrow = addMedia(db, { lessonId: lesson.id, kind: f.kind, path: f.path, createdAt: clamp(f.at), importId: b.id, importHash: f.hash }); n += 1;
        mrow.transcript = f.kind === "audio" && String(f.text || "").trim() ? String(f.text).trim().slice(0, 4000) : null;
      });
      /* the day's tip: a tip of its own on a lesson newly added, tied to it, and nobody is told (trg_tips_notify) */
      const tip = String(l.tip || "").trim().slice(0, 600);
      if (st === "added" && knd === "private" && tip) db.tips.push({ id: uuid("71000000"), coach_id: b.coach_id, player_id: b.player_id, title: tip.length <= 140 ? tip : `${tip.slice(0, 137).replace(/\s+\S*$/, "")}…`, body: tip.length > 140 ? tip : null, created_at: lesson.created_at, lesson_id: lesson.id });
      nf += n; out.push({ day: d, id: lesson.id, state: st, files: n });
    }
    b.lessons += nl; b.files += nf; b.touched_at = now; [b.first_day, b.last_day] = importDays(db, b);
    if (args.p_done) setImportStatus(db, b, b.lessons + b.files > 0 ? "done" : "removed", { done_at: now });
    return { data: { status: b.status, total: b.lessons, lessons: out } };
  }
  if (fn === "undo_import") {
    if (!args.p_id) return { data: null };
    if (!meId) return fail("Sign in first");
    const b = db.imports.find((x) => x.id === args.p_id);
    if (!b || b.status === "removed") return { data: 0 };
    const me = db.profiles[meId] || {}, sixteen = yearsOld(me.date_of_birth, db.now()) != null && yearsOld(me.date_of_birth, db.now()) >= 16;
    const may = meId === b.coach_id || (meId === b.player_id && (!juniorRow(me, db.now()) || sixteen)) || S.looked.includes(b.player_id) || (b.status === "adding" && meId === b.imported_by);
    if (!may) return fail("Not yours to remove");
    if (args.p_lesson) {
      const ids = db.lessons.filter((l) => l.id === args.p_lesson && l.import_id === b.id).map((l) => l.id); dropLessons(db, ids);
      const left = b.lessons - ids.length; b.lessons = Math.max(left, 0); b.touched_at = nowIso(db);
      if (left <= 0) setImportStatus(db, b, "removed", { removed_by: meId });
      return { data: ids.length };
    }
    const ids = db.lessons.filter((l) => l.import_id === b.id).map((l) => l.id); dropLessons(db, ids);
    dropMedia(db, (m) => m.import_id === b.id);
    setImportStatus(db, b, "removed", { removed_by: meId });
    return { data: ids.length };
  }
  return null;
}
/* netlify/functions/import-sweep.mjs, played on the mock's storage: the due batches, expiry, every file under a
   batch's folder that no row names removed, then swept — or the batch deleted when removed and nothing is left */
function importSweep(db) {
  const week = 7 * 86400000, due = db.imports.filter((b) => (["done", "removed"].includes(b.status) && (!b.swept_at || b.swept_at < b.touched_at)) || (b.status === "adding" && db.now() - new Date(b.touched_at) > week)).slice(0, 20);
  const out = { due: due.length, expired: 0, removed: 0 };
  due.forEach((b) => {
    if (b.status === "adding") { setImportStatus(db, b, b.lessons + b.files > 0 ? "done" : "removed", { done_at: nowIso(db) }); out.expired += 1; }
    const refs = new Set(db.media.filter((m) => String(m.storage_path).startsWith(`import/${b.id}/`)).map((m) => m.storage_path));
    Object.keys(db.files.media).filter((pth) => pth.startsWith(`import/${b.id}/`) && !refs.has(pth)).forEach((pth) => { delete db.files.media[pth]; out.removed += 1; });
    b.swept_at = new Date(db.now() + 1).toISOString();
    if (b.status === "removed" && !refs.size) db.imports = db.imports.filter((x) => x !== b);
  });
  return out;
}

/* ---------------------------------------------------------------- section 9: an account deleted (11 December) */
/* a booking still to come: not begun by the clock (the mock's day and minute are the server's) */
const minutesOf = (t) => { const m = /^\s*(\d{1,2}):(\d{2})\s*([ap]m)\s*$/i.exec(String(t || "")); if (!m) return null; return ((Number(m[1]) % 12) + (/p/i.test(m[3]) ? 12 : 0)) * 60 + Number(m[2]); };
function bookingAhead(db, b) {
  const n = new Date(db.now()), today = ymd(n);
  if (b.booking_date !== today) return b.booking_date > today;
  const at = minutesOf(b.start_time);
  return at == null || at > n.getHours() * 60 + n.getMinutes();
}
/* group_without(): a person off a coach's group — the id and the name beside it, or in a group of names alone, where
   byName says it is their own coach's, the name the first time it is there */
function groupWithout(g, id, name, byName) {
  if (!g || typeof g !== "object" || Array.isArray(g)) return g;
  const ids = Array.isArray(g.memberIds) ? g.memberIds.map(String) : [], names = Array.isArray(g.members) ? g.members : null;
  const at = ids.indexOf(String(id));
  const dropName = (list) => { const i = list.indexOf(name); return i < 0 ? list : [...list.slice(0, i), ...list.slice(i + 1)]; };
  if (at >= 0) {
    const out = { ...g, memberIds: [...ids.slice(0, at), ...ids.slice(at + 1)] };
    if (names && names.length === ids.length && names[at] === name) return { ...out, members: [...names.slice(0, at), ...names.slice(at + 1)] };
    return names && name ? { ...out, members: dropName(names) } : out;
  }
  if (ids.length || !byName || !names || !name) return g;
  return { ...g, members: dropName(names) };
}
/* delete_my_account(), as nosca.sql section 9 does it: one transaction — as a player, the lessons ahead cancelled and
   each coach told once, a junior's adults told; as a coach, the same for each player and a junior's adults, the
   lessons with a player or with people at them kept under no coach and the rest gone, an import still filling gone;
   the person off every coach's notes and groups, a used code's label cleared; the last adult of a family with a
   junior may still go, the junior and the junior's coaches told; then every row only theirs, as the foreign keys
   say. Files are the sweep's. */
function deleteAccountIn(db, me) {
  const mine = db.profiles[me]; if (!mine) return;
  const LEFT = "Left Nosca", live = ["requested", "confirmed"];
  const name = nameOf(db, me), first = firstOf(db, me), fid = mine.family_id;
  const ahead = (n) => (n > 0 ? `${n} ${n === 1 ? "lesson" : "lessons"} ahead cancelled` : null);
  /* 1 · as a player: the asks left open take their notices with them */
  const asks = db.bookings.filter((b) => b.player_id === me && b.status === "requested");
  const reqs = db.requests.filter((r) => r.player_id === me && r.status === "pending");
  db.notifications = db.notifications.filter((x) => !(x.data && ((x.kind === "booking" && asks.some((b) => b.id === x.data.id && b.coach_id === x.user_id))
    || (x.kind === "request" && reqs.some((r) => r.id === x.data.id && r.coach_id === x.user_id)))));
  new Set([...coachIdsOf(db, me), ...db.bookings.filter((b) => b.player_id === me && live.includes(b.status)).map((b) => b.coach_id)]).forEach((c) => {
    if (!c || c === me) return;
    const n = cancelAhead(db, me, c, LEFT);
    if (n > 0 || isCoachOf(db, me, c)) notify(db, c, "gone", `${name} left Nosca`, ahead(n), { screen: "roster" });
  });
  cancelAhead(db, me, null, LEFT);
  adultsFor(db, me).forEach((a) => notify(db, a, "gone", `${first}'s account was deleted`, null, { screen: "family" }));
  /* 2 · as a coach: each player's lessons ahead, then the groups', each player told once */
  const counts = new Map();
  new Set([...Object.values(db.profiles).filter((x) => isCoachOf(db, x.id, me)).map((x) => x.id),
           ...db.bookings.filter((b) => b.coach_id === me && b.player_id && live.includes(b.status)).map((b) => b.player_id)]).forEach((pl) => {
    if (pl === me) return;
    const n = cancelAhead(db, pl, me, LEFT);
    if (n > 0 || isCoachOf(db, pl, me)) counts.set(pl, n);
  });
  const groupsAhead = db.bookings.filter((b) => b.coach_id === me && !b.player_id && live.includes(b.status));
  cancelAhead(db, null, me, LEFT);
  const byGroup = {};
  groupsAhead.filter((b) => b.status === "cancelled" && b.cancel_reason === LEFT).forEach((b) => { byGroup[b.group_name] = (byGroup[b.group_name] || 0) + 1; });
  Object.entries(byGroup).forEach(([g, k]) => groupMembers(db, me, g).forEach((m) => counts.set(m, (counts.get(m) || 0) + k)));
  counts.forEach((n, pl) => {
    notify(db, pl, "gone", `${name} left Nosca`, ["Your lessons stay with you", ahead(n)].filter(Boolean).join(" · "), { screen: "home" });
    adultsFor(db, pl).forEach((a) => notify(db, a, "gone", `${name} left Nosca`, [`${firstOf(db, pl)} keeps every lesson`, ahead(n)].filter(Boolean).join(" · "), { screen: "family", id: pl }));
  });
  /* the coach's lessons with neither a player nor anybody at them go; an import still filling goes */
  const lonely = db.lessons.filter((l) => l.coach_id === me && !l.player_id && !db.attendees.some((a) => a.lesson_id === l.id)).map((l) => l.id);
  const filling = (db.imports || []).filter((b) => b.status === "adding" && (b.coach_id === me || b.imported_by === me));
  dropLessons(db, [...lonely, ...db.lessons.filter((l) => filling.some((b) => b.id === l.import_id)).map((l) => l.id)]);
  dropMedia(db, (m) => filling.some((b) => b.id === m.import_id));
  db.imports = (db.imports || []).filter((b) => !filling.includes(b));
  /* an ask to delete has nobody behind it now: withdrawn, with its notices */
  db.lessons.forEach((l) => { if (l.coach_id === me && l.delete_asked_at) { l.delete_asked_at = null; db.notifications = db.notifications.filter((x) => !(x.data && x.data.id === l.id && / asked to delete /.test(x.title))); } });
  /* 3 · erasure */
  Object.values(db.prefs).forEach((pr) => {
    if (pr.player_notes && typeof pr.player_notes === "object" && !Array.isArray(pr.player_notes) && me in pr.player_notes) { const pn = { ...pr.player_notes }; delete pn[me]; pr.player_notes = pn; }
    if (Array.isArray(pr.groups)) pr.groups = pr.groups.map((g) => groupWithout(g, me, name, isCoachOf(db, me, pr.id)));
  });
  db.accessCodes.forEach((c) => { if (c.used_by === me) c.label = null; });
  db.messages.forEach((m) => { if (m.sender_id === me && "sender_name" in m) m.sender_name = null; });
  /* 4 · the family: the last adult may go, and the juniors and their coaches are told */
  if (fid) {
    Object.values(db.profiles).filter((x) => x.family_id === fid && x.id !== me && juniorRow(x, db.now())).forEach((j) => {
      const adults = adultsFor(db, j.id);
      if (!adults.includes(me) || adults.some((a) => a !== me)) return;
      notify(db, j.id, "gone", `${name} left Nosca`, "Your family has no adult in it now", { screen: "family" });
      coachIdsOf(db, j.id).forEach((c) => { if (c !== me) notify(db, c, "gone", `${nameOf(db, j.id)}'s parent left Nosca`, `No adult looks after ${firstOf(db, j.id)}'s account now`, { screen: "player", id: j.id }); });
    });
    mine.family_id = null;
    if (!Object.values(db.profiles).some((x) => x.family_id === fid)) delete db.families[fid];
  }
  /* 5 · the account, and every row only theirs (section 2's foreign keys) */
  Object.values(db.profiles).forEach((x) => { if (x.coach_id === me) x.coach_id = null; });
  db.links.filter((l) => l.coach_id === me).forEach((l) => dropLink(db, l.player_id, me));
  db.links = db.links.filter((l) => l.player_id !== me);
  db.competitions = db.competitions.filter((c) => c.player_id !== me && !(c.coach_id === me && !c.player_id));
  db.competitions.forEach((c) => { if (c.coach_id === me) c.coach_id = null; });
  dropLessons(db, db.lessons.filter((l) => l.player_id === me).map((l) => l.id));
  db.lessons.forEach((l) => { if (l.coach_id === me) l.coach_id = null; if (l.sent_by === me) l.sent_by = null; if (l.deleted_by === me) l.deleted_by = null; });
  db.attendees = db.attendees.filter((a) => a.player_id !== me);
  db.drills = db.drills.filter((d) => d.coach_id !== me && d.player_id !== me);
  db.tips = db.tips.filter((x) => x.coach_id !== me && x.player_id !== me && (!x.lesson_id || db.lessons.some((l) => l.id === x.lesson_id)));
  const sessions = new Set(db.sessions.filter((x) => x.coach_id === me).map((x) => x.id));
  db.sessions = db.sessions.filter((x) => !sessions.has(x.id));
  db.marks = db.marks.filter((m) => !sessions.has(m.session_id) && m.player_id !== me);
  const bookings = new Set(db.bookings.filter((b) => b.coach_id === me || b.player_id === me).map((b) => b.id));
  db.bookings = db.bookings.filter((b) => !bookings.has(b.id));
  db.bookings.forEach((b) => { if (b.logged_id && !db.lessons.some((l) => l.id === b.logged_id)) b.logged_id = null; });
  db.absences = db.absences.filter((a) => !bookings.has(a.booking_id) && a.player_id !== me && a.coach_id !== me);
  db.absences.forEach((a) => { if (a.set_by === me) a.set_by = null; });
  db.recurring = db.recurring.filter((r) => r.coach_id !== me && r.player_id !== me);
  db.bookings.forEach((b) => { if (b.recurring_id && !db.recurring.some((r) => r.id === b.recurring_id)) b.recurring_id = null; });
  db.messages = db.messages.filter((m) => m.coach_id !== me && m.player_id !== me);
  db.messages.forEach((m) => { if (m.sender_id === me) m.sender_id = null; if (m.lesson_id && !db.lessons.some((l) => l.id === m.lesson_id)) m.lesson_id = null; });
  db.reviews = db.reviews.filter((r) => r.coach_id !== me && r.player_id !== me);
  db.requests = db.requests.filter((r) => r.coach_id !== me && r.player_id !== me);
  db.notifications = db.notifications.filter((x) => x.user_id !== me);
  db.pushSubs = db.pushSubs.filter((x) => x.user_id !== me);
  delete db.prefs[me];
  const imports = new Set((db.imports || []).filter((b) => b.player_id === me).map((b) => b.id));
  db.imports = (db.imports || []).filter((b) => !imports.has(b.id));
  db.imports.forEach((b) => { if (b.coach_id === me) b.coach_id = null; if (b.imported_by === me) b.imported_by = null; if (b.removed_by === me) b.removed_by = null; });
  db.lessons.forEach((l) => { if (imports.has(l.import_id)) l.import_id = null; });
  db.media.forEach((m) => { if (imports.has(m.import_id)) m.import_id = null; });
  Object.values(db.families).forEach((f) => { if (f.created_by === me) f.created_by = null; });
  /* access_codes.used_by is on delete set null: the code stays spent, by nobody now */
  db.accessCodes.forEach((c) => { if (c.used_by === me) c.used_by = null; if (c.created_by === me) c.created_by = null; });
  delete db.profiles[me]; for (const k of Object.keys(db.users)) if (db.users[k].id === me) delete db.users[k];
}
/* THE SWEEP'S SECOND PASS (netlify/functions/import-sweep.mjs), played on the mock's buckets: in every account's folder
   (a lesson's folder in it, no deeper) and every import folder whose batch has gone, a file no row names that is two
   days old by db.now() goes — a lesson's file, a clip's poster and a profile's picture are named. A file with no date
   (a suite that wrote one by hand), a dot-file and anything else are left. */
const SWEEP_HOLD_MS = 48 * 3600 * 1000;
const ACCOUNT_DIR = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
function orphanSweep(db) {
  const t = db.now(); const out = { orphaned: 0, kept: 0 };
  const named = (bucket, p) => (bucket === "media"
    ? db.media.some((m) => m.storage_path === p) || (p.endsWith(".jpg") && db.media.some((m) => m.storage_path === p.slice(0, -4)))
    : Object.values(db.profiles).some((x) => x.avatar_path === p));
  for (const bucket of ["media", "avatars"]) for (const [p, f] of Object.entries(db.files[bucket] || {})) {
    const parts = p.split("/");
    const ours = bucket === "media" && parts[0] === "import"
      ? parts.length === 3 && ACCOUNT_DIR.test(parts[1]) && !(db.imports || []).some((b) => b.id === parts[1])
      : ACCOUNT_DIR.test(parts[0]) && parts.length >= 2 && parts.length <= 3;
    if (!ours || parts[parts.length - 1].startsWith(".")) continue;
    const at = Math.max(Date.parse(f && f.created_at) || 0, Date.parse(f && f.updated_at) || 0);
    if (!at || t - at < SWEEP_HOLD_MS) continue;
    if (named(bucket, p)) { out.kept += 1; continue; }
    delete db.files[bucket][p]; if (bucket === "media") delete db.posterFiles[p]; out.orphaned += 1;
  }
  return out;
}
/* export_my_data(), as nosca.sql section 9 answers it: everything about the caller, read as them — the same sections,
   the rows filtered by what the caller may read (scopeFor) and by what is about them */
function exportOf(db, me) {
  const S = scopeFor(db, me); const mine = db.profiles[me]; if (!mine) return null;
  const nm = (id) => { const x = db.profiles[id]; return x && S.profileVisible(x) ? x.name : null; };
  const lessons = db.lessons.filter((l) => S.lessonVisible(l) && (l.coach_id === me || l.player_id === me || l.sent_by === me || db.attendees.some((a) => a.lesson_id === l.id && a.player_id === me)));
  const files = db.media.filter((m) => lessons.some((l) => l.id === m.lesson_id));
  const groupIds = db.bookings.filter((b) => !b.player_id && b.group_name && groupMembers(db, b.coach_id, b.group_name).includes(me)).map((b) => b.id);
  const fam = mine.family_id ? db.families[mine.family_id] : null;
  const by = (k) => (a, b) => String(a[k] || "").localeCompare(String(b[k] || ""));
  return {
    exported_at: nowIso(db),
    profile: { ...mine },
    family: fam ? { name: fam.name, code: fam.code, created_at: fam.created_at, members: Object.values(db.profiles).filter((x) => x.family_id === fam.id).map((x) => ({ name: x.name, under_18: juniorRow(x, db.now()) })) } : null,
    coaches: coachIdsOf(db, me).map((c) => ({ player_id: me, coach_id: c, coach: nm(c) })),
    players: Object.values(db.profiles).filter((x) => isCoachOf(db, x.id, me)).map((x) => ({ player_id: x.id, coach_id: me, player: x.name })),
    lessons: lessons.slice().sort(by("lesson_date")).map((l) => ({ ...l, coach: nm(l.coach_id), player: l.group_name || nm(l.player_id), files: files.filter((m) => m.lesson_id === l.id) })),
    bookings: db.bookings.filter((b) => b.coach_id === me || b.player_id === me || groupIds.includes(b.id)).map((b) => ({ ...b, coach: nm(b.coach_id), player: b.group_name || nm(b.player_id) })),
    not_going: db.absences.filter((a) => a.player_id === me || a.set_by === me),
    messages: db.messages.filter((m) => S.playerScope(m.player_id) || m.coach_id === me).filter((m) => m.coach_id === me || m.player_id === me || m.sender_id === me)
      .map((m) => ({ ...m, coach: nm(m.coach_id), player: nm(m.player_id), from: nm(m.sender_id) })),
    drills: db.drills.filter((d) => d.coach_id === me || d.player_id === me),
    tips: db.tips.filter((x) => x.coach_id === me || x.player_id === me),
    competitions: db.competitions.filter((c) => c.coach_id === me || c.player_id === me),
    standing_lessons: db.recurring.filter((r) => r.coach_id === me || r.player_id === me),
    reviews: db.reviews.filter((r) => r.coach_id === me || r.player_id === me),
    registers: db.sessions.filter((x) => x.coach_id === me).map((x) => ({ ...x, marks: db.marks.filter((m) => m.session_id === x.id).map((m) => ({ player: nm(m.player_id), state: m.state })) })),
    attendance: db.marks.filter((m) => m.player_id === me).map((m) => { const x = db.sessions.find((y) => y.id === m.session_id) || {}; return { register: x.label || null, day: x.session_date || null, state: m.state }; }),
    requests: db.requests.filter((r) => r.coach_id === me || r.player_id === me).map((r) => ({ ...r, coach: nm(r.coach_id), player: nm(r.player_id) })),
    imports: (db.imports || []).filter((b) => b.coach_id === me || b.player_id === me || b.imported_by === me),
    notifications: db.notifications.filter((x) => x.user_id === me),
    preferences: db.prefs[me] ? { ...db.prefs[me] } : null,
    devices: db.pushSubs.filter((x) => x.user_id === me).map((x) => ({ endpoint: x.endpoint, browser: x.ua || null, created_at: x.created_at || null })),
    files: [...new Set(files.map((m) => m.storage_path))].map((path) => ({ bucket: "media", path })).concat(mine.avatar_path ? [{ bucket: "avatars", path: mine.avatar_path }] : []),
  };
}

/* ---------------------------------------------------------------- section 5: the sign-up trigger */
function signupTrigger(db, u) {
  const m = u.meta || {};
  let role = String(m.role || "").trim().toLowerCase(); if (!["coach", "player"].includes(role)) role = "player";
  const name = String(m.name || "").trim() || u.email.split("@")[0];
  const sport = String(m.sport || "").trim().toLowerCase() || "golf";
  let type = String(m.account_type || "").trim().toLowerCase();
  if (role === "coach") type = "coach"; else if (!["adult", "junior", "parent"].includes(type)) type = null;
  const dob = /^\d{4}-\d{2}-\d{2}$/.test(m.date_of_birth || "") ? m.date_of_birth : null;
  const ccode = String(m.coach_code || "").trim().toUpperCase(), fcode = String(m.family_code || "").trim().toUpperCase();
  const coach = role === "player" && ccode ? Object.values(db.profiles).find((p) => p.role === "coach" && String(p.invite_code || "").toUpperCase() === ccode) : null;
  /* a family code is looked at only while the count of wrong ones allows it, and a wrong one is counted (11 December) */
  let fam = null;
  if (fcode && (db.noFamilyDoor || !codeWait(db, "family", null))) {
    fam = Object.values(db.families).find((f) => f.code === codeOf(fcode)) || null;
    if (!fam && !db.noFamilyDoor) codeMissed(db, "family", null);
  }
  /* THE PILOT'S DOOR (section 5b): a coach's account stands only on an access code claimed with it — no code,
     or one used, revoked or expired, and there is no account at all (null: the one refusal the trigger makes on
     purpose). Open, or on a project without the door, no code is asked for and none is spent. */
  if (role === "coach" && !db.noAccess && db.coachSignup !== "open" && !claimAccessCode(db, m.access_code, u.id)) return null;
  const row = addProfile(db, { id: u.id, role, name, sport, type, dob, phone: String(m.phone || "").trim() || null, familyId: null, established: false });
  /* THE FAMILY'S DOOR: a junior, or anybody into a family with no junior, joins at once; an adult into a family with a
     junior asks — no family, and none of their own for a parent */
  if (fam) {
    if (db.noFamilyDoor || juniorRow(row, db.now()) || !familyHasJunior(db, fam.id)) { row.family_id = fam.id; onFamilyJoin(db, row); }
    else addFamilyRequest(db, { familyId: fam.id, personId: row.id });
  } else if (type === "parent") { fam = addFamily(db, { createdBy: u.id }); row.family_id = fam.id; }
  if (coach) addRequest(db, { playerId: u.id, coachId: coach.id, notify: true });
  return row;
}

/* ---------------------------------------------------------------- what the caller may see */
/* the tables whose rows pair a coach with a player (the roster guard), and the columns of their own row a person may change */
const PAIRED = ["lessons", "drills", "tips", "bookings", "recurring", "competitions"];
const coachOfPlayer = (db, pid) => (db.profiles[pid] || {}).coach_id || null;
/* is_coach_of(): the guard asks whether this coach is one of the player's */
const offPaired = (db, pid, cid) => !isCoachOf(db, pid, cid);

/* GROWING UP (11 December; nosca.sql 10d): the notices, once each where they carry an age (growing_tell) */
function growingTell(db, userId, title, body, kid, screen, age = null) {
  if (!userId) return false;
  if (age && db.notifications.some((n) => n.user_id === userId && n.kind === "growing" && n.data && n.data.kid === kid && n.data.age === age)) return false;
  const data = { screen, kid }; if (age) data.age = age; if (screen === "player") data.id = kid;
  notify(db, userId, "growing", title, body || null, data); return true;
}
const growNice = (ymd) => niceDate(`${ymd}T12:00:00`);
const growNames = (db, ids) => { const xs = ids.map((id) => firstOf(db, id)); return xs.length < 2 ? (xs[0] || null) : `${xs.slice(0, -1).join(", ")} and ${xs[xs.length - 1]}`; };
function growingRpc(db, meId, S, fn, args) {
  const today = irishDay(db.now()), now = nowIso(db);
  if (fn === "ask_self_step") {
    if (!meId) return { error: "You need to be signed in to do that." };
    const j = db.profiles[meId];
    if (!j || !j.date_of_birth || !juniorRow(j, db.now())) return { error: "There is nothing to ask." };
    const sixteen = growDay(j.date_of_birth, 16);
    if (today < shiftDay(sixteen, -30)) return { error: `You can ask from ${growNice(shiftDay(sixteen, -30))}.` };
    if (stepAllowed(j)) return { error: "A parent has said yes already." };
    if (!j.self_no_at) return { error: "Waiting for a parent to answer." };
    if (j.self_asked_at && Date.parse(j.self_asked_at) > Date.parse(j.self_no_at)) return { error: "You've asked already." };
    const again = shiftDay(irishDay(Date.parse(j.self_no_at)), 30);
    if (today < again) return { error: `You can ask again from ${growNice(again)}.` };
    j.self_asked_at = now;
    adultsFor(db, meId).forEach((a) => growingTell(db, a, `${firstOf(db, meId)} asked to book lessons and message the coach`, null, meId, "family"));
    return { data: true };
  }
  if (!args.p_junior) return { data: null };
  if (!meId) return { error: "You need to be signed in to do that." };
  const j = db.profiles[args.p_junior];
  if (fn === "set_junior_birthday") {
    if (!S.looked.includes(args.p_junior)) return { error: "Only an adult in the family can change that." };
    const dob = args.p_dob || null;
    if (!dob) return { error: "Pick a date of birth." };
    if (dob > today) return { error: "A date of birth can't be in the future." };
    if (!juniorRow({ ...j, date_of_birth: dob }, db.now())) return { error: "A date of birth can't move an account across 18 here. Contact us to change it." };
    if (j.date_of_birth === dob) return { data: dob };
    const verb = j.date_of_birth ? "changed" : "added"; j.date_of_birth = dob;
    growingTell(db, j.id, `${firstOf(db, meId)} ${verb} your date of birth`, null, j.id, "account");
    adultsFor(db, j.id).filter((a) => a !== meId).forEach((a) => growingTell(db, a, `${firstOf(db, meId)} ${verb} ${firstOf(db, j.id)}'s date of birth`, null, j.id, "family"));
    return { data: dob };
  }
  /* answer_self_step */
  if (!S.looked.includes(args.p_junior)) return { error: "Only an adult in the family can answer that." };
  const kid = firstOf(db, j.id), who = firstOf(db, meId);
  if (!j.date_of_birth) return { error: `Add ${kid}'s date of birth first.` };
  const sixteen = growDay(j.date_of_birth, 16);
  if (today < shiftDay(sixteen, -30)) return { error: `That can be answered from ${growNice(shiftDay(sixteen, -30))}.` };
  const was = stepAllowed(j), onDay = today >= sixteen, others = adultsFor(db, j.id).filter((a) => a !== meId);
  if (args.p_yes) {
    if (was) return { data: "allowed" };
    j.self_ok_at = now; j.self_ok_by = meId;
    const from = onDay ? null : `From ${growNice(sixteen)}`;
    growingTell(db, j.id, `${who} allowed booking and messages`, from, j.id, "account");
    others.forEach((a) => growingTell(db, a, `${who} allowed ${kid} to book lessons and message the coach`, from, j.id, "family"));
    if (onDay) coachIdsOf(db, j.id).forEach((c) => growingTell(db, c, `${nameOf(db, j.id)} can message you now`, `${kid}'s parents still read the thread`, j.id, "player", "16"));
    return { data: "allowed" };
  }
  if (was) {
    j.self_no_at = now; j.self_no_by = meId;
    growingTell(db, j.id, "Booking and messages are with your parents again", `${who} switched it off`, j.id, "account");
    others.forEach((a) => growingTell(db, a, `${who} switched off ${kid}'s booking and messages`, null, j.id, "family"));
    if (onDay) coachIdsOf(db, j.id).forEach((c) => growingTell(db, c, `${nameOf(db, j.id)}'s messages go through the parents again`, null, j.id, "player"));
    return { data: "off" };
  }
  if (j.self_no_at && (!j.self_asked_at || Date.parse(j.self_asked_at) < Date.parse(j.self_no_at))) return { data: "not yet" };
  j.self_no_at = now; j.self_no_by = meId;
  growingTell(db, j.id, `${who} said not yet`, `You can ask again from ${growNice(shiftDay(today, 30))}`, j.id, "account");
  others.forEach((a) => growingTell(db, a, `${who} said not yet for ${kid}`, null, j.id, "family"));
  return { data: "not yet" };
}
/* graduate(): 18 needs nobody's yes — the adults' notices about the graduate go, the account is an adult's, the
   family is left (and removed when it is left empty), and everybody it concerns is told */
function graduate(db, id) {
  const g = db.profiles[id], at = db.now(), today = irishDay(at);
  if (!g || g.role !== "player" || g.account_type !== "junior" || !g.date_of_birth || juniorRow(g, at)) return false;
  const fam = g.family_id;
  const adults = fam ? Object.values(db.profiles).filter((p) => p.family_id === fam && p.id !== g.id && adultRow(p, at)).map((p) => p.id) : [];
  const kid = firstOf(db, g.id), whole = nameOf(db, g.id), onDay = growDay(g.date_of_birth, 18) === today;
  const f = fam ? db.families[fam] : null;
  const famword = f ? ((f.name || "").trim() || `${firstOf(db, f.created_by)}'s family`) : null;
  const lessonIds = new Set(db.lessons.filter((l) => l.player_id === g.id).map((l) => String(l.id)));
  const bookingIds = new Set(db.bookings.filter((b) => b.player_id === g.id).map((b) => String(b.id)));
  const attended = new Set(db.attendees.filter((a) => a.player_id === g.id).map((a) => String(a.lesson_id)));
  db.notifications = db.notifications.filter((n) => {
    if (!adults.includes(n.user_id)) return true;
    const d = n.data || {};
    if ("kid" in d) return d.kid !== g.id;
    const nid = d.id != null ? String(d.id) : null;
    if (nid === g.id || lessonIds.has(nid) || bookingIds.has(nid)) return false;
    if ((String(n.title || "").startsWith(`${kid}'s `) || String(n.title || "").endsWith(` for ${kid}`)) && attended.has(nid)) return false;
    return true;
  });
  g.account_type = "adult";
  if (fam) { g.family_id = null; if (!Object.values(db.profiles).some((p) => p.family_id === fam)) delete db.families[fam]; }
  growingTell(db, g.id, "Your account is yours alone now", fam ? `You've left ${famword || "the family"} on Nosca` : null, g.id, "account", "18");
  adults.forEach((a) => growingTell(db, a, `${kid} ${onDay ? "is 18 today" : "is 18"}`, `${kid} has left the family on Nosca`, g.id, "family", "18"));
  coachIdsOf(db, g.id).forEach((c) => growingTell(db, c, `${whole} ${onDay ? "is 18 today" : "is 18"}`, `${kid} books and messages you now`, g.id, "player", "18"));
  return true;
}
/* THE LEVER: age_steps() as the hourly job runs it at nine in the morning, on the day the mock's clock says (set
   db.now to the day first). The type follows the date, the 18-year-olds graduate, and each milestone's notice goes
   on its day, once. Returns how many it wrote or tidied. */
function ageSteps(db, hour = 9) {
  if (hour !== 9) return 0;
  const at = db.now(), today = irishDay(at); let n = 0;
  const players = () => Object.values(db.profiles).filter((p) => p.role === "player" && p.date_of_birth);
  players().filter((p) => juniorRow(p, at) && p.account_type !== "junior").forEach((p) => { p.account_type = "junior"; });
  players().filter((p) => p.account_type === "junior" && !juniorRow(p, at)).forEach((p) => { if (graduate(db, p.id)) n += 1; });
  players().filter((p) => juniorRow(p, at) && today >= shiftDay(growDay(p.date_of_birth, 16), -30)).forEach((r) => {
    const s16 = growDay(r.date_of_birth, 16), s18 = growDay(r.date_of_birth, 18), allowed = stepAllowed(r), answered = !!(r.self_ok_at || r.self_no_at);
    const kid = firstOf(db, r.id), whole = nameOf(db, r.id), adults = adultsFor(db, r.id), coaches = coachIdsOf(db, r.id);
    const tell = (u, t, b, sc, age) => { if (growingTell(db, u, t, b, r.id, sc, age)) n += 1; };
    if (today === shiftDay(s16, -30) && !allowed) {
      tell(r.id, `You turn 16 on ${growNice(s16)}`, "A parent can then let you book lessons and message your coach", "account", "16-30");
      adults.forEach((a) => tell(a, `${kid} turns 16 on ${growNice(s16)}`, `${kid} can then book lessons and message the coach, if you allow it`, "family", "16-30"));
    } else if (today === shiftDay(s16, -7) && !answered) {
      adults.forEach((a) => tell(a, `${kid} turns 16 on ${growNice(s16)}`, "Nobody has answered yet", "family", "16-7"));
    } else if (today === s16 && allowed) {
      const names = growNames(db, adults);
      tell(r.id, "You can book lessons and message your coach now", names ? `${names} still see your lessons and messages` : null, "account", "16");
      adults.forEach((a) => tell(a, `${kid} books lessons and messages the coach now`, `You still see everything until ${kid} is 18`, "family", "16"));
      coaches.forEach((c) => tell(c, `${whole} can message you now`, `${kid}'s parents still read the thread`, "player", "16"));
    } else if (today === s16 && !answered) {
      tell(r.id, "You're 16 today", "Waiting for a parent to answer", "account", "16");
      adults.forEach((a) => tell(a, `${kid} is 16 today`, "Nobody has answered yet", "family", "16"));
    } else if (today === shiftDay(s16, 14) && !answered) {
      adults.forEach((a) => tell(a, `${kid} is 16`, "Still waiting for an answer", "family", "16+14"));
    } else if (today === shiftDay(s18, -30) || today === shiftDay(s18, -7)) {
      const age = today === shiftDay(s18, -30) ? "18-30" : "18-7";
      tell(r.id, `Your account becomes yours alone on ${growNice(s18)}`, "Your parents stop seeing your lessons and messages then", "account", age);
      adults.forEach((a) => tell(a, `${kid} turns 18 on ${growNice(s18)}`, `${kid}'s lessons and messages stop showing to you then`, "family", age));
      if (age === "18-7") coaches.forEach((c) => tell(c, `${whole} turns 18 on ${growNice(s18)}`, `${kid} books and messages you from then`, "player", "18-7"));
    }
  });
  return n;
}
function scopeFor(db, meId) {
  const mine = db.profiles[meId] || null;
  const all = Object.values(db.profiles);
  const at = db.now();
  const famId = mine ? mine.family_id : null;
  const iAmJunior = mine ? juniorRow(mine, at) : false;
  const famOthers = famId ? all.filter((x) => x.family_id === famId && x.id !== meId) : [];
  const looked = mine && adultRow(mine, at) ? famOthers.filter((x) => juniorRow(x, at)).map((x) => x.id) : [];   // my_family_ids(): an adult of the family
  const managesSelf = mine ? managesSelfRow(mine, at) : true;                                       // manages_self()
  const lookedCoaches = looked.flatMap((id) => coachIdsOf(db, id));                                // my_family_coach_ids()
  const guardians = [];                                                                             // my_players_guardian_ids()
  all.filter((j) => isCoachOf(db, j.id, meId) && j.family_id && juniorRow(j, at)).forEach((j) => all.filter((a) => a.family_id === j.family_id && a.id !== j.id && adultRow(a, at)).forEach((a) => guardians.push(a.id)));
  /* a coach you asked: while they decide, and for 30 days after a refusal (my_pending_coach_ids) */
  const pendingCoaches = db.requests.filter((r) => r.player_id === meId && (r.status === "pending"
    || (r.status === "declined" && r.decided_at && Date.now() - new Date(r.decided_at) < 30 * 86400000))).map((r) => r.coach_id);
  const requesting = db.requests.filter((r) => r.coach_id === meId && r.status === "pending").map((r) => r.player_id);
  /* my_family_requester_ids(): somebody asking to join my family, while I answer for it */
  const mayAnswer = (fid) => !!fid && familyAnswerers(db, fid).includes(meId);
  const familyAskers = famId && mayAnswer(famId) ? db.familyRequests.filter((r) => r.status === "pending" && r.family_id === famId).map((r) => r.person_id) : [];
  const profileVisible = (x) => !!mine && (x.id === meId || x.coach_id === meId || isCoachOf(db, x.id, meId) || isCoachOf(db, meId, x.id) || (!!x.family_id && x.family_id === famId)
    || lookedCoaches.includes(x.id) || guardians.includes(x.id) || pendingCoaches.includes(x.id) || requesting.includes(x.id) || familyAskers.includes(x.id));
  const playerScope = (pid) => pid === meId || looked.includes(pid);
  const isCoach = !!mine && mine.role === "coach";
  /* my_lesson_ids(): a group lesson you were actually marked at stays
     yours, even after you leave that coach */
  const attendedIds = db.attendees.filter((a) => a.player_id === meId || looked.includes(a.player_id)).map((a) => a.lesson_id);
  /* the restrictive policy: a lesson whose import is still filling is read by its importer alone */
  /* "lessons: yours, your family's, and the group lessons you were at" (5 December): a coach's group lesson is no
     longer every one of their players' to read — only the people marked at it, and a junior's adults */
  /* …and an earlier lesson a player shared with you, their coach now (11 December; my_shared_lesson_ids) */
  const lessonVisible = (l) => !importHeld(db, l, meId) && (l.coach_id === meId || playerScope(l.player_id)
    || attendedIds.includes(l.id) || (partingOn(db) && sharedWith(db, meId, l)));
  /* past_name_of(): the name of somebody the reader, or a junior they look after, has parted from */
  const pastName = (id) => (partingOn(db) && mine ? pastNameOf(db, meId, looked, id) : null);
  return { mine, famId, iAmJunior, managesSelf, looked, profileVisible, playerScope, isCoach, lessonVisible, mayAnswer, pastName };
}

/* THE VIEW'S OWN COLUMNS, READ FROM nosca.sql (5 December). The app reads
   lessons through lessons_view and nothing else, and this used to hand it
   the whole lesson row (`...l`): lesson_delete() and lesson_delete_ask()
   wrote deleted_at and delete_asked_at, the real view never selected
   either, and every suite passed while on the real database a lesson its
   player deleted stayed in the coach's app and the coach's ask never
   reached the player. So the columns the mock's view carries are the ones
   section 11 selects off `l`, read from the file itself — a column the
   app needs and the view lacks now fails here as it would in production.
   NOSCA_SQL=<file> reads another copy of the file: an older one shows a
   suite what a project whose SQL has not been re-run would hand the app. */
const VIEW_LESSON_COLS = (() => {
  try {
    const sql = require("fs").readFileSync(process.env.NOSCA_SQL || path.join(ROOT, "supabase/nosca.sql"), "utf8");
    const m = /create view public\.lessons_view[\s\S]*?\nselect\n([\s\S]*?)\nfrom public\.lessons l\b/.exec(sql);
    const cols = m ? [...m[1].matchAll(/^\s*l\.([a-z_]+)\s*,?\s*(?:--.*)?$/gm)].map((x) => x[1]) : [];
    return cols.length ? cols : null;
  } catch (e) { return null; }
})();

/* lessons as the app reads them: the view of section 11 */
function lessonsView(db) {
  return db.lessons.map((l) => {
    const files = db.media.filter((m) => m.lesson_id === l.id);
    const n = (k) => files.filter((m) => m.kind === k).length;
    const [yy, mm, dd] = String(l.lesson_date).split("-").map(Number);
    const d = new Date(yy, mm - 1, dd);   // the day itself, as the app reads it — not UTC midnight
    const own = VIEW_LESSON_COLS ? Object.fromEntries(VIEW_LESSON_COLS.map((k) => [k, l[k] === undefined ? null : l[k]])) : { ...l };
    return { ...own, d: pad(d.getDate()), m: MON[d.getMonth()], videos: n("video"), photos: n("photo"), audio: n("audio"), media: files.length,
             who: l.group_name || (db.profiles[l.player_id] || {}).name || null, coach_name: (db.profiles[l.coach_id] || {}).name || null };
  });
}

/* POSTGREST'S FILTERS, read as PostgREST reads them (its horizontal filtering and logical operators):
     col=op.value and col=not.op.value, each a condition the row must meet;
     or=(…), and=(…), not.or=(…), not.and=(…), whose items are col.op.value, col.not.op.value or a tree again —
       or(…), and(…), not.or(…), not.and(…) — nested to any depth;
     a value inside a tree, or in an in.(…) list, double-quoted where it holds a comma, a dot or a parenthesis
       ("a,b", with \" and \\ inside it), and the quotes are not part of it;
     the operators eq neq gt gte lt lte like ilike match imatch in is isdistinct, like's * standing for %.
   Every comparison is SQL's: one against null is null, never true or false — neq on a null is not true, and NOT
   null is null — and or/and combine the three values as SQL does, so a row is kept only where the whole condition
   is true. "or=(sender_id.is.null,sender_id.neq.<me>)" therefore marks a line with no sender and never the
   reader's own, as Postgres does. A filter PostgREST cannot read is its 400 (PGRST100), never a filter dropped:
   one quietly left out would hand back, or change, rows the database would not. order, limit and offset as
   before. (Until 12 December this split an or=(…) at every comma, so an in.(a,b) inside one fell apart, and a
   not. was not read at all.) */
const NON_FILTERS = ["select", "order", "limit", "offset", "on_conflict", "columns"];
const FILTER_OPS = ["eq", "neq", "gt", "gte", "lt", "lte", "like", "ilike", "match", "imatch", "in", "is", "isdistinct"];
class FilterError extends Error {}
/* split at the commas that stand outside every parenthesis and every quoted value */
const splitTop = (s) => {
  const out = []; let depth = 0, quoted = false, cur = "";
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) { cur += c; if (c === "\\" && i + 1 < s.length) { cur += s[++i]; continue; } if (c === '"') quoted = false; continue; }
    if (c === '"') { quoted = true; cur += c; continue; }
    if (c === "(") depth++;
    if (c === ")") { depth--; if (depth < 0) throw new FilterError(`unexpected ")" in ${s}`); }
    if (c === "," && depth === 0) { out.push(cur); cur = ""; continue; }
    cur += c;
  }
  if (depth !== 0 || quoted) throw new FilterError(`unbalanced ${quoted ? "quote" : "parenthesis"} in ${s}`);
  out.push(cur); return out;
};
const unquote = (v) => (/^"[\s\S]*"$/.test(v) ? v.slice(1, -1).replace(/\\([\s\S])/g, "$1") : v);
const not3 = (v) => (v == null ? null : !v);
const or3 = (vs) => (vs.some((v) => v === true) ? true : vs.some((v) => v == null) ? null : false);
const and3 = (vs) => (vs.some((v) => v === false) ? false : vs.some((v) => v == null) ? null : true);
const likeRe = (pat, flags) => new RegExp(`^${pat.replace(/[.+?^${}()|[\]\\]/g, "\\$&").replace(/[*%]/g, ".*").replace(/_/g, ".")}$`, `s${flags}`);
/* one comparison, SQL's three values: true, false, or null where the row's value is null */
const compare = (x, op, raw, inTree) => {
  if (op === "is") {
    const r = raw.toLowerCase();
    if (r === "null" || r === "unknown") return x == null;
    if (r === "true") return x === true; if (r === "false") return x === false;
    throw new FilterError(`is.${raw} is not one of null, true, false, unknown`);
  }
  const v = inTree ? unquote(raw) : raw;
  if (op === "isdistinct") return x == null ? true : String(x) !== v;
  if (x == null) return null;
  if (op === "eq") return String(x) === v;
  if (op === "neq") return String(x) !== v;
  if (op === "in") {
    if (!/^\([\s\S]*\)$/.test(raw)) throw new FilterError(`in.${raw} is not a list in parentheses`);
    const inner = raw.slice(1, -1);
    return inner === "" ? false : splitTop(inner).map((y) => unquote(y.trim())).includes(String(x));
  }
  if (op === "gt") return x > v; if (op === "gte") return x >= v; if (op === "lt") return x < v; if (op === "lte") return x <= v;
  if (op === "like") return likeRe(v, "").test(String(x));
  if (op === "ilike") return likeRe(v, "i").test(String(x));
  if (op === "match") return new RegExp(v, "s").test(String(x));
  if (op === "imatch") return new RegExp(v, "si").test(String(x));
  throw new FilterError(`unknown operator ${op}`);
};
/* "[not.]op.value" — the condition a column's value must meet */
function parseCond(text, inTree) {
  let rest = text, negate = false;
  if (rest.startsWith("not.")) { negate = true; rest = rest.slice(4); }
  const dot = rest.indexOf(".");
  const op = dot < 0 ? rest : rest.slice(0, dot);
  if (!FILTER_OPS.includes(op) || dot < 0) throw new FilterError(`"${text}" is not op.value`);
  const raw = rest.slice(dot + 1);
  return { op, raw, negate, inTree };
}
/* or(…) / and(…) / not.or(…) / not.and(…), or one item "col.[not.]op.value" */
function parseItem(text) {
  const t = text.trim();
  const tree = /^(not\.)?(or|and)\(([\s\S]*)\)$/.exec(t);
  if (tree) return { kind: tree[2], negate: !!tree[1], items: splitTop(tree[3]).map(parseItem) };
  const dot = t.indexOf(".");
  if (dot <= 0) throw new FilterError(`"${t}" names no column`);
  return { kind: "leaf", col: t.slice(0, dot), cond: parseCond(t.slice(dot + 1), true) };
}
function evalNode(node, row) {
  if (node.kind === "leaf") { const c = node.cond; const v = compare(row[node.col], c.op, c.raw, c.inTree); return c.negate ? not3(v) : v; }
  const vs = node.items.map((n) => evalNode(n, row));
  const v = node.kind === "or" ? or3(vs) : and3(vs);
  return node.negate ? not3(v) : v;
}
/* every condition of a request's query string, ANDed as PostgREST ANDs them; a FilterError where one cannot be read */
function parseFilters(url) {
  const nodes = [];
  for (const [k, v] of url.searchParams.entries()) {
    if (NON_FILTERS.includes(k)) continue;
    const tree = /^(not\.)?(or|and)$/.exec(k);
    if (tree) {
      if (!/^\([\s\S]*\)$/.test(v)) throw new FilterError(`${k}=${v} is not a list in parentheses`);
      nodes.push({ kind: tree[2], negate: !!tree[1], items: splitTop(v.slice(1, -1)).map(parseItem) });
    } else nodes.push({ kind: "leaf", col: k, cond: parseCond(v, false) });
  }
  return nodes;
}
/* the columns a request's filters name, inside its trees too (a project without one of them answers 42703) */
function filterColumns(url) {
  const cols = new Set();
  const walk = (n) => { if (n.kind === "leaf") cols.add(n.col); else n.items.forEach(walk); };
  try { parseFilters(url).forEach(walk); } catch (e) { /* the request is refused for its filter first */ }
  return [...cols];
}
function applyQuery(rows, url) {
  const nodes = parseFilters(url);
  let out = rows.filter((r) => nodes.every((n) => evalNode(n, r) === true));
  /* one column or several — "lesson_date.desc,created_at.desc,id.desc" — each breaking the last's ties */
  const order = url.searchParams.get("order");
  if (order) {
    const keys = order.split(",").map((o) => { const [col, dir] = o.split("."); return { col, dir }; });
    out = out.slice().sort((a, b) => { for (const { col, dir } of keys) { const c = (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (dir === "desc" ? -1 : 1); if (c) return c; } return 0; });
  }
  const offset = Number(url.searchParams.get("offset")) || 0; if (offset) out = out.slice(offset);
  const limit = Number(url.searchParams.get("limit")); if (limit) out = out.slice(0, limit);
  return out;
}

/* the size of the file a storage upload carries: the part of a multipart form with a filename, or the whole body */
/* the file part of a multipart body (supabase-js sends a Blob as a form) */
function multipartFile(buf, ct) {
  if (!buf) return Buffer.alloc(0);
  const m = /boundary=([^;]+)/i.exec(String(ct || "")); if (!m) return buf;
  const bnd = Buffer.from(`--${m[1].replace(/^"|"$/g, "")}`); let at = 0;
  while ((at = buf.indexOf(bnd, at)) >= 0) {
    const head = buf.indexOf("\r\n\r\n", at); if (head < 0) break;
    const next = buf.indexOf(bnd, head); if (next < 0) break;
    if (/filename=/i.test(buf.slice(at, head).toString("latin1"))) return buf.slice(head + 4, next - 2);
    at = next;
  }
  return buf;
}
/* A CLIP'S POSTER (posters.js) is <clip path>.jpg beside it: kept apart
   from the clips (db.posterFiles, db.posterUploads), so a suite counting a
   lesson's uploads counts its files, never their pictures */
const posterOf = (db, pth) => { const s = String(pth); return s.endsWith(".jpg") && !db.media.some((m) => m.storage_path === s) && db.media.some((m) => m.storage_path === s.slice(0, -4)) ? s.slice(0, -4) : null; };
/* media_named() (12 December): a file a lesson_media row still names, or the poster of one — nobody's to delete from
   the bucket, the uploader included, until its row has gone (db.namedDeletes plays a project whose storage rule is the
   old "your own folder" alone) */
const mediaNamed = (db, pth) => { const s = String(pth); return db.media.some((m) => m.storage_path === s) || (s.endsWith(".jpg") && db.media.some((m) => m.storage_path === s.slice(0, -4))); };
function multipartFileSize(buf, ct) {
  if (!buf) return 0;
  const m = /boundary=([^;]+)/i.exec(String(ct || "")); if (!m) return buf.length;
  const bnd = Buffer.from(`--${m[1].replace(/^"|"$/g, "")}`); let at = 0;
  while ((at = buf.indexOf(bnd, at)) >= 0) {
    const head = buf.indexOf("\r\n\r\n", at); if (head < 0) break;
    const next = buf.indexOf(bnd, head); if (next < 0) break;
    if (/filename=/i.test(buf.slice(at, head).toString("latin1"))) return next - (head + 4) - 2;
    at = next;
  }
  return buf.length;
}
/* storage listing, one level deep, files with ids and folders without */
function listPrefix(files, prefix) {
  const p = (prefix || "").replace(/\/+$/, ""); const seen = new Map();
  Object.keys(files).forEach((full) => {
    if (p && !full.startsWith(p + "/")) return;
    const rest = p ? full.slice(p.length + 1) : full; const [head, ...more] = rest.split("/");
    if (!head) return;
    if (more.length) { if (!seen.has(head)) seen.set(head, { name: head, id: null, updated_at: "2026-01-01T00:00:00Z", metadata: null }); }
    else seen.set(head, { name: head, id: "f-" + Buffer.from(full).toString("hex").slice(0, 16), updated_at: "2026-01-01T00:00:00Z", metadata: { size: files[full].size || 10 } });
  });
  return Array.from(seen.values());
}

/* ---------------------------------------------------------------- the server */
/* Registers the routes; await it before the first navigation. The
   WebSocket route in particular only takes hold once its promise has
   settled — registered and forgotten, the socket goes out to the network. */
async function attach(page, db, opts = {}) {
  /* Fonts are answered with an empty stylesheet rather than aborted: an
     aborted request logs "Failed to load resource" to the console, and the
     suites treat every console error as the app's. */
  await page.route("https://api.fontshare.com/**", (r) => (db.offline ? r.abort("internetdisconnected") : r.fulfill({ status: 200, contentType: "text/css", headers: { "access-control-allow-origin": "*" }, body: "" })));
  /* the notifications channel: the app opens a socket the moment it has a
     person; nothing needs to come down it here */
  if (typeof page.routeWebSocket === "function") await page.routeWebSocket(/realtime/, () => {});
  const confirmOn = !!(opts.confirmEmail || db.confirmEmail);
  /* THE NETLIFY FUNCTIONS. lesson-import answers { ready } to a GET and sorts a day on a POST (importRoute,
     below); every other function answers {} — nothing in the app may hang on one. */
  await page.route(/\/\.netlify\/functions\//, (route) => importRoute(route, db));

  await page.route(`${SB}/**`, async (route) => {
    /* db.offline: the network is gone — every request fails the way a
       phone in a field fails it */
    if (db.offline) return route.abort("internetdisconnected");
    const req = route.request(), url = new URL(req.url()), p = url.pathname, method = req.method(), hdr = req.headers();
    const json = (status, body, extra = {}) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*", ...extra }, body: body === undefined ? "" : JSON.stringify(body) });
    const bytes = (buf, type) => route.fulfill({ status: 200, contentType: type, headers: { "access-control-allow-origin": "*", "accept-ranges": "bytes" }, body: buf });
    const me = () => { try { return JSON.parse(Buffer.from((hdr["authorization"] || "").replace(/^Bearer\s+/i, "").split(".")[1], "base64url")).sub; } catch { return null; } };
    const body = (() => { try { return JSON.parse(req.postData() || "null"); } catch { return null; } })();
    db.log.push(`${method} ${p}${url.search}`);
    if (method === "OPTIONS") return json(200, undefined);

    /* ---- auth ---- */
    if (p === "/auth/v1/signup" && method === "POST") {
      const email = String(body.email || "").toLowerCase(); db.signups.push(body);
      if (db.users[email]) {
        if (confirmOn) return json(200, { ...session(db.users[email], db).user, identities: [], user_metadata: body.data });
        return json(422, { code: 422, error_code: "user_already_exists", msg: "User already registered" });
      }
      const u = addUser(db, { id: uuid("00000000"), email, password: body.password, meta: body.data || {} });
      /* the trigger refused a coach with no good access code: the whole sign-up is undone, and the auth server
         says what it says of any failed trigger */
      if (!signupTrigger(db, u)) { delete db.users[email]; db.refusedSignups = (db.refusedSignups || 0) + 1; return json(500, { code: 500, error_code: "unexpected_failure", msg: db.refusalWords || "Database error saving new user" }); }
      if (confirmOn) return json(200, { ...session(u, db).user, email_confirmed_at: null });
      return json(200, session(u, db));
    }
    if (p === "/auth/v1/token" && method === "POST") {
      const grant = url.searchParams.get("grant_type");
      if (grant === "password") { const u = db.users[String(body.email || "").toLowerCase()]; db.auth.push({ grant, email: body.email, password: body.password });
        if (!u || u.password !== body.password) return json(400, { code: 400, error_code: "invalid_credentials", msg: "Invalid login credentials" });
        if (u.banned_until && Date.parse(u.banned_until) > db.now()) return json(400, { code: 400, error_code: "user_banned", msg: "User is banned" });
        u.last_sign_in_at = nowIso(db);
        return json(200, session(u, db)); }
      if (grant === "refresh_token") { const [rt, aal] = String(body.refresh_token || "").split("~"); const u = Object.values(db.users).find((x) => "rt_" + x.id === rt); db.auth.push({ grant, ok: !!u });
        if (u && u.banned_until && Date.parse(u.banned_until) > db.now()) return json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token: Refresh Token Not Found" });
        if (u) u.seen_at = nowIso(db);
        return u ? json(200, session(u, db, { aal: aal === "aal2" ? "aal2" : "aal1" })) : json(400, { code: 400, error_code: "refresh_token_not_found", msg: "Invalid Refresh Token" }); }
    }
    if (p === "/auth/v1/recover" && method === "POST") { db.emails.push({ kind: "recovery", to: String(body.email || "").toLowerCase(), redirectTo: url.searchParams.get("redirect_to") }); return json(200, {}); }
    /* AN EMAIL'S LINK, TAPPED (11 December): ConfirmLink's verifyOtp({ token_hash, type }). db.linkTokens holds what
       M.issueLink sent — token_hash → { email, type, used } — and a hash that is unknown, spent or of the other kind is
       refused as the auth server refuses it (403, otp_expired); a good one is spent and answers a sign-in. A sign-up's
       link is checked as "email" (the template's type), which the server takes for "signup" too.
       EVERY EMAIL'S LINK (12 December), as the auth server checks a token_hash (supabase/auth, verify.go): a token lives
       in one of three places — a confirmation (a sign-up's, an invitation's), a recovery (a reset's, a magic link's)
       or an email change's — and each type looks in its own: signup and invite the confirmation, recovery and
       magiclink the recovery, email_change the change, and email either of the first two (the documented type for a
       sign-up and a magic link). An email change sent to both addresses (M.issueEmailChange) answers its first tap
       with a message and no sign-in, and its second with a sign-in on the new address. */
    if (p === "/auth/v1/verify" && method === "POST") {
      db.verifies = db.verifies || []; db.verifies.push(body || {});
      const t = (db.linkTokens || {})[body && body.token_hash];
      const u = t && db.users[t.email];
      const PLACE = { email: "confirm", signup: "confirm", invite: "confirm", recovery: "recover", magiclink: "recover", email_change: "change" };
      const LOOKS = { email: ["confirm", "recover"], signup: ["confirm"], invite: ["confirm"], recovery: ["recover"], magiclink: ["recover"], email_change: ["change"] };
      if (!t || t.used || !u || !(LOOKS[body && body.type] || []).includes(PLACE[t.type]) || !db.alive) return json(403, { code: 403, error_code: "otp_expired", msg: "Email link is invalid or has expired" });
      t.used = true;
      if (t.type === "email_change") {
        const other = t.pair && db.linkTokens[t.pair];
        if (other && !other.used) return json(200, { msg: "Confirmation link accepted. Please proceed to confirm link sent to the other email", code: 200 });
        if (t.newEmail && t.newEmail !== u.email) { delete db.users[u.email]; u.email = t.newEmail; db.users[u.email] = u; }
      }
      return json(200, session(u, db));
    }
    if (p === "/auth/v1/resend" && method === "POST") { db.emails.push({ kind: body.type || "signup", to: String(body.email || "").toLowerCase() }); return json(200, {}); }
    if (p === "/auth/v1/user" && method === "PUT") { const u = Object.values(db.users).find((x) => x.id === me()); if (!u) return json(401, { msg: "invalid JWT" }); db.userPuts.push(body); db.auth.push({ method: "PUT", body, by: u.id });
      if (body.password) u.password = body.password; if (body.data) u.meta = { ...u.meta, ...body.data }; return json(200, session(u, db).user); }
    if (p === "/auth/v1/user" && method === "GET") { const u = Object.values(db.users).find((x) => x.id === me()); return u ? json(200, session(u, db).user) : json(401, { msg: "invalid JWT" }); }
    /* SUPABASE'S SECOND FACTOR (the admin panel, 12 December): a TOTP factor enrolled, challenged and verified as the
       auth server does it. A verified code turns the session into aal2. The secret is a real one and the code a real
       TOTP of it (mfaCode), so a suite reads the secret off the screen and types the code an authenticator would show. */
    if (p.startsWith("/auth/v1/factors")) return mfaRoute(route, db, { p, method, body, claims: claimsOf(hdr), json });
    if (p === "/auth/v1/logout") return json(204, undefined);

    /* ---- storage ---- */
    if (p.startsWith("/storage/v1/")) {
      const rest = p.replace("/storage/v1/object/", "");
      if (rest.startsWith("sign/") && method === "POST") { const bucket = rest.slice(5); const paths = (body && body.paths) || []; db.signed.push(...paths); db.posts.push({ table: "sign", rows: paths, by: me() });
        /* the storage SELECT policy: your own folder, or a file that hangs
           off a lesson you are allowed to see */
        const scope = scopeFor(db, me());
        if (db.slowSign) await new Promise((res) => setTimeout(res, db.slowSign));
        const canSee = (pth) => {
          /* a poster: only once it is there, and read as the clip beside it is */
          const clip = posterOf(db, pth);
          if (clip) {
            if (!db.posterFiles[pth]) return false;
            if (String(pth).split("/")[0] === me()) return true;
            const row = db.media.find((m) => m.storage_path === clip);
            const l = row && db.lessons.find((x) => x.id === row.lesson_id);
            return !!db.posterPolicy && !!l && scope.lessonVisible(l);
          }
          if (String(pth).split("/")[0] === me()) return true;
          const row = db.media.find((m) => m.storage_path === pth);
          if (!row) return false;
          const l = db.lessons.find((x) => x.id === row.lesson_id);
          return !!l && scope.lessonVisible(l);
        };
        return json(200, paths.map((pth) => (canSee(pth)
          ? { error: null, path: pth, signedURL: `/object/sign/${bucket}/${pth}?token=t-${pth.split("/").pop()}` }
          : { error: "Either the object does not exist or you do not have access to it", path: pth, signedURL: null }))); }
      /* a marked-up take (markup-<n>.webm) or a comparison (compare-<n>.webm) is served as the real clip too, so
         a second round of marking up has a picture to decode */
      if (rest.startsWith("sign/") && method === "GET" && db.failFetch && db.failFetch(p)) return json(500, { statusCode: "500", error: "Internal", message: "boom" });
      if (rest.startsWith("sign/") && method === "GET" && db.slowFetch) await new Promise((res) => setTimeout(res, db.slowFetch));
      if (rest.startsWith("sign/") && method === "GET") { const asked = decodeURIComponent(rest.replace(/^sign\/[^/]+\//, "")); if (db.posterFiles[asked]) return bytes(db.posterFiles[asked], "image/jpeg"); }
      if (rest.startsWith("sign/") && method === "GET") { const isVid = /\.mp4$/.test(p) || /(markup|compare)-\d+\.webm$/.test(p); return bytes(isVid ? (CLIP || MP4) : /\.(webm|m4a)$/.test(p) ? WEBM : PNG, isVid ? (CLIP ? "video/webm" : "video/mp4") : /\.(webm|m4a)$/.test(p) ? "audio/webm" : "image/png"); }
      /* a public picture: a PNG, or a 404 for a path a suite has declared gone (db.failPublic) */
      if (rest.startsWith("public/") && method === "GET") { if (db.failPublic && db.failPublic(rest.slice(7))) return json(404, { statusCode: "404", error: "not_found", message: "Object not found" }); return bytes(PNG, "image/png"); }
      if (rest.startsWith("list/") && method === "POST") { const bucket = rest.slice(5);
        let rows = listPrefix(db.files[bucket] || {}, body && body.prefix);
        /* an import folder is listed by its importer while the batch fills ("media: read your open import") */
        const hitL = IMPORT_FOLDER.exec(String((body && body.prefix) || "").replace(/\/?$/, "/"));
        if (hitL) { const b = db.imports.find((x) => x.id === hitL[1]); if (!b || b.imported_by !== me() || b.status !== "adding") rows = []; }
        /* "avatars: see your own picture's file": the bucket is public, so a picture's own address serves it, but
           nobody lists anybody else's folder — and with no sign-in nobody lists anything */
        if (bucket === "avatars") { const own = me(); const pre = String((body && body.prefix) || "").replace(/^\/+/, "");
          if (!own) rows = [];
          else if (!pre) rows = rows.filter((r) => r.name === own);
          else if (pre.split("/")[0] !== own) rows = []; }
        if (body && body.search) rows = rows.filter((r) => r.name.includes(body.search));
        rows = rows.slice(Number((body && body.offset) || 0), Number((body && body.offset) || 0) + Number((body && body.limit) || 100));
        return json(200, rows); }
      const [bucket, ...more] = rest.split("/"); const objPath = more.join("/");
      if ((method === "DELETE" || (method === "POST" && body && Array.isArray(body.prefixes))) && !objPath) {
        const asked = (body && body.prefixes) || [];
        /* nothing under import/ is a client's to delete: the sweep owns it */
        /* …and only what is under the caller's own folder goes ("media: delete from your own folder", and the avatars'
           the same): a path in somebody else's is left where it is and said nothing of, as Storage does */
        const gone = asked.filter((g) => !String(g).startsWith("import/") && String(g).split("/")[0] === me()
          && !(bucket === "media" && !db.namedDeletes && mediaNamed(db, g)));
        if (asked.length && !gone.length) { db.deletes.push({ table: "storage:" + bucket, rows: [], by: me(), refused: asked }); return json(403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" }); }
        gone.forEach((g) => { if (db.files[bucket]) delete db.files[bucket][g]; if (bucket === "media") delete db.posterFiles[g]; }); db.deletes.push({ table: "storage:" + bucket, rows: gone, by: me() });
        return json(200, gone.map((n) => ({ name: n }))); }
      if (method === "POST" && objPath && bucket === "media" && posterOf(db, objPath)) {
        const up = { path: objPath, by: me(), refused: false };
        db.posterUploads.push(up);
        if (db.failPoster && db.failPoster(objPath)) { up.refused = true; return json(500, { statusCode: "500", error: "Internal", message: "boom" }); }
        if (String(objPath).split("/")[0] !== me()) { up.refused = true; return json(403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" }); }
        if (db.posterFiles[objPath]) { up.refused = true; return json(409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" }); }
        db.posterFiles[objPath] = multipartFile(req.postDataBuffer(), hdr["content-type"]);
        return json(200, { Key: `${bucket}/${objPath}`, Id: uuid("f1000000") }); }
      if (method === "POST" && objPath) {
        if (bucket === "media") db.uploadCalls += 1;
        /* db.hangUpload: the file never finishes going up — the request is left in the air, as on a phone that
           put the app away mid-upload; nothing is stored, and a reload drops it */
        if (db.hangUpload && db.hangUpload(objPath, bucket)) { db.uploads.push({ bucket, path: objPath, by: me(), refused: false, hung: true, size: Number(hdr["content-length"] || 0) }); return; }
        const spec = db.failUpload ? db.failUpload(objPath, bucket) : null;
        db.uploads.push({ bucket, path: objPath, by: me(), refused: !!spec, size: Number(hdr["content-length"] || 0) });
        if (spec) return json(spec.status || 413, spec.body || { statusCode: "413", error: "Payload too large", message: "The object exceeded the maximum allowed size" });
        /* upsert:false is what Supabase actually does, and modelling it is
           the only reason the suites can catch two files racing to the same
           path — which is exactly how "only one video uploaded" happened. */
        db.files[bucket] = db.files[bucket] || {};
        if (db.files[bucket][objPath] && String(hdr["x-upsert"]) !== "true") {
          db.uploads[db.uploads.length - 1].refused = true;
          return json(409, { statusCode: "409", error: "Duplicate", message: "The resource already exists" });
        }
        /* the storage INSERT policy: your own folder only — or, under import/, your own batch while it fills */
        const hitU = IMPORT_FOLDER.exec(String(objPath)), batchU = hitU && db.imports.find((x) => x.id === hitU[1]);
        const importOk = !!batchU && batchU.imported_by === me() && batchU.status === "adding";
        if (hitU ? !importOk : String(objPath).split("/")[0] !== me()) {
          db.uploads[db.uploads.length - 1].refused = true;
          return json(403, { statusCode: "403", error: "Unauthorized", message: "new row violates row-level security policy" });
        }
        /* an import's file keeps its own size (the file part of the form), as Storage lists it */
        db.files[bucket][objPath] = { size: hitU ? multipartFileSize(req.postDataBuffer(), hdr["content-type"]) : Number(hdr["content-length"] || 0), type: hdr["content-type"] || "", created_at: nowIso(db) };
        if (db.uploadLostResponse && db.uploadLostResponse(objPath)) { db.posts.push({ table: "upload", rows: [p], by: me(), lost: true }); return route.abort("connectionreset"); }
        db.posts.push({ table: "upload", rows: [p], by: me() });
        return json(200, { Key: `${bucket}/${objPath}`, Id: uuid("f1000000") }); }
      return json(404, { statusCode: "404", error: "not_found", message: "Object not found" });
    }

    /* ---- rest ---- */
    /* db.failRest: (table or "rpc/<fn>", method) => "drop" — that one request never reaches the server, as on a
       radio waking up — or a response spec { status, body } the database answers with instead */
    if (db.failRest && p.startsWith("/rest/v1/")) { const how = db.failRest(p.slice("/rest/v1/".length), method);
      if (how === "drop") return route.abort("internetdisconnected");
      if (how && typeof how === "object") return json(how.status || 500, how.body || { code: "XX000", message: "the database is not answering" }); }
    /* db.slowRest: every read and write of the database answers late, as on a weak signal */
    if (db.slowRest && p.startsWith("/rest/v1/")) await new Promise((res) => setTimeout(res, db.slowRest));
    const wantObject = /vnd\.pgrst\.object\+json/.test(hdr["accept"] || "");
    const respond = (rows) => wantObject ? (rows.length === 1 ? json(200, rows[0]) : json(406, { code: "PGRST116", message: "JSON object requested, multiple (or no) rows returned", details: `Results contain ${rows.length} rows` })) : json(200, rows, { "content-range": `0-${rows.length}/${rows.length}` });
    const created = (rows) => wantObject ? json(201, rows[0]) : json(201, rows);
    const forbidden = () => json(403, { code: "42501", message: "new row violates row-level security policy" });
    /* what trg_roster_guard raises (errcode 42501, so PostgREST answers 403 with the sentence) */
    const offRoster = () => json(403, { code: "42501", message: "That player isn't on your roster.", details: null, hint: null });
    /* a column the role holds no update on: profiles and messages are granted by column (section 12) */
    const noColumn = (t) => json(403, { code: "42501", message: `permission denied for table ${t}`, details: null, hint: null });
    const human = (msg) => json(400, { code: "P0001", message: msg, details: null, hint: null });
    const meId = me(); const S = scopeFor(db, meId); const mine = S.mine;
    const table = p.replace("/rest/v1/", "");
    /* coach_of(), my_player() and booking_unchanged() of nosca.sql section 7: a coach writes for the players
       whose coach_id names them now, and nobody else's; a row with no player on it (a group's) needs a coach */
    const coachOf = (pid) => (db.profiles[pid] || {}).coach_id || null;
    const myPlayer = (pid) => S.isCoach && !!pid && isCoachOf(db, pid, meId);
    const forPlayer = (pid) => (pid == null ? S.isCoach : myPlayer(pid));
    const sameBooking = (a, b) => a.coach_id === b.coach_id && (a.player_id || null) === (b.player_id || null) && a.booking_date === b.booking_date
      && a.start_time === b.start_time && a.duration === b.duration && a.kind === b.kind && (a.note || null) === (b.note || null);

    /* ---- sections 6, 8, 9: the functions ---- */
    if (p.startsWith("/rest/v1/rpc/")) {
      const fn = p.split("/").pop(); const args = body || {}; db.rpcs.push({ fn, args, body: args, by: meId });
      const code = String(args.p_code || "").trim().toUpperCase();
      const famName = (f) => f.name || (f.created_by && db.profiles[f.created_by] ? `${firstOf(db, f.created_by)}'s family` : "A family");
      const members = (fid) => Object.values(db.profiles).filter((x) => x.family_id === fid).length;
      if (fn === "find_coach_by_code") { const c = Object.values(db.profiles).find((x) => x.role === "coach" && String(x.invite_code || "").toUpperCase() === code); return json(200, c ? [{ id: c.id, sport: c.sport, name: c.name }] : []); }
      /* the address the API passes on (a browser sets none: db.callerAddress plays one), for the counts of wrong codes */
      const caller = String(hdr["cf-connecting-ip"] || hdr["x-forwarded-for"] || db.callerAddress || "").split(",")[0].trim() || null;
      /* find_family_by_code (11 December): 'wait' past the count of wrong family codes, a wrong one counted, and
         `asks` — the family has a junior and the caller is not one. A project without the door: the old three columns */
      if (fn === "find_family_by_code") {
        if (db.noFamilyDoor) { const f = Object.values(db.families).find((x) => x.code === code); return json(200, f ? [{ id: f.id, name: famName(f), members: members(f.id) }] : []); }
        const want = codeOf(args.p_code); if (!want) return json(200, []);
        if (codeWait(db, "family", caller)) return json(200, [{ id: null, name: null, members: null, state: "wait", asks: null }]);
        const f = Object.values(db.families).find((x) => x.code === want);
        if (!f) { codeMissed(db, "family", caller); return json(200, []); }
        return json(200, [{ id: f.id, name: famName(f), members: members(f.id), state: "ok", asks: familyHasJunior(db, f.id) && !(mine && juniorRow(mine, db.now())) }]);
      }
      /* SECTION 5b — THE PILOT'S DOOR. None of it on a project whose SQL has not been re-run. */
      const DOOR = ["coach_signup_open", "find_access_code", "issue_access_code", "revoke_access_code", "list_access_codes", "set_coach_signup"];
      if (DOOR.includes(fn) && db.noAccess) return json(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });
      /* the switch, read before anybody is signed in */
      if (fn === "coach_signup_open") return json(200, db.coachSignup === "open");
      /* SECTION 6b — A CODE A SIGN-UP NEVER CONFIRMED (12 December): "Use a different email" on the sign-up screen gives
         back what the first try spent, asked with the code and the address that was typed. Only an account made here
         with "Confirm email" on, never confirmed through its link and never signed in with its password, lets its code
         go — and goes with it; a pair that does not match is counted as a wrong code. db.noRelease plays a project whose
         SQL predates it (PGRST202), where the second try is refused as before */
      if (fn === "release_unconfirmed_code") {
        if (db.noAccess || db.noRelease) return json(404, { code: "PGRST202", message: "Could not find the function public.release_unconfirmed_code(p_code, p_email) in the schema cache" });
        const want = codeOf(args.p_code), email = String(args.p_email || "").trim().toLowerCase();
        if (!want || !email) return json(200, false);
        if (codeWait(db, "access", caller)) return json(200, false);
        const c = db.accessCodes.find((x) => x.code === want);
        const u = c && c.used_by ? Object.values(db.users).find((x) => x.id === c.used_by) : null;
        const unconfirmed = !!u && confirmOn && db.signups.some((b) => String((b && b.email) || "").toLowerCase() === u.email)
          && !Object.values(db.linkTokens || {}).some((t) => t && t.used && t.email === u.email)
          && !db.auth.some((x) => x.grant === "password" && String(x.email || "").toLowerCase() === u.email && x.password === u.password);
        if (!u || u.email !== email || !unconfirmed) { codeMissed(db, "access", caller); return json(200, false); }
        db.familyRequests.filter((r) => r.person_id === u.id).forEach((r) => closeFamilyRequest(db, r, "cancelled"));
        db.familyRequests = db.familyRequests.filter((r) => r.person_id !== u.id);
        delete db.users[u.email]; delete db.profiles[u.id];
        c.used_by = null; c.used_at = null;
        db.released = (db.released || []).concat([{ code: c.code, id: u.id, email: u.email }]);
        return json(200, true);
      }
      /* the check: one row saying where the code stands, no row for a code that is not one, and 'wait' once
         wrong codes have been counted — eight from one address in ten minutes, two hundred from everywhere in
         an hour (the address is the one the API passes on; a browser sets none, so here only the hour's count) */
      if (fn === "find_access_code") {
        const want = codeOf(args.p_code); if (!want) return json(200, []);
        const who = caller;
        if (codeWait(db, "access", who)) return json(200, [{ state: "wait" }]);
        const c = db.accessCodes.find((x) => x.code === want);
        if (!c) { codeMissed(db, "access", who); return json(200, []); }
        return json(200, [{ state: accessState(db, c, "ok") }]);
      }
      /* SECTION 13b — THE ADMIN PANEL: whether it is there, asked by anybody; then every admin_* function, for the
         account named in db.admins at aal2 */
      if (fn === "panel_ready") return db.noAdmin ? json(404, { code: "PGRST202", message: "Could not find the function public.panel_ready without parameters in the schema cache" }) : json(200, true);
      if (fn.startsWith("admin_")) return adminRpc(db, fn, args, claimsOf(hdr), { json, human });
      if (!mine) return json(401, { message: "You need to be signed in to do that." });
      /* the founder's four: for the account with profiles.is_admin, refused in words to everybody else */
      if (DOOR.includes(fn)) {
        if (!mine.is_admin) return human("Only the pilot's own account can do that.");
        if (fn === "issue_access_code") {
          if (args.p_days != null && (args.p_days < 1 || args.p_days > 365)) return human("A code lasts between a day and a year.");
          let fresh = code6(); while (db.accessCodes.some((x) => x.code === fresh)) fresh = code6();
          const c = addAccessCode(db, { code: fresh, label: String(args.p_label || "").trim().slice(0, 120) || null, createdBy: meId, days: args.p_days || null });
          return json(200, { code: c.code, label: c.label, expires_at: c.expires_at });
        }
        if (fn === "revoke_access_code") {
          const c = db.accessCodes.find((x) => x.code === codeOf(args.p_code));
          if (!c) return human("There is no code like that.");
          if (c.used_at) return human("That code has already been used.");
          c.revoked_at = c.revoked_at || nowIso(db); return json(204, undefined);
        }
        if (fn === "list_access_codes") return json(200, db.accessCodes.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.code < b.code ? -1 : 1)).map((c) => { const p = c.used_by ? db.profiles[c.used_by] : null;
          return { code: c.code, label: c.label, state: accessState(db, c, "unused"), created_at: c.created_at, expires_at: c.expires_at, revoked_at: c.revoked_at, used_at: c.used_at, used_by: c.used_by,
                   used_name: p ? p.name : null, used_sport: p ? p.sport : null, used_club: p ? p.club : null }; }));
        if (fn === "set_coach_signup") { db.coachSignup = args.p_open ? "open" : "code"; return json(200, !!args.p_open); }
      }
      /* SECTION 6b — A PLAYER WHO COACHES TOO (12 December): become_coach(p_code, p_sport) behind the same door as
         sign-up — a code claimed, a wrong one counted, none asked for once coach sign-up is open — and every link the
         person has as a player kept. Asked with nothing it answers null (the app's probe). db.noBecomeCoach, or a
         project with no door at all, plays one whose SQL predates it (PGRST202) */
      if (fn === "become_coach") {
        if (db.noAccess || db.noBecomeCoach) return json(404, { code: "PGRST202", message: "Could not find the function public.become_coach(p_code, p_sport) in the schema cache" });
        if (args.p_code == null && args.p_sport == null) return json(200, null);
        if (mine.role === "coach") return human("You coach on Nosca already.");
        if (juniorRow(mine, db.now()) || mine.account_type === "junior") return human("A junior can't coach on Nosca.");
        const sport = String(args.p_sport || "").trim().toLowerCase() || String(mine.sport || "golf").toLowerCase();
        if (!["golf", "tennis", "rowing", "squash", "padel", "equestrian"].includes(sport)) return human("Choose the sport you coach.");
        if (db.coachSignup !== "open") {
          const want = codeOf(args.p_code);
          if (!want) return json(200, { state: "code" });
          if (codeWait(db, "access", caller)) return json(200, { state: "wait" });
          if (!claimAccessCode(db, want, meId)) {
            const c = db.accessCodes.find((x) => x.code === want);
            if (!c) { codeMissed(db, "access", caller); return json(200, { state: "miss" }); }
            return json(200, { state: c.used_at ? "used" : c.revoked_at ? "revoked" : "expired" });
          }
        }
        let invite = mine.invite_code; while (!invite || Object.values(db.profiles).some((x) => x.id !== meId && x.invite_code === invite)) invite = code6();
        Object.assign(mine, { role: "coach", account_type: "coach", sport, invite_code: invite });
        return json(200, { state: "ok", role: "coach", sport, invite_code: invite });
      }
      if (fn === "join_coach") {
        if (!code) return human("Enter your coach's code.");
        const c = Object.values(db.profiles).find((x) => x.role === "coach" && String(x.invite_code || "").toUpperCase() === code);
        if (!c) return human("That code doesn't match a coach.");
        if (c.id === meId) return human("That's your own code.");
        if (isCoachOf(db, meId, c.id)) return human(`You're with ${c.name} already.`);
        if (db.oneCoach && mine.coach_id) return human("Leave your current coach first — open their profile from Home.");
        if (!db.requests.some((r) => r.player_id === meId && r.coach_id === c.id && r.status === "pending")) addRequest(db, { playerId: meId, coachId: c.id, notify: true });
        return json(200, { id: c.id, name: c.name, sport: c.sport, status: "pending" });
      }
      /* respond_to_request() (11 December): a yes adds that coach to the player's own and moves nobody — the first
         stays profiles.coach_id, and the player's other open requests stay open for those coaches. db.oneCoach, a
         project whose SQL has not been re-run: the first yes is the one coach, a second coach's Accept is refused in
         words, and the yes closes the player's other open requests as 'cancelled', which tells nobody */
      if (fn === "respond_to_request") {
        const r = db.requests.find((x) => x.id === args.p_id && x.coach_id === meId);
        if (!r) return human("That request isn't waiting any more.");
        const player = db.profiles[r.player_id];
        if (db.oneCoach && args.p_accept && player && player.coach_id && player.coach_id !== meId) return human(`${firstOf(db, r.player_id)} is with another coach now.`);
        if (r.status !== "pending") return human("That request isn't waiting any more.");
        const already = !!(args.p_accept && player && isCoachOf(db, player.id, meId));
        r.status = already ? "cancelled" : args.p_accept ? "accepted" : "declined"; r.decided_at = nowIso(db);
        if (args.p_accept && !already && player) {
          if (db.oneCoach) {
            player.coach_id = meId;
            db.requests.filter((x) => x.player_id === r.player_id && x.status === "pending" && x.id !== r.id).forEach((x) => { x.status = "cancelled"; x.decided_at = nowIso(db); onRequestDecided(db, x); });
          } else addLink(db, { playerId: player.id, coachId: meId });
          /* the two linked again: the ended link goes, and everything between them is theirs again */
          db.formerLinks = db.formerLinks.filter((f) => !(f.player_id === player.id && f.coach_id === meId));
        }
        onRequestDecided(db, r); return json(204, undefined);
      }
      if (fn === "cancel_request") { const r = db.requests.find((x) => x.id === args.p_id && x.player_id === meId && x.status === "pending"); if (r) { r.status = "cancelled"; r.decided_at = nowIso(db); onRequestDecided(db, r); } return json(204, undefined); }
      /* PARTING WAYS (11 December). leave_coach(p_coach, p_player): the player leaves the coach named (or the first) —
         for themselves when they manage themselves, or for a junior they look after — through part_ways(); answers
         how many lessons ahead it cancelled. On a project whose SQL has not been re-run it is the old one: the link
         alone, the player themselves, and a call naming a player is no function at all */
      const noFn = (name) => json(404, { code: "PGRST202", message: `Could not find the function public.${name} in the schema cache` });
      if (fn === "leave_coach") {
        if (!partingOn(db)) {
          if (args.p_player) return noFn("leave_coach(p_coach, p_player)");
          if (db.oneCoach) { mine.coach_id = null; return json(204, undefined); }
          const who = args.p_coach || mine.coach_id; if (who) dropLink(db, meId, who);
          return json(204, undefined);
        }
        const pid = args.p_player || meId;
        if (pid === meId) { if (!managesSelfOf(db, meId)) return human("A parent ends coaching for a junior."); }
        else if (!S.looked.includes(pid)) return human("Only the player or their parent can end that.");
        const cid = args.p_coach || (db.profiles[pid] || {}).coach_id || null;
        if (!cid || !isCoachOf(db, pid, cid)) return json(200, 0);
        return json(200, partWays(db, pid, cid, meId));
      }
      /* end_coaching(p_player): the coach removes a player from their roster (the app asks the password first) */
      if (fn === "end_coaching") {
        if (!partingOn(db)) return noFn("end_coaching");
        if (!args.p_player || !S.isCoach) return human("Only the player's coach can do that.");
        if (!isCoachOf(db, args.p_player, meId)) return human("That player isn't on your roster.");
        return json(200, partWays(db, args.p_player, meId, meId));
      }
      /* past_people(): the people the caller (or a junior they look after) has parted from, and who ended it */
      if (fn === "past_people") {
        if (!partingOn(db)) return noFn("past_people");
        const row = (f, who) => { const p = db.profiles[who] || {}; return { id: who, name: p.name || null, avatar_path: p.avatar_path || null, sport: p.sport || null, ended_at: f.ended_at,
          by_me: f.ended_by === meId, by_coach: f.ended_by === f.coach_id, player_id: f.player_id, coach_id: f.coach_id }; };
        const out = [];
        db.formerLinks.forEach((f) => {
          if (isCoachOf(db, f.player_id, f.coach_id)) return;
          if (f.coach_id === meId && db.profiles[f.player_id]) out.push(row(f, f.player_id));
          if ((f.player_id === meId || S.looked.includes(f.player_id)) && db.profiles[f.coach_id]) out.push(row(f, f.coach_id));
        });
        return json(200, out);
      }
      /* share_lessons(p_coach, p_lessons, p_player) and unshare_lessons(…): the player (an adult for a junior) shares
         their own lessons with other coaches — private, practices, sent clips; never a group's or one deleted — with a
         coach they have now, who is told once; and stops at any time, telling nobody */
      if (fn === "share_lessons" || fn === "unshare_lessons") {
        if (!partingOn(db)) return noFn(fn);
        const pid = args.p_player || meId;
        if (pid === meId) { if (!managesSelfOf(db, meId)) return human("A parent shares a junior's lessons."); }
        else if (!S.looked.includes(pid)) return human("Only the player or their parent can share those lessons.");
        const named = Array.isArray(args.p_lessons) ? args.p_lessons.map(String) : null;
        if (fn === "unshare_lessons") {
          const before = db.shares.length;
          db.shares = db.shares.filter((s) => !(s.coach_id === args.p_coach && db.lessons.some((l) => l.id === s.lesson_id && l.player_id === pid) && (!named || named.includes(String(s.lesson_id)))));
          return json(200, before - db.shares.length);
        }
        if (!args.p_coach || !isCoachOf(db, pid, args.p_coach)) return human("Lessons are shared with a coach the player has now.");
        let n = 0;
        db.lessons.filter((l) => l.player_id === pid && l.coach_id !== args.p_coach && !l.deleted_at && ["private", "practice"].includes(l.kind)
          && !importHeld(db, l, null) && (!named || named.includes(String(l.id)))).forEach((l) => { if (addShare(db, { lessonId: l.id, coachId: args.p_coach, sharedBy: meId })) n += 1; });
        if (n > 0) notify(db, args.p_coach, "lesson", pid === meId ? `${nameOf(db, pid)} shared ${n} ${n === 1 ? "earlier lesson" : "earlier lessons"}` : `${firstOf(db, meId)} shared ${n} of ${firstOf(db, pid)}'s earlier lessons`,
          null, { screen: "player", id: pid });
        return json(200, n);
      }
      if (fn === "create_family") {
        if (mine.family_id) return human("You're in a family already. Leave it first to start another.");
        const f = addFamily(db, { name: String(args.p_name || "").trim() || null, createdBy: meId }); mine.family_id = f.id;
        if (!db.noFamilyDoor) closeAsksOf(db, meId);
        return json(200, { id: f.id, code: f.code, name: f.name });
      }
      /* join_family (11 December, the family's door): past the count it raises; a wrong code is counted and comes back
         as { state: 'miss' }; an adult into a family with a junior asks — { pending: true } — once, and a newer ask to
         another family closes the older; a junior, or anybody into a family with no junior, joins at once */
      if (fn === "join_family") {
        const want = codeOf(args.p_code);
        if (!want) return human("Enter the family code.");
        if (db.noFamilyDoor) {
          const f = Object.values(db.families).find((x) => x.code === want);
          if (!f) return human("That code doesn't match a family.");
          if (mine.family_id === f.id) return human("You're in this family already.");
          if (mine.family_id) return human("You're in a family already. Leave it first to join another.");
          mine.family_id = f.id; onFamilyJoin(db, mine);
          return json(200, { id: f.id, code: f.code, name: f.name, members: members(f.id) });
        }
        if (codeWait(db, "family", caller)) return human("Too many tries. Wait a few minutes.");
        const f = Object.values(db.families).find((x) => x.code === want);
        if (!f) { codeMissed(db, "family", caller); return json(200, { state: "miss" }); }
        if (mine.family_id === f.id) return human("You're in this family already.");
        if (mine.family_id) return human("You're in a family already. Leave it first to join another.");
        if (familyHasJunior(db, f.id) && !S.iAmJunior) {
          let r = db.familyRequests.find((x) => x.person_id === meId && x.family_id === f.id && x.status === "pending");
          if (!r) { closeAsksOf(db, meId); r = addFamilyRequest(db, { familyId: f.id, personId: meId }); }
          return json(200, { pending: true, id: r.id, family_id: f.id, name: familyNameOf(db, f.id) || "A family", members: members(f.id) });
        }
        mine.family_id = f.id; onFamilyJoin(db, mine);
        return json(200, { id: f.id, code: f.code, name: familyNameOf(db, f.id) || "A family", members: members(f.id) });
      }
      /* GROWING UP (11 December; nosca.sql section 10d): the sixteen step's answer and the junior's ask, and the
         date of birth an adult sets — the same refusals in the same words, the same notices */
      if (fn === "answer_self_step" || fn === "ask_self_step" || fn === "set_junior_birthday") {
        const r = growingRpc(db, meId, S, fn, args);
        return r.error ? human(r.error) : json(200, r.data === undefined ? null : r.data);
      }
      if (fn === "rename_family") { if (!mine.family_id) return human("You're not in a family."); if (S.iAmJunior) return human("An adult in the family names it."); db.families[mine.family_id].name = String(args.p_name || "").trim() || null; return json(204, undefined); }
      /* leave_family (11 December): never the last adult of a family with a junior, never a junior while an adult is in it */
      if (fn === "leave_family") {
        const fid = mine.family_id;
        if (fid && !db.noFamilyDoor) {
          if (S.iAmJunior && familyHasAdult(db, fid)) return human("A parent takes you out of the family.");
          if (isFamilyAdult(db, meId) && !familyMembers(db, fid).some((x) => x.id !== meId && isFamilyAdult(db, x.id))) {
            const kids = familyMembers(db, fid).filter((x) => x.id !== meId && juniorRow(x, db.now())).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : a.id < b.id ? -1 : 1)).map((x) => x.name.split(" ")[0]);
            if (kids.length) return human(`${kids.length === 1 ? kids[0] : `${kids.slice(0, -1).join(", ")} and ${kids[kids.length - 1]}`} would have nobody looking after ${kids.length === 1 ? "the account" : "their accounts"}. Add another adult first.`);
          }
        }
        mine.family_id = null; if (fid && !members(fid)) delete db.families[fid]; return json(204, undefined);
      }
      /* THE FAMILY'S DOOR'S OWN FUNCTIONS — none on a project whose SQL has not been re-run */
      const FAMILY_DOOR = ["answer_family_request", "cancel_family_request", "new_family_code", "remove_family_member"];
      if (FAMILY_DOOR.includes(fn) && db.noFamilyDoor) return json(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });
      if (fn === "answer_family_request") {
        const r = db.familyRequests.find((x) => x.id === args.p_id);
        if (!r || r.status !== "pending") return human("That request isn't waiting any more.");
        if (!S.mayAnswer(r.family_id) || mine.family_id !== r.family_id) return human("An adult in the family answers that.");
        const person = db.profiles[r.person_id];
        if (args.p_yes) {
          if (person && person.family_id) return human(`${firstOf(db, r.person_id)} is in another family now.`);
          closeFamilyRequest(db, r, "accepted", meId);
          if (person) { person.family_id = r.family_id; onFamilyJoin(db, person, meId, "accepted"); }
        } else closeFamilyRequest(db, r, "declined", meId);
        return json(200, { status: args.p_yes ? "accepted" : "declined", members: members(r.family_id) });
      }
      if (fn === "cancel_family_request") {
        const r = db.familyRequests.find((x) => x.id === args.p_id && x.person_id === meId && x.status === "pending");
        if (r) closeFamilyRequest(db, r, "cancelled", meId);
        return json(204, undefined);
      }
      if (fn === "new_family_code") {
        const fid = mine.family_id;
        if (!fid) return human("You're not in a family.");
        if (!isFamilyAdult(db, meId)) return human("An adult in the family makes a new code.");
        let fresh = code6(); while (Object.values(db.families).some((x) => x.code === fresh)) fresh = code6();
        db.families[fid].code = fresh;
        familyMembers(db, fid).filter((x) => x.id !== meId && isFamilyAdult(db, x.id))
          .forEach((x) => notify(db, x.id, "family", `${firstOf(db, meId)} made a new family code`, "The old code stops working", { screen: "family" }));
        return json(200, fresh);
      }
      if (fn === "remove_family_member") {
        const fid = mine.family_id, who = db.profiles[args.p_person];
        if (!fid) return human("You're not in a family.");
        if (!isFamilyAdult(db, meId)) return human("An adult in the family does that.");
        if (!args.p_person || args.p_person === meId) return human("To go yourself, leave the family.");
        if (!who || who.family_id !== fid) return human("That person isn't in the family.");
        if (!isFamilyAdult(db, who.id)) return human("A junior can't be removed from the family.");
        who.family_id = null;
        notify(db, who.id, "family", `${firstOf(db, meId)} removed you from the family`, familyNameOf(db, fid), { screen: "family" });
        familyMembers(db, fid).filter((x) => x.id !== meId).forEach((x) => notify(db, x.id, "family", `${firstOf(db, meId)} removed ${who.name} from the family`, null, { screen: "family" }));
        return json(204, undefined);
      }
      /* coach_for(): the coach asked for (p_coach) when one of the player's, else the first; the player is me or a
         junior I look after */
      const coachFor = (who, asked) => {
        const pid = !who || who === meId ? meId : S.looked.includes(who) ? who : null; if (!pid) return null;
        if (!asked || db.oneCoach) return (db.profiles[pid] || {}).coach_id || null;
        return isCoachOf(db, pid, asked) ? asked : null;
      };
      if (fn === "coach_availability") {
        const coachId = coachFor(args.p_player, args.p_coach);
        return json(200, (coachId && db.prefs[coachId] && db.prefs[coachId].availability) || {});
      }
      /* my_group_bookings(): the group lessons I, or a junior I look after,
         am in — booking and whose. db.noGroupFn plays a project whose SQL
         has not been re-run: no such function. */
      if (fn === "my_group_bookings") {
        if (db.noGroupFn) return json(404, { code: "PGRST202", message: "Could not find the function public.my_group_bookings without parameters in the schema cache" });
        const mineIds = [meId, ...S.looked];
        const out = [];
        db.bookings.filter((b) => !b.player_id && b.group_name).forEach((b) => groupMembers(db, b.coach_id, b.group_name)
          .filter((m) => mineIds.includes(m)).forEach((m) => out.push({ booking_id: b.id, player_id: m })));
        return json(200, out);
      }
      /* lesson_delete() and lesson_delete_ask(): a lesson deleted for both
         sides by its player (or an adult for a junior), and the coach's ask
         to delete one — the checks and the words of nosca.sql, and who is
         told as trg_lessons_delete_notify tells them. db.noLessonDelete
         plays a project whose SQL has not been re-run. */
      if (fn === "lesson_delete" || fn === "lesson_delete_ask") {
        if (db.noLessonDelete) return json(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });
        if (!args.p_lesson) return json(200, null);
        const l = db.lessons.find((x) => x.id === args.p_lesson);
        if (!l) return human("That lesson is gone.");
        if (!l.player_id) return human(fn === "lesson_delete" ? "A group lesson can't be deleted for everyone." : "A group lesson has nobody to ask.");
        const theirs = l.player_id === meId || S.looked.includes(l.player_id);
        const what = `${String(l.focus || "").trim() || "Lesson"} · ${niceDate(l.lesson_date)}`;
        const on = args.p_on !== false;
        const unask = () => { for (let i = db.notifications.length - 1; i >= 0; i--) { const n = db.notifications[i]; if (n.data && n.data.id === l.id && / asked to delete /.test(n.title)) db.notifications.splice(i, 1); } };
        if (fn === "lesson_delete") {
          if (!theirs) return human("Only the player or their parent can delete that lesson.");
          if (on && !l.deleted_at) { l.deleted_at = nowIso(db); l.deleted_by = meId; if (l.delete_asked_at) { l.delete_asked_at = null; unask(); } notify(db, l.coach_id, "lesson", `${nameOf(db, l.player_id)} deleted a lesson`, what, {}); }
          if (!on) { l.deleted_at = null; l.deleted_by = null; }
          return json(200, on);
        }
        if (l.coach_id === meId) {
          if (l.deleted_at) return human("That lesson is deleted already.");
          if (on && !l.delete_asked_at) {
            l.delete_asked_at = nowIso(db);
            notify(db, l.player_id, "lesson", `${firstOf(db, l.coach_id)} asked to delete a lesson`, what, { screen: "lesson", id: l.id });
            const kid = db.profiles[l.player_id];
            if (kid && kid.account_type === "junior" && kid.family_id) Object.values(db.profiles).filter((x) => x.family_id === kid.family_id && x.id !== kid.id && x.account_type !== "junior")
              .forEach((x) => notify(db, x.id, "lesson", `${firstOf(db, l.coach_id)} asked to delete ${firstOf(db, kid.id)}'s lesson`, what, { screen: "lesson", id: l.id }));
          }
          if (!on && l.delete_asked_at) { l.delete_asked_at = null; unask(); }
          return json(200, on);
        }
        if (theirs && !on) {
          if (l.delete_asked_at) { l.delete_asked_at = null; unask(); notify(db, l.coach_id, "lesson", `${nameOf(db, l.player_id)} kept a lesson`, what, { screen: "lesson", id: l.id }); }
          return json(200, false);
        }
        return human("Only the lesson's coach can ask for that.");
      }
      /* set_group_absence(): a member, or an adult for a junior, out of one
         group lesson or back in — the checks and the words of nosca.sql, and
         the coach told as trg_group_absences_notify tells them.
         db.noAbsences plays a project whose SQL has not been re-run. */
      if (fn === "set_group_absence") {
        if (db.noAbsences) return json(404, { code: "PGRST202", message: "Could not find the function public.set_group_absence in the schema cache" });
        const pid = args.p_player;
        if (!pid || (pid !== meId && !S.looked.includes(pid))) return human("Only the player or their parent can change that.");
        if (pid === meId && !S.managesSelf) return human("A parent answers for a junior.");
        const b = db.bookings.find((x) => x.id === args.p_booking);
        if (!b || b.kind !== "group" || b.player_id || !String(b.group_name || "").trim()) return human("That isn't a group lesson.");
        if (b.status !== "confirmed") return human("That lesson isn't going ahead.");
        if (b.booking_date < ymd(new Date(db.now()))) return human("That lesson has started.");
        if (!groupMembers(db, b.coach_id, b.group_name).includes(pid)) return human(`${firstOf(db, pid)} isn't in ${String(b.group_name).trim()}.`);
        const at = db.absences.findIndex((x) => x.booking_id === b.id && x.player_id === pid);
        const whn = `${niceDate(b.booking_date)} ${b.start_time}`, grp = String(b.group_name).trim().slice(0, 60);
        if (args.p_out && at < 0) { db.absences.push({ booking_id: b.id, player_id: pid, coach_id: b.coach_id, set_by: meId, created_at: nowIso(db) });
          notify(db, b.coach_id, "booking", `${nameOf(db, pid)} can't make ${grp}`, whn, { screen: "calendar", id: b.id }); }
        if (!args.p_out && at >= 0) { db.absences.splice(at, 1);
          notify(db, b.coach_id, "booking", `${nameOf(db, pid)} can make ${grp}`, whn, { screen: "calendar", id: b.id }); }
        return json(200, !!args.p_out);
      }
      /* move_booking(): one write moves a lesson to a new day or hour — the
         coach's keeps its status, a player's (or an adult's for a junior) is
         a request at the new time — the checks and the words of nosca.sql,
         the other side told as trg_bookings_notify tells them. db.noMove
         plays a project whose SQL has not been re-run. */
      if (fn === "move_booking") {
        if (db.noMove) return json(404, { code: "PGRST202", message: "Could not find the function public.move_booking in the schema cache" });
        /* the app's probe: asked with nothing, the function answers null and raises nothing */
        if (!args.p_booking) return json(200, null);
        if (!args.p_date || !String(args.p_time || "").trim()) return human("Pick a day and a time.");
        const b = db.bookings.find((x) => x.id === args.p_booking);
        if (!b) return human("That lesson isn't there any more.");
        if (!b.player_id) return human("A group's lesson is called off and booked again, not moved.");
        if (!["requested", "confirmed"].includes(b.status)) return human("That lesson isn't going ahead.");
        const today = ymd(new Date(db.now()));
        if (b.booking_date < today) return human("That lesson has started.");
        if (args.p_date < today) return human("That time has gone.");
        const nt = String(args.p_time).trim();
        if (args.p_date === b.booking_date && nt === String(b.start_time).trim()) return human("That is when it is.");
        const isCoach = meId === b.coach_id, theirs = meId === b.player_id || S.looked.includes(b.player_id);
        if (!isCoach && !theirs) return human("Only the coach, the player or their parent can move that.");
        if (!isCoach && meId === b.player_id && !S.managesSelf) return human("A parent moves a junior's lesson.");
        /* a lesson with somebody who has since left that coach is called off, never moved, by either side */
        if (!isCoachOf(db, b.player_id, b.coach_id)) return human(isCoach ? `${firstOf(db, b.player_id)} is not on your roster any more. Call the lesson off instead.` : "That lesson is with a former coach. Cancel it instead.");
        if (db.bookings.some((o) => o.coach_id === b.coach_id && o.id !== b.id && o.booking_date === args.p_date && String(o.start_time).trim() === nt && ["requested", "confirmed"].includes(o.status))) return human("That time is taken.");
        const old = { ...b };
        b.booking_date = args.p_date; b.start_time = nt; if (!isCoach) b.status = "requested";
        onBookingUpdate(db, b, old, meId);
        return json(200, { ...b });
      }
      /* the coach's taken times reach another player as times only — the
         same shape as the function in nosca.sql */
      if (fn === "coach_busy_slots") {
        const who = args.p_player; const coachId = coachFor(who, args.p_coach);
        const asker = who || meId;
        return json(200, coachId ? db.bookings.filter((b) => b.coach_id === coachId && b.player_id !== asker && (b.status === "requested" || b.status === "confirmed"))
          .map((b) => ({ booking_date: b.booking_date, start_time: b.start_time, duration: b.duration })) : []);
      }
      /* delete_my_account(): the whole of nosca.sql section 9 (deleteAccountIn) — what the account's going does to
         everybody else, then every row only theirs. db.alive says that an account has gone; each sign-in is its own */
      if (fn === "delete_my_account") {
        deleteAccountIn(db, meId);
        db.alive = false; db.deletes.push({ table: "account", rows: [meId], by: meId }); return json(204, undefined);
      }
      /* export_my_data(): everything about the caller, read as them (security invoker). db.noExport plays a project
         whose SQL has not been re-run */
      if (fn === "export_my_data") {
        if (db.noExport) return json(404, { code: "PGRST202", message: "Could not find the function public.export_my_data without parameters in the schema cache" });
        return json(200, exportOf(db, meId));
      }
      /* section 10c: the import's functions — none at all on a project whose SQL has not been re-run */
      if (["import_targets", "import_begin", "import_lessons", "undo_import", "import_gate"].includes(fn)) {
        if (db.noImport) return json(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });
        const res = importRpc(db, fn, args, meId);
        if (res && res.error) return human(res.error);
        return json(200, res ? res.data : null);
      }
      return json(404, { code: "PGRST202", message: `Could not find the function public.${fn}` });
    }

    /* ---- the tables, each behind its policy ---- */
    const stores = {
      profiles: { rows: () => Object.values(db.profiles), see: (x) => S.profileVisible(x) },
      families: { rows: () => Object.values(db.families), see: (x) => x.id === S.famId },
      coach_requests: { rows: () => db.requests, see: (x) => x.player_id === meId || x.coach_id === meId },
      notifications: { rows: () => db.notifications, see: (x) => x.user_id === meId },
      push_subscriptions: { rows: () => db.pushSubs, see: (x) => x.user_id === meId },
      /* the view is security_invoker: its two names are joined off profiles under the reader's own policy, so the
         name of somebody the reader is no longer linked to — a player who has left, the coach they left — comes
         back null (it was handed over whatever the link, which no project does) */
      /* …and since 11 December the view falls back to past_name_of(): a lesson between two who have parted keeps
         both names for both of them, and a coach shared an earlier lesson reads no name for the coach who taught it */
      lessons_view: { rows: () => lessonsView(db).map((v) => { const pl = db.profiles[v.player_id], co = db.profiles[v.coach_id];
        return { ...v, who: v.kind === "group" ? (v.group_name || null) : (pl && S.profileVisible(pl) ? pl.name : S.pastName(v.player_id)), coach_name: co && S.profileVisible(co) ? co.name : S.pastName(v.coach_id) }; }), see: (x) => S.lessonVisible(x) },
      lessons: { rows: () => db.lessons, see: (x) => S.lessonVisible(x) },
      lesson_media: { rows: () => db.media, see: (x) => { const l = db.lessons.find((y) => y.id === x.lesson_id); return !!l && S.lessonVisible(l); } },
      lesson_attendees: { rows: () => db.attendees, see: (x) => { const l = db.lessons.find((y) => y.id === x.lesson_id); return !!l && S.lessonVisible(l); } },
      drills: { rows: () => db.drills, see: (x) => x.coach_id === meId || S.playerScope(x.player_id) },
      tips: { rows: () => (db.tips = db.tips.filter((x) => !x.lesson_id || db.lessons.some((l) => l.id === x.lesson_id))), see: (x) => x.coach_id === meId || S.playerScope(x.player_id) },
      attendance_sessions: { rows: () => db.sessions, see: (x) => x.coach_id === meId || db.marks.some((m) => m.session_id === x.id && S.playerScope(m.player_id)) },
      attendance_marks: { rows: () => db.marks, see: (x) => S.playerScope(x.player_id) || db.sessions.some((s) => s.id === x.session_id && s.coach_id === meId) },
      bookings: { rows: () => db.bookings, see: (x) => x.coach_id === meId || S.playerScope(x.player_id) || (x.kind === "group" && ((!!mine && coachIdsOf(db, meId).includes(x.coach_id)) || S.looked.some((k) => coachIdsOf(db, k).includes(x.coach_id)))) },
      competitions: { rows: () => db.competitions, see: (x) => x.coach_id === meId || S.playerScope(x.player_id) },
      recurring: { rows: () => db.recurring, see: (x) => x.coach_id === meId || S.playerScope(x.player_id) },
      preferences: { rows: () => Object.values(db.prefs), see: (x) => x.id === meId },
      messages: { rows: () => db.messages, see: (x) => x.coach_id === meId || S.playerScope(x.player_id) },
      reviews: { rows: () => db.reviews, see: (x) => x.coach_id === meId || x.player_id === meId },
      ...(db.noAbsences ? {} : { group_absences: { rows: () => db.absences, see: (x) => x.coach_id === meId || S.playerScope(x.player_id) } }),
      /* "player_coaches: yours, your players', your family's" — the rows the trigger keeps, every first coach among them */
      ...(db.oneCoach ? {} : { player_coaches: { rows: () => { const out = db.links.map((l) => ({ ...l }));
        Object.values(db.profiles).forEach((x) => { if (x.coach_id && !out.some((l) => l.player_id === x.id && l.coach_id === x.coach_id)) out.push({ player_id: x.id, coach_id: x.coach_id, created_at: x.created_at }); });
        return out; }, see: (x) => x.player_id === meId || x.coach_id === meId || S.looked.includes(x.player_id) } }),
      /* "family_requests: yours, and the asks you answer" (11 December) — absent on a project without the door */
      ...(db.noFamilyDoor ? {} : { family_requests: { rows: () => db.familyRequests, see: (x) => x.person_id === meId || (S.famId === x.family_id && S.mayAnswer(x.family_id)) } }),
      /* "lesson_imports: the people it concerns": the coach, the player, an adult who looks after them now */
      ...(db.noImport ? {} : { lesson_imports: { rows: () => db.imports, see: (x) => x.coach_id === meId || x.player_id === meId || S.looked.includes(x.player_id) } }),
      /* PARTING WAYS (11 December): an ended link, read by the two who parted and a junior's adults; a shared lesson,
         by the coach it is shared with, whoever shared it, and the lesson's player and their adults */
      ...(partingOn(db) ? {
        former_links: { rows: () => db.formerLinks, see: (x) => x.player_id === meId || x.coach_id === meId || S.looked.includes(x.player_id) },
        lesson_shares: { rows: () => db.shares, see: (x) => x.coach_id === meId || x.shared_by === meId
          || db.lessons.some((l) => l.id === x.lesson_id && (l.player_id === meId || S.looked.includes(l.player_id))) },
      } : {}),
    };
    const st = stores[table];
    /* the door's own tables and the settings beside them: row-level security on, no policy, no grant */
    if ((["access_codes", "access_code_misses"].includes(table) && !db.noAccess) || table === "app_settings") return json(403, { code: "42501", message: `permission denied for table ${table}` });
    /* THE PILOT'S FEEDBACK BOX (nosca.sql section 13): the public website's, posted with no sign-in. Words only;
       nobody reads it; a day takes five from one sender (the account, else the address the API passes on) and a
       hundred from everybody, and the next is answered 429 */
    if (table === "pilot_feedback") {
      if (method !== "POST") return json(mine ? 403 : 401, { code: "42501", message: "permission denied for table pilot_feedback" });
      const posts = Array.isArray(body) ? body : [body || {}];
      if (posts.some((r) => Object.keys(r).some((k) => k !== "body"))) return json(mine ? 403 : 401, { code: "42501", message: "permission denied for table pilot_feedback" });
      if (posts.some((r) => !String(r.body || "").trim() || String(r.body).trim().length > 2000)) return json(400, { code: "23514", message: 'new row for relation "pilot_feedback" violates check constraint "pilot_feedback_body_check"' });
      const addr = String(hdr["cf-connecting-ip"] || hdr["x-forwarded-for"] || "").split(",")[0].trim();
      const who = meId ? `u:${meId}` : addr ? `a:${addr}` : null;
      const dayAgo = db.now() - 86400000;
      const today = db.feedback.filter((f) => Date.parse(f.created_at) > dayAgo);
      if (today.length + posts.length > 100 || (who && today.filter((f) => f.who === who).length + posts.length > 5)) return json(429, { code: "PT429", message: "That is plenty for one day. Thank you.", details: null, hint: null });
      posts.forEach((r) => db.feedback.push({ id: uuid("fb000000"), body: r.body, created_at: nowIso(db), who }));
      return json(201, undefined);
    }
    if (!st) return json(404, { code: "42P01", message: `relation "public.${table}" does not exist` });
    /* group_absences is read only: written through set_group_absence(); lesson_imports through section 10c's functions */
    if (table === "group_absences" && method !== "GET") return json(403, { code: "42501", message: "permission denied for table group_absences" });
    if (table === "lesson_imports" && method !== "GET") return json(403, { code: "42501", message: "permission denied for table lesson_imports" });
    if (table === "family_requests" && method !== "GET") return json(403, { code: "42501", message: "permission denied for table family_requests" });
    /* an ended link and a share are written only through section 8's functions */
    if ((table === "former_links" || table === "lesson_shares") && method !== "GET") return json(403, { code: "42501", message: `permission denied for table ${table}` });
    if (!mine) return json(401, { message: "JWT expired" });
    /* a filter PostgREST cannot read is its 400, and nothing is read, changed or removed */
    try { parseFilters(url); } catch (e) {
      if (!(e instanceof FilterError)) throw e;
      if (method === "PATCH") db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true });
      if (method === "DELETE") db.deletes.push({ table, query: url.search, rows: [], by: meId, refused: true });
      return json(400, { code: "PGRST100", message: `failed to parse filter (${e.message})`, details: null, hint: null });
    }
    const visible = () => applyQuery(st.rows().filter(st.see), url);
    /* a project whose SQL has not been re-run answers a select naming a
       column the table does not have with 42703, the way PostgREST does */
    {
      const gone0 = (db.missingColumns && db.missingColumns[table]) || [];
      const sel = (url.searchParams.get("select") || "").split(",").map((x) => x.trim());
      const badSel = gone0.find((k) => sel.includes(k));
      if (badSel) return json(400, { code: "42703", message: `column ${table}.${badSel} does not exist`, details: null, hint: null });
      /* …and so does a filter or an order on one: asking for
         recurring_id=eq.<id> of a project without the column is an
         error, never an empty list that reads as "nothing booked" */
      const filt = filterColumns(url);
      const ord = (url.searchParams.get("order") || "").split(",").map((x) => x.split(".")[0].trim());
      const badFilt = gone0.find((k) => filt.includes(k) || ord.includes(k));
      if (badFilt) { if (method === "PATCH") db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); if (method === "DELETE") db.deletes.push({ table, query: url.search, rows: [], by: meId, refused: true });
        return json(400, { code: "42703", message: `column ${table}.${badFilt} does not exist`, details: null, hint: null }); }
    }
    const prefer = hdr["prefer"] || "";

    /* and a select * on such a project simply has no such key in its rows */
    if (method === "GET") { const gone0 = [...((db.missingColumns && db.missingColumns[table]) || []), ...(db.noAccess && table === "profiles" ? ["is_admin"] : [])]; const rows0 = visible(); return respond(gone0.length ? rows0.map((r) => { const c = { ...r }; gone0.forEach((k) => delete c[k]); return c; }) : rows0); }

    if (method === "POST") {
      const rows = (Array.isArray(body) ? body : [body || {}]).map((r) => ({ ...r }));
      /* the guard (trg_import_guard): a client sets no import column, and a client's file row names only its own folder */
      if (table === "lessons" || table === "lesson_media") rows.forEach((r) => { delete r.import_id; delete r.import_key; delete r.import_hash; });
      if (table === "lesson_media" && rows.some((r) => String(r.storage_path || "").split("/")[0] !== meId)) { db.posts.push({ table, rows, by: meId, refused: true }); return human("A file outside your folder"); }
      /* THE ROSTER GUARD (trg_roster_guard, 5 December): a coach's row that names a player is written only while that
         coach coaches them — refused in the database's words — and a roll leaves out, quietly, a name that is not the
         coach's (a player's and a parent's own rows are held by the policies below, as they were) */
      if (PAIRED.includes(table) && rows.some((r) => r.player_id && r.coach_id === meId && offPaired(db, r.player_id, r.coach_id))) { db.posts.push({ table, rows, by: meId, refused: true }); return offRoster(); }
      if (table === "lesson_attendees") for (let i = rows.length - 1; i >= 0; i--) { const l = db.lessons.find((x) => x.id === rows[i].lesson_id); if (!l || offPaired(db, rows[i].player_id, l.coach_id)) rows.splice(i, 1); }
      if (table === "attendance_marks") for (let i = rows.length - 1; i >= 0; i--) { const se = db.sessions.find((x) => x.id === rows[i].session_id); if (!se || offPaired(db, rows[i].player_id, se.coach_id)) rows.splice(i, 1); }
      const ok = (r) => {
        /* the coach's own, or a clip a player sends their coach: sent_by themselves, for themselves or a junior they look after, to that player's coach */
        /* "…: the coach writes them" — a coach, for one of their own players as the roster stands now, or for no
           player at all (a group's); and the player's own arms beside it */
        if (table === "lessons") return (r.coach_id === meId && forPlayer(r.player_id))
          /* the policy itself does not ask whether the sender is a junior — the app's camera does; a junior's own practice is theirs */
          || (!!r.sent_by && r.sent_by === meId && ((r.player_id === meId && (r.kind === "practice" || S.managesSelf)) || S.looked.includes(r.player_id)) && !!r.coach_id && isCoachOf(db, r.player_id, r.coach_id));
        if (table === "lesson_media") return db.lessons.some((l) => l.id === r.lesson_id && l.coach_id === meId && forPlayer(l.player_id))
          /* the sender's clip, while the lesson's coach is still that player's coach */
          || db.lessons.some((l) => l.id === r.lesson_id && l.sent_by === meId && ((l.player_id === meId && S.managesSelf) || S.looked.includes(l.player_id)) && isCoachOf(db, l.player_id, l.coach_id));
        if (table === "lesson_attendees") return db.lessons.some((l) => l.id === r.lesson_id && l.coach_id === meId) && myPlayer(r.player_id);
        if (table === "drills" || table === "tips") return r.coach_id === meId && myPlayer(r.player_id);
        if (table === "recurring") return r.coach_id === meId && forPlayer(r.player_id);
        if (table === "attendance_sessions") return S.isCoach && r.coach_id === meId;
        if (table === "attendance_marks") return db.sessions.some((s) => s.id === r.session_id && s.coach_id === meId) && myPlayer(r.player_id);
        if (table === "bookings") return (r.coach_id === meId && forPlayer(r.player_id))
          /* a player asks their own coach; an adult asks a junior's (a junior asks nobody) */
          || ((r.status || "confirmed") === "requested" && ((r.player_id === meId && S.managesSelf) || S.looked.includes(r.player_id)) && !!r.coach_id && isCoachOf(db, r.player_id, r.coach_id));
        if (table === "competitions") return (r.coach_id === meId && forPlayer(r.player_id))
          || (r.player_id === meId && (r.coach_id == null || isCoachOf(db, meId, r.coach_id)));
        /* The three arms of "messages: send as yourself in your own
           thread", as nosca.sql actually writes them. This used to let a
           coach insert any row carrying their own coach_id, without
           asking whether that player was theirs — so it accepted
           { coach_id: me, player_id: me }, which Postgres refuses, and
           the suites never saw that a coach who is also somebody's
           player could not message their own coach. */
        if (table === "messages") {
          if (r.sender_id !== meId || !S.managesSelf) return false;
          if (S.isCoach && r.coach_id === meId && isCoachOf(db, r.player_id, meId)) return true;     // a coach, to one of theirs
          if (r.player_id === meId && r.coach_id && isCoachOf(db, meId, r.coach_id)) return true;    // a player, to one of their coaches
          if (S.looked.includes(r.player_id) && isCoachOf(db, r.player_id, r.coach_id)) return true; // an adult, for a child
          return false;
        }
        if (table === "preferences" || table === "push_subscriptions") return (r.id || r.user_id) === meId;
        if (table === "reviews") return r.player_id === meId && isCoachOf(db, meId, r.coach_id);
        if (table === "coach_requests" || table === "notifications" || table === "profiles" || table === "families") return false;   // functions and triggers only
        return false;
      };
      /* the not-null columns the table would refuse before any policy is asked */
      const REQUIRED = { lessons: ["focus"], bookings: ["coach_id", "booking_date", "start_time"], messages: ["coach_id", "player_id", "body"], drills: ["coach_id", "player_id", "title"], tips: ["coach_id", "player_id", "title"], lesson_media: ["lesson_id", "kind", "storage_path"], lesson_attendees: ["lesson_id", "player_id"], recurring: ["coach_id", "weekday", "start_time"], competitions: ["name", "event_date"], attendance_sessions: ["coach_id", "label"], attendance_marks: ["session_id", "player_id", "state"], reviews: ["coach_id", "player_id", "rating"] };
      /* a project whose SQL has not been re-run: a column the app knows and the table does not */
      const gone = (db.missingColumns && db.missingColumns[table]) || [];
      const badCol = gone.find((k) => rows.some((r) => k in r));
      if (badCol) { db.posts.push({ table, rows, by: meId, refused: true }); return json(400, { code: "42703", message: `column "${badCol}" of relation "${table}" does not exist`, details: null, hint: null }); }
      const missing = rows.flatMap((r) => (REQUIRED[table] || []).filter((k) => r[k] == null));
      if (missing.length) { db.posts.push({ table, rows, by: meId, refused: true }); return json(400, { code: "23502", message: `null value in column "${missing[0]}" of relation "${table}" violates not-null constraint`, details: null, hint: null }); }
      if (!rows.every(ok)) { db.posts.push({ table, rows, by: meId, refused: true }); return forbidden(); }
      const made = rows.map((r) => {
        const base = { id: uuid(), created_at: nowIso(db) };
        if (table === "lessons") Object.assign(base, { player_id: null, group_name: null, kind: "private", subs: [], notes: null, lesson_date: ymd(new Date(db.now())), unread: true, rating_requested: false, sent_by: null, import_id: null, import_key: null });
        if (table === "lesson_media") Object.assign(base, { import_id: null, import_hash: null });
        if (table === "bookings") Object.assign(base, { player_id: null, group_name: null, duration: 45, kind: "private", status: "confirmed", logged_id: null, recurring_id: null, note: null });
        if (table === "recurring") Object.assign(base, { player_id: null, group_name: null, cadence: "weekly", until_date: null });
        if (table === "drills") Object.assign(base, { done: false, due: null });
        if (table === "messages") Object.assign(base, { read_at: null });
        if (table === "attendance_sessions") Object.assign(base, { session_date: ymd(new Date(db.now())) });
        return { ...base, ...r };
      });
      if (table === "preferences") { made.forEach((r) => setPrefs(db, r.id, r)); db.posts.push({ table, rows: made, by: meId, prefer }); return created(made.map((r) => db.prefs[r.id])); }
      if (table === "reviews") { made.forEach((r) => { const i = db.reviews.findIndex((x) => x.coach_id === r.coach_id && x.player_id === r.player_id); if (i >= 0 && /merge-duplicates/.test(prefer)) db.reviews[i] = { ...db.reviews[i], ...r, id: db.reviews[i].id }; else db.reviews.push(r); }); db.posts.push({ table, rows: made, by: meId, prefer }); return created(made); }
      if (table === "push_subscriptions") { made.forEach((r) => { const i = db.pushSubs.findIndex((x) => x.endpoint === r.endpoint); if (i >= 0) db.pushSubs[i] = { ...db.pushSubs[i], ...r }; else db.pushSubs.push(r); }); db.posts.push({ table, rows: made, by: meId, prefer }); return created(made); }
      const target = { lessons: db.lessons, lesson_media: db.media, lesson_attendees: db.attendees, drills: db.drills, tips: db.tips, attendance_sessions: db.sessions, attendance_marks: db.marks, bookings: db.bookings, competitions: db.competitions, recurring: db.recurring, messages: db.messages }[table];
      target.push(...made);
      made.forEach((r) => { if (table === "lesson_media") db.files.media[r.storage_path] = db.files.media[r.storage_path] || { size: 10 }; });
      if (table === "lessons") made.forEach((r) => onLessonInsert(db, r));
      if (table === "lesson_media") made.forEach((r) => onMediaInsert(db, r));
      if (table === "lesson_attendees") onAttendeesInsert(db, made);
      if (table === "bookings") onBookingsInsert(db, made, meId);
      if (table === "messages") made.forEach((r) => onMessageInsert(db, r));
      if (table === "drills") onDrillsInsert(db, made);
      if (table === "tips") made.forEach((r) => onTipInsert(db, r));
      db.posts.push({ table, rows: made, by: meId, prefer });
      return created(made);
    }

    if (method === "PATCH") {
      if (table === "lessons" || table === "lesson_media") { delete body.import_id; delete body.import_key; delete body.import_hash;
        if (table === "lesson_media" && body.storage_path !== undefined && String(body.storage_path).split("/")[0] !== meId) return human("A file outside your folder"); }
      /* the grants of section 12 (5 December): a person's own details and nothing of what they are; a message's read mark and nothing of its words */
      if (table === "messages" && Object.keys(body).some((k) => k !== "read_at")) { db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return noColumn(table); }
      let upd = visible();
      /* "profiles: change your own row", and the grant behind it: a person
         writes their own details — the seven columns the Account page
         writes — never what they are (role, account_type, invite_code) or
         whom they are linked to, which is permission denied before any
         policy is asked; and no edit moves them across eighteen */
      if (table === "profiles") {
        const badKey = Object.keys(body || {}).find((k) => !PROFILE_OWN.includes(k));
        if (badKey) { db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return json(403, { code: "42501", message: "permission denied for table profiles", details: null, hint: null }); }
        upd = upd.filter((r) => r.id === meId);
        /* trg_profiles_dob_guard (11 December): a junior's date of birth is the adults' — the trigger's own words */
        if ("date_of_birth" in (body || {}) && upd.some((r) => juniorRow(r, db.now()) && (r.date_of_birth || null) !== (body.date_of_birth || null))) { db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return json(403, { code: "42501", message: "A parent changes a junior's date of birth.", details: null, hint: null }); }
        if (upd.some((r) => juniorRow(r, db.now()) !== juniorRow({ ...r, ...body }, db.now()))) { db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return json(403, { code: "42501", message: 'new row violates row-level security policy for table "profiles"', details: null, hint: null }); }
      }
      /* the roster guard: an old row moved to another player or coach is asked the same question a new one is */
      if (PAIRED.includes(table) && (body.player_id !== undefined || body.coach_id !== undefined)
          && upd.some((r) => { const pl = body.player_id !== undefined ? body.player_id : r.player_id, co = body.coach_id !== undefined ? body.coach_id : r.coach_id;
                               return (pl !== r.player_id || co !== r.coach_id) && pl && co === meId && offPaired(db, pl, co); })) {
        db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return offRoster();
      }
      if (table === "notifications" || table === "preferences") upd = upd.filter((r) => (r.user_id || r.id) === meId);
      /* THE COACH'S TABLES. `using` picks the rows — the coach's own, and for a drill or a booking the player's
         side too — and the new row must pass the policy's with-check or the whole statement is refused (42501),
         as Postgres refuses it: a coach writes for their own players as the roster stands now; a lesson left in
         the diary with somebody who has gone may be called off and nothing else; a player's half of a drill is
         its tick, and of a booking its cancellation (booking_unchanged() holds the rest) */
      const after = (r) => ({ ...r, ...body });
      let passes = null;
      if (table === "drills") { upd = upd.filter((r) => r.coach_id === meId || r.player_id === meId);
        passes = (r) => { const n = after(r); return (n.coach_id === meId && myPlayer(n.player_id))
          || (n.player_id === meId && n.coach_id === r.coach_id && r.player_id === meId && n.title === r.title && (n.due || null) === (r.due || null)); }; }
      if (table === "bookings") { upd = upd.filter((r) => r.coach_id === meId || S.playerScope(r.player_id));
        passes = (r) => { const n = after(r); return (r.coach_id === meId && n.coach_id === meId && (n.player_id == null ? S.isCoach : (myPlayer(n.player_id) || (["cancelled", "weather"].includes(n.status) && S.isCoach && sameBooking(n, r)))))
          || (S.playerScope(r.player_id) && n.status === "cancelled" && sameBooking(n, r)); }; }
      if (table === "lessons" || table === "recurring" || table === "competitions") { upd = upd.filter((r) => r.coach_id === meId);
        passes = (r) => { const n = after(r); return n.coach_id === meId && forPlayer(n.player_id); }; }
      if (table === "tips") { upd = upd.filter((r) => r.coach_id === meId);
        passes = (r) => { const n = after(r); return n.coach_id === meId && myPlayer(n.player_id); }; }
      if (table === "attendance_sessions") { upd = upd.filter((r) => r.coach_id === meId); passes = (r) => S.isCoach && after(r).coach_id === meId; }
      if (table === "attendance_marks") { upd = upd.filter((r) => db.sessions.some((x) => x.id === r.session_id && x.coach_id === meId));
        passes = (r) => { const n = after(r); return db.sessions.some((x) => x.id === n.session_id && x.coach_id === meId) && myPlayer(n.player_id); }; }
      if (table === "lesson_media" || table === "lesson_attendees") { upd = upd.filter((r) => db.lessons.some((l) => l.id === r.lesson_id && l.coach_id === meId));
        passes = (r) => { const n = after(r); return db.lessons.some((l) => l.id === n.lesson_id && l.coach_id === meId && (table === "lesson_attendees" ? myPlayer(n.player_id) : forPlayer(l.player_id))); }; }
      if (passes && !upd.every(passes)) { db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return forbidden(); }
      if (table === "messages") upd = upd.filter((r) => r.sender_id !== meId);
      /* a project whose SQL has not been re-run: a column the app knows and the table does not */
      { const goneP = (db.missingColumns && db.missingColumns[table]) || []; const badP = goneP.find((k) => k in body);
        if (badP) { db.patches.push({ table, query: url.search, body, n: 0, by: meId, refused: true }); return json(400, { code: "42703", message: `column "${badP}" of relation "${table}" does not exist`, details: null, hint: null }); } }
      const before = upd.map((r) => ({ ...r }));
      upd.forEach((r) => Object.assign(r, body));
      if (table === "bookings") { upd.forEach((r, i) => onBookingUpdate(db, r, before[i], meId)); onGroupBookingsUpdate(db, upd, before); }
      if (table === "lessons") upd.forEach((r, i) => { if (r.rating_requested && !before[i].rating_requested) onRatingAsk(db, r); });
      db.patches.push({ table, query: url.search, body, n: upd.length, by: meId });
      return json(200, upd);
    }

    if (method === "DELETE") {
      let gone = visible();
      if (table === "notifications") gone = gone.filter((r) => r.user_id === meId);
      if (table === "drills" || table === "recurring" || table === "tips") gone = gone.filter((r) => r.coach_id === meId);
      if (table === "competitions") gone = gone.filter((r) => S.isCoach ? r.coach_id === meId : r.player_id === meId);
      if (table === "push_subscriptions") gone = gone.filter((r) => r.user_id === meId);
      /* "lessons: the coach deletes a group's" (11 December): a coach deletes outright only a lesson with no player —
         a player's is the ask (lesson_delete_ask) — and nobody else deletes one (zero rows, no error). A project whose
         SQL has not been re-run (db.noLessonDelete) still lets a coach delete any of theirs */
      if (table === "lessons") gone = gone.filter((r) => r.coach_id === meId && (db.noLessonDelete || !r.player_id));
      /* no policy deletes a booking row: a lesson is cancelled, called off, moved or declined, and the row stays */
      if (table === "bookings") gone = [];
      /* "lesson_media: the lesson's coach writes them": a file comes off a lesson only while its player is the coach's
         (12 December) — a former coach takes nothing off a former player's lessons; a group's is its coach's — and a
         name comes off a group lesson's roll only while that person is (lesson_attendees, the same day) */
      if (table === "lesson_media") gone = gone.filter((r) => db.lessons.some((l) => l.id === r.lesson_id && l.coach_id === meId && forPlayer(l.player_id)));
      if (table === "lesson_attendees") gone = gone.filter((r) => db.lessons.some((l) => l.id === r.lesson_id && l.coach_id === meId) && myPlayer(r.player_id));
      /* "attendance_sessions: the coach takes them": a coach's own registers only */
      if (table === "attendance_sessions") gone = gone.filter((r) => r.coach_id === meId);
      const target = { notifications: db.notifications, drills: db.drills, tips: db.tips, recurring: db.recurring, competitions: db.competitions, bookings: db.bookings, push_subscriptions: db.pushSubs, messages: db.messages, lesson_media: db.media, lesson_attendees: db.attendees, reviews: db.reviews, attendance_sessions: db.sessions, lessons: db.lessons }[table];
      if (target) gone.forEach((r) => { const i = target.indexOf(r); if (i >= 0) target.splice(i, 1); });
      /* trg_import_media_gone: a file row of an import gone wakes the sweep for its batch */
      if (table === "lesson_media") gone.forEach((m) => { const hit = IMPORT_FOLDER.exec(String(m.storage_path)); const b = hit && db.imports.find((x) => x.id === hit[1]); if (b) b.touched_at = nowIso(db); });
      /* A LESSON DELETED IS GONE (5 December): this answered the rows and removed none, so no suite could see a
         coach's delete. What hangs off it goes as the foreign keys say — its files' rows, who was at it and a tip
         tied to it cascade; a booking logged as it and a thread line that opened it keep their rows, unlinked */
      if (table === "lessons") { const ids = new Set(gone.map((r) => r.id));
        for (const list of [db.media, db.attendees]) for (let i = list.length - 1; i >= 0; i--) if (ids.has(list[i].lesson_id)) list.splice(i, 1);
        db.tips = db.tips.filter((x) => !x.lesson_id || !ids.has(x.lesson_id));
        db.bookings.forEach((b) => { if (b.logged_id && ids.has(b.logged_id)) b.logged_id = null; });
        db.messages.forEach((m) => { if (m.lesson_id && ids.has(m.lesson_id)) m.lesson_id = null; }); }
      /* attendance_marks references attendance_sessions on delete cascade */
      if (table === "attendance_sessions") { const ids = new Set(gone.map((r) => r.id)); for (let i = db.marks.length - 1; i >= 0; i--) if (ids.has(db.marks[i].session_id)) db.marks.splice(i, 1); }
      /* bookings.recurring_id references recurring on delete set null:
         ending an arrangement leaves its lessons, unlinked */
      if (table === "recurring") { const ids = new Set(gone.map((r) => r.id)); db.bookings.forEach((b) => { if (b.recurring_id && ids.has(b.recurring_id)) b.recurring_id = null; }); }
      db.deletes.push({ table, query: url.search, rows: gone, by: meId });
      return json(200, gone);
    }
    return json(405, { message: "method not mocked" });
  });
}

/* ---------------------------------------------------------------- the import's function */
async function importRoute(route, db) {
  const req = route.request(), url = new URL(req.url());
  const answer = (status, body) => route.fulfill({ status, contentType: "application/json", headers: { "access-control-allow-origin": "*" }, body: JSON.stringify(body) });
  if (db.offline) return route.abort("internetdisconnected");
  /* voice-text: { ready } to a GET; a POST is kept in db.voicePosts and answered from db.voiceText (a string, an
     answer, or a function of the index) — the words a speech service would give */
  if (/\/\.netlify\/functions\/voice-text\/?$/.test(url.pathname)) {
    if (req.method() === "GET") return answer(200, { ready: !!db.voiceReady });
    const hdr = req.headers(); const buf = req.postDataBuffer(); db.voicePosts = db.voicePosts || [];
    const i = db.voicePosts.push({ player: hdr["x-nosca-player"], ext: hdr["x-nosca-ext"], bytes: buf ? buf.length : 0, bearer: /^Bearer /.test(hdr["authorization"] || "") }) - 1;
    const said = typeof db.voiceText === "function" ? db.voiceText(i) : db.voiceText;
    return answer(200, said && typeof said === "object" ? said : { status: "ok", text: said || "Good session today. We worked on the short game. Tip: keep your head still through the putt." });
  }
  if (!/\/\.netlify\/functions\/lesson-import\/?$/.test(url.pathname)) return answer(200, {});
  if (req.method() === "GET") return answer(200, { ready: !!db.importReady });
  if (req.method() !== "POST") return answer(405, {});
  return importPost(route, db, answer);
}
/* THE POST, by the function's own rules (netlify/functions/lesson-import.mjs): the caller from the
   bearer's sub, 401 with no other work; the shared validator, imported from lib/import-shared.mjs, so
   the mock refuses what the function refuses; the mock's import_gate, with the same predicate and caps;
   then every body that passed the token is kept in db.importPosts for the privacy checks, and the answer
   comes from importFail at that index, then importPlan, then a plain reading of the coach's own words. */
let SHARED = null;
const shared = async () => SHARED || (SHARED = await import(require("url").pathToFileURL(path.join(ROOT, "netlify/functions/lib/import-shared.mjs")).href));
const failKind = (db, i, body) => { const f = db.importFail; if (!f) return null; return typeof f === "function" ? f(i, body) : f[i] || null; };
async function importPost(route, db, answer) {
  const req = route.request(), hdr = req.headers();
  const m = /^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]*)$/.exec(hdr["authorization"] || "");
  let meId = null; try { meId = m ? JSON.parse(Buffer.from(m[2], "base64url")).sub : null; } catch (e) { meId = null; }
  if (!meId) return answer(401, { status: "failed" });
  const raw = req.postData() || "";
  const S = await shared();
  if (S.bytesOf(raw) > S.BUDGET.bodyBytes) return answer(400, { status: "failed" });
  let body = null; try { body = JSON.parse(raw); } catch (e) { body = null; }
  const index = db.importPosts.push(body === null ? raw : body) - 1;
  if (S.validate(body) !== null) return answer(400, { status: "failed" });
  if (db.noImport) return answer(200, { status: "busy", retryAfter: 2 });
  const gate = importRpc(db, "import_gate", { p_player: body.player }, meId).data;
  if (gate === "no") return answer(403, { status: "failed" });
  if (gate === "over") return answer(200, { status: "over" });
  const kind = failKind(db, index, body);
  if (kind === "timeout") { await new Promise((r) => setTimeout(r, 1200)); return route.fulfill({ status: 502, contentType: "text/html", body: "<html><body>Bad gateway</body></html>" }); }
  /* a request that never answers in time: the phone has given up on it long before (IMPORT_FETCH_MS) */
  if (kind === "hang") { await new Promise((r) => setTimeout(r, 120000)); try { await route.fulfill({ status: 502, contentType: "text/html", body: "<html><body>Bad gateway</body></html>" }); } catch (e) { /* the page let it go */ } return undefined; }
  if (kind === 500 || kind === "500") return answer(500, { status: "busy" });
  if (kind === "busy") return answer(200, { status: "busy", retryAfter: 1 });
  if (kind) return answer(200, { status: kind });
  const plan = db.importPlan;
  let v = typeof plan === "function" ? plan(body, index) : plan && typeof plan === "object" ? importPlanned(plan, body) : null;
  if (typeof v === "string") return answer(200, v === "busy" ? { status: "busy", retryAfter: 1 } : { status: v });
  if (!v) v = importReading(body);
  const clean = S.cleanVerdict(v, body.sport, S.issuedIds(body));
  return answer(200, clean ? { status: "ok", ...clean } : { status: "retry" });
}
/* importPlan as an object: a key that is the day's number of segments, or a phrase in the coach's lines of the day */
function importPlanned(plan, body) {
  const said = body.segs.filter((x) => x.a === "C" && x.part === "day").map((x) => x.text).join(" \n ").toLowerCase();
  if (plan[String(body.segs.length)]) return plan[String(body.segs.length)];
  const key = Object.keys(plan).find((k) => !/^\d+$/.test(k) && said.includes(k.toLowerCase()));
  return key ? plan[key] : null;
}
/* the mock's reading of a day, deterministic: what a careful reader would answer from the coach's own words */
function importReading(body) {
  const day = body.segs.filter((x) => x.part === "day");
  const coach = day.filter((x) => x.a === "C" && Number.isInteger(x.id));
  const theirs = day.filter((x) => x.a === "P").map((x) => x.text);
  const text = coach.map((x) => x.text).join(" \n ").toLowerCase();
  const focus = (IMPORT_FOCUS[body.sport] || []).filter((a) => [a.label, ...(a.subs || [])].some((w) => w && text.includes(String(w).toLowerCase()))).map((a) => a.id);
  const arranging = /\b(paid|euro|what time|see you|tomorrow at|book(ed)?|cancel|running late)\b|€|\bpay\b(?! attention)/i;
  const note = coach.filter((x) => !arranging.test(x.text)).map((x) => x.id);
  const tip = coach.filter((x) => /^tip\b/i.test(x.text)).map((x) => x.id).slice(0, 1);
  const drills = coach.filter((x) => /\b(drill|practi[cs]e|reps|times a day|each day)\b/i.test(x.text)).map((x) => x.id);
  let kind = "unsure";
  if (!coach.length || !note.length) kind = "chat";
  else if (/\byesterday\b/.test(text) && !/\btoday\b/.test(text)) kind = "recap";
  else if (/\b(today|lesson|session|great work|good work|well done)\b/.test(text)) kind = "lesson";
  else if (theirs.some((t) => t === "[video]" || t === "[photo]") && /\b(looks|better|nice|good|keep)\b/.test(text)) kind = "practice";
  return kind === "chat" ? { day: "chat", focus: [], note: [], tip: [], drills: [] } : { day: kind, focus, note, tip, drills };
}

/* ---------------------------------------------------------------- the built app */
async function startServer(distDir, port) {
  const child = spawn("npx", ["vite", "preview", "--outDir", distDir, "--port", String(port), "--strictPort"], { cwd: ROOT, stdio: ["ignore", "pipe", "pipe"], detached: true });
  await new Promise((res, rej) => { const t = setTimeout(() => rej(new Error("preview server did not start")), 30000); child.stdout.on("data", (d) => { if (String(d).includes("localhost")) { clearTimeout(t); res(); } }); child.stderr.on("data", (d) => process.stderr.write(d)); });
  return child;
}
const stopServer = (child) => { try { process.kill(-child.pid, "SIGTERM"); } catch { /* gone */ } try { child.stdout.destroy(); child.stderr.destroy(); } catch { /* fine */ } };

/* ---------------------------------------------------------------- section 13b: the admin panel */
/* THE ADMIN PANEL (12 December; supabase/nosca.sql section 13b, src/admin/). Its own account, named in db.admins,
   signed in with a password and an authenticator's six digits: the token's aal is aal2 only once a TOTP factor has
   been verified (mfaRoute). Every admin_* function asks that first and refuses anybody else in the database's words;
   every look and action is written to db.adminAudit as admin_audit holds it. db.noAdmin plays a project whose SQL has
   not been re-run: every admin_* function answers PGRST202. */
const claimsOf = (hdr) => { try { return JSON.parse(Buffer.from((hdr["authorization"] || "").replace(/^Bearer\s+/i, "").split(".")[1], "base64url")); } catch { return {}; } };
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const b32encode = (buf) => { let bits = 0, value = 0, out = ""; for (const byte of buf) { value = ((value << 8) | byte) & 0xffff; bits += 8; while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; } } if (bits > 0) out += B32[(value << (5 - bits)) & 31]; return out; };
const b32decode = (s) => { const clean = String(s || "").toUpperCase().replace(/[^A-Z2-7]/g, ""); let bits = 0, value = 0; const out = []; for (const ch of clean) { value = ((value << 5) | B32.indexOf(ch)) & 0xffff; bits += 5; if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; } } return Buffer.from(out); };
/* the six digits an authenticator shows for a secret at a moment (RFC 6238: SHA-1, 30 seconds) */
function mfaCode(secret, at = Date.now()) {
  const counter = Math.floor(at / 1000 / 30);
  const buf = Buffer.alloc(8); buf.writeUInt32BE(Math.floor(counter / 2 ** 32), 0); buf.writeUInt32BE(counter >>> 0, 4);
  const h = require("crypto").createHmac("sha1", b32decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 127) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 1e6).padStart(6, "0");
}
/* POST /factors (enroll), POST /factors/:id/challenge, POST /factors/:id/verify, DELETE /factors/:id */
async function mfaRoute(route, db, { p, method, body, claims, json }) {
  const u = Object.values(db.users).find((x) => x.id === claims.sub);
  if (!u) return json(401, { code: 401, error_code: "bad_jwt", msg: "invalid JWT" });
  const at = Date.now();
  const verified = u.factors.filter((f) => f.status === "verified");
  db.mfa = db.mfa || []; db.mfa.push({ method, p, body, aal: claims.aal });
  if (p === "/auth/v1/factors" && method === "POST") {
    if ((body || {}).factor_type !== "totp") return json(422, { code: 422, error_code: "validation_failed", msg: "Factor type not supported" });
    if (verified.length && claims.aal !== "aal2") return json(422, { code: 422, error_code: "insufficient_aal", msg: "AAL2 required to enroll a new factor" });
    const name = String((body || {}).friendly_name || "");
    if (u.factors.some((f) => f.friendly_name === name)) return json(422, { code: 422, error_code: "mfa_factor_name_conflict", msg: `A factor with the friendly name "${name}" for this user already exists` });
    const secret = b32encode(require("crypto").randomBytes(20));
    const issuer = String((body || {}).issuer || "mock.supabase.co");
    const f = { id: uuid("fa500000"), friendly_name: name, factor_type: "totp", status: "unverified", created_at: new Date(at).toISOString(), updated_at: new Date(at).toISOString(), secret };
    u.factors.push(f);
    const uri = `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(u.email)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}`;
    let qr = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 10 10"><rect width="10" height="10" fill="#fff"/></svg>`;
    try { qr = await require(path.join(ROOT, "node_modules", "qrcode")).toString(uri, { type: "svg", margin: 1 }); } catch (e) { /* the plain square */ }
    return json(200, { id: f.id, type: "totp", friendly_name: name, totp: { qr_code: qr, secret, uri } });
  }
  const m = /^\/auth\/v1\/factors\/([^/]+)(?:\/(challenge|verify))?$/.exec(p);
  const f = m && u.factors.find((x) => x.id === m[1]);
  if (!f) return json(404, { code: 404, error_code: "mfa_factor_not_found", msg: "Factor not found" });
  if (m[2] === "challenge" && method === "POST") {
    const c = { id: uuid("c4a10000"), factor_id: f.id, expires_at: Math.floor(at / 1000) + 300, used: false };
    db.mfaChallenges = db.mfaChallenges || []; db.mfaChallenges.push(c);
    return json(200, { id: c.id, type: "totp", expires_at: c.expires_at });
  }
  if (m[2] === "verify" && method === "POST") {
    const c = (db.mfaChallenges || []).find((x) => x.id === (body || {}).challenge_id && x.factor_id === f.id);
    if (!c || c.used || c.expires_at < Math.floor(at / 1000)) return json(422, { code: 422, error_code: "mfa_challenge_expired", msg: "MFA challenge has expired, verify against another challenge or create a new challenge." });
    const code = String((body || {}).code || "");
    const good = [-1, 0, 1].some((k) => mfaCode(f.secret, at + k * 30000) === code);
    if (!good) return json(422, { code: 422, error_code: "mfa_verification_failed", msg: "Invalid TOTP code entered" });
    c.used = true; f.status = "verified"; f.updated_at = new Date(at).toISOString();
    return json(200, session(u, db, { aal: "aal2" }));
  }
  if (!m[2] && method === "DELETE") {
    if (f.status === "verified" && claims.aal !== "aal2") return json(422, { code: 422, error_code: "insufficient_aal", msg: "AAL2 required to unenroll verified factor" });
    u.factors = u.factors.filter((x) => x !== f);
    return json(200, { id: f.id });
  }
  return json(405, { code: 405, msg: "Method not allowed" });
}
/* the panel's four words for a person, as admin_kind() */
const adminKind = (db, p) => (p.role === "coach" ? "coach" : juniorRow(p, db.now()) ? "junior" : p.account_type === "parent" ? "parent" : "player");
const userOf = (db, id) => Object.values(db.users).find((x) => x.id === id) || null;
const seenOf = (u) => { const xs = [u && u.last_sign_in_at, u && u.seen_at].filter(Boolean).map((x) => Date.parse(x)); return xs.length ? new Date(Math.max(...xs)).toISOString() : null; };
const isAdminAccount = (db, id) => (db.admins || []).includes(id);
const labelOf = (db, id) => { const u = userOf(db, id), p = db.profiles[id]; return [p && p.name, u && u.email].filter(Boolean).join(" · ") || null; };
/* Ireland's Monday on or before a moment, as a day */
const irishMonday = (at) => { const d = irishDay(at); const t = new Date(`${d}T12:00:00Z`); const back = (t.getUTCDay() + 6) % 7; return shiftDay(d, -back); };
const LOOKS = ["admin.open", "dashboard.view", "people.search", "person.view", "codes.view", "feedback.view", "health.view"];
function adminLog(db, actor, action, { target = null, reason = null, details = {}, label = null, once = null, within = 10 } = {}) {
  db.adminAudit = db.adminAudit || [];
  const t = Date.now();
  if (once && db.adminAudit.some((a) => a.actor === actor && a.action === action && a.details.once === once && t - Date.parse(a.at) < within * 60000)) return null;
  const row = { id: uuid("ad100000"), at: new Date(t).toISOString(), actor, actor_email: (userOf(db, actor) || {}).email || null, action, target,
    target_label: label || (target ? labelOf(db, target) : null), reason: reason ? String(reason).trim().slice(0, 500) : null, details: { ...details, ...(once ? { once } : {}) } };
  db.adminAudit.push(row); return row;
}
function adminRpc(db, fn, args, claims, { json, human }) {
  if (db.noAdmin) return json(404, { code: "PGRST202", message: `Could not find the function public.${fn} in the schema cache` });
  const meId = claims.sub || null;
  if (!meId) return json(401, { code: "42501", message: "permission denied for function " + fn });
  db.adminCalls = db.adminCalls || []; db.adminCalls.push({ fn, args, by: meId, aal: claims.aal || null });
  const listed = isAdminAccount(db, meId), aal = claims.aal || "aal1";
  if (fn === "admin_whoami") {
    if (listed && aal === "aal2") adminLog(db, meId, "admin.open", { once: `session:${claims.session_id || ""}`, within: 30 * 24 * 60 });
    return json(200, { listed, admin: listed && aal === "aal2", aal, email: (userOf(db, meId) || {}).email || null });
  }
  if (!(listed && aal === "aal2")) return human("Only the admin account can do that.");
  const reasonOf = (r) => { const v = String(r || "").trim().slice(0, 500); return v || null; };
  const target = (id) => { if (!id || !userOf(db, id)) return "That account isn't there any more."; if (isAdminAccount(db, id)) return "That is an admin account. Admin accounts are looked after in the SQL editor."; return null; };
  const WHY = "Say why, in a few words. It is kept in the audit log.";
  const people = () => Object.values(db.profiles).filter((p) => !isAdminAccount(db, p.id));
  const now = db.now();
  if (fn === "admin_dashboard") {
    adminLog(db, meId, "dashboard.view", { once: "dashboard" });
    const ps = people(), week0 = irishMonday(now), weeks = Array.from({ length: 12 }, (_, i) => shiftDay(week0, (i - 11) * 7));
    const inWeek = (iso, wk) => { if (!iso) return false; const d = irishDay(Date.parse(iso)); return d >= wk && d < shiftDay(wk, 7); };
    const count = (xs, kind) => xs.filter((p) => adminKind(db, p) === kind).length;
    const seen = ps.map((p) => seenOf(userOf(db, p.id))).filter(Boolean).map((x) => Date.parse(x));
    const sports = {}; ps.forEach((p) => { const s = sports[p.sport] = sports[p.sport] || { sport: p.sport, total: 0, coach: 0, player: 0, parent: 0, junior: 0 }; s.total += 1; s[adminKind(db, p)] += 1; });
    const storage = Object.entries(db.files).map(([bucket, files]) => ({ bucket, files: Object.keys(files).length, bytes: Object.values(files).reduce((n, f) => n + (Number((f || {}).size) || 0), 0) }))
      .filter((b) => b.files > 0).sort((a, b) => b.bytes - a.bytes || a.bucket.localeCompare(b.bucket));
    const ids = new Set(ps.map((p) => p.id));
    const subs = db.pushSubs.filter((x) => ids.has(x.user_id));
    const live = (c) => !c.used_at && !c.revoked_at && !(c.expires_at && Date.parse(c.expires_at) <= now);
    return json(200, {
      generated_at: nowIso(db), weeks,
      people: { total: ps.length, coach: count(ps, "coach"), player: count(ps, "player"), parent: count(ps, "parent"), junior: count(ps, "junior"),
        new_7: ps.filter((p) => now - Date.parse(p.created_at) < 7 * 864e5).length, new_30: ps.filter((p) => now - Date.parse(p.created_at) < 30 * 864e5).length },
      active: { d1: seen.filter((t) => now - t < 864e5).length, d7: seen.filter((t) => now - t < 7 * 864e5).length, d30: seen.filter((t) => now - t < 30 * 864e5).length },
      signups: weeks.map((wk) => { const xs = ps.filter((p) => inWeek(p.created_at, wk)); return { week: wk, coach: count(xs, "coach"), player: count(xs, "player"), parent: count(xs, "parent"), junior: count(xs, "junior") }; }),
      activity: weeks.map((wk) => ({ week: wk, lessons: db.lessons.filter((l) => !l.sent_by && inWeek(l.created_at, wk)).length,
        bookings: db.bookings.filter((b) => inWeek(b.created_at, wk)).length, messages: db.messages.filter((m) => inWeek(m.created_at, wk)).length })),
      sports: Object.values(sports).sort((a, b) => b.total - a.total || a.sport.localeCompare(b.sport)),
      totals: { lessons: db.lessons.filter((l) => !l.sent_by).length, clips: db.lessons.filter((l) => l.sent_by && l.kind !== "practice").length,
        practices: db.lessons.filter((l) => l.kind === "practice").length, bookings: db.bookings.length, messages: db.messages.length, files: db.media.length, families: Object.keys(db.families).length },
      storage: db.noStorageSizes ? null : storage,
      push: { devices: subs.length, people: new Set(subs.map((x) => x.user_id)).size, app: subs.filter((x) => /^(apns|fcm):/.test(x.endpoint)).length },
      codes: { unused: db.accessCodes.filter(live).length, used: db.accessCodes.filter((c) => c.used_at).length, open: db.coachSignup === "open" },
      feedback: { total: db.feedback.length, new_7: db.feedback.filter((f) => now - Date.parse(f.created_at) < 7 * 864e5).length },
      banned: ps.filter((p) => { const u = userOf(db, p.id); return u && u.banned_until && Date.parse(u.banned_until) > now; }).length,
      unconfirmed: ps.filter((p) => { const u = userOf(db, p.id); return u && !u.email_confirmed_at; }).length,
    });
  }
  if (fn === "admin_people") {
    const q = String(args.p_query || "").trim().toLowerCase() || null;
    let k = String(args.p_kind || "").trim().toLowerCase() || null; if (k && !["coach", "player", "parent", "junior"].includes(k)) k = null;
    let st = String(args.p_state || "").trim().toLowerCase() || null; if (st && !["banned", "unconfirmed"].includes(st)) st = null;
    const lim = Math.min(Math.max(Number(args.p_limit) || 50, 1), 200), off = Math.max(Number(args.p_offset) || 0, 0);
    const hit = people().map((p) => ({ p, u: userOf(db, p.id) })).filter(({ p, u }) => (!k || adminKind(db, p) === k)
      && (!st || (st === "banned" ? !!(u && u.banned_until && Date.parse(u.banned_until) > now) : !(u && u.email_confirmed_at)))
      && (!q || String(p.name).toLowerCase().includes(q) || String((u || {}).email || "").toLowerCase().includes(q)));
    hit.sort((a, b) => (q ? 0 : String(b.p.created_at).localeCompare(String(a.p.created_at))) || String(a.p.name).toLowerCase().localeCompare(String(b.p.name).toLowerCase()) || String(a.p.id).localeCompare(String(b.p.id)));
    if (off === 0) adminLog(db, meId, "people.search", { details: { query: q, kind: k, state: st, found: hit.length }, once: `people:${q || ""}|${k || ""}|${st || ""}` });
    return json(200, { total: hit.length, rows: hit.slice(off, off + lim).map(({ p, u }) => ({ id: p.id, name: p.name, email: (u || {}).email || null, kind: adminKind(db, p), sport: p.sport,
      created_at: p.created_at, seen_at: seenOf(u), confirmed: !!(u && u.email_confirmed_at), banned: !!(u && u.banned_until && Date.parse(u.banned_until) > now), avatar_path: p.avatar_path || null })) });
  }
  if (fn === "admin_person") {
    const id = args.p_user;
    if (!id) return human("Choose somebody first.");
    if (isAdminAccount(db, id)) return human("That is an admin account. Admin accounts are looked after in the SQL editor.");
    const p = db.profiles[id]; if (!p) return human("That account isn't there any more.");
    const u = userOf(db, id) || {};
    adminLog(db, meId, "person.view", { target: id, once: `person:${id}`, within: 5 });
    const nm = (x) => ({ id: x.id, name: x.name, kind: adminKind(db, x) });
    const today = irishDay(now);
    const mine = (l) => l.coach_id === id || l.player_id === id;
    const taken = (l) => !l.sent_by && (l.player_id === id || db.attendees.some((a) => a.lesson_id === l.id && a.player_id === id));
    const fam = p.family_id ? db.families[p.family_id] : null;
    const reviews = db.reviews.filter((r) => r.coach_id === id);
    const maxOf = (xs) => (xs.length ? xs.slice().sort().pop() : null);
    return json(200, {
      id, name: p.name, email: u.email || null, kind: adminKind(db, p), account_type: p.account_type, sport: p.sport, club: p.club || null, phone: p.phone || null, bio: p.bio || null,
      avatar_path: p.avatar_path || null, age: p.date_of_birth ? yearsOld(p.date_of_birth, now) : null, created_at: p.created_at,
      confirmed_at: u.email_confirmed_at || null, signed_in_at: u.last_sign_in_at || null, seen_at: seenOf(u),
      banned_until: u.banned_until && Date.parse(u.banned_until) > now ? u.banned_until : null, pilot_owner: !!p.is_admin,
      extra_sports: ((db.prefs[id] || {}).extra_sports) || [],
      access_code: (() => { const c = db.accessCodes.find((x) => x.used_by === id); return c ? { code: c.code, label: c.label, used_at: c.used_at } : null; })(),
      coaches: coachIdsOf(db, id).map((c) => db.profiles[c]).filter(Boolean).map((c) => ({ id: c.id, name: c.name, sport: c.sport, first: c.id === p.coach_id }))
        .sort((a, b) => (b.first - a.first) || a.name.localeCompare(b.name)),
      players: Object.values(db.profiles).filter((x) => x.id !== id && isCoachOf(db, x.id, id)).map(nm).sort((a, b) => a.name.localeCompare(b.name)),
      former_players: db.formerLinks.filter((f) => f.coach_id === id).length,
      family: fam ? { name: familyNameOf(db, fam.id), members: Object.values(db.profiles).filter((x) => x.family_id === fam.id && x.id !== id).map(nm).sort((a, b) => a.name.localeCompare(b.name)) } : null,
      counts: {
        lessons_taught: db.lessons.filter((l) => l.coach_id === id && !l.sent_by).length, lessons_taken: db.lessons.filter(taken).length,
        clips_sent: db.lessons.filter((l) => l.sent_by === id && l.kind !== "practice").length, practices: db.lessons.filter((l) => l.sent_by === id && l.kind === "practice").length,
        files: db.media.filter((m) => db.lessons.some((l) => l.id === m.lesson_id && (l.coach_id === id || l.sent_by === id))).length,
        bookings: db.bookings.filter((b) => b.coach_id === id || b.player_id === id).length,
        bookings_ahead: db.bookings.filter((b) => (b.coach_id === id || b.player_id === id) && ["requested", "confirmed"].includes(b.status) && b.booking_date >= today).length,
        messages_sent: db.messages.filter((m) => m.sender_id === id).length,
        threads: new Set(db.messages.filter((m) => m.coach_id === id || m.player_id === id).map((m) => `${m.coach_id}|${m.player_id}`)).size,
        drills_set: db.drills.filter((d) => d.coach_id === id).length, drills: db.drills.filter((d) => d.player_id === id).length, drills_done: db.drills.filter((d) => d.player_id === id && d.done).length,
        tips_given: db.tips.filter((t) => t.coach_id === id).length, tips: db.tips.filter((t) => t.player_id === id).length,
        reviews_written: db.reviews.filter((r) => r.player_id === id).length, reviews: reviews.length,
        rating: reviews.length ? Math.round((reviews.reduce((n, r) => n + r.rating, 0) / reviews.length) * 10) / 10 : null,
        imports: (db.imports || []).filter((b) => b.imported_by === id && b.status !== "removed").length, devices: db.pushSubs.filter((x) => x.user_id === id).length },
      last: { lesson: maxOf(db.lessons.filter(mine).map((l) => l.lesson_date)), message: maxOf(db.messages.filter((m) => m.sender_id === id).map((m) => m.created_at)),
        booking: maxOf(db.bookings.filter((b) => b.coach_id === id || b.player_id === id).map((b) => b.created_at)) },
      history: (db.adminAudit || []).filter((a) => a.target === id && /^account\./.test(a.action)).sort((a, b) => b.at.localeCompare(a.at)).slice(0, 10).map((a) => ({ at: a.at, action: a.action, reason: a.reason })),
    });
  }
  if (["admin_ban", "admin_unban", "admin_delete_account", "admin_export_account", "admin_export_check"].includes(fn)) {
    const why = reasonOf(args.p_reason); if (!why) return human(WHY);
    const bad = target(args.p_user); if (bad) return human(bad);
    const id = args.p_user, u = userOf(db, id);
    if (fn === "admin_ban") {
      const until = new Date(now + 100 * 365.25 * 864e5).toISOString(), sessions = u.sessions || 1, devices = db.pushSubs.filter((x) => x.user_id === id).length;
      u.banned_until = until; u.sessions = 0; db.pushSubs = db.pushSubs.filter((x) => x.user_id !== id);
      adminLog(db, meId, "account.ban", { target: id, reason: why, details: { sessions, tokens: sessions, devices, signed_out: "removed" } });
      return json(200, { banned_until: until, sessions, devices });
    }
    if (fn === "admin_unban") { u.banned_until = null; adminLog(db, meId, "account.unban", { target: id, reason: why }); return json(200, { banned_until: null }); }
    if (fn === "admin_delete_account") {
      const p = db.profiles[id] || {};
      const kind = p.id ? adminKind(db, p) : null;
      deleteAccountIn(db, id);
      (db.adminAudit || []).forEach((a) => { if (a.target === id) a.target_label = null; });
      adminLog(db, meId, "account.delete", { target: id, reason: why, details: { kind, sport: p.sport || null, joined: p.created_at || null }, label: (p.name || "").trim() || "An account" });
      return json(200, { deleted: true, name: p.name || null });
    }
    adminLog(db, meId, "account.export", { target: id, reason: why });
    if (fn === "admin_export_check") return json(200, { email: u.email, name: (db.profiles[id] || {}).name || null });
    return json(200, { ...exportOf(db, id), email: u.email });
  }
  const listCodes = () => db.accessCodes.slice().sort((a, b) => (a.created_at < b.created_at ? 1 : a.created_at > b.created_at ? -1 : a.code < b.code ? -1 : 1)).map((c) => { const p = c.used_by ? db.profiles[c.used_by] : null;
    return { code: c.code, label: c.label, state: accessState(db, c, "unused"), created_at: c.created_at, expires_at: c.expires_at, revoked_at: c.revoked_at, used_at: c.used_at, used_by: c.used_by,
             used_name: p ? p.name : null, used_sport: p ? p.sport : null, used_club: p ? p.club : null }; });
  if (fn === "admin_access_codes") { adminLog(db, meId, "codes.view", { once: "codes" }); return json(200, { open: db.coachSignup === "open", codes: listCodes() }); }
  if (fn === "admin_issue_access_code") {
    if (args.p_days != null && (args.p_days < 1 || args.p_days > 365)) return human("A code lasts between a day and a year.");
    let fresh = code6(); while (db.accessCodes.some((x) => x.code === fresh)) fresh = code6();
    const c = addAccessCode(db, { code: fresh, label: String(args.p_label || "").trim().slice(0, 120) || null, createdBy: db.profiles[meId] ? meId : null, days: args.p_days || null });
    adminLog(db, meId, "code.create", { details: { code: c.code, label: c.label, days: args.p_days || null } });
    return json(200, { code: c.code, label: c.label, expires_at: c.expires_at });
  }
  if (fn === "admin_revoke_access_code") {
    const c = db.accessCodes.find((x) => x.code === codeOf(args.p_code));
    if (!c) return human("There is no code like that.");
    if (c.used_at) return human("That code has already been used.");
    c.revoked_at = c.revoked_at || nowIso(db);
    adminLog(db, meId, "code.revoke", { details: { code: c.code } });
    return json(204, undefined);
  }
  if (fn === "admin_set_coach_signup") { db.coachSignup = args.p_open ? "open" : "code"; adminLog(db, meId, args.p_open ? "signup.open" : "signup.code"); return json(200, !!args.p_open); }
  if (fn === "admin_feedback") {
    adminLog(db, meId, "feedback.view", { once: "feedback" });
    const lim = Math.min(Math.max(Number(args.p_limit) || 50, 1), 200), off = Math.max(Number(args.p_offset) || 0, 0);
    const rows = db.feedback.slice().sort((a, b) => String(b.created_at).localeCompare(String(a.created_at)) || String(a.id).localeCompare(String(b.id)));
    return json(200, { total: rows.length, rows: rows.slice(off, off + lim).map((f) => ({ id: f.id, body: f.body, created_at: f.created_at })) });
  }
  if (fn === "admin_audit_log") {
    const lim = Math.min(Math.max(Number(args.p_limit) || 50, 1), 200), off = Math.max(Number(args.p_offset) || 0, 0);
    const shown = (db.adminAudit || []).filter((a) => args.p_looks || !LOOKS.includes(a.action)).slice().sort((a, b) => b.at.localeCompare(a.at) || String(a.id).localeCompare(String(b.id)));
    return json(200, { total: shown.length, rows: shown.slice(off, off + lim).map((a) => { const { once, ...details } = a.details || {}; void once; return { id: a.id, at: a.at, action: a.action, actor_email: a.actor_email, target: a.target, target_label: a.target_label, reason: a.reason, details }; }) });
  }
  if (fn === "admin_health") {
    adminLog(db, meId, "health.view", { once: "health" });
    const d = ymd(new Date(now));
    return json(200, {
      now: nowIso(db), postgres: "17.6", cron: db.cronJobs || null, cron_state: db.cronJobs ? "on" : "off",
      extensions: { pg_cron: !!db.cronJobs, pg_net: !!db.pushSends },
      push: { configured: !!db.pushConfigured, trigger: !!db.pushConfigured, devices: db.pushSubs.length, sends_day: db.pushSends || null,
              notices_day: db.notifications.filter((n) => now - Date.parse(n.created_at) < 864e5).length },
      imports: { used_today: db.importTotal[d] || 0, cap_today: 10000, people_today: Object.keys(db.importUsage).filter((k) => k.endsWith(`|${d}`)).length,
                 filling: (db.imports || []).filter((b) => b.status === "adding").length, done: (db.imports || []).filter((b) => b.status === "done").length },
      signup: { open: db.coachSignup === "open" },
    });
  }
  return json(404, { code: "PGRST202", message: `Could not find the function public.${fn}` });
}
/* THE PANEL'S WORLD: invented people for the admin suite and its screenshots — nobody real, no real club (CLAUDE.md).
   The admin account (its own address, a stub profile the sign-up trigger would have made, named in db.admins), the
   founder's own coach account (profiles.is_admin: the app's Pilot codes), coaches in five sports with their players,
   two families with juniors, lessons with notes and threads with words the panel must never show, bookings, devices,
   the website's feedback, codes, files, and sign-ins spread over twelve weeks. Returns the ids and the words. */
function seedAdminWorld(db, { password = "panel-pass-2026" } = {}) {
  const now = db.now(), day = 864e5;
  const ago = (d, h = 0) => new Date(now - d * day - h * 3600e3).toISOString();
  const dayAgo = (d) => ymd(new Date(now - d * day));
  db.admins = db.admins || [];
  const ids = {};
  const person = (key, { email, name, role = "player", type = null, sport = "golf", joined, seen = null, signedIn = null, confirmed = true, coach = null, family = null, dob = null, club = null, phone = null, admin = false, inviteCode = null }) => {
    const id = `a5000000-0000-4000-8000-${String(Object.keys(ids).length + 1).padStart(12, "0")}`; ids[key] = id;
    addUser(db, { id, email, password, createdAt: ago(joined), confirmedAt: confirmed ? ago(joined) : null, lastSignInAt: signedIn == null ? ago(joined) : ago(signedIn, 1), seenAt: seen == null ? null : ago(seen, 2) });
    addProfile(db, { id, role, name, sport, type, coachId: coach ? ids[coach] : null, familyId: family, dob, club, phone, createdAt: ago(joined), admin, inviteCode });
    return id;
  };
  /* the admin account: a stub profile like any sign-up's; never in a list or a count */
  person("admin", { email: "panel.admin@nosca.example", name: "panel.admin", joined: 3, signedIn: 0 });
  db.admins.push(ids.admin);
  /* the coaches, in five sports */
  person("owner", { email: "pilot.owner@nosca.example", name: "Ciarán Ashdown", role: "coach", sport: "tennis", joined: 76, seen: 0, club: "Heronsford LTC", admin: true, inviteCode: "QWN7X2" });
  person("bree", { email: "bree.calder@nosca.example", name: "Bree Calder", role: "coach", sport: "golf", joined: 61, seen: 1, club: "Heronsford GC", phone: "+353 20 910 2214" });
  person("tom", { email: "tomas.vale@nosca.example", name: "Tomás Vale", role: "coach", sport: "rowing", joined: 44, seen: 2, club: "Corrabeg RC" });
  person("isla", { email: "isla.marr@nosca.example", name: "Isla Marr", role: "coach", sport: "equestrian", joined: 30, seen: 12, club: "Brannagh Riding School" });
  person("dev", { email: "devin.okoro@nosca.example", name: "Devin Okoro", role: "coach", sport: "squash", joined: 9, seen: 3 });
  person("pia", { email: "pia.lund@nosca.example", name: "Pia Lund", role: "coach", sport: "padel", joined: 2, signedIn: 2, confirmed: false });
  /* the players: adults with a coach, a coach who is new, one who never confirmed */
  person("wren", { email: "wren.holloway@nosca.example", name: "Wren Holloway", type: "adult", sport: "golf", joined: 58, seen: 0, coach: "bree", dob: "1993-03-03", phone: "+353 20 914 4410" });
  person("ash", { email: "ash.penrose@nosca.example", name: "Ashling Penrose", type: "adult", sport: "golf", joined: 40, seen: 4, coach: "bree", dob: "1988-07-21" });
  person("rory", { email: "rory.dunmore@nosca.example", name: "Rory Dunmore", type: "adult", sport: "tennis", joined: 35, seen: 1, coach: "owner", dob: "1990-11-02" });
  person("mags", { email: "mags.tierney@nosca.example", name: "Mags Tierney", type: "adult", sport: "rowing", joined: 20, seen: 6, coach: "tom", dob: "1996-01-15" });
  person("finn", { email: "finn.arden@nosca.example", name: "Finn Arden", type: "adult", sport: "squash", joined: 6, seen: 20, coach: "dev", dob: "1999-05-05" });
  person("lee", { email: "lee.harte@nosca.example", name: "Lee Harte", type: "adult", sport: "padel", joined: 1, signedIn: 1, confirmed: false });
  /* the Fernsides: a parent, her two juniors with Bree and with Isla */
  const fern = addFamily(db, { name: "The Fernsides" });
  person("orla", { email: "orla.fernside@nosca.example", name: "Orla Fernside", type: "parent", sport: "golf", joined: 52, seen: 0, family: fern.id, dob: "1982-04-12" });
  fern.created_by = ids.orla;
  person("saoirse", { email: "saoirse.fernside@nosca.example", name: "Saoirse Fernside", type: "junior", sport: "golf", joined: 51, seen: 5, coach: "bree", family: fern.id, dob: "2012-09-09" });
  person("eabha", { email: "eabha.fernside@nosca.example", name: "Éabha Fernside", type: "junior", sport: "equestrian", joined: 27, seen: 8, coach: "isla", family: fern.id, dob: "2014-02-02" });
  /* the Quaynes: a parent and a junior rower */
  const quay = addFamily(db, { name: null });
  person("dara", { email: "dara.quayne@nosca.example", name: "Dara Quayne", type: "parent", sport: "rowing", joined: 18, seen: 2, family: quay.id, dob: "1979-08-30" });
  quay.created_by = ids.dara;
  person("kit", { email: "kit.quayne@nosca.example", name: "Kit Quayne", type: "junior", sport: "rowing", joined: 17, seen: 3, coach: "tom", family: quay.id, dob: "2011-06-18" });
  /* what they have done: lessons with notes, threads with words, bookings, drills, a tip, a review, a clip sent */
  const L = (coach, player, d, focus, notes) => addLesson(db, { coachId: ids[coach], playerId: ids[player], date: dayAgo(d), focus, notes, createdAt: ago(d, 1) });
  [[50, "Short game"], [43, "Putting"], [36, "Full swing"], [22, "Bunker play"], [15, "Chipping"], [8, "Full swing"], [1, "Putting"]].forEach(([d, f]) => L("bree", "wren", d, f, "Weight forward through the strike"));
  [[33, "Driving"], [19, "Full swing"], [5, "Pitching"]].forEach(([d, f]) => L("bree", "ash", d, f, "Grip pressure lighter"));
  [[29, "Serve"], [14, "Volleys"], [2, "Return of serve"]].forEach(([d, f]) => L("owner", "rory", d, f, "Toss higher and further in"));
  [[47, "Full swing"], [26, "Short game"], [12, "Putting"]].forEach(([d, f]) => L("bree", "saoirse", d, f, "Lovely tempo today"));
  [[24, "Flatwork"], [10, "Jumping"]].forEach(([d, f]) => L("isla", "eabha", d, f, "Heels down over the fences"));
  [[16, "Technique"], [9, "Ergo"], [3, "Starts"]].forEach(([d, f]) => L("tom", "kit", d, f, "Catch timing sharper"));
  [[18, "Technique"], [4, "Steady state"]].forEach(([d, f]) => L("tom", "mags", d, f, "Long and relaxed"));
  L("dev", "finn", 5, "Length", "Straighter drives down the wall");
  addLesson(db, { coachId: ids.bree, playerId: ids.wren, sentBy: ids.wren, date: dayAgo(3), focus: "Putting", notes: "Is my stroke too long?", createdAt: ago(3, 2) });
  const T = (coach, player, sender, d, body) => addMessage(db, { coachId: ids[coach], playerId: ids[player], senderId: ids[sender], body, createdAt: ago(d, 3) });
  T("bree", "wren", "bree", 9, "Bring the long irons on Thursday"); T("bree", "wren", "wren", 9, "Will do, see you then");
  T("bree", "wren", "bree", 2, "Lovely work this week"); T("owner", "rory", "rory", 6, "Can we move Friday to the morning?");
  T("owner", "rory", "owner", 6, "Yes, nine works"); T("tom", "kit", "dara", 4, "Kit has a cold, can we skip Saturday?");
  T("isla", "eabha", "isla", 11, "Bring the grey pony's boots"); T("bree", "saoirse", "orla", 21, "Saoirse loved it");
  const B = (coach, player, d, time, ahead = false) => { const b = addBooking(db, { coachId: ids[coach], playerId: ids[player], date: ahead ? ymd(new Date(now + d * day)) : dayAgo(d), time }); b.created_at = ago(ahead ? 1 : d + 3, 2); return b; };
  B("bree", "wren", 4, "10:00 am", true); B("bree", "ash", 6, "2:00 pm", true); B("owner", "rory", 2, "9:00 am", true); B("tom", "kit", 3, "4:00 pm", true);
  [40, 33, 26, 19, 12, 5].forEach((d) => B("bree", "wren", d, "10:00 am")); [30, 16, 9].forEach((d) => B("owner", "rory", d, "6:00 pm"));
  addDrill(db, { coachId: ids.bree, playerId: ids.wren, title: "Gate drill", done: true }); addDrill(db, { coachId: ids.bree, playerId: ids.wren, title: "Clock putting" });
  db.tips.push({ id: uuid("71900000"), coach_id: ids.bree, player_id: ids.wren, title: "Tempo over speed", body: "Count three back, one through", created_at: ago(8) });
  db.reviews.push({ id: uuid("7e400000"), coach_id: ids.bree, player_id: ids.wren, rating: 5, comment: "Patient and clear", created_at: ago(20) });
  db.reviews.push({ id: uuid("7e400000"), coach_id: ids.bree, player_id: ids.ash, rating: 4, comment: "Great drills", created_at: ago(10) });
  /* devices that take a push */
  [["wren", "https://push.example/wren"], ["bree", "https://push.example/bree"], ["owner", "apns:ab12cd34"], ["orla", "https://push.example/orla"], ["tom", "fcm:ef56gh78"]]
    .forEach(([k, endpoint]) => db.pushSubs.push({ id: uuid("9b000000"), user_id: ids[k], endpoint, p256dh: "k", auth: "a", ua: "Safari", created_at: ago(5) }));
  Object.values(db.users).forEach((u) => { u.sessions = u.sessions || 1; });
  /* the website's feedback box */
  [["The diary is so easy to read", 12], ["Could the feed play a little slower on a phone?", 4], ["Lovely app. When does it open to every coach?", 1]]
    .forEach(([body, d]) => db.feedback.push({ id: uuid("fb000000"), body, created_at: ago(d, 5), who: null }));
  /* the codes: each coach's own spent, and two out */
  ["bree", "tom", "isla", "dev", "pia"].forEach((k, i) => addAccessCode(db, { code: ["BRCA22", "TVRW33", "IMEQ44", "DOSQ55", "PLPD66"][i], label: `${db.profiles[ids[k]].name} · ${db.profiles[ids[k]].sport[0].toUpperCase()}${db.profiles[ids[k]].sport.slice(1)}`, createdBy: ids.owner,
    createdAt: ago(db.profiles[ids[k]] ? Math.ceil((now - Date.parse(db.profiles[ids[k]].created_at)) / day) + 1 : 10), usedBy: ids[k], usedAt: db.profiles[ids[k]].created_at }));
  addAccessCode(db, { code: "HX4M7Q", label: "Rowan Teague · Golf · Heronsford", createdBy: ids.owner, createdAt: ago(2), days: 30 });
  addAccessCode(db, { code: "KP2VNW", label: "Nell Corrigan · Tennis", createdBy: ids.owner, createdAt: ago(8), revokedAt: ago(5) });
  /* files: lessons' clips and photos, and a few pictures */
  db.lessons.filter((l) => l.coach_id === ids.bree).slice(0, 6).forEach((l, i) => { const m = addMedia(db, { lessonId: l.id, kind: "video", path: `${ids.bree}/${l.id}/${i}-clip.mp4` }); db.files.media[m.storage_path].size = 18e6 + i * 3.1e6; });
  db.lessons.filter((l) => l.coach_id === ids.tom).slice(0, 3).forEach((l, i) => { const m = addMedia(db, { lessonId: l.id, kind: "photo", path: `${ids.tom}/${l.id}/${i}-photo.jpg` }); db.files.media[m.storage_path].size = 2.4e6; });
  ["bree", "owner", "wren"].forEach((k) => { db.files.avatars[`${ids[k]}/avatar-1.jpg`] = { size: 180e3, type: "image/jpeg", created_at: ago(20) }; });
  /* the import's use today, and the reminders' jobs as pg_cron keeps them */
  db.importTotal[ymd(new Date(now))] = 124; db.importUsage[`${ids.bree}|${ymd(new Date(now))}`] = 124;
  const run = (h, status = "succeeded", message = "1 row") => ({ status, started: new Date(now - h * 3600e3).toISOString(), ended: new Date(now - h * 3600e3 + 900).toISOString(), message });
  db.cronJobs = [
    { name: "nosca-age-steps", schedule: "0 * * * *", active: true, last: run(0.4), failed_day: 0 },
    { name: "nosca-drill-reminders", schedule: "0 * * * *", active: true, last: run(0.4), failed_day: 0 },
    { name: "nosca-lesson-reminders", schedule: "0 * * * *", active: true, last: run(0.4), failed_day: 0 },
  ];
  db.pushConfigured = true;
  db.pushSends = { total: 42, ok: 41, failed: 1 };
  return { ids, password, words: ["Bring the long irons", "Weight forward through the strike", "Will do, see you then", "Is my stroke too long", "Tempo over speed", "Patient and clear", "Grip pressure lighter"] };
}

/* ---------------------------------------------------------------- page helpers */
const norm = (s) => String(s || "").replace(/\s+/g, " ").trim();
const rootText = async (page) => norm(await page.evaluate(() => (document.getElementById("root") || {}).innerText || ""));
const rootEmpty = (page) => page.evaluate(() => !document.getElementById("root") || document.getElementById("root").innerHTML.length === 0);
/* the branded opening holds 5.4 s; then the first-run walkthrough and the
   catch-up overlay may sit over the home screen */
const SPLASH_MS = 7200;
async function settle(page, { carryOn = true, wait = SPLASH_MS } = {}) {
  if (wait) await page.waitForTimeout(wait);
  const skip = page.getByText("Skip", { exact: true }); if (await skip.count()) { await skip.first().click().catch(() => {}); await page.waitForTimeout(500); }
  /* what landed while the app was closed: the catch-up's Done (the app's sheet since 28 November; it
     was the dark takeover's Dismiss), and any other Dismiss as before */
  if (carryOn) {
    const done = page.locator('[data-tour="catchup-done"]');
    if (await done.count()) { await done.first().click().catch(() => {}); await page.waitForTimeout(600); }
    else { const co = page.getByRole("button", { name: "Dismiss", exact: true }); if (await co.count()) { await co.first().click().catch(() => {}); await page.waitForTimeout(500); } }
  }
}
/* a stored session, so a script starts inside the app without the sign-in screens */
/* `key`: where the client keeps it — the app's "nosca.auth", the admin panel's "nosca.admin.auth" */
async function injectSession(page, sess, { seen = true, key = "nosca.auth" } = {}) {
  await page.addInitScript(([key, s, mark]) => { try { localStorage.setItem(key, JSON.stringify(s)); if (mark) localStorage.setItem("nosca.seen." + s.user.id, "1"); } catch { /* private mode */ } }, [key, sess, seen]);
}
/* the tab bar swallows a click that lands within 150 ms of its own
   pointerup, which is exactly what a synthetic tap does — so tabs are
   clicked as the DOM event */
/* THE HEADER IS THE FACE (12 December, the renovation). The star, the search and the bell moved from every root
   screen's header into the account sheet the face opens (Alerts · Search · Saved, its first row), and a coach's face
   opens that sheet too, where Settings is one more key. A suite that taps one of those where it is not on the screen
   takes the two taps a person takes: the face, then the sheet's own key (`viaSheet`). A Settings row asked for while
   the account sheet is open goes through the sheet's Settings first. Nothing is tapped that a person could not tap. */
const SHEET_KEYS = [
  [/aria-label="Alerts"\]|data-tour="alerts"\]/, '[data-tour="sheet-alerts"]'],
  [/aria-label="Search"\]|data-tour="search"\]/, '[data-tour="sheet-search"]'],
  [/aria-label="Saved"\]|data-tour="saved"\]/, '[data-tour="sheet-saved"]'],
];
const asButtons = (sel) => sel.split(",").map((x) => x.trim()).map((x) => (x.startsWith("[") ? `button${x}` : x)).join(", ");
const viaSheet = async (page, sel) => {
  const via = SHEET_KEYS.find(([re]) => re.test(sel));
  if (via) {
    if (await page.locator(asButtons(sel)).count()) return false;
    if (!(await page.locator(via[1]).count())) {
      if (!(await page.locator('[data-tour="profile-pill"]').count())) return false;
      await page.locator('[data-tour="profile-pill"]').first().dispatchEvent("click"); await page.waitForTimeout(800);
    }
    if (!(await page.locator(via[1]).count())) return false;
    await page.locator(via[1]).first().dispatchEvent("click");
    return true;
  }
  /* a Settings row, category or page asked for while the account sheet is open: its Settings key first */
  if (/data-category|data-holds|data-tour="settings-|data-settings-page/.test(sel) && !(await page.locator(sel).count()) && (await page.locator('[data-tour="sheet-settings"]').count())) {
    await page.locator('[data-tour="sheet-settings"]').first().dispatchEvent("click"); await page.waitForTimeout(800);
  }
  return false;
};
const tap = async (page, sel, wait = 700) => {
  if (await viaSheet(page, sel)) { await page.waitForTimeout(wait); return; }
  await page.locator(sel).first().dispatchEvent("click"); await page.waitForTimeout(wait);
};
const byText = (page, t) => page.locator("button", { hasText: t }).first();
const click = async (page, t, wait = 800) => { await byText(page, t).click(); await page.waitForTimeout(wait); };
const back = async (page, wait = 700) => { const b = page.locator('[aria-label="Back"]'); if (await b.count()) { await b.first().dispatchEvent("click"); await page.waitForTimeout(wait); } };
/* SETTINGS IS A FIRST PAGE OF CATEGORIES (28 November): a row lives on its
   category's page (General, Notifications, Coaching or Lessons, Storage,
   Privacy — Family & Privacy for a player — Help & About), and each
   category's row on the first page names the rows it holds (`data-holds`).
   The first row of all is the person, and it opens Account (the name, the
   photo, the email, the password, Sign out, Delete account): it names
   Account's rows the same way, and Account is a `data-settings-page` too. `toSetting` brings the row
   `tour` on screen — already there, or the page holding it opened, from
   Settings' first page — and says whether it is there now; `hasSetting`
   says whether Settings offers it at all, without moving. */
/* the account sheet's Settings key, where the face opened the sheet (12 December): Settings is one tap further */
const fromSheet = async (page, wait = 800) => {
  if (!(await page.locator("[data-settings-page], [data-category]").count()) && (await page.locator('[data-tour="sheet-settings"]').count())) {
    await page.locator('[data-tour="sheet-settings"]').first().dispatchEvent("click"); await page.waitForTimeout(wait);
  }
};
const hasSetting = async (page, tour) => { await fromSheet(page); return (await page.locator(`[data-tour="${tour}"]`).count()) > 0 || (await page.locator(`[data-holds~="${tour}"]`).count()) > 0; };
const toSetting = async (page, tour, wait = 800) => {
  const here = async () => (await page.locator(`[data-tour="${tour}"]`).count()) > 0;
  if (await here()) return true;
  await fromSheet(page, wait);
  if (await here()) return true;
  /* on another category's page: Back to the first page, which holds them all (and draws Notifications' own row) */
  if (!(await page.locator(`[data-holds~="${tour}"]`).count()) && (await page.locator("[data-settings-page]").count())) { await back(page); if (await here()) return true; }
  const cat = page.locator(`[data-holds~="${tour}"]`);
  if (!(await cat.count())) return false;
  await cat.first().dispatchEvent("click"); await page.waitForTimeout(wait);
  return (await page.locator(`[data-tour="${tour}"]`).count()) > 0;
};
const codeBoxes = (page) => page.locator('input[autocapitalize="characters"]');
/* six boxes; the first takes the whole code and the boxes share it out */
const fillCode = async (page, code, from = 0) => { await codeBoxes(page).nth(from).fill(code); await page.waitForTimeout(900); };
/* the bell's badge — never the transparent span that widens its hit area */
/* the count of unread notices: on the face's corner since 12 December (the bell moved into the account sheet) */
const bellCount = async (page) => { const b = page.locator('[data-tour="profile-pill"] [data-count]'); return (await b.count()) ? Number(norm(await b.first().innerText())) : 0; };
/* the account sheet, from the face; a key of it (Alerts, Search, Saved, Settings …) */
const openAccount = async (page, wait = 900) => { if (!(await page.locator('[data-tour="sheet-account"], [data-tour="sheet-quick"]').count())) { await page.locator('[data-tour="profile-pill"]').first().dispatchEvent("click"); await page.waitForTimeout(wait); } };
const fromAccount = async (page, tour, wait = 900) => { await openAccount(page); await page.locator(`[data-tour="${tour}"]`).first().dispatchEvent("click"); await page.waitForTimeout(wait); };
/* whether the account sheet carries a key (Saved, Search, Alerts …): the face opened, the key counted, the sheet closed
   again by its scrim, so the screen is left as it was */
const sheetHas = async (page, tour, wait = 900) => {
  const open = (await page.locator('[data-tour="sheet-account"], [data-tour="sheet-quick"]').count()) > 0;
  if (!open) await openAccount(page, wait);
  const n = await page.locator(`[data-sheet] [data-tour="${tour}"]`).count();
  if (!open) { await page.locator("[data-sheet-scrim]").first().click({ position: { x: 20, y: 20 }, timeout: 3000 }).catch(() => {}); await page.waitForTimeout(600); }
  return n > 0;
};
const toSettings = async (page, wait = 900) => { if (!(await page.locator("[data-settings-page], [data-category]").count())) await fromAccount(page, "sheet-settings", wait); };

/* A ROW OF WORDS CARRIES NO ICON (23 November). What a suite reads off a
   row of words — a Settings row, a door (All lessons, Progress), a row of
   the switcher: every glyph in it (a chevron, a tick; never a picture of
   what the words already say), how far the label starts from the row's
   own inset (`lead`: 0 when nothing stands before it), that inset, the
   row's height, its word's colour and its value's. `sel` is the row or a
   wrapper round it (a row that unfolds carries its tour on the wrapper);
   `nth` picks among several. */
const rowLead = (page, sel, nth = 0) => page.evaluate(([sel, nth]) => {
  const hit = [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().height > 0)[nth]; if (!hit) return null;
  const row = hit.matches("button, [data-row]") ? hit : (hit.querySelector("[data-row], button") || hit);
  const r = row.getBoundingClientRect(), cs = getComputedStyle(row);
  const lab = row.querySelector("[data-row-label]"), val = row.querySelector("[data-row-value], [data-filter-value]");
  const lr = lab ? lab.getBoundingClientRect() : null, vr = val ? val.getBoundingClientRect() : null;
  const inset = parseFloat(cs.borderLeftWidth) + parseFloat(cs.paddingLeft);
  /* the first thing drawn in the row, left to right: the label's own text, or something standing before it */
  const before = lab ? [...row.querySelectorAll("*")].filter((e) => e !== lab && !e.contains(lab) && !lab.contains(e) && e.getBoundingClientRect().width > 0 && e.getBoundingClientRect().right <= lr.left + 0.5 && e.getBoundingClientRect().height > 0).length : null;
  return { label: lab ? lab.textContent.trim() : null, lead: lr ? Math.round(lr.left - r.left - inset) : null, inset: Math.round(parseFloat(cs.paddingLeft)), before,
           glyphs: [...row.querySelectorAll("svg")].map((s) => String(s.getAttribute("class") || "").replace(/^lucide /, "").replace(/^lucide-/, "").split(" ")[0]),
           h: Math.round(r.height), color: lab ? getComputedStyle(lab).color : null, size: lab ? getComputedStyle(lab).fontSize : null,
           value: val ? val.textContent.trim() : null, valueColor: val ? getComputedStyle(val).color : null,
           valueRight: vr ? Math.round(r.right - parseFloat(cs.borderRightWidth) - parseFloat(cs.paddingRight) - vr.right) : null,
           valueLine: vr && lr ? (Math.abs((vr.top + vr.bottom) / 2 - (lr.top + lr.bottom) / 2) < 6 ? "beside" : vr.top >= lr.bottom - 2 ? "under" : "other") : null,
           valueCut: val ? val.scrollWidth > val.clientWidth + 1 : false, labelCut: lab ? lab.scrollWidth > lab.clientWidth + 1 : false,
           tag: row.tagName, boxed: !!row.parentElement && row.parentElement.classList.contains("nsc-list") };
}, [sel, nth]);
/* a row of words and nothing but its chevron (or a tick, or nothing): the label first on the row's inset */
const plainRow = (o, { glyphs = ["chevron-right"] } = {}) => !!o && o.lead === 0 && o.before === 0 && JSON.stringify(o.glyphs) === JSON.stringify(glyphs);

/* NOTHING IS CUT (24 November). Every Facts line inside `scope` (a lesson
   row's areas and its grey line, the camera's filing pill): its words; its
   visible column (the line hangs SEP_HANG to the left, clipped); `over`,
   a part running past that column or a line wider than its box; `dotLeads`,
   a line that starts on a dot the clip did not take; `broken`, a part that
   broke inside itself although its words fit a line of their own — a fact
   split ("Sun 22" over "Nov"); and `wordBroken`, a word wider than the
   line, which can only break inside itself ("managemen" over "t"). A part
   wider than the line (a long name at 320) wraps inside itself at its
   spaces and hyphens, as words do, and that is neither. */
const factsFit = (page, scope) => page.evaluate((scope) => {
  const root = scope ? document.querySelector(scope) : document; if (!root) return null;
  return [...root.querySelectorAll("[data-facts]")].filter((f) => f.getBoundingClientRect().width > 0).map((f) => {
    const cs = getComputedStyle(f), fr = f.getBoundingClientRect(), hang = -parseFloat(cs.marginLeft) || 0;
    const colL = fr.left + hang, colR = fr.right, lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.4;
    const probe = document.createElement("span");
    probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font:${cs.font};letter-spacing:${cs.letterSpacing}`;
    document.body.appendChild(probe);
    const parts = [...f.children].filter((p) => p.hasAttribute("data-fact")).map((p) => {
      const r = p.getBoundingClientRect(), pad = parseFloat(getComputedStyle(p).paddingLeft) || 0, dot = p.querySelector("[data-fact-dot]");
      const words = p.textContent.replace(/^·\s*/, "").trim(); probe.textContent = words;
      const natural = probe.getBoundingClientRect().width;
      /* the widest word, a hyphen being a place a word may break ("Cross-" over "country") */
      const widest = Math.max(...words.split(/\s+|(?<=-)/).filter(Boolean).map((w) => { probe.textContent = w; return probe.getBoundingClientRect().width; }));
      return { text: words, top: r.top, left: r.left + pad, right: r.right, lines: Math.round(r.height / lh), natural, widest, dotRight: dot ? dot.getBoundingClientRect().right : null };
    });
    probe.remove();
    const width = colR - colL;
    return { text: parts.map((p) => p.text).join(" · "), width: Math.round(width), lines: Math.round(fr.height / lh),
             over: parts.some((p) => p.left < colL - 1 || p.right > colR + 1) || f.scrollWidth > f.clientWidth + 1,
             dotLeads: parts.some((p, i) => i > 0 && p.top > parts[i - 1].top + 2 && p.dotRight !== null && p.dotRight > colL + 1),
             broken: parts.filter((p) => p.lines > 1 && p.natural <= width - 1).map((p) => p.text),
             wordBroken: parts.filter((p) => p.widest > width + 0.5).map((p) => p.text),
             parts: parts.map((p) => `${p.text} (${p.lines})`) };
  });
}, scope);
/* every line whole: nothing past its column, no line led by a dot, no fact split, no word broken */
const factsWhole = (list) => !!list && list.length > 0 && list.every((f) => !f.over && !f.dotLeads && f.broken.length === 0 && f.wordBroken.length === 0);
/* 44 TO A FINGER, read by what a finger lands on: the control under its
   centre and 21 points out from it every way, the corners 20 in (the
   corners of a 44 square, a point inside it). Each probe names `sel`'s nth
   control, or a part of it. */
const fingerFit = (page, sel, nth = 0) => page.evaluate(([sel, nth]) => {
  const el = [...document.querySelectorAll(sel)].filter((e) => e.getBoundingClientRect().width > 0)[nth]; if (!el) return null;
  const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
  const pts = [[0, 0], [21, 0], [-21, 0], [0, 21], [0, -21], [20, 20], [-20, 20], [20, -20], [-20, -20]];
  const missed = pts.filter(([dx, dy]) => { const h = document.elementFromPoint(cx + dx, cy + dy); return !h || !(h === el || el.contains(h)); });
  return { label: el.getAttribute("aria-label") || el.textContent.trim(), drawn: [Math.round(r.width), Math.round(r.height)],
           left: Math.round(r.left), right: Math.round(r.right), top: Math.round(r.top), bottom: Math.round(r.bottom), onScreen: r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight,
           missed: missed.map(([dx, dy]) => `${dx},${dy}`) };
}, [sel, nth]);

/* PASS / FAIL lines and a summary; every script exits 0 so the lines are read, not the code */
function checker(label) {
  const results = [];
  const check = (name, ok, detail) => { results.push({ name, ok: !!ok, detail: detail == null ? "" : String(detail) }); console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail && !ok ? `  — ${String(detail).slice(0, 300)}` : ""}`); return !!ok; };
  const summary = () => { const fails = results.filter((r) => !r.ok).length; console.log(`\n${label}: ${results.length - fails}/${results.length} passed`); return { passed: results.length - fails, total: results.length, results }; };
  return { check, results, summary };
}

const SEEDED = ["Ray Doyle", "ray@hollowbrook", "+353 87 123 4567", "Marcus Tran", "Priya Ellis", "Dan Okafor", "Sofia Reyes",
  "Tom Beckett", "Hannah Doyle", "Hollowbrook", "RD4K9P", "TrackMan", "Breathnach", "Summer clinic", "Junior squad", "Ladies group",
  "Captain's Prize", "Club Championship", "Garda", "Safeguarding", "Face-on", "Down the line", "Marcus T.", "Priya E.", "Dan O.", "1284",
  "24 Jul", "Friday 24", "Good session. Most of it went", "Apple Health", "Keep at what we worked on", "Luca Ferri", "Eoin Breathnach", "Niamh Cronin", "Eoin Hayes"];

/* an email's link: the token_hash a sign-up or reset email carries (ConfirmLink), spent by one verify */
function issueLink(db, email, type) {
  db.linkTokens = db.linkTokens || {};
  const hash = "th_" + Object.keys(db.linkTokens).length + "_" + String(email).replace(/[^a-z0-9]/gi, "").slice(0, 12);
  db.linkTokens[hash] = { email: String(email).toLowerCase(), type, used: false };
  return hash;
}
/* a change of email, as the auth server sends it with secure email change on: the same email to the address the
   account has and to the new one, each with its own link; [to the old address, to the new]. `both: false` is the
   project that asks only the new address: one link, which signs in on it */
function issueEmailChange(db, email, newEmail, { both = true } = {}) {
  const fresh = issueLink(db, email, "email_change");
  db.linkTokens[fresh].newEmail = String(newEmail).toLowerCase();
  if (!both) return [fresh];
  const old = issueLink(db, email, "email_change");
  db.linkTokens[old].newEmail = String(newEmail).toLowerCase();
  db.linkTokens[old].pair = fresh; db.linkTokens[fresh].pair = old;
  return [old, fresh];
}

module.exports = {
  SB, ROOT, b64u, uuid, code6, pad, ymd, MON, MP4, WEBM, PNG, yearsOld, juniorRow, adultRow, irishDay, ageSteps, graduate,
  emptyDb, addUser, addProfile, addAccessCode, addFamily, addLink, isCoachOf, addLesson, addMedia, addAttendee, addRequest, addNotification, addBooking, addRecurring, addDrill, addMessage, setPrefs, weekOf,
  addFormerLink, addShare, partWays, cancelAhead,
  session, issueLink, issueEmailChange, signupTrigger, notify, groupMembers, scopeFor, lessonsView, attach, startServer, stopServer,
  importKey, importSpan, importRpc, importSweep, importRoute, IMPORT_AREAS, IMPORT_FOCUS,
  deleteAccountIn, orphanSweep, exportOf, groupWithout, SWEEP_HOLD_MS,
  norm, rootText, rootEmpty, SPLASH_MS, settle, injectSession, tap, byText, click, back, toSetting, hasSetting, codeBoxes, fillCode, bellCount, openAccount, fromAccount, toSettings, viaSheet, sheetHas, rowLead, plainRow, checker, SEEDED,
  factsFit, factsWhole, fingerFit,
  claimsOf, mfaCode, seedAdminWorld, adminKind,
};
