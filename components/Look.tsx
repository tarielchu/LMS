"use client";

import { useEffect, useSyncExternalStore, type CSSProperties } from "react";
import { INKS, PAPERS, PLAIN, type Look } from "@/lib/look";

declare global {
  interface Window { __look?: (l: Partial<Look>) => void; __lookNow?: Partial<Look> }
}

// one look for the whole page: the panel stands in the header and in the profile
let now: Look | null = null, uid: string | null = null, timer = 0;
const subs = new Set<() => void>();
const current = () => (now ??= { ...PLAIN, ...Object.fromEntries(Object.entries(window.__lookNow ?? {}).filter(([, v]) => v != null)) });
const useLook = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, current, () => PLAIN);

function show(l: Look) {
  now = l;
  window.__look?.(l);
  localStorage.setItem("look", JSON.stringify(l));
  // the strip around the page in a phone's browser
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", getComputedStyle(document.body).backgroundColor);
  subs.forEach((f) => f());
}

function set(change: Partial<Look>) {
  show({ ...current(), ...change, at: Date.now() });
  if (!uid) return;
  // the account remembers the last choice; if it cannot be reached, the device still does
  clearTimeout(timer);
  timer = window.setTimeout(async () => {
    const { createClient } = await import("@/lib/supabase/client");
    await createClient().auth.updateUser({ data: { look: current() } }).catch(() => {});
  }, 900);
}

function Seg<T extends string>({ label, value, list, pick }: { label: string; value: T; list: readonly (readonly [T, string])[]; pick: (v: T) => void }) {
  return (
    <div role="group" aria-label={label}>
      <b className="small">{label}</b>
      <div className="seg">
        {list.map(([k, text]) => <button key={k} type="button" className={value === k ? "on" : ""} aria-pressed={value === k} onClick={() => pick(k)}>{text}</button>)}
      </div>
    </div>
  );
}

function Slide({ label, value, max, step, track, pick }: { label: string; value: number; max: number; step: number; track: string; pick: (v: number) => void }) {
  return (
    <label className="slide">
      {label}
      <input type="range" min={0} max={max} step={step} value={value} onChange={(e) => pick(Number(e.target.value))} style={{ "--track": track } as CSSProperties} />
    </label>
  );
}

const ring = (l: number, c: number) => `linear-gradient(90deg,${Array.from({ length: 13 }, (_, i) => `oklch(${l} ${c} ${i * 30})`).join(",")})`;

export function LookPanel() {
  const l = useLook();
  return (
    <div className="look">
      <Seg label="რეჟიმი" value={l.mode} list={[["light", "ღია"], ["dark", "მუქი"], ["system", "ავტო"]]} pick={(mode) => set({ mode })} />
      <div role="group" aria-label="თემა">
        <b className="small">თემა</b>
        <div className="papers">
          {PAPERS.map(([k, label]) => (
            <button key={k} type="button" className={l.paper === k ? "on" : ""} aria-pressed={l.paper === k} onClick={() => set({ paper: k })}>
              <span data-paper={k} aria-hidden><i /><i /></span>{label}
            </button>
          ))}
        </div>
        {l.paper === "own" && (
          <>
            <Slide label="თემის ფერი" value={l.hue} max={360} step={5} track={ring(0.8, 0.09)} pick={(hue) => set({ hue })} />
            <Slide label="ფერის სიძლიერე" value={l.power} max={1.5} step={0.1} track={`linear-gradient(90deg,oklch(.92 0 0),oklch(.82 .08 ${l.hue}))`} pick={(power) => set({ power })} />
          </>
        )}
      </div>
      <div role="group" aria-label="გამოკვეთის ფერი">
        <b className="small">გამოკვეთის ფერი</b>
        <div className="inks">
          <button type="button" className={l.ink === "theme" ? "on own" : "own"} aria-pressed={l.ink === "theme"} onClick={() => set({ ink: "theme" })}>თემის</button>
          {INKS.map(([k, label]) => (
            <button key={k} type="button" data-ink={k} title={label} aria-label={label} className={l.ink === k ? "on" : ""} aria-pressed={l.ink === k} onClick={() => set({ ink: k })} />
          ))}
        </div>
        {l.ink === "own" && <Slide label="საკუთარი ფერი" value={l.inkHue} max={360} step={5} track={ring(0.6, 0.13)} pick={(inkHue) => set({ inkHue })} />}
      </div>
      <Seg label="ტექსტის ზომა" value={l.size} list={[["m", "საშუალო"], ["l", "დიდი"], ["xl", "უდიდესი"]]} pick={(size) => set({ size })} />
      <Seg label="კუთხეები" value={l.round ? "r" : "s"} list={[["s", "სწორი"], ["r", "მომრგვალებული"]]} pick={(v) => set({ round: v === "r" })} />
      <Seg label="სათაურები" value={l.bold ? "b" : "t"} list={[["t", "თხელი"], ["b", "სქელი"]]} pick={(v) => set({ bold: v === "b" })} />
      <button type="button" className="linkbtn" onClick={() => set({ ...PLAIN })}>საწყისი იერის დაბრუნება</button>
    </div>
  );
}

// The button in the header. „me“ and „saved“ come with the page: who is signed in, and the look their account remembers.
export default function LookMenu({ me, saved }: { me: string | null; saved: Partial<Look> | null }) {
  useEffect(() => {
    uid = me;
    if (!me) return;
    const last = localStorage.getItem("look-user");
    localStorage.setItem("look-user", me);
    // a shared computer: the account's own look, or the plain one, but not what the last person left
    if (saved ? last !== me || (saved.at ?? 0) > current().at : last && last !== me) show({ ...PLAIN, ...saved });
  }, [me, saved]);
  return (
    <details className="hd-menu">
      <summary className="icon-btn" aria-label="გარეგნობა: თემები და ფერები" title="გარეგნობა: თემები და ფერები">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
          <path d="M12 3.5a8.5 8.5 0 1 0 0 17c1.5 0 2.1-.9 2.1-1.9 0-1.3-1-1.7-1-2.8 0-1 .8-1.6 1.9-1.6h2.2c2 0 3.3-1.4 3.3-3.4C20.5 6.5 16.7 3.5 12 3.500z" />
          <path d="M7.6 12.4v.1M9.300 8.300v.1M13.700 7.200v.1M17 10v.1" strokeWidth="2.6" />
        </svg>
      </summary>
      <div className="pop look-pop"><LookPanel /></div>
    </details>
  );
}
