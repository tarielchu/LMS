"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)" }}>რაღაც შეცდომა მოხდა</p>
        <button onClick={reset}>თავიდან ცდა</button>
      </div>
    </section>
  );
}
