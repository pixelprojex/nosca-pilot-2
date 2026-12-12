import React, { useEffect, useState } from "react";
import { Copy, Smartphone, LogOut, ShieldCheck, Database, AlertTriangle } from "lucide-react";
import { Mark } from "../lib/brandmark";
import { copyText } from "../lib/share";
import { admin, words } from "./client";
import { Key, Stripes, CodeInput, Banner } from "./ui";

/* THE DOORS. Everything before the panel itself, on the deep ground with the
   card's gold pinstripes in two opposing corners and the cast mark over NOSCA
   and its rule — the business card's front — so the panel is known from the
   first frame. Each door is one card with one thing to do. */
export function Door({ children, foot, tour }) {
  return (
    <div className="ad-door" data-door={tour}>
      <Stripes w={150} h={100} at="top" opacity={0.42} />
      <Stripes w={150} h={100} at="bottom" opacity={0.42} />
      <div className="ad-door-in">
        <div className="ad-door-mark">
          <Mark size={70} cast ground="dark" />
          <span className="ad-door-word">NOSCA</span>
          <span className="ad-door-rule" aria-hidden="true" />
          <span className="ad-badge-admin">Admin</span>
        </div>
        <div className="ad-door-card">{children}</div>
        {foot ? <p className="ad-door-foot">{foot}</p> : null}
      </div>
    </div>
  );
}

/* THE CODE TO SCAN, as a picture whatever its SVG holds: auth-js hands it over as
   `data:image/svg+xml;utf-8,<svg …>` with nothing escaped, and a "#" in a colour ends a
   data address there, so the picture came up broken. The SVG is read back out and
   written as a data address properly. */
const qrSrc = (q) => {
  const s = String(q || "");
  let svg = s.startsWith("data:image/svg+xml") ? s.slice(s.indexOf(",") + 1) : s.trim().startsWith("<") ? s : null;
  if (svg == null) return s || null;
  if (!/^\s*</.test(svg)) { try { svg = decodeURIComponent(svg); } catch (e) { /* as it came */ } }
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
};

const SQL_ADMIN = (email) => `insert into public.admin_accounts (user_id)
select id from auth.users where lower(email) = lower('${String(email || "").replace(/'/g, "''")}')
returning user_id;`;
const SQL_LOST = (email) => `delete from auth.mfa_factors
where user_id = (select id from auth.users where lower(email) = lower('${String(email || "").replace(/'/g, "''")}'));`;

function CopyBlock({ text, tour, say }) {
  const [done, setDone] = useState(false);
  return (
    <>
      <pre className="ad-sql" data-tour={tour}>{text}</pre>
      <Key tone="quiet" small onClick={async () => { const ok = await copyText(text); setDone(ok); if (say) say(ok ? "Copied" : "Couldn't copy"); }}>
        <Copy size={16} strokeWidth={2.3} />{done ? "Copied" : "Copy"}
      </Key>
    </>
  );
}

/* the database has no admin part yet: nosca.sql has not been re-run since the panel was added */
export function SetupDoor({ onRetry, busy }) {
  return (
    <Door tour="setup" foot="Running nosca.sql again never deletes anything; a second run changes nothing.">
      <h1 className="ad-door-title">One step in Supabase first</h1>
      <p className="ad-door-lead">The admin panel's part of the database isn't there yet. Run nosca.sql once and this page opens.</p>
      <ol className="ad-steps">
        <li><strong>Open the SQL editor</strong><p>Supabase › your project › SQL Editor › New query.</p></li>
        <li><strong>Run nosca.sql</strong><p>Paste the whole of supabase/nosca.sql from the repository and press Run. The last row says "admin_panel: ready".</p></li>
        <li><strong>Come back here</strong><p>Then tap Check again.</p></li>
      </ol>
      <Key block onClick={onRetry} disabled={busy} data-tour="setup-retry"><Database size={18} strokeWidth={2.3} />{busy ? "Checking…" : "Check again"}</Key>
    </Door>
  );
}

export function OfflineDoor({ onRetry, busy }) {
  return (
    <Door tour="offline">
      <h1 className="ad-door-title">No connection</h1>
      <p className="ad-door-lead">The admin panel needs the network for everything it shows. Check the connection and try again.</p>
      <Key block onClick={onRetry} disabled={busy} data-tour="offline-retry">{busy ? "Trying…" : "Try again"}</Key>
    </Door>
  );
}

