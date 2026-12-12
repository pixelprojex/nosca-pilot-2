import React, { useEffect, useRef, useState } from "react";
import { ArrowUpRight, Check, ChevronLeft, Eye } from "lucide-react";
import { supabase, LINK_ERROR, LINK_KINDS, dropHeldLink } from "../lib/supabase";
import { useAuth } from "../lib/AuthContext";
import { isIos, isStandalone } from "../lib/install";
import { isNative, publicOrigin, openExternal } from "../lib/native";
import { FAMILY_WAIT } from "../lib/useNoscaData";
import {
  ThemeCtx, NEUTRAL_PAPER as NEUTRAL, BRAND, SPORTS, tr, ui, display, TYPE, R, DANGER, STEADY, SPACE, useT, lipOf, SOFT_LIP, EDGE_W,
  hapticSuccess, hapticWarn, haptic, openAbout, Mark, Choice, Button, FOIL, MicBtn, SportGrid,
  CodeBoxes, DobBox, sportPhoto, FoilStyle, foilPaint, LegalText, legalDoc,
} from "../Nosca";

/* SIGN UP AND SIGN IN
 *
 * One call creates the account. Everything the profile needs travels
 * with it as metadata, and a database trigger writes the profile row
 * inside the same transaction. There is no second step that can fail.
 *
 * One decision per screen, cheapest first, commitment last:
 *
 *   coach    join as → access code (while the pilot is by invitation)
 *            → main sport → your details
 *   parent   join as → main sport → your details → your family
 *   player   join as → main sport → your details (with date of
 *            birth) → your codes
 *
 * Whether a player is under 18 comes from the date of birth — it is
 * not asked as a question. Under 18s must join with a parent's family
 * code; the parent is the consenting adult. Adults may skip the codes.
 *
 * Codes are checked live, before the account exists, because the
 * database deliberately never fails a sign-up over a code it doesn't
 * recognise — without the check a mistyped code would create the
 * account silently unlinked.
 *
 * THE PILOT'S DOOR (5 December). The founder: "we are now accepting
 * coaches to test the pilot, and they will contact me for a code." A
 * coach's account is made only with an access code he issued (nosca.sql
 * section 5b: the trigger claims it with the account, so the database
 * decides, not this screen). The code is asked for first, straight after
 * Join as — nobody types their details to learn at the end that they
 * needed one — and checked live like the other codes
 * (find_access_code): a tick, or one plain line for a code that is not
 * one, or is used, no longer valid or expired. Under the boxes one quiet
 * line for a coach with no code. `?access=CODE` is the founder's link:
 * sign-up opens as a coach with the boxes filled. The step is there only
 * while the database says a code is asked for (coach_signup_open): once
 * the founder opens sign-up to all coaches, or on a project whose SQL
 * has not been re-run (no such function, no door), a coach goes straight
 * on to Main sport as before and no box is ever shown that does nothing.
 *
 * GREAT AND SIMPLE (28 November). The founder: the sign-in and create an
 * account page "should also look great while not overcomplicated … cut
 * down on text … very short lines". So every screen is one shell
 * (`AuthShell`: Back, the brand's mark in the middle of the bar — the
 * one green thing before a sport — the title, the body, the one key at
 * the foot); a choice is a tap that answers and goes on (Join as, Main
 * sport — the chosen tile shows for a beat, then the next screen), so
 * those two screens carry no Continue; the fields are the app's own text
 * box (the wash on its soft foot, 16px, a red ring and one plain line
 * under it for a problem); every message the server's words become is
 * one short line (`friendly`). A Home Screen
 * app on an iPhone has its own storage, so somebody who signed up in
 * Safari is signed out there: it opens on Sign in, saying so in one line,
 * with Create account under it for the person who has no account yet. */

const MIN_PASS = 8;
const ADULT = 18;
const FAMILY_REQUIRED = "Ask a parent: Settings › Family";
const ALREADY = "There's already an account with that email";

/* the server's words, as one short line a person can act on */
export const friendly = (msg) => {
  const m = (msg || "").toLowerCase();
  if (m.includes("already registered") || m.includes("already exists") || m.includes("already been registered"))
    return ALREADY;
  /* an account the founder has banned (auth.users.banned_until): said plainly, never the server's "User is banned" */
  if (m.includes("banned")) return "This account has been banned from Nosca";
  if (m.includes("invalid login")) return "That email and password don't match";
  if (m.includes("email not confirmed")) return "Confirm your email first. Check your inbox";
  if (m.includes("different from the old")) return "That's already your password";
  if (m.includes("password") && (m.includes("at least") || m.includes("too short") || m.includes("characters") || m.includes("weak")))
    return `Use at least ${MIN_PASS} characters`;
  if (m.includes("email rate limit") || m.includes("email_send_rate")) return "Too many emails just now. Try again in an hour";
  if (m.includes("not authorized") || m.includes("not authorised")) return "Email can't be sent to this address yet";
  /* the project's email sender refused or could not be reached ("Error sending confirmation email", "… recovery
     email"): the server's words went straight to the screen */
  if (m.includes("error sending")) return "The email couldn't be sent just now. Try again in a minute";
  if (m.includes("rate limit") || m.includes("too many")) return "Too many tries. Wait a minute";
  if (m.includes("database error")) return "Something went wrong. Try again";
  if (m.includes("failed to fetch") || m.includes("networkerror") || m.includes("network request failed") || m.includes("load failed"))
    return "No connection. Try again";
  return msg || "Something went wrong. Try again";
};

const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test((v || "").trim());
const cleanCode = (v) => (v || "").replace(/[^A-Za-z0-9]/g, "").toUpperCase();

/* THE PILOT'S DOOR. Where a coach without a code asks for one, and the
   two questions the sign-up screen puts to the database before anybody
   is signed in. */
const INSTAGRAM = "https://ig.me/m/noscasports";
/* is a coach asked for an access code — "code" — or not — "open"? null
   when it could not be asked (no network): asked again when it matters.
   A project whose SQL has not been re-run has no such function
   (PGRST202) and no door at all, which is open. */
const askDoor = async () => {
  try {
    const { data, error } = await supabase.rpc("coach_signup_open");
    if (error) return error.code === "PGRST202" ? "open" : null;
    return data === true ? "open" : "code";
  } catch (e) { return null; }
};
/* where a code stands, asked once more after a sign-up the database refused: ok · used · revoked · expired ·
   wait · miss, or null when it could not be asked */
const askAccess = async (code) => {
  try {
    const { data, error } = await supabase.rpc("find_access_code", { p_code: code });
    if (error) return null;
    return data && data.length ? data[0].state || null : "miss";
  } catch (e) { return null; }
};
/* a code that will not do, in one plain line */
const accessIssue = (state) => (state === "miss" ? tr("No access code like that")
  : state === "used" ? tr("That code has already been used")
  : state === "revoked" ? tr("That code is no longer valid")
  : state === "expired" ? tr("That code has expired") : null);

/* Whole years old today. null = not finished typing; "invalid" = not a
   real date. */
function ageFrom(d, m, y) {
  const dd = Number(d), mm = Number(m), yy = Number(y);
  if (!dd || !mm || y.length !== 4) return null;
  if (dd > 31 || mm > 12 || yy < 1900) return "invalid";
  const today = new Date();
  const born = new Date(yy, mm - 1, dd);
  if (isNaN(born.getTime()) || born.getDate() !== dd || born > today) return "invalid";
  let a = today.getFullYear() - yy;
  if (today.getMonth() < mm - 1 || (today.getMonth() === mm - 1 && today.getDate() < dd)) a -= 1;
  return a;
}

const Neutral = ({ children }) => (
  <ThemeCtx.Provider value={NEUTRAL}>
    <div style={{ height: "100dvh", background: NEUTRAL.page }}>{children}</div>
  </ThemeCtx.Provider>
);

const rise = (delay = 0) => ({ animation: `fadeUp 480ms cubic-bezier(.22,1,.36,1) ${delay}ms backwards` });

/* a problem, in one plain line */
const ErrLine = ({ children, center }) => children ? (
  <p role="alert" className={center ? "text-center" : ""} style={{ ...TYPE.small, color: DANGER, marginBottom: SPACE.tight }}>{children}</p>
) : null;

