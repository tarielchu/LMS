"use client";

export default function Error({ reset }: { error: Error; reset: () => void }) {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p className="lead">რაღაც შეცდომა მოხდა</p>
        <button onClick={reset}>თავიდან ცდა</button>
      </div>
    </section>
  );
}