export function SignInDoor({ onSignedIn }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const go = async (e) => {
    if (e) e.preventDefault();
    if (busy) return;
    if (!email.trim() || !password) { setErr("Enter the admin account's email and password."); return; }
    setBusy(true); setErr("");
    try {
      const { data, error } = await admin.auth.signInWithPassword({ email: email.trim(), password });
      if (error) {
        const m = String(error.message || "");
        setErr(/invalid login|invalid credentials/i.test(m) ? "That email and password don't match." : /banned/i.test(m) ? "That account can't sign in." : words(error));
        setBusy(false); return;
      }
      setBusy(false);
      onSignedIn(data.session);
    } catch (x) { setErr(words(x)); setBusy(false); }
  };
  return (
    <Door tour="signin" foot="Every look and every action in the panel is written to its audit log.">
      <h1 className="ad-door-title">Sign in</h1>
      <p className="ad-door-lead">The admin account only. Your own Nosca account signs in to the app.</p>
      <form onSubmit={go} noValidate>
        <label className="ad-field-label" htmlFor="ad-email">Email</label>
        <input id="ad-email" className={`ad-input${err && !email.trim() ? " bad" : ""}`} type="email" autoComplete="username" inputMode="email" autoCapitalize="off" autoCorrect="off"
               value={email} onChange={(e) => setEmail(e.target.value)} data-tour="signin-email" />
        <label className="ad-field-label" htmlFor="ad-password" style={{ marginTop: 16 }}>Password</label>
        <input id="ad-password" className="ad-input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} data-tour="signin-password" />
        {err ? <p className="ad-error" role="alert" data-tour="signin-error">{err}</p> : null}
        <div style={{ marginTop: 20 }}><Key block type="submit" disabled={busy} data-tour="signin-go">{busy ? "Signing in…" : "Continue"}</Key></div>
      </form>
    </Door>
  );
}

export function NotAdminDoor({ email, onRetry, onSignOut, busy, say }) {
  return (
    <Door tour="notadmin">
      <h1 className="ad-door-title">Not an admin account</h1>
      <p className="ad-door-lead"><strong style={{ color: "var(--ink)" }}>{email}</strong> signed in, but it isn't named as the admin account. If it should be, run this line in Supabase's SQL editor, then check again.</p>
      <CopyBlock text={SQL_ADMIN(email)} tour="notadmin-sql" say={say} />
      <div className="ad-keys" style={{ marginTop: 18 }}>
        <Key onClick={onRetry} disabled={busy} data-tour="notadmin-retry">{busy ? "Checking…" : "Check again"}</Key>
        <Key tone="quiet" onClick={onSignOut} data-tour="notadmin-out"><LogOut size={17} strokeWidth={2.3} />Use another account</Key>
      </div>
    </Door>
  );
}