const QuietLink = ({ children, onClick, disabled, tour }) => {
  const t = useT();
  return (
    <button data-tour={tour} onClick={() => { haptic(6); onClick(); }} disabled={disabled}
            className="w-full active:opacity-60 disabled:opacity-40"
            style={{ minHeight: 44, marginTop: 4, fontFamily: ui, fontSize: 15, fontWeight: 600, color: t.sub }}>
      {children}
    </button>
  );
};

/* EVERY SCREEN OF THE FRONT DOOR. The bar: Back on the left, 44 to a
   finger; the brand's mark in the middle, in the card's foil (28
   November: it was the bottle green), as the app's own mark stands
   top-left inside it; `right` (Sign in, on the first question) on the right. Then
   the title, a line under it only when it says something, the body —
   which scrolls, so nothing is ever under the keyboard or the foot — and
   the one key at the foot. */
export function AuthShell({ onBack, right, title, sub, children, footer }) {
  const t = useT();
  return (
    /* one column, 480 at most: on a computer the front door is a phone's width in the middle, never a form stretched across the screen */
    <div data-auth-shell="" className="flex flex-col h-full w-full mx-auto" style={{ background: t.page, maxWidth: 480 }}>
      {/* the front door's fields are one field (the final hour): a placeholder is the app's own grey, never the
          browser's blue-grey, and the date of birth's three boxes stand on the soft foot and the corner every
          other field of the page has */}
      <style>{`[data-auth-shell] input::placeholder{color:${t.faint};opacity:1}[data-dob-row]>input{border-radius:${R.surface}px;box-shadow:${lipOf(SOFT_LIP(t), 2)}}`}</style>
      <div className="shrink-0" style={{ height: "env(safe-area-inset-top, 0px)" }} />
      <div className="relative flex items-center justify-between shrink-0 px-1.5" style={{ height: 52 }}>
        {onBack
          ? <button onClick={() => { haptic(6); onBack(); }} aria-label={tr("Back")} className="flex items-center justify-center active:opacity-40" style={{ width: 44, height: 44 }}>
              <ChevronLeft size={24} color={t.ink} strokeWidth={2} />
            </button>
          : <span style={{ width: 44 }} />}
        {/* the brand's mark in the card's foil, as the app's own stands top-left inside it */}
        <FoilStyle />
        <span aria-hidden="true" data-auth-mark="" className="absolute left-1/2 top-1/2" style={{ transform: "translate(-50%, -50%)" }}><Mark size={30} color={foilPaint(true)} /></span>
        {right || <span style={{ width: 44 }} />}
      </div>
      <div className="flex-1 overflow-y-auto min-h-0 px-6" style={{ overscrollBehavior: "contain" }}>
        <h1 style={{ ...TYPE.screen, color: t.ink, paddingTop: SPACE.tight, ...rise(0) }}>{title}</h1>
        <span aria-hidden="true" data-title-rule="" style={{ display: "block", width: 28, height: 2, borderRadius: 1, background: FOIL, marginTop: 10, ...rise(20) }} />
        {sub && <p data-auth-sub="" style={{ ...TYPE.body, color: t.sub, marginTop: 6, ...rise(40) }}>{sub}</p>}
        <div style={{ paddingTop: SPACE.block - 4, paddingBottom: SPACE.block, ...rise(70) }}>{children}</div>
      </div>
      {footer && <div className="px-6 pt-2 shrink-0" style={{ paddingBottom: "max(20px, env(safe-area-inset-bottom, 20px))" }}>{footer}</div>}
    </div>
  );
}

/* THE TERMS AND THE PRIVACY POLICY, READ HERE (11 December). Sign-up's line asked people to accept two pages
   nobody could open until they had an account (the design audit, 10 December: "Sign-up asks people to accept
   the Terms and Privacy Policy in plain text with no links"). Each is a link now and opens the page over the
   form, which stays as it was typed; Back (or Escape) closes it. The same reader is the gate's /terms and
   /privacy, for anyone, signed in or not, with a way across to the other page (`onOther`). */
export function LegalReader({ doc, onClose, onOther }) {
  const d = legalDoc(doc);
  useEffect(() => {
    const key = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onClose]);
  return (
    <ThemeCtx.Provider value={NEUTRAL}>
      <div data-legal-reader={doc} role="dialog" aria-modal="true" aria-label={d.title} className="fixed inset-0 z-[80]" style={{ background: NEUTRAL.page }}>
        <AuthShell onBack={onClose} title={d.title} sub={d.updated}>
          <LegalText docKey={doc} />
          {onOther && (
            <div style={{ marginTop: SPACE.block }}>
              <Button tone="quiet" tour="legal-other" onClick={onOther}>{doc === "terms" ? tr("Privacy Policy") : tr("Terms of Service")}</Button>
            </div>
          )}
        </AuthShell>
      </div>
    </ThemeCtx.Provider>
  );
}

/* a word in a sentence that opens a page: the sentence's own size, the ink, underlined */
const InlineLink = ({ children, onClick, tour }) => {
  const t = useT();
  return (
    <button type="button" data-tour={tour} onClick={() => { haptic(6); onClick(); }} className="active:opacity-50"
            style={{ font: "inherit", color: t.ink, fontWeight: 600, textDecoration: "underline", textDecorationThickness: 1, textUnderlineOffset: 3, padding: 0, background: "none" }}>
      {children}
    </button>
  );
};

/* THE APP'S OWN TEXT BOX, with its label over it: the wash on its soft
   foot, 54 tall, the words at 16 (under which iOS zooms the page); a
   red ring and one plain line under it for a problem, the brand's ring
   while it is being typed in. A name can be said (the microphone); an
   email or a password cannot, and carries none. */
function AuthField({ label, value, onChange, type = "text", error, onBlur, reveal, autoFocus, autoComplete, inputMode, mic }) {
  const t = useT();
  const [shown, setShown] = useState(false);
  const [focus, setFocus] = useState(false);
  const bad = !!error;
  return (
    <label className="block" style={{ marginBottom: SPACE.row }}>
      <span className="block" style={{ ...TYPE.eyebrow, color: bad ? DANGER : t.sub, marginBottom: 6 }}>{label}</span>
      <span className="flex items-center" style={{ minHeight: 54, gap: 4, paddingLeft: 16, paddingRight: reveal || mic ? 4 : 16, borderRadius: R.surface, background: t.wash,
                                                  border: `${EDGE_W}px solid ${bad ? DANGER : focus ? t.accent : "transparent"}`, boxShadow: lipOf(SOFT_LIP(t), 2),
                                                  transition: "border-color 160ms" }}>
        <input type={reveal && shown ? "text" : type} value={value} autoFocus={autoFocus} autoComplete={autoComplete} inputMode={inputMode}
               aria-label={typeof label === "string" ? label : undefined} aria-invalid={bad || undefined}
               onFocus={() => setFocus(true)} onBlur={() => { setFocus(false); onBlur && onBlur(); }}
               onChange={(e) => onChange(e.target.value)} className="flex-1 min-w-0 outline-none"
               style={{ fontFamily: ui, fontSize: 16, color: t.ink, background: "transparent", height: 50 }} />
        {mic && <MicBtn size={40} onText={(txt) => onChange(value ? `${value} ${txt}` : txt)} />}
        {reveal && value.length > 0 && (
          <button type="button" onClick={(e) => { e.preventDefault(); haptic(6); setShown(!shown); }} className="shrink-0 flex items-center justify-center active:opacity-50"
                  style={{ width: 44, height: 44 }} aria-label={shown ? tr("Hide password") : tr("Show password")}>
            <Eye size={18} color={shown ? t.accent : t.faint} strokeWidth={1.8} />
          </button>
        )}
      </span>
      {bad && <span className="block" role="alert" style={{ ...TYPE.caption, color: DANGER, marginTop: 6 }}>{error}</span>}
    </label>
  );
}

/* Scrolls the first problem into view and puts the cursor in it —
   the button is never disabled, so nobody is left guessing why. */
const showProblem = (ref) => {
  const el = ref && ref.current;
  if (!el) return;
  el.scrollIntoView({ behavior: "smooth", block: "center" });
  const input = el.querySelector("input");
  if (input) setTimeout(() => input.focus(), 250);
};

/* a choice that answers and goes on: the chosen tile shows for a beat, then the next screen. The tile's own tap is
   the one beat a finger feels — a buzz from the timer would fall outside the gesture, where iOS does not play it */
const ANSWER_MS = 240;
function useAnswer(onPick) {
  const gone = useRef(false), timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  return (value) => {
    if (gone.current) return;
    gone.current = true;
    timer.current = setTimeout(() => onPick(value), ANSWER_MS);
  };
}

