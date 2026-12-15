// One thin line is one hour, five to a group, the way hours are counted by hand. The same drawing everywhere: the register, a learner's record, the certificate.

export default function Tally({ n, size, tone }: { n: number; size?: "m" | "l"; tone?: "wait" | "ok" }) {
  const h = n > 0 ? Math.max(1, Math.round(n)) : 0, rest = h % 5;
  return (
    <span className={["tally", size, tone].filter(Boolean).join(" ")} aria-hidden>
      {Array.from({ length: Math.floor(h / 5) }, (_, i) => <i key={i} />)}
      {rest > 0 && <i style={{ width: `calc(var(--s)*${rest * 2 - 1})` }} />}
    </span>
  );
}

// a square for each lesson, filled when it is done
export function Squares({ total, done }: { total: number; done: number }) {
  const n = Math.max(0, total), label = `დასრულებულია ${done} გაკვეთილი ${total}-დან`;
  if (n > 24) return <span className="pb" role="img" aria-label={label} style={{ display: "block", width: 160 }}><i style={{ width: `${(100 * done) / n}%` }} /></span>;
  return <span className="sqs" role="img" aria-label={label}>{Array.from({ length: n }, (_, i) => <i key={i} className={i < done ? "d" : ""} />)}</span>;
}

export const sumHours = (xs: { hours: number }[]) => Math.round(10 * xs.reduce((a, x) => a + Number(x.hours || 0), 0)) / 10;
