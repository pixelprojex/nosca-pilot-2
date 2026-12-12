import React, { useState } from "react";
import { Copy, Share2, Plus, AlertTriangle, KeyRound } from "lucide-react";
import { accessLink, shareOrCopy, copyText } from "../lib/share";
import { call } from "./client";
import { useAdmin } from "./useAdmin";
import { PageHead, Key, Seg, Sheet, Loading, Banner, Empty, SearchBox, Stripes, Facts } from "./ui";
import { nice, sportOf, plural } from "./format";

/* PILOT CODES AND THE SWITCH — the founder's own Settings › Pilot codes, here
   too, on the same helpers (nosca.sql section 5b): a code for one coach, once;
   its link opens sign-up as a coach with the code in its boxes; an unused one
   can be revoked; and the switch opens coach sign-up to everybody. The app's
   own screen keeps working for his own account as it always has. */
const LASTS = [{ id: "always", days: null, label: "For good" }, { id: "week", days: 7, label: "7 days" }, { id: "month", days: 30, label: "30 days" }];
const ORDER = { unused: 0, used: 1, revoked: 2, expired: 2 };
const findsIn = (parts, needle) => { const n = needle.toLowerCase(); return parts.filter(Boolean).some((x) => String(x).toLowerCase().includes(n)); };