/* ONE LEFT EDGE (the final hour): the six boxes of a code start under their label, on the page's own edge — six 46s
   and their gaps are 316, and centred in the column they stood 9 in from every label and field of the step */
const CODE_ROW = { width: 316, maxWidth: "100%" };

/* ---------- landing ---------- */
/* THE FRONT DOOR IS THE SPORT AND THE CARD (28 November, the visual
   render). The sports' own photographs, one after another (a slow
   crossfade and a slow drift, four sports, transform and opacity only, the
   first still under Reduce Motion), falling into the card's deep green,
   and on it the card's back: the mark in the gold foil, the name, the gold
   rule. The founder, that afternoon: "I do like it on the sign up page …
   but simplify that page please". So under the picture there are three
   calm choices and nothing else: Create account, the one deep key; Sign
   in, the paper key; About Nosca, a line in the ink with its arrow, a
   choice of its own that competes with neither (it was the olive card with
   its pinstripes, a second thing to look at). */
const LAND_PHOTOS = ["golf", "tennis", "rowing", "equestrian"];
const LAND_CYCLE = 24;   // seconds for the four
function Landing({ invite, onCreate, onSignIn }) {
  const n = LAND_PHOTOS.length, slot = LAND_CYCLE / n;
  return (
    <ThemeCtx.Provider value={NEUTRAL}>
      <FoilStyle />
      <style>{`@keyframes landCycle{0%{opacity:0;transform:scale(1.1)}5%{opacity:1}25%{opacity:1}30%{opacity:0;transform:scale(1)}100%{opacity:0;transform:scale(1)}}
               .calm [data-land-photo] img{animation:none!important}.calm [data-land-photo] img:not(:first-child){opacity:0!important}`}</style>
      <div className="flex flex-col" style={{ height: "100dvh", background: NEUTRAL.page }}>
        <div data-land-photo="" className="relative flex-1 overflow-hidden flex flex-col items-center justify-end" style={{ background: "#123C30", minHeight: 260 }}>
          {LAND_PHOTOS.map((s, i) => (
            <img key={s} src={sportPhoto(s)} alt="" aria-hidden="true" decoding="async" draggable={false} className="absolute inset-0 w-full h-full"
                 style={{ objectFit: "cover", opacity: i === 0 ? 1 : 0,
                          animation: `landCycle ${LAND_CYCLE}s linear ${-(1.2 + ((n - i) % n) * slot)}s infinite` }} />
          ))}
          <span aria-hidden="true" className="absolute inset-0"
                style={{ background: "linear-gradient(180deg, rgba(8,12,10,0.34) 0%, rgba(8,12,10,0.06) 34%, rgba(18,60,48,0.80) 80%, #123C30 100%)" }} />
          <div className="relative flex flex-col items-center" style={{ paddingBottom: 34 }}>
            {/* the mark and the rule in the card's foil, a metal with its light in it (FoilStyle) */}
            <span data-foil="" style={{ animation: "fadeUp 700ms cubic-bezier(.22,1,.36,1) both" }}><Mark size={62} cast ground="dark" /></span>
            <span className="mt-5" style={{ fontFamily: display, fontSize: 15, fontWeight: 600,
                           letterSpacing: "0.42em", paddingLeft: "0.42em", color: "#FFFFFF",
                           animation: "fadeUp 700ms cubic-bezier(.22,1,.36,1) 90ms both" }}>{BRAND}</span>
            <span aria-hidden="true" data-foil-rule="" className="mt-5 nsc-foil nsc-foil-line" style={{ width: 56, height: 1, backgroundColor: FOIL,
                           animation: "fadeUp 700ms cubic-bezier(.22,1,.36,1) 150ms both" }} />
          </div>
        </div>
        <div className="px-6 w-full mx-auto" style={{ maxWidth: 480, paddingTop: 22, paddingBottom: "max(22px, env(safe-area-inset-bottom, 22px))",
                                        animation: "fadeUp 640ms cubic-bezier(.22,1,.36,1) 200ms both" }}>
          {invite && (
            <p className="text-center mb-5" style={{ ...TYPE.body, color: NEUTRAL.ink }}>
              {tr("You've been invited")}
              <span className="block" style={{ ...TYPE.small, color: NEUTRAL.sub, marginTop: 2 }}>
                {invite.kind === "family" ? tr("Family code") : invite.kind === "access" ? tr("Access code") : tr("Coach code")} {invite.code}
              </span>
            </p>
          )}
          <div className="mb-2.5">
            <Button tone="ink" onClick={onCreate}>{tr("Create account")}</Button>
          </div>
          <Button tone="quiet" onClick={onSignIn}>{tr("Sign in")}</Button>
          {/* the company's website, the third choice: a line in the ink with its arrow, 48 to a finger */}
          <button data-tour="auth-about" onClick={() => { haptic(6); openAbout(); }} className="w-full inline-flex items-center justify-center gap-1.5 active:opacity-50"
                  style={{ minHeight: 48, marginTop: 2, fontFamily: ui, fontSize: 15, fontWeight: 600, color: NEUTRAL.ink }}>
            {tr("About Nosca")}<ArrowUpRight size={16} color={NEUTRAL.sub} strokeWidth={2} />
          </button>
        </div>
      </div>
    </ThemeCtx.Provider>
  );
}

/* ---------- 1 · join as ---------- */
function WhoStep({ initial, onPick, onBack, onSignIn }) {
  const t = useT();
  const [sel, setSel] = useState(initial || null);
  const answer = useAnswer(onPick);
  const pick = (r) => { setSel(r); answer(r); };
  return (
    <AuthShell onBack={onBack} title={tr("Join as")}
               right={onSignIn && (
                 <button data-tour="auth-signin-instead" onClick={() => { haptic(6); onSignIn(); }} className="active:opacity-50 px-3"
                         style={{ minHeight: 44, fontFamily: ui, fontSize: 16, fontWeight: 600, color: t.accent }}>{tr("Sign in")}</button>
               )}>
      <Choice label={tr("Coach")}  on={sel === "coach"}  onSelect={() => pick("coach")} />
      <Choice label={tr("Player")} on={sel === "player"} onSelect={() => pick("player")} delay={50} />
      <Choice label={tr("Parent")} on={sel === "parent"} onSelect={() => pick("parent")} delay={100} />
    </AuthShell>
  );
}

/* ---------- 2 · main sport ---------- */
function SportStep({ initial, onPick, onBack }) {
  const [sel, setSel] = useState(initial || null);
  const answer = useAnswer(onPick);
  /* each tile its own sport's colour, two across (at three "Equestrian" is cut at 320) */
  return (
    <AuthShell onBack={onBack} title={tr("Main sport")}>
      <SportGrid ids={Object.keys(SPORTS)} picked={sel} onPick={(id) => { setSel(id); answer(id); }} cols={2} tour="signup-sport" />
    </AuthShell>
  );
}

