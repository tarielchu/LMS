import Link from "next/link";

export default function NotFound() {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p className="mono" style={{ fontSize: 64, lineHeight: 1, margin: "0 0 10px" }}>404</p>
        <p className="lead">ასეთი გვერდი არ არის</p>
        <p>მისამართი შეიცვალა ან არასწორადაა აკრეფილი.</p>
        <Link href="/catalog" className="btn">კატალოგის გახსნა</Link>
      </div>
    </section>
  );
}
