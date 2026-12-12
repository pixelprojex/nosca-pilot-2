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

/* AN EMAIL'S LINK, HELD FOR A TAP (11 December). The sign-up and reset emails link to the app's own page,
   /confirm?token_hash=…&type=email|recovery (supabase/email/*.html), not to Supabase's verify address: a mail
   scanner that opens every link in a new email to check it (Microsoft Defender's Safe Links, a school's, a club's)
   spent the one-time link before the person could, and they met "That link has expired or was already used"
   (Supabase's own docs: "Email prefetching"). Opening this page spends nothing; only the person's tap does
   (ConfirmLink in pages/Auth.jsx, verifyOtp). So the link is read here, before anything else, kept in memory and
   for the tab (a reload before the tap still has it) and taken out of the address. The links already in people's
   inboxes still come back the old way and are read as they always were (the library, LINK_ERROR above).
   EVERY EMAIL'S LINK (12 December): all six of Supabase's emails are Nosca's own now (supabase/email/, written by
   scripts/email-templates.mjs), and the five with a link carry its kind as `type`. LINK_KINDS is each kind the app
   reads and the type verifyOtp checks it with. Supabase documents email, recovery, invite and email_change for a
   token_hash and calls signup and magiclink deprecated, so a magic link (its own kind here, for its own words on the
   page) is checked as email, which the server takes for a sign-in, and so is a sign-up link of before that said
   signup. A reset is never checked as email: the server would sign the person in instead of opening New password. */
const HELD_KEY = "nosca.link";
export const LINK_KINDS = { email: "email", signup: "email", recovery: "recovery", invite: "invite", magiclink: "email", email_change: "email_change" };
const isKind = (type) => typeof type === "string" && Object.prototype.hasOwnProperty.call(LINK_KINDS, type);
export const HELD_LINK = (() => {
  try {
    if (typeof window === "undefined") return null;
    if (window.location.pathname.replace(/\/+$/, "") === "/confirm") {
      const q = new URLSearchParams(window.location.search);
      const tokenHash = q.get("token_hash"), type = q.get("type");
      try { window.history.replaceState(window.history.state, "", "/"); } catch (e) { /* the address stays as it is */ }
      if (tokenHash && isKind(type)) {
        const held = { tokenHash, type };
        try { window.sessionStorage.setItem(HELD_KEY, JSON.stringify(held)); } catch (e) { /* kept in memory only */ }
        return held;
      }
      return null;
    }
    const kept = JSON.parse(window.sessionStorage.getItem(HELD_KEY) || "null");
    return kept && kept.tokenHash && isKind(kept.type) ? kept : null;
  } catch (e) { return null; }
})();
/* the link is spent, refused or set aside: a reload is the front door again */
export const dropHeldLink = () => { try { window.sessionStorage.removeItem(HELD_KEY); } catch (e) { /* nothing kept */ } };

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
