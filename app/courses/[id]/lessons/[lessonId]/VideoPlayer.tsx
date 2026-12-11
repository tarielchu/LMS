"use client";

import { useEffect, useRef, useState } from "react";

const SPEEDS = [0.75, 1, 1.25, 1.5, 2];

// Native player plus: speed buttons, resume from last position, completion callback.
export default function VideoPlayer({ src, lessonId, onEnded }: { src: string; lessonId: string; onEnded?: () => void }) {
  const v = useRef<HTMLVideoElement>(null);
  const [speed, setSpeed] = useState(1);
  const [resumed, setResumed] = useState<number | null>(null);
  const key = `vpos:${lessonId}`;
  useEffect(() => {
    const el = v.current;
    if (!el) return;
    const saved = Number(localStorage.getItem(key) || 0);
    const s = Number(localStorage.getItem("vspeed") || 1);
    const onMeta = () => {
      if (saved > 5 && saved < el.duration - 5) { el.currentTime = saved; setResumed(saved); }
      el.playbackRate = s; setSpeed(s);
    };
    let last = 0;
    const onTime = () => { if (Math.abs(el.currentTime - last) > 3) { last = el.currentTime; localStorage.setItem(key, String(Math.floor(el.currentTime))); } };
    const onEnd = () => { localStorage.removeItem(key); onEnded?.(); };
    el.addEventListener("loadedmetadata", onMeta);
    el.addEventListener("timeupdate", onTime);
    el.addEventListener("ended", onEnd);
    return () => { el.removeEventListener("loadedmetadata", onMeta); el.removeEventListener("timeupdate", onTime); el.removeEventListener("ended", onEnd); };
  }, [key, onEnded]);
  const setRate = (s: number) => { setSpeed(s); localStorage.setItem("vspeed", String(s)); if (v.current) v.current.playbackRate = s; };
  const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
  return (
    <div>
      <div className="player"><video ref={v} src={src} controls playsInline preload="metadata" /></div>
      <div className="row small" style={{ justifyContent: "space-between", marginTop: 8 }}>
        <div className="seg" style={{ gridTemplateColumns: `repeat(${SPEEDS.length},auto)`, padding: 3 }} role="group" aria-label="სიჩქარე">
          {SPEEDS.map((s) => <button key={s} type="button" className={speed === s ? "on" : ""} aria-pressed={speed === s} onClick={() => setRate(s)}>{s}×</button>)}
        </div>
        {resumed != null && <span className="muted">გაგრძელდა {mmss(resumed)}-დან</span>}
      </div>
    </div>
  );
}
