import React, { useRef, useState } from "react";
import { Copy, Share2 } from "lucide-react";
import { ThemeCtx, NEUTRAL_PAPER as NEUTRAL, NAME, tr, ui, display, TYPE, SPACE, STEADY, DANGER, Button, haptic, LIP, lipOf, FOIL, Pinstripes, wedgePath } from "../Nosca";
import { BRAND as BRAND_GREEN } from "../lib/brandmark";
import { joinLink, shareOrCopy, copyText } from "../lib/share";
import { isStandalone } from "../lib/install";
import { AuthShell } from "./Auth";

/* ARRIVAL
 *
 * Shown once, straight after an account is created and before the app.
 * A coach sees their invite code; a parent their family code — the one
 * thing each of them needs to hand to someone else, large, with Copy
 * and Share right there. A player sees who they are linked to, or that
 * they can add a coach later. Then into the app, with or without the
 * walkthrough. Nothing here is asked again; the codes live in Settings
 * and Family from now on.
 *
 * IN THE FRONT DOOR'S SHELL (28 November): the bar with the brand's mark,
 * the title, the code on the card (since the moments, 28 November: the
 * brand's green, its pinstripes, a rule of the foil), Copy and Share
 * as the app's quiet keys (they were two pills on a 1px hairline), and
 * one key at the foot, Show me around — the line for the Home Screen
 * above it in a browser tab, Skip under it. Every key here is the app's
 * `Button`, which buzzes on the tap, so no handler adds a beat of its own. */
const IVORY = "#F3ECDB";
const CODE_STRIPES = wedgePath(72, 48);

