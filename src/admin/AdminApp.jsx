import React, { useCallback, useEffect, useRef, useState } from "react";
import { LayoutDashboard, Users, KeyRound, MessageSquareText, MoreHorizontal, ScrollText, Activity, UserRound, ChevronLeft, LogOut } from "lucide-react";
import { Mark } from "../lib/brandmark";
import { admin, call, probeDatabase } from "./client";
import { forget } from "./useAdmin";
import { useToast, Stripes, Loading } from "./ui";
import { SetupDoor, SignInDoor, NotAdminDoor, EnrollDoor, ChallengeDoor, OfflineDoor, Door } from "./Doors";
import Overview from "./Overview";
import People from "./People";
import Person from "./Person";
import Codes from "./Codes";
import Feedback from "./Feedback";
import Audit from "./Audit";
import System from "./System";
import More from "./More";

/* THE ADMIN PANEL (12 December; nosca.sql section 13b). Its own page and its
   own sign-in: a password, then an authenticator's six digits — the account's
   first sign-in adds the authenticator — and only then the panel. The database
   asks the same of every call, so nothing here is a lock the page alone holds.

   The gate, in order: the database has its admin part (or the steps to give it
   one); somebody is signed in; that account is named an admin (or the line that
   names it); the second factor is there (or added now); then the panel.

   On a phone: the deep bar and five tabs — Overview, People, Codes, Feedback,
   More (the log, the system, the account). On a computer: the deep rail with
   all of them. Routes ride on the address's hash (#people, #person/<id>), so a
   Back is the browser's and a page can be opened again where it was. */
const ROUTES = ["overview", "people", "person", "codes", "feedback", "audit", "system", "more"];
const parse = () => {
  const h = (typeof window !== "undefined" ? window.location.hash : "").replace(/^#\/?/, "");
  const [name, id] = h.split("/");
  return ROUTES.includes(name) ? { name, id: id || null } : { name: "overview", id: null };
};
const NAV = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "people", label: "People", icon: Users },
  { id: "codes", label: "Pilot codes", short: "Codes", icon: KeyRound },
  { id: "feedback", label: "Feedback", icon: MessageSquareText },
  { id: "audit", label: "Audit log", icon: ScrollText, rail: true },
  { id: "system", label: "System", icon: Activity, rail: true },
  { id: "more", label: "Account", icon: UserRound, rail: true },
];
const TITLE = { overview: "Overview", people: "People", person: "Person", codes: "Pilot codes", feedback: "Feedback", audit: "Audit log", system: "System", more: "More" };

function useMedia(q) {
  const get = () => typeof window !== "undefined" && window.matchMedia && window.matchMedia(q).matches;
  const [on, setOn] = useState(get);
  useEffect(() => {
    if (!window.matchMedia) return undefined;
    const m = window.matchMedia(q), f = () => setOn(m.matches);
    m.addEventListener ? m.addEventListener("change", f) : m.addListener(f);
    return () => { m.removeEventListener ? m.removeEventListener("change", f) : m.removeListener(f); };
  }, [q]);
  return on;
}

