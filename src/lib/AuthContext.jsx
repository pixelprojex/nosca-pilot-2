import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { supabase, HELD_LINK } from "./supabase";
import { unsubscribePush } from "./push";

const Ctx = createContext(null);
export const useAuth = () => useContext(Ctx);

/* THE PROFILE, KEPT FOR THE PLANE. The row is written to the device on
   every good read and used only when the read fails for want of a
   network — so the app opens offline on what it last knew, the way its
   downloads promise. Any other failure still says what the database
   said. */
const CACHE_KEY = (id) => `nosca.profile.${id}`;
const NET_RE = /Failed to fetch|Load failed|NetworkError|network|fetch/i;
const isNetDown = (msg) => (typeof navigator !== "undefined" && navigator.onLine === false) || NET_RE.test(String(msg || ""));
const readCached = (id) => { try { const s = localStorage.getItem(CACHE_KEY(id)); return s ? JSON.parse(s) : null; } catch (e) { return null; } };
const writeCached = (id, row) => { try { localStorage.setItem(CACHE_KEY(id), JSON.stringify(row)); } catch (e) { /* private mode */ } };
const dropCached = (id) => { try { localStorage.removeItem(CACHE_KEY(id)); } catch (e) { /* fine */ } };

/* THE SIGN-IN THE PHONE STILL HOLDS (5 December). An access token lasts an
   hour. Opened after that, the library renews it before it answers — and
   when that one request cannot reach the server (a plane, a lake, a radio
   still waking as the Home Screen app opens) it answers "no session",
   though it has thrown nothing away: the sign-in stays in storage for the
   moment the network is back. The gate took that answer for signed out,
   so the app opened on Create account · Sign in — with the downloads and
   the kept copy a tap behind a door nobody could open offline, and "it
   signed me out" every time the first request of the day was dropped.
   A sign-in still in storage is a person still signed in: the library
   removes it itself the moment the server says it is over (signed out, a
   token refused), and then this finds nothing. */
const AUTH_KEY = "nosca.auth";
const heldSession = () => {
  try {
    const s = JSON.parse(localStorage.getItem(AUTH_KEY) || "null");
    return s && s.user && s.user.id && s.refresh_token ? s : null;
  } catch (e) { return null; }
};
/* …AND THE LIBRARY IS NOT WAITED ON FOR EVER. Before it answers at all it
   tries that renewal again and again, backing off, for most of half a
   minute — and until it answered the gate had nothing to draw: a white
   page, then the sign-in page. After HELD_WAIT_MS (the moment the profile
   and the data give a slow network before they open on their kept copies)
   the sign-in still held opens the app, and whatever the library then
   says replaces it. Never while a link is being read off the address — a
   reset, an email confirmation — whose answer is the one to wait for. */
