import { useState, useEffect, useCallback, useRef } from "react";
import { supabase } from "./supabase";
import { putSnapshot, getSnapshot, putOutbox, listOutbox, removeOutbox, clearOwner } from "./offline";
import { makePoster, keepPoster, sharePoster, noteLead, posterPathOf, openPosters, setPosterUploader } from "./posters";

/* THE DATA LAYER
 *
 * One hook that loads everything the signed-in person is entitled to
 * see, and exposes the writes they're allowed to make. Row-level
 * security in the database decides what comes back — a player's query
 * and a coach's query are the same code; the database returns
 * different rows.
 *
 * Shapes are converted here, once, to match what the interface already
 * expects (a lesson wants `d`, `m`, `videos`; the database stores a
 * date and a media table). Doing it in one place means no screen needs
 * to know the database exists.
 */

/* "Sep", not "SEP" and not en-IE's "Sept": every date the app shows
   comes from this table, in the case a person would write it */
/* how long after one return-to-front load the next one may run */
export const RETURN_GAP_MS = 20000;
/* how long after a reload that could not reach the server, with the
   phone saying it is online, one retry is made */
export const RETRY_MS = 4000;
/* how long the phone waits for the import's sorting function to answer: past Netlify's 26-second ceiling, the
   most a synchronous function is ever given, with room for the network */
export const IMPORT_FETCH_MS = 30000;
const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

/* THE ONE KEY A REGISTER IS FILED AND FOUND UNDER: the day it was
   taken and what it was called — "14 JUN Summer clinic". The reader
   used the lesson's time and name instead, which the writer never
   produces, so a coach who took the roll saw no sign of it the moment
   the sheet closed, and reopening one offered a blank register. Both
   halves call this now. */
export const registerKey = (label, date) => {
  const dt = date instanceof Date ? date : localDate(date);   // session_date is a day, not a moment
  return `${String(dt.getDate()).padStart(2, "0")} ${MONTHS[dt.getMonth()]} ${label}`;
};
const DAY_NAMES = ["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];

/* A DATE COLUMN IS A DAY, NOT A MOMENT. "2026-09-08" handed to
   new Date() is midnight UTC, which is the evening of the 7th on any
   phone west of Greenwich — so a lesson, a booking or a birthday moved
   a day for anyone travelling. Split it and build the local day. */
export const localDate = (ymd) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(ymd || ""));
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(ymd);
};

/* TODAY ON IRELAND'S CALENDAR, "2026-12-11" (11 December, growing up; nosca.sql irish_today). A birthday counts
   from the start of its day in Ireland, whatever clock the phone keeps. A day of the calendar, never a moment:
   `irishDayOf` gives the Irish day of a moment the database wrote. */
