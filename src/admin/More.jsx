import React, { useEffect, useState } from "react";
import { LogOut, ScrollText, Activity, Smartphone, Download } from "lucide-react";
import { admin } from "./client";
import { canPromptInstall, onInstallPromptChange, promptInstall, isStandalone, platformOf } from "../lib/install";
import { PageHead, Row, Fact, Key } from "./ui";
import { nice } from "./format";

/* MORE, on a phone: the log and the system, which a phone's five tabs leave
   out, and the admin account itself — who is signed in, the authenticator,
   the Home Screen, and Sign out. On a computer the rail has them all, and this
   is its Account. */
export function AccountCard({ email, onSignOut, say }) {
  const [factor, setFactor] = useState(null);
  const [offer, setOffer] = useState(canPromptInstall());
  useEffect(() => {
    let gone = false;
    admin.auth.mfa.listFactors().then(({ data }) => { if (!gone) setFactor(((data && data.totp) || [])[0] || null); }).catch(() => {});
    const off = onInstallPromptChange(setOffer);
    return () => { gone = true; off(); };
  }, []);
  const where = platformOf();
  const installed = isStandalone();
  return (
    <>
      <section className="ad-list" data-tour="account" aria-label="The admin account">
        <Fact label="Signed in as" tour="account-email">{email || "…"}</Fact>
        <Fact label="Authenticator" tour="account-factor">{factor ? <span className="ad-state">On since {nice(factor.created_at)}</span> : "…"}</Fact>
      </section>
      <section className="ad-card" style={{ marginTop: 14 }} data-tour="account-install" aria-label="On the Home Screen">
        <p className="ad-card-title"><Smartphone size={16} strokeWidth={2.4} />On the Home Screen</p>
        {installed ? <p className="ad-note" style={{ margin: 0 }}>The panel is on this device's Home Screen. It opens as Nosca Admin, apart from the app.</p>
          : offer ? <Key small onClick={async () => { const r = await promptInstall(); say(r === "accepted" ? "Added" : "Not added"); }} data-tour="account-install-go"><Download size={16} strokeWidth={2.3} />Install Nosca Admin</Key>
          : where === "iphone" ? <p className="ad-note" style={{ margin: 0 }}>In Safari, tap Share, then Add to Home Screen. It opens as Nosca Admin, with its own gold icon, apart from the app.</p>
          : where === "android" ? <p className="ad-note" style={{ margin: 0 }}>In Chrome, tap the three dots, then Add to Home screen, then Install.</p>
          : <p className="ad-note" style={{ margin: 0 }}>In Chrome or Edge, the install button sits at the right of the address bar.</p>}
      </section>
      <div style={{ marginTop: 18 }}>
        <Key tone="quiet" block onClick={onSignOut} data-tour="account-signout"><LogOut size={18} strokeWidth={2.3} />Sign out</Key>
      </div>
      <p className="ad-note" style={{ textAlign: "center", marginTop: 14 }}>Signed out, the panel asks for the password and the code again.</p>
    </>
  );
}

export default function More({ go, email, onSignOut, say, computer }) {
  return (
    <div className="ad-page" data-screen="more">
      <PageHead title={computer ? "Account" : "More"} />
      {!computer ? (
        <div className="ad-list" style={{ marginBottom: 26 }} data-tour="more-links">
          <Row onClick={() => go("audit")} face={<span className="ad-log-icon act"><ScrollText size={18} strokeWidth={2.3} /></span>} name="Audit log" sub="Every action, with why" tour="more-audit" />
          <Row onClick={() => go("system")} face={<span className="ad-log-icon act"><Activity size={18} strokeWidth={2.3} /></span>} name="System" sub="Builds, jobs, notifications, email" tour="more-system" />
        </div>
      ) : null}
      <h2 className="ad-h2">The admin account</h2>
      <AccountCard email={email} onSignOut={onSignOut} say={say} />
    </div>
  );
}
