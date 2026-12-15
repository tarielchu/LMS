import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Icon from "@/components/Icon";
import { Courses } from "@/components/Register";

type T = { id: string; full_name: string; headline: string; bio: string; rating: number | null; ratings: number; learners: number;
  courses: { id: string; title: string; hours: number; level: string }[] };

export default async function TrainerPublic({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.rpc("lms_trainer_public", { p_id: id });
  const t = data as T | null;
  if (!t) notFound();
  return (
    <>
      <section className="band page-top">
        <div className="wrap">
          <Link href="/catalog" className="back"><Icon n="left" size={18} />კატალოგი</Link>
          <p className="muted" style={{ margin: "14px 0 0" }}>ტრენერი</p>
          <h1 style={{ margin: "2px 0 0" }}>{t.full_name || "ტრენერი"}</h1>
          {t.headline && <p className="lead" style={{ margin: "12px 0 0" }}>{t.headline}</p>}
          <dl className="facts">
            <div><dt>ტრენინგები</dt><dd>{t.courses.length}</dd></div>
            <div><dt>მონაწილეები</dt><dd>{t.learners}</dd></div>
            {t.rating != null && <div><dt>შეფასება</dt><dd>{Number(t.rating).toFixed(1)} / 5 <span className="muted" style={{ fontWeight: 400 }}>({t.ratings})</span></dd></div>}
          </dl>
        </div>
      </section>
      <section className="band sheet">
        <div className="wrap stack" style={{ gap: 48 }}>
          <div><h2>ტრენერის შესახებ</h2>{t.bio ? <p style={{ whiteSpace: "pre-wrap", maxWidth: "68ch", margin: 0 }}>{t.bio}</p> : <p className="muted" style={{ margin: 0 }}>ბიოგრაფია ჯერ არ არის დამატებული.</p>}</div>
          <div>
            <div className="sec-head"><h2 className="title">ტრენერის კურსები</h2></div>
            {t.courses.length ? <Courses items={t.courses} /> : <p className="muted">გამოქვეყნებული კურსი ჯერ არ არის.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
