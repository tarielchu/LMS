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

  // learner progress per course + courses to continue
  const progress = new Map<string, number>();
  let resume: { id: string; title: string; cover_color: string; total: number }[] = [];
  if (profile) {
    const [{ data: done }, { data: enr }] = await Promise.all([
      supabase.from("lesson_progress").select("lesson_id, lessons(course_id)").eq("user_id", profile.id)
        .returns<{ lesson_id: string; lessons: { course_id: string } }[]>(),
      supabase.from("enrollments").select("courses(id, title, cover_color, lessons(id))").eq("user_id", profile.id).is("completed_at", null)
        .returns<{ courses: { id: string; title: string; cover_color: string; lessons: { id: string }[] } }[]>(),
    ]);
    done?.forEach((d) => progress.set(d.lessons.course_id, (progress.get(d.lessons.course_id) ?? 0) + 1));
    resume = (enr ?? []).map((e) => ({ ...e.courses, total: e.courses.lessons.length })).slice(0, 3);
  }
  const href = (c: string) => `/?${new URLSearchParams({ ...(q && { q }), ...(c && { cat: c }) })}`;

  return (
    <>
      <section className="band hero">
        <div className="wrap hero-grid">
          <div>
            <h1>{profile ? `გამარჯობა, ${profile.full_name.split(" ")[0] || "მეგობარო"}!` : "ისწავლე შენს ტემპში"}</h1>
            <p>
              ონლაინ კურსები ფინანსებში, აღრიცხვასა და პროფესიულ უნარებში. ვიდეო-გაკვეთილები, ქვიზები,
              სერტიფიკატები და შენი პროგრესი ერთ სივრცეში.
            </p>
            {profile ? (
              <p><b style={{ color: "#fff" }}>{profile.streak_days}</b> დღიანი სერია · <b style={{ color: "#fff" }}>{profile.xp}</b> XP</p>
            ) : (
              <div className="row" style={{ marginTop: 18 }}>
                <Link href="/login?mode=register" className="btn acc">უფასო რეგისტრაცია</Link>
                <a href="#catalog" className="btn ghost" style={{ color: "#fff", borderColor: "#ffffff40" }}>კურსების ნახვა</a>
              </div>
            )}
          </div>
          <div className="feat" aria-hidden={false}>
            <div><b>▶</b><span>ვიდეო და საკითხავი გაკვეთილები შენთვის სასურველ დროს</span></div>
            <div><b>✓</b><span>ქვიზები და გამოცდები მყისიერი შედეგით</span></div>
            <div><b>★</b><span>XP, დონეები, მიღწევები და გადამოწმებადი სერტიფიკატი</span></div>
          </div>
        </div>
      </section>
      <section className="band" id="catalog">
        <div className="wrap">
          {resume.length > 0 && (
            <>
              <h2>გააგრძელე სწავლა</h2>
              <div className="cont">
                {resume.map((c) => {
                  const pct = Math.round((100 * (progress.get(c.id) ?? 0)) / (c.total || 1));
                  return (
                    <Link key={c.id} href={`/courses/${c.id}`} className="pane" style={{ padding: 14 }}>
                      <span className="sq" style={{ background: `linear-gradient(135deg, ${c.cover_color}, var(--navy))` }} />
                      <span style={{ flex: 1 }}>
                        <b>{c.title}</b>
                        <span className="pb a" style={{ display: "block", margin: "8px 0 4px" }}><i style={{ width: `${pct}%` }} /></span>
                        <span className="small muted">{pct}% გავლილია</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </>
          )}
          <div className="row" style={{ justifyContent: "space-between", marginBottom: 12 }}>
            <h2 style={{ margin: 0 }}>კურსების კატალოგი</h2>
            <form className="search" role="search">
              {cat && <input type="hidden" name="cat" value={cat} />}
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
              <input name="q" defaultValue={q} placeholder="მოძებნე კურსი" aria-label="ძიება" type="search" />
            </form>
          </div>
          <div className="chips">
            <Link href={href("")} className={`chip ${!cat ? "on" : ""}`}>ყველა</Link>
            {cats?.map((c) => (
              <Link key={c.id} href={href(String(c.id))} className={`chip ${cat === String(c.id) ? "on" : ""}`}>{c.name}</Link>
            ))}
          </div>
          <div className="grid">
            {courses?.map((c) => {
              const n = c.lessons.length || 1;
              const pct = Math.round((100 * (progress.get(c.id) ?? 0)) / n);
              return (
                <Link key={c.id} href={`/courses/${c.id}`} className="card">
                  <div className="cv" style={{ background: `linear-gradient(135deg, ${c.cover_color}, var(--navy))` }}>
                    <span>{c.categories?.name ?? "კურსი"}</span>
                  </div>
                  <div className="in">
                    <h3>{c.title}</h3>
                    <div className="meta">
                      {c.profiles?.full_name && <span>{c.profiles.full_name}</span>}
                      <span>{c.lessons.length} გაკვეთილი</span>
                      <span>{c.hours} სთ</span>
                      <span>{c.level}</span>
                      {c.source === "erp" && <span className="tag">ERP</span>}
                    </div>
                    {progress.has(c.id) && (
                      <div style={{ marginTop: "auto" }}>
                        <div className={`pb ${pct < 100 ? "a" : ""}`}>
                          <i style={{ width: `${pct}%` }} />
                        </div>
                        <span className="small muted">{pct === 100 ? "დასრულებულია ✓" : `${pct}% გავლილია`}</span>
                      </div>
                    )}
                  </div>
                </Link>
              );
            })}
          </div>
          {!courses?.length && (
            <div className="empty">
              <p style={{ fontSize: 18, fontWeight: 700, color: "var(--ink)" }}>{q || cat ? "ვერაფერი მოიძებნა" : "კურსები ჯერ არ არის"}</p>
              {(q || cat) && <Link href="/" className="btn ghost sm">ფილტრის გასუფთავება</Link>}
            </div>
          )}
        </div>
      </section>
    </>
  );
}
