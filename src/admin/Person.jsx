import React, { useState } from "react";
import { AlertTriangle, Download, Ban, Undo2, Trash2, Lock, Copy } from "lucide-react";
import { copyText } from "../lib/share";
import { call } from "./client";
import { useAdmin } from "./useAdmin";
import { Face, Row, Fact, Loading, Banner, Key, Sheet } from "./ui";
import { num, nice, when, KIND, sportOf, firstName, ACTIONS } from "./format";

/* ONE PERSON: who they are, how they stand, whom they are linked to and how
   much they have done — counts and days, never the words of a message, a
   lesson's note, a tip or a review (admin_person). Then the three things the
   admin may do to an account, each asking why before it happens. */
const fileName = (name) => {
  const first = firstName(name).toLowerCase().normalize("NFD").replace(/[^a-z0-9]+/g, "") || "account";
  const d = new Date(), pad = (n) => String(n).padStart(2, "0");
  return `nosca-data-${first}-${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}.json`;
};
/* the file, to the phone's share sheet where there is one (Save to Files), else a download */
async function handOver(text, name) {
  const blob = new Blob([text], { type: "application/json" });
  const touch = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(pointer: coarse)").matches;
  try {
    const file = new File([blob], name, { type: "application/json" });
    if (touch && navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file], title: name }); return "shared"; }
  } catch (e) { if (e && e.name === "AbortError") return "cancelled"; }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = name; a.rel = "noopener"; a.setAttribute("data-download", name);
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
  return "saved";
}

function Reason({ value, onChange, placeholder }) {
  return (
    <>
      <label className="ad-field-label" htmlFor="ad-reason">Why</label>
      <textarea id="ad-reason" className="ad-textarea" value={value} onChange={(e) => onChange(e.target.value.slice(0, 500))} placeholder={placeholder} data-tour="reason" />
      <p className="ad-note" style={{ margin: "6px 2px 16px" }}>Kept in the audit log, with the time and the admin account's address.</p>
    </>
  );
}

