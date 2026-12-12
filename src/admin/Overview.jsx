import React, { useState } from "react";
import { ChevronRight, AlertTriangle } from "lucide-react";
import { PageHead, Loading, Banner } from "./ui";
import { WeekColumns, Spark, BarList, TableToggle, WeekTable } from "./charts";
import { useAdmin } from "./useAdmin";
import { num, plural, bytes, longDay, KINDS, sportOf } from "./format";

/* THE OVERVIEW: how many people, who they are, who was here lately, how Nosca
   is being used week by week, and what wants a look — everybody but the admin
   accounts, read in one call (admin_dashboard). One hero figure; the rest
   stat tiles, columns and ranked bars in the one green. */
const BUCKET = { media: "Lessons' clips and photos", avatars: "Profile pictures" };

export default function Overview({ go, onRefused }) {
  const { data: d, error, loading } = useAdmin("admin_dashboard", {}, { onRefused });
  const [signTable, setSignTable] = useState(false);
  const [useTable, setUseTable] = useState(false);
  if (!d) return (
    <div className="ad-page">
      <PageHead eyebrow={longDay()} title="Overview" />
      {error ? <Banner icon={AlertTriangle} bad tour="overview-error">{error.message}</Banner> : <Loading />}
    </div>
  );
  const p = d.people || {}, act = d.active || {};
  const signups = (d.signups || []).map((w) => ({ week: w.week, value: (w.coach || 0) + (w.player || 0) + (w.parent || 0) + (w.junior || 0), parts: w }));
  const activity = d.activity || [];
  const series = (k) => activity.map((w) => ({ week: w.week, value: w[k] || 0 }));
  const sum = (xs) => xs.reduce((n, x) => n + x.value, 0);
  const kinds = ["coach", "player", "parent", "junior"].map((k) => ({ key: k, name: KINDS[k], value: p[k] || 0 }));
  const sports = (d.sports || []).map((s) => ({ key: s.sport, name: sportOf(s.sport), value: s.total, under: s.coach ? plural(s.coach, "coach", "coaches") : "no coach yet" }));
  const parts = (w) => ["coach", "player", "parent", "junior"].filter((k) => w.parts[k]).map((k) => `${w.parts[k]} ${(w.parts[k] === 1 ? KINDS[k].replace(/e?s$/, "") : KINDS[k]).toLowerCase()}`).join(" · ");
  const share = (n) => (p.total ? Math.round((n / p.total) * 100) : 0);
  return (
    <div className="ad-page" data-screen="overview" style={{ opacity: loading ? 0.86 : 1, transition: "opacity 160ms" }}>
      <PageHead eyebrow={longDay()} title="Overview" meta="Everybody on Nosca. Admin accounts are never counted." />
      {error ? <Banner icon={AlertTriangle} bad>{error.message}</Banner> : null}

      <div className="ad-grid wide-two">
        {/* the one hero figure, and who they are */}
        <section className="ad-card" data-tour="overview-people" aria-label="People on Nosca">
          <p className="ad-card-title">People on Nosca</p>
          <div className="ad-hero">
            <span className="ad-hero-n" data-figure="people">{num(p.total)}</span>
            <span className="ad-delta" data-figure="new-7">{p.new_7 ? `+${num(p.new_7)} this week` : "None new this week"}<span style={{ color: "var(--sub)", fontWeight: 500 }}>{p.new_30 ? ` · ${num(p.new_30)} in 30 days` : ""}</span></span>
          </div>
          <div style={{ marginTop: 18 }}>
            <BarList rows={kinds} tour="overview-kinds" />
          </div>
        </section>

        {/* who was here */}
        <section className="ad-card" data-tour="overview-active" aria-label="Here lately">
          <p className="ad-card-title">Here lately</p>
          <div className="ad-grid two" style={{ marginTop: 6 }}>
            <div className="ad-stat">
              <span className="ad-stat-n" data-figure="active-7">{num(act.d7)}</span>
              <span className="ad-stat-sub">in the last 7 days</span>
              <div className="ad-meter" style={{ marginTop: 10 }} title={`${share(act.d7)}% of everybody`}><span style={{ width: `${share(act.d7)}%` }} /></div>
            </div>
            <div className="ad-stat">
              <span className="ad-stat-n" data-figure="active-30">{num(act.d30)}</span>
              <span className="ad-stat-sub">in the last 30 days</span>
              <div className="ad-meter" style={{ marginTop: 10 }} title={`${share(act.d30)}% of everybody`}><span style={{ width: `${share(act.d30)}%` }} /></div>
            </div>
          </div>
          <p className="ad-note" style={{ marginTop: 14 }}>{num(act.d1)} today. “Here” is signed in, or opened Nosca.</p>
          <div className="ad-golinks">
            <button type="button" className="ad-golink" onClick={() => go("people/state:unconfirmed")} data-tour="overview-unconfirmed">
              <b>{num(d.unconfirmed)}</b><span>email not confirmed</span><ChevronRight size={16} strokeWidth={2.4} />
            </button>
            <button type="button" className="ad-golink" onClick={() => go("people/state:banned")} data-tour="overview-banned">
              <b>{num(d.banned)}</b><span>banned</span><ChevronRight size={16} strokeWidth={2.4} />
            </button>
          </div>
        </section>
      </div>

      {/* sign-ups, week by week */}
      <section className="ad-card" style={{ marginTop: 14 }} data-tour="overview-signups" aria-label="Sign-ups, week by week">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
          <p className="ad-card-title" style={{ margin: 0 }}>Sign-ups, week by week</p>
          <TableToggle on={signTable} set={setSignTable} tour="signups-table" />
        </div>
        <p className="ad-note" style={{ margin: "0 0 8px" }}>{plural(sum(signups), "sign-up")} in 12 weeks</p>
        {signTable
          ? <WeekTable data={signups} columns={[...["coach", "player", "parent", "junior"].map((k) => ({ key: k, label: KINDS[k], get: (w) => w.parts[k] || 0 })), { key: "all", label: "All", get: (w) => w.value }]} />
          : <WeekColumns data={signups} label="Sign-ups, week by week" unit="sign-ups" tour="signups" detail={(w) => parts(w)} />}
      </section>

      {/* how Nosca is being used */}
      <section className="ad-section" aria-label="How Nosca is being used">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <h2 className="ad-h2" style={{ margin: 0 }}>How it's being used</h2>
          <TableToggle on={useTable} set={setUseTable} tour="use-table" />
        </div>
        {useTable ? (
          <div className="ad-card"><WeekTable data={activity.map((w) => ({ ...w, value: 0 }))} columns={[{ key: "l", label: "Lessons", get: (w) => w.lessons || 0 }, { key: "b", label: "Bookings", get: (w) => w.bookings || 0 }, { key: "m", label: "Messages", get: (w) => w.messages || 0 }]} /></div>
        ) : (
          <div className="ad-grid three">
            {[["lessons", "Lessons logged", "lessons"], ["bookings", "Bookings made", "bookings"], ["messages", "Messages sent", "messages"]].map(([k, title, tour]) => {
              const xs = series(k), now = xs.length ? xs[xs.length - 1].value : 0;
              return (
                <div className="ad-card ad-stat" key={k} data-tour={`use-${tour}`}>
                  <p className="ad-card-title">{title}</p>
                  <span className="ad-stat-n" data-figure={`week-${tour}`}>{num(now)}</span>
                  <span className="ad-stat-sub">this week · {num(sum(xs))} in 12 weeks</span>
                  <Spark data={xs} label={title} />
                </div>
              );
            })}
          </div>
        )}
        <p className="ad-note">All time: {plural((d.totals || {}).lessons, "lesson")}, {plural((d.totals || {}).clips, "clip")} sent by players, {plural((d.totals || {}).practices, "practice")}, {plural((d.totals || {}).bookings, "booking")}, {plural((d.totals || {}).messages, "message")}, {plural((d.totals || {}).families, "family", "families")}.</p>
      </section>

      <div className="ad-grid wide-two" style={{ marginTop: 30 }}>
        <section className="ad-card" data-tour="overview-sports" aria-label="By sport">
          <h2 className="ad-h2">By sport</h2>
          {sports.length ? <BarList rows={sports} tour="sports" /> : <p className="ad-note">Nobody yet.</p>}
        </section>

        <section className="ad-card" data-tour="overview-storage" aria-label="Storage">
          <h2 className="ad-h2">Storage</h2>
          {d.storage == null ? <p className="ad-note">Storage's sizes can't be read here.</p>
            : (d.storage || []).length === 0 ? <p className="ad-note">Nothing stored yet.</p>
            : <BarList tour="storage" rows={(d.storage || []).map((b) => ({ key: b.bucket, name: BUCKET[b.bucket] || b.bucket, value: Number(b.bytes) || 0, figure: bytes(b.bytes), under: plural(b.files, "file") }))} />}
          <p className="ad-note" style={{ marginTop: 14 }}>In all: {bytes((d.storage || []).reduce((n, b) => n + (Number(b.bytes) || 0), 0))}.</p>
        </section>
      </div>

      <div className="ad-grid three" style={{ marginTop: 14 }}>
        <button type="button" className="ad-card ad-stat" style={{ textAlign: "left", border: 0 }} onClick={() => go("codes")} data-tour="overview-codes">
          <span className="ad-card-title">Pilot codes <ChevronRight size={16} strokeWidth={2.4} style={{ marginLeft: "auto" }} /></span>
          <span className="ad-stat-n">{num((d.codes || {}).unused)}</span>
          <span className="ad-stat-sub">unused · {num((d.codes || {}).used)} used · sign-up {(d.codes || {}).open ? "open to all" : "by code"}</span>
        </button>
        <button type="button" className="ad-card ad-stat" style={{ textAlign: "left", border: 0 }} onClick={() => go("feedback")} data-tour="overview-feedback">
          <span className="ad-card-title">Feedback <ChevronRight size={16} strokeWidth={2.4} style={{ marginLeft: "auto" }} /></span>
          <span className="ad-stat-n">{num((d.feedback || {}).new_7)}</span>
          <span className="ad-stat-sub">new this week · {num((d.feedback || {}).total)} in all</span>
        </button>
        <div className="ad-card ad-stat" data-tour="overview-push">
          <span className="ad-card-title">Notifications</span>
          <span className="ad-stat-n">{num((d.push || {}).devices)}</span>
          <span className="ad-stat-sub">{plural((d.push || {}).devices, "device")} of {plural((d.push || {}).people, "person", "people")} take them{(d.push || {}).app ? ` · ${num(d.push.app)} in the store app` : ""}</span>
        </div>
      </div>
    </div>
  );
}
