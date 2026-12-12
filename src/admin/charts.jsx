import React, { useEffect, useRef, useState } from "react";
import { Table2, BarChart3 } from "lucide-react";
import { num, weekOf } from "./format";

/* THE PANEL'S CHARTS. One hue — the brand's green — and the grey green that
   steps back: the weeks before this one recede, this week is the green itself
   and carries its figure. Columns no wider than 24 on one baseline, a 4px round
   at the data end and square at the base; hairline grid; a tooltip on hover and
   on focus for every column; and every chart has its table, a tap away, so no
   number is only in a picture. */
const ACCENT = "#123C30", RECEDE = "#7E968A", GRID = "#EBEBF0";

function useWidth() {
  const ref = useRef(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return undefined;
    const set = () => setW(Math.floor(el.getBoundingClientRect().width));
    set();
    if (typeof ResizeObserver === "undefined") { window.addEventListener("resize", set); return () => window.removeEventListener("resize", set); }
    const ro = new ResizeObserver(set); ro.observe(el);
    return () => ro.disconnect();
  }, []);
  return [ref, w];
}

/* a clean top for the axis: 4, 5, 10, 20, 50, 100 … */
const niceMax = (m) => {
  if (m <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(m)), f = m / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
};
/* a column: 4px round at the top, square at the base */
const colPath = (x, y, w, h) => {
  if (h <= 0) return "";
  const r = Math.min(4, h, w / 2);
  return `M${x} ${y + h}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + w - r}Q${x + w} ${y} ${x + w} ${y + r}V${y + h}Z`;
};

/* WEEKS AS COLUMNS: `data` is [{ week, value, detail? }], oldest first; the last is this week so far */
export function WeekColumns({ data, height = 176, label, unit = "", tour, detail }) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState(null);
  const n = data.length;
  const pad = { l: 32, r: 8, t: 24, b: 28 };
  const iw = Math.max(0, w - pad.l - pad.r), ih = height - pad.t - pad.b;
  const top = niceMax(Math.max(0, ...data.map((d) => d.value)));
  const ticks = [0, top / 2, top].filter((t, i, a) => Number.isInteger(t) && a.indexOf(t) === i);
  const band = n ? iw / n : 0, bw = Math.min(24, Math.max(4, band * 0.6));
  const yOf = (v) => pad.t + ih - (v / top) * ih;
  const cur = at == null ? null : data[at];
  return (
    <div className="ad-chart" ref={ref} data-chart={tour} onPointerLeave={() => setAt(null)}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={`${label}: ${data.map((d) => `week of ${weekOf(d.week)} ${num(d.value)}`).join(", ")}`}>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={pad.l} x2={w - pad.r} y1={yOf(t)} y2={yOf(t)} stroke={GRID} strokeWidth="1" />
              <text className="tick" x={pad.l - 8} y={yOf(t) + 4} textAnchor="end">{num(t)}</text>
            </g>
          ))}
          {data.map((d, i) => {
            const x = pad.l + i * band + (band - bw) / 2, h = (d.value / top) * ih, last = i === n - 1;
            return (
              <g key={d.week}>
                <path d={colPath(x, pad.t + ih - h, bw, h)} fill={last ? ACCENT : RECEDE} opacity={at != null && at !== i ? 0.55 : 1} />
                {last && d.value > 0 ? <text className="lab" x={x + bw / 2} y={pad.t + ih - h - 7} textAnchor="middle">{num(d.value)}</text> : null}
                {(i % 4 === 3 || n < 5) ? <text className="tick" x={x + bw / 2} y={height - 8} textAnchor="middle">{last ? "This week" : weekOf(d.week)}</text> : null}
                <rect x={pad.l + i * band} y={pad.t} width={band} height={ih} fill="transparent" tabIndex={0} data-week={d.week} data-value={d.value}
                      aria-label={`Week of ${weekOf(d.week)}: ${num(d.value)}${unit ? " " + unit : ""}`}
                      onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)} onFocus={() => setAt(i)} onBlur={() => setAt(null)} />
              </g>
            );
          })}
        </svg>
      )}
      {cur ? (
        <div className="ad-tip" style={{ left: Math.min(Math.max(pad.l + at * band + band / 2, 70), w - 70), top: yOf(cur.value) }} data-tip="">
          <b>{num(cur.value)}{unit ? ` ${unit}` : ""}</b>
          <span>{at === n - 1 ? "This week so far" : `Week of ${weekOf(cur.week)}`}</span>
          {detail && detail(cur) ? <span style={{ display: "block" }}>{detail(cur)}</span> : null}
        </div>
      ) : null}
    </div>
  );
}

