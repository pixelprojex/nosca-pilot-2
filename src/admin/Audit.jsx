import React, { useEffect, useState } from "react";
import { AlertTriangle, Ban, Undo2, Trash2, Download, KeyRound, DoorOpen, Eye, LogIn } from "lucide-react";
import { call } from "./client";
import { PageHead, Seg, Loading, Banner, Empty, Key, Facts } from "./ui";
import { when, plural, ACTIONS } from "./format";

/* THE AUDIT LOG (admin_audit): every action the panel took — a ban, an unban,
   a deletion, a copy of somebody's data, a code, the switch — with why; and,
   asked for, every look too. Newest first. Whose account it was is said by
   name while the account is there, and forgotten once it is deleted. */
const PAGE = 50;
const ICON = { "account.ban": Ban, "account.unban": Undo2, "account.delete": Trash2, "account.export": Download, "code.create": KeyRound, "code.revoke": KeyRound,
  "signup.open": DoorOpen, "signup.code": DoorOpen, "admin.open": LogIn };
const BAD = new Set(["account.ban", "account.delete"]);

function line(r) {
  const verb = ACTIONS[r.action] || r.action;
  const who = r.target ? (r.target_label ? r.target_label.split(" · ")[0] : "a deleted account") : "";
  const d = r.details || {};
  if (r.action === "code.create") return `${verb}: ${d.code || ""}${d.label ? ` for ${d.label}` : ""}`;
  if (r.action === "code.revoke") return `${verb}: ${d.code || ""}`;
  if (r.action === "people.search") return d.query ? `Searched people for “${d.query}”` : d.state ? `Looked through people: ${d.state === "banned" ? "banned" : "not confirmed"}` : d.kind ? `Looked through people: ${d.kind}s` : verb;
  return who ? `${verb} ${who}` : verb;
}

export default function Audit({ go, onRefused }) {
  const [looks, setLooks] = useState(false);
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async (offset = 0) => {
    setBusy(true); setErr("");
    const r = await call("admin_audit_log", { p_limit: PAGE, p_offset: offset, p_looks: looks });
    setBusy(false);
    if (r.error) { if (r.error.refused) onRefused(); setErr(r.error.message); setRows((x) => x || []); return; }
    setTotal(r.data.total || 0);
    setRows((xs) => (offset ? [...(xs || []), ...(r.data.rows || [])] : (r.data.rows || [])));
  };
  useEffect(() => { setRows(null); load(0); }, [looks]);
  return (
    <div className="ad-page" data-screen="audit">
      <PageHead title="Audit log" meta={rows ? plural(total, looks ? "entry" : "action", looks ? "entries" : "actions") : ""} />
      <Seg label="Show" tour="audit-show" value={looks ? "all" : "actions"} onChange={(v) => setLooks(v === "all")} options={[{ id: "actions", label: "Actions" }, { id: "all", label: "Everything" }]} />
      <p className="ad-note" style={{ margin: "10px 2px 14px" }}>{looks ? "Every action, and every time an account or a list was looked at." : "What the panel changed, and why."}</p>
      {err ? <Banner icon={AlertTriangle} bad>{err}</Banner> : null}
      {rows == null ? <Loading /> : rows.length === 0 ? <Empty title="Nothing yet" tour="audit-empty">{looks ? "" : "Bans, deletions, copies of data and codes are written here."}</Empty> : (
        <div className="ad-list" data-tour="audit-list">
          {rows.map((r) => {
            const Icon = ICON[r.action] || Eye;
            const clickable = r.target && r.target_label && r.action !== "account.delete";
            const body = (
              <>
                <span className={`ad-log-icon${BAD.has(r.action) ? " bad" : r.action.startsWith("account.") || r.action.startsWith("code.") || r.action.startsWith("signup.") ? " act" : ""}`}><Icon size={18} strokeWidth={2.3} /></span>
                <span className="ad-row-body">
                  <span className="ad-row-name">{line(r)}</span>
                  <Facts items={[when(r.at), r.actor_email]} />
                  {r.reason ? <span className="ad-log-reason">“{r.reason}”</span> : null}
                </span>
              </>
            );
            return clickable
              ? <button type="button" className="ad-row" key={r.id} style={{ alignItems: "flex-start" }} onClick={() => go(`person/${r.target}`)} data-audit={r.action}>{body}</button>
              : <div className="ad-row" key={r.id} style={{ alignItems: "flex-start" }} data-audit={r.action}>{body}</div>;
          })}
        </div>
      )}
      {rows && rows.length < total ? (
        <div style={{ marginTop: 14, textAlign: "center" }}><Key tone="quiet" onClick={() => load(rows.length)} disabled={busy} data-tour="audit-more">Show more</Key></div>
      ) : null}
    </div>
  );
}
