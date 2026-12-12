import React, { useEffect, useMemo, useState } from "react";
import { flushSync } from "react-dom";
import { AuthProvider, useAuth } from "./lib/AuthContext";
import Auth, { AuthShell, LegalReader, ConfirmLink } from "./pages/Auth";
import Arrival from "./pages/Arrival";
import InstallPage from "./pages/Install";
import Nosca, { ThemeCtx, NEUTRAL, TYPE, Button, haptic } from "./Nosca";
import { useNoscaData, avatarUrl, juniorBy } from "./lib/useNoscaData";
import { registerSw, syncSubscription } from "./lib/push";
import { supabase, HELD_LINK } from "./lib/supabase";
import { BrandLoader } from "./lib/brandmark.jsx";
import { isStandalone } from "./lib/install";
import { BUILD_TIME, serverBuild, typedOnPage } from "./lib/build";

/* The full designed application, behind the real sign-in.
 *
 * Appending ?demo to the URL brings back the design harness: the
 * preview toolbar, persona switcher and phone frame. The previous
 * plain pilot screens are preserved in App.pilot.jsx.bak and in
 * src/pages, so nothing built so far has been discarded.
 */

/* the word itself, never four letters inside another: a session handed
   across in the fragment (index.html, the move to the app's own address)
   is a long token, and "demo" inside it opened the design harness */
const isDemoUrl = () => typeof window !== "undefined" && (
  /[?&]demo(=|&|$)/.test(window.location.search)
  || /^#demo(&|=|$)/.test(window.location.hash)
  || window.location.pathname.replace(/\/+$/, "").endsWith("/demo")
);

/* /install — the page the business card's second QR code opens: how to
   put Nosca on a Home Screen, for anyone, signed in or not. Netlify's
   catch-all serves the app for every path, so the path is read here.
   Never in the design harness. */
const isInstallUrl = () => typeof window !== "undefined" && !isDemoUrl() && (
  /^\/install\/?$/i.test(window.location.pathname)
  || new URLSearchParams(window.location.search).has("install")
);

/* /terms AND /privacy (11 December): the Terms and the Privacy Policy, readable by anyone, signed in or
   not: from the website's foot, from a link a person is sent, and as the privacy policy's address the App
   Store and Google Play ask for. The app's own words (`LEGAL` in Nosca.jsx) in sign-up's reader. Back goes to
   the app's front door, pushed, so the browser's Back returns to the page; the other page is one tap away.
   Never in the design harness. */
const legalAt = () => {
  if (typeof window === "undefined" || isDemoUrl()) return null;
  const m = window.location.pathname.match(/^\/(terms|privacy)\/?$/i);
  return m ? m[1].toLowerCase() : null;
};

/* /install OPENED FROM A HOME SCREEN. iOS can keep the address an app
   was added from, so the installed app may open at /install — where the
   guide has nothing left to say. The app opens on its own first screen
   instead: sign-in, or the app (28 November). */
const installAtStart = () => {
  if (!isInstallUrl()) return false;
  if (isStandalone()) { try { window.history.replaceState(null, "", "/"); } catch (e) { /* nothing depends on it */ } return false; }
  return true;
};

/* THE HAND-OVER FROM /install (28 November). Continue in the browser and
   the X used to load "/" afresh — a white page and the whole app booting
   again between the card's page and sign-up. Now the page is swapped in
   place: the address becomes "/" (pushed, so Back returns to the guide),
   the gate renders sign-up — opened on its first question, Join as, since
   a person holding the card is new — or the app for a member, and the two
   cross-fade where the browser has view transitions (Chrome, Safari 18).
   Where it has none, or under Reduce Motion, the swap is simply made; the
   next screen's own rise is the motion. */
const VT_CSS = "::view-transition-old(root){animation:200ms cubic-bezier(.4,0,1,1) both noscaVtOut}"
  + "::view-transition-new(root){animation:340ms cubic-bezier(.22,1,.36,1) both noscaVtIn}"
  + "@keyframes noscaVtOut{to{opacity:0}}@keyframes noscaVtIn{from{opacity:0;transform:translateY(10px)}}";
