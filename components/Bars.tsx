// The academy's emblem is a ring of horizontal bars, thin at the top and the bottom and thick in the middle.
// The same bars draw a course's cover (their lengths come from its id, so each has its own) and the ring on a navy strip.

function seeded(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
    return (h >>> 0) / 4294967296;
  };
}
const f = (x: number) => Math.round(x * 100) / 100; // the same text on the server and in the browser

export function Cover({ seed, color, label, square = false }: { seed: string; color: string; label?: string | null; square?: boolean }) {
  const r = seeded(seed), N = square ? 7 : 11, W = square ? 52 : 320, H = square ? 52 : 116;
  const a = r() * 6.28, b = 0.5 + r() * 0.9, c = r() * 6.28, big = 0.3 + r() * 0.25;
  const rows = Array.from({ length: N }, (_, i) => {
    const t = (i + 0.5) / N, mid = Math.sin(Math.PI * t), thick = (H / N) * (0.2 + 0.52 * mid);
    const len = W * Math.min(0.95, Math.max(0.12, big + 0.24 * Math.sin(a + i * b) + 0.12 * Math.sin(c + i * 1.7)));
    return { x: f(W - len), y: f(H * t - thick / 2), w: f(len + 4), h: f(thick), o: f(0.14 + 0.32 * mid) };
  });
  const base = /^#[0-9a-f]{3,8}$/i.test(color) ? color : "#0c69b7";
  return (
    <span className={square ? "cv sq" : "cv"} style={{ background: `color-mix(in srgb, ${base} 78%, #0d1734)` }}>
      <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="xMaxYMid slice" aria-hidden>
        {rows.map((x, i) => <rect key={i} x={x.x} y={x.y} width={x.w} height={x.h} fill="#fff" opacity={x.o} />)}
      </svg>
      {label && <span>{label}</span>}
    </span>
  );
}

// the ring, large, at the end of a navy strip
export function Ring() {
  const N = 23, R = 300, IN = 218;
  return (
    <svg className="bars-bg" viewBox="0 0 760 600" preserveAspectRatio="xMaxYMid slice" aria-hidden>
      {Array.from({ length: N }, (_, i) => {
        const t = (i + 0.5) / N, y = 600 * t, dy = y - R, mid = Math.sin(Math.PI * t);
        const outer = Math.sqrt(Math.max(0, R * R - dy * dy)), inner = 0.94 * Math.sqrt(Math.max(0, IN * IN - dy * dy)), h = 4 + 13 * mid;
        return (
          <g key={i} className="rb" style={{ animationDelay: `${i * 45}ms` }} fill="currentColor" opacity={f(0.1 + 0.26 * mid)}>
            <rect x={f(440 - outer)} y={f(y - h / 2)} width={f(outer - inner)} height={f(h)} />
            <rect x={f(440 + inner)} y={f(y - h / 2)} width={f(outer - inner)} height={f(h)} />
          </g>
        );
      })}
    </svg>
  );
}

// one bar for each lesson: done, the next one, the rest
export function Path({ total, done }: { total: number; done: number }) {
  const n = Math.max(1, total);
  const label = `გავლილია ${done} გაკვეთილი ${total}-დან`;
  if (n > 40) return <div className="pb" role="img" aria-label={label}><i style={{ width: `${(100 * done) / n}%` }} /></div>;
  return (
    <div className={`path ${done >= n ? "full" : ""}`} role="img" aria-label={label}>
      {Array.from({ length: n }, (_, i) => <i key={i} className={i < done ? "d" : i === done ? "n" : ""} />)}
    </div>
  );
}
