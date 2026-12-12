import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { StarRow } from "@/components/Stars";

type T = { id: string; full_name: string; headline: string; bio: string; rating: number | null; ratings: number; learners: number;
  courses: { id: string; title: string; cover_color: string; hours: number; level: string }[] };

export default async function TrainerPublic({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("lms_trainer_public", { p_id: id });
  const t = data as T | null;
  if (!t) notFound();
  return (
    <>
      <section className="band hero">
        <div className="wrap row" style={{ gap: 24 }}>
          <div className="av" style={{ width: 96, height: 96, fontSize: 38, cursor: "default" }}>{(t.full_name || "ტ").slice(0, 1)}</div>
          <div style={{ flex: 1 }}>
            <p style={{ margin: 0 }}>ტრენერი</p>
            <h1 style={{ margin: "4px 0" }}>{t.full_name || "ტრენერი"}</h1>
            {t.headline && <p style={{ margin: 0 }}>{t.headline}</p>}
          </div>
          <div className="row" style={{ gap: 28 }}>
            {t.rating != null && <div><b style={{ fontSize: 32 }}>{t.rating}</b> <StarRow value={Number(t.rating)} /><div className="small">{t.ratings} შეფასება</div></div>}
            <div><b style={{ fontSize: 32 }}>{t.learners}</b><div className="small">მსმენელი</div></div>
            <div><b style={{ fontSize: 32 }}>{t.courses.length}</b><div className="small">კურსი</div></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two">
          <div className="pane"><h2>ჩემ შესახებ</h2><p style={{ whiteSpace: "pre-wrap" }}>{t.bio || "ტრენერს ბიოგრაფია ჯერ არ დაუმატებია."}</p></div>
          <div className="pane">
            <h2>კურსები</h2>
            {t.courses.map((c) => (
              <Link key={c.id} href={`/courses/${c.id}`} className="row" style={{ textDecoration: "none", padding: "10px 0", borderTop: "1px solid var(--line)" }}>
                <span className="sq" style={{ width: 40, height: 40, borderRadius: 10, background: `linear-gradient(135deg, ${c.cover_color}, var(--navy))`, flex: "none" }} />
                <span><b>{c.title}</b><div className="small muted">{c.hours} სთ · {c.level}</div></span>
              </Link>
            ))}
            {!t.courses.length && <p className="muted small">გამოქვეყნებული კურსი ჯერ არ არის.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
