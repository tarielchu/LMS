import Link from "next/link";

// Also what a signed-in person sees for an academy's training they are not on the list of.
export default function CourseNotFound() {
  return (
    <section className="band">
      <div className="wrap empty" style={{ maxWidth: 560 }}>
        <p className="lead">კურსი ვერ მოიძებნა ან მხოლოდ თავისი ჯგუფისთვისაა</p>
        <p>თუ აკადემიის ტრენინგზე ხართ ჩაწერილი, შედით იმ ელფოსტით, რომელიც აკადემიას მიეცით. თუ ელფოსტა შეიცვალა, მიმართეთ ტრენინგის კოორდინატორს.</p>
        <Link href="/catalog" className="btn">კატალოგზე დაბრუნება</Link>
      </div>
    </section>
  );
}
