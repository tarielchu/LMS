import Link from "next/link";

export default function NotFound() {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p className="num" style={{ fontSize: 56, fontWeight: 800, margin: 0, color: "var(--link)" }}>404</p>
        <p className="lead">გვერდი ვერ მოიძებნა</p>
        <Link href="/catalog" className="btn">კატალოგში დაბრუნება</Link>
      </div>
    </section>
  );
}