/* ---------- 3 · your details ---------- */
function DetailsStep({ role, initial, busy, err, onBack, onDone, onSignInInstead }) {
  const t = useT();
  const wantsDob = role === "player";
  const [name, setName] = useState(initial?.name || "");
  const [email, setEmail] = useState(initial?.email || "");
  const [phone, setPhone] = useState(initial?.phone || "");
  const [pass, setPass] = useState(initial?.password || "");
  const [d, setD] = useState(initial?.dob?.d || "");
  const [m, setM] = useState(initial?.dob?.m || "");
  const [y, setY] = useState(initial?.dob?.y || "");
  const [touched, setTouched] = useState({});
  const [tried, setTried] = useState(false);
  const [reading, setReading] = useState(null);   // the Terms or the Privacy Policy, open over the form
  const mark = (k) => setTouched((x) => ({ ...x, [k]: true }));
  const dRef = useRef(null), mRef = useRef(null), yRef = useRef(null);
  const dobWrap = useRef(null), nameWrap = useRef(null), emailWrap = useRef(null), passWrap = useRef(null);

  const age = wantsDob ? ageFrom(d, m, y) : undefined;
  const dobIssue = wantsDob && (age === null || age === "invalid");
  const show = (k) => touched[k] || tried;

  const errName  = show("name")  && name.trim().length < 2 ? tr("Enter your name") : null;
  const errEmail = show("email") && !emailOk(email)        ? tr("Enter a valid email") : null;
  const errPass  = show("pass")  && pass.length < MIN_PASS ? `${tr("Use at least")} ${MIN_PASS} ${tr("characters")}` : null;
  const dobBad   = show("dob") && dobIssue;
  const dobMsg   = age === "invalid" ? tr("That date doesn't exist") : tr("Enter your date of birth");

  const problems = [
    name.trim().length < 2 && nameWrap,
    dobIssue && dobWrap,
    !emailOk(email) && emailWrap,
    pass.length < MIN_PASS && passWrap,
  ].filter(Boolean);

  const submit = () => {
    if (busy) return;
    if (problems.length) { setTried(true); hapticWarn(); showProblem(problems[0]); return; }
    hapticSuccess();
    onDone({ name: name.trim(), email: email.trim().toLowerCase(), phone: phone.trim(), password: pass,
             dob: wantsDob ? { d, m, y } : null, age });
  };

  return (
    <AuthShell onBack={onBack} title={tr("Your details")}
               footer={<>
                 <ErrLine>{err}</ErrLine>
                 {err === ALREADY && <div className="mb-3"><Button tone="quiet" onClick={() => onSignInInstead(email.trim().toLowerCase())}>{tr("Sign in")}</Button></div>}
                 <Button tone="ink" disabled={busy} onClick={submit}>{busy ? "…" : tr(role === "coach" ? "Create account" : "Continue")}</Button>
               </>}>
      <div ref={nameWrap}><AuthField label={tr("Name")} value={name} onChange={setName} onBlur={() => mark("name")} error={errName} autoComplete="name" mic /></div>

      {wantsDob && (
        <div ref={dobWrap} style={{ marginBottom: SPACE.row }}>
          <span className="block" style={{ ...TYPE.eyebrow, color: dobBad ? DANGER : t.sub, marginBottom: 6 }}>{tr("Date of birth")}</span>
          <div className="flex items-center gap-2" data-dob-row="">
            <DobBox ref={dRef} value={d} onChange={setD} ph={tr("DD")} len={2} bad={dobBad} onDone={() => mRef.current && mRef.current.focus()} />
            <DobBox ref={mRef} value={m} onChange={setM} ph={tr("MM")} len={2} bad={dobBad} onDone={() => yRef.current && yRef.current.focus()} />
            <DobBox ref={yRef} value={y} onChange={setY} ph={tr("YYYY")} len={4} bad={dobBad} onDone={() => { mark("dob"); yRef.current && yRef.current.blur(); }} />
            {typeof age === "number" && (
              <span className="flex items-center gap-1.5 ml-1"><Check size={16} color={STEADY} strokeWidth={2.2} />
                <span style={{ ...TYPE.small, color: t.sub }}>{age}</span></span>
            )}
          </div>
          {dobBad
            ? <p role="alert" style={{ ...TYPE.caption, color: DANGER, marginTop: 6 }}>{dobMsg}</p>
            : typeof age === "number" && age < ADULT
              ? <p style={{ ...TYPE.caption, color: t.sub, marginTop: 6 }}>{tr("A parent's family code comes next")}</p>
              : null}
        </div>
      )}

      <div ref={emailWrap}><AuthField label={tr("Email")} value={email} onChange={setEmail} onBlur={() => mark("email")} type="email" error={errEmail} autoComplete="email" inputMode="email" /></div>
      <AuthField label={`${tr("Mobile")} · ${tr("optional")}`} value={phone} onChange={setPhone} type="tel" autoComplete="tel" inputMode="tel" />
      <div ref={passWrap}><AuthField label={tr("Password")} value={pass} onChange={setPass} onBlur={() => mark("pass")} type="password" error={errPass} reveal autoComplete="new-password" /></div>
      {/* agreed to, and explained: nobody "accepts" a privacy policy (the audit's wording), and both open here */}
      <p data-auth-legal="" style={{ ...TYPE.small, color: t.sub, marginTop: 4 }}>
        {tr("By creating an account you agree to the")} <InlineLink tour="auth-terms" onClick={() => setReading("terms")}>{tr("Terms")}</InlineLink>.{" "}
        {tr("The")} <InlineLink tour="auth-privacy" onClick={() => setReading("privacy")}>{tr("Privacy Policy")}</InlineLink> {tr("explains how your details are used.")}
      </p>
      {reading && <LegalReader doc={reading} onClose={() => setReading(null)} />}
    </AuthShell>
  );
}

/* A code, looked up as it is typed. Six characters in, wait 300 ms for
   the typing to settle, then ask the database who it belongs to. */
function useCodeLookup(fn, value) {
  const code = cleanCode(value);
  const [state, setState] = useState({ status: "idle" });
  useEffect(() => {
    if (code.length < 6) { setState({ status: "idle" }); return; }
    let alive = true;
    setState({ status: "checking" });
    const t = setTimeout(async () => {
      try {
        const { data, error } = await supabase.rpc(fn, { p_code: code });
        if (!alive) return;
        if (error) setState({ status: "error", code: error.code || null });
        /* a family's code past the count of wrong ones (the family's door, 11 December): nothing was looked at */
        else if (data && data.length && fn === "find_family_by_code" && data[0].state === "wait") setState({ status: "wait" });
        else if (data && data.length) setState({ status: "ok", ...data[0] });
        else setState({ status: "miss" });
      } catch (e) {
        if (alive) setState({ status: "error" });
      }
    }, 300);
    return () => { alive = false; clearTimeout(t); };
  }, [fn, code]);
  return state;
}

/* under the boxes, one line: who the code belongs to, Checking…, the problem, or the hint — and the same height
   whichever, so the screen never moves under a code being typed */
function CodeStatus({ look, value, issue, hint, tried, asks = false }) {
  const t = useT();
  const complete = cleanCode(value).length === 6;
  const line = (children, color) => <p data-code-status="" className="flex items-center justify-center gap-1.5 text-center" style={{ ...TYPE.small, minHeight: 20, marginTop: 10, color }}>{children}</p>;
  /* THE FAMILY'S DOOR: an adult's code into a family with a junior asks an adult in it — the line says so before the
     account is made, and Arrival then reads "Asked to join" */
  if (look.status === "ok" && asks) {
    return line(<><Check size={15} color={STEADY} strokeWidth={2.2} /><span>{`${tr("Asks to join")} ${look.name}`}</span></>, t.ink);
  }
  if (look.status === "ok") {
    return line(<><Check size={15} color={STEADY} strokeWidth={2.2} />
      <span>{look.name}{look.sport && SPORTS[look.sport] ? ` · ${SPORTS[look.sport].label}` : ""}{look.members != null ? ` · ${look.members} ${look.members === 1 ? tr("person") : tr("people")}` : ""}</span></>, t.ink);
  }
  if (complete && (look.status === "checking" || look.status === "idle")) return line(tr("Checking…"), t.faint);
  if (issue && (complete || tried)) return line(issue, DANGER);
  if (hint) return line(hint, t.sub);
  return line(null, t.sub);
}

/* ---------- 2 · a coach's access code (while the pilot is by invitation) ---------- */
/* One field: the six boxes every code in the app is typed into, under
   the title that says what goes in them and the one line that says when
   none will be needed. The code is looked up as it is typed, and
   Continue goes on only with one that is good — or, where the database
   is counting wrong codes from somewhere and will not look at any just
   now ("wait"), with the code unchecked: the database still decides when
   the account is made, and says so then. */