export default function AdminApp() {
  const [phase, setPhase] = useState("start");   // start · setup · offline · signin · notadmin · enroll · challenge · in
  const [email, setEmail] = useState("");
  const [factorId, setFactorId] = useState(null);
  const [busy, setBusy] = useState(false);
  const [route, setRoute] = useState(parse);
  const [say, toast] = useToast();
  const computer = useMedia("(min-width: 900px)");
  const depth = useRef(0);
  const scrolls = useRef(new Map());

  /* where the person signing in stands: the gate above, asked of the database itself */
  const decide = useCallback(async () => {
    setBusy(true);
    let session = null;
    try { session = (await admin.auth.getSession()).data.session; } catch (e) { session = null; }
    if (!session) {
      const db = await probeDatabase();
      setBusy(false);
      setPhase(db === "missing" ? "setup" : db === "unknown" ? "offline" : "signin");
      return;
    }
    setEmail((session.user && session.user.email) || "");
    const who = await call("admin_whoami");
    if (who.error) {
      setBusy(false);
      if (who.error.missing) { setPhase("setup"); return; }
      if (who.error.net) { setPhase("offline"); return; }
      /* a sign-in the server no longer takes: the door again */
      await admin.auth.signOut({ scope: "local" }).catch(() => {});
      setPhase("signin");
      return;
    }
    const w = who.data || {};
    if (w.email) setEmail(w.email);
    if (!w.listed) { setBusy(false); setPhase("notadmin"); return; }
    if (w.admin) { setBusy(false); setPhase("in"); return; }
    let verified = null;
    try { const f = await admin.auth.mfa.listFactors(); verified = ((f.data && f.data.totp) || [])[0] || null; } catch (e) { verified = null; }
    setBusy(false);
    if (verified) { setFactorId(verified.id); setPhase("challenge"); } else setPhase("enroll");
  }, []);

  useEffect(() => {
    decide();
    const { data } = admin.auth.onAuthStateChange((event) => { if (event === "SIGNED_OUT") { forget(); setPhase("signin"); } });
    const onHash = () => setRoute(parse());
    window.addEventListener("hashchange", onHash);
    return () => { data.subscription.unsubscribe(); window.removeEventListener("hashchange", onHash); };
  }, [decide]);

  /* each page keeps where it was scrolled to for a Back; a new page starts at the top */
  const key = `${route.name}/${route.id || ""}`;
  useEffect(() => {
    document.title = `${TITLE[route.name] || "Admin"} · Nosca Admin`;
    const y = scrolls.current.get(key) || 0;
    requestAnimationFrame(() => window.scrollTo(0, y));
    return () => { scrolls.current.set(key, window.scrollY); };
  }, [key]);

  const go = useCallback((to) => {
    const next = `#${to}`;
    if (window.location.hash === next) return;
    if (!String(to).startsWith("person/")) scrolls.current.delete(`${String(to).split("/")[0]}/${String(to).split("/")[1] || ""}`);
    depth.current += 1;
    window.location.hash = next;
  }, []);
  const back = () => { if (depth.current > 0) { depth.current -= 1; window.history.back(); } else go("people"); };
  const signOut = async () => {
    forget();
    try { const { error } = await admin.auth.signOut(); if (error) await admin.auth.signOut({ scope: "local" }); }
    catch (e) { await admin.auth.signOut({ scope: "local" }).catch(() => {}); }
    setPhase("signin");
    window.location.hash = "";
  };
  const onRefused = useCallback(() => { decide(); }, [decide]);

  if (phase === "start") return <Door tour="start"><Loading /></Door>;
  if (phase === "setup") return <SetupDoor onRetry={decide} busy={busy} />;
  if (phase === "offline") return <OfflineDoor onRetry={decide} busy={busy} />;
  if (phase === "signin") return <SignInDoor onSignedIn={() => decide()} />;
  if (phase === "notadmin") return <>{toast}<NotAdminDoor email={email} onRetry={decide} onSignOut={signOut} busy={busy} say={say} /></>;
  if (phase === "enroll") return <>{toast}<EnrollDoor email={email} onDone={() => { say("Authenticator on"); decide(); }} onSignOut={signOut} say={say} /></>;
  if (phase === "challenge") return <>{toast}<ChallengeDoor email={email} factorId={factorId} onDone={decide} onSignOut={signOut} say={say} /></>;

  const tab = route.name === "person" ? "people" : (route.name === "audit" || route.name === "system") && !computer ? "more" : route.name;
  const screen = (() => {
    const common = { go, onRefused, say };
    switch (route.name) {
      case "people": return <People key={route.id || "all"} filter={route.id} {...common} />;
      case "person": return <Person key={route.id} id={route.id} {...common} />;
      case "codes": return <Codes {...common} />;
      case "feedback": return <Feedback {...common} />;
      case "audit": return <Audit {...common} />;
      case "system": return <System {...common} />;
      case "more": return <More {...common} email={email} onSignOut={signOut} computer={computer} />;
      default: return <Overview {...common} />;
    }
  })();
  const pushed = route.name === "person" || (!computer && (route.name === "audit" || route.name === "system"));
  return (
    <div className="ad-shell" data-admin="in">
      <aside className="ad-rail" aria-label="The admin panel">
        <Stripes w={120} h={80} at="top" opacity={0.36} />
        <div className="ad-rail-brand">
          <Mark size={46} cast ground="dark" />
          <span className="ad-rail-word"><span className="ad-rail-name">NOSCA</span><span className="ad-badge-admin" style={{ alignSelf: "flex-start" }}>Admin</span></span>
        </div>
        <nav className="ad-rail-nav">
          {NAV.map((n) => (
            <button key={n.id} type="button" className="ad-rail-link" aria-current={tab === n.id ? "page" : undefined} onClick={() => go(n.id)} data-nav={n.id}>
              <n.icon size={19} strokeWidth={2.2} />{n.label}
            </button>
          ))}
        </nav>
        <div className="ad-rail-foot">
          <div className="ad-rail-who" title={email}>{email}</div>
          <button type="button" className="ad-rail-out" onClick={signOut} data-tour="rail-signout"><LogOut size={17} strokeWidth={2.2} />Sign out</button>
        </div>
      </aside>

      <header className="ad-bar">
        {pushed ? (
          <button type="button" className="ad-bar-back" onClick={route.name === "person" ? back : () => go("more")} aria-label="Back" data-tour="bar-back">
            <ChevronLeft size={24} strokeWidth={2.4} />{route.name === "person" ? "Back" : "More"}
          </button>
        ) : (
          <span className="ad-bar-brand">
            <Mark size={34} cast ground="dark" />
            <span className="ad-bar-word">Nosca</span>
            <span className="ad-badge-admin">Admin</span>
          </span>
        )}
        <span className="ad-bar-spacer" />
      </header>

      <main className="ad-main" data-route={route.name}>{screen}</main>

      <nav className="ad-tabs" aria-label="The admin panel">
        {NAV.filter((n) => !n.rail).concat([{ id: "more", label: "More", icon: MoreHorizontal }]).map((n) => (
          <button key={n.id} type="button" className="ad-tab" aria-current={tab === n.id ? "page" : undefined} onClick={() => go(n.id)} data-tab={n.id}>
            <n.icon size={22} strokeWidth={2.2} /><span>{n.short || n.label}</span>
          </button>
        ))}
      </nav>
      {toast}
    </div>
  );
}
