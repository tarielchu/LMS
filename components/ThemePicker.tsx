"use client";

import { useEffect, useState } from "react";

export const ACCENTS = [
  ["blue", "აკადემია", "#0c69b7", "#141f3d"],
  ["teal", "ფირუზი", "#0e8f7e", "#f59e0b"],
  ["violet", "იისფერი", "#6b4fd8", "#ec4899"],
  ["green", "მწვანე", "#2e7d32", "#ff7043"],
  ["rose", "ვარდისფერი", "#c2185b", "#f59e0b"],
  ["slate", "ნაცრისფერი", "#475569", "#0ea5e9"],
  ["amber", "ქარვისფერი", "#b45309", "#0e8f7e"],
] as const;
const MODES = [
  ["light", "ღია"],
  ["dark", "მუქი"],
  ["system", "ავტო"],
] as const;

// Runs before paint (inlined in <head>) so the saved theme never flashes.
export const themeInit = `try{var d=document.documentElement,t=localStorage.getItem("theme"),a=localStorage.getItem("accent");if(t&&t!=="system")d.dataset.theme=t;if(a&&a!=="blue")d.dataset.accent=a}catch(e){}`;

export default function ThemePicker() {
  const [mode, setMode] = useState("system");
  const [accent, setAccent] = useState("blue");
  useEffect(() => {
    setMode(localStorage.getItem("theme") ?? "system");
    setAccent(localStorage.getItem("accent") ?? "blue");
  }, []);
  const applyMode = (m: string) => {
    setMode(m);
    localStorage.setItem("theme", m);
    if (m === "system") delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = m;
  };
  const applyAccent = (a: string) => {
    setAccent(a);
    localStorage.setItem("accent", a);
    if (a === "blue") delete document.documentElement.dataset.accent;
    else document.documentElement.dataset.accent = a;
  };
  return (
    <details className="hd-menu">
      <summary className="icon-btn" aria-label="ფერები და თემა" title="ფერები და თემა">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden>
          <path d="M12 3a9 9 0 1 0 0 18c1.1 0 1.6-.9 1.2-1.8l-.4-.9c-.5-1 .2-2.3 1.4-2.3H17a4 4 0 0 0 4-4c0-5-4-9-9-9z" />
          <circle cx="7.5" cy="11" r="1.3" fill="currentColor" /><circle cx="10.5" cy="7" r="1.3" fill="currentColor" /><circle cx="15.5" cy="7.5" r="1.3" fill="currentColor" />
        </svg>
      </summary>
      <div className="pop" style={{ width: 260 }}>
        <b className="small">რეჟიმი</b>
        <div className="seg" style={{ marginTop: 8 }}>
          {MODES.map(([k, label]) => (
            <button key={k} type="button" className={mode === k ? "on" : ""} aria-pressed={mode === k} onClick={() => applyMode(k)}>{label}</button>
          ))}
        </div>
        <b className="small" style={{ display: "block", marginTop: 14 }}>ფერი</b>
        <div className="sw">
          {ACCENTS.map(([k, label, c1, c2]) => (
            <button key={k} type="button" title={label} aria-label={label} aria-pressed={accent === k}
              className={accent === k ? "on" : ""} style={{ background: c1 }} onClick={() => applyAccent(k)}>
              <i style={{ background: c2 }} />
            </button>
          ))}
        </div>
      </div>
    </details>
  );
}