function AccessStep({ initial, err, onBack, onDone, onNoDoor }) {
  const t = useT();
  const [code, setCode] = useState(initial || "");
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);
  const look = useCodeLookup("find_access_code", code);
  const wrap = useRef(null);
  const c = cleanCode(code);
  const complete = c.length === 6;
  const found = look.status === "ok" ? look.state : look.status === "miss" ? "miss" : null;
  const good = found === "ok", unchecked = found === "wait";
  const issue = !c ? (tried ? tr("Enter your access code") : null)
    : !complete ? tr("Enter all six characters")
    : look.status === "error" ? tr("Couldn't check that code. Try again")
    : accessIssue(found);
  const settled = !complete || (look.status !== "checking" && look.status !== "idle");
  /* a project with no door has no such function: there is nothing to ask for, and the step is not shown */
  useEffect(() => { if (look.status === "error" && look.code === "PGRST202") onNoDoor(); }, [look.status, look.code]);

  const attempt = () => {
    if (issue || !(good || unchecked)) { hapticWarn(); showProblem(wrap); return; }
    hapticSuccess();
    onDone(c);
  };
  const submit = () => {
    setTried(true);
    if (!settled) { setPending(true); return; }
    attempt();
  };
  /* tapped Continue while the lookup was still in flight: finish it, then go */
  useEffect(() => {
    if (!pending || !settled) return;
    setPending(false);
    attempt();
  }, [pending, look.status]);

  return (
    <AuthShell onBack={onBack} title={tr("Access code")} sub={tr("Open to all coaches from February 2027")}
               footer={<>
                 <ErrLine>{err}</ErrLine>
                 <Button tone="ink" onClick={submit}>{pending ? "…" : tr("Continue")}</Button>
               </>}>
      <div ref={wrap} data-tour="auth-access">
        <div style={CODE_ROW}><CodeBoxes value={code} onChange={setCode} bad={!!issue && (complete || tried)} /></div>
        <CodeStatus look={good ? { status: "ok", name: tr("Welcome to the pilot") } : look.status === "ok" ? { status: found } : look}
                    value={code} issue={issue} tried={tried} hint={unchecked ? tr("Couldn't check it just now. Carry on") : null} />
      </div>
      {/* the one quiet line for a coach with no code: where to ask for one */}
      <a data-tour="auth-no-code" href={INSTAGRAM} target="_blank" rel="noopener noreferrer"
         onClick={(e) => { haptic(6); if (isNative()) { e.preventDefault(); openExternal(INSTAGRAM); } }}
         className="block active:opacity-60" style={{ ...TYPE.small, color: t.sub, marginTop: SPACE.row, paddingTop: 12, paddingBottom: 12, textDecoration: "none" }}>
        {tr("No code?")} {tr("Message")} <span style={{ fontWeight: 600, color: t.ink }}>@noscasports</span> {tr("on Instagram with your name, sport and club")}
      </a>
    </AuthShell>
  );
}

/* ---------- 4 · your codes (players and parents) ---------- */
function CodesStep({ junior, parent, initial, busy, err, onBack, onDone, onSkip, onSignInInstead }) {
  const t = useT();
  const [coach, setCoach] = useState(initial?.coach || "");
  const [fam, setFam] = useState(initial?.family || "");
  const [tried, setTried] = useState(false);
  const [pending, setPending] = useState(false);
  const coachLook = useCodeLookup("find_coach_by_code", coach);
  const famLook = useCodeLookup("find_family_by_code", fam);
  const coachWrap = useRef(null), famWrap = useRef(null);

  const issueFor = (value, look, noun) => {
    const c = cleanCode(value);
    if (!c) return null;
    if (c.length < 6) return tr("Enter all six characters");
    if (look.status === "error") return tr("Couldn't check that code. Try again");
    if (look.status === "wait") return tr(FAMILY_WAIT);
    if (look.status === "miss") return noun === "coach" ? tr("No coach with that code") : tr("No family with that code");
    return null;
  };
  const coachIssue = issueFor(coach, coachLook, "coach");
  const famIssue = issueFor(fam, famLook, "family") || (junior && !cleanCode(fam) ? FAMILY_REQUIRED : null);
  const settled = (value, look) => cleanCode(value).length < 6 || (look.status !== "checking" && look.status !== "idle");

  const attempt = () => {
    if (coachIssue) { hapticWarn(); showProblem(coachWrap); return; }
    if (famIssue) { hapticWarn(); showProblem(famWrap); return; }
    hapticSuccess();
    onDone({ coach_code: cleanCode(coach), family_code: cleanCode(fam) });
  };
  const submit = () => {
    if (busy) return;
    setTried(true);
    if (!settled(coach, coachLook) || !settled(fam, famLook)) { setPending(true); return; }
    attempt();
  };
  /* tapped Create while a lookup was still in flight: finish it, then go */
  useEffect(() => {
    if (!pending) return;
    if (!settled(coach, coachLook) || !settled(fam, famLook)) return;
    setPending(false);
    attempt();
  }, [pending, coachLook.status, famLook.status]);

  const label = (text) => <p style={{ ...TYPE.eyebrow, color: t.sub, marginBottom: 8 }}>{text}</p>;

  return (
    <AuthShell onBack={onBack} title={parent ? tr("Your family") : tr("Your codes")}
               footer={<>
                 <ErrLine>{err}</ErrLine>
                 {err === ALREADY && <div className="mb-3"><Button tone="quiet" onClick={onSignInInstead}>{tr("Sign in")}</Button></div>}
                 <Button tone="ink" disabled={busy} onClick={submit}>{busy || pending ? "…" : tr("Create account")}</Button>
                 {!junior && <QuietLink onClick={onSkip} disabled={busy}>{parent ? tr("Start a new family") : tr("Skip for now")}</QuietLink>}
               </>}>
      {!parent && (
        <div ref={coachWrap} style={{ paddingBottom: SPACE.block - 6 }}>
          {label(tr("Coach code"))}
          <div style={CODE_ROW}><CodeBoxes value={coach} onChange={setCoach} bad={!!coachIssue && (cleanCode(coach).length === 6 || tried)} /></div>
          <CodeStatus look={coachLook} value={coach} issue={coachIssue} tried={tried} />
        </div>
      )}
      <div ref={famWrap}>
        {label(tr("Family code"))}
        <div style={CODE_ROW}><CodeBoxes value={fam} onChange={setFam} bad={!!famIssue && (cleanCode(fam).length === 6 || (tried && (junior || !!cleanCode(fam))))} /></div>
        <CodeStatus look={famLook} value={fam} issue={famIssue} tried={tried && junior}
                    hint={junior ? FAMILY_REQUIRED : null} asks={!junior && !!famLook.asks} />
      </div>
    </AuthShell>
  );
}

/* ---------- check your inbox ---------- */
function InboxStep({ email, note, onResend, onChangeEmail, onSignIn, onBack }) {
  const t = useT();
  const [wait, setWait] = useState(0);
  const [sent, setSent] = useState("");
  useEffect(() => {
    if (!wait) return;
    const i = setInterval(() => setWait((w) => (w > 0 ? w - 1 : 0)), 1000);
    return () => clearInterval(i);
  }, [wait]);
  const resend = async () => {
    if (wait) return;
    setSent("");
    const r = await onResend();
    if (r && r.error) { hapticWarn(); setSent(friendly(r.error.message)); return; }
    hapticSuccess(); setWait(30); setSent(tr("Sent"));
  };
  return (
    <AuthShell onBack={onBack} title={tr("Check your inbox")} sub={note || tr("Open the link we sent to")}
               footer={<>
                 <Button tone="ink" onClick={onSignIn}>{tr("Sign in")}</Button>
                 <QuietLink onClick={resend} disabled={!!wait}>{wait ? `${tr("Resend email")} · ${wait}s` : tr("Resend email")}</QuietLink>
                 <QuietLink onClick={onChangeEmail}>{tr("Use a different email")}</QuietLink>
               </>}>
      <p style={{ ...TYPE.title, color: t.ink, wordBreak: "break-all" }}>{email}</p>
      <p style={{ ...TYPE.small, color: t.faint, marginTop: SPACE.tight }}>{tr("Check spam if it's not there")}</p>
      {sent && <p role="status" style={{ ...TYPE.small, marginTop: SPACE.tight, color: sent === tr("Sent") ? STEADY : DANGER }}>{sent}</p>}
    </AuthShell>
  );
}

