import React, { useEffect, useRef, useState, useCallback } from "react";
import { Search, X, Check, ChevronRight } from "lucide-react";
import { avatarUrl } from "./client";
import { initials } from "./format";

/* THE PANEL'S PIECES: one of each, used everywhere (admin.css draws them). */

/* the card's gold pinstripes as a wedge of a corner: 45° lines 8 apart filling
   the triangle above the diagonal of a W by H corner (the app's wedgePath) */
const wedge = (W, H, gap = 8) => {
  const m = H / W, step = gap * Math.SQRT2, f = (n) => Number(n.toFixed(2)), out = [];
  for (let c = step / 2; c < W + H; c += step) {
    const x0 = c / (1 + m), x1 = Math.min(c, W);
    if (x0 < x1) out.push(`M${f(x0)} ${f(m * x0)}L${f(x1)} ${f(c - x1)}`);
  }
  return out.join("");
};
export function Stripes({ w = 120, h = 80, at = "top", opacity = 0.5 }) {
  return (
    <svg aria-hidden="true" className="ad-stripes" width={w} height={h} viewBox={`0 0 ${w} ${h}`}
         style={at === "top" ? { top: 0, right: 0 } : { bottom: 0, left: 0, transform: "rotate(180deg)" }}>
      <path d={wedge(w, h)} stroke="#C2A24C" strokeOpacity={opacity} strokeWidth="1" fill="none" />
    </svg>
  );
}

export function PageHead({ eyebrow, title, meta, right }) {
  return (
    <header className="ad-head">
      {eyebrow ? <p className="ad-eyebrow">{eyebrow}</p> : null}
      <div className="ad-head-row">
        <h1 className="ad-title" style={{ flex: "1 1 auto", minWidth: 0 }}>{title}</h1>
        {right || null}
      </div>
      <span className="ad-rule" aria-hidden="true" />
      {meta ? <p className="ad-head-meta">{meta}</p> : null}
    </header>
  );
}

export function Face({ name, path, size = 44 }) {
  const [broken, setBroken] = useState(false);
  const src = !broken ? avatarUrl(path) : null;
  return (
    <span className="ad-face" style={{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.38)) }} aria-hidden="true">
      {src ? <img src={src} alt="" onError={() => setBroken(true)} /> : initials(name)}
    </span>
  );
}

export function Key({ tone = "primary", small = false, block = false, children, className = "", ...rest }) {
  return <button type="button" className={`ad-key ${tone}${small ? " small" : ""}${block ? " block" : ""}${className ? " " + className : ""}`} {...rest}>{children}</button>;
}

export function Seg({ options, value, onChange, label, tour }) {
  return (
    <div className="ad-seg" role="group" aria-label={label} data-tour={tour}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-pressed={value === o.id} data-value={o.id} onClick={() => onChange(o.id)}>{o.label}</button>
      ))}
    </div>
  );
}

export function SearchBox({ value, onChange, placeholder, tour, autoFocus = false }) {
  const ref = useRef(null);
  return (
    <div className="ad-search">
      <Search size={19} strokeWidth={2.2} className="lead" aria-hidden="true" />
      <input ref={ref} className="ad-input" type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck={false}
             value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} data-tour={tour} autoFocus={autoFocus} />
      {value ? (
        <button type="button" className="clear" aria-label="Clear the search" onClick={() => { onChange(""); if (ref.current) ref.current.focus(); }}><X size={18} strokeWidth={2.4} /></button>
      ) : null}
    </div>
  );
}

/* THE SIX DIGITS an authenticator shows. One real field — so a paste, a
   phone's one-time-code fill and a keyboard all just work — drawn as six
   boxes, the next one to fill ringed while it has the focus. The sixth digit
   hands the code on. */
