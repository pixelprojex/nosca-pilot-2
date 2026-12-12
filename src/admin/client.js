import { createClient } from "@supabase/supabase-js";

/* THE ADMIN PANEL'S OWN SIGN-IN (12 December). The founder: "a separate admin
   login … completely separate. So it's not just my regular account". The panel
   is signed in to with an account of its own, and keeps that sign-in under its
   own key — never "nosca.auth", the app's — so the founder can be signed in to
   the app as himself and to the panel as the admin account in the same browser,
   and neither ever touches the other. Nothing here reads an email link: the
   admin account is made in the Supabase dashboard and needs none. */
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

export const SUPABASE_URL = url || "";
export const STORAGE_KEY = "nosca.admin.auth";

export const admin = createClient(url, anonKey, {
  auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, flowType: "implicit", storageKey: STORAGE_KEY },
});

/* A profile picture's own address: the avatars bucket is public, so a path a
   profile row names is served as it is (nosca.sql section 13). */
export const avatarUrl = (path) => (path && url ? `${url}/storage/v1/object/public/avatars/${String(path).split("/").map(encodeURIComponent).join("/")}` : null);

/* WHAT WENT WRONG, IN WORDS. The database's own refusals are already
   sentences ("Only the admin account can do that.", "Say why, in a few
   words…") and pass as they are; a lost connection and a project whose SQL
   has not been re-run are said here. */
const NET = /Failed to fetch|Load failed|NetworkError|network|fetch/i;
export const NO_CONNECTION = "No connection. Check it and try again.";
export const REFUSED = "Only the admin account can do that.";
export function words(error, fallback = "That didn't work. Try again.") {
  const m = (error && error.message) || "";
  if ((typeof navigator !== "undefined" && navigator.onLine === false) || NET.test(m)) return NO_CONNECTION;
  if (error && error.code === "PGRST202") return "The database needs one more step: run nosca.sql again in Supabase.";
  return m || fallback;
}

/* One admin function: { data } or { error: { message, missing, refused, net } }. */
export async function call(fn, args = {}) {
  try {
    const { data, error } = await admin.rpc(fn, args);
    if (error) {
      const message = words(error);
      return { error: { message, code: error.code || null, missing: error.code === "PGRST202", refused: error.message === REFUSED, net: message === NO_CONNECTION } };
    }
    return { data };
  } catch (e) {
    const message = words(e);
    return { error: { message, missing: false, refused: false, net: message === NO_CONNECTION } };
  }
}

/* IS THE DATABASE READY FOR THE PANEL? Asked before anybody signs in:
   panel_ready() answers where nosca.sql has been run since the panel was
   added, and "could not find" where it has not. "ready" · "missing" ·
   "unknown" (no connection, or the database's own trouble). */
export async function probeDatabase() {
  try {
    const { data, error } = await admin.rpc("panel_ready");
    if (!error) return data === true ? "ready" : "unknown";
    if (error.code === "PGRST202") return "missing";
    return "unknown";
  } catch (e) { return "unknown"; }
}
