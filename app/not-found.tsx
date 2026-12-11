import Link from "next/link";

export default function NotFound() {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p style={{ fontSize: 56, fontWeight: 800, margin: 0, color: "var(--blue)" }}>404</p>
        <p style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)" }}>გვერდი ვერ მოიძებნა</p>
        <Link href="/" className="btn">კატალოგზე დაბრუნება</Link>
      </div>
    </section>
  );
}