/* A STAT TILE'S TWELVE WEEKS: small columns, the weeks before receding */
export function Spark({ data, label, height = 40 }) {
  const [ref, w] = useWidth();
  const [at, setAt] = useState(null);
  const n = data.length, top = Math.max(1, ...data.map((d) => d.value));
  const band = n ? w / n : 0, bw = Math.min(10, Math.max(3, band * 0.56));
  return (
    <div className="ad-chart" ref={ref} onPointerLeave={() => setAt(null)} style={{ marginTop: 10 }}>
      {w > 0 && (
        <svg width={w} height={height} role="img" aria-label={`${label}, week by week: ${data.map((d) => num(d.value)).join(", ")}`}>
          <line x1="0" x2={w} y1={height - 0.5} y2={height - 0.5} stroke={GRID} strokeWidth="1" />
          {data.map((d, i) => {
            const h = Math.max(d.value > 0 ? 2 : 0, (d.value / top) * (height - 4)), x = i * band + (band - bw) / 2;
            return (
              <g key={d.week}>
                <path d={colPath(x, height - 1 - h, bw, h)} fill={i === n - 1 ? ACCENT : RECEDE} />
                <rect x={i * band} y="0" width={band} height={height} fill="transparent" tabIndex={-1}
                      onPointerEnter={() => setAt(i)} onPointerDown={() => setAt(i)}><title>{`Week of ${weekOf(d.week)}: ${num(d.value)}`}</title></rect>
              </g>
            );
          })}
        </svg>
      )}
      {at != null && data[at] ? (
        <div className="ad-tip" style={{ left: Math.min(Math.max(at * band + band / 2, 60), w - 60), top: 0 }}>
          <b>{num(data[at].value)}</b><span>{at === n - 1 ? "This week so far" : `Week of ${weekOf(data[at].week)}`}</span>
        </div>
      ) : null}
    </div>
  );
}

/* RANKED BARS: one per named row, longest first, the figure at the tip */
export function BarList({ rows, tour, unit }) {
  const top = Math.max(1, ...rows.map((r) => r.value));
  return (
    <div className="ad-barlist" data-chart={tour}>
      {rows.map((r) => (
        <div className="ad-barrow" key={r.key || r.name} data-bar={r.key || r.name} title={`${r.name}: ${num(r.value)}${unit ? " " + unit : ""}`}>
          <span className="name">{r.name}{r.under ? <small>{r.under}</small> : null}</span>
          <span className="track"><span className="bar" style={{ display: "block", width: `${Math.max(r.value > 0 ? 2 : 0, (r.value / top) * 100)}%`, opacity: r.value ? 1 : 0 }} /></span>
          <span className="fig">{r.figure != null ? r.figure : num(r.value)}{r.small ? <small>{r.small}</small> : null}</span>
        </div>
      ))}
    </div>
  );
}

/* THE TABLE A CHART STANDS FOR, a tap away */
export function TableToggle({ on, set, tour }) {
  return (
    <button type="button" className="ad-tabletoggle" aria-pressed={on} onClick={() => set(!on)} data-tour={tour}>
      {on ? <BarChart3 size={15} strokeWidth={2.4} /> : <Table2 size={15} strokeWidth={2.4} />}{on ? "Chart" : "Table"}
    </button>
  );
}
export function WeekTable({ data, columns }) {
  return (
    <table className="ad-table" data-table="">
      <thead><tr><th>Week of</th>{columns.map((c) => <th key={c.key}>{c.label}</th>)}</tr></thead>
      <tbody>
        {data.slice().reverse().map((d, i) => (
          <tr key={d.week}><td>{i === 0 ? "This week" : weekOf(d.week)}</td>{columns.map((c) => <td key={c.key}>{num(c.get(d))}</td>)}</tr>
        ))}
      </tbody>
    </table>
  );
}