/* ---------- sign in ---------- */
function SignInStep({ initialEmail, busy, err, onBack, onSubmit, onForgot, clearErr, sub, onCreate }) {
  const t = useT();
  const [email, setEmail] = useState(initialEmail || "");
  const [pass, setPass] = useState("");
  const [tried, setTried] = useState(false);
  const emailWrap = useRef(null), passWrap = useRef(null);
  const eEmail = tried && !emailOk(email) ? tr("Enter your email") : null;
  const ePass = tried && !pass ? tr("Enter your password") : null;
  const submit = () => {
    if (busy) return;
    if (!emailOk(email) || !pass) { setTried(true); hapticWarn(); showProblem(!emailOk(email) ? emailWrap : passWrap); return; }
    onSubmit(email.trim().toLowerCase(), pass);
  };
  return (
    <AuthShell onBack={onBack} title={tr("Sign in")} sub={sub}
               footer={<>
                 <ErrLine>{err}</ErrLine>
                 <Button tone="ink" disabled={busy} onClick={submit}>{busy ? "…" : tr("Sign in")}</Button>
                 {onCreate && <QuietLink tour="auth-create-instead" onClick={onCreate}>{tr("Create account")}</QuietLink>}
               </>}>
      <form onSubmit={(e) => { e.preventDefault(); submit(); }}>
        <div ref={emailWrap}><AuthField label={tr("Email")} value={email} onChange={(v) => { setEmail(v); clearErr(); }}
               type="email" autoFocus={!initialEmail && !sub} error={eEmail} autoComplete="email" inputMode="email" /></div>
        <div ref={passWrap}><AuthField label={tr("Password")} value={pass} onChange={(v) => { setPass(v); clearErr(); }}
               type="password" reveal autoFocus={!!initialEmail} error={ePass} autoComplete="current-password" /></div>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
      {/* the least important control on the screen: a quiet line, never a heading under the password */}
      <button onClick={() => { haptic(6); onForgot(email.trim().toLowerCase()); }} className="active:opacity-50"
              style={{ minHeight: 44, fontFamily: ui, fontSize: 15, fontWeight: 500, color: t.sub }}>
        {tr("Forgot password?")}
      </button>
    </AuthShell>
  );
}

/* ---------- forgot password ---------- */
function ForgotStep({ initialEmail, busy, err, onBack, onSend }) {
  const [email, setEmail] = useState(initialEmail || "");
  const [tried, setTried] = useState(false);
  const wrap = useRef(null);
  const eEmail = tried && !emailOk(email) ? tr("Enter your email") : null;
  const submit = () => {
    if (busy) return;
    if (!emailOk(email)) { setTried(true); hapticWarn(); showProblem(wrap); return; }
    onSend(email.trim().toLowerCase());
  };
  return (
    <AuthShell onBack={onBack} title={tr("Reset password")}
               footer={<>
                 <ErrLine>{err}</ErrLine>
                 <Button tone="ink" disabled={busy} onClick={submit}>{busy ? "…" : tr("Send reset link")}</Button>
               </>}>
      <div ref={wrap}>
        <AuthField label={tr("Email")} value={email} onChange={setEmail} type="email"
                   autoFocus={!initialEmail} error={eEmail} autoComplete="email" inputMode="email" />
      </div>
    </AuthShell>
  );
}

/* ---------- an email's link, tapped (11 December) ----------
   The sign-up and reset emails link to /confirm?token_hash=…&type=… (supabase/email/*.html): a page of the app's
   own that spends nothing until the person taps its one key, because a mail scanner opening every link to check it
   used the one-time link up first and the person met "That link has expired or was already used". The gate in
   App.jsx shows this before anything else while a link is held (HELD_LINK, lib/supabase.js). The tap is
   verifyOtp; the library then says PASSWORD_RECOVERY for a reset (the gate's New password) or SIGNED_IN for a
   confirmed address (the app). A spent or expired link says so, and its key goes where a new one is asked for:
   Reset password for a reset, Sign in for a sign-up (whose sign-in offers Resend email). Back sets the link aside.
   EVERY EMAIL'S LINK (12 December): the invitation, the magic link and the change of email are Nosca's own emails
   too (supabase/email/), and each kind says what it does (LINK_WORDS), checked with the type Supabase documents for
   it (LINK_KINDS). An invitation signs the person in with no password of their own, so its tap opens Choose a
   password (the reset's screen, `choosePassword`). A change of email is confirmed from both addresses where the
   project asks for that: the first tap signs nobody in, and the page says to confirm at the other address. */
const LINK_WORDS = {
  email: { title: "Confirm your email", sub: "Nosca opens as soon as it's confirmed.", key: "Confirm email",
    spent: "That link has expired or was already used. Send a new one", again: "Sign in", to: "signin" },
  recovery: { title: "Reset password", sub: "Next, choose a new password.", key: "Continue",
    spent: "That link has expired or was already used. Send a new one", again: "Send a new one", to: "forgot" },
  invite: { title: "You're invited", sub: "Accept the invitation, then choose a password.", key: "Accept invitation",
    spent: "That invitation has expired or was already used. Send yourself a link to choose a password", again: "Send a new link", to: "forgot" },
  magiclink: { title: "Sign in", sub: "One tap and Nosca opens.", key: "Sign in",
    spent: "That link has expired or was already used. Sign in with your password", again: "Sign in", to: "signin" },
  email_change: { title: "Confirm your new email", sub: "Your account's email changes once it's confirmed.", key: "Confirm change",
    spent: "That link has expired or was already used. Ask for the change again", again: "Done", to: null,
    half: "Confirmed here. Now tap Confirm change in the same email at your other address." },
};
LINK_WORDS.signup = LINK_WORDS.email;
export function ConfirmLink({ link, onDone }) {
  const words = LINK_WORDS[link.type] || LINK_WORDS.email;
  const { choosePassword } = useAuth();
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [spent, setSpent] = useState(false);
  const [half, setHalf] = useState(false);   // a change of email confirmed here, still to be confirmed at the other address
  const leave = (start) => { dropHeldLink(); onDone(start ? { start } : null); };
  const go = async () => {
    if (busy) return;
    if (spent) { haptic(6); leave(words.to); return; }
    if (half) { haptic(6); leave(null); return; }
    setBusy(true); setErr("");
    try {
      const { data, error } = await supabase.auth.verifyOtp({ token_hash: link.tokenHash, type: LINK_KINDS[link.type] || link.type });
      if (error) {
        hapticWarn();
        const said = `${error.code || ""} ${error.message || ""}`;
        if (error.status === 403 || /expired|invalid|otp|not found/i.test(said)) {
          setSpent(true);
          setErr(tr(words.spent));
        } else setErr(friendly(error.message));
        setBusy(false);
        return;
      }
      hapticSuccess();
      if (link.type === "email_change" && !(data && data.session)) { dropHeldLink(); setHalf(true); setBusy(false); return; }
      if (link.type === "invite" && choosePassword) choosePassword();
      leave(null);
    } catch (e) {
      hapticWarn(); setErr(friendly(e && e.message)); setBusy(false);
    }
  };
  const key = spent ? tr(words.again) : half ? tr("Done") : tr(words.key);
  return (
    <Neutral>
      <AuthShell onBack={() => leave(null)}
                 title={tr(words.title)}
                 sub={spent ? null : half ? tr(words.half) : tr(words.sub)}
                 footer={<>
                   <ErrLine>{err}</ErrLine>
                   <span data-confirm-link={spent ? "spent" : half ? "half" : link.type} style={{ display: "contents" }}>
                     <Button tone="ink" disabled={busy} onClick={go}>{busy ? "…" : key}</Button>
                   </span>
                 </>}>
        {/* the cast gold piece as the page's one object: a page of one key read as a form left empty */}
        <div aria-hidden="true" data-confirm-seal="" className="flex justify-center" style={{ paddingTop: 64 }}>
          <Mark size={96} color={foilPaint(true)} />
        </div>
      </AuthShell>
    </Neutral>
  );
}

/* ---------- set a new password (after the reset link) ---------- */
function SetPassword() {
  const { session, clearRecovery, recovery } = useAuth();
  /* an invitation's first password is chosen, not reset (ConfirmLink) */
  const invited = recovery === "invite";
  const [p1, setP1] = useState("");
  const [p2, setP2] = useState("");
  const [touched, setTouched] = useState({});
  const [tried, setTried] = useState(false);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const w1 = useRef(null), w2 = useRef(null);
  const mark = (k) => setTouched((x) => ({ ...x, [k]: true }));
  const e1 = (touched.p1 || tried) && p1.length < MIN_PASS ? `${tr("Use at least")} ${MIN_PASS} ${tr("characters")}` : null;
  const e2 = (touched.p2 || tried) && p2 !== p1 ? tr("These don't match") : null;
  const save = async () => {
    if (busy) return;
    if (p1.length < MIN_PASS) { setTried(true); hapticWarn(); showProblem(w1); return; }
    if (p2 !== p1) { setTried(true); hapticWarn(); showProblem(w2); return; }
    setBusy(true); setErr("");
    try {
      const { error } = await supabase.auth.updateUser({ password: p1 });
      if (error) { hapticWarn(); setErr(friendly(error.message)); setBusy(false); return; }
      hapticSuccess();
      clearRecovery();
    } catch (e) {
      hapticWarn(); setErr(friendly(e && e.message)); setBusy(false);
    }
  };
  const email = session?.user?.email;
  return (
    <Neutral>
      <AuthShell title={invited ? tr("Choose a password") : tr("New password")} sub={email || null}
                 footer={<>
                   <ErrLine>{err}</ErrLine>
                   <Button tone="ink" disabled={busy} onClick={save}>{busy ? "…" : tr("Save")}</Button>
                   <QuietLink onClick={clearRecovery} disabled={busy}>{tr("Not now")}</QuietLink>
                 </>}>
        <div ref={w1}><AuthField label={invited ? tr("Password") : tr("New password")} value={p1} onChange={setP1} onBlur={() => mark("p1")}
               type="password" reveal error={e1} autoFocus autoComplete="new-password" /></div>
        <div ref={w2}><AuthField label={tr("Confirm password")} value={p2} onChange={setP2} onBlur={() => mark("p2")}
               type="password" reveal error={e2} autoComplete="new-password" /></div>
      </AuthShell>
    </Neutral>
  );
}

