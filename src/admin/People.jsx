import React, { useEffect, useRef, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { PageHead, SearchBox, Face, Row, Loading, Empty, Banner, Facts } from "./ui";
import { call } from "./client";
import { num, plural, dayInLine, KIND, sportOf } from "./format";

/* PEOPLE: search first — a name or an address — then the kinds, then the
   states worth a look. Newest first until something is searched for; fifty at
   a time. Admin accounts are never in the list (admin_people). */
const FILTERS = [
  { id: "", label: "Everyone" }, { id: "coach", label: "Coaches" }, { id: "player", label: "Players" },
  { id: "parent", label: "Parents" }, { id: "junior", label: "Juniors" },
  { id: "state:unconfirmed", label: "Not confirmed" }, { id: "state:banned", label: "Banned" },
];
const PAGE = 50;
/* the list as it was left, for a Back from a person's page */
const KEPT = { q: "", f: "", rows: null, total: 0 };

export default function People({ go, onRefused, filter = null }) {
  const handed = filter && FILTERS.some((x) => x.id === filter) ? filter : null;
  const [q, setQ] = useState(handed ? "" : KEPT.q);
  const [f, setF] = useState(handed != null ? handed : KEPT.f);
  const [rows, setRows] = useState(KEPT.rows);
  const [total, setTotal] = useState(KEPT.total);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const first = useRef(true);

  const args = (offset) => ({ p_query: q.trim() || null, p_kind: f && !f.startsWith("state:") ? f : null, p_state: f.startsWith("state:") ? f.slice(6) : null, p_limit: PAGE, p_offset: offset });
  const load = async (offset = 0) => {
    const mine = ++seq.current;
    setBusy(true); setErr("");
    const r = await call("admin_people", args(offset));
    if (mine !== seq.current) return;
    setBusy(false);
    if (r.error) { if (r.error.refused) onRefused(); setErr(r.error.message); return; }
    const got = (r.data && r.data.rows) || [];
    setTotal((r.data && r.data.total) || 0);
    setRows((xs) => (offset ? [...(xs || []), ...got] : got));
  };
  /* a search waits for a pause in the typing, so a name typed is one look in the log */
  useEffect(() => {
    if (first.current && KEPT.rows && !handed) { first.current = false; load(0); return undefined; }
    first.current = false;
    const t = setTimeout(() => load(0), q.trim() ? 380 : 0);
    return () => clearTimeout(t);
  }, [q, f]);
  useEffect(() => { Object.assign(KEPT, { q, f, rows, total }); }, [q, f, rows, total]);

  const facts = (p) => [KIND[p.kind] || "", sportOf(p.sport), p.seen_at ? `last here ${dayInLine(p.seen_at)}` : "not here yet"];
  return (
    <div className="ad-page" data-screen="people">
      <PageHead title="People" meta={rows ? (q.trim() || f ? `${plural(total, "match", "matches")}` : `${plural(total, "person", "people")}`) : ""} />
      <SearchBox value={q} onChange={setQ} placeholder="Search by name or email" tour="people-search" />
      <div className="ad-filters" role="group" aria-label="Show" style={{ marginTop: 14 }} data-tour="people-filters">
        {FILTERS.map((x) => (
          <button key={x.id || "all"} type="button" className="ad-filter" aria-pressed={f === x.id} data-filter={x.id || "all"} onClick={() => setF(x.id)}>{x.label}</button>
        ))}
      </div>
      <div style={{ marginTop: 14 }}>
        {err ? <Banner icon={AlertTriangle} bad tour="people-error">{err}</Banner> : null}
        {rows == null ? <Loading /> : rows.length === 0 ? (
          <Empty title={q.trim() ? "Nobody by that name" : "Nobody here yet"} tour="people-empty">{q.trim() ? "Try part of their name, or their email." : ""}</Empty>
        ) : (
          <div className="ad-list" data-tour="people-list" style={{ opacity: busy ? 0.7 : 1, transition: "opacity 140ms" }}>
            {rows.map((p) => (
              <Row key={p.id} onClick={() => go(`person/${p.id}`)} face={<Face name={p.name} path={p.avatar_path} size={46} />} name={p.name}
                   sub={p.email} data-person={p.id} data-kind={p.kind}>
                <Facts items={facts(p)} style={{ marginTop: 3 }} />
                {(p.banned || !p.confirmed) ? (
                  <span className="ad-chips" style={{ marginTop: 6 }}>
                    {p.banned ? <span className="ad-chip banned">Banned</span> : null}
                    {!p.confirmed ? <span className="ad-chip unconfirmed">Email not confirmed</span> : null}
                  </span>
                ) : null}
              </Row>
            ))}
          </div>
        )}
        {rows && rows.length < total ? (
          <div style={{ marginTop: 14, textAlign: "center" }}>
            <button type="button" className="ad-key quiet" onClick={() => load(rows.length)} disabled={busy} data-tour="people-more">Show {num(Math.min(PAGE, total - rows.length))} more</button>
          </div>
        ) : null}
      </div>
    </div>
  );
}