const HELD_WAIT_MS = 1200;
const LINK_IN_URL = (() => {
  /* an email's link held for a tap (HELD_LINK, lib/supabase.js) was taken out of the address before this ran */
  if (HELD_LINK) return true;
  try { return /(^|[#?&])(access_token|refresh_token|code|token_hash|type)=/.test(`${window.location.hash}${window.location.search}`); } catch (e) { return false; }
})();
/* the sign-in is held and not yet renewed: a request made now goes out with
   no sign-in at all, and what the database says to that is not about the
   person */
const unrenewed = async () => {
  try { return !!heldSession() && !(await supabase.auth.getSession()).data.session; } catch (e) { return false; }
};

/* AUTH
 *
 * A database trigger creates the profile in the same transaction as
 * the user, so a session always has a profile behind it. That removes
 * the whole category of problem this file used to work around —
 * retries, orphan detection, signing people out of accounts they had
 * just created.
 *
 * One case remains worth handling: a profile that genuinely isn't
 * there, which now only happens if the database was wiped underneath
 * a live session. That gets a clear signal rather than a silent
 * sign-out.
 *
 * Password recovery: the link in the reset email opens the app with a
 * recovery token. The library turns that into a session and announces
 * PASSWORD_RECOVERY instead of SIGNED_IN. `recovery` stays true until
 * the new password is saved, and the gate shows "Set a new password"
 * for as long as it is — even though, technically, they are signed in.
 *
 * An invitation (12 December): the Invite user email's link signs the
 * person in with no password of their own (the auth server asks the app
 * to show "a password set form"), so its page asks for the same screen
 * (`choosePassword`). `recovery` says which: "reset" or "invite".
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);   // undefined = still checking
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [recovery, setRecovery] = useState(false);
  const loadedFor = useRef(null);   // whose profile the last load was for

  const loadProfile = async (userId, quick = false) => {
    loadedFor.current = userId;
    setLoadingProfile(true);
    setNeedsProfile(false);
    setLoadError(null);
    /* a slow network does not hold the app back: once the read has taken
       a moment, the copy from the last good read opens it (as a network
       failure always has) and the fresh row replaces it when it comes —
       the data's own kept copy follows the same rule (useNoscaData) */
    const early = readCached(userId);
    let answered = false;
    /* (`quick`: the sign-in itself has already waited its moment on the library — the held sign-in, below — so the
       copy opens at once) */
    const tm = early ? setTimeout(() => {
      if (answered || loadedFor.current !== userId) return;
      setProfile(early); setLoadingProfile(false);
    }, quick ? 0 : 1200) : null;
    try {
      const { data, error } = await supabase
        .from("profiles").select("*").eq("id", userId).maybeSingle();
      answered = true; if (tm) clearTimeout(tm);

      if (error) {
        /* no network, and a copy from the last good read: open on it — and the same while the sign-in waits to be
           renewed (unrenewed, above): the refusal was of a request that carried no sign-in */
        const cached = (isNetDown(error.message) || await unrenewed()) ? readCached(userId) : null;
        if (cached) { if (loadedFor.current !== userId) return; setLoadError(null); setProfile(cached); setLoadingProfile(false); return; }
        /* Show what the database actually said. The previous version
           reported "your account isn't finished" for any failure at
           all, which was badly misleading: the real cause was a
           recursive security policy making every read impossible, and
           the message sent people off to re-create an account that
           already existed and was fine. An unreadable profile and a
           missing profile are different problems and now read
           differently. */
        loadedFor.current = null;   // so the next sign-in event tries again
        setProfile(null);
        setLoadError(error.message || "Couldn't read your profile.");
        setNeedsProfile(false);
      } else if (!data) {
        loadedFor.current = null;
        setProfile(null);
        setLoadError(null);
        setNeedsProfile(true);
      } else {
        setLoadError(null);
        setProfile(data);
        writeCached(userId, data);
      }
    } catch (e) {
      answered = true; if (tm) clearTimeout(tm);
      const cached = isNetDown(e && e.message) ? readCached(userId) : null;
      if (cached) { setLoadError(null); setProfile(cached); setLoadingProfile(false); return; }
      loadedFor.current = null;
      setProfile(null);
      setLoadError((e && e.message) || "Couldn't reach the server. Check your connection and try again.");
      setNeedsProfile(false);
    }
    setLoadingProfile(false);
  };

  useEffect(() => {
    let alive = true;
    /* whether anything has said who is signed in yet: the library, or the held sign-in after its moment */
    let decided = false;
    const early = LINK_IN_URL ? null : setTimeout(() => {
      if (!alive || decided) return;
      const held = heldSession();
      if (!held) return;
      decided = true;
      setSession(held);
      if (held.user.id !== loadedFor.current) loadProfile(held.user.id, true);
    }, HELD_WAIT_MS);

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      decided = true;
      /* no answer for want of a network is not signed out (heldSession) */
      const now = data.session || heldSession();
      setSession(now);
      /* The listener below usually gets here first with INITIAL_SESSION;
         this only loads if it hasn't already. */
      if (now && now.user.id !== loadedFor.current) loadProfile(now.user.id);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, answered) => {
      if (!alive) return;
      decided = true;
      /* signed out is the library's word and empties its storage first; any other "no session" with the
         sign-in still held is a renewal that could not reach the server */
      const next = answered || (event === "SIGNED_OUT" ? null : heldSession());
      setSession(next);
      if (!next) { loadedFor.current = null; setProfile(null); setNeedsProfile(false); setLoadError(null); setRecovery(false); return; }
      if (event === "PASSWORD_RECOVERY") setRecovery("reset");
      /* Tokens refresh quietly in the background, and the library
         re-announces the same session when a tab regains focus. Neither
         changes who is signed in, so neither refetches the profile — a
         refetch here would re-render the whole app from the top each
         time the phone woke up. */
      if (next.user.id !== loadedFor.current || event === "USER_UPDATED") loadProfile(next.user.id);
    });

    return () => { alive = false; if (early) clearTimeout(early); sub.subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    /* Let go of the push subscription while the session is still alive —
       the delete needs the JWT to pass RLS. Otherwise this phone keeps
       receiving the previous person's notifications. Never let it block
       the sign-out itself. */
    try { await unsubscribePush(supabase); } catch (e) { /* signing out matters more */ }
    if (session && session.user) dropCached(session.user.id);
    /* SIGNED OUT ON THIS PHONE, WHATEVER THE NETWORK SAYS (5 December). The
       library's sign-out tells the server first, and with no network it
       answers with an error and leaves the sign-in where it was: the app
       then stood on a white page — a session with no profile — until it
       was closed, and opened signed in again. A sign-out the server could
       not be told of is still a sign-out here. */
    let failed = null;
    try { failed = (await supabase.auth.signOut()).error || null; } catch (e) { failed = e; }
    if (failed) { try { await supabase.auth.signOut({ scope: "local" }); } catch (e) { /* storage is cleared below either way */ } }
    if (heldSession()) { try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* private mode */ } }
    setSession(null);
    loadedFor.current = null;
    setProfile(null);
    setNeedsProfile(false);
    setLoadError(null);
    setRecovery(false);
  };

  return (
    <Ctx.Provider value={{
      session, profile, setProfile, loadingProfile, needsProfile, loadError, signOut,
      recovery, clearRecovery: () => setRecovery(false), choosePassword: () => setRecovery("invite"),
      refreshProfile: () => session && loadProfile(session.user.id),
    }}>
      {children}
    </Ctx.Provider>
  );
}