/* ================================================================== */

/* a Home Screen app on an iPhone keeps its own storage: whoever signed up in Safari is signed out in it.
   The App Store's app is found in the store by people who are new, and opens on the landing like a browser */
const homeScreenIphone = () => !isNative() && isStandalone() && isIos();
const signedInHereBefore = () => { try { return window.localStorage.getItem("nosca.here") === "1"; } catch (e) { return false; } };

/* PICKED UP WHERE IT WAS LEFT (12 December). The front door reloads itself for a newer build on a return to the
   front (App.jsx, useFrontDoorUpdate), only when nothing typed would be lost; just before, it writes down the step
   the person was on, the role and the sport chosen, the email typed and the inbox being waited on, and the
   reloaded page opens on them. Read once as this file loads, taken off the tab, and only within two minutes of
   being written. A step that holds what an earlier one was given (the codes, after the details) is never left. */
const RESUME = "nosca.auth.resume";
const RESUMABLE = ["landing", "signin", "forgot", "inbox", "who", "access", "sport", "details"];
let RESUMED = (() => {
  try {
    const raw = window.sessionStorage.getItem(RESUME);
    if (!raw) return null;
    window.sessionStorage.removeItem(RESUME);
    const r = JSON.parse(raw);
    return r && RESUMABLE.includes(r.stage) && Date.now() - (Number(r.at) || 0) < 120000 ? r : null;
  } catch (e) { return null; }
})();

