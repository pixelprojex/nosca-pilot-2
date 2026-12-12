import React, { useEffect, useState } from "react";
import { AlertTriangle } from "lucide-react";
import { call } from "./client";
import { PageHead, Loading, Banner, Empty, Key } from "./ui";
import { when, plural, num } from "./format";

/* THE WEBSITE'S FEEDBACK BOX (pilot_feedback): what visitors wrote, newest
   first, in their own words. Nobody's name rides with it; the box never asks. */
const PAGE = 30;
const WEEK = 7 * 864e5;

export default function Feedback({ onRefused }) {
  const [rows, setRows] = useState(null);
  const [total, setTotal] = useState(0);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const load = async (offset = 0) => {
    setBusy(true); setErr("");
    const r = await call("admin_feedback", { p_limit: PAGE, p_offset: offset });
    setBusy(false);
    if (r.error) { if (r.error.refused) onRefused(); setErr(r.error.message); setRows((x) => x || []); return; }
    setTotal(r.data.total || 0);
    setRows((xs) => (offset ? [...(xs || []), ...(r.data.rows || [])] : (r.data.rows || [])));
  };
  useEffect(() => { load(0); }, []);
  const fresh = (rows || []).filter((f) => Date.now() - Date.parse(f.created_at) < WEEK).length;
  return (
    <div className="ad-page" data-screen="feedback">
      <PageHead title="Feedback" meta={rows ? `${plural(total, "note")} from the website${fresh ? ` · ${num(fresh)} this week` : ""}` : ""} />
      {err ? <Banner icon={AlertTriangle} bad tour="feedback-error">{err}</Banner> : null}
      {rows == null ? <Loading /> : rows.length === 0 ? <Empty title="Nothing yet" tour="feedback-empty">What visitors write in the About page's box lands here.</Empty> : (
        <div data-tour="feedback-list">
          {rows.map((f) => (
            <article className="ad-card ad-feedback" key={f.id} data-feedback={f.id}>
              <p className="ad-quote">{f.body}</p>
              <div className="ad-quote-meta">
                <span>{when(f.created_at)}</span>
                {Date.now() - Date.parse(f.created_at) < WEEK ? <span className="ad-chip good">New</span> : null}
              </div>
            </article>
          ))}
        </div>
      )}
      {rows && rows.length < total ? (
        <div style={{ marginTop: 14, textAlign: "center" }}><Key tone="quiet" onClick={() => load(rows.length)} disabled={busy} data-tour="feedback-more">Show more</Key></div>
      ) : null}
    </div>
  );
}
