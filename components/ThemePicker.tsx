"use client";

import { useEffect, useState } from "react";

// The register keeps one ink; a person may choose the paper it is written on.
const PAPERS = [
  ["salmon", "ვარდისფერი", "#f3dccf"],
  ["cream", "კრემისფერი", "#efe4c9"],
  ["grey", "ნაცრისფერი", "#dcdfdd"],
  ["white", "თეთრი", "#efeeeb"],
] as const;
const MODES = [
  ["light", "ღია"],
  ["dark", "მუქი"],
  ["system", "ავტო"],
] as const;

// Runs before paint (inlined in <head>) so the saved theme never flashes.
export const themeInit = `try{var d=document.documentElement,t=localStorage.getItem("theme"),p=localStorage.getItem("paper");if(t&&t!=="system")d.dataset.theme=t;if(p&&p!=="salmon")d.dataset.paper=p}catch(e){}`;

export default function ThemePicker() {
  const [mode, setMode] = useState("system");
  const [paper, setPaper] = useState("salmon");
  useEffect(() => {
    setMode(localStorage.getItem("theme") ?? "system");
    setPaper(localStorage.getItem("paper") ?? "salmon");
  }, []);
  const apply = (key: "theme" | "paper", v: string, plain: string) => {
    localStorage.setItem(key, v);
    if (v === plain) delete document.documentElement.dataset[key];
    else document.documentElement.dataset[key] = v;
  };
  return (
    <details className="hd-menu">
      <summary className="icon-btn" aria-label="ქაღალდი და რეჟიმი" title="ქაღალდი და რეჟიმი">
        <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden><rect x="1" y="1" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="2" /><rect x="11" y="1" width="10" height="20" fill="currentColor" /></svg>
      </summary>
      <div className="pop" style={{ width: 276 }}>
        <b className="small">რეჟიმი</b>
        <div className="seg" style={{ marginTop: 8 }}>
          {MODES.map(([k, label]) => (
            <button key={k} type="button" className={mode === k ? "on" : ""} aria-pressed={mode === k} onClick={() => { setMode(k); apply("theme", k, "system"); }}>{label}</button>
          ))}
        </div>
        <b className="small" style={{ display: "block", marginTop: 16 }}>ქაღალდი ღია რეჟიმში</b>
        <div className="sw">
          {PAPERS.map(([k, label, c]) => (
            <button key={k} type="button" title={label} aria-label={label} aria-pressed={paper === k} className={paper === k ? "on" : ""} style={{ background: c }}
              onClick={() => { setPaper(k); apply("paper", k, "salmon"); }} />
          ))}
        </div>
      </div>
    </details>
  );
}
