import React, { useEffect, useState } from "react";
import { AlertTriangle, ExternalLink, RefreshCw } from "lucide-react";
import { useAdmin } from "./useAdmin";
import { PageHead, Loading, Banner, Fact, Key } from "./ui";
import { num, when, plural } from "./format";

/* THE SYSTEM'S HEALTH, in plain words: which build is live, the jobs the
   database runs on its own and how each last went, the import's use today,
   whether a notification can leave the database and how the sends went, and
   where the sign-in emails go from (admin_health and /version.json). */
const JOBS = { "nosca-drill-reminders": "Drill reminders", "nosca-lesson-reminders": "Lesson reminders", "nosca-age-steps": "Birthdays: sixteen and eighteen" };
const EVERY = { "0 * * * *": "Every hour", "0 0 * * *": "Every day at midnight" };
const BUILT = import.meta.env.VITE_BUILD_TIME || null;

function Build() {
  const [server, setServer] = useState(undefined);
  useEffect(() => {
    let gone = false;
    fetch(`/version.json?t=${Date.now()}`, { cache: "no-store" }).then((r) => (r.ok ? r.json() : null)).then((j) => { if (!gone) setServer(j && j.built ? j.built : null); }).catch(() => { if (!gone) setServer(null); });
    return () => { gone = true; };
  }, []);
  const newer = server && BUILT && Date.parse(server) > Date.parse(BUILT);
  return (
    <section className="ad-list" data-tour="system-build" aria-label="This build">
      <Fact label="Live on the site" tour="build-live">{server === undefined ? "…" : server ? when(server) : "Couldn't ask"}</Fact>
      <Fact label="This page" tour="build-page">{BUILT ? when(BUILT) : "Unknown"}</Fact>
      {newer ? (
        <div className="ad-fact" style={{ justifyContent: "flex-start" }}>
          <Key small onClick={() => window.location.reload()} data-tour="build-reload"><RefreshCw size={16} strokeWidth={2.3} />Open the newest build</Key>
        </div>
      ) : null}
    </section>
  );
}

export default function System({ onRefused }) {
  const { data: h, error } = useAdmin("admin_health", {}, { onRefused });
  return (
    <div className="ad-page" data-screen="system">
      <PageHead title="System" meta="How Nosca's machinery is doing." />
      <h2 className="ad-h2">The build</h2>
      <Build />
      {!h ? (error ? <Banner icon={AlertTriangle} bad tour="system-error">{error.message}</Banner> : <Loading />) : (
        <>
          <section className="ad-section" aria-label="Jobs the database runs">
            <h2 className="ad-h2">Jobs the database runs</h2>
            {h.cron == null ? (
              <Banner icon={AlertTriangle} tour="system-cron-off">
                {h.cron_state === "off" ? "Off. Reminders and birthdays wait until pg_cron is on: Supabase › Database › Extensions › pg_cron, then run nosca.sql again." : "pg_cron is on, but its jobs couldn't be read here."}
              </Banner>
            ) : (
              <div className="ad-list" data-tour="system-cron">
                {h.cron.map((j) => {
                  const last = j.last || null, failed = last && last.status === "failed";
                  return (
                    <div className="ad-row" key={j.name} style={{ alignItems: "flex-start" }} data-job={j.name}>
                      <span className="ad-row-body">
                        <span className="ad-row-name">{JOBS[j.name] || j.name}</span>
                        <span className="ad-row-sub">{EVERY[j.schedule] || j.schedule}{j.active ? "" : " · paused"}</span>
                        <span className={`ad-state${failed ? " bad" : last ? "" : " off"}`} style={{ marginTop: 6, fontSize: 14 }}>
                          {last ? `${failed ? "Failed" : "Ran fine"} · ${when(last.started)}` : "Not run yet"}
                        </span>
                        {failed && last.message ? <span className="ad-log-reason" style={{ fontStyle: "normal" }}>{last.message}</span> : null}
                        {j.failed_day ? <span className="ad-row-sub" style={{ color: "var(--danger)" }}>{plural(j.failed_day, "failure")} in the last day</span> : null}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          <div className="ad-grid wide-two" style={{ marginTop: 30 }}>
            <section className="ad-card" data-tour="system-import" aria-label="The WhatsApp import">
              <h2 className="ad-h2">The WhatsApp import</h2>
              <p className="ad-stat-n" style={{ margin: "0 0 4px" }} data-figure="import-today">{num((h.imports || {}).used_today)}</p>
              <p className="ad-stat-sub" style={{ margin: 0 }}>of {num((h.imports || {}).cap_today)} sorting calls today, by {plural((h.imports || {}).people_today, "person", "people")}</p>
              <div className="ad-meter" style={{ marginTop: 12 }}><span style={{ width: `${Math.min(100, ((h.imports || {}).used_today || 0) / Math.max(1, (h.imports || {}).cap_today || 1) * 100)}%` }} /></div>
              <p className="ad-note" style={{ marginTop: 12 }}>{plural((h.imports || {}).filling, "import")} still filling · {plural((h.imports || {}).done, "import")} done</p>
            </section>
            <section className="ad-card" data-tour="system-push" aria-label="Notifications">
              <h2 className="ad-h2">Notifications</h2>
              <span className={`ad-state${(h.push || {}).configured && (h.push || {}).trigger ? "" : " warn"}`} data-tour="system-push-state">
                {(h.push || {}).configured && (h.push || {}).trigger ? "They leave the database for phones" : "The bell works; phones aren't sent them yet"}
              </span>
              <div className="ad-list" style={{ margin: "12px -16px -8px", boxShadow: "none", background: "none" }}>
                <Fact label="Devices">{num((h.push || {}).devices)}</Fact>
                <Fact label="Sent in the last day">{(h.push || {}).sends_day ? `${num(h.push.sends_day.ok)} fine${h.push.sends_day.failed ? ` · ${num(h.push.sends_day.failed)} failed` : ""}` : "Not counted here"}</Fact>
                <Fact label="Written in the last day">{num((h.push || {}).notices_day)}</Fact>
              </div>
            </section>
          </div>

          <div className="ad-grid wide-two" style={{ marginTop: 14 }}>
            <section className="ad-card" data-tour="system-email" aria-label="Email">
              <h2 className="ad-h2">Email</h2>
              <p className="ad-note" style={{ margin: "0 0 10px" }}>Sign-up and password emails leave through the sender set in Supabase › Authentication › Emails. Once that is Resend on nosca.ie, what was sent, and whether it arrived, is in Resend.</p>
              <a className="ad-key quiet small" href="https://resend.com/emails" target="_blank" rel="noopener noreferrer" style={{ textDecoration: "none" }} data-tour="system-resend">Open Resend<ExternalLink size={15} strokeWidth={2.3} /></a>
            </section>
            <section className="ad-list" data-tour="system-db" aria-label="The database">
              <Fact label="Database">PostgreSQL {h.postgres || ""}</Fact>
              <Fact label="Its clock">{when(h.now)}</Fact>
              <Fact label="pg_cron">{(h.extensions || {}).pg_cron ? "On" : "Off"}</Fact>
              <Fact label="pg_net">{(h.extensions || {}).pg_net ? "On" : "Off"}</Fact>
              <Fact label="Coach sign-up">{(h.signup || {}).open ? "Open to all" : "By code"}</Fact>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
