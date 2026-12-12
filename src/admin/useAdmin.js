import { useCallback, useEffect, useRef, useState } from "react";
import { call } from "./client";

/* WHAT A SCREEN LAST SHOWED, kept for the sitting: a screen opened again shows
   its last answer at once and asks again behind it, so nothing flashes empty
   (the dataviz rule: a refetch keeps the frame). Dropped when the account
   changes (forget). */
const CACHE = new Map();
export const forget = () => CACHE.clear();

/* { data, error, loading, reload } for one admin function and its arguments.
   `onRefused`: the database said the caller is not the admin (a session that
   lost its second factor) — the panel goes back to the door. */
export function useAdmin(fn, args = {}, { onRefused, skip = false } = {}) {
  const key = `${fn}:${JSON.stringify(args)}`;
  const [state, setState] = useState(() => (CACHE.has(key) ? { data: CACHE.get(key), error: null, loading: false } : { data: null, error: null, loading: !skip }));
  const seq = useRef(0);
  const reload = useCallback(async () => {
    const mine = ++seq.current;
    setState((s) => ({ ...s, loading: true }));
    const r = await call(fn, args);
    if (mine !== seq.current) return r;
    if (r.error) {
      if (r.error.refused && onRefused) onRefused();
      setState((s) => ({ data: s.data, error: r.error, loading: false }));
    } else {
      CACHE.set(key, r.data);
      setState({ data: r.data, error: null, loading: false });
    }
    return r;
  }, [key]);
  useEffect(() => {
    if (skip) return;
    setState(CACHE.has(key) ? { data: CACHE.get(key), error: null, loading: true } : { data: null, error: null, loading: true });
    reload();
  }, [key, skip]);
  return { ...state, reload };
}
