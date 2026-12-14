"use client";

import { useState } from "react";

// Accessible 1–5 star input (radio group) that submits with its form.
export default function Stars({ name, label, defaultValue = 0, required }: { name: string; label: string; defaultValue?: number; required?: boolean }) {
  const [v, setV] = useState(defaultValue);
  const [hover, setHover] = useState(0);
  return (
    <fieldset className="stars" onMouseLeave={() => setHover(0)}>
      <legend className="small" style={{ fontWeight: 600 }}>{label}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} onMouseEnter={() => setHover(n)} title={`${n}`}>
          <input type="radio" name={name} value={n} checked={v === n} onChange={() => setV(n)} required={required} />
          <span aria-hidden className={(hover || v) >= n ? "on" : ""}>★</span>
          <span className="sr">{n} ვარსკვლავი</span>
        </label>
      ))}
    </fieldset>
  );
}

export function StarRow({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span aria-label={`${value.toFixed(1)} / 5`} style={{ fontSize: size, letterSpacing: 1 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} style={{ color: value >= n - 0.25 ? "#e79a12" : "color-mix(in srgb, var(--mute) 35%, var(--card))" }}>★</span>
      ))}
    </span>
  );
}
