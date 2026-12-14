import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import Icon from "@/components/Icon";
import { Cover, Ring } from "@/components/Bars";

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
        <Ring />
        <div className="wrap hello">
          <div className="row" style={{ gap: 20, flexWrap: "nowrap" }}>
            <div className="av" style={{ width: 84, height: 84, fontSize: 34, cursor: "default" }}>{(t.full_name || "ტ").slice(0, 1)}</div>
            <div>
              <p className="small">ტრენერი</p>
              <h1 style={{ margin: "2px 0 4px" }}>{t.full_name || "ტრენერი"}</h1>
              {t.headline && <p>{t.headline}</p>}
            </div>
          </div>
          <div className="glass" style={t.rating == null ? { gridTemplateColumns: "1fr 1fr" } : undefined}>
            {t.rating != null && <div><b>{Number(t.rating).toFixed(1)} <Icon n="star" size={20} style={{ display: "inline", color: "#f5b53d" }} /></b><span>{t.ratings} შეფასება</span></div>}
            <div><b>{t.learners}</b><span>მსმენელი</span></div>
            <div><b>{t.courses.length}</b><span>კურსი</span></div>
          </div>
        </div>
      </section>
      <section className="band">
        <div className="wrap two">
          <div className="pane"><h2>ტრენერის შესახებ</h2>{t.bio ? <p style={{ whiteSpace: "pre-wrap", maxWidth: "70ch" }}>{t.bio}</p> : <p className="muted">ბიოგრაფია ჯერ არ არის დამატებული.</p>}</div>
          <div className="pane">
            <h2>კურსები</h2>
            {t.courses.length ? (
              <div className="list">
                {t.courses.map((c) => (
                  <Link key={c.id} href={`/courses/${c.id}`}>
                    <Cover seed={c.id} color={c.cover_color} square />
                    <span className="grow"><b>{c.title}</b><span className="small muted" style={{ display: "block" }}>{c.hours} სთ · {c.level}</span></span>
                    <Icon n="right" size={18} />
                  </Link>
                ))}
              </div>
            ) : <p className="muted">გამოქვეყნებული კურსი ჯერ არ არის.</p>}
          </div>
        </div>
      </section>
    </>
  );
}