export default function Arrival({ role, profile, data, onDone }) {
  const [note, setNote] = useState("");
  const timer = useRef(null);
  /* THE FAMILY'S DOOR (11 December): an adult who signed up with the code of a family with a junior in it has asked,
     and waits for an adult in the family — said here, with Withdraw, as the Family screen says it */
  const ask = data.familyDoor ? data.familyAsk : null;
  const [busy, setBusy] = useState(false);
  const [askErr, setAskErr] = useState("");
  const isCoach = role === "coach";
  const isParent = role === "parent";
  const code = isCoach ? data.inviteCode : isParent ? (data.family && data.family.code) || null : null;
  const url = code ? joinLink(isCoach ? "coach" : "family", code) : null;

  const flash = (m, bad) => {
    setNote({ m, bad });
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setNote(""), 2200);
  };
  const copy = async () => {
    if (!code) return;
    const ok = await copyText(code);
    flash(ok ? tr("Copied") : tr("Couldn't copy"), !ok);
  };
  const share = async () => {
    if (!code) return;
    const text = isCoach
      ? `${tr("Join me on")} ${NAME}. ${tr("Code")} ${code}`
      : `${tr("Join our family on")} ${NAME}. ${tr("Code")} ${code}`;
    const r = await shareOrCopy({ title: `${tr("Join me on")} ${NAME}`, text, url });
    if (r === "shared") flash(tr("Shared"));
    else if (r === "copied") flash(tr("Link copied"));
    else if (r === "failed") flash(tr("Couldn't share"), true);
  };

  const go = (tour, install = false) => {
    /* The one thing that opens the walkthrough. Nothing else does — a
       sign-in on a new device used to replay it, because "have you seen
       this" was kept per browser rather than tied to signing up. The
       Home Screen guide is handed on the same way. */
    try {
      if (tour) window.sessionStorage.setItem("nosca.tour.now", "1");
      if (install) window.sessionStorage.setItem("nosca.install.now", "1");
    } catch (e) { /* private mode — they can start it from Settings */ }
    onDone();
  };

  /* what to say */
  let title, sub;
  if (isCoach) { title = tr("You're set up"); sub = tr("Players join with this code"); }
  else if (isParent && code) {
    title = data.family && data.family.members && data.family.members.length > 1 ? `${tr("You're in")} ${data.family.displayName}` : tr("Your family is set up");
    sub = tr("Your children join with this code");
  }
  else {
    const asked = data.myRequest && data.myRequest.coachName, fam = data.family && data.family.displayName;
    if (asked && fam) { title = `${tr("You've asked")} ${asked}`; sub = `${tr("You're in")} ${fam}`; }
    else if (asked && ask) { title = `${tr("You've asked")} ${asked}`; sub = `${tr("Asked to join")} ${ask.name}`; }
    else if (asked) { title = `${tr("You've asked")} ${asked}`; sub = tr("You'll be told when they accept"); }
    else if (fam) { title = `${tr("You're in")} ${fam}`; sub = tr("Add a coach from Home"); }
    else if (ask) { title = `${tr("Asked to join")} ${ask.name}`; sub = tr("Waiting for an adult in the family"); }
    else { title = tr("You're set up"); sub = tr("Add a coach from Home"); }
  }

  const quiet = { minHeight: 44, fontFamily: ui, fontSize: 15, fontWeight: 600, color: NEUTRAL.sub };
  return (
    <ThemeCtx.Provider value={NEUTRAL}>
      <div style={{ height: "100dvh", background: NEUTRAL.page }}>
        <AuthShell title={title} sub={code ? null : sub}
                   footer={<>
                     {/* still in a browser tab: the way onto the phone, before the app */}
                     {!isStandalone() && (
                       <button onClick={() => { haptic(6); go(false, true); }} data-tour="arrival-install" className="w-full active:opacity-60" style={{ ...quiet, marginBottom: 4 }}>
                         {tr("Add Nosca to your Home Screen")}
                       </button>
                     )}
                     <Button tone="ink" onClick={() => go(true)}>{tr("Show me around")}</Button>
                     <button onClick={() => { haptic(6); go(false); }} className="w-full active:opacity-60" style={{ ...quiet, marginTop: 2 }}>
                       {tr("Skip")}
                     </button>
                   </>}>
          {!code && ask && (
            /* the ask taken back here: the title turns to what is left */
            <div data-tour="arrival-family-ask" style={{ marginTop: SPACE.tight }}>
              {askErr && <p role="alert" style={{ ...TYPE.small, color: DANGER, marginBottom: SPACE.tight }}>{askErr}</p>}
              <Button tone="dangerQuiet" onClick={async () => {
                if (busy || !data.cancelFamilyRequest) return;
                setBusy(true); setAskErr("");
                const r = await data.cancelFamilyRequest(ask.id);
                setBusy(false);
                if (r && r.error) setAskErr(r.error.message);
              }}>{busy ? "…" : tr("Withdraw the request")}</Button>
            </div>
          )}
          {code && (<>
            {/* THE CODE IS THE CARD (28 November, the moments): the one thing
                this person hands to someone else, so it is drawn as the
                business card they would hand over — the brand's deep green,
                the gold pinstripes in two opposing corners (small enough to
                keep off the code at 320), the code in ivory, large, spaced and
                never cut (its size follows a narrow phone), and under it one
                short rule of the foil. It was a panel on the wash. */}
            {/* on its own ledge (the final hour): a deep card stands on its own colour made deeper, as every deep key
                does — it carried the white card's pale line, which read as a cream rim round the green */}
            <div data-arrival-code="" className="relative overflow-hidden text-center" style={{ padding: "32px 14px 24px", borderRadius: 20, background: BRAND_GREEN, boxShadow: lipOf(LIP(BRAND_GREEN), 4), marginBottom: 4 }}>
              <Pinstripes w={72} h={48} d={CODE_STRIPES} at="top" opacity={0.62} />
              <Pinstripes w={72} h={48} d={CODE_STRIPES} at="bottom" opacity={0.42} />
              <div className="relative" aria-label={`${tr("Your code")} ${code.split("").join(" ")}`} style={{ fontFamily: display, fontSize: "clamp(34px, 11vw, 46px)", fontWeight: 600, lineHeight: 1,
                                                                                     letterSpacing: "0.2em", paddingLeft: "0.2em", color: IVORY, fontVariantNumeric: "tabular-nums lining", whiteSpace: "nowrap" }}>
                {code}
              </div>
              <span aria-hidden="true" data-foil-rule="" className="relative block nsc-foil nsc-foil-line" style={{ width: 44, height: 1.5, borderRadius: 1, margin: "18px auto 0", backgroundColor: FOIL }} />
              <p className="relative" style={{ ...TYPE.small, color: "rgba(243,236,219,0.84)", marginTop: 12 }}>{sub}</p>
            </div>
            <div className="grid grid-cols-2" style={{ gap: SPACE.tight, marginTop: SPACE.row }}>
              <Button tone="quiet" onClick={copy}><span className="inline-flex items-center justify-center gap-2"><Copy size={17} strokeWidth={2} aria-hidden="true" />{tr("Copy")}</span></Button>
              <Button tone="quiet" onClick={share}><span className="inline-flex items-center justify-center gap-2"><Share2 size={17} strokeWidth={2} aria-hidden="true" />{tr("Share")}</span></Button>
            </div>
            {/* the answer, in the room kept for it: nothing moves when it comes and goes */}
            <p aria-live="polite" className="text-center" style={{ ...TYPE.small, minHeight: 20, marginTop: SPACE.tight, color: note && note.bad ? DANGER : STEADY,
                                                                  opacity: note ? 1 : 0, transition: "opacity 200ms" }}>{note ? note.m : ""}</p>
          </>)}
        </AuthShell>
      </div>
    </ThemeCtx.Provider>
  );
}