export default function Person({ id, go, onRefused, say }) {
  const { data: p, error, reload } = useAdmin("admin_person", { p_user: id }, { onRefused });
  const [sheet, setSheet] = useState(null);
  const [why, setWhy] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [allPlayers, setAllPlayers] = useState(false);

  if (!p) return <div className="ad-page">{error ? <Banner icon={AlertTriangle} bad tour="person-error">{error.message}</Banner> : <Loading />}</div>;
  const c = p.counts || {}, first = firstName(p.name) || p.name;
  const open = (kind) => { setSheet(kind); setWhy(""); setErr(""); };
  const shut = () => { if (!busy) setSheet(null); };
  const act = async (fn, done) => {
    if (busy || !why.trim()) return;
    setBusy(true); setErr("");
    const r = await call(fn, { p_user: id, p_reason: why.trim() });
    setBusy(false);
    if (r.error) { if (r.error.refused) onRefused(); setErr(r.error.message); return; }
    setSheet(null);
    await done(r.data);
  };
  const exportNow = () => act("admin_export_account", async (data) => {
    const { exported_at: at, email, ...rest } = data || {};
    const text = JSON.stringify({ about: "Everything Nosca holds about you", exported_at: at || new Date().toISOString(), email: email || p.email || null, ...rest }, null, 2);
    const how = await handOver(text, fileName(p.name));
    say(how === "shared" ? "Shared" : how === "cancelled" ? "Not shared" : "Downloaded");
    reload();
  });

  const coach = p.kind === "coach";
  const cells = (coach
    ? [["Players", (p.players || []).length], ["Lessons logged", c.lessons_taught], ["Bookings", c.bookings], ["Messages sent", c.messages_sent],
       ["Drills set", c.drills_set], ["Tips given", c.tips_given], ["Reviews", c.reviews, c.rating ? `${c.rating} of 5` : null], ["Files", c.files]]
    : [["Lessons", c.lessons_taken], ["Clips sent", c.clips_sent], ["Practices", c.practices], ["Bookings", c.bookings, c.bookings_ahead ? `${num(c.bookings_ahead)} ahead` : null],
       ["Messages sent", c.messages_sent], ["Drills done", c.drills_done, c.drills ? `of ${num(c.drills)}` : null], ["Tips", c.tips], ["Reviews written", c.reviews_written]])
    .concat([["Devices for notifications", c.devices]]).concat(c.imports ? [["Chats imported", c.imports]] : []);
  const players = p.players || [];
  const shown = allPlayers ? players : players.slice(0, 8);
  const banned = !!p.banned_until;

  return (
    <div className="ad-page" data-screen="person" data-person={p.id}>
      <section className="ad-card" data-tour="person-card">
        <div className="ad-person-top">
          <Face name={p.name} path={p.avatar_path} size={76} />
          <div style={{ minWidth: 0 }}>
            <h1 className="ad-person-name" data-tour="person-name">{p.name}</h1>
            {p.email ? (
              <button type="button" className="ad-person-mail" onClick={async () => { const ok = await copyText(p.email); say(ok ? "Email copied" : "Couldn't copy"); }} data-tour="person-email">
                <span>{String(p.email).split("@")[0]}@<wbr />{String(p.email).split("@").slice(1).join("@")}</span><Copy size={14} strokeWidth={2.3} aria-label="Copy" style={{ flex: "none" }} />
              </button>
            ) : null}
          </div>
        </div>
        <div className="ad-chips" style={{ marginTop: 14 }}>
          <span className="ad-chip kind" data-tour="person-kind">{KIND[p.kind] || "Player"} · {sportOf(p.sport)}</span>
          {banned ? <span className="ad-chip banned" data-tour="person-banned">Banned</span> : null}
          {!p.confirmed_at ? <span className="ad-chip unconfirmed">Email not confirmed</span> : null}
          {p.pilot_owner ? <span className="ad-chip gold">Issues pilot codes in the app</span> : null}
        </div>
      </section>

      <div className="ad-person-grid" style={{ marginTop: 14 }}>
        <section className="ad-list" data-tour="person-facts" aria-label="Their account">
          <Fact label="Signed up" tour="joined">{nice(p.created_at)}</Fact>
          <Fact label="Email confirmed" tour="confirmed">{p.confirmed_at ? nice(p.confirmed_at) : "Not yet"}</Fact>
          <Fact label="Last signed in" tour="signed-in">{p.signed_in_at ? when(p.signed_in_at) : "Never"}</Fact>
          <Fact label="Last here" tour="seen">{p.seen_at ? when(p.seen_at) : "Not yet"}</Fact>
          {banned ? <Fact label="Banned until" tour="banned-until">{nice(p.banned_until)}</Fact> : null}
          {p.age != null ? <Fact label="Age" tour="age">{p.kind === "junior" ? `${p.age} · under 18` : num(p.age)}</Fact> : null}
          {p.club ? <Fact label="Club" tour="club">{p.club}</Fact> : null}
          {p.phone ? <Fact label="Phone" tour="phone">{p.phone}</Fact> : null}
          {coach ? <Fact label="Signed up with" tour="code">{p.access_code ? `${p.access_code.code}${p.access_code.label ? " · " + p.access_code.label : ""}` : "No code — sign-up was open"}</Fact> : null}
          {coach && (p.extra_sports || []).length ? <Fact label="Also coaches" tour="extra">{p.extra_sports.map(sportOf).join(", ")}</Fact> : null}
          {p.last && (p.last.lesson || p.last.message) ? <Fact label="Last lesson" tour="last-lesson">{p.last.lesson ? nice(p.last.lesson) : "None"}</Fact> : null}
          {p.last && p.last.message ? <Fact label="Last message sent" tour="last-message">{when(p.last.message)}</Fact> : null}
        </section>

        <section className="ad-card tight" data-tour="person-counts" aria-label="What they have done">
          <div className="ad-counts">
            {cells.map(([label, n, extra]) => (
              <div className="ad-count" key={label} data-count={label}>
                <div className="n">{num(n)}</div>
                <div className="l">{label}{extra ? <span style={{ display: "block" }}>{extra}</span> : null}</div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <p className="ad-privacy" data-tour="person-privacy"><Lock size={15} strokeWidth={2.4} />The words of messages, lesson notes, tips and reviews are never shown here: only how many, and when.</p>

      {(p.coaches || []).length ? (
        <section className="ad-section" aria-label="Their coaches">
          <h2 className="ad-h2">{(p.coaches || []).length === 1 ? "Their coach" : "Their coaches"}</h2>
          <div className="ad-list" data-tour="person-coaches">
            {p.coaches.map((x) => <Row key={x.id} onClick={() => go(`person/${x.id}`)} face={<Face name={x.name} size={40} />} name={x.name} sub={`${sportOf(x.sport)}${x.first && p.coaches.length > 1 ? " · first coach" : ""}`} />)}
          </div>
        </section>
      ) : null}

      {players.length ? (
        <section className="ad-section" aria-label="Their players">
          <h2 className="ad-h2">Their players</h2>
          <div className="ad-list" data-tour="person-players">
            {shown.map((x) => <Row key={x.id} onClick={() => go(`person/${x.id}`)} face={<Face name={x.name} size={40} />} name={x.name} sub={KIND[x.kind]} />)}
          </div>
          {players.length > shown.length ? <button type="button" className="ad-link" onClick={() => setAllPlayers(true)}>Show all {num(players.length)}</button> : null}
          {p.former_players ? <p className="ad-note">{num(p.former_players)} more coached by them before.</p> : null}
        </section>
      ) : null}

      {p.family ? (
        <section className="ad-section" aria-label="Their family">
          <h2 className="ad-h2">{p.family.name || "Their family"}</h2>
          {(p.family.members || []).length ? (
            <div className="ad-list" data-tour="person-family">
              {p.family.members.map((x) => <Row key={x.id} onClick={() => go(`person/${x.id}`)} face={<Face name={x.name} size={40} />} name={x.name} sub={KIND[x.kind]} />)}
            </div>
          ) : <p className="ad-note">Nobody else in it.</p>}
        </section>
      ) : null}

      {(p.history || []).length ? (
        <section className="ad-section" aria-label="What the admin has done to this account">
          <h2 className="ad-h2">From the panel</h2>
          <div className="ad-list" data-tour="person-history">
            {p.history.map((h, i) => (
              <div className="ad-row" key={i} style={{ alignItems: "flex-start" }}>
                <span className="ad-row-body">
                  <span className="ad-row-name">{(ACTIONS[h.action] || h.action).replace(/ (of|on)$/, "")}</span>
                  <span className="ad-row-sub">{when(h.at)}</span>
                  {h.reason ? <span className="ad-log-reason">“{h.reason}”</span> : null}
                </span>
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <section className="ad-section" aria-label="Their account">
        <h2 className="ad-h2">Their account</h2>
        <div className="ad-actions">
          <Key tone="quiet" onClick={() => open("export")} data-tour="person-export"><Download size={18} strokeWidth={2.3} />Download their data</Key>
          {banned
            ? <Key tone="quiet" onClick={() => open("unban")} data-tour="person-unban"><Undo2 size={18} strokeWidth={2.3} />Lift the ban</Key>
            : <Key tone="danger-quiet" onClick={() => open("ban")} data-tour="person-ban"><Ban size={18} strokeWidth={2.3} />Ban from Nosca</Key>}
          <Key tone="danger-quiet" onClick={() => open("delete")} data-tour="person-delete"><Trash2 size={18} strokeWidth={2.3} />Delete the account</Key>
        </div>
      </section>

      {sheet === "export" ? (
        <Sheet title={`Download ${first}'s data`} lead="Everything Nosca holds about them, as one file: the same file they would download themselves from Settings › Privacy. For answering a request for their data." onClose={shut} tour="sheet-export">
          <Reason value={why} onChange={setWhy} placeholder="For example: asked for a copy by email" />
          {err ? <p className="ad-error" role="alert">{err}</p> : null}
          <div className="ad-keys"><Key tone="quiet" onClick={shut}>Back</Key><Key onClick={exportNow} disabled={busy || !why.trim()} data-tour="sheet-go">{busy ? "Getting it…" : "Download"}</Key></div>
        </Sheet>
      ) : null}
      {sheet === "ban" ? (
        <Sheet title={`Ban ${p.name}?`} onClose={shut} tour="sheet-ban">
          <ul className="ad-what">
            <li>They can't sign in from now on.</li>
            <li>A phone that is signed in is signed out within the hour.</li>
            <li>Their devices stop getting notifications.</li>
            <li>Nothing of theirs is deleted: lift the ban, and everything is as it was.</li>
          </ul>
          <Reason value={why} onChange={setWhy} placeholder="For example: abusive messages to a coach" />
          {err ? <p className="ad-error" role="alert" data-tour="sheet-error">{err}</p> : null}
          <div className="ad-keys"><Key tone="quiet" onClick={shut}>Keep their account</Key><Key tone="danger" onClick={() => act("admin_ban", async () => { say("Banned"); await reload(); })} disabled={busy || !why.trim()} data-tour="sheet-go">{busy ? "Banning…" : `Ban ${first}`}</Key></div>
        </Sheet>
      ) : null}
      {sheet === "unban" ? (
        <Sheet title={`Lift the ban on ${p.name}?`} lead="They can sign in again straight away, and everything of theirs is as it was." onClose={shut} tour="sheet-unban">
          <Reason value={why} onChange={setWhy} placeholder="For example: spoke with them and the coach" />
          {err ? <p className="ad-error" role="alert">{err}</p> : null}
          <div className="ad-keys"><Key tone="quiet" onClick={shut}>Back</Key><Key onClick={() => act("admin_unban", async () => { say("Ban lifted"); await reload(); })} disabled={busy || !why.trim()} data-tour="sheet-go">{busy ? "Lifting…" : "Lift the ban"}</Key></div>
        </Sheet>
      ) : null}
      {sheet === "delete" ? (
        <Sheet title={`Delete ${p.name}'s account?`} lead="Exactly what happens when somebody deletes their own account:" onClose={shut} tour="sheet-delete">
          <ul className="ad-what">
            <li>{coach ? "Their players, and a junior's parents, are told they left Nosca." : "Their coaches, and their family, are told they left Nosca."}</li>
            <li>Lessons ahead are cancelled. Lessons with other people stay with those people.</li>
            <li>Everything else of theirs goes for good, and their files are cleared within two days.</li>
            <li><strong>This can't be undone.</strong> Download their data first if they may want it.</li>
          </ul>
          <Key tone="quiet" small onClick={() => open("export")} data-tour="sheet-export-first"><Download size={16} strokeWidth={2.3} />Download their data first</Key>
          <div style={{ height: 16 }} />
          <Reason value={why} onChange={setWhy} placeholder="For example: asked by email to delete their account" />
          {err ? <p className="ad-error" role="alert">{err}</p> : null}
          <div className="ad-keys"><Key tone="quiet" onClick={shut}>Keep it</Key>
            <Key tone="danger" onClick={() => act("admin_delete_account", async () => { say(`Deleted ${p.name}'s account`); go("people"); })} disabled={busy || !why.trim()} data-tour="sheet-go">{busy ? "Deleting…" : "Delete for good"}</Key></div>
        </Sheet>
      ) : null}
    </div>
  );
}