const calmNow = () => {
  try {
    if (window.localStorage.getItem("nosca.ui.reduceMotion") === "true") return true;
    return typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch (e) { return false; }
};
function crossFade(swap) {
  if (typeof document === "undefined" || typeof document.startViewTransition !== "function" || calmNow()) { swap(); return; }
  if (!document.getElementById("nosca-vt")) {
    const st = document.createElement("style"); st.id = "nosca-vt"; st.textContent = VT_CSS; document.head.appendChild(st);
  }
  try { document.startViewTransition(swap); } catch (e) { swap(); }
}

/* A join link — https://<site>/?join=CODE or ?family=CODE — is read once
   when the app starts and taken out of the address bar, so a reload
   doesn't offer the invitation twice and the code never sits in the
   URL a person shares on. Never in the design harness.
   ?access=CODE is the founder's link to a coach while the pilot is by
   invitation (5 December): the same reading, and sign-up opens as a
   coach with the code in its boxes. It is sign-up's alone — somebody
   already signed in has no use for it and is offered nothing. */
const INVITE = (() => {
  if (typeof window === "undefined" || isDemoUrl()) return null;
  const params = new URLSearchParams(window.location.search);
  const clean = (v) => (v || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 6);
  const join = clean(params.get("join")), family = clean(params.get("family")), access = clean(params.get("access"));
  if (!join && !family && !access) return null;
  params.delete("join"); params.delete("family"); params.delete("access");
  const rest = params.toString();
  try {
    window.history.replaceState(null, "", window.location.pathname + (rest ? `?${rest}` : "") + window.location.hash);
  } catch (e) { /* nothing depends on it */ }
  return access ? { kind: "access", code: access } : join ? { kind: "coach", code: join } : { kind: "family", code: family };
})();

/* Set by Auth the moment an account is created; read here once and
   cleared, so the arrival screen shows exactly one time. */
const readArrival = () => {
  try { return window.sessionStorage.getItem("nosca.arrival") || null; } catch (e) { return null; }
};

function SignedIn({ profile, signOut, email, invite, onInviteUsed }) {
  const data = useNoscaData(profile);
  const { refreshProfile } = useAuth();
  const [arrival, setArrival] = useState(readArrival);
  useEffect(() => { try { window.sessionStorage.removeItem("nosca.arrival"); } catch (e) { /* private mode */ } }, []);

  /* PUSH, ON EVERY OPEN.
     Register the worker now rather than on the tap that asks for
     permission: Safari ties that prompt to a live gesture, and
     registering inside it can outlast the gesture. Then put the stored
     subscription back in step with this account — a row is pruned when
     an endpoint 410s, an account is deleted, or a phone changes hands,
     and nothing else would ever notice. Neither call asks anyone
     anything, so both are safe on every open. */
  useEffect(() => {
    registerSw();
    if (profile && profile.id) syncSubscription(supabase, profile.id).catch(() => {});
  }, [profile && profile.id]);

  /* One object per real change. Nosca resets its navigation whenever
     this prop's identity changes, and SignedIn re-renders on every data
     refresh — so a fresh object each render would send the coach back
     to Today after every save. Memoised on the fields it is made of. */
  const freshMe = data.me && data.me.id === profile.id ? data.me : null;
  const account = useMemo(() => ({
    id: profile.id, role: profile.role, name: profile.name, sport: profile.sport,
    accountType: profile.account_type,
    /* the pilot's own account (profiles.is_admin, set in the SQL editor): Settings shows it Pilot codes. A
       project whose SQL has not been re-run has no such column, and nobody is */
    admin: profile.is_admin === true,
    email: email || null,
    phone: profile.phone || null,
    club: profile.club || null,
    bio: profile.bio || null,
    dateOfBirth: profile.date_of_birth || null,
    avatarUrl: avatarUrl(profile.avatar_path || null),
    /* WHO IS A JUNIOR (11 December, growing up; nosca.sql junior_by): the
       date of birth first — under 18 on Ireland's calendar — and only with
       no date what they chose at sign-up. Either answer used to mark a
       minor for ever, and an 18-year-old stayed one. Read off the fresh row
       the data loads (the sign-in's copy until then), so the morning a
       junior turns 18 and the job makes the account theirs, the next load
       is an adult's app. The database enforces the same rule on its own. */
    juvenile: juniorBy(freshMe || profile),
  }), [profile.id, profile.role, profile.name, profile.sport, profile.account_type, profile.is_admin,
       profile.phone, profile.club, profile.bio, profile.avatar_path, profile.date_of_birth, email,
       freshMe && freshMe.role, freshMe && freshMe.account_type, freshMe && freshMe.date_of_birth]);

  if (data.loading) return <BrandLoader />;

  if (data.loadError) {
    /* An unrecoverable spinner is worse than an honest error. This
       always gives a way out, even if the database itself is broken. */
    return (
      <div className="min-h-screen flex flex-col items-center justify-center px-8 text-center"
           style={{ background: "#FFFFFF" }}>
        <p style={{ color: "#1A1815", fontSize: 15, marginBottom: 8 }}>Couldn't load your data.</p>
        <p style={{ color: "#A39E93", fontSize: 13, marginBottom: 24 }}>{data.loadError}</p>
        <button onClick={data.reload}
                style={{ background: "#1A1815", color: "#fff", borderRadius: 9,
                         padding: "12px 24px", fontSize: 14, marginBottom: 12, width: 200 }}>
          Try again
        </button>
        <button onClick={signOut} style={{ color: "#A39E93", fontSize: 13, textDecoration: "underline" }}>
          Sign out
        </button>
      </div>
    );
  }

  /* Straight after creating the account: the code to hand out, or who
     they're linked to. Once, then the app. The data hook stays mounted
     underneath, so the app opens with everything already loaded. */
  if (arrival) {
    return <Arrival role={arrival} profile={profile} data={data} onDone={() => setArrival(null)} />;
  }

  return (
    <Nosca
      account={account}
      data={data}
      onSignOut={signOut}
      onJoinCoach={async (code) => {
        const res = await data.joinCoach(code);
        if (res && !res.error) await refreshProfile();
        return res;
      }}
      /* Personal details and Branding write to the profile row; the
         cached sign-in profile is refreshed so the header and the
         settings sub-line follow without a reload. */
      onProfileChanged={refreshProfile}
      /* a join link opened while signed in: the app offers it once */
      invite={invite}
      onInviteUsed={onInviteUsed}
    />
  );
}

/* THE GATE'S OWN PAGES ARE THE FRONT DOOR'S (28 November, the final hour).
   The two "Couldn't load your account" pages were bare browser text in the
   middle of a white page — a black rectangle for a button, an underlined
   grey of 2.6:1 under it — the least finished screens a person could meet.
   They are sign-in's own shell now: the mark, the title in the serif, the
   reason under it, Try again the one deep key at the foot and Sign out the
   quiet line under it, as sign-up's Skip is. The words are as they were. */
function GatePage({ title, sub, onRetry, onSignOut, children }) {
  return (
    <ThemeCtx.Provider value={NEUTRAL}>
      <div data-gate-page="" style={{ height: "100dvh", background: NEUTRAL.page }}>
        <AuthShell title={title} sub={sub}
                   footer={<>
                     <Button tone="ink" onClick={onRetry}>Try again</Button>
                     <button onClick={() => { haptic(6); onSignOut(); }} className="w-full active:opacity-60"
                             style={{ minHeight: 44, marginTop: 4, fontFamily: TYPE.small.fontFamily, fontSize: 15, fontWeight: 600, color: NEUTRAL.sub }}>
                       Sign out
                     </button>
                   </>}>
          {children}
        </AuthShell>
      </div>
    </ThemeCtx.Provider>
  );
}

/* A TAB LEFT ON THE FRONT DOOR UPDATES ITSELF (12 December). The signed-in app reloads itself for a newer build
   on every return to the front (Nosca.jsx); nothing did while nobody was signed in, so a tab left on Sign in or
   Reset password ran the bundle it was opened with for as long as it stayed open. On 11 December the founder's
   tab on nosca.ie said the raw "Error sending recovery email" four hours after the build that words it. Now the
   front door asks the same question on every return to the front — at most once a minute, never in the harness,
   never under the signed-in app (which asks its own) — and reloads to a newer build only when nothing typed would
   be lost: no field holds words but an email address (`quiet`), and sign-up holds nothing from an earlier step.
   Just before, `beforeReload` writes down what the reloaded page needs to carry on where the person was. */
function useFrontDoorUpdate(active, quiet, beforeReload) {
  const live = React.useRef({ quiet, beforeReload });
  live.current = { quiet, beforeReload };
  useEffect(() => {
    if (!active || !BUILD_TIME || !import.meta.env.PROD || typeof document === "undefined") return undefined;
    let last = 0, asking = false;
    const check = async (e) => {
      if (e && e.type === "pageshow" && !e.persisted) return;   // the first paint is not a return
      if (document.visibilityState !== "visible" || asking) return;
      const now = Date.now();
      if (now - last < 60000) return;
      last = now; asking = true;
      const r = await serverBuild();
      asking = false;
      /* asked again after the answer: words typed while it was on its way are words */
      if (r !== "newer" || !live.current.quiet()) return;
      live.current.beforeReload();
      window.location.reload();
    };
    document.addEventListener("visibilitychange", check);
    window.addEventListener("focus", check);
    window.addEventListener("pageshow", check);
    return () => {
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("focus", check);
      window.removeEventListener("pageshow", check);
    };
  }, [active]);
}

function Gate() {
  const { session, profile, loadingProfile, signOut, needsProfile, loadError, refreshProfile, recovery } = useAuth();
  const demo = isDemoUrl();
  const [stuck, setStuck] = React.useState(false);
  /* The join link, held until whichever side uses it: the sign-up
     (codes pre-filled) or the signed-in app (offered once). Cleared
     then, so a later sign-in in this tab is not offered it again. */
  const [invite, setInvite] = useState(INVITE);
  const inviteUsed = () => setInvite(null);
  /* a coach's access link is sign-up's alone: with a session it is let go, and the app is never offered it */
  useEffect(() => { if (session && invite && invite.kind === "access") setInvite(null); }, [!!session]);
  /* /install, read once and then followed as the address moves (Back from sign-up returns to the guide) */
  const [onInstall, setOnInstall] = useState(installAtStart);
  const [onLegal, setOnLegal] = useState(legalAt);
  const [authStart, setAuthStart] = useState(null);
  /* an email's link held for a tap (HELD_LINK, lib/supabase.js): its page stands before everything else */
  const [heldLink, setHeldLink] = useState(HELD_LINK);
  useEffect(() => {
    const read = () => { setOnInstall(isInstallUrl()); setOnLegal(legalAt()); };
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);
  const leaveInstall = () => crossFade(() => {
    const q = new URLSearchParams(window.location.search); q.delete("install");
    const rest = q.toString();
    try { window.history.pushState(null, "", "/" + (rest ? `?${rest}` : "")); } catch (e) { /* the swap stands without it */ }
    flushSync(() => { setAuthStart("who"); setOnInstall(false); });
    window.scrollTo(0, 0);
  });
  const leaveLegal = () => crossFade(() => {
    try { window.history.pushState(null, "", "/"); } catch (e) { /* the swap stands without it */ }
    flushSync(() => setOnLegal(null));
    window.scrollTo(0, 0);
  });
  const otherLegal = () => {
    const next = onLegal === "terms" ? "privacy" : "terms";
    try { window.history.pushState(null, "", `/${next}`); } catch (e) { /* the page still changes */ }
    setOnLegal(next);
  };
  /* signed in inside this app at least once: a Home Screen app on an iPhone opens on sign-in, saying why, only before that */
  useEffect(() => {
    if (!session) return;
    try { window.localStorage.setItem("nosca.here", "1"); } catch (e) { /* private mode */ }
    /* the hand-over's first question was for that visit: signed out later, the front door is the landing again */
    setAuthStart(null);
  }, [!!session]);

  React.useEffect(() => {
    if (!loadingProfile) { setStuck(false); return; }
    const t = setTimeout(() => setStuck(true), 8000);   // long enough for a real load, short enough not to feel broken
    return () => clearTimeout(t);
  }, [loadingProfile]);

  /* the front door's own update: signed out, or on /install or /terms and /privacy. Never while an email's link
     waits for its tap (a reload mid-verify could spend it), nor while a reset's New password is open — that is a
     session, and a reload would open the app over it */
  const authHooks = React.useRef(null);
  const frontDoor = !demo && !heldLink && (onInstall || !!onLegal || session === null);
  useFrontDoorUpdate(frontDoor,
    () => !typedOnPage() && (!authHooks.current || authHooks.current.quiet()),
    () => {
      if (authHooks.current) authHooks.current.save();
      /* a join, family or access code was read out of the address as the page opened: it goes back in, so the
         reloaded page reads it again and opens as invited */
      if (invite && invite.code) {
        try {
          const q = new URLSearchParams(window.location.search);
          q.set(invite.kind === "access" ? "access" : invite.kind === "family" ? "family" : "join", invite.code);
          window.history.replaceState(window.history.state, "", `${window.location.pathname}?${q.toString()}${window.location.hash}`);
        } catch (e) { /* the page reloads without it */ }
      }
    });

  // The design harness needs no account — it is for us, not for users.
  if (demo) return <Nosca demo />;
  if (onInstall) return <InstallPage onLeave={leaveInstall} />;
  if (onLegal) return <LegalReader key={onLegal} doc={onLegal} onClose={leaveLegal} onOther={otherLegal} />;
  if (heldLink) return <ConfirmLink link={heldLink} onDone={(next) => { if (next && next.start) setAuthStart(next.start); setHeldLink(null); }} />;

  if (session === undefined) return null;
  if (!session) return <Auth invite={invite} onInviteUsed={inviteUsed} start={authStart} updateHooks={authHooks} />;

  /* Arrived from a password-reset email. There is a session, but the
     one thing to do is set the new password — before the app. */
  if (recovery) return <Auth mode="recovery" />;

  /* Everything from here to the end only applies while there is no
     profile yet. Once one is loaded the app stays mounted, even while
     a refresh is in flight — otherwise joining a coach (which refreshes
     the profile) would tear the whole interface down mid-moment. */
  if (profile) return <SignedIn profile={profile} signOut={signOut} email={session?.user?.email} invite={invite && invite.kind !== "access" ? invite : null} onInviteUsed={inviteUsed} />;

  /* The database refused or failed the read. This is a fault to be
     fixed, not something the person did — so it never blames their
     account, and what the database said is kept for whoever helps them,
     folded under Details (11 December: "The database returned:" and the
     raw error in red monospace were the first words a person read). */
  if (loadError && !loadingProfile) {
    return (
      <GatePage title="Couldn't load your account" sub="Try again in a moment, and contact us if it keeps happening." onRetry={() => window.location.reload()} onSignOut={signOut}>
        <details data-gate-details="">
          <summary className="cursor-pointer" style={{ ...TYPE.small, fontWeight: 600, color: NEUTRAL.sub, padding: "12px 0" }}>Details</summary>
          <p style={{ ...TYPE.small, lineHeight: 1.5, color: NEUTRAL.sub, fontFamily: "ui-monospace, monospace", overflowWrap: "anywhere" }}>{loadError}</p>
        </details>
      </GatePage>
    );
  }

  /* Signed in but the profile couldn't be READ. With the trigger in
     place the row always exists, so reaching here means the read
     itself failed — and the cause worth naming is the recursive
     policy that used to sit on this table, which raised on every
     select. Retrying costs nothing and succeeds the moment the SQL
     has been run, so this offers that rather than a dead end. */
  if (needsProfile && !loadingProfile) {
    return (
      <GatePage title="Couldn't load your account" onRetry={refreshProfile} onSignOut={signOut}
                sub="Your account is there, but its details couldn't be read. Try again in a moment, and contact us if it keeps happening." />
    );
  }

  /* The app's own loading screen, not the word "Loading" — this is the
     first thing anyone sees on a cold open, before Nosca.jsx renders at
     all. The way out only appears once the wait has gone on too long. */
  return (
    <BrandLoader
      action={stuck && (
        <button onClick={signOut}
                /* read at 5.6:1 (the final hour): it was 13px in a grey of 2.7:1, the one way out of a stuck screen */
                style={{ fontFamily: TYPE.small.fontFamily, fontSize: 14, fontWeight: 600, minHeight: 44, padding: "0 12px", color: NEUTRAL.sub }}>
          Taking too long? Sign out
        </button>
      )}
    />
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  );
}
