"use client";

import { useState } from "react";

// A mark from 1 to 5 (a radio group) that submits with its form.
export default function Stars({ name, label, defaultValue = 0, required }: { name: string; label: string; defaultValue?: number; required?: boolean }) {
  const [v, setV] = useState(defaultValue);
  const [hover, setHover] = useState(0);
  return (
    <fieldset className="stars" onMouseLeave={() => setHover(0)}>
      <legend className="small" style={{ fontWeight: 600 }}>{label}</legend>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} onMouseEnter={() => setHover(n)} title={`${n}`}>
          <input type="radio" name={name} value={n} checked={v === n} onChange={() => setV(n)} required={required} />
          <span aria-hidden className={(hover || v) >= n ? "on" : ""}>{n}</span>
          <span className="sr">{n} ქულა 5-დან</span>
        </label>
      ))}
    </fieldset>
  );
}

export function StarRow({ value, size = 16 }: { value: number; size?: number }) {
  return (
    <span className="sqs" role="img" aria-label={`${value.toFixed(1)} / 5`}>
      {[1, 2, 3, 4, 5].map((n) => <i key={n} className={value >= n - 0.25 ? "d" : ""} style={{ width: size - 3, height: size - 3 }} />)}
    </span>
  );
}
