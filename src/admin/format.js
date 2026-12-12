/* THE PANEL'S WORDS FOR NUMBERS, DAYS AND PEOPLE — the app's own forms
   (CLAUDE.md, "One date, one time"): Thu 24 Sep, 9:00 am; Today and
   Yesterday where a day is near; the year only when it is not this one. */
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const DAYS_LONG = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const MONTHS_LONG = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

const asDate = (v) => {
  if (!v) return null;
  if (v instanceof Date) return v;
  const s = String(v);
  /* a date column is a day, never midnight UTC (CLAUDE.md: "A date column is a day, not a moment") */
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  const d = m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : new Date(s);
  return Number.isNaN(d.getTime()) ? null : d;
};
const sameDay = (a, b) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();

export const nice = (v) => {
  const d = asDate(v); if (!d) return "";
  const yr = d.getFullYear() !== new Date().getFullYear() ? ` ${d.getFullYear()}` : "";
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}${yr}`;
};
/* Today · Yesterday · Sat 5 Dec */
export const dayWord = (v) => {
  const d = asDate(v); if (!d) return "";
  const now = new Date(), y = new Date(now); y.setDate(now.getDate() - 1);
  if (sameDay(d, now)) return "Today";
  if (sameDay(d, y)) return "Yesterday";
  return nice(d);
};
export const clock = (v) => {
  const d = asDate(v); if (!d) return "";
  const h = d.getHours(), m = d.getMinutes();
  return `${h % 12 || 12}:${String(m).padStart(2, "0")} ${h < 12 ? "am" : "pm"}`;
};
/* inside a sentence: "today", "yesterday", "Sat 5 Dec" */
export const dayInLine = (v) => { const w = dayWord(v); return w === "Today" || w === "Yesterday" ? w.toLowerCase() : w; };
/* a moment: "Today · 9:15 am", "Sat 5 Dec · 6:40 pm" */
export const when = (v) => { const d = asDate(v); return d ? `${dayWord(d)} · ${clock(d)}` : ""; };
export const longDay = (v = new Date()) => { const d = asDate(v); return d ? `${DAYS_LONG[d.getDay()]} ${d.getDate()} ${MONTHS_LONG[d.getMonth()]}` : ""; };
/* a week, by its Monday: "7 Dec" */
export const weekOf = (v) => { const d = asDate(v); return d ? `${d.getDate()} ${MONTHS[d.getMonth()]}` : ""; };

const NF = new Intl.NumberFormat("en-IE");
export const num = (n) => NF.format(Number(n) || 0);
export const plural = (n, one, many = `${one}s`) => `${num(n)} ${Number(n) === 1 ? one : many}`;
export const bytes = (n) => {
  const v = Number(n) || 0;
  if (v < 1000) return `${v} B`;
  const units = ["KB", "MB", "GB", "TB"]; let x = v / 1000, i = 0;
  while (x >= 1000 && i < units.length - 1) { x /= 1000; i += 1; }
  return `${x >= 100 ? Math.round(x) : x.toFixed(1).replace(/\.0$/, "")} ${units[i]}`;
};

export const KIND = { coach: "Coach", player: "Player", parent: "Parent", junior: "Junior" };
export const KINDS = { coach: "Coaches", player: "Players", parent: "Parents", junior: "Juniors" };
export const SPORT = { golf: "Golf", tennis: "Tennis", rowing: "Rowing", squash: "Squash", padel: "Padel", equestrian: "Equestrian" };
export const sportOf = (s) => SPORT[s] || (s ? String(s)[0].toUpperCase() + String(s).slice(1) : "");
export const initials = (name) => String(name || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0] || "").join("").toUpperCase() || "?";
export const firstName = (name) => String(name || "").trim().split(/\s+/)[0] || "";

/* WHAT THE LOG SAYS, in a sentence: the action and whose account it was */
export const ACTIONS = {
  "account.ban": "Banned", "account.unban": "Lifted the ban on", "account.delete": "Deleted the account of", "account.export": "Downloaded the data of",
  "code.create": "Made a pilot code", "code.revoke": "Revoked a pilot code", "signup.open": "Opened coach sign-up to all", "signup.code": "Put coach sign-up back behind a code",
  "admin.open": "Signed in to the panel", "dashboard.view": "Looked at the overview", "people.search": "Looked through people", "person.view": "Looked at",
  "codes.view": "Looked at the pilot codes", "feedback.view": "Read the feedback", "health.view": "Looked at the system",
};
export const isLook = (action) => /\.view$/.test(action) || action === "people.search" || action === "admin.open";