const ymdOf = (parts) => { const v = (k) => (parts.find((x) => x.type === k) || {}).value; return v("year") && v("month") && v("day") ? `${v("year")}-${v("month")}-${v("day")}` : null; };
export const irishDayOf = (at) => {
  const d = at instanceof Date ? at : new Date(at);
  if (isNaN(d.getTime())) return null;
  try { const s = ymdOf(new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Dublin", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(d)); if (s) return s; } catch (e) { /* no zones here: the phone's day */ }
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const irishToday = () => irishDayOf(new Date());
/* a day of the calendar moved by whole days: "2026-03-14" + 30 */
export const addDays = (ymd, n) => { const d = localDate(ymd); d.setDate(d.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };

/* Whole years since a date of birth on Ireland's calendar — the same sum the
   database's junior_by() does, so the two never disagree about who is a
   junior. A 29 February birthday comes on 1 March in the other years. */
export const yearsOld = (dob, today = irishToday()) => {
  if (!dob) return null;
  const b = localDate(dob), n = localDate(today);
  if (isNaN(b.getTime())) return null;
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a -= 1;
  return a;
};
/* the day somebody born on `dob` turns `years` (nosca.sql growing_day): 29 February is 1 March in the other years */
export const growingDay = (dob, years) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(dob || "")); if (!m) return null;
  const y = Number(m[1]) + years, leap = (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
  return m[2] === "02" && m[3] === "29" && !leap ? `${y}-03-01` : `${y}-${m[2]}-${m[3]}`;
};
/* WHO IS A JUNIOR (11 December, growing up; nosca.sql junior_by): a player whose date of birth says under 18 on
   Ireland's calendar; with no date of birth, what they chose at sign-up. Either answer used to make a junior, for
   ever — an 18-year-old stayed one until somebody changed the database. */
export const juniorBy = (p) => !!p && p.role === "player" && (p.date_of_birth ? (yearsOld(p.date_of_birth) ?? 99) < 18 : p.account_type === "junior");
/* …and who looks after the family's juniors (nosca.sql adult_by): a member who is not a junior, and never a graduate
   still marked junior in the minutes before the morning's job tidies the account */
export const adultBy = (p) => !!p && !juniorBy(p) && p.account_type !== "junior";
const juniorRow = juniorBy;
/* THE SIXTEEN STEP of a junior's row (nosca.sql manages_self_of): the latest answer a yes */
const stepAllowed = (p) => { const ok = p && p.self_ok_at ? Date.parse(p.self_ok_at) : NaN, no = p && p.self_no_at ? Date.parse(p.self_no_at) : NaN; return !isNaN(ok) && (isNaN(no) || no < ok); };
/* does this person book and message for themselves: anybody who is not a junior, and a junior of 16 or over whose
   step an adult has allowed (a yes before the birthday takes effect on the day) */
export const managesSelfBy = (p) => !!p && (!juniorBy(p) || (!!p.date_of_birth && (yearsOld(p.date_of_birth) ?? 0) >= 16 && stepAllowed(p)));
/* where a junior's step stands, as both sides' screens read it — null for anybody who is not a junior */
export const stepOf = (p, today = irishToday()) => {
  if (!juniorBy(p)) return null;
  const t = (x) => (x ? Date.parse(x) : NaN);
  const ok = t(p.self_ok_at), no = t(p.self_no_at), asked = t(p.self_asked_at);
  const allowed = stepAllowed(p), dob = p.date_of_birth || null;
  const sixteen = growingDay(dob, 16), eighteen = growingDay(dob, 18);
  const age = dob ? yearsOld(dob, today) : null;
  const open = !!sixteen && today >= addDays(sixteen, -30);            // the window opens thirty days before 16
  const answered = !isNaN(ok) || !isNaN(no);
  const said = !allowed && !isNaN(no);                                 // the latest answer a no
  const askedAgain = said && !isNaN(asked) && asked > no;
  const askFrom = said ? addDays(irishDayOf(p.self_no_at), 30) : null;
  return {
    dob, sixteen, eighteen, age, open, allowed, inEffect: allowed && age != null && age >= 16, answered, said,
    switchedOff: said && !isNaN(ok), askedAgain, askFrom, canAsk: said && !askedAgain && open && !!askFrom && today >= askFrom,
    okAt: p.self_ok_at || null, okBy: p.self_ok_by || null, noAt: p.self_no_at || null, noBy: p.self_no_by || null,
    /* the adults' card (Allow · Not yet): the window open, not allowed, and nobody answered — or the junior asked again */
    card: open && !allowed && (!answered || askedAgain),
    /* from thirty days before 18 */
    soon18: !!eighteen && today >= addDays(eighteen, -30),
  };
};

/* run `fn` holding a named lock where the browser has them (Web Locks), plainly where it has not */
const withLock = (name, fn) => {
  try { if (typeof navigator !== "undefined" && navigator.locks && navigator.locks.request) return navigator.locks.request(name, () => fn()); } catch (e) { /* no locks here */ }
  return fn();
};

/* Files bigger than this are refused before an upload is even tried,
   with a message that says so. Supabase's default per-file limit is
   50 MB (Project settings → Storage); set VITE_MAX_UPLOAD_MB to match
   if that limit is raised. */
export const MAX_UPLOAD_MB = Number(import.meta.env.VITE_MAX_UPLOAD_MB) > 0 ? Number(import.meta.env.VITE_MAX_UPLOAD_MB) : 50;
const mb = (bytes) => `${Math.max(1, Math.round((bytes || 0) / 1048576))} MB`;
const safeName = (name) => (name || "file").normalize("NFKD").replace(/[^\w.\-]+/g, "_").replace(/_+/g, "_").slice(-80);
/* Six characters of entropy per file. crypto.randomUUID needs a secure
   context and is missing on older Safari, so this falls back. */
const token = () => {
  try {
    if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID().slice(0, 8);
    if (typeof crypto !== "undefined" && crypto.getRandomValues) {
      return Array.from(crypto.getRandomValues(new Uint8Array(4)), (b) => b.toString(16).padStart(2, "0")).join("");
    }
  } catch (e) { /* fall through */ }
  return Math.random().toString(36).slice(2, 10);
};

/* The public address of a profile picture. The bucket is public and
   the path carries the time it was set, so the URL changes when the
   picture does and nothing caches a stale one. */
export const avatarUrl = (path) => path ? supabase.storage.from("avatars").getPublicUrl(path).data.publicUrl : null;

/* database row -> the shape the interface already speaks */
const toLesson = (r, attendeeIds = []) => {
  const dt = localDate(r.lesson_date);
  return {
    id: r.id,
    /* who was marked at this group lesson; empty for a private one,
       which carries its single person in playerId */
    attendeeIds,
    focus: r.focus,
    focusId: (r.focus || "").toLowerCase().replace(/\s+/g, ""),
    subs: r.subs || [],
    d: String(dt.getDate()).padStart(2, "0"),
    m: MONTHS[dt.getMonth()],
    /* a clip the player sent reads Practice wherever a kind is shown; an
       imported lesson carries its importer in sent_by and is a lesson */
    type: (r.sent_by && !r.import_id) || r.kind === "practice" ? "Practice" : r.kind === "group" ? "Group" : "Private",
    videos: r.videos || 0,
    /* everything attached, not just clips — a lesson with one photo
       or one voice note still has media to open */
    media: r.media ?? r.videos ?? 0,
    unread: r.unread,
    note: r.notes,
    who: r.who,
    playerId: r.player_id,
    /* who taught it. A coach may also be somebody's player, so "my
       lessons" and "the lessons I gave" are two different lists and
       both are in here. A coach whose account has gone leaves the lesson
       with nobody's id on it (11 December): the player keeps it, under
       "Former coach" — never the coach they have now, which every reader
       of a lesson's coach falls back on */
    coachId: r.coach_id,
    coach: r.coach_name || (r.coach_id ? null : "Former coach"),
    coachGone: !r.coach_id,
    date: `${String(dt.getDate()).padStart(2, "0")} ${MONTHS[dt.getMonth()]}`,
    iso: r.lesson_date,
    ratingRequested: !!r.rating_requested,
    /* deleted for both sides (lesson_delete), and the coach's ask to delete it, waiting on the player */
    deletedAt: r.deleted_at || null,
    deleteAskedAt: r.delete_asked_at || null,
    sentBy: r.sent_by || null,
    /* a practice the player logged for themselves: kind practice, no coach's lesson behind it */
    practice: r.kind === "practice",
    createdAt: r.created_at,
    /* IMPORTED from a chat (docs/import/SPEC.md): the batch and the server's
       key for the player's day. A project without the columns has neither. */
    imported: !!r.import_id,
    importId: r.import_id || null,
    importKey: r.import_key || null,
  };
};

/* Notifications and the Chat list both read this, so a time never
   reads one way in the bell and another in Chat.
   A row states the day and the time, never an age: `3:24 pm` today,
   Yesterday, otherwise `Thu 24 Sep` — the one date and one time the
   app writes everywhere else. "30m" and a 24-hour "15:24" were the
   two exceptions, both on the bell and in Chat. */
const DAYS = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/* `3:24 pm` — the one clock, never the locale's: en-IE hands back a
   24-hour "15:24", which is what the time under a message read */
const clock = (d) => { const h = d.getHours(), m = d.getMinutes(); return `${h % 12 === 0 ? 12 : h % 12}:${String(m).padStart(2, "0")} ${h >= 12 ? "pm" : "am"}`; };
const relTime = (iso) => {
  const d = new Date(iso), now = new Date();
  if (Number.isNaN(d.getTime())) return "";
  if (sameDay(d, now)) return clock(d);
  const y = new Date(now); y.setDate(y.getDate() - 1);
  if (sameDay(d, y)) return "Yesterday";
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

const toNotification = (n) => ({
  id: n.id, kind: n.kind, title: n.title, body: n.body || "", data: n.data || {},
  readAt: n.read_at || null, createdAt: n.created_at,
  when: relTime(n.created_at),
});

/* A signed URL lasts an hour; anything younger than fifty minutes is
   reused rather than signed again, so opening the same lesson twice
   in a session costs one round trip, not two. */
const MEDIA_TTL = 50 * 60 * 1000;
/* how long a first load may keep the app behind its loading page before
   the kept copy is put up in its place (see load) */
const FIRST_WAIT_MS = 1200;

/* A WRITE THAT NEVER REACHED THE SERVER SAYS SO, IN THE APP'S WORDS
   (5 December). The client hands a lost connection back as an error whose
   message is the browser's own — "TypeError: Failed to fetch", "Load
   failed" on an iPhone — and most writes passed it straight to the toast:
   a coach logging a lesson on a range with no signal read "TypeError:
   Failed to fetch", a player asking for a time the same, a message that
   did not send blamed the coach ("Check you're still with this coach"),
   and the password behind Call off was "not right". One sentence now, for
   every write this hook hands out (WRITES, wrapped where the hook returns):
   the one rpcMessage has always given the functions. */
const NET_FAIL = /failed to fetch|networkerror|load failed|network request failed/i;
export const NO_REACH = "Couldn't reach the server. Check your connection and try again.";
/* a family code looked at past the count of wrong ones (nosca.sql code_wait): the boxes say this, as the access step's do */
export const FAMILY_WAIT = "Too many tries. Wait a few minutes.";
const netFail = (e) => NET_FAIL.test(typeof e === "string" ? e : String((e && e.message) || ""));
/* …and the same for a write the database refused because it carried no sign-in: the hour-long token ran out
   with no network to renew it, the app opened on the sign-in the phone holds (AuthContext, heldSession), and
   until the renewal lands a request goes out as nobody — "permission denied for table lessons" is not about
   the person. Asked only when a write has already come back with an error. */
const signInWaiting = async () => {
  try { return !!localStorage.getItem("nosca.auth") && !(await supabase.auth.getSession()).data.session; } catch (e) { return false; }
};
/* …and a refusal in the database's own technical words ("new row violates check constraint …", "permission denied
   for table …", a column that is not there) is said as a sentence with the next step, the words themselves going
   to the console (11 December; the design audit: Log it, sign-up and the uploads showed the server's own text). A
   refusal the database words for people — the roster guard's, join_coach's, Pilot codes' — passes as it is. */
const TECHNICAL = /violates|constraint|relation "|column "|syntax error|permission denied|jwt|pgrst\d|duplicate key|null value in|invalid input|schema cache|does not exist/i;
export const TRY_AGAIN = "That didn't save. Try again in a moment, and contact us if it keeps happening.";
const messageOf = (e) => (typeof e === "string" ? e : String((e && e.message) || ""));
const reached = (fn) => async (...args) => {
  const r = await fn(...args);
  if (!r || !r.error) return r;
  const say = (m) => ({ ...r, error: typeof r.error === "string" ? m : { ...r.error, message: m } });
  if (netFail(r.error) || (await signInWaiting())) return say(NO_REACH);
  if (TECHNICAL.test(messageOf(r.error))) { console.info("write:", messageOf(r.error)); return say(TRY_AGAIN); }
  return r;
};
const WRITES = ["logLesson", "updateLesson", "deleteLesson", "removeLessonMedia", "binLessonForAll", "askDeleteLesson", "setDrill", "setDrills", "updateDrill", "removeDrill", "tickDrill",
  "setTip", "setLessonExtras", "takeRegister", "requestRating", "sendClip", "logPractice", "addBooking", "addBookings", "cancelBooking", "offerTime", "confirmBooking", "callOffDay",
  "callOffBookings", "moveBooking", "askMove", "addCompetition", "removeCompetition", "addRecurring", "updateRecurring", "removeRecurring", "linkSeries", "setGroupAbsence",
  "savePrefs", "saveAvailability", "saveGroups", "setReminderTime", "setPlayerImports", "updateProfile", "uploadAvatar", "removeAvatar", "changePassword", "sendMessage", "broadcast",
  "markRead", "submitReview", "joinCoach", "respondToRequest", "cancelRequest", "leaveCoach", "createFamily", "joinFamily", "renameFamily", "leaveFamily", "verifyPassword",
  "answerFamilyRequest", "cancelFamilyRequest", "newFamilyCode", "removeFamilyMember",
  "deleteAccount", "markNotificationsRead", "clearNotification", "clearNotifications", "endCoaching", "shareLessons", "unshareLessons",
  /* growing up (11 December) */
  "answerSelfStep", "askSelfStep", "setJuniorBirthday",
  /* a player who coaches too (12 December) */
  "becomeCoach"];

export function useNoscaData(profile) {
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [roster, setRoster] = useState([]);
  const [lessons, setLessons] = useState([]);
  /* whether the last lessons read was every page of them: a page lost leaves a list a download must not be judged by */
  const lessonsWhole = useRef(true);
  const [drills, setDrills] = useState([]);
  const [drillsDue, setDrillsDue] = useState(false);
  const dueProbed = useRef(false);
  const [reminderOn, setReminderOn] = useState(false);   // does preferences.reminder_time exist on this project?
  const reminderProbed = useRef(false);
  const [canSendClip, setCanSendClip] = useState(false); // does lessons.sent_by exist on this project?
  const clipProbed = useRef(false);
  const [cancelReasons, setCancelReasons] = useState(false); // does bookings.cancel_reason exist on this project?
  const [bookingNotes, setBookingNotes] = useState(false);   // does bookings.note exist on this project?
  const reasonProbed = useRef(false);
  const [seriesLinks, setSeriesLinks] = useState(false); // does bookings.recurring_id exist on this project?
  const seriesProbed = useRef(false);
  const [canRsvp, setCanRsvp] = useState(false); // does group_absences exist on this project?
  const [canMove, setCanMove] = useState(false); // does move_booking() exist on this project?
  const [canDeleteForAll, setCanDeleteForAll] = useState(false); // does lesson_delete() exist on this project?
  /* may this player make their own account a coach's (become_coach(), 12 December)? asked once, of a player only */
  const [canCoachToo, setCanCoachToo] = useState(false);
  const coachTooProbed = useRef(false);
  /* GROWING UP (11 December): does this project carry the sixteen step — profiles.self_ok_at and the rest, read on
     every load beside the people. A project whose SQL has not been re-run answers 42703: no card, no row, and a
     junior is a junior as before */
  const [canStep, setCanStep] = useState(false);
  /* THE IMPORT (docs/import/SPEC.md). Offered only once the project's SQL
     carries it: one probe a session — import_lessons(null, null, null)
     answers null and raises nothing, and a project without it says
     PGRST202 — then the people this person may import for, the batches
     they may see, and one GET to the sorting function, which answers
     { ready: true } only once its key is set. Before all four, nothing is
     drawn anywhere and nothing is asked. */
  const [canImport, setCanImport] = useState(false);
  const canImportRef = useRef(false);
  const importProbed = useRef(false);
  const [importTargets, setImportTargets] = useState([]);
  const [imports, setImports] = useState([]);
  const [importReady, setImportReady] = useState(false);
  const [voiceReady, setVoiceReady] = useState(false);     // the speech service is set up: voice notes are written down
  const readyAsked = useRef(false);
  const rsvpProbed = useRef(false);
  const moveProbed = useRef(false);
  const [tips, setTips] = useState([]);
  const [registers, setRegisters] = useState({});
  const [registerDays, setRegisterDays] = useState({});   // register key -> the session's day, for Attendance on Progress
  const [registersByDay, setRegistersByDay] = useState({}); // "YYYY-MM-DD|label" -> { playerId: state }
  const [bookings, setBookings] = useState([]);
  const [competitions, setCompetitions] = useState([]);
  const [recurring, setRecurring] = useState([]);
  const [prefs, setPrefs] = useState(null);
  const [inviteCode, setInviteCode] = useState(null);
  const [coachName, setCoachName] = useState(null);
  /* THE COACH'S OWN ROW, as the player may read it — name, sport,
     picture, bio, club. coachName alone was kept for a long time, and
     the app's one face lookup looked for `data.coach`, which never
     existed: every coach's picture was initials on the player's side. */
  const [coach, setCoach] = useState(null);
  /* EVERY PROFILE ROW THIS PERSON MAY READ — themselves, their players,
     their coach, their family, their children's coaches, their junior
     players' guardians, a coach they asked — as { id, name, role,
     avatarPath }. It is what the face lookup is built over, so a face
     is the same disc on every surface for everyone the person can see. */
  const [people, setPeople] = useState([]);
  const [coachSport, setCoachSport] = useState(null);
  /* the family this person is in — { id, code, name, members } — or null */
  const [family, setFamily] = useState(null);
  /* THE FAMILY'S DOOR (11 December; nosca.sql section 8). An adult who enters the code of a family with a junior in
     it asks, and an adult in it answers. `familyDoor`: the project carries it (family_requests answers); `familyAsk`:
     the one ask this person has waiting — { id, familyId, name, at } — or null; `familyAsks`: the asks waiting on the
     family this person answers for — { id, personId, name, avatarPath, at } — the adults' card. A project whose SQL
     has not been re-run has no table: a code joins at once, as before, and nothing here is drawn. */
  const [familyDoor, setFamilyDoor] = useState(false);
  const [familyAsk, setFamilyAsk] = useState(null);
  const [familyAsks, setFamilyAsks] = useState([]);
  /* the juniors an adult in the family looks after (empty for a junior,
     or for anyone not in a family) — the people they may book and
     message for */
  const [dependants, setDependants] = useState([]);
  /* their coaches' hours, by junior id, for booking on their behalf */
  const [hoursByPlayer, setHoursByPlayer] = useState({});
  /* people asking to join this coach; and, for a player, the one
     request they have out */
  const [requests, setRequests] = useState([]);
  const [myRequest, setMyRequest] = useState(null);
  const [notifications, setNotifications] = useState([]);
  const [me, setMe] = useState(null);           // this person's own row, read fresh
  const [declinedBy, setDeclinedBy] = useState(null);
  const [threads, setThreads] = useState([]);
  const [reviewSummary, setReviewSummary] = useState(null);
  const [myReview, setMyReview] = useState(null);
  const [reviews, setReviews] = useState([]);
  /* a player's coach's weekly hours, read through coach_availability() —
     null until it has been asked for, {} when the coach has set nothing */
  const [coachAvailability, setCoachAvailability] = useState(null);
  /* the same coach's taken times (date, time, length — nobody's name),
     so the diary never offers a slot someone else already holds */
  const [busySlots, setBusySlots] = useState([]);
  const [busyByPlayer, setBusyByPlayer] = useState({});
  /* Who this person is linked to, read fresh on every load rather than
     taken from the cached sign-in profile — so joining a coach or a
     family is reflected the moment it is written, with nothing else
     needing to remember to refresh. */
  const [links, setLinks] = useState(null);
  /* A PLAYER'S COACHES (11 December; the founder, 29 November: "players can be players in more than one sport …
     they also must be able to quickly swap between sports/coaches"). player_coaches holds every coach a player has,
     the first being profiles.coach_id. The app works with one of them at a time — `activeCoach`, kept on the phone
     and swapped from the profile pill's sheet — so the lessons, drills, tips, bookings and the thread a player reads
     are that coach's, the Diary that coach's hours, and the colours that coach's sport. `multiCoach`: the project
     carries the table; a project whose SQL has not been re-run has the one coach, as before. `coachedIds`: on a
     coach's side, every player they coach. */
  const [multiCoach, setMultiCoach] = useState(false);
  const [coaches, setCoaches] = useState([]);
  const [hoursByCoach, setHoursByCoach] = useState({});
  const [busyByCoach, setBusyByCoach] = useState({});
  const [coachedIds, setCoachedIds] = useState(null);
  /* PARTING WAYS (11 December). Either side ends a link and nothing is lost: `pastPeople` is everyone this person
     (or a junior they look after) has parted from — past_people(): { id, name, avatarPath, sport, endedAt, byMe,
     byCoach, playerId, coachId } — so a lesson, a booking and a thread between them still carry the name and the
     face; `canPart` says the project carries it (a project whose SQL has not been re-run has neither the function
     nor the tables, and keeps Leave as it was); `shares` the earlier lessons shared with a coach (lesson_shares:
     { lesson_id, coach_id, shared_by }). */
  const [pastPeople, setPastPeople] = useState([]);
  const [canPart, setCanPart] = useState(false);
  const [shares, setShares] = useState([]);
  const coachKey = profile ? `nosca.coach.${profile.id}` : null;
  const [activeCoach, setActiveCoachState] = useState(() => { try { return (coachKey && localStorage.getItem(coachKey)) || null; } catch (e) { return null; } });
  const activeCoachRef = useRef(activeCoach); activeCoachRef.current = activeCoach;
  /* OFFLINE. The last good load is kept on the phone (the offline store)
     and served only when a load fails for want of a network — never for
     any other failure, which still says what went wrong. `offline` is
     true while the app is running on that copy; coming back online
     loads again and clears it. */
  const [offline, setOffline] = useState(false);
  const offlineRef = useRef(false); offlineRef.current = offline;
  /* a load that lands after a newer one began commits nothing: the
     newest is the truth, whatever order the server answered in */
  const loadSeq = useRef(0);
  /* once the first load has landed, the state on the screen is the kept
     copy — a reload that fails keeps it rather than rewinding to the
     snapshot written from it, and never shows the error page */
  const loadedOnce = useRef(false);
  const retryTimer = useRef(null), retryUsed = useRef(false);
  const [goodAt, setGoodAt] = useState(0);
  const applySnapshot = (d) => {
    setRoster(d.roster || []); setLessons(d.lessons || []); setDrills(d.drills || []); setTips(d.tips || []); setRegisters(d.registers || {});
    setBookings(d.bookings || []); setCompetitions(d.competitions || []); setRecurring(d.recurring || []); setPrefs(d.prefs || null);
    setInviteCode(d.inviteCode || null); setCoachName(d.coachName || null); setCoachSport(d.coachSport || null);
    setCoach(d.coach || null); setPeople(d.people || []);
    setFamily(d.family || null); setDependants(d.dependants || []); setHoursByPlayer(d.hoursByPlayer || {});
    setFamilyDoor(!!d.familyDoor); setFamilyAsk(d.familyAsk || null); setFamilyAsks(d.familyAsks || []);
    setRequests(d.requests || []); setMyRequest(d.myRequest || null); setNotifications(d.notifications || []);
    setMe(d.me || null); setDeclinedBy(d.declinedBy || null); setThreads(d.threads || []);
    setReviewSummary(d.reviewSummary || null); setMyReview(d.myReview || null); setReviews(d.reviews || []);
    setCoachAvailability(d.coachAvailability == null ? null : d.coachAvailability); setBusySlots(d.busySlots || []); setBusyByPlayer(d.busyByPlayer || {});
    setLinks(d.links || null);
    setMultiCoach(!!d.multiCoach); setCoaches(d.coaches || []); setHoursByCoach(d.hoursByCoach || {}); setBusyByCoach(d.busyByCoach || {});
    setCoachedIds(d.coachedIds || null);
    setPastPeople(d.pastPeople || []); setCanPart(!!d.canPart); setShares(d.shares || []);
    setCanStep(!!d.canStep);
  };
  const mediaCache = useRef(new Map());          // lesson id -> { at, count, items }
  const mediaFlight = useRef(new Map());         // lesson id -> the request in the air
  const mediaBatch = useRef(null);               // lesson id -> { expected, resolve }, signed together
  /* the phone's posters for this account, and the way a poster made here
     goes up beside the clip it belongs to (posters.js) */
  const profileId = profile ? profile.id : null;
  useEffect(() => {
    if (!profileId) return;
    openPosters(profileId);
    setPosterUploader(async (path, blob) => {
      const { error } = await supabase.storage.from("media").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: false });
      return { error };
    });
  }, [profileId]);

  const isCoach = profile?.role === "coach";
  /* A COACH WRITES FOR THEIR OWN PLAYERS (5 December; nosca.sql section
     12). A lesson, a clip, a drill, a tip, a booking or a register's mark
     for somebody who is not on the coach's roster now — a player who has
     left — is refused by the database in its own words ("new row violates
     row-level security policy"). On a coach's write that refusal is said
     as a sentence, on the very error the caller already shows. */
  const NOT_YOURS = "They're not on your roster any more.";
  const refusedRow = (error) => !!error && /row-level security|42501/i.test(`${error.code || ""} ${error.message || ""}`);
  const said = (error) => (isCoach && refusedRow(error) ? { ...error, message: NOT_YOURS } : error);

  /* EVERY LESSON, A THOUSAND AT A TIME. PostgREST hands back a thousand
     rows at most, and an imported chat alone can be six hundred lessons a
     player; read on a total order (day, then written, then id) so a page
     boundary never drops or repeats a row, and merged by id. The first
     page's failure is the load's; a later one keeps what came. */
  const lessonPages = async () => {
    const out = [], seen = new Set();
    for (let from = 0; ; from += 1000) {
      const r = await supabase.from("lessons_view").select("*")
        .order("lesson_date", { ascending: false }).order("created_at", { ascending: false }).order("id", { ascending: false })
        .range(from, from + 999);
      /* a later page lost keeps the pages read, and says the list is not whole (the purge of downloads asks) */
      if (r.error) return from === 0 ? r : { data: out, error: null, partial: true };
      for (const x of r.data || []) if (!seen.has(x.id)) { seen.add(x.id); out.push(x); }
      if (!r.data || r.data.length < 1000) return { data: out, error: null };
    }
  };

  const load = useCallback(async () => {
    if (!profile) return;
    const seq = ++loadSeq.current; const stale = () => seq !== loadSeq.current;
    /* THE KEPT COPY WHILE A FIRST LOAD IS SLOW (28 November). On a slow
       network the app sat on its loading page until every first read had
       answered — a downloaded lesson, on the phone the whole time, could
       not be opened until then. Once a first load has taken FIRST_WAIT_MS
       the last good load goes up in its place, with no Offline said, as a
       loaded screen: the load carries on behind it and replaces it the
       moment it answers, and a load that then fails is the network gone
       from a loaded screen (lostNetwork), as on any reload. */
    let answered = false;
    if (!loadedOnce.current) {
      setTimeout(async () => {
        if (answered || stale() || loadedOnce.current) return;
        let snap = null;
        try { snap = await getSnapshot(profile.id); } catch (e) { snap = null; }
        if (answered || stale() || loadedOnce.current || !snap || !snap.data) return;
        applySnapshot(snap.data); loadedOnce.current = true; setLoading(false);
      }, FIRST_WAIT_MS);
    }
    /* the network went while the app was on its feet: keep the screen,
       say Offline, and try once more in a moment if the phone thinks it
       is online (a radio waking up fails its first fetch); a second
       failure waits for the network's own word or the next return */
    const lostNetwork = () => {
      setOffline(true);
      if ((typeof navigator === "undefined" || navigator.onLine !== false) && !retryUsed.current && !retryTimer.current) {
        retryUsed.current = true;
        retryTimer.current = setTimeout(() => { retryTimer.current = null; load(); }, RETRY_MS);
      }
    };
    /* `loading` is true only until the first load lands. Every write
       below calls load() again to pick up its own result, and flipping
       loading back on for those would swap the whole interface for a
       "Loading…" screen — unmounting every sheet, every screen and the
       navigation stack — on every save. */
    setLoadError(null);

    /* a fetch that never reached the server reads as a TypeError from
       the client; two of them on the queries everything hangs off is
       the network gone, not the database refusing */
    const NET_RE = /Failed to fetch|Load failed|NetworkError|network|fetch/i;
    const netErr = (r) => !!(r && r.error && NET_RE.test(String(r.error.message || r.error.code || "")));
    const useSnapshot = async () => {
      try {
        const snap = await getSnapshot(profile.id);
        if (stale()) return true;
        if (snap && snap.data) { applySnapshot(snap.data); setOffline(true); loadedOnce.current = true; return true; }   // the kept copy on the screen is a loaded screen
      } catch (e) { /* no copy: the error below stands */ }
      return false;
    };
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      answered = true;
      /* the phone knows it is offline: straight to the copy, no waiting
         on retries that cannot succeed — or, once loaded, the screen as
         it stands */
      if (loadedOnce.current) { lostNetwork(); setLoading(false); return; }
      if (!(await useSnapshot())) setLoadError("No connection");
      setLoading(false);
      return;
    }

    try {
      /* Everything in parallel — these are independent queries and the
         database applies the same security to each regardless of order. */
      const [pRes, lRes, dRes, tRes, sRes, bRes, cRes, rRes, prRes, mRes, rvRes, fRes, qRes, nRes, aRes, gmRes, gaRes, ipRes, itRes, ibRes0, pcRes, frRes, ppRes, shRes, stRes] = await Promise.all([
        supabase.from("profiles").select("id, name, role, sport, invite_code, family_id, coach_id, account_type, date_of_birth, avatar_path, bio, club, created_at"),
        lessonPages(),
        supabase.from("drills").select("*").order("created_at", { ascending: false }),
        supabase.from("tips").select("*").order("created_at", { ascending: false }),
        supabase.from("attendance_sessions").select("id, label, session_date"),
        supabase.from("bookings").select("*").order("booking_date"),
        supabase.from("competitions").select("*").order("event_date"),
        supabase.from("recurring").select("*"),
        supabase.from("preferences").select("*").eq("id", profile.id).maybeSingle(),
        supabase.from("messages").select("*").order("created_at"),
        supabase.from("reviews").select("*"),
        supabase.from("families").select("*"),
        supabase.from("coach_requests").select("*").order("created_at", { ascending: false }),
        supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(200),
        /* Who was at each group lesson. Security hands a coach every row
           of their own lessons and a player only the ones they were at,
           so both sides count the same lesson the same way. */
        supabase.from("lesson_attendees").select("lesson_id, player_id"),
        /* The group lessons this person, or a junior they look after, is
           a member of — booking and whose. A project whose SQL has not
           been re-run has no such function: the error leaves every group
           booking with no members, and the diary as it was. */
        supabase.rpc("my_group_bookings").then((r) => r, () => ({ data: null, error: true })),
        /* who has said they will not be at a group lesson — the coach's
           own lessons, a member's own, an adult's junior's. A project
           without the table answers with an error and nobody is out. */
        supabase.from("group_absences").select("booking_id, player_id").then((r) => r, () => ({ data: null, error: true })),
        /* the import: probed once, then read on every load */
        !importProbed.current ? supabase.rpc("import_lessons", { p_id: null, p_lessons: null, p_done: null }).then((r) => r, () => ({ data: null, error: { code: "PGRST202" } })) : null,
        canImportRef.current ? supabase.rpc("import_targets").then((r) => r, () => ({ data: null, error: true })) : null,
        canImportRef.current ? supabase.from("lesson_imports").select("*").then((r) => r, () => ({ data: null, error: true })) : null,
        /* every coach of this person, of the juniors they look after, and every player they coach (11 December);
           a project without the table answers an error that is not the network's, and has the one coach */
        supabase.from("player_coaches").select("player_id, coach_id, created_at").then((r) => r, () => ({ data: null, error: true })),
        /* the family's door (11 December): the asks this person made, and the ones waiting on the family they answer for;
           a project without the table answers an error that is not the network's, and has no door */
        supabase.from("family_requests").select("id, family_id, person_id, status, family_name, created_at").order("created_at").then((r) => r, () => ({ data: null, error: true })),
        /* parting ways (11 December): the people parted from, and the earlier lessons shared — a project whose SQL
           has not been re-run answers an error for both, and nothing of it is drawn */
        supabase.rpc("past_people").then((r) => r, () => ({ data: null, error: true })),
        supabase.from("lesson_shares").select("lesson_id, coach_id, shared_by").then((r) => r, () => ({ data: null, error: true })),
        /* THE SIXTEEN STEP (11 December, growing up): the answers on every row this person reads — a junior's own, an
           adult's juniors', a coach's junior players' — read apart from the people so a project without the columns
           (42703) loses nothing else; never named in the people's own list */
        supabase.from("profiles").select("id, self_ok_at, self_ok_by, self_no_at, self_no_by, self_asked_at").then((r) => r, () => ({ data: null, error: true })),
      ]);
      answered = true;

      if (stale()) return;
      /* A LOAD IS WHOLE OR IT IS NOT A LOAD (5 December). A radio waking up
         drops some requests and not others, and only the two anchors were
         asked about: a return to the front on which the bookings read alone
         was dropped emptied the Diary — every `x.data || []` below reads a
         dropped request as "nothing there" — and wrote that over the kept
         copy too; a first load that lost only its lessons opened on an
         account with none. Any of the reads everything is drawn from
         failing for want of a network is the network gone: the screen (or
         the kept copy) stays, Offline is said, and the one retry follows. */
      const dropped = [pRes, lRes, dRes, tRes, sRes, bRes, cRes, rRes, prRes, mRes, rvRes, fRes, qRes, nRes, aRes, pcRes, stRes].some(netErr);
      if (loadedOnce.current && dropped) { lostNetwork(); return; }
      if (dropped) {
        if (await useSnapshot()) { lostNetwork(); return; }
        throw new Error("No connection");
      }
      /* a reload the database refused (not the network): the state on
         the screen is the last good one and stays */
      if (loadedOnce.current && (pRes.error || lRes.error)) return;
      /* …and a FIRST load it refused says what it said (the gate's page, with Try again): it went on with
         nothing — an empty roster, no lessons — as though the account held none, and kept that as the copy */
      if (pRes.error || lRes.error) throw new Error((pRes.error || lRes.error).message || "Couldn't load your data.");
      setOffline(false);

      /* the step's answers on each row they belong to (none where the project has no such columns) */
      const stepRows = stRes && !stRes.error && Array.isArray(stRes.data) ? stRes.data : null;
      setCanStep(!!stepRows);
      const stepById = new Map((stepRows || []).map((r) => [r.id, r]));
      const withStep = (x) => (x && stepById.has(x.id) ? { ...x, ...stepById.get(x.id) } : x);
      const people = (pRes.data || []).map(withStep);
      /* THE PEOPLE PARTED FROM (11 December): their rows are no longer the reader's to read, so past_people() hands
         back the name, the picture and the sport the lessons between them carry. They name a lesson, a booking or a
         thread like anybody else, marked `former`, and never join a roster or a family. */
      const pastRows = ppRes && !ppRes.error && Array.isArray(ppRes.data) ? ppRes.data : null;
      setCanPart(!!pastRows);
      const formerPeople = [];
      { const known = new Set(people.map((x) => x.id));
        (pastRows || []).forEach((r) => { if (!r || !r.id || known.has(r.id)) return; known.add(r.id);
          formerPeople.push({ id: r.id, name: r.name || "", role: r.id === r.coach_id ? "coach" : "player", sport: r.sport || null, avatar_path: r.avatar_path || null, former: true }); }); }
      setPastPeople((pastRows || []).map((r) => ({ id: r.id, name: r.name || "", avatarPath: r.avatar_path || null, sport: r.sport || null, endedAt: r.ended_at || null,
        byMe: !!r.by_me, byCoach: !!r.by_coach, playerId: r.player_id, coachId: r.coach_id })));
      const shareRows = shRes && !shRes.error && Array.isArray(shRes.data) ? shRes.data : [];
      setShares(shareRows);
      const personOf = (id) => people.find((x) => x.id === id) || formerPeople.find((x) => x.id === id) || null;
      const firstNameOf = (id) => { const p = id ? personOf(id) : null; return p && p.name ? String(p.name).split(" ")[0] : null; };
      /* a junior's step, with whose the answers were, by first name */
      const stepFor = (x) => { const s = stepOf(x); return s ? { ...s, okByName: firstNameOf(s.okBy), noByName: firstNameOf(s.noBy) } : null; };

      /* the import's probe, the first time: anything but PGRST202 is yes, and the two reads follow at once */
      let ibRes = ibRes0;
      if (ipRes) {
        importProbed.current = true;
        const yes = !(ipRes.error && ipRes.error.code === "PGRST202");
        canImportRef.current = yes; setCanImport(yes);
        if (yes) {
          const [t2, b2] = await Promise.all([supabase.rpc("import_targets").then((r) => r, () => ({ data: null, error: true })),
                                              supabase.from("lesson_imports").select("*").then((r) => r, () => ({ data: null, error: true }))]);
          if (stale()) return;
          if (!t2.error) setImportTargets(t2.data || []);
          ibRes = b2;
        }
      } else if (itRes && !itRes.error) setImportTargets(itRes.data || []);
      const batchRows = ibRes && !ibRes.error ? (ibRes.data || []) : null;
      if (batchRows) setImports(batchRows.map((b) => ({ id: b.id, coachId: b.coach_id, playerId: b.player_id, importedBy: b.imported_by, removedBy: b.removed_by || null,
        status: b.status, lessons: b.lessons || 0, files: b.files || 0, firstDay: b.first_day || null, lastDay: b.last_day || null, sport: b.sport || null,
        createdAt: b.created_at, doneAt: b.done_at || null })));
      const batchOf = new Map((batchRows || []).map((b) => [b.id, b]));
      /* who imported a lesson, where it was not the coach: its batch's importer; a
         batch this person cannot read leaves the lesson day's sent_by (a practice
         day carries the player there, so it says nothing) */
      const importerOf = (r) => {
        const b = r.import_id ? batchOf.get(r.import_id) : null;
        if (b) return b.imported_by && b.imported_by !== r.coach_id ? b.imported_by : null;
        return r.kind === "practice" ? null : (r.sent_by || null);
      };

      /* A group lesson carries a name, not a player, so who was there is
         a table of its own. A project whose nosca.sql predates it simply
         answers with an error, and every lesson keeps an empty list —
         the app then behaves exactly as it did before. */
      const attendeesBy = {};
      if (!aRes.error) {
        (aRes.data || []).forEach((a) => {
          (attendeesBy[a.lesson_id] = attendeesBy[a.lesson_id] || []).push(a.player_id);
        });
      }
      const wasAt = (l, pid) => l.player_id === pid || (attendeesBy[l.id] || []).includes(pid);

      /* Fetch our own row directly — the general people list only
         contains rows RLS lets us see (our players, our coach), and
         our own row may not be in it when we have no connections yet.
         A direct .eq("id", profile.id) always works. */
      const { data: mineRow } = await supabase.from("profiles")
        .select("id, name, role, sport, invite_code, coach_id, family_id, account_type, date_of_birth, avatar_path, bio, club, phone")
        .eq("id", profile.id)
        .maybeSingle();
      if (stale()) return;
      const mine = withStep(mineRow);
      /* a signed-in person's own row always comes back; a reload without it is not a load */
      if (loadedOnce.current && !mine) return;
      setMe(mine || null);
      setInviteCode(mine?.invite_code || null);
      /* the first coach is the profile's own coach_id, the rest rows of player_coaches; the coach in use is the one
         kept on the phone while it is still one of them, else the first */
      const linkRows = pcRes && !pcRes.error ? (pcRes.data || []) : null;
      setMultiCoach(!!linkRows);
      const coachIdsOf = (pid, first) => [...new Set([first, ...(linkRows || []).filter((r) => r.player_id === pid)
        .sort((a, b) => String(a.created_at || "").localeCompare(String(b.created_at || ""))).map((r) => r.coach_id)].filter(Boolean))];
      const myCoachIds = mine ? coachIdsOf(profile.id, mine.coach_id || null) : [];
      const wanted = activeCoachRef.current;
      const active = wanted && myCoachIds.includes(wanted) ? wanted : ((mine && mine.coach_id) || myCoachIds[0] || null);
      if (active !== activeCoachRef.current) { activeCoachRef.current = active; setActiveCoachState(active); }
      if (mine) setLinks({ coach: active, family: mine.family_id || null, coaches: myCoachIds });
      const coachedSet = new Set([...people.filter((x) => x.coach_id === profile.id).map((x) => x.id),
                                  ...(linkRows || []).filter((r) => r.coach_id === profile.id).map((r) => r.player_id)]);
      setCoachedIds([...coachedSet]);
      /* who this person looks after: the family's juniors, if they are an adult of it (adult_by: never a graduate
         still marked junior in the minutes before the morning's job) */
      const iLookAfter = mine ? adultBy(mine) : true;

      /* The family: its row (security lets only members read it) and
         everyone in it, each marked adult or junior by their own row.
         An adult's dependants are the juniors; a junior has none. A
         junior carries their sixteen step (`step`) and whether they book
         and message for themselves now (`managesSelf`). */
      const famRow = (fRes.data || []).find((f) => f.id === mine?.family_id) || null;
      const members = famRow ? people.filter((x) => x.family_id === famRow.id).map((x) => ({
        id: x.id, name: x.name, sport: x.sport || null, dateOfBirth: x.date_of_birth || null,
        junior: juniorRow(x), adult: adultBy(x), me: x.id === profile.id, avatarPath: x.avatar_path || null,
        coachId: x.coach_id || null, coachName: (personOf(x.coach_id) || {}).name || null, role: x.role,
        step: stepFor(x), managesSelf: managesSelfBy(x),
      })) : [];
      const creator = famRow ? personOf(famRow.created_by) : null;
      setFamily(famRow ? {
        id: famRow.id, code: famRow.code, name: famRow.name || null,
        displayName: famRow.name || (creator ? `${creator.name.split(" ")[0]}'s family` : "Your family"),
        members: members.sort((a, b) => (a.junior === b.junior ? a.name.localeCompare(b.name) : a.junior ? 1 : -1)),
      } : null);
      const kids = iLookAfter ? members.filter((m) => m.junior && !m.me) : [];
      /* every coach a junior has now, for the adult's way to leave one for them, or to share their earlier lessons
         with one (parting ways, 11 December): the child's screen → the coach → Leave */
      kids.forEach((k) => { k.coaches = coachIdsOf(k.id, k.coachId).map((cid) => { const c = personOf(cid) || {};
        return { id: cid, name: c.name || null, sport: c.sport || null, club: c.club || null, avatarPath: c.avatar_path || null }; }); });
      setDependants(kids);
      /* THE FAMILY'S DOOR: the read the network dropped keeps what the screen had; a project without the table has none */
      if (frRes && !netErr(frRes)) {
        const askRows = frRes.error ? null : (frRes.data || []);
        setFamilyDoor(!!askRows);
        const open = (askRows || []).filter((r) => r.status === "pending");
        const own = open.find((r) => r.person_id === profile.id) || null;
        setFamilyAsk(own ? { id: own.id, familyId: own.family_id, name: own.family_name || "A family", at: own.created_at } : null);
        setFamilyAsks(open.filter((r) => r.person_id !== profile.id && famRow && r.family_id === famRow.id).map((r) => {
          const who = personOf(r.person_id) || {};
          return { id: r.id, personId: r.person_id, name: who.name || "Someone", avatarPath: who.avatar_path || null, at: r.created_at };
        }));
      }

      /* The hours a player can book into are their coach's, and the
         coach's preferences row is otherwise theirs alone — so this
         comes through a function that returns just that. An adult in a
         family asks the same for each junior they look after. */
      const busyRows = (r) => (r && !r.error && Array.isArray(r.data) ? r.data : []).map((b) => ({ date: b.booking_date, time: b.start_time, duration: b.duration }));
      if (!isCoach && linkRows && myCoachIds.length > 1) {
        /* each coach's hours and taken times, so a swap is instant */
        const got = await Promise.all(myCoachIds.map((cid) => Promise.all([supabase.rpc("coach_availability", { p_coach: cid }), supabase.rpc("coach_busy_slots", { p_coach: cid })])));
        if (stale()) return;
        const hb = Object.fromEntries(myCoachIds.map((cid, i) => [cid, got[i][0].error ? {} : (got[i][0].data || {})]));
        const bb = Object.fromEntries(myCoachIds.map((cid, i) => [cid, busyRows(got[i][1])]));
        setHoursByCoach(hb); setBusyByCoach(bb);
        setCoachAvailability(hb[active] || {}); setBusySlots(bb[active] || []);
      } else if (!isCoach) {
        const [{ data: hours, error: hoursErr }, busy] = await Promise.all([supabase.rpc("coach_availability"), supabase.rpc("coach_busy_slots")]);
        if (stale()) return;
        setCoachAvailability(hoursErr ? {} : (hours || {}));
        setBusySlots(busyRows(busy));
        setHoursByCoach({}); setBusyByCoach({});
      }
      const withCoach = kids.filter((k) => k.coachId);
      if (withCoach.length) {
        const [got, busy] = await Promise.all([
          Promise.all(withCoach.map((k) => supabase.rpc("coach_availability", { p_player: k.id }))),
          Promise.all(withCoach.map((k) => supabase.rpc("coach_busy_slots", { p_player: k.id }))),
        ]);
        if (stale()) return;
        setHoursByPlayer(Object.fromEntries(withCoach.map((k, i) => [k.id, (got[i] && !got[i].error && got[i].data) || {}])));
        setBusyByPlayer(Object.fromEntries(withCoach.map((k, i) => [k.id, busyRows(busy[i])])));
      } else {
        setHoursByPlayer({});
        setBusyByPlayer({});
      }

      /* A player needs their coach's real name. Row-level security means
         the coach's own row is visible to them, so it comes back here.
         Looked up by the id on their own row, not "any coach in the
         list" — a family member's coach can be visible too. */
      const theCoach = active ? personOf(active) : null;
      setCoaches(myCoachIds.map(personOf).filter(Boolean).map((c) => ({ id: c.id, name: c.name, sport: c.sport || null, avatarPath: c.avatar_path || null, bio: c.bio || null, club: c.club || null })));
      setCoachName(theCoach?.name || null);
      setCoachSport(theCoach?.sport || null);
      setCoach(theCoach ? { id: theCoach.id, name: theCoach.name, sport: theCoach.sport || null, avatarPath: theCoach.avatar_path || null, bio: theCoach.bio || null, club: theCoach.club || null } : null);
      /* `coached`: this person is coached by the account now — a player on the roster, or a coach who takes lessons */
      setPeople([...people.map((x) => ({ id: x.id, name: x.name, role: x.role, avatarPath: x.avatar_path || null, coached: coachedSet.has(x.id) })),
                 ...formerPeople.map((x) => ({ id: x.id, name: x.name, role: x.role, avatarPath: x.avatar_path, coached: false, former: true }))]);
      /* every coach a player (this person, or a junior they look after) has now — a drill, a thread line or a lesson
         from anybody else is from a coach they have parted from */
      const coachesNowOf = (pid) => coachIdsOf(pid, pid === profile.id ? (mine ? mine.coach_id : null) : ((personOf(pid) || {}).coach_id || null));

      /* Requests: the ones waiting on this coach, with who is asking;
         or, for a player, the one they have out, with who they asked. */
      const allReq = qRes.data || [];
      setRequests(allReq.filter((r) => r.coach_id === profile.id && r.status === "pending").map((r) => {
        const who = personOf(r.player_id) || {};
        return { id: r.id, playerId: r.player_id, name: who.name || "Someone", sport: who.sport || null,
                 junior: who.id ? juniorRow(who) : false, dateOfBirth: who.date_of_birth || null, createdAt: r.created_at,
                 when: (() => { const d = new Date(r.created_at); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; })() };
      }));
      const out = allReq.find((r) => r.player_id === profile.id && r.status === "pending") || null;
      const asked = out ? personOf(out.coach_id) : null;
      setMyRequest(out ? { id: out.id, coachId: out.coach_id, coachName: asked?.name || "your coach", sport: asked?.sport || null, createdAt: out.created_at } : null);
      /* the last answer, so the home screen can say "declined" once */
      const lastAnswer = allReq.find((r) => r.player_id === profile.id && r.status === "declined") || null;
      setDeclinedBy(lastAnswer && !out ? ((personOf(lastAnswer.coach_id) || {}).name || null) : null);

      setNotifications((nRes.data || []).map(toNotification));

      /* the coach sees their players; a player sees only themselves. A coach's players are whoever they coach, by the
         links — a coach may also be somebody's player (join_coach), and a player who starts coaching (become_coach, 12
         December) stays on their own coach's roster: by role they dropped off it */
      const players = people.filter((x) => (isCoach ? coachedSet.has(x.id) && x.id !== profile.id : x.role === "player"));
      setRoster(players.map((p) => ({
        id: p.id,
        name: p.name,
        sport: p.sport || null,
        junior: juniorRow(p),
        /* a junior who books and messages for themselves now (the sixteen step, 11 December) */
        managesSelf: managesSelfBy(p),
        dateOfBirth: p.date_of_birth || null,
        avatarPath: p.avatar_path || null,
        /* the adults in a junior's family, so the coach knows who to speak to */
        guardians: juniorRow(p) && p.family_id
          ? people.filter((a) => a.family_id === p.family_id && a.id !== p.id && adultBy(a)).map((a) => a.name)
          : [],
        /* their private lessons AND the group sessions they were marked
           at — the coach's count and the player's own must agree */
        /* a coach counts the lessons they taught: an earlier lesson a player shared (11 December) is read, never counted */
        lessons: (lRes.data || []).filter((l) => wasAt(l, p.id) && (!isCoach || l.coach_id === profile.id)).length,
        lastLesson: (lRes.data || []).filter((l) => wasAt(l, p.id) && (!isCoach || l.coach_id === profile.id)).map((l) => l.lesson_date).sort().pop() || null,
        since: (() => { const d = new Date(p.created_at); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; })(),
      })));

      lessonsWhole.current = !lRes.partial;
      /* EARLIER LESSONS (11 December): a lesson a player shared with this coach — taught by somebody else, read only —
         is `earlier`; a lesson of this person's own (or a junior's) carries the coaches it is shared with */
      const sharedToMe = new Set(shareRows.filter((s) => s.coach_id === profile.id).map((s) => s.lesson_id));
      const sharedBy = {};
      shareRows.forEach((s) => { (sharedBy[s.lesson_id] = sharedBy[s.lesson_id] || []).push(s.coach_id); });
      setLessons((lRes.data || []).map((r) => {
        const l = toLesson(r, attendeesBy[r.id] || []);
        if (sharedToMe.has(r.id) && r.coach_id !== profile.id) l.earlier = true;
        if (sharedBy[r.id]) l.sharedWith = sharedBy[r.id];
        /* who imported it, where it was not the coach: the provenance line
           ("Imported by Orla") every surface prints for a player's or a
           parent's import. sent_by is the importer on a lesson day; a
           practice day carries the player, and its batch says who. */
        if (l.imported) {
          const by = importerOf(r);
          l.importedBy = by; l.importedByName = by ? ((personOf(by) || {}).name || null) : null;
        }
        return l;
      }));
      /* a drill from a coach the player has parted from leaves the to-do list (All drills keeps it, and its reminder
         stops in the database): `ended`. Only where the project carries parting — an older one knows nothing of it */
      setDrills((dRes.data || []).map((d) => ({ id: d.id, t: d.title, done: d.done, playerId: d.player_id, coachId: d.coach_id, createdAt: d.created_at, due: d.due || null,
        ...(pastRows && !isCoach && d.coach_id !== profile.id && !coachesNowOf(d.player_id).includes(d.coach_id) ? { ended: true } : {}) })));
      /* does this project's drills table carry a day yet? One probe a
         session; a project whose SQL has not been re-run answers 42703
         and the app sets no day rather than failing the whole write */
      if (!dueProbed.current) {
        dueProbed.current = true;
        supabase.from("drills").select("due").limit(1).then((pr) => setDrillsDue(!pr.error)).catch(() => setDrillsDue(false));
      }
      /* and whether a player may send a clip: the same one probe */
      if (!clipProbed.current) {
        clipProbed.current = true;
        supabase.from("lessons").select("sent_by").limit(1).then((pr) => setCanSendClip(!pr.error)).catch(() => setCanSendClip(false));
      }
      /* and the reminder hour: the same one probe, the same quiet no */
      if (!reminderProbed.current) {
        reminderProbed.current = true;
        supabase.from("preferences").select("reminder_time").limit(1).then((pr) => setReminderOn(!pr.error)).catch(() => setReminderOn(false));
      }
      /* the cancel reason travels only once the column exists; before
         that a cancel is the status alone and the sheet does not promise
         the reason */
      if (!reasonProbed.current) {
        reasonProbed.current = true;
        supabase.from("bookings").select("cancel_reason").limit(1).then((pr) => setCancelReasons(!pr.error)).catch(() => setCancelReasons(false));
        supabase.from("bookings").select("note").limit(1).then((pr) => setBookingNotes(!pr.error)).catch(() => setBookingNotes(false));
      }
      /* a run's lessons carry the run once the column exists; before
         that End finds them by the run's own weekday and time */
      /* a member out of one group lesson: offered only once the table exists */
      if (!rsvpProbed.current) {
        rsvpProbed.current = true;
        supabase.from("group_absences").select("booking_id").limit(1).then((pr) => setCanRsvp(!pr.error)).catch(() => setCanRsvp(false));
      }
      /* a lesson moved in one write, both sides: offered only once the
         function exists — asked with nothing it answers null and raises
         nothing (a refusal was a 400 in the console on every page), and
         a project without it says PGRST202 */
      /* COACH ON NOSCA (12 December): offered only once the function exists — asked with nothing it answers null and
         changes nothing; a project without it says PGRST202. A coach is never asked: there is nothing to offer them */
      if (!coachTooProbed.current && !isCoach) {
        coachTooProbed.current = true;
        supabase.rpc("become_coach", { p_code: null, p_sport: null })
          .then((pr) => setCanCoachToo(!pr.error)).catch(() => setCanCoachToo(false));
      }
      if (!moveProbed.current) {
        moveProbed.current = true;
        supabase.rpc("lesson_delete", { p_lesson: null, p_on: true }).then((pr) => setCanDeleteForAll(!pr.error)).catch(() => setCanDeleteForAll(false));
        supabase.rpc("move_booking", { p_booking: null, p_date: null, p_time: null })
          .then((pr) => setCanMove(!(pr.error && pr.error.code === "PGRST202"))).catch(() => setCanMove(false));
      }
      if (!seriesProbed.current) {
        seriesProbed.current = true;
        supabase.from("bookings").select("recurring_id").limit(1).then((pr) => setSeriesLinks(!pr.error)).catch(() => setSeriesLinks(false));
      }
      /* `tips` carries no focus column, so focus stays null and every
         screen that shows it must check first. The date and the age DO
         exist — they were simply never derived, so a tip set in March
         read "Set this week". */
      setTips((tRes.data || []).map((t) => {
        const dt = new Date(t.created_at);
        return {
          id: t.id, title: t.title, body: t.body, focus: null,
          playerId: t.player_id, coachId: t.coach_id, createdAt: t.created_at,
          date: `${String(dt.getDate()).padStart(2, "0")} ${MONTHS[dt.getMonth()]}`,
          weeksAgo: Math.max(0, Math.floor((Date.now() - dt.getTime()) / (7 * 86400000))),
        };
      }));

      /* attendance: keyed the way the interface expects */
      const sessions = sRes.data || [];
      if (sessions.length) {
        const { data: marks } = await supabase
          .from("attendance_marks")
          .select("session_id, player_id, state");
        if (stale()) return;
        const byId = Object.fromEntries(sessions.map((s) => [s.id, s]));
        const out = {}, days = {}, byDay = {};
        (marks || []).forEach((mk) => {
          const s = byId[mk.session_id];
          if (!s) return;
          const key = registerKey(s.label, s.session_date);
          out[key] = out[key] || {}; days[key] = s.session_date;
          /* KEYED BY PLAYER ID. Keyed by display name, two players called
             the same thing wrote into one entry and the second one had
             no record at all. */
          out[key][mk.player_id] = mk.state;
          /* the same marks keyed by the whole day — "2026-06-14|Summer clinic" —
             so a lesson of 14 June 2024 never takes this June's register */
          const dk = `${s.session_date}|${s.label}`;
          (byDay[dk] = byDay[dk] || {})[mk.player_id] = mk.state;
        });
        setRegisters(out); setRegisterDays(days); setRegistersByDay(byDay);
      } else {
        setRegisters({}); setRegistersByDay({});
      }

      /* ---- diary, competitions, recurring, preferences ---- */
      /* somebody parted from keeps their name on a booking and a thread (11 December) */
      const nameOf = Object.fromEntries([...formerPeople, ...people].map((p) => [p.id, p.name]));

      /* The diary is keyed "month-day" to match how the agenda looks it
         up, which carries no year — so only the rolling window the diary
         can actually show goes in. Without that, last March's lesson
         made next March's date read as booked and hid a free slot. */
      const byDay = {};
      const dayMs = 86400000;
      /* 320 days wide, so no two dates in it can share a month and day */
      const from = new Date(Date.now() - 120 * dayMs), to = new Date(Date.now() + 200 * dayMs);
      const inWindow = (iso) => {
        const [y, m, d] = String(iso || "").split("-").map(Number);
        if (!y) return false;
        const dt = new Date(y, m - 1, d);
        return dt >= from && dt <= to;
      };
      /* booking id to the members of this household it is for */
      const groupMine = {};
      ((gmRes && !gmRes.error && gmRes.data) || []).forEach((r) => { (groupMine[r.booking_id] = groupMine[r.booking_id] || []).push(r.player_id); });
      /* only somebody this person can name: a member who said Not going
         and has since left the coach keeps a row the coach can read, and
         an id with no name would be counted under a block naming nobody */
      const outBy = {};
      ((gaRes && !gaRes.error && gaRes.data) || []).filter((r) => nameOf[r.player_id]).forEach((r) => { (outBy[r.booking_id] = outBy[r.booking_id] || []).push(r.player_id); });
      (bRes.data || []).filter((b) => inWindow(b.booking_date)).forEach((b) => {
        const [by, bm, bd] = String(b.booking_date).split("-").map(Number);
        const dt = new Date(by, bm - 1, bd);
        const key = `${bm}-${String(bd).padStart(2, "0")}`;
        (byDay[key] = byDay[key] || []).push({
          id: b.id,
          coachId: b.coach_id,
          time: b.start_time,
          who: b.group_name || nameOf[b.player_id] || "—",
          /* "Group", never "Group ·" — the template left its dot on every
             live group, and a wrapped line read "Group ·" alone */
          kind: b.kind === "group" ? "Group" : "Private",
          group: b.kind === "group",
          groupName: b.group_name || null,
          /* who in this household a group booking is for — only where
             my_group_bookings() said so. Never "members": the register
             reads a booking's members as its roll, and an empty list
             emptied every register in the diary. */
          ...(groupMine[b.id] ? { forIds: groupMine[b.id] } : {}),
          /* who said they will not be there — never "members" either */
          ...(outBy[b.id] ? { outIds: outBy[b.id], outNames: outBy[b.id].map((id) => nameOf[id]) } : {}),
          playerId: b.player_id || null,
          status: b.status,
          duration: b.duration,
          note: b.note || null,
          date: b.booking_date,
          m: dt.getMonth() + 1,
          d: dt.getDate(),
        });
      });
      setBookings(byDay);

      /* whole days from local midnight, so "tomorrow" is 1 all evening
         and something that has been and gone reads negative rather than
         sitting at zero forever */
      const now0 = new Date();
      const midnight = new Date(now0.getFullYear(), now0.getMonth(), now0.getDate());
      setCompetitions((cRes.data || []).map((c) => {
        const [cy, cm, cd] = String(c.event_date || "").split("-").map(Number);
        const dt = cy ? new Date(cy, cm - 1, cd) : new Date(c.event_date);
        const days = Math.round((dt - midnight) / 86400000);
        return {
          id: c.id,
          name: c.name,
          kind: c.kind,
          venue: c.venue,
          days,
          past: days < 0,
          date: `${String(dt.getDate()).padStart(2, "0")} ${MONTHS[dt.getMonth()]}`,
          iso: c.event_date || null,                // the day itself, for a screen that names it
          mine: !c.player_id,                       // the coach's own
          playerId: c.player_id,
        };
      }));

      setRecurring((rRes.data || []).map((r) => ({
        id: r.id,
        coachId: r.coach_id,
        who: r.group_name || nameOf[r.player_id] || "—",
        playerId: r.player_id || null,
        groupName: r.group_name || null,
        /* the database counts Sunday as 0; the interface counts Monday
           as 0 — both are carried so neither side has to convert */
        weekday: r.weekday,
        day: (r.weekday + 6) % 7,
        dayName: DAY_NAMES[r.weekday],
        time: r.start_time,
        freq: r.cadence,
        every: r.cadence === "fortnightly" ? "Fortnightly"
             : r.cadence === "monthly" ? "Monthly" : "Weekly",
        until: r.until_date || null,
        ended: false,
      })));

      /* One thread per player, newest last, so a screen can render it
         as a conversation without further work. */
      /* A THREAD WITH SOMEBODY PARTED FROM IS CLOSED, AND STAYS READABLE (11 December). On the player's side (their
         own thread, or a junior's they look after) the lines with a coach they no longer have are a thread of their
         own, keyed "<player>~<coach>" — they mixed into the thread with the coach the player has now and read as that
         coach's — and on the coach's side the thread with a player who has gone is closed where it stands. A closed
         thread carries how it ended (the ended link: when, and who) and takes no new line. */
      const kidIds = new Set(kids.map((k) => k.id));
      const endedRow = (pid, cid) => (pastRows || []).find((r) => r.player_id === pid && r.coach_id === cid) || null;
      const closedOf = (pid, cid) => { const r = endedRow(pid, cid); return { playerId: pid, coachId: cid, endedAt: r ? r.ended_at : null, byCoach: !!(r && r.by_coach), byMe: !!(r && r.by_me) }; };
      const keyOf = (msg) => (pastRows && msg.coach_id !== profile.id && (msg.player_id === profile.id || kidIds.has(msg.player_id))
        && !coachesNowOf(msg.player_id).includes(msg.coach_id) ? `${msg.player_id}~${msg.coach_id}` : msg.player_id);
      const byPlayer = {};
      (mRes.data || []).forEach((msg) => {
        (byPlayer[keyOf(msg)] = byPlayer[keyOf(msg)] || []).push({
          id: msg.id,
          body: msg.body,
          mine: msg.sender_id === profile.id,
          /* who wrote it: the coach, the player, or an adult in the
             player's family writing on their behalf. A parent's message
             must never read as the child's, or as the coach's. */
          senderId: msg.sender_id,
          /* their name as the line was written (messages.sender_name, 11 December): a parent's line keeps the
             parent's name once a junior is 18 and the reader may no longer read that parent's row */
          senderName: msg.sender_name || null,
          /* whose thread it is in: a player may have more than one coach (11 December) */
          coachId: msg.coach_id,
          fromCoach: msg.sender_id === msg.coach_id,
          at: clock(new Date(msg.created_at)),
          /* the day it was sent, so a thread can put a divider between
             one day and the next rather than saying "Today" over
             everything ever written */
          iso: msg.created_at,
          /* a line that carries a lesson — "Sent a clip" — opens it */
          lessonId: msg.lesson_id || null,
          unread: !msg.read_at && msg.sender_id !== profile.id,
          /* when the other side opened it — "Seen" under my last line */
          readAt: msg.read_at || null,
        });
      });
      setThreads(Object.entries(byPlayer).map(([key, msgs]) => {
        const [pid, apart] = key.split("~");
        const cid = apart || (mRes.data || []).find((m) => m.player_id === pid)?.coach_id || null;
        /* closed: a former coach's lines on the player's side, or the coach's thread with a player who has gone */
        const closed = apart ? closedOf(pid, apart) : (pastRows && isCoach && pid !== profile.id && !coachedSet.has(pid) ? closedOf(pid, profile.id) : null);
        return {
          key,
          playerId: pid,
          coachId: cid,
          who: nameOf[pid] || "—",
          coachName: cid ? (nameOf[cid] || null) : null,
          closed,
          messages: msgs,
          unread: msgs.filter((x) => x.unread).length,
          last: msgs[msgs.length - 1]?.body || "",
          /* when the last thing was said. The Chat list rendered an empty
             string here, so every real conversation sat with no time
             against it. */
          when: msgs.length ? relTime(msgs[msgs.length - 1].iso) : "",
        };
      }));

      setPrefs(prRes.data || null);

    /* The coach's standing (an average of everyone who's reviewed
       them), and — for a player — whichever review is their own, so
       the profile screen can show "you already said this" rather than
       a blank form. */
    /* a player with more than one coach reads their review of the coach in use (11 December) */
    const allReviews = (rvRes.data || []).filter((r) => isCoach || !(linkRows && myCoachIds.length > 1) || r.coach_id === active);
    setReviews(allReviews
      .slice()
      .sort((a, b) => (a.created_at < b.created_at ? 1 : -1))
      .map((r) => ({
        id: r.id, rating: r.rating, comment: r.comment || "",
        playerId: r.player_id,
        who: nameOf[r.player_id] || "—",
        when: (() => { const d = new Date(r.created_at); return `${MONTHS[d.getMonth()]} ${d.getFullYear()}`; })(),
      })));
    setReviewSummary(
      allReviews.length
        ? { count: allReviews.length, average: allReviews.reduce((s, r) => s + r.rating, 0) / allReviews.length }
        : null
    );
    setMyReview(!isCoach ? (allReviews.find((r) => r.player_id === profile.id) || null) : null);
    loadedOnce.current = true; retryUsed.current = false;
    if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; }
    setGoodAt(Date.now());
    } catch (e) {
      answered = true;
      /* Whatever went wrong — a missing table because a migration
         wasn't run, a network failure, anything — the app must be told,
         not left spinning forever with no way out. */
      setLoadError(e && e.message ? e.message : "Couldn't load your data.");
    } finally {
      /* a superseded load leaves the loading screen to the one that superseded it */
      if (!stale()) setLoading(false);
    }
  /* Keyed on the id, not the profile object: the sign-in context hands
     out a new object on every refresh, and reloading all of this each
     time would be wasted work — every write already reloads itself. */
  }, [profile?.id, isCoach]);

  useEffect(() => { load(); }, [load]);

  /* THE SIGN-IN RENEWED WHILE THE APP SAT ON ITS KEPT COPY (5 December). Opened with no network after the
     hour-long token had run out, the app stands on the copy and the sign-in the phone holds; the renewal lands
     by the library's own clock some time after the network is back, and nothing else would ask the server again
     before the next return to the front. The load the spent token could not make is made then. */
  const offlineNow = useRef(false); offlineNow.current = offline;
  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((event) => { if (event === "TOKEN_REFRESHED" && offlineNow.current) setTimeout(() => load(), 0); });
    return () => { try { sub.subscription.unsubscribe(); } catch (e) { /* gone already */ } };
  }, [load]);

  /* the copy for the plane: written after every good load, and only then */
  useEffect(() => {
    if (!goodAt || offline || !profile) return;
    putSnapshot(profile.id, { roster, lessons, drills, tips, registers, bookings, competitions, recurring, prefs, inviteCode, coachName, coachSport, coach, people,
                              family, dependants, hoursByPlayer, familyDoor, familyAsk, familyAsks, requests, myRequest, notifications, me, declinedBy, threads, reviewSummary, myReview, reviews,
                              coachAvailability, busySlots, busyByPlayer, links, multiCoach, coaches, hoursByCoach, busyByCoach, coachedIds,
                              pastPeople, canPart, shares, canStep }).catch(() => {});
  }, [goodAt]);
  /* BACK TO THE FRONT: LOAD AGAIN. A phone that was put away kept no
     socket — the browser throttles the heartbeat in the background and
     then closes the connection, and a channel that rejoins is told
     nothing of what it missed — so a lesson booked, a request made or a
     group's members changed while the app was away stayed off the
     screen until the next event or a fresh open; a member's Diary never
     saw the clinic they had been added to. Every return to the front
     (visibilitychange to visible, pageshow, focus) loads the data again,
     at most once in RETURN_GAP_MS — a flick between apps is not a day
     away — and never while the phone says it is offline: the network
     coming back (`online`) is a return of its own, loads whatever the
     offline return skipped, and is not held to the gap; nor is a
     return while the app sits on its kept copy. The way TanStack Query
     refetches on window focus by default; nothing is shown for it, the
     screen is simply right. */
  const returnedAt = useRef(0);
  useEffect(() => {
    if (typeof document === "undefined" || typeof window === "undefined") return undefined;
    returnedAt.current = Date.now();
    const back = (ev) => {
      const network = !!(ev && ev.type === "online");
      if (!network && document.visibilityState !== "visible") return;
      if (typeof navigator !== "undefined" && navigator.onLine === false) return;
      const now = Date.now();
      /* on the kept copy every return loads, but the three events one return fires are one load */
      if (!network && now - returnedAt.current < (offlineRef.current ? 2000 : RETURN_GAP_MS)) return;
      returnedAt.current = now;
      load();
    };
    document.addEventListener("visibilitychange", back);
    window.addEventListener("pageshow", back);
    window.addEventListener("focus", back);
    window.addEventListener("online", back);
    return () => { document.removeEventListener("visibilitychange", back); window.removeEventListener("pageshow", back); window.removeEventListener("focus", back); window.removeEventListener("online", back);
                   if (retryTimer.current) { clearTimeout(retryTimer.current); retryTimer.current = null; } };
  }, [load]);

  /* ---------------- writes ---------------- */

  /* What happened to every file attached to any lesson this session —
     shown on the burst, on Today and on the lesson until each one is in
     or given up on.
     { items: [{ key, lessonId, name, size, status: uploading|done|failed, error }] } */
  const [uploads, setUploads] = useState(null);
  const pendingFiles = useRef(new Map());        // name -> File, for Retry

  const uploadOne = async (lessonId, f) => {
    const name = safeName(f.name);
    /* THE PATH MUST BE UNIQUE PER FILE, NOT PER BATCH.
       Promise.all runs every uploadOne body synchronously up to its
       first await, so every file in one publish read the SAME
       Date.now(). The path then differed only by filename — and an
       iPhone names every camera capture "image.jpg" or "video.mp4".
       Three clips recorded in the wizard became three identical paths;
       upsert:false let the first win and 409'd the rest, so exactly one
       clip reached the lesson. That is the "only one video uploaded"
       everyone kept seeing. A per-file token removes the collision
       whatever the files are called. */
    /* ONE PATH A FILE, FOR EVERY TRY (5 December). A retry used to take a
       new path, so a file that had gone up and lost only its answer — or
       its row — went up a second time beside itself. The path is the
       file's own now, kept with it in the outbox; a later try first asks
       whether its row is already there, and a path the bucket already
       holds is that same file, landed, with only the row left to write. */
    const path = f.__noscaPath || (f.__noscaPath = `${profile.id}/${lessonId}/${Date.now()}-${token()}-${name}`);
    if (f.size > MAX_UPLOAD_MB * 1048576) {
      return { error: `${mb(f.size)} — the limit is ${MAX_UPLOAD_MB} MB. Trim the clip and try again.` };
    }
    const again = !!f.__noscaTried; f.__noscaTried = true;
    if (again) {
      const { data: there } = await supabase.from("lesson_media").select("id").eq("storage_path", path).limit(1);
      if (there && there.length) return {};
    }
    /* THE POSTER, MADE WHILE THE CLIP GOES UP (posters.js): a frame near
       the start that is not black, 480 on the long side, onto this phone
       at once — so the row has its picture before the clip has landed —
       and up beside the clip as <path>.jpg once it has. It never holds the
       clip back and a failure of its own is never said. */
    const kindOf = (f.type || "").startsWith("video") ? "video" : (f.type || "").startsWith("image") ? "photo" : null;
    if (kindOf && !f.__noscaPoster) f.__noscaPoster = makePoster(f, kindOf);
    const poster = kindOf ? f.__noscaPoster.then((b) => { if (b) keepPoster(path, lessonId, b); return b; }).catch(() => null) : null;
    const { error: upErr } = await supabase.storage.from("media").upload(path, f, {
      contentType: f.type || undefined, cacheControl: "3600", upsert: false,
    });
    const landedBefore = again && upErr && /already exists|duplicate|409/i.test(String(upErr.message || upErr.error || ""));
    if (upErr && !landedBefore) {
      const m = String(upErr.message || upErr.error || "");
      /* no room is asked first, as the import asks it (importUpload): "quota exceeded" was read as "exceeded",
         and a two-megabyte photo was told it was too big for the 50 MB limit */
      const why = /already exists|duplicate|409/i.test(m) ? "A file with that name is already on this lesson."
        : /quota|insufficient|storage is full|space/i.test(m) ? "Storage is full"
        : /exceeded|too large|413|maximum/i.test(m) ? `Too big for the storage limit (${MAX_UPLOAD_MB} MB).`
        : /network|fetch|load failed/i.test(m) ? "The connection dropped."
        : /not allowed|policy|row-level|403/i.test(m) ? "Nosca couldn't store this file. Tap Retry, and contact us if it fails again."
        : "The upload failed. Tap Retry to send it again.";
      /* the storage server's own words are for us, never the screen (the design audit, 10 December) */
      if (m) console.info("upload:", m);
      return { error: why };
    }
    const { error: rowErr } = await supabase.from("lesson_media").insert({
      lesson_id: lessonId,
      kind: f.type.startsWith("video") ? "video" : f.type.startsWith("audio") ? "audio" : "photo",
      storage_path: path,
    });
    if (rowErr) return { error: said(rowErr).message || "Uploaded, but couldn't be attached." };
    if (poster) poster.then((b) => { if (b) sharePoster(path, b); });
    return {};
  };

  /* Every file at once, each reporting for itself; the lesson exists
     before the first byte moves, so a failed clip never loses the
     write-up. Anything that fails stays listed with a reason and a
     Retry, rather than quietly vanishing.

     The list spans every lesson, not one. It used to be
     { lessonId, items }: logging a second lesson while the first was
     still uploading threw the first away, and when its files settled
     the write-back was skipped because the id had moved on — a failed
     clip disappeared with no message and no way to retry it. Each item
     now carries its own lesson and its own key. */
  const uploadFiles = async (lessonId, files) => {
    const list = (files || []).filter(Boolean);
    if (!list.length) return { failed: 0 };
    /* One key per FILE. Name and size are not unique — an iPhone hands
       back "image.jpg" for every capture — so two files could share a
       key and both report whatever the first one did. */
    const keys = list.map((f) => f.__noscaKey || (f.__noscaKey = `${lessonId}:${token()}`));
    list.forEach((f, i) => pendingFiles.current.set(keys[i], f));
    /* THE OUTBOX (5 December): each file is kept on the phone until it has
       landed — the lesson, its path and the file itself (offline.js). The
       files lived only in this tab's memory, so a reload, a dead battery
       or a phone that put the app away mid-upload left the lesson logged
       with no clip and nothing said; a clip filmed in the app was gone for
       good. The next open sends what is still here (the effect below). A
       phone that cannot keep it uploads as before. */
    list.forEach((f, i) => {
      if (f.__noscaKept || f.size > MAX_UPLOAD_MB * 1048576) return;
      f.__noscaKept = true;
      const path = f.__noscaPath || (f.__noscaPath = `${profile.id}/${lessonId}/${Date.now()}-${token()}-${safeName(f.name)}`);
      putOutbox({ key: keys[i], owner: profile.id, lessonId, path, name: f.name, type: f.type || "", size: f.size, blob: f, at: Date.now() }).catch(() => { f.__noscaKept = false; });
    });
    /* a retry re-lists only the files it retries; what already landed stays counted */
    const fresh = list.map((f, i) => ({ key: keys[i], lessonId, name: f.name, size: f.size, kind: (f.type || "").split("/")[0], status: "uploading", error: null }));
    setUploads((u) => ({ items: [...(((u && u.items) || []).filter((it) => !keys.includes(it.key))), ...fresh] }));
    /* one lock a file while it goes (where the browser has locks): a second tab opened meanwhile reads the same
       outbox, and sends only what nobody is sending */
    const results = await Promise.all(list.map((f, i) => withLock(`nosca-up-${keys[i]}`, () => uploadOne(lessonId, f)).catch((e) => ({ error: (e && e.message) || "The upload failed." }))));
    list.forEach((f, i) => { if (!results[i].error) { pendingFiles.current.delete(keys[i]); removeOutbox(keys[i]).catch(() => {}); } });
    setUploads((u) => {
      if (!u) return u;
      return { items: u.items.map((it) => {
        const i = keys.indexOf(it.key);
        if (i < 0) return it;                       // another lesson's file: leave it alone
        const r = results[i];
        return r.error ? { ...it, status: "failed", error: r.error } : { ...it, status: "done", error: null };
      }) };
    });
    const failed = results.filter((r) => r.error).length;
    mediaCache.current.delete(lessonId);
    await load();
    return { failed };
  };

  /* Everything that failed, wherever it failed, in one press — grouped
     so each lesson's files go up together. */
  const retryUploads = async () => {
    const u = uploads; if (!u || !u.items) return { failed: 0 };
    const byLesson = new Map();
    u.items.filter((it) => it.status === "failed").forEach((it) => {
      const f = pendingFiles.current.get(it.key);
      if (!f) return;
      if (!byLesson.has(it.lessonId)) byLesson.set(it.lessonId, []);
      byLesson.get(it.lessonId).push(f);
    });
    /* what failed before it had a file — a take that did not render — is
       re-run first, inside the tap, so a browser that wants a gesture
       for the sound has one */
    u.items.filter((it) => it.status === "failed" && externalRetry.current.has(it.key))
      .forEach((it) => { try { externalRetry.current.get(it.key)(); } catch (e) { /* said by the job */ } });
    if (!byLesson.size) return { failed: 0 };
    let failed = 0;
    for (const [id, again] of byLesson) {
      const r = await uploadFiles(id, again);
      failed += (r && r.failed) || 0;
    }
    return { failed };
  };
  /* Something made in the background — a mark-up take rendering off the
     screen — sits in the same list under its own key: making, then
     uploading once its file exists (the file carries the key, so the
     upload takes the row over), or failed with a Retry that re-runs it. */
  const externalRetry = useRef(new Map());
  const noteUpload = (key, patch) => setUploads((u) => {
    const items = (u && u.items) || [];
    const i = items.findIndex((x) => x.key === key);
    const next = i >= 0 ? items.map((x, k) => (k === i ? { ...x, ...patch } : x))
      : [...items, { key, lessonId: null, name: "", size: 0, kind: "video", status: "uploading", error: null, ...patch }];
    return { items: next };
  });
  const onUploadRetry = (key, fn) => { if (fn) externalRetry.current.set(key, fn); else externalRetry.current.delete(key); };
  const dismissUploads = () => {
    /* given up on by hand: off the phone too, or the next open would send it after all */
    ((uploads && uploads.items) || []).forEach((it) => { if (it.status !== "uploading") removeOutbox(it.key).catch(() => {}); });
    setUploads(null); pendingFiles.current.clear(); externalRetry.current.clear();
  };

  const logLesson = async ({ who, playerId, groupName, focus, subs, note, files, date, ratingRequested, attendeeIds }) => {
    const row = {
      coach_id: profile.id,
      player_id: groupName ? null : playerId,
      group_name: groupName || null,
      kind: groupName ? "group" : "private",
      focus,
      subs: subs || [],
      notes: note || null,
      ...(date ? { lesson_date: date } : {}),
    };
    /* Sent only when asked for, so a project whose nosca.sql predates
       the column still logs lessons; if the column is missing the
       lesson is written without the ask rather than not at all. */
    let res = await supabase.from("lessons").insert(ratingRequested ? { ...row, rating_requested: true } : row).select().single();
    if (res.error && ratingRequested && /rating_requested/.test(res.error.message || "")) {
      res = await supabase.from("lessons").insert(row).select().single();
    }
    const { data: lesson, error } = res;
    if (error) return { error: said(error) };

    /* WHO WAS THERE. A group lesson has no player_id, so without this
       the session counts for nobody: not on the coach's view of each
       player, and not in the players' own logs. Written from the same
       people the coach just picked. A project whose nosca.sql predates
       the table simply fails this insert and everything else stands. */
    const attendees = (attendeeIds || []).filter(Boolean);
    if (groupName && attendees.length) {
      await supabase.from("lesson_attendees")
        .insert(attendees.map((pid) => ({ lesson_id: lesson.id, player_id: pid })));
    }

    /* THE FILES FOLLOW; NOTHING WAITS ON THEM. The row is written, the
       screen moves on, and every file uploads behind the coach's back
       with its own status on Today (and a Retry) — Log it used to read
       "Logging…" until the last clip was in, which on a range is a
       minute of watching a button. */
    const n = (files || []).filter(Boolean).length;
    if (n) uploadFiles(lesson.id, files).catch(() => {});
    await load();
    return { lesson, uploading: n };
  };

  /* CHANGING A LESSON ALREADY LOGGED

     A coach mistypes a focus, or writes up the wrong day. The policies
     let the lesson's coach change and remove it, so this is the same
     call the write-up makes, on a row that already exists. .select()
     proves a row was really touched — an update the policy refuses
     comes back as success with nothing changed. */
  const updateLesson = async (id, { focus, subs, note, date, playerId, groupName } = {}) => {
    if (!id) return { error: { message: "No lesson to change." } };
    const patch = {};
    if (focus !== undefined) {
      const clean = (focus || "").trim();
      if (!clean) return { error: { message: "A lesson needs a focus." } };
      patch.focus = clean;
    }
    if (subs !== undefined) patch.subs = subs || [];
    if (note !== undefined) patch.notes = (note || "").trim() || null;
    if (date !== undefined && date) patch.lesson_date = date;
    if (playerId !== undefined || groupName !== undefined) {
      patch.player_id = groupName ? null : (playerId || null);
      patch.group_name = groupName || null;
      patch.kind = groupName ? "group" : "private";
    }
    if (!Object.keys(patch).length) return {};
    const { data: rows, error } = await supabase.from("lessons").update(patch).eq("id", id).select("id");
    if (error) return { error: { message: rpcMessage(said(error), "Couldn't save that lesson.") } };
    if (!rows || !rows.length) return { error: { message: "Couldn't change that lesson." } };
    mediaCache.current.delete(id);
    await load();
    return {};
  };

  /* A LESSON DELETED FOR BOTH SIDES, AND A COACH WHO ASKS FIRST. The
     player's delete (or an adult's for a junior) takes the lesson out of
     the coach's app too, and Restore brings it back for both; the coach's
     delete of a lesson with a player is an ask the player answers. Both
     are functions (lesson_delete, lesson_delete_ask): no policy lets a
     player write a lesson's row. */
  const binLessonForAll = async (id, on = true) => {
    if (!id) return {};
    const { error } = await supabase.rpc("lesson_delete", { p_lesson: id, p_on: !!on });
    if (error) return { error: { message: rpcMessage(error, "Couldn't delete that lesson for the coach.") } };
    await load();
    return {};
  };
  const askDeleteLesson = async (id, on = true) => {
    if (!id) return { error: { message: "No lesson to ask about." } };
    const { error } = await supabase.rpc("lesson_delete_ask", { p_lesson: id, p_on: !!on });
    if (error) return { error: { message: rpcMessage(error, "Couldn't ask for that.") } };
    await load();
    return {};
  };
  /* Removing a lesson takes its files with it. The paths are read
     first, but nothing is deleted from storage until the row is
     actually gone: a failed delete that had already wiped the files
     would leave the lesson on both people's screens with its clips
     destroyed. An orphaned file can be swept up later; footage cannot
     be brought back. */
  const deleteLesson = async (id) => {
    if (!id) return { error: { message: "No lesson to remove." } };
    const { data: media } = await supabase.from("lesson_media").select("storage_path").eq("lesson_id", id);
    /* an imported file is the sweep's (no client deletes under import/) */
    const paths = (media || []).map((m) => m.storage_path).filter((x) => x && !String(x).startsWith("import/"));
    const { data: rows, error } = await supabase.from("lessons").delete().eq("id", id).select("id");
    if (error) return { error: { message: rpcMessage(error, "Couldn't remove that lesson.") } };
    if (!rows || !rows.length) return { error: { message: "Couldn't remove that lesson." } };
    if (paths.length) { try { await supabase.storage.from("media").remove([...paths, ...paths.map(posterPathOf)]); } catch (e) { /* already gone */ } }
    mediaCache.current.delete(id);
    await load();
    return {};
  };

  /* One file off a lesson: the row and the file behind it. */
  const removeLessonMedia = async (lessonId, mediaId) => {
    const { data: row } = await supabase.from("lesson_media").select("storage_path").eq("id", mediaId).maybeSingle();
    const { data: rows, error } = await supabase.from("lesson_media").delete().eq("id", mediaId).select("id");
    if (error) return { error: { message: error.message } };
    if (!rows || !rows.length) return { error: { message: "Couldn't remove that file." } };
    /* an imported file is the sweep's to delete (no client deletes under
       import/): its row gone is the whole of it here, a refusal is success */
    if (row && row.storage_path && !String(row.storage_path).startsWith("import/")) { try { await supabase.storage.from("media").remove([row.storage_path, posterPathOf(row.storage_path)]); } catch (e) { /* already gone */ } }
    mediaCache.current.delete(lessonId);
    await load();
    return {};
  };

  /* More files onto a lesson already logged — the same upload path the
     write-up uses, with the same per-file status and Retry. */
  const addLessonMedia = async (lessonId, files) => uploadFiles(lessonId, files);

  /* WHAT WAS STILL ON ITS WAY UP WHEN THE APP WAS LAST CLOSED GOES UP NOW,
     once, after the first load has landed: every file the outbox still
     holds for this account, onto the lesson it was for, under the same
     strip and the same Retry as any upload. A file whose lesson has gone
     is let go; one this sitting is already sending, or another tab holds,
     is left to it. */
  const outboxAsked = useRef(false);
  useEffect(() => {
    if (!goodAt || outboxAsked.current || !profile) return;
    outboxAsked.current = true;
    (async () => {
      const rows = await listOutbox(profile.id);
      if (!rows.length) return;
      let held = new Set();
      try { if (navigator.locks && navigator.locks.query) held = new Set(((await navigator.locks.query()).held || []).map((l) => l.name)); } catch (e) { held = new Set(); }
      const by = new Map();
      rows.forEach((r) => {
        if (pendingFiles.current.has(r.key) || held.has(`nosca-up-${r.key}`)) return;
        if (!r.blob || !lessons.some((l) => l.id === r.lessonId)) { removeOutbox(r.key).catch(() => {}); return; }
        let f = r.blob;
        try { if (typeof File !== "undefined" && !(f instanceof File)) f = new File([r.blob], r.name || "file", { type: r.type || "" }); } catch (e) { return; }
        f.__noscaKey = r.key; f.__noscaPath = r.path; f.__noscaTried = true; f.__noscaKept = true;
        if (!by.has(r.lessonId)) by.set(r.lessonId, []);
        by.get(r.lessonId).push(f);
      });
      by.forEach((files, id) => { uploadFiles(id, files).catch(() => {}); });
    })().catch(() => {});
  }, [goodAt]);

  const setDrill = async (playerId, title) => {
    const { error } = await supabase.from("drills")
      .insert({ coach_id: profile.id, player_id: playerId, title });
    if (!error) await load();
    return { error: said(error) };
  };

  /* several at once — one insert, one reload */
  const assignDrills = async (playerId, titles, due = null) => {
    const day = drillsDue && due ? due : null;
    const rows = (titles || []).filter(Boolean).map((title) => ({ coach_id: profile.id, player_id: playerId, title, ...(day ? { due: day } : {}) }));
    if (!rows.length) return { error: { message: "Nothing to set." } };
    const { error } = await supabase.from("drills").insert(rows);
    if (!error) await load();
    return { error: said(error) };
  };

  /* The coach may rename or remove a drill they set; the policies
     allow exactly that. .select() proves a row was actually touched —
     an update the policy refuses returns success and no rows. */
  const updateDrill = async (id, title) => {
    const clean = (title || "").trim();
    if (!clean) return { error: { message: "A drill needs a name." } };
    const { data: rows, error } = await supabase.from("drills").update({ title: clean }).eq("id", id).select("id");
    if (error) return { error: said(error) };
    if (!rows || !rows.length) return { error: { message: "Couldn't change that drill." } };
    await load();
    return {};
  };

  const removeDrill = async (id) => {
    const { data: rows, error } = await supabase.from("drills").delete().eq("id", id).select("id");
    if (error) return { error };
    if (!rows || !rows.length) return { error: { message: "Couldn't remove that drill." } };
    await load();
    return {};
  };

  /* The last write in the file that did not .select(). An update RLS
     refuses comes back as success with zero rows, so a junior ticking a
     drill saw it tick and stay ticked until the next load put it back —
     which is exactly the "toast and pretend" the app is not allowed. */
  const tickDrill = async (id, done) => {
    setDrills((v) => v.map((d) => (d.id === id ? { ...d, done } : d)));  // optimistic
    const { data: rows, error } = await supabase.from("drills").update({ done }).eq("id", id).select("id");
    if (error || !rows || !rows.length) {
      await load();                                                      // put it back
      return { error: error || { message: "Couldn't change that one." } };
    }
    return {};
  };

  const setTip = async (playerId, title, body) => {
    const { error } = await supabase.from("tips")
      .insert({ coach_id: profile.id, player_id: playerId, title, body: body || null });
    if (!error) await load();
    return { error: said(error) };
  };

  /* EVERYTHING A LESSON SETS, FOR EVERYONE WHO WAS AT IT, IN TWO WRITES.

     Logging a squad used to walk the attendees and, for each one, call
     setDrill per drill and setTip — each of which awaits a full load()
     of every table before the next one starts. Twelve players with
     three drills each is forty-eight inserts and forty-eight reloads,
     several hundred queries in strict series, with "Logging…" on the
     button the whole time. On a phone on a slow connection that is
     indistinguishable from a hang.

     One insert into drills, one into tips, one reload. */
  const setLessonExtras = async (playerIds, titles, tip) => {
    const ids = (playerIds || []).filter(Boolean);
    if (!ids.length) return {};
    const drillRows = ids.flatMap((pid) => (titles || [])
      .map((d) => (typeof d === "string" ? d : d && d.t))
      .filter(Boolean)
      .map((title) => ({ coach_id: profile.id, player_id: pid, title })));
    const tipRows = tip ? ids.map((pid) => ({ coach_id: profile.id, player_id: pid, title: tip, body: null })) : [];
    if (!drillRows.length && !tipRows.length) return {};
    if (drillRows.length) {
      const { error } = await supabase.from("drills").insert(drillRows);
      if (error) return { error: said(error) };
    }
    if (tipRows.length) {
      const { error } = await supabase.from("tips").insert(tipRows);
      if (error) return { error: said(error) };
    }
    await load();
    return {};
  };

  /* `replace`: this register stands in for any taken before it for the same
     lesson on the same day — a private lesson's register is one tap, and a
     second tap on the other mark is a correction, not a second register
     (registers are read by the label and the day, so two would be merged
     in whatever order the marks came back). Taken out only once the new
     one is written, so a refused write leaves the old one standing. */
  const takeRegister = async (label, marks, { replace = false } = {}) => {
    /* the day is written from this phone's clock, the same day the key
       shown on screen was built from — the server's default is UTC, which
       is tomorrow late on an evening west of Greenwich */
    const now = new Date();
    const sessionDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    const { data: session, error } = await supabase.from("attendance_sessions")
      .insert({ coach_id: profile.id, label, session_date: sessionDate }).select().single();
    if (error) return { error };
    const rows = Object.entries(marks).map(([playerId, state]) => ({
      session_id: session.id, player_id: playerId, state,
    }));
    if (rows.length) {
      const { error: markErr } = await supabase.from("attendance_marks").insert(rows);
      if (markErr) {
        /* an empty session helps nobody: take it back out and say so */
        await supabase.from("attendance_sessions").delete().eq("id", session.id);
        /* somebody on it who has since left the roster: trying again changes nothing, so it says why */
        return { error: { message: isCoach && refusedRow(markErr) ? NOT_YOURS : "Couldn't save the register. Try again." } };
      }
    }
    if (replace) {
      /* the marks go with their session (on delete cascade); a refusal here
         leaves the older register beside the new, as a retake always did */
      await supabase.from("attendance_sessions").delete()
        .eq("coach_id", profile.id).eq("label", label).eq("session_date", sessionDate).neq("id", session.id);
    }
    await load();
    return { session };
  };

  /* DOES THIS PERSON BOOK AND MESSAGE FOR THEMSELVES (11 December, growing up; nosca.sql manages_self): anybody who is
     not a junior, and a junior of 16 or over whose step an adult has allowed. Read off the fresh row (the profile the
     sign-in carried until the first load), so an adult's yes, or a switch-off, reaches the junior's app on the next
     load. The same sum the database does, so the interface and the policies never disagree. */
  const meRow = me && profile && me.id === profile.id ? me : profile;
  const managesSelf = isCoach || !meRow ? true : managesSelfBy(meRow);

  /* a booking in the diary. A player creating one may only request; the
     database enforces that, so the status is set accordingly here. */
  const addBooking = async ({ playerId, groupName, date, time, duration = 45, note = "" }) => {
    if (!isCoach && !managesSelf) {
      /* The interface already hides this action for a junior without the
         sixteen step; this is the second, independent line — reached if
         it's ever called some other way. The database itself is the
         third and final line, in supabase/nosca.sql. */
      return { error: { message: "A parent books your lessons." } };
    }
    const kin = !isCoach && playerId && playerId !== profile.id ? dependants.find((k) => k.id === playerId) : null;
    if (!isCoach && playerId && playerId !== profile.id && !kin) return { error: { message: "You can only book for someone in your family." } };
    if (kin && !kin.coachId) return { error: { message: `${kin.name.split(" ")[0]} has no coach yet.` } };
    const { error } = await supabase.from("bookings").insert({
      coach_id: isCoach ? profile.id : kin ? kin.coachId : ((links && links.coach) || profile.coach_id),
      player_id: groupName ? null : (playerId || (isCoach ? null : profile.id)),
      group_name: groupName || null,
      booking_date: date,
      start_time: time,
      duration,
      kind: groupName ? "group" : "private",
      status: isCoach ? "confirmed" : "requested",
      /* the player's words on the ask — only where the column exists; a project
         whose SQL has not been re-run takes the request without them */
      ...(bookingNotes && String(note || "").trim() ? { note: String(note).trim().slice(0, 200) } : {}),
    });
    if (!error) await load();
    return { error: said(error) };
  };

  /* Several at once — a standing arrangement or a group books its
     whole run in one insert. Coach only: the database refuses a player
     anything but a single request. */
  const addBookings = async (list) => {
    const rows = (list || []).map(({ playerId, groupName, date, time, duration = 45, recurringId = null }) => ({
      coach_id: profile.id,
      player_id: groupName ? null : (playerId || null),
      group_name: groupName || null,
      booking_date: date,
      start_time: time,
      duration,
      kind: groupName ? "group" : "private",
      status: "confirmed",
      /* the run that booked it, so ending the run can find it */
      ...(seriesLinks && recurringId ? { recurring_id: recurringId } : {}),
    }));
    if (!rows.length) return { count: 0 };
    const { data: made, error } = await supabase.from("bookings").insert(rows).select("id");
    if (!error) await load();
    return { error: said(error), count: (made || []).length };
  };

  /* `status` is 'cancelled' or 'weather'; `why` is the canceller's reason
     ("Unwell", or what they typed), written only where the project has
     the column — the trigger leads the other side's notice with it */
  const cancelBooking = async (id, status = "cancelled", why = null) => {
    const patch = { status };
    const text = typeof why === "string" ? why.trim() : "";
    if (cancelReasons && text) patch.cancel_reason = text.slice(0, 120);
    const { data: rows, error } = await supabase.from("bookings").update(patch).eq("id", id).select("id");
    if (error) return { error };
    if (!rows || !rows.length) return { error: { message: "Couldn't change that booking." } };
    await load();
    return {};
  };

  /* AN OFFER IS ONE WRITE. The coach's answer to a request they cannot
     take at that hour is the request's own row moved to the hour they
     can and confirmed, so the player is told once — "Lesson confirmed"
     · the new time · asked for the old. It was a cancel and a fresh
     booking: two rows and two notices, "Lesson cancelled" for a lesson
     never had and then "Lesson booked". Booked outright with no yes,
     the founder's call. */
  const offerTime = async (id, date, time) => {
    /* only a request still waiting: one the player took back while the
       sheet was open moves nowhere, and the stale row leaves Today */
    const { data: rows, error } = await supabase.from("bookings").update({ booking_date: date, start_time: time, status: "confirmed" }).eq("id", id).eq("status", "requested").select("id");
    if (error) return { error: said(error) };
    if (!rows || !rows.length) { await load(); return { error: { message: "Couldn't offer that time." } }; }
    await load();
    return {};
  };

  /* CALLING OFF AHEAD

     A coach can see Thursday's forecast on Monday. Everything booked on
     that day is called off in one write, with the reason on each row —
     'weather' or a plain cancellation — and the database's own trigger
     tells each player and the adults who look after them. Returns how
     many were called off, so the app can say it rather than guess.

     A day with nothing booked is not an error: it comes back as 0. */
  const callOffDay = async (date, reason = "weather") => {
    if (!date) return { error: { message: "Which day?" } };
    if (!isCoach) return { error: { message: "Only a coach can call a day off." } };
    const { data: rows, error } = await supabase.from("bookings")
      .update({ status: reason })
      .eq("coach_id", profile.id)
      .eq("booking_date", date)
      .in("status", ["confirmed", "requested"])
      .select("id, player_id");
    if (error) return { error: { message: rpcMessage(error, "Couldn't call that day off.") } };
    await load();
    return { count: (rows || []).length };
  };

  /* Several named bookings at once — the pick-and-choose version of
     the above, for a coach calling off one group but not the rest. */
  const callOffBookings = async (ids, status = "weather", why = null) => {
    const list = (ids || []).filter(Boolean);
    if (!list.length) return { count: 0 };
    const patch = { status };
    const text = typeof why === "string" ? why.trim() : "";
    if (cancelReasons && text) patch.cancel_reason = text.slice(0, 120);
    const { data: rows, error } = await supabase.from("bookings")
      .update(patch).in("id", list).select("id");
    if (error) return { error: { message: rpcMessage(error, "Couldn't call those off.") } };
    await load();
    return { count: (rows || []).length };
  };

  /* Moving a booking rather than losing it: same row, new day or time,
     the status kept. Through move_booking() once the project has it —
     the checks and the other side's notice live there, so the return
     says the player is told; before that the coach's own update, which
     the policies allow and which tells nobody. */
  const moveBooking = async (id, { date, time, duration } = {}) => {
    if (canMove && date && time && !duration) {
      const { error } = await supabase.rpc("move_booking", { p_booking: id, p_date: date, p_time: time });
      if (error) return { error: { message: rpcMessage(error, "Couldn't move that lesson.") } };
      await load();
      return { told: true };
    }
    const patch = {};
    if (date) patch.booking_date = date;
    if (time) patch.start_time = time;
    if (duration) patch.duration = duration;
    if (!Object.keys(patch).length) return {};
    const { data: rows, error } = await supabase.from("bookings").update(patch).eq("id", id).select("id");
    if (error) return { error: { message: rpcMessage(said(error), "Couldn't move that lesson.") } };
    if (!rows || !rows.length) return { error: { message: "Couldn't move that lesson." } };
    await load();
    return {};
  };

  /* A player, or an adult for a junior they look after, asks for a lesson
     to move: the same row goes to the new day and hour as a request, the
     old time given up, and the coach accepts or declines it as any ask.
     Only through move_booking() — the policies let a player change a
     booking's status and reason and nothing else. */
  const askMove = async (id, { date, time } = {}) => {
    if (!canMove) return { error: { message: "Moving a lesson isn't available yet. Cancel it and book the new time instead." } };
    const { error } = await supabase.rpc("move_booking", { p_booking: id, p_date: date, p_time: time });
    if (error) return { error: { message: rpcMessage(error, "Couldn't move that lesson.") } };
    await load();
    return {};
  };

  /* The coach accepts a player's request. */
  const confirmBooking = async (id) => {
    const { data: rows, error } = await supabase.from("bookings").update({ status: "confirmed" }).eq("id", id).eq("status", "requested").select("id");
    if (error) return { error: said(error) };
    if (!rows || !rows.length) {
      /* NOTHING CHANGED BECAUSE NOTHING WAS WAITING (5 December). A second tap on Accept — or the same request
         answered a moment ago on the coach's other phone — finds it already booked, and that is a yes: it said
         "Booked" and then "Couldn't confirm that booking." about a lesson that was in the diary. Only a request
         that has gone (withdrawn, called off) is a failure to say. */
      const { data: now } = await supabase.from("bookings").select("status").eq("id", id).maybeSingle();
      await load();
      return now && now.status === "confirmed" ? {} : { error: { message: "Couldn't confirm that booking." } };
    }
    await load();
    return {};
  };

  /* A player adds their own competition; a coach adds one only they see.
     Which it is follows from who is signed in. */
  const addCompetition = async ({ name, kind, venue, date, playerId }) => {
    const { error } = await supabase.from("competitions").insert({
      /* the fresh link, not the cached profile: a player who joined a
         coach this session still has coach_id null on the sign-in row */
      coach_id: isCoach ? profile.id : ((links && links.coach) || profile.coach_id || null),
      player_id: isCoach ? (playerId || null) : profile.id,
      name, kind: kind || null, venue: venue || null, event_date: date,
    });
    if (!error) await load();
    return { error: said(error) };
  };

  const removeCompetition = async (id) => {
    const { data: rows, error } = await supabase.from("competitions").delete().eq("id", id).select("id");
    if (error) return { error };
    if (!rows || !rows.length) return { error: { message: "Couldn't remove that." } };
    await load();
    return {};
  };

  const addRecurring = async ({ playerId, groupName, weekday, time, cadence = "weekly" }) => {
    const { data: made, error } = await supabase.from("recurring").insert({
      coach_id: profile.id,
      player_id: groupName ? null : playerId,
      group_name: groupName || null,
      weekday, start_time: time, cadence,
    }).select("id");
    if (!error) await load();
    return { error: said(error), id: made && made[0] ? made[0].id : null };
  };

  /* An arrangement changed in place: the same row and the same id, so
     the lessons it booked still belong to it. A delete and a fresh
     insert lost the arrangement when the insert failed, and the link. */
  const updateRecurring = async (id, { weekday, time, cadence }) => {
    const patch = {};
    if (weekday != null) patch.weekday = weekday;
    if (time) patch.start_time = time;
    if (cadence) patch.cadence = cadence;
    const { data: rows, error } = await supabase.from("recurring").update(patch).eq("id", id).select("id");
    if (error) return { error: said(error) };
    if (!rows || !rows.length) return { error: { message: "Couldn't change that arrangement." } };
    await load();
    return {};
  };

  /* The lessons an arrangement booked that are still ahead, asked of
     the server rather than read off the diary, whose window stops at
     two hundred days and a monthly run of two dozen does not. By the
     run's own link once the column exists; before that, by the same
     person, the run's weekday and its time. */
  const seriesBookings = async (rec) => {
    if (!profile || !rec) return { rows: [] };
    const now = new Date();
    const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
    let q = supabase.from("bookings").select("*").eq("coach_id", profile.id).gte("booking_date", today).in("status", ["confirmed", "requested"]);
    q = rec.groupName ? q.eq("kind", "group").eq("group_name", rec.groupName) : q.eq("player_id", rec.playerId);
    const { data: rows, error } = await q.order("booking_date");
    if (error) return { error, rows: [] };
    /* a run that has ever carried its link — a lesson gone, or cancelled,
       still does — is exactly its linked lessons, even when none is
       ahead, so a one-off or a request that shares its slot is never
       taken with it; a run booked before the column existed carries
       none and is its slot */
    let linked = false;
    if (seriesLinks) {
      const { data: any } = await supabase.from("bookings").select("id").eq("recurring_id", rec.id).limit(1);
      linked = !!(any && any.length);
    }
    /* a lesson earlier today has been and gone; it is not taken away, nor counted */
    const nowMins = now.getHours() * 60 + now.getMinutes();
    const minsOf = (s) => { const m = String(s || "").match(/(\d+):(\d+)\s*(am|pm)?/i); if (!m) return 0; let h = Number(m[1]) % 12; if (/pm/i.test(m[3] || "")) h += 12; return h * 60 + Number(m[2]); };
    const ahead = (rows || []).filter((b) => !(b.booking_date === today && minsOf(b.start_time) <= nowMins));
    const mine = linked ? ahead.filter((b) => b.recurring_id === rec.id)
      : ahead.filter((b) => !b.recurring_id && localDate(b.booking_date).getDay() === rec.weekday && b.start_time === rec.time);
    return { linked, rows: mine.map((b) => { const d = localDate(b.booking_date); return { id: b.id, date: b.booking_date, time: b.start_time, duration: b.duration, m: d.getMonth() + 1, d: d.getDate() }; }) };
  };

  /* A run booked before its lessons carried it, linked before an edit
     moves its slot, so End finds them on the day they are still on. */
  const linkSeries = async (id, ids) => {
    const list = (ids || []).filter(Boolean);
    if (!seriesLinks || !list.length) return { count: 0 };
    const { data: rows, error } = await supabase.from("bookings").update({ recurring_id: id }).in("id", list).select("id");
    if (error) return { error };
    return { count: (rows || []).length };
  };

  const removeRecurring = async (id) => {
    const { data: rows, error } = await supabase.from("recurring").delete().eq("id", id).select("id");
    if (error) return { error };
    if (!rows || !rows.length) return { error: { message: "Couldn't end that arrangement." } };
    await load();
    return {};
  };

  /* Preferences are per-person and upserted, so the first save creates
     the row and every later one updates it. */
  const savePrefs = async (patch) => {
    /* The first save creates the row, so until it is read back the
       optimistic object holds only the fields just written — read the
       whole row once so nothing downstream sees a half-filled one. */
    const first = !prefs;
    setPrefs((p) => ({ ...(p || {}), ...patch }));          // optimistic
    const { error } = await supabase.from("preferences")
      .upsert({ id: profile.id, ...patch, updated_at: new Date().toISOString() });
    if (error || first) await load();
    return { error };
  };

  /* A coach's weekly hours and their groups live on their preferences
     row as JSON — the whole value each time, so what is saved is
     exactly what the screen showed. */
  const saveAvailability = (availability) => savePrefs({ availability: availability || {} });
  /* when the day's drill reminder arrives, "HH:00" by Ireland's clock —
     written on its own; the database sends the reminder */
  const setReminderTime = (hhmm) => savePrefs({ reminder_time: hhmm });
  const saveGroups = (groups) => savePrefs({ groups: groups || [] });

  /* Name, phone and club are the person's own to change. .select()
     proves the row changed — an update the policy refuses comes back
     as success with no rows. The cached sign-in profile is refreshed
     by the caller (App.jsx) so the header follows. */
  const updateProfile = async ({ name, phone, club, bio, sport, dateOfBirth } = {}) => {
    const patch = {};
    if (name !== undefined) {
      const clean = (name || "").trim();
      if (!clean) return { error: { message: "Your name can't be blank." } };
      patch.name = clean;
    }
    if (phone !== undefined) patch.phone = (phone || "").trim() || null;
    if (club !== undefined) patch.club = (club || "").trim() || null;
    if (bio !== undefined) patch.bio = (bio || "").trim().slice(0, 280) || null;
    if (sport !== undefined && sport) patch.sport = sport;
    if (dateOfBirth !== undefined) {
      if (dateOfBirth && !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return { error: { message: "That date isn't right." } };
      /* the date as it stands is no change, and goes nowhere: Account sends it with every save */
      if ((dateOfBirth || null) !== ((meRow && meRow.date_of_birth) || null)) patch.date_of_birth = dateOfBirth || null;
    }
    /* A JUNIOR'S DATE OF BIRTH IS THE ADULTS' (11 December, growing up; nosca.sql trg_profiles_dob_guard): an adult
       of the family sets it from the child's screen. Said in the database's own words before it refuses. */
    if ("date_of_birth" in patch && !isCoach && juniorBy(meRow)) return { error: { message: "A parent changes a junior's date of birth." } };
    if (!Object.keys(patch).length) return {};
    /* NOBODY EDITS THEMSELVES ACROSS EIGHTEEN (5 December; nosca.sql,
       "profiles: change your own row"). The date is the person's own to
       correct, on their own side of eighteen: a junior's cannot become an
       adult's, nor an adult's a child's, from here. Said in words before
       the database refuses it in its own — and again if it does. */
    const across = "A date of birth can't move an account across 18 here. Contact us to change it.";
    const dobMoved = "date_of_birth" in patch && !!me && (patch.date_of_birth || null) !== (me.date_of_birth || null);
    if (dobMoved && juniorRow(me) !== juniorRow({ ...me, date_of_birth: patch.date_of_birth })) return { error: { message: across } };
    const { data: rows, error } = await supabase.from("profiles").update(patch).eq("id", profile.id).select("id");
    if (error) return { error: { message: dobMoved && /row-level|policy|42501/i.test(`${error.code || ""} ${error.message || ""}`) ? across : rpcMessage(error, "Couldn't save your details.") } };
    if (!rows || !rows.length) return { error: { message: "Couldn't save your details." } };
    await load();
    return {};
  };

  /* A profile picture: squared and shrunk on the device, so a phone
     photo of several megabytes lands as a small JPEG; put in the
     public avatars bucket under this account's own id, with the time
     in the name so the address changes when the picture does. */
  const shrinkImage = (file, size = 512) => new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const side = Math.min(img.naturalWidth, img.naturalHeight);
        const sx = (img.naturalWidth - side) / 2, sy = (img.naturalHeight - side) / 2;
        const c = document.createElement("canvas"); c.width = size; c.height = size;
        c.getContext("2d").drawImage(img, sx, sy, side, side, 0, 0, size, size);
        c.toBlob((blob) => { URL.revokeObjectURL(url); blob ? resolve(blob) : reject(new Error("Couldn't read that picture.")); }, "image/jpeg", 0.86);
      } catch (e) { URL.revokeObjectURL(url); reject(e); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error("Couldn't read that picture.")); };
    img.src = url;
  });

  const uploadAvatar = async (file) => {
    if (!file || !file.type.startsWith("image/")) return { error: { message: "Choose a photo." } };
    let blob;
    try { blob = await shrinkImage(file); } catch (e) { return { error: { message: e.message || "Couldn't read that picture." } }; }
    const path = `${profile.id}/avatar-${Date.now()}.jpg`;
    const { error: upErr } = await supabase.storage.from("avatars").upload(path, blob, { contentType: "image/jpeg", cacheControl: "31536000", upsert: true });
    if (upErr) { console.info("avatar:", upErr.message || upErr); return { error: { message: NET_FAIL.test(upErr.message || "") ? NO_REACH : "Your photo couldn't be saved. Try again in a moment." } }; }
    const old = me?.avatar_path || null;
    const { data: rows, error } = await supabase.from("profiles").update({ avatar_path: path }).eq("id", profile.id).select("id");
    if (error || !rows || !rows.length) return { error: { message: (error && error.message) || "Couldn't save the picture." } };
    if (old && old !== path) supabase.storage.from("avatars").remove([old]).catch(() => {});
    await load();
    return { url: avatarUrl(path) };
  };

  const removeAvatar = async () => {
    const old = me?.avatar_path || null;
    const { error } = await supabase.from("profiles").update({ avatar_path: null }).eq("id", profile.id).select("id");
    if (error) return { error: { message: error.message } };
    if (old) supabase.storage.from("avatars").remove([old]).catch(() => {});
    await load();
    return {};
  };

  /* A new password for the signed-in account. Supabase checks the
     session; the length rule here matches the sign-up screen. */
  const changePassword = async (password) => {
    if (!password || password.length < 8) return { error: { message: "Use at least 8 characters." } };
    const { error } = await supabase.auth.updateUser({ password });
    if (error) return { error: { message: rpcMessage(error, "Couldn't change your password.") } };
    return {};
  };

  /* A thread is one coach and one player. The coach names the player;
     a player writes in their own thread; a guardian may name someone
     in their family and writes to that person's coach. */
  /* WHOSE THREAD IS THIS, not what role am I. A coach may also be
     somebody's player — join_coach() allows it on purpose — and their
     own conversation with their own coach sits at the top of their
     Chat. This branched on isCoach first, so that row came out
     addressed `{ coach_id: me, player_id: me }`: not a thread between
     anybody, refused by all three arms of the insert policy, and shown
     to the coach as a Postgres error. A coach writing to themselves is
     a coach writing as a player. */
  const threadFor = (playerId) => {
    if (isCoach && playerId && playerId !== profile.id) return { coach_id: profile.id, player_id: playerId };
    const kin = playerId && playerId !== profile.id ? dependants.find((f) => f.id === playerId) : null;
    if (kin) return { coach_id: kin.coachId, player_id: kin.id };
    return { coach_id: (links && links.coach) || profile.coach_id, player_id: profile.id };
  };

  /* Postgres says "new row violates row-level security policy for table
     \"messages\"". Nobody reading that learns anything they can act on,
     and it was going straight into the toast. */
  const cannotSend = { message: "That message didn't send. Check you're still with this coach." };
  const sendMessage = async (playerId, body, lessonId = null) => {
    if (!isCoach && !managesSelf) {
      return { error: { message: "Messages with your coach are handled by your parent or guardian." } };
    }
    const thread = threadFor(playerId);
    if (!thread.coach_id || !thread.player_id) {
      return { error: { message: isCoach ? "Add them to your roster first." : "You don't have a coach yet." } };
    }
    const { error } = await supabase.from("messages").insert({ ...thread, sender_id: profile.id, body, ...(lessonId ? { lesson_id: lessonId } : {}) });
    if (error) return { error: netFail(error) ? { message: NO_REACH } : cannotSend };
    await load();
    return {};
  };

  /* A CLIP FROM THE PLAYER TO THE COACH. A lesson row of the player's
     own — sent_by them, for themselves or for a child in their family,
     addressed to that player's coach — with the file uploaded behind
     their back under the sender's folder (the banner carries it), and
     one line in the thread that opens it. Offered only where the
     project's SQL has the column (canSendClip), like a drill's day. */
  const sendClip = async ({ playerId, file, focus, note }) => {
    if (!isCoach && !managesSelf && (!playerId || playerId === profile.id)) return { error: { message: "Clips to your coach go through your parent or guardian." } };
    const who = playerId || profile.id;
    const thread = threadFor(who);
    if (!thread.coach_id || !thread.player_id) return { error: { message: "You don't have a coach yet." } };
    if (!file) return { error: { message: "Nothing to send." } };
    const now = new Date();
    const row = { coach_id: thread.coach_id, player_id: who, kind: "private", focus: focus || "Practice", subs: [], notes: note || null,
                  lesson_date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
                  unread: true, sent_by: profile.id };
    const { data: made, error } = await supabase.from("lessons").insert(row).select().single();
    if (error) {
      const m = String(error.message || "");
      return { error: { message: /sent_by|42703/.test(m) ? "Sending a clip isn't available yet. Try again later." : /row-level|policy|42501/i.test(m) ? "That didn't send. Check you're still with this coach." : (m || "That didn't send.") } };
    }
    uploadFiles(made.id, [file]).catch(() => {});
    await supabase.from("messages").insert({ ...thread, sender_id: profile.id, body: "Sent a clip", lesson_id: made.id });
    await load();
    return { lesson: made };
  };
  /* A PRACTICE THE PLAYER LOGGED: their own row, kind practice, sent_by
     them, addressed to their coach so the coach can read it — no file,
     no line in the thread. The coach is told once by the trigger. A
     project whose SQL still refuses the kind says so plainly. */
  const logPractice = async ({ playerId, focus, note }) => {
    const who = playerId || profile.id;
    const thread = threadFor(who);
    if (!thread.coach_id || !thread.player_id) return { error: { message: "You don't have a coach yet." } };
    if (!focus && !note) return { error: { message: "Nothing to log." } };
    const now = new Date();
    const row = { coach_id: thread.coach_id, player_id: who, kind: "practice", focus: focus || "Practice", subs: [], notes: note || null,
                  lesson_date: `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`,
                  unread: false, sent_by: profile.id };
    const { data: made, error } = await supabase.from("lessons").insert(row).select().single();
    if (error) {
      const m = String(error.message || "");
      return { error: { message: /kind_check|23514|sent_by|42703/.test(m) ? "Logging a practice isn't available yet. Try again later." : /row-level|policy|42501/i.test(m) ? "That didn't save. Check you're still with this coach." : (m || "That didn't save.") } };
    }
    await load();
    return { lesson: made };
  };
  /* the coach has looked at a sent clip: it leaves To review */
  const markLessonSeen = async (lessonId) => {
    const { data: rows } = await supabase.from("lessons").update({ unread: false }).eq("id", lessonId).select("id");
    if (rows && rows.length) setLessons((v) => v.map((l) => (l.id === lessonId ? { ...l, unread: false } : l)));
  };

  /* One message to every player on the roster, as separate threads —
     each person sees it as a message from their coach, nothing else.
     `playerIds` narrows it to a group: the same line into each member's
     own thread, never a thread the families share (a junior's adults
     read the child's thread, and nobody reads anybody else's). Only
     members still on the roster are written to. */
  const broadcast = async (body, playerIds = null) => {
    if (!isCoach) return { error: { message: "Only a coach can message everyone." }, count: 0 };
    const to = Array.isArray(playerIds) ? roster.filter((r) => playerIds.includes(r.id)) : roster;
    const rows = to.map((r) => ({ coach_id: profile.id, player_id: r.id, sender_id: profile.id, body }));
    if (!rows.length) return { error: { message: Array.isArray(playerIds) ? "Nobody in that group is on your roster now." : "Nobody on your roster yet." }, count: 0 };
    const { data: sent, error } = await supabase.from("messages").insert(rows).select("id");
    if (error) return { error: netFail(error) ? { message: NO_REACH } : cannotSend, count: 0 };
    await load();
    return { error: null, count: (sent || []).length };
  };

  /* Everything the other side sent in this thread, marked read. Local
     state is updated straight away so the badge clears as the thread
     opens; the database write follows. */
  /* opening a thread is reading it: the thread's own key (a closed thread with a former coach is "<player>~<coach>",
     11 December), or the player's id for the thread with the coaches they have now. The lines marked are that
     thread's own, by id — a former coach's unread lines are not read by opening the thread with the coach now */
  const markRead = async (key) => {
    const th = threads.find((t) => t.key === key) || threads.find((t) => t.playerId === key && !t.closed) || null;
    if (!th || !th.unread) return {};
    const ids = th.messages.filter((m) => m.unread && m.id).map((m) => m.id);
    setThreads((v) => v.map((t) => ((t.key || t.playerId) === (th.key || th.playerId)
      ? { ...t, unread: 0, messages: t.messages.map((m) => ({ ...m, unread: false })) }
      : t)));
    /* a line whose writer's account has gone carries no sender (11 December), and "<>" against nobody is null:
       it would never be marked, and the badge never clear */
    let error = null;
    for (let i = 0; i < ids.length && !error; i += 100) {
      ({ error } = await supabase.from("messages")
        .update({ read_at: new Date().toISOString() })
        .in("id", ids.slice(i, i + 100))
        .or(`sender_id.is.null,sender_id.neq.${profile.id}`)
        .is("read_at", null)
        .select("id"));
    }
    if (error) await load();
    return { error };
  };

  /* The coach asks, after the fact, for a rating on a lesson already
     logged — the burst's button. .select() proves the row changed. */
  const requestRating = async (lessonId) => {
    if (!lessonId) return { error: { message: "No lesson to ask about." } };
    const { data: rows, error } = await supabase.from("lessons")
      .update({ rating_requested: true }).eq("id", lessonId).select("id");
    if (error) return { error: said(error) };
    if (!rows || !rows.length) return { error: { message: "Couldn't update that lesson." } };
    setLessons((v) => v.map((l) => (l.id === lessonId ? { ...l, ratingRequested: true } : l)));
    return {};
  };

  /* A player leaves this whenever they choose to, from the coach's
     profile — the same table also holds the one that follows a first
     lesson, when the coach has that switched on. Upserting means
     submitting again simply replaces what was there. */
  const submitReview = async (rating, comment) => {
    const coachId = (links && links.coach) || profile.coach_id;
    if (!coachId) return { error: { message: "You're not with a coach yet." } };
    const { data: rows, error } = await supabase.from("reviews")
      .upsert({ coach_id: coachId, player_id: profile.id, rating, comment: comment || null },
              { onConflict: "coach_id,player_id" }).select("coach_id");
    if (error) return { error };
    if (!rows || !rows.length) return { error: { message: "Couldn't save that review." } };
    await load();
    return {};
  };

  /* The database's own words for what went wrong. join_coach and
     join_family raise plain sentences meant to be shown as they are;
     the two failures that aren't theirs get a sentence of their own. */
  const rpcMessage = (error, fallback) => {
    const m = (error && error.message) || "";
    if (NET_FAIL.test(m)) return NO_REACH;
    if (error && error.code === "PGRST202") return "This isn't available yet. Try again later, or contact us.";
    return m || fallback;
  };

  /* Who a code belongs to — the same lookups the sign-up screen uses,
     for a join link opened by someone already signed in. {id, name,
     sport} for a coach, {id, name} for a family; null when it matches
     nobody. */
  const lookupCode = async (kind, rawCode) => {
    const clean = (rawCode || "").trim().toUpperCase();
    if (!clean) return { found: null };
    const { data: rows, error } = await supabase.rpc(kind === "family" ? "find_family_by_code" : "find_coach_by_code", { p_code: clean });
    if (error) return { found: null, error: { message: rpcMessage(error, "Couldn't check that code.") } };
    /* a family's code past the count of wrong ones (11 December, the family's door): no code is looked at, and the
       boxes say so — `asks` on a family found: joining it asks an adult in it first */
    const row = (rows && rows[0]) || null;
    if (row && row.state === "wait") return { found: null, wait: true, error: { message: FAMILY_WAIT } };
    return { found: row };
  };

  /* GROWING UP (11 December; nosca.sql section 10d). An adult of the family answers a junior's sixteen step — Allow,
     Not yet, or a yes switched off — and sets or corrects the junior's date of birth; the junior asks again after a
     Not yet. The database writes the answer and tells everybody it concerns, in its own words; a refusal is said as
     it is. Each answers where the step now stands, or the date. */
  const answerSelfStep = async (juniorId, yes) => {
    const { data: state, error } = await supabase.rpc("answer_self_step", { p_junior: juniorId, p_yes: !!yes });
    if (error) return { error: { message: rpcMessage(error, "Couldn't save that.") } };
    await load();
    return { state };
  };
  const askSelfStep = async () => {
    const { error } = await supabase.rpc("ask_self_step");
    if (error) return { error: { message: rpcMessage(error, "Couldn't ask.") } };
    await load();
    return {};
  };
  const setJuniorBirthday = async (juniorId, iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || "")) return { error: { message: "That date isn't right." } };
    const { error } = await supabase.rpc("set_junior_birthday", { p_junior: juniorId, p_dob: iso });
    if (error) return { error: { message: rpcMessage(error, "Couldn't save the date.") } };
    await load();
    return {};
  };

  /* THE PILOT'S DOOR, FROM THE FOUNDER'S SIDE (5 December; nosca.sql
     section 5b). The one account with profiles.is_admin issues an access
     code for a coach, takes an unused one back, reads every code with
     where it stands, and throws the switch that opens coach sign-up to
     everybody. Each is a function that refuses anyone else in words, and
     none is asked unless Settings › Pilot codes is open — a screen only
     that account is shown. */
  const listAccessCodes = async () => {
    const [codes, open] = await Promise.all([
      supabase.rpc("list_access_codes").then((r) => r, (e) => ({ data: null, error: e })),
      supabase.rpc("coach_signup_open").then((r) => r, (e) => ({ data: null, error: e })),
    ]);
    if (codes.error) return { error: { message: rpcMessage(codes.error, "Couldn't read the codes.") } };
    return {
      open: !open.error && open.data === true,
      codes: (codes.data || []).map((c) => ({ code: c.code, label: c.label || "", state: c.state, createdAt: c.created_at, expiresAt: c.expires_at || null,
        revokedAt: c.revoked_at || null, usedAt: c.used_at || null, usedBy: c.used_by || null, usedName: c.used_name || null, usedSport: c.used_sport || null, usedClub: c.used_club || null })),
    };
  };
  const issueAccessCode = async ({ label, days } = {}) => {
    const { data: made, error } = await supabase.rpc("issue_access_code", { p_label: (label || "").trim() || null, p_days: days || null });
    if (error) return { error: { message: rpcMessage(error, "Couldn't make a code.") } };
    if (!made || !made.code) return { error: { message: "Couldn't make a code." } };
    return { code: made.code, label: made.label || "", expiresAt: made.expires_at || null };
  };
  const revokeAccessCode = async (code) => {
    const { error } = await supabase.rpc("revoke_access_code", { p_code: code });
    if (error) return { error: { message: rpcMessage(error, "Couldn't revoke that code.") } };
    return {};
  };
  const setCoachSignup = async (open) => {
    const { data: now, error } = await supabase.rpc("set_coach_signup", { p_open: !!open });
    if (error) return { error: { message: rpcMessage(error, "Couldn't change that.") } };
    return { open: now === true };
  };

  /* COACH ON NOSCA (12 December; nosca.sql section 6b): a player makes their own account a coach's, behind the same
     door as coach sign-up. `accessDoor` — "open" (no code asked for), "code", or null when it could not be asked;
     `lookupAccess` — where a code stands as it is typed (ok · used · revoked · expired · wait · miss), the sign-up's
     own check, counting the wrong ones; `becomeCoach` — { state, inviteCode, sport }: "ok" once the account is a
     coach's (the caller reads the profile again), else why not in the door's own words. Every link the person has
     as a player stays, and a junior is refused in words. */
  const accessDoor = async () => {
    try {
      const { data: open, error } = await supabase.rpc("coach_signup_open");
      if (error) return null;
      return open === true ? "open" : "code";
    } catch (e) { return null; }
  };
  const lookupAccess = async (rawCode) => {
    const clean = (rawCode || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    if (clean.length !== 6) return { state: null };
    const { data: rows, error } = await supabase.rpc("find_access_code", { p_code: clean });
    if (error) return { state: null, error: { message: rpcMessage(error, "Couldn't check that code.") } };
    return { state: (rows && rows[0] && rows[0].state) || "miss" };
  };
  const becomeCoach = async (rawCode, sportId) => {
    const clean = (rawCode || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();
    const { data: res, error } = await supabase.rpc("become_coach", { p_code: clean, p_sport: sportId || profile?.sport || "golf" });
    if (error) return { error: { message: rpcMessage(error, "Couldn't make this a coach's account.") } };
    if (!res || !res.state) return { error: { message: "Couldn't make this a coach's account." } };
    return { state: res.state, inviteCode: res.invite_code || null, sport: res.sport || null };
  };

  /* Joining a coach after the fact — from the empty home screen, or
     from settings. The same code that could have been entered during
     sign-up, doing the same thing. One database call does the lookup
     and the link together and returns {id, name, sport} of the coach,
     or raises a message meant to be shown word for word. The player's
     own sport stays as they chose it — joining links the accounts, it
     doesn't overwrite what the person said they play. */
  const joinCoach = async (rawCode) => {
    const clean = (rawCode || "").trim().toUpperCase();
    if (clean.length < 4) return { error: { message: "Enter the full code." } };
    const { data: coach, error } = await supabase.rpc("join_coach", { p_code: clean });
    if (error) return { error: { message: rpcMessage(error, "Couldn't ask that coach. Please try again.") } };
    await load();
    /* status is 'pending': the coach has to accept before anything is shared */
    return { coach, pending: true };
  };

  /* The coach's answer to a request. Accepting is what links the player.
     A refusal ("Cian is with another coach now", "That request isn't
     waiting any more") is said by the caller, and the list is read again
     so a request that cannot be answered any more leaves the screen
     rather than waiting there to be refused a second time. */
  const respondToRequest = async (id, accept) => {
    const { error } = await supabase.rpc("respond_to_request", { p_id: id, p_accept: !!accept });
    if (error) {
      const message = rpcMessage(error, "Couldn't answer that request.");
      if (!/couldn't reach the server/i.test(message)) await load();
      return { error: { message } };
    }
    await load();
    return {};
  };

  /* A player withdraws the request they have out. */
  const cancelRequest = async (id) => {
    const { error } = await supabase.rpc("cancel_request", { p_id: id || (myRequest && myRequest.id) });
    if (error) return { error: { message: rpcMessage(error, "Couldn't withdraw that.") } };
    await load();
    return {};
  };

  /* Families are made on purpose. create_family returns the code to
     hand out; join_family takes one. Both raise sentences meant to be
     shown as they are. */
  const createFamily = async (name) => {
    const { data: fam, error } = await supabase.rpc("create_family", { p_name: (name || "").trim() || null });
    if (error) return { error: { message: rpcMessage(error, "Couldn't start a family. Please try again.") } };
    await load();
    return { family: fam };
  };

  /* THE FAMILY'S DOOR (11 December): join_family lets a junior, or anybody into a family with no junior, in at once;
     an adult entering the code of a family with a junior asks, and an adult in it answers — { pending: true } back,
     the ask on the screen once the load lands. A code that matches nothing comes back as { state: "miss" } (counted
     against a guesser, which a raised error would undo), and past the count it raises "Too many tries". */
  const joinFamily = async (rawCode) => {
    const clean = (rawCode || "").trim().toUpperCase();
    if (clean.length < 4) return { error: { message: "Enter the full code." } };
    const { data: fam, error } = await supabase.rpc("join_family", { p_code: clean });
    if (error) return { error: { message: rpcMessage(error, "Couldn't join that family. Please try again.") } };
    if (fam && fam.state === "miss") return { error: { message: "That code doesn't match a family." } };
    await load();
    if (fam && fam.pending) return { pending: true, family: fam };
    return { family: fam };
  };

  /* an adult of the family answers an ask: yes lets them in, no tells them it was not accepted. A refusal ("That
     request isn't waiting any more") reads the list again, so the card leaves the screen rather than wait there */
  const answerFamilyRequest = async (id, yes) => {
    const { data: res, error } = await supabase.rpc("answer_family_request", { p_id: id, p_yes: !!yes });
    if (error) {
      const message = rpcMessage(error, "Couldn't answer that.");
      if (!/couldn't reach the server/i.test(message)) await load();
      return { error: { message } };
    }
    await load();
    return { status: (res && res.status) || (yes ? "accepted" : "declined") };
  };
  /* the asker takes their ask back */
  const cancelFamilyRequest = async (id) => {
    const { error } = await supabase.rpc("cancel_family_request", { p_id: id || (familyAsk && familyAsk.id) });
    if (error) return { error: { message: rpcMessage(error, "Couldn't withdraw that.") } };
    await load();
    return {};
  };
  /* a new family code: the old one stops working, and the other adults are told */
  const newFamilyCode = async () => {
    const { data: code, error } = await supabase.rpc("new_family_code");
    if (error) return { error: { message: rpcMessage(error, "Couldn't make a new code.") } };
    await load();
    return { code: code || null };
  };
  /* an adult takes another adult out of the family; everybody is told */
  const removeFamilyMember = async (personId) => {
    const { error } = await supabase.rpc("remove_family_member", { p_person: personId });
    if (error) return { error: { message: rpcMessage(error, "Couldn't remove them.") } };
    await load();
    return {};
  };

  const renameFamily = async (name) => {
    const { error } = await supabase.rpc("rename_family", { p_name: (name || "").trim() || null });
    if (error) return { error: { message: rpcMessage(error, "Couldn't rename it.") } };
    await load();
    return {};
  };

  /* Notifications are written only by the database. Here they are
     read, marked read (all at once, when the list is opened, or one by
     one), cleared, and — while the app is open — received the moment
     they land, through the realtime channel. A new one also refreshes
     the data, since it always means something changed. */
  const markNotificationsRead = async (ids) => {
    const target = ids && ids.length ? ids : notifications.filter((n) => !n.readAt).map((n) => n.id);
    if (!target.length) return {};
    const at = new Date().toISOString();
    setNotifications((v) => v.map((n) => (target.includes(n.id) ? { ...n, readAt: at } : n)));
    const { error } = await supabase.from("notifications").update({ read_at: at }).in("id", target).is("read_at", null);
    return { error };
  };

  const clearNotification = async (id) => {
    setNotifications((v) => v.filter((n) => n.id !== id));
    const { error } = await supabase.from("notifications").delete().eq("id", id);
    return { error };
  };

  const clearNotifications = async () => {
    setNotifications([]);
    const { error } = await supabase.from("notifications").delete().eq("user_id", profile.id);
    return { error };
  };

  /* LIVE BETWEEN DEVICES. A notification arriving refreshed the app, and
     that covered most of what one person does to another — but not a
     coach's own second phone, nor anything that writes no notification:
     a lesson edited, a register taken, hours changed, a drill ticked.
     So the channel now listens to every table a person can read, and
     any change on any of them schedules one refresh. The database
     decides what each person is allowed to hear (RLS applies to
     realtime exactly as it does to a read), so there is nothing to
     filter here — a row that is not theirs never arrives. */
  const reloadTimer = useRef(null);
  useEffect(() => {
    if (!profile?.id || typeof supabase.channel !== "function") return;
    const later = () => {
      if (reloadTimer.current) clearTimeout(reloadTimer.current);
      reloadTimer.current = setTimeout(() => { reloadTimer.current = null; load(); }, 800);
    };
    let channel;
    try {
      channel = supabase.channel(`live:${profile.id}`)
        .on("postgres_changes", { event: "INSERT", schema: "public", table: "notifications", filter: `user_id=eq.${profile.id}` }, (payload) => {
          const n = payload && payload.new; if (!n) return;
          setNotifications((v) => (v.some((x) => x.id === n.id) ? v : [toNotification(n), ...v]));
          later();
        });
      /* Every table load() reads. competitions, recurring, reviews and
         families were read on every load and listened to on none, so a
         competition added on one phone, a standing slot changed, a
         review left or somebody joining the family did not reach the
         other device until something else happened to cause a reload. */
      for (const table of ["lessons", "bookings", "messages", "coach_requests", "drills", "tips",
                           "attendance_sessions", "attendance_marks", "profiles", "preferences",
                           "competitions", "recurring", "reviews", "families"]) {
        channel = channel.on("postgres_changes", { event: "*", schema: "public", table }, later);
      }
      channel = channel.subscribe();
    } catch (e) { channel = null; }
    return () => { if (channel) { try { supabase.removeChannel(channel); } catch (e) { /* already gone */ } } if (reloadTimer.current) clearTimeout(reloadTimer.current); };
  }, [profile?.id, load]);

  /* WHO IS OUT OF A GROUP LESSON, LIVE — on a channel of its own, opened
     only once the table exists. Realtime subscribes a channel's tables in
     one go and refuses the whole channel when one is not published, so on
     a project whose SQL has not been re-run this table in the channel
     above would have stopped the bell and the messages arriving live. */
  useEffect(() => {
    if (!profile?.id || !canRsvp || typeof supabase.channel !== "function") return;
    let channel;
    try {
      channel = supabase.channel(`out:${profile.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "group_absences" }, () => {
          if (reloadTimer.current) clearTimeout(reloadTimer.current);
          reloadTimer.current = setTimeout(() => { reloadTimer.current = null; load(); }, 800);
        })
        .subscribe();
    } catch (e) { channel = null; }
    return () => { if (channel) { try { supabase.removeChannel(channel); } catch (e) { /* already gone */ } } };
  }, [profile?.id, canRsvp, load]);
  /* a player's coaches, live, on a channel of their own once a load has found the table (11 December): a channel
     naming it on a project whose SQL has not been re-run would be refused whole */
  useEffect(() => {
    if (!profile?.id || !multiCoach || typeof supabase.channel !== "function") return;
    let channel;
    try {
      channel = supabase.channel(`coaches:${profile.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "player_coaches" }, () => {
          if (reloadTimer.current) clearTimeout(reloadTimer.current);
          reloadTimer.current = setTimeout(() => { reloadTimer.current = null; load(); }, 800);
        })
        .subscribe();
    } catch (e) { channel = null; }
    return () => { if (channel) { try { supabase.removeChannel(channel); } catch (e) { /* already gone */ } } };
  }, [profile?.id, multiCoach, load]);
  /* the family's door on a channel of its own, once a load has found the table (11 December): an ask made, answered
     or taken back reaches the family's screen and the asker's while they are open */
  useEffect(() => {
    if (!profile?.id || !familyDoor || typeof supabase.channel !== "function") return;
    let channel;
    try {
      channel = supabase.channel(`door:${profile.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "family_requests" }, () => {
          if (reloadTimer.current) clearTimeout(reloadTimer.current);
          reloadTimer.current = setTimeout(() => { reloadTimer.current = null; load(); }, 800);
        })
        .subscribe();
    } catch (e) { channel = null; }
    return () => { if (channel) { try { supabase.removeChannel(channel); } catch (e) { /* already gone */ } } };
  }, [profile?.id, familyDoor, load]);
  /* an ended link and a shared lesson, live, on a channel of their own once a load has found them (11 December): a
     coach removed on one phone, or lessons shared and stopped, reach the other — and a channel naming the tables on a
     project whose SQL has not been re-run would be refused whole */
  useEffect(() => {
    if (!profile?.id || !canPart || typeof supabase.channel !== "function") return;
    let channel;
    try {
      const later = () => { if (reloadTimer.current) clearTimeout(reloadTimer.current); reloadTimer.current = setTimeout(() => { reloadTimer.current = null; load(); }, 800); };
      channel = supabase.channel(`parting:${profile.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "former_links" }, later)
        .on("postgres_changes", { event: "*", schema: "public", table: "lesson_shares" }, later)
        .subscribe();
    } catch (e) { channel = null; }
    return () => { if (channel) { try { supabase.removeChannel(channel); } catch (e) { /* already gone */ } } };
  }, [profile?.id, canPart, load]);
  /* an import's batches on a channel of their own, opened once the probe has found the table — the table is
     in the publication only once the founder re-runs the SQL, and a channel naming it before then is refused whole */
  useEffect(() => {
    if (!profile?.id || !canImport || typeof supabase.channel !== "function") return;
    let channel;
    try {
      channel = supabase.channel(`imports:${profile.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "lesson_imports" }, () => {
          if (reloadTimer.current) clearTimeout(reloadTimer.current);
          reloadTimer.current = setTimeout(() => { reloadTimer.current = null; load(); }, 800);
        })
        .subscribe();
    } catch (e) { channel = null; }
    return () => { if (channel) { try { supabase.removeChannel(channel); } catch (e) { /* already gone */ } } };
  }, [profile?.id, canImport, load]);
  /* the sorting function, asked once a session and only once somebody is a
     target: anything but JSON { ready: true } is not ready, and says nothing */
  useEffect(() => {
    if (!canImport || !importTargets.length || readyAsked.current) return;
    readyAsked.current = true;
    fetch("/.netlify/functions/lesson-import", { headers: { accept: "application/json" } })
      .then((r) => (r.ok && /json/i.test(r.headers.get("content-type") || "") ? r.json() : null))
      .then((j) => setImportReady(!!(j && j.ready === true)))
      .catch(() => setImportReady(false));
    fetch("/.netlify/functions/voice-text", { headers: { accept: "application/json" } })
      .then((r) => (r.ok && /json/i.test(r.headers.get("content-type") || "") ? r.json() : null))
      .then((j) => setVoiceReady(!!(j && j.ready === true)))
      .catch(() => setVoiceReady(false));
  }, [canImport, importTargets.length]);

  /* a member, or an adult for a junior, out of one group lesson or back in */
  const setGroupAbsence = async (bookingId, playerId, out) => {
    const { error } = await supabase.rpc("set_group_absence", { p_booking: bookingId, p_player: playerId, p_out: !!out });
    if (error) return { error: { message: rpcMessage(error, "Couldn't save that. Please try again.") } };
    await load();
    return {};
  };

  /* LEAVE A COACH: the one named where the project carries more than one (11 December), else the one — for
     yourself, or (parting ways, the same day) for a junior you look after (`playerId`). The database cancels the
     lessons ahead between the two, ends their standing arrangements, keeps everything else, and tells the other
     side once; `count` is how many lessons ahead it cancelled. Named arguments, so an older project's
     leave_coach(p_coach) still answers a call for yourself. */
  const leaveCoach = async (coachId, playerId = null) => {
    const args = { ...(multiCoach && coachId ? { p_coach: coachId } : {}), ...(playerId && playerId !== profile.id ? { p_player: playerId, p_coach: coachId || null } : {}) };
    const { data: n, error } = await supabase.rpc("leave_coach", args);
    if (error) return { error: { message: rpcMessage(error, "Couldn't leave. Please try again.") } };
    await load();
    return { count: typeof n === "number" ? n : 0 };
  };
  /* THE COACH REMOVES A PLAYER from their roster (11 December): behind the coach's password, which the caller asks
     first (verifyPassword). The same ending as a player leaving; `count` the lessons ahead it cancelled. */
  const endCoaching = async (playerId) => {
    const { data: n, error } = await supabase.rpc("end_coaching", { p_player: playerId });
    if (error) return { error: { message: rpcMessage(error, "Couldn't remove them. Please try again.") } };
    await load();
    return { count: typeof n === "number" ? n : 0 };
  };
  /* EARLIER LESSONS SHARED WITH A COACH, AND STOPPED (11 December): the player's own lessons with other coaches,
     all of them (no list) or the ones ticked, for themselves or a junior they look after. `count`: how many. */
  const shareLessons = async (coachId, lessonIds = null, playerId = null) => {
    const { data: n, error } = await supabase.rpc("share_lessons", { p_coach: coachId, p_lessons: lessonIds && lessonIds.length ? lessonIds : null, p_player: playerId && playerId !== profile.id ? playerId : null });
    if (error) return { error: { message: rpcMessage(error, "Couldn't share those lessons.") } };
    await load();
    return { count: typeof n === "number" ? n : 0 };
  };
  const unshareLessons = async (coachId, lessonIds = null, playerId = null) => {
    const { data: n, error } = await supabase.rpc("unshare_lessons", { p_coach: coachId, p_lessons: lessonIds && lessonIds.length ? lessonIds : null, p_player: playerId && playerId !== profile.id ? playerId : null });
    if (error) return { error: { message: rpcMessage(error, "Couldn't stop sharing.") } };
    await load();
    return { count: typeof n === "number" ? n : 0 };
  };

  const leaveFamily = async () => {
    const { error } = await supabase.rpc("leave_family");
    if (error) return { error: { message: rpcMessage(error, "Couldn't leave. Please try again.") } };
    await load();
    return {};
  };

  /* DELETES THIS ACCOUNT, FOR GOOD — the database first (11 December). One
     call, one transaction: what the account's going does to everybody else
     is delete_my_account()'s (nosca.sql section 9) — the lessons ahead
     cancelled and the other side told, a coach's lessons kept by the players
     they were with, a parent's clips and lines kept by the child. The files
     are the hourly sweep's: every file no row names any more goes once it is
     two days old (netlify/functions/import-sweep.mjs). The app used to list
     and remove the account's own folders first, and a lost connection
     between the two left a coach's account standing with every player's
     clips gone; nor can a phone tell which of its files another account's
     lessons still name. What only the phone holds it removes once the
     database has said the account is gone: its downloads and their files,
     the posters, the kept copy, the outbox, an import's manifest, and every
     key filed under the account's id. */
  const deleteAccount = async () => {
    const { error } = await supabase.rpc("delete_my_account");
    if (error) return { error: { message: error.message } };
    /* AND WHAT THIS PHONE KEPT OF IT (5 December). The account went and its
       copy stayed: the last load (every lesson's note, the roster, the
       messages), the posters, and the keys kept under the account's id —
       a coach's notes on players among them where the column is missing —
       all on a phone that may be handed on. clearOwner was written for
       exactly this and never called. */
    try { await clearOwner(profile.id); } catch (e) { /* the account is gone either way */ }
    try {
      const mine = [];
      for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && k.startsWith("nosca.") && k.endsWith(`.${profile.id}`)) mine.push(k); }
      mine.forEach((k) => localStorage.removeItem(k));
    } catch (e) { /* private mode */ }
    await supabase.auth.signOut();
    return {};
  };

  /* DOWNLOAD MY DATA (11 December; GDPR Articles 15 and 20): everything Nosca
     holds about this person as one object. export_my_data() reads it as them
     (security invoker), so it holds nothing the policies would not hand them;
     the address they sign in with is the sign-in's, and joins it here. A
     project whose SQL has not been re-run says it isn't available yet. */
  const exportMyData = async (email) => {
    const { data: d, error } = await supabase.rpc("export_my_data");
    if (error) return { error: { message: rpcMessage(error, "Couldn't make the file. Please try again.") } };
    if (!d || typeof d !== "object") return { error: { message: "Couldn't make the file. Please try again." } };
    const { exported_at: at, ...rest } = d;
    return { data: { about: "Everything Nosca holds about you", exported_at: at || new Date().toISOString(), email: email || null, ...rest } };
  };

  /* Verifies the password belongs to this account, by signing in again
     with it. Supabase has no "check password" call, and doing it this
     way means a wrong password is rejected by the server rather than
     by anything the app could be tricked into skipping. */
  /* ---------------- THE IMPORT (docs/import/SPEC.md) ----------------
     The job (src/lib/chatImport/job.js) calls these and nothing else: never
     logLesson, never uploadFiles. Every write is a function the database
     checks; every refusal comes back in the database's own words. */
  const importBegin = async (id, playerId, sport) => {
    const { data: d, error } = await supabase.rpc("import_begin", { p_id: id, p_player: playerId, p_sport: sport, p_source: "whatsapp" });
    if (error) return { error: { message: rpcMessage(error, "Couldn't import") } };
    return { data: d };
  };
  /* a wave of whole lessons, or the last call (done); the importer's screens fill from the top */
  const importLessons = async (id, list, done) => {
    const { data: d, error } = await supabase.rpc("import_lessons", { p_id: id, p_lessons: list || [], p_done: !!done });
    if (error) return { error: { message: rpcMessage(error, "Couldn't import") } };
    ((d && d.lessons) || []).forEach((x) => { if (x && x.id) mediaCache.current.delete(x.id); });
    await load();
    return { data: d };
  };
  /* one file into the batch's folder, never over another: "already exists" is
     said as such (the job compares sizes), anything else in the hook's words */
  const importUpload = async (path, blob, type) => {
    let res;
    try { res = await supabase.storage.from("media").upload(path, blob, { contentType: type || undefined, cacheControl: "3600", upsert: false }); }
    catch (e) { res = { error: e }; }
    if (!res.error) return {};
    const m = String(res.error.message || res.error.error || res.error.statusCode || "");
    if (/already exists|duplicate|409/i.test(m)) return { exists: true };
    const network = /network|fetch|load failed/i.test(m);
    const why = /quota|insufficient|storage is full|space/i.test(m) ? "Storage is full"
      : /exceeded|too large|413|maximum/i.test(m) ? `Too big for the storage limit (${MAX_UPLOAD_MB} MB).`
      : network ? "The connection dropped."
      : /not allowed|policy|row-level|403/i.test(m) ? "Nosca couldn't store this file. Try again, and contact us if it keeps happening."
      : "The upload failed. Try again in a moment.";
    if (m && !network) console.info("upload:", m);
    return { error: why, network };
  };
  /* the batch's folder as Storage lists it, a thousand at a time: what is already up */
  const importList = async (batchId, search) => {
    const out = [];
    for (let offset = 0; ; offset += 1000) {
      const { data: rows, error } = await supabase.storage.from("media").list(`import/${batchId}`, { limit: 1000, offset, ...(search ? { search } : {}) });
      if (error) return out.length ? { data: out } : { error: { message: error.message } };
      for (const x of rows || []) if (x && x.name && x.id !== null) out.push({ name: x.name, size: x.metadata ? Number(x.metadata.size) : null });
      if (!rows || rows.length < 1000) return { data: out };
    }
  };
  /* the files a lesson already carries, by their hashes: an import's second chat adds only what is new */
  const importHashes = async (lessonIds) => {
    const ids = [...new Set((lessonIds || []).filter(Boolean))];
    const out = new Map(); if (!ids.length) return { data: out };
    const { data: rows, error } = await supabase.from("lesson_media").select("lesson_id, import_hash").in("lesson_id", ids);
    if (error) return { error: { message: error.message }, data: out };
    (rows || []).forEach((r) => { if (!r.import_hash) return; if (!out.has(r.lesson_id)) out.set(r.lesson_id, new Set()); out.get(r.lesson_id).add(r.import_hash); });
    return { data: out };
  };
  /* an import removed whole, or one of its lessons; the files go with the sweep within the hour */
  const undoImport = async (id, lessonId) => {
    const { data: d, error } = await supabase.rpc("undo_import", { p_id: id, p_lesson: lessonId || null });
    if (error) return { error: { message: rpcMessage(error, "Couldn't remove the import") } };
    await load();
    return { data: d };
  };
  /* the coach's switch: players and parents may import their chats with them */
  const setPlayerImports = async (on) => savePrefs({ player_imports: !!on });
  /* ONE DAY SENT TO BE SORTED: the relative path on whichever site served
     the app, the person's own token, and nothing but JSON taken as an
     answer — Netlify's own 502 on an overrun is busy, like any 5xx */
  /* A VOICE NOTE INTO WORDS (netlify/functions/voice-text.mjs): the file's own bytes, who the import is for, and
     the answers the sorter gives — ok with the words, skip for a file it cannot read, and the same busy · over ·
     paused · unavailable · signin the runner already knows. Longer than the function may run is busy. */
  const importVoice = async (blob, { player, ext }) => {
    let token = null;
    try { token = (await supabase.auth.getSession()).data.session?.access_token || null; } catch (e) { token = null; }
    if (!token) return { status: "signin" };
    let res, j = null;
    const stop = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = stop ? setTimeout(() => stop.abort(), 30000) : null;
    try {
      res = await fetch("/.netlify/functions/voice-text", { method: "POST", body: blob, signal: stop ? stop.signal : undefined,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/octet-stream", "x-nosca-player": String(player || ""), "x-nosca-ext": String(ext || "") } });
      try { j = await res.json(); } catch (e) { j = null; }
    } catch (e) {
      return typeof navigator !== "undefined" && navigator.onLine === false ? { status: "offline" } : { status: "busy", retryAfter: 2 };
    } finally { if (timer) clearTimeout(timer); }
    if (res.status === 401) return { status: "signin" };
    if (res.status === 403) return { status: "refused" };
    if (res.status === 413) return { status: "skip" };
    if (res.status === 400) return { status: "failed" };
    if (res.status >= 500 || !j || typeof j !== "object" || !j.status) return { status: "busy", retryAfter: 2 };
    return j;
  };
  const importSort = async (body) => {
    let token = null;
    try { token = (await supabase.auth.getSession()).data.session?.access_token || null; } catch (e) { token = null; }
    if (!token) return { status: "signin" };
    let res, j = null;
    /* a deadline of the phone's own: the function answers inside Netlify's limit (10 seconds, 26 at the most when
       support raises it), so nothing worth waiting for comes later than IMPORT_FETCH_MS — a request that stalls on
       a mobile connection is busy, and the runner's own halving and Retry take the day on, where it held one of
       the three places in the queue for as long as the browser kept the socket (launch, 28 November) */
    const stop = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = stop ? setTimeout(() => stop.abort(), IMPORT_FETCH_MS) : null;
    try {
      res = await fetch("/.netlify/functions/lesson-import", { method: "POST", headers: { authorization: `Bearer ${token}`, "content-type": "application/json" }, body: JSON.stringify(body), signal: stop ? stop.signal : undefined });
      try { j = await res.json(); } catch (e) { j = null; }
    } catch (e) {
      return typeof navigator !== "undefined" && navigator.onLine === false ? { status: "offline" } : { status: "busy", retryAfter: 2 };
    } finally { if (timer) clearTimeout(timer); }
    if (res.status === 401) return { status: "signin" };
    if (res.status === 403) return { status: "refused" };
    if (res.status === 400) return { status: "failed" };
    if (res.status >= 500 || !j || typeof j !== "object") return { status: "busy", retryAfter: 2 };
    return j;
  };

  const verifyPassword = async (password) => {
    /* the address off the session the phone holds: asking the server for it was a round trip, and with no
       network it came back empty and the answer was "Couldn't confirm your account" */
    const email = profile?.email || (await supabase.auth.getSession()).data?.session?.user?.email;
    if (!email) return { error: "Couldn't confirm your account." };
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    /* wrong only when the server said so: with no network it was "not right" too, and a coach calling a day off
       from a wet car park was told their own password was wrong */
    if (error) return { error: netFail(error) ? NO_REACH : /rate limit|too many/i.test(String(error.message || "")) ? "Too many tries. Wait a minute." : "That password isn't right." };
    return {};
  };

  /* Everything attached to a lesson, each with a signed URL valid for
     an hour, cached for the session (see MEDIA_TTL).

     SIGNED TOGETHER (28 November). Every lesson asked for within one
     beat — a list's rows mount together, each asking for its own — goes
     in one batch: one read of lesson_media for all of them and one
     createSignedUrls for every file and every poster beside it
     (`<path>.jpg`, posters.js). A coach's archive of forty lessons was
     eighty round trips before the first picture; it is two. A poster
     that is not there signs as an error of its own and the file beside
     it is untouched: the item's `poster` is then null, which is how the
     phone knows to make one. */
  const buildItems = (rows, signedFor) => {
    /* clips and photos first, in the order they came; voice notes after.
       The first file is the poster and what the feed plays, and a note
       is neither — and a marked-up take arrives newest, so this is also
       what keeps it in front of the note beside the clip it replaced. */
    const sorted = [...rows].sort((a, b) => (a.kind === "audio") - (b.kind === "audio"));
    /* Every row is kept, url or not. A file that would not sign is a
       file the person is told about, not one that quietly disappears. */
    return sorted.map((m) => ({
      id: m.id,
      type: m.kind,                                   // video · photo · audio
      kind: m.kind,
      url: signedFor(m.storage_path),
      poster: m.kind === "video" || m.kind === "photo" ? signedFor(posterPathOf(m.storage_path)) : undefined,
      /* whose folder it is under — the first segment is the uploader's
         id, so a sent clip can tell the coach's take from its own file */
      path: m.storage_path,
      /* a voice note's words, where the import wrote them down */
      transcript: m.transcript || null,
      /* strip the "<millis>-<token>-" the upload prefixes, and the older
         "<millis>-" shape from files stored before that changed */
      name: m.storage_path.split("/").pop().replace(/^\d+-[0-9a-z]{6,8}-/i, "").replace(/^\d+-/, ""),
    }));
  };
  const signChunk = async (ids, want) => {
    let rows = null, error = null;
    try { ({ data: rows, error } = await supabase.from("lesson_media")
      .select("*").in("lesson_id", ids).order("created_at")); } catch (e) { error = e; }
    if (error || !rows) { ids.forEach((id) => want.get(id).resolve([])); return; }
    const by = new Map(ids.map((id) => [String(id), []]));
    rows.forEach((r) => { const k = String(r.lesson_id); if (by.has(k)) by.get(k).push(r); });
    const paths = [];
    rows.forEach((r) => { paths.push(r.storage_path); if (r.kind === "video" || r.kind === "photo") paths.push(posterPathOf(r.storage_path)); });
    let signed = null, signErr = null;
    if (paths.length) {
      try { ({ data: signed, error: signErr } = await supabase.storage.from("media").createSignedUrls(paths, 3600)); } catch (e) { signErr = e; }
    }
    const byPath = new Map();
    (signed || []).forEach((x, i) => { const pth = (x && x.path) || paths[i]; if (x && !x.error && x.signedUrl) byPath.set(pth, x.signedUrl); });
    const signedFor = (pth) => byPath.get(pth) || null;
    ids.forEach((id) => {
      const list = by.get(String(id)) || [];
      const { expected, resolve } = want.get(id);
      if (!list.length) { noteLead(id, null); resolve([]); return; }
      const items = buildItems(list, signedFor);
      /* Only a complete set is worth remembering; a partial one would be
         served as the truth until the TTL ran out — and remember the
         count we were TOLD to expect, not how many rows we found:
         `expected` falls back to the video count, which is not the same
         number as the file count on a lesson with a photo */
      if (!signErr && items.every((m) => m.url)) mediaCache.current.set(id, { at: Date.now(), count: expected == null ? null : expected, items });
      noteLead(id, items[0]);
      resolve(items);
    });
  };
  const flushMedia = () => {
    const want = mediaBatch.current; mediaBatch.current = null;
    if (!want || !want.size) return;
    const ids = [...want.keys()];
    for (let i = 0; i < ids.length; i += 40) signChunk(ids.slice(i, i + 40), want);
  };
  const lessonMedia = (lessonId, expected) => new Promise((resolve) => {
    if (!mediaBatch.current) { mediaBatch.current = new Map(); setTimeout(flushMedia, 12); }
    const had = mediaBatch.current.get(lessonId);
    if (had) { const was = had.resolve; had.resolve = (x) => { was(x); resolve(x); }; return; }
    mediaBatch.current.set(lessonId, { expected, resolve });
  });
  /* Two callers can want the same lesson at once — the feed prefetch and
     the lesson the person just opened. Without this they both sign the
     same set, because the cache is only written after the round trip.
     One request in the air per lesson, shared by everyone waiting. A hit
     is only good while the lesson still claims the same number of files:
     the other party adding a clip used to be invisible for fifty minutes,
     because nothing on the reader's side ever cleared this. */
  const lessonMediaShared = (lessonId, expected) => {
    const flying = mediaFlight.current.get(lessonId);
    if (flying) return flying;
    const hit = mediaCache.current.get(lessonId);
    const stale = hit && expected != null && hit.count != null && hit.count !== expected;
    if (hit && !stale && Date.now() - hit.at < MEDIA_TTL) return Promise.resolve(hit.items);
    const p = lessonMedia(lessonId, expected).finally(() => mediaFlight.current.delete(lessonId));
    mediaFlight.current.set(lessonId, p);
    return p;
  };
  const mediaFor = lessonMediaShared;

  /* THE COACH IN USE (11 December): where a player has more than one coach, what they read is that coach's —
     their lessons, drills, tips, bookings and the thread with them — and the rest waits behind the swap; a
     coach's own lessons and diary, and a junior's whom an adult looks after, are never narrowed. */
  const scopeTo = multiCoach && links && Array.isArray(links.coaches) && links.coaches.length > 1 ? (activeCoach || links.coach) : null;
  const meNow = profile ? profile.id : null;
  /* A FORMER COACH'S LESSONS STAY IN VIEW (11 December): narrowed only between the coaches a player has now, they
     go with the coach of the same sport, else the first — never out of sight behind the swap */
  const homeOf = (cid) => {
    if (!scopeTo || !cid || (links.coaches || []).includes(cid)) return cid;
    const was = pastPeople.find((x) => x.id === cid && x.coachId === cid && x.playerId === meNow);
    if (!was) return cid;
    const same = coaches.find((c) => c.sport && was.sport && c.sport === was.sport);
    return same ? same.id : (links.coach || cid);
  };
  const otherCoach = (cid) => !!scopeTo && !!cid && homeOf(cid) !== scopeTo && cid !== meNow;
  const shownLessons = scopeTo ? lessons.filter((l) => !(otherCoach(l.coachId) && (l.playerId === meNow || l.playerId == null))) : lessons;
  const shownDrills = scopeTo ? drills.filter((d) => !(d.playerId === meNow && otherCoach(d.coachId))) : drills;
  const shownTips = scopeTo ? tips.filter((t) => !(t.playerId === meNow && otherCoach(t.coachId))) : tips;
  /* bookings are kept by day ("11-05": [...]) */
  const shownBookings = scopeTo ? Object.fromEntries(Object.entries(bookings || {})
    .map(([k, day]) => [k, (day || []).filter((b) => !(otherCoach(b.coachId) && (b.playerId === meNow || b.playerId == null)))])
    .filter(([, day]) => day.length)) : bookings;
  const shownThreads = scopeTo ? threads.map((th) => {
    /* a closed thread with a former coach is its own, whoever is in use */
    if (th.playerId !== meNow || th.closed) return th;
    const msgs = th.messages.filter((m) => !otherCoach(m.coachId));
    if (!msgs.length) return null;
    return { ...th, coachId: scopeTo, messages: msgs, unread: msgs.filter((x) => x.unread).length, last: msgs[msgs.length - 1].body || "", when: relTime(msgs[msgs.length - 1].iso) };
  }).filter(Boolean) : threads;
  const activeInfo = scopeTo ? (coaches.find((c) => c.id === scopeTo) || null) : null;
  /* what waits with each of the other coaches, for the swap to say */
  const waitingByCoach = {};
  if (scopeTo) threads.forEach((th) => { if (th.playerId === meNow && !th.closed) th.messages.forEach((m) => { if (m.unread && otherCoach(m.coachId)) waitingByCoach[m.coachId] = (waitingByCoach[m.coachId] || 0) + 1; }); });
  /* the swap: instant for what is on the phone, and a load behind it for the rest (the review, the summary) */
  const setActiveCoach = (id) => {
    if (!id || id === activeCoachRef.current || !(links && (links.coaches || []).includes(id))) return false;
    activeCoachRef.current = id; setActiveCoachState(id);
    try { if (coachKey) localStorage.setItem(coachKey, id); } catch (e) { /* nothing kept on the phone: the swap lasts the sitting */ }
    setLinks((l) => (l ? { ...l, coach: id } : l));
    load();
    return true;
  };
  const api = {
    loading, loadError, offline, isCoach, inviteCode, people,
    coachName: activeInfo ? activeInfo.name : coachName, coachSport: activeInfo ? (activeInfo.sport || coachSport) : coachSport, coach: activeInfo || coach,
    /* a player's coaches (11 December): every one, the one in use, the swap, and what waits with the others */
    multiCoach, coaches, activeCoachId: scopeTo || (links ? links.coach : null), setActiveCoach, waitingByCoach,
    coachIds: links && Array.isArray(links.coaches) ? links.coaches : (links && links.coach ? [links.coach] : []),
    coachedIds,
    /* every lesson, booking, drill and tip whatever coach is in use: a notice about another coach's swaps first */
    lessonsAll: lessons, bookingsAll: bookings, drillsAll: drills, tipsAll: tips,
    /* the family: { id, code, name, displayName, members } or null; the
       juniors an adult looks after; each one's coach's hours */
    family, dependants, hoursByPlayer,
    /* the family's door: whether the project carries it, the ask this person has out, the asks waiting on their family */
    familyDoor, familyAsk, familyAsks,
    /* who is asking to join this coach; the request a player has out;
       who last declined them */
    requests, myRequest, declinedBy,
    notifications, unreadCount: notifications.filter((n) => !n.readAt).length,
    markNotificationsRead, clearNotification, clearNotifications,
    me, avatarUrl: avatarUrl(me?.avatar_path || null), uploadAvatar, removeAvatar,
    uploads, retryUploads, dismissUploads,
    roster, lessons: shownLessons, drills: shownDrills, tips: shownTips, registers, registerDays, registersByDay,
    /* when the last load reached the server — never the kept copy — and whether its lessons were every one */
    loadedAt: offline ? 0 : goodAt, lessonsWhole: lessonsWhole.current,
    bookings: shownBookings, competitions, recurring, prefs, threads: shownThreads,
    reviewSummary, myReview, reviews, busyByPlayer,
    coachAvailability: scopeTo ? (hoursByCoach[scopeTo] || {}) : coachAvailability,
    busySlots: scopeTo ? (busyByCoach[scopeTo] || []) : busySlots,
    reload: load,
    logLesson, updateLesson, deleteLesson, removeLessonMedia, addLessonMedia, binLessonForAll, askDeleteLesson, canDeleteForAll,
    setDrill, setDrills: assignDrills, drillsDue, reminderOn, setReminderTime, noteUpload, onUploadRetry, canSendClip, cancelReasons, bookingNotes, canRsvp, setGroupAbsence, canMove, askMove, seriesLinks, updateRecurring, seriesBookings, linkSeries, sendClip, logPractice, markLessonSeen, updateDrill, removeDrill, tickDrill, setTip, takeRegister, mediaFor, lessonMedia: lessonMediaShared, requestRating,
    addBooking, addBookings, cancelBooking, offerTime, confirmBooking, callOffDay, callOffBookings, moveBooking,
    addCompetition, removeCompetition,
    addRecurring, removeRecurring,
    savePrefs, saveAvailability, saveGroups, updateProfile, changePassword, sendMessage, broadcast, markRead, submitReview, setLessonExtras,
    joinCoach, respondToRequest, cancelRequest, leaveCoach,
    /* parting ways (11 December): who has been parted from, whether the project carries it, the shares, and the calls */
    pastPeople, canPart, shares, endCoaching, shareLessons, unshareLessons,
    createFamily, joinFamily, renameFamily, leaveFamily,
    answerFamilyRequest, cancelFamilyRequest, newFamilyCode, removeFamilyMember,
    verifyPassword, deleteAccount, exportMyData, lookupCode,
    /* GROWING UP (11 December): whether this person books and messages for themselves (managesSelf — anybody but a
       junior without the sixteen step); a junior's own step (`selfStep`, with the adults who still read everything,
       by first name); whether the project carries it (canStep); and the three calls */
    managesSelf, canStep, selfStep: (() => {
      if (isCoach || !meRow || !juniorBy(meRow)) return null;
      const s = stepOf(meRow); if (!s) return null;
      const nameOf = (id) => { const p = id ? (people.find((x) => x.id === id) || ((family && family.members) || []).find((x) => x.id === id)) : null; return p && p.name ? String(p.name).split(" ")[0] : null; };
      const adults = ((family && family.members) || []).filter((m) => !m.me && m.adult).map((m) => String(m.name || "").split(" ")[0]).filter(Boolean);
      return { ...s, okByName: nameOf(s.okBy), noByName: nameOf(s.noBy), adults };
    })(),
    answerSelfStep, askSelfStep, setJuniorBirthday,
    /* the pilot's door, for the founder's own account */
    listAccessCodes, issueAccessCode, revokeAccessCode, setCoachSignup,
    /* a player who coaches too (12 December) */
    canCoachToo, accessDoor, lookupAccess, becomeCoach,
    /* the import: whether the project carries it, for whom, whether the function is ready, the batches, and the calls */
    canImport, importTargets, importReady, imports,
    importBegin, importLessons, importUpload, importList, importHashes, undoImport, setPlayerImports, importSort, importVoice, voiceReady,
    hasFamily: links ? !!links.family : !!profile?.family_id,
    hasCoach: links ? !!links.coach : !!profile?.coach_id,
    /* the ids behind those, so a join link can tell "already with them" apart */
    coachId: links ? links.coach : (profile?.coach_id || null),
    familyId: links ? links.family : (profile?.family_id || null),
  };
  /* a write that never reached the server says so, whichever write it was (WRITES, above) */
  for (const k of WRITES) if (typeof api[k] === "function") api[k] = reached(api[k]);
  return api;
}