/* ADD THE AUTHENTICATOR, ONCE: the account's first sign-in to the panel */
export function EnrollDoor({ email, onDone, onSignOut, say }) {
  const [factor, setFactor] = useState(null);   // { id, qr, secret, uri }
  const [err, setErr] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [bad, setBad] = useState(false);
  const phone = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;

  useEffect(() => {
    let gone = false;
    (async () => {
      try {
        /* an earlier attempt that was never finished is cleared first, so its name is free */
        const listed = await admin.auth.mfa.listFactors();
        const stale = ((listed.data && listed.data.all) || []).filter((f) => f.factor_type === "totp" && f.status !== "verified");
        for (const f of stale) { await admin.auth.mfa.unenroll({ factorId: f.id }); }
        const { data, error } = await admin.auth.mfa.enroll({ factorType: "totp", friendlyName: "Nosca Admin", issuer: "Nosca Admin" });
        if (gone) return;
        if (error) { setErr(words(error, "Couldn't start. Try again.")); return; }
        setFactor({ id: data.id, qr: qrSrc(data.totp.qr_code), secret: data.totp.secret, uri: data.totp.uri });
      } catch (e) { if (!gone) setErr(words(e, "Couldn't start. Try again.")); }
    })();
    return () => { gone = true; };
  }, []);

  const verify = async (c = code) => {
    if (!factor || busy || c.length !== 6) return;
    setBusy(true); setErr(""); setBad(false);
    const { error } = await admin.auth.mfa.challengeAndVerify({ factorId: factor.id, code: c });
    setBusy(false);
    if (error) {
      setBad(true); setCode("");
      setErr(/invalid|incorrect|code/i.test(error.message || "") ? "That code isn't right. A code lasts 30 seconds: type the one showing now." : words(error));
      return;
    }
    onDone();
  };
  const grouped = factor ? factor.secret.replace(/(.{4})/g, "$1 ").trim() : "";

  return (
    <Door tour="enroll" foot={<button type="button" className="ad-link" style={{ color: "var(--ivory-dim)" }} onClick={onSignOut}>Not {email}? Use another account</button>}>
      <h1 className="ad-door-title">Add your authenticator</h1>
      <p className="ad-door-lead">Every sign-in asks for a code from an app on your phone as well as the password. This takes a minute, once.</p>
      <ol className="ad-steps">
        <li>
          <strong>Get an authenticator app</strong>
          <p>Google Authenticator or Microsoft Authenticator, free from the App Store or Google Play. An iPhone's own Passwords app works too.</p>
        </li>
        <li>
          <strong>Add Nosca Admin to it</strong>
          {!factor && !err ? <p>Making your code…</p> : null}
          {factor ? (
            <div data-tour="enroll-factor">
              {phone ? (
                <>
                  <p style={{ marginBottom: 10 }}>On this phone, one tap hands it to the authenticator.</p>
                  <a className="ad-key primary small" href={factor.uri} data-tour="enroll-link" style={{ textDecoration: "none" }}><Smartphone size={17} strokeWidth={2.3} />Add to the authenticator</a>
                  <p style={{ margin: "14px 0 6px" }}>Or scan this with the authenticator on another phone:</p>
                  <img className="ad-qr" src={factor.qr} alt="The code to scan" data-tour="enroll-qr" />
                </>
              ) : (
                <>
                  <p>Open the authenticator, tap +, and scan this:</p>
                  <img className="ad-qr" src={factor.qr} alt="The code to scan" data-tour="enroll-qr" />
                </>
              )}
              <p style={{ margin: "6px 0 6px" }}>Or type this key into it:</p>
              <div className="ad-secret">
                <span style={{ flex: 1 }} data-tour="enroll-secret" data-secret={factor.secret}>{grouped}</span>
                <Key tone="quiet" small onClick={async () => { const ok = await copyText(factor.secret); say(ok ? "Key copied" : "Couldn't copy"); }} aria-label="Copy the key"><Copy size={16} strokeWidth={2.3} /></Key>
              </div>
            </div>
          ) : null}
        </li>
        <li>
          <strong>Type the six digits it shows</strong>
          <div style={{ marginTop: 10 }}>
            <CodeInput value={code} onChange={(v) => { setCode(v); setBad(false); setErr(""); }} onDone={verify} bad={bad} disabled={!factor || busy} autoFocus={false} />
          </div>
        </li>
      </ol>
      {err ? <p className="ad-error" role="alert" data-tour="enroll-error">{err}</p> : null}
      <div style={{ marginTop: 14 }}><Key block onClick={() => verify()} disabled={!factor || busy || code.length !== 6} data-tour="enroll-go"><ShieldCheck size={18} strokeWidth={2.3} />{busy ? "Checking…" : "Turn it on"}</Key></div>
    </Door>
  );
}

/* EVERY SIGN-IN AFTER: the six digits */
export function ChallengeDoor({ email, factorId, onDone, onSignOut, say }) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [bad, setBad] = useState(false);
  const [lost, setLost] = useState(false);
  const verify = async (c = code) => {
    if (busy || c.length !== 6) return;
    setBusy(true); setErr(""); setBad(false);
    const { error } = await admin.auth.mfa.challengeAndVerify({ factorId, code: c });
    setBusy(false);
    if (error) {
      setBad(true); setCode("");
      setErr(/invalid|incorrect|code/i.test(error.message || "") ? "That code isn't right. A code lasts 30 seconds: type the one showing now." : words(error));
      return;
    }
    onDone();
  };
  return (
    <Door tour="challenge" foot={<button type="button" className="ad-link" style={{ color: "var(--ivory-dim)" }} onClick={onSignOut}>Not {email}? Use another account</button>}>
      <h1 className="ad-door-title">Enter your code</h1>
      <p className="ad-door-lead">The six digits your authenticator shows for Nosca Admin.</p>
      <CodeInput value={code} onChange={(v) => { setCode(v); setBad(false); setErr(""); }} onDone={verify} bad={bad} disabled={busy} />
      {err ? <p className="ad-error" role="alert" data-tour="challenge-error">{err}</p> : null}
      <div style={{ marginTop: 18 }}><Key block onClick={() => verify()} disabled={busy || code.length !== 6} data-tour="challenge-go">{busy ? "Checking…" : "Sign in"}</Key></div>
      <div style={{ marginTop: 10, textAlign: "center" }}>
        <button type="button" className="ad-link" onClick={() => setLost(!lost)} aria-expanded={lost} data-tour="challenge-lost">Lost the phone with the authenticator?</button>
      </div>
      {lost ? (
        <div style={{ marginTop: 6 }}>
          <Banner icon={AlertTriangle}>Only Supabase can take the old authenticator away. Run this in its SQL editor, then sign in here again to add a new one.</Banner>
          <CopyBlock text={SQL_LOST(email)} tour="challenge-lost-sql" say={say} />
        </div>
      ) : null}
    </Door>
  );
}