let linkErrorSaid = false;   // the refused link is said once a sitting
export default function Auth({ invite, mode, onInviteUsed, start, updateHooks }) {
  /* where the front door opens: the question itself when the card's page handed over (`start`), Sign in inside an
     iPhone's Home Screen app, else the landing */
  const [first] = useState(() => start || (homeScreenIphone() ? "signin" : "landing"));
  /* the step a reload for a newer build left (RESUMED), once */
  const [resume] = useState(() => { const r = mode ? null : RESUMED; RESUMED = null; return r; });
  /* a link that came back refused (expired, or opened once already) opens on Reset password with the reason said,
     once: it read as a link that did nothing */
  const [linkErr] = useState(() => {
    if (linkErrorSaid || !LINK_ERROR || mode) return "";
    linkErrorSaid = true;
    return /expired|invalid|otp|denied/i.test(`${LINK_ERROR.code} ${LINK_ERROR.description}`)
      ? tr("That link has expired or was already used. Send a new one")
      : tr("That link didn't work. Send a new one");
  });
  const [stage, setStage] = useState(() => (linkErr ? "forgot"
    : resume && (resume.stage !== "inbox" || resume.inbox) && (!["access", "sport", "details"].includes(resume.stage) || resume.role) ? resume.stage : first));
  const [role, setRole] = useState(() => (resume && resume.role) || null);         // coach | player | parent
  const [sport, setSport] = useState(() => (resume && resume.sport) || null);
  const [details, setDetails] = useState(null);   // held while the codes step runs
  const [codes, setCodes] = useState(() => ({
    coach: invite && invite.kind === "coach" ? invite.code : "",
    family: invite && invite.kind === "family" ? invite.code : "",
  }));
  const [err, setErr] = useState(linkErr);
  const [busy, setBusy] = useState(false);
  const [signinEmail, setSigninEmail] = useState(() => (resume && resume.email) || "");
  const [inbox, setInbox] = useState(() => (resume && resume.stage === "inbox" && resume.inbox) || null);       // { email, kind: signup | reset, note }
  /* THE PILOT'S DOOR: whether a coach is asked for an access code ("code"), or not ("open" — the founder has
     opened sign-up to all coaches, or the project has no door), or not answered yet (null); and the code itself,
     from the founder's link or typed on its step */
  const [door, setDoor] = useState(null);
  const [access, setAccess] = useState(() => (invite && invite.kind === "access" ? invite.code : ""));
  const byLink = !!invite && invite.kind === "access";
  const gated = door !== "open";
  useEffect(() => {
    let alive = true;
    askDoor().then((d) => { if (alive && d) setDoor(d); });
    return () => { alive = false; };
  }, []);
  /* reached the access step before the answer was in (or with no network then): asked once more, and a door that
     turns out open is not a step — the coach goes on to the sport */
  useEffect(() => {
    if (stage !== "access") return undefined;
    if (door === "open") { setStage("sport"); return undefined; }
    if (door) return undefined;
    let alive = true;
    askDoor().then((d) => { if (alive && d) setDoor(d); });
    return () => { alive = false; };
  }, [stage, door]);

  /* the front door's update (App.jsx): whether a reload now would lose anything held here beyond the page's
     fields — a request on its way, the details held while the codes are asked — and what to write down for the
     reloaded page. The fields themselves are the gate's to read (typedOnPage) */
  const held = useRef(null);
  held.current = { stage, role, sport, details, busy, inbox, signinEmail };
  useEffect(() => {
    if (!updateHooks || mode) return undefined;
    updateHooks.current = {
      quiet: () => { const h = held.current; return !h.busy && !h.details && RESUMABLE.includes(h.stage) && (h.stage !== "inbox" || !!h.inbox); },
      save: () => {
        const h = held.current;
        let email = h.signinEmail || "";
        try { const f = document.querySelector('input[type="email"]'); if (f && f.value.trim()) email = f.value.trim(); } catch (e) { /* the one held */ }
        try {
          window.sessionStorage.setItem(RESUME, JSON.stringify({ at: Date.now(), stage: h.stage, role: h.role, sport: h.sport, email,
            inbox: h.stage === "inbox" && h.inbox ? { email: h.inbox.email, kind: h.inbox.kind, note: h.inbox.note || null } : null }));
        } catch (e) { /* private mode: the reload opens on the front door */ }
      },
    };
    return () => { if (updateHooks.current) updateHooks.current = null; };
  }, [updateHooks, mode]);

  const go = (s) => { setErr(""); setStage(s); };

  if (mode === "recovery") return <SetPassword />;

  /* ---------- sign in ---------- */
  const signIn = async (email, password) => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) {
        hapticWarn();
        if ((error.message || "").toLowerCase().includes("not confirmed")) {
          setInbox({ email, kind: "signup", note: tr("Confirm your email first") });
          setStage("inbox");
        } else {
          setErr(friendly(error.message));
        }
      }
      /* On success the auth listener notices and the app swaps over. */
    } catch (e) {
      hapticWarn(); setErr(friendly(e && e.message));
    }
    setBusy(false);
  };

  /* ---------- forgot password ---------- */
  /* the app's public address: inside the App Store shell the page's own is localhost, which an email cannot open */
  const redirectTo = typeof window !== "undefined" ? publicOrigin() : undefined;
  const sendReset = async (email) => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo });
      if (error) { hapticWarn(); setErr(friendly(error.message)); setBusy(false); return; }
      hapticSuccess();
      setSigninEmail(email);
      setInbox({ email, kind: "reset" });
      setStage("inbox");
    } catch (e) {
      hapticWarn(); setErr(friendly(e && e.message));
    }
    setBusy(false);
  };

  const resend = async () => {
    if (!inbox) return {};
    try {
      if (inbox.kind === "reset") return await supabase.auth.resetPasswordForEmail(inbox.email, { redirectTo });
      return await supabase.auth.resend({ type: "signup", email: inbox.email });
    } catch (e) {
      return { error: { message: e && e.message } };
    }
  };

  /* ---------- create the account ----------
     One call. The trigger does the rest. */
  const createAccount = async (d, c) => {
    if (busy) return;
    setBusy(true); setErr("");
    try {
      const dob = d.dob && d.dob.y && d.dob.m && d.dob.d
        ? `${d.dob.y}-${String(d.dob.m).padStart(2, "0")}-${String(d.dob.d).padStart(2, "0")}`
        : null;
      const accountType = role === "coach" ? "coach"
                        : role === "parent" ? "parent"
                        : (typeof d.age === "number" && d.age < ADULT ? "junior" : "adult");

      /* A CODE THE LAST TRY SPENT COMES BACK FIRST (12 December; nosca.sql section 6b). A coach's code is claimed with
         the account, before its email is confirmed, so "Use a different email" after a mistyped address sent the coach
         back to a code the database now called used. The try still waiting on its email, made a moment ago with this
         code, gives it back — asked with the address it was made with — and goes. A project without the function
         (PGRST202), or an answer that never comes, leaves it all as it was: the sign-up below says what it says. */
      if (role === "coach" && gated && access && inbox && inbox.kind === "signup" && inbox.email
          && String(inbox.email).trim().toLowerCase() !== String(d.email || "").trim().toLowerCase()) {
        try { await supabase.rpc("release_unconfirmed_code", { p_code: access, p_email: inbox.email }); } catch (e) { /* the sign-up decides */ }
      }

      const { data, error } = await supabase.auth.signUp({
        email: d.email,
        password: d.password,
        options: {
          data: {
            role: role === "coach" ? "coach" : "player",
            name: d.name,
            /* the word every email greets the person by ("Hello Cian,"; scripts/email-templates.mjs). An older
               account is given one by nosca.sql (section 5, "THE EMAILS' FIRST NAME"), which keeps it in step after. */
            first_name: String(d.name || "").trim().split(/\s+/)[0] || "",
            sport,
            account_type: accountType,
            date_of_birth: dob,
            phone: d.phone || "",
            coach_code: (c && c.coach_code) || "",
            family_code: (c && c.family_code) || "",
            /* a coach's access code, claimed by the trigger with the account (nosca.sql section 5b) */
            ...(role === "coach" && gated && access ? { access_code: access } : {}),
          },
        },
      });

      if (error) {
        hapticWarn();
        /* THE DATABASE REFUSED A COACH AT THE DOOR. The trigger's one refusal reaches the app as the auth
           server's own "Database error saving new user" and nothing more, so the code is asked about once
           more and the reason said on its step: somebody else used it a moment ago, or it was taken back.
           No account was made, and the code (if it was good) is unspent. A code that still checks out was
           not the reason, and the server's words stand. The code is asked about whatever the server's
           words were — they are the auth server's to change — and a code that will no longer do sends the
           coach back to it; the server's own "database error" does so too where the code cannot be vouched for. */
        if (role === "coach" && gated) {
          const refused = /database error/i.test(error.message || "");
          const state = await askAccess(access);
          if (accessIssue(state) || (refused && state !== "ok")) {
            /* said once: the step looks the code up again and says why under its boxes; the foot speaks only
               where the step cannot (the database is not looking at codes just now, or could not be asked) */
            setStage("access");
            setErr(accessIssue(state) ? "" : tr("That access code didn't work. Check it, or ask for a new one"));
            setBusy(false); return;
          }
        }
        setErr(friendly(error.message)); setBusy(false); return;
      }

      /* With email confirmation on, Supabase answers a sign-up for an
         address that already has an account with a fake, identity-less
         user instead of an error — so nobody can probe which emails are
         registered. Read that way, the honest message is "sign in". */
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        hapticWarn(); setErr(ALREADY); setBusy(false); return;
      }

      /* The account and its profile both exist. With email confirmation
         on there is no session yet — say so, with a way to resend. */
      /* The gate shows the arrival screen once, on the first sign-in in
         this browser — set before the confirmation branch, so an account
         confirmed by email still gets its code shown when it comes back. */
      try { window.sessionStorage.setItem("nosca.arrival", role); } catch (e) { /* private mode */ }
      /* The join link did its job here — the trigger linked the account
         from the code — so the app is not offered it again. */
      if (invite && onInviteUsed && ((c && (c.coach_code === invite.code || c.family_code === invite.code)) || (byLink && role === "coach"))) onInviteUsed();

      if (!data.session) {
        setSigninEmail(d.email);
        setInbox({ email: d.email, kind: "signup" });
        setStage("inbox");
        setBusy(false);
        return;
      }

      /* Session exists; the auth listener takes it from here. */
      hapticSuccess();
    } catch (e) {
      hapticWarn(); setErr(friendly(e && e.message));
    }
    setBusy(false);
  };

  const signInInstead = (email) => { if (email) setSigninEmail(email); go("signin"); };

  /* ---------- screens ---------- */
  if (stage === "landing") {
    /* the founder's link is a coach's: Create account goes straight to the code, already in its boxes — never
       to Join as, where a wrong tap would make a player's account that no code can turn into a coach's. Once
       sign-up is open to all coaches the link is an ordinary visit */
    const invited = byLink ? (gated ? invite : null) : invite;
    return <Landing invite={invited} onCreate={() => { if (byLink && gated) { setRole("coach"); go("access"); } else go("who"); }} onSignIn={() => go("signin")} />;
  }

  if (stage === "signin") {
    /* opened on Sign in in an iPhone's Home Screen app: the one line that says why, and Create account under the key */
    const opening = first === "signin";
    return (
      <Neutral>
        <SignInStep initialEmail={signinEmail} busy={busy} err={err} clearErr={() => setErr("")}
                    onBack={() => go("landing")} onSubmit={signIn}
                    sub={opening && !signedInHereBefore() ? tr("Signed up in Safari? Sign in once here.") : null}
                    onCreate={opening ? () => go("who") : null}
                    onForgot={(email) => { setSigninEmail(email); go("forgot"); }} />
      </Neutral>
    );
  }

  if (stage === "forgot") {
    return (
      <Neutral>
        <ForgotStep initialEmail={signinEmail} busy={busy} err={err} onBack={() => go("signin")} onSend={sendReset} />
      </Neutral>
    );
  }

  if (stage === "inbox" && inbox) {
    return (
      <Neutral>
        <InboxStep email={inbox.email} note={inbox.note} onResend={resend}
                   onBack={() => go(inbox.kind === "reset" ? "forgot" : role ? "details" : "signin")}
                   onChangeEmail={() => go(inbox.kind === "reset" ? "forgot" : role ? "details" : "signin")}
                   onSignIn={() => { setSigninEmail(inbox.email); go("signin"); }} />
      </Neutral>
    );
  }

  if (stage === "who") {
    return (
      <Neutral>
        <WhoStep initial={role} onBack={() => go("landing")} onSignIn={() => go("signin")}
                 onPick={(r) => { setRole(r); go(r === "coach" && gated ? "access" : "sport"); }} />
      </Neutral>
    );
  }

  if (stage === "access") {
    return (
      <Neutral>
        <AccessStep initial={access} err={err}
                    onBack={() => go(byLink ? "landing" : "who")}
                    onNoDoor={() => setDoor("open")}
                    onDone={(code) => { setAccess(code); go("sport"); }} />
      </Neutral>
    );
  }

  if (stage === "sport") {
    return (
      <Neutral>
        <SportStep initial={sport} onBack={() => go(role === "coach" && gated ? "access" : "who")} onPick={(id) => { setSport(id); go("details"); }} />
      </Neutral>
    );
  }

  if (stage === "codes") {
    return (
      <Neutral>
        <CodesStep junior={typeof details?.age === "number" && details.age < ADULT} parent={role === "parent"}
                   initial={codes} busy={busy} err={err}
                   onBack={() => go("details")}
                   onSignInInstead={() => signInInstead(details?.email)}
                   onDone={(c) => { setCodes({ coach: c.coach_code, family: c.family_code }); createAccount(details, c); }}
                   onSkip={() => createAccount(details, null)} />
      </Neutral>
    );
  }

  /* details */
  return (
    <Neutral>
      <DetailsStep role={role} initial={details || (stage === "details" && resume && resume.stage === "details" && resume.email ? { email: resume.email } : null)} busy={busy} err={err}
                   onBack={() => go("sport")}
                   onSignInInstead={signInInstead}
                   onDone={(d) => {
                     setDetails(d);
                     setErr("");
                     if (role === "player" || role === "parent") { setStage("codes"); return; }
                     createAccount(d, null);
                   }} />
    </Neutral>
  );
}
