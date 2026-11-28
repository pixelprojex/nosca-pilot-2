import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { supabase } from "./supabase";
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
 */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(undefined);   // undefined = still checking
  const [profile, setProfile] = useState(null);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [needsProfile, setNeedsProfile] = useState(false);
  const [loadError, setLoadError] = useState(null);
  const [recovery, setRecovery] = useState(false);
  const loadedFor = useRef(null);   // whose profile the last load was for

  const loadProfile = async (userId) => {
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
    const tm = early ? setTimeout(() => {
      if (answered || loadedFor.current !== userId) return;
      setProfile(early); setLoadingProfile(false);
    }, 1200) : null;
    try {
      const { data, error } = await supabase
        .from("profiles").select("*").eq("id", userId).maybeSingle();
      answered = true; if (tm) clearTimeout(tm);

      if (error) {
        /* no network, and a copy from the last good read: open on it */
        const cached = isNetDown(error.message) ? readCached(userId) : null;
        if (cached) { setLoadError(null); setProfile(cached); setLoadingProfile(false); return; }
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
      setLoadError((e && e.message) || "Couldn't reach the database.");
      setNeedsProfile(false);
    }
    setLoadingProfile(false);
  };

  useEffect(() => {
    let alive = true;

    supabase.auth.getSession().then(({ data }) => {
      if (!alive) return;
      setSession(data.session);
      /* The listener below usually gets here first with INITIAL_SESSION;
         this only loads if it hasn't already. */
      if (data.session && data.session.user.id !== loadedFor.current) loadProfile(data.session.user.id);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, next) => {
      if (!alive) return;
      setSession(next);
      if (!next) { loadedFor.current = null; setProfile(null); setNeedsProfile(false); setLoadError(null); setRecovery(false); return; }
      if (event === "PASSWORD_RECOVERY") setRecovery(true);
      /* Tokens refresh quietly in the background, and the library
         re-announces the same session when a tab regains focus. Neither
         changes who is signed in, so neither refetches the profile — a
         refetch here would re-render the whole app from the top each
         time the phone woke up. */
      if (next.user.id !== loadedFor.current || event === "USER_UPDATED") loadProfile(next.user.id);
    });

    return () => { alive = false; sub.subscription.unsubscribe(); };
  }, []);

  const signOut = async () => {
    /* Let go of the push subscription while the session is still alive —
       the delete needs the JWT to pass RLS. Otherwise this phone keeps
       receiving the previous person's notifications. Never let it block
       the sign-out itself. */
    try { await unsubscribePush(supabase); } catch (e) { /* signing out matters more */ }
    if (session && session.user) dropCached(session.user.id);
    await supabase.auth.signOut();
    loadedFor.current = null;
    setProfile(null);
    setNeedsProfile(false);
    setLoadError(null);
    setRecovery(false);
  };

  return (
    <Ctx.Provider value={{
      session, profile, setProfile, loadingProfile, needsProfile, loadError, signOut,
      recovery, clearRecovery: () => setRecovery(false),
      refreshProfile: () => session && loadProfile(session.user.id),
    }}>
      {children}
    </Ctx.Provider>
  );
}
