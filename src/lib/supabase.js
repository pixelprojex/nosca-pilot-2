import { createClient } from "@supabase/supabase-js";

/* These two values come from Supabase → Project Settings → API.
   They are set as environment variables (see .env.example) so the
   real keys never get committed to the repo. */
const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

if (!url || !anonKey) {
  // Fails loudly rather than silently rendering a blank app.
  console.error(
    "Missing VITE_SUPABASE_URL or VITE_SUPABASE_ANON_KEY. " +
    "Set them in a .env file locally, or in Netlify → Site settings → Environment variables."
  );
}

/* Signing in once should be enough. These are the library's defaults,
   set out here deliberately rather than assumed, because "you stay
   signed in on your own device" is a promise the app makes to the
   person using it, not an implementation detail:
     persistSession   — keep the session in local storage, so closing
                        the tab or restarting the phone doesn't sign
                        them out
     autoRefreshToken — renew it quietly in the background before it
                        expires, so a returning user never meets a
                        login screen they didn't ask for
     detectSessionInUrl — pick up the token from an email confirmation
                        link and complete the sign-in automatically */
/* A LINK THAT CAME BACK REFUSED (28 November, late). A reset link that has expired, or that a mail scanner opened
   before the person did, comes back as #error=access_denied&error_code=otp_expired&error_description=… . The app
   opened on its front door with nothing said — "the reset password link isn't working" — and the library, finding
   the error in the address, also threw away whatever sign-in the phone already held. So the error is read here,
   before the library looks at the address, kept for the sign-in page to say (pages/Auth.jsx), and taken out of the
   address so that neither the library nor a reload meets it again. */
export const LINK_ERROR = (() => {
  try {
    if (typeof window === "undefined") return null;
    const read = (s) => new URLSearchParams(String(s || "").replace(/^[#?]/, ""));
    const h = read(window.location.hash), q = read(window.location.search);
    const code = h.get("error_code") || q.get("error_code") || h.get("error") || q.get("error");
    if (!code) return null;
    const description = h.get("error_description") || q.get("error_description") || "";
    try { window.history.replaceState(window.history.state, "", window.location.pathname); } catch (e) { /* the address stays as it is */ }
    return { code, description };
  } catch (e) { return null; }
})();

export const supabase = createClient(url, anonKey, {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true,
    /* implicit, not PKCE: a password-reset link is usually opened in a
       different browser from the one that asked for it (the phone's
       mail app), and PKCE needs the requesting browser's verifier. */
    flowType: "implicit",
    storageKey: "nosca.auth",
  },
});
