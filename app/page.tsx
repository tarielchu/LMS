import Link from "next/link";
import { getMe } from "@/lib/supabase/server";

type Course = {
  id: string;
  title: string;
  hours: number;
  level: string;
  cover_color: string;
  source: string;
  categories: { name: string } | null;
  profiles: { full_name: string } | null;
  lessons: { id: string }[];
};

export default async function Catalog({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; cat?: string }>;
}) {
  const { q = "", cat = "" } = await searchParams;
  const { supabase, profile } = await getMe();

  let query = supabase
    .from("courses")
    .select("id, title, hours, level, cover_color, source, categories(name), profiles!courses_trainer_id_fkey(full_name), lessons(id)")
    .eq("published", true)
    .order("created_at", { ascending: false });
  if (q) query = query.ilike("title", `%${q}%`);
  if (cat) query = query.eq("category_id", Number(cat));
  const [{ data: courses }, { data: cats }] = await Promise.all([
    query.returns<Course[]>(),
    supabase.from("categories").select("id, name").order("id"),
  ]);

  // learner progress per course
  const progress = new Map<string, number>();
  if (profile) {
    const { data: done } = await supabase
      .from("lesson_progress")
      .select("lesson_id, lessons(course_id)")
      .eq("user_id", profile.id)
      .returns<{ lesson_id: string; lessons: { course_id: string } }[]>();
    done?.forEach((d) => progress.set(d.lessons.course_id, (progress.get(d.lessons.course_id) ?? 0) + 1));
  }

  return (
    <>
      <section className="band hero">
        <div className="wrap">
          <h1>{profile ? `გამარჯობა, ${profile.full_name.split(" ")[0] || ""}!` : "ისწავლე შენს ტემპში"}</h1>
          <p>
            ონლაინ კურსები ფინანსებში, აღრიცხვასა და პროფესიულ უნარებში. ვიდეო-გაკვეთილები, ქვიზები,
            სერტიფიკატები და შენი პროგრესი ერთ სივრცეში.
          </p>
          {profile && (
            <p>
              <b>{profile.streak_days}</b> დღიანი სერია · <b>{profile.xp}</b> XP
            </p>
          )}
        </div>
      </section>
      <section className="band">
        <div className="wrap">
          <h2>კურსების კატალოგი</h2>
          <form className="row" style={{ margin: "16px 0 20px" }}>
            <input name="q" defaultValue={q} placeholder="მოძებნე კურსი" aria-label="ძიება" style={{ maxWidth: 340 }} />
            <select name="cat" defaultValue={cat} aria-label="კატეგორია" style={{ maxWidth: 240 }}>
              <option value="">ყველა კატეგორია</option>
              {cats?.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            <button type="submit">ძიება</button>
          </form>
          <div className="grid">
            {courses?.map((c) => {
              const n = c.lessons.length || 1;
              const pct = Math.round((100 * (progress.get(c.id) ?? 0)) / n);
              return (
                <Link key={c.id} href={`/courses/${c.id}`} className="card">
                  <div className="cv" style={{ background: `linear-gradient(135deg, ${c.cover_color}, #0b1f44)` }}>
                    <span>{c.categories?.name ?? "კურსი"}</span>
                  </div>
                  <div className="in">
                    <h3>{c.title}</h3>
                    <div className="meta">
                      <span>{c.profiles?.full_name}</span>
                      <span>{c.hours} სთ</span>
                      <span>{c.level}</span>
                      {c.source === "erp" && <span className="tag">ERP</span>}
                    </div>
                    {progress.has(c.id) && (
                      <>
                        <div className={`pb ${pct < 100 ? "a" : ""}`}>
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span className="small muted">{pct === 100 ? "დასრულებულია" : `${pct}% გავლილია`}</span>
                      </>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
          {!courses?.length && <p className="muted">კურსები ჯერ არ არის.</p>}
        </div>
      </section>
    </>
  );
}