export function CodeInput({ value, onChange, onDone, bad = false, disabled = false, autoFocus = true, tour = "admin-code" }) {
  const ref = useRef(null);
  const [focused, setFocused] = useState(false);
  const v = String(value || "");
  useEffect(() => { if (autoFocus && ref.current) ref.current.focus(); }, [autoFocus]);
  return (
    <div className={`ad-code${bad ? " bad" : ""}`} onClick={() => ref.current && ref.current.focus()}>
      <input ref={ref} className="ad-code-real" inputMode="numeric" pattern="[0-9]*" maxLength={6} autoComplete="one-time-code" data-tour={tour}
             aria-label="The six-digit code" disabled={disabled} value={v}
             onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
             onChange={(e) => { const next = e.target.value.replace(/\D/g, "").slice(0, 6); onChange(next); if (next.length === 6 && onDone) onDone(next); }} />
      {[0, 1, 2, 3, 4, 5].map((i) => (
        <React.Fragment key={i}>
          {i === 3 ? <span className="gap" aria-hidden="true" /> : null}
          <span className={`box${focused && i === Math.min(v.length, 5) ? " at" : ""}`} aria-hidden="true">{v[i] || ""}</span>
        </React.Fragment>
      ))}
    </div>
  );
}

/* THE SHEET THAT ASKS. Nothing that changes an account is done by a tap:
   the sheet says what will happen, asks why, and only then acts. */
export function Sheet({ title, lead, children, onClose, tour }) {
  useEffect(() => {
    const k = (e) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onClose]);
  return (
    <div className="ad-scrim" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} data-sheet-scrim="">
      <div className="ad-sheet" role="dialog" aria-modal="true" aria-label={title} data-tour={tour}>
        <div className="ad-sheet-grab" aria-hidden="true" />
        <h2 className="ad-sheet-title">{title}</h2>
        {lead ? <p className="ad-sheet-lead">{lead}</p> : null}
        {children}
      </div>
    </div>
  );
}

/* one line that says what happened, for a moment */
export function useToast() {
  const [toast, setToast] = useState(null);
  const timer = useRef(null);
  const say = useCallback((text) => {
    setToast(text);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setToast(null), 2600);
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  const node = toast ? <div className="ad-toast" role="status" data-toast=""><Check size={18} strokeWidth={2.6} />{toast}</div> : null;
  return [say, node];
}

export function Loading() { return <div className="ad-loading" aria-label="Loading"><span className="ad-spin" /></div>; }

export function Empty({ title, children, tour }) {
  return <div className="ad-empty" data-tour={tour}><span className="serif">{title}</span>{children}</div>;
}

export function Banner({ icon: Icon, bad = false, children, tour }) {
  return <div className={`ad-banner${bad ? " bad" : ""}`} role={bad ? "alert" : "status"} data-tour={tour}>{Icon ? <Icon size={19} strokeWidth={2.2} /> : null}<div>{children}</div></div>;
}

export function Fact({ label, children, tour }) {
  return (
    <div className="ad-fact" data-fact={tour}>
      <span className="ad-fact-label">{label}</span>
      <span className="ad-fact-value">{children}</span>
    </div>
  );
}

/* A GREY LINE OF FACTS, as the app's own wraps: each fact whole (its words never
   part), a line broken only between two facts, and never a line that ends or
   starts on a dot — the dot before a fact that starts a line sits outside the
   line and is clipped away. A fact too long for a line breaks inside itself
   rather than run off the box. */
export function Facts({ items, className = "ad-row-sub", style, tour }) {
  const xs = (items || []).filter((x) => x != null && x !== false && x !== "");
  return (
    <span className={`${className} ad-facts`} style={style} data-tour={tour}>
      <span className="ad-facts-in">
        {xs.map((x, i) => <React.Fragment key={i}>{i ? " " : null}<span className="ad-facts-i">{typeof x === "string" ? x.replace(/ /g, "\u00a0") : x}</span></React.Fragment>)}
      </span>
    </span>
  );
}

export function Row({ onClick, face, name, sub, value, chevron = true, tour, children, ...rest }) {
  const inner = (
    <>
      {face || null}
      <span className="ad-row-body">
        <span className="ad-row-name">{name}</span>
        {sub ? <span className="ad-row-sub">{sub}</span> : null}
        {children}
      </span>
      {value != null && value !== "" ? <span className="ad-row-value">{value}</span> : null}
      {onClick && chevron ? <ChevronRight size={18} strokeWidth={2.2} className="ad-row-chev" aria-hidden="true" /> : null}
    </>
  );
  return onClick
    ? <button type="button" className="ad-row" onClick={onClick} data-tour={tour} {...rest}>{inner}</button>
    : <div className="ad-row" data-tour={tour} {...rest}>{inner}</div>;
}
