import Link from "next/link";

// Also what a signed-in person sees for an academy's training they are not on the list of.
export default function CourseNotFound() {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)" }}>კურსი ვერ მოიძებნა ან მხოლოდ თავისი ჯგუფისთვისაა</p>
        <p>თუ აკადემიის ტრენინგზე ხარ ჩაწერილი, შედი იმ ელფოსტით, რომელიც აკადემიას მიეცი. თუ ელფოსტა შეიცვალა, მიმართე ტრენინგის კოორდინატორს.</p>
        <Link href="/" className="btn">კატალოგზე დაბრუნება</Link>
      </div>
    </section>
  );
}