export default function Codes({ go, onRefused, say }) {
  const { data, error, reload } = useAdmin("admin_access_codes", {}, { onRefused });
  const [label, setLabel] = useState("");
  const [lasts, setLasts] = useState("always");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [made, setMade] = useState(null);
  const [revoking, setRevoking] = useState(null);
  const [opening, setOpening] = useState(false);
  const [q, setQ] = useState("");

  const run = async (fn, args, after) => {
    if (busy) return null;
    setBusy(true); setErr("");
    const r = await call(fn, args);
    setBusy(false);
    if (r.error) { if (r.error.refused) onRefused(); setErr(r.error.message); return null; }
    await after(r.data);
    return r;
  };
  const create = () => run("admin_issue_access_code", { p_label: label.trim() || null, p_days: (LASTS.find((x) => x.id === lasts) || {}).days || null }, async (d) => {
    setMade({ code: d.code, label: d.label || "", expiresAt: d.expires_at || null }); setLabel(""); setLasts("always"); say("Code made"); await reload();
  });
  const copy = async (code) => { const ok = await copyText(accessLink(code)); say(ok ? "Link copied" : "Couldn't copy"); };
  const share = async (code) => {
    const r = await shareOrCopy({ title: "Nosca · access code", text: `Welcome to the Nosca pilot. Your access code is ${code}.`, url: accessLink(code) });
    if (r === "shared") say("Shared"); else if (r === "copied") say("Link copied"); else if (r === "failed") say("Couldn't share. Copy the link instead.");
  };

  if (!data) return (
    <div className="ad-page"><PageHead title="Pilot codes" />{error ? <Banner icon={AlertTriangle} bad>{error.message}</Banner> : <Loading />}</div>
  );
  const all = (data.codes || []).slice().sort((a, b) => (ORDER[a.state] - ORDER[b.state]) || String(b.created_at).localeCompare(String(a.created_at)));
  const shown = q.trim() ? all.filter((c) => findsIn([c.label, c.code, c.used_name, c.used_sport && sportOf(c.used_sport), c.used_club], q.trim())) : all;
  const n = (s) => all.filter((c) => c.state === s).length;
  const standing = (c) => (c.state === "used" ? (c.used_name ? [`Used by ${c.used_name}`, nice(c.used_at)] : ["Used", "account deleted", nice(c.used_at)])
    : c.state === "revoked" ? ["Revoked", nice(c.revoked_at)] : c.state === "expired" ? ["Expired", nice(c.expires_at)]
    : ["Unused", c.expires_at ? `until ${nice(c.expires_at)}` : "lasts for good"]);
  const open = !!data.open;

  return (
    <div className="ad-page" data-screen="codes">
      <PageHead title="Pilot codes" meta={`${plural(n("unused"), "unused code")} · ${n("used")} used`} />

      <section className="ad-card" data-tour="codes-switch" aria-label="Coach sign-up">
        <p className="ad-card-title">Coach sign-up</p>
        <Seg label="Coach sign-up" tour="codes-switch-seg" value={open ? "open" : "code"} onChange={(v) => { if (v === "open" && !open) setOpening(true); else if (v === "code" && open) run("admin_set_coach_signup", { p_open: false }, async () => { say("By code again"); await reload(); }); }}
             options={[{ id: "code", label: "By code" }, { id: "open", label: "Open to all" }]} />
        <p className="ad-note" style={{ marginTop: 10 }}>{open ? "Any coach can create an account, with no code." : "A coach needs a code from here to create an account. Players, parents and juniors never do."}</p>
      </section>

      <section className="ad-card" style={{ marginTop: 14 }} data-tour="codes-new" aria-label="A new code">
        <p className="ad-card-title"><Plus size={16} strokeWidth={2.4} />A new code</p>
        <label className="ad-field-label" htmlFor="ad-code-for" style={{ marginTop: 10 }}>For</label>
        <input id="ad-code-for" className="ad-input" value={label} onChange={(e) => setLabel(e.target.value.slice(0, 120))} placeholder="Name · sport · club" data-tour="codes-for" />
        <p className="ad-field-label" style={{ marginTop: 16 }}>Lasts</p>
        <Seg label="Lasts" tour="codes-lasts" value={lasts} onChange={setLasts} options={LASTS.map((x) => ({ id: x.id, label: x.label }))} />
        <div style={{ marginTop: 18 }}><Key block onClick={create} disabled={busy} data-tour="codes-create"><KeyRound size={18} strokeWidth={2.3} />{busy ? "Making…" : "Create code"}</Key></div>
        {err ? <p className="ad-error" role="alert" data-tour="codes-error">{err}</p> : null}
      </section>

      {made ? (
        <section className="ad-made" style={{ marginTop: 14 }} data-tour="codes-made" aria-label="The code just made">
          <Stripes w={96} h={64} at="top" opacity={0.5} />
          <Stripes w={96} h={64} at="bottom" opacity={0.5} />
          <div className="ad-made-code" data-code={made.code}>{made.code}</div>
          <div className="ad-made-rule" aria-hidden="true" />
          <div className="ad-made-label">{made.label || "For whoever you send it to"}{made.expiresAt ? ` · until ${nice(made.expiresAt)}` : ""}</div>
          <div className="ad-keys">
            <Key tone="quiet" small onClick={() => copy(made.code)} data-tour="codes-copy"><Copy size={16} strokeWidth={2.3} />Copy link</Key>
            <Key tone="gold" small onClick={() => share(made.code)} data-tour="codes-share"><Share2 size={16} strokeWidth={2.3} />Share</Key>
          </div>
        </section>
      ) : null}

      <section className="ad-section" aria-label="Every code">
        <h2 className="ad-h2">Every code</h2>
        {all.length > 8 ? <div style={{ marginBottom: 12 }}><SearchBox value={q} onChange={setQ} placeholder="Search codes" tour="codes-search" /></div> : null}
        {all.length === 0 ? <Empty title="No codes yet" tour="codes-empty">Make the first one above.</Empty> : shown.length === 0 ? <Empty title={`Nothing called “${q}”`} /> : (
          <div className="ad-list" data-tour="codes-list">
            {shown.map((c) => (
              <div className="ad-rowwrap" key={c.code} data-code-row={c.code} data-state={c.state}>
                <div className="ad-row" style={{ alignItems: "flex-start" }}>
                  <span className="ad-row-body">
                    <span className="ad-row-name" style={{ color: c.state === "unused" ? "var(--ink)" : "var(--sub)" }}>{c.label || c.code}</span>
                    <Facts items={[c.label ? <span className="tnum" style={{ fontWeight: 600, color: "var(--ink)", letterSpacing: "0.06em" }}>{c.code}</span> : null, ...standing(c)]} />
                    {c.state === "used" && c.used_by ? <button type="button" className="ad-link" onClick={() => go(`person/${c.used_by}`)} style={{ minHeight: 36 }}>Their account</button> : null}
                    {c.state === "unused" ? (
                      <span className="ad-keys" style={{ marginTop: 10 }}>
                        <Key tone="quiet" small onClick={() => copy(c.code)}><Copy size={15} strokeWidth={2.3} />Copy link</Key>
                        <Key tone="quiet" small onClick={() => share(c.code)}><Share2 size={15} strokeWidth={2.3} />Share</Key>
                        <Key tone="danger-quiet" small onClick={() => setRevoking(c)} data-tour="codes-revoke">Revoke</Key>
                      </span>
                    ) : null}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {revoking ? (
        <Sheet title={`Revoke ${revoking.code}?`} lead="Nobody has used it. Revoked, it lets nobody in; no coach's account is touched." onClose={() => !busy && setRevoking(null)} tour="sheet-revoke">
          <div className="ad-keys"><Key tone="quiet" onClick={() => setRevoking(null)}>Keep it</Key>
            <Key tone="danger" disabled={busy} onClick={() => run("admin_revoke_access_code", { p_code: revoking.code }, async () => { if (made && made.code === revoking.code) setMade(null); setRevoking(null); say("Revoked"); await reload(); })} data-tour="sheet-go">{busy ? "Revoking…" : "Revoke"}</Key></div>
        </Sheet>
      ) : null}
      {opening ? (
        <Sheet title="Open coach sign-up to all?" lead="Any coach can then create an account with no code. You can put it back behind a code at any time." onClose={() => !busy && setOpening(false)} tour="sheet-open">
          <div className="ad-keys"><Key tone="quiet" onClick={() => setOpening(false)}>Keep it by code</Key>
            <Key disabled={busy} onClick={() => run("admin_set_coach_signup", { p_open: true }, async () => { setOpening(false); say("Open to all coaches"); await reload(); })} data-tour="sheet-go">{busy ? "Opening…" : "Open sign-up"}</Key></div>
        </Sheet>
      ) : null}
    </div>
  );
}
