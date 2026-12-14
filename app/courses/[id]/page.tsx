import Link from "next/link";
import { notFound } from "next/navigation";
import { getMe } from "@/lib/supabase/server";
import { KIND_LABEL, fmtDate, fmtSize } from "@/lib/format";
import { enroll } from "./actions";
import SubmitButton from "@/components/SubmitButton";
import Community from "./Community";
import { gcalUrl, tbilisi } from "@/lib/cal";

export default async function CoursePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, user, profile } = await getMe();
  const { data: course } = await supabase
    .from("courses")
    .select("id, title, description, hours, level, source, erp_closed_at, cover_color, published, trainer_id, categories(name), lessons(id, position, title, kind, duration_min, is_preview)")
    .eq("id", id)
    .order("position", { referencedTable: "lessons" })
    .single<{
      id: string; title: string; description: string; hours: number; level: string; source: string; erp_closed_at: string | null; cover_color: string; published: boolean; trainer_id: string | null;
      categories: { name: string } | null;
      lessons: { id: string; position: number; title: string; kind: string; duration_min: number; is_preview: boolean }[];
    }>();
  if (!course) notFound();
  const { data: trainer } = await supabase.rpc("lms_course_trainers").eq("course_id", id).maybeSingle<{ full_name: string }>();

  let enrolled = false;
  let completed: string | null = null;
  let done = new Set<string>();
  let cert: { code: string; issued_at: string } | null = null;
  let materials: { name: string; size_bytes: number; url: string }[] = [];
  if (user) {
    const [{ data: e }, { data: p }, { data: c }] = await Promise.all([
      supabase.from("enrollments").select("completed_at").eq("user_id", user.id).eq("course_id", id).maybeSingle(),
      supabase.from("lesson_progress").select("lesson_id").eq("user_id", user.id).in("lesson_id", course.lessons.map((l) => l.id)),
      supabase.from("certificates").select("code, issued_at").eq("user_id", user.id).eq("course_id", id).maybeSingle(),
    ]);
    enrolled = !!e;
    completed = e?.completed_at ?? null;
    done = new Set(p?.map((x) => x.lesson_id));
    cert = c;
    if (enrolled) {
      const { data: m } = await supabase.from("materials").select("name, size_bytes, storage_path").eq("course_id", id);
      materials = await Promise.all(
        (m ?? []).map(async (x) => {
          const { data } = await supabase.storage.from("materials").createSignedUrl(x.storage_path, 3600, { download: x.name });
          return { name: x.name, size_bytes: x.size_bytes, url: data?.signedUrl ?? "#" };
        }),
      );
    }
  }
  const pct = Math.round((100 * done.size) / (course.lessons.length || 1));
  const next = course.lessons.find((l) => !done.has(l.id)) ?? course.lessons[0];

  const { data: sessions } = await supabase.from("course_sessions").select("id, title, starts_at, duration_min, location").eq("course_id", id)
    .gte("starts_at", new Date(Date.now() - 3 * 3600e3).toISOString()).order("starts_at").limit(5);
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "https://emofa-lms.netlify.app";
  const isStaff = !!profile && (profile.role === "admin" || course.trainer_id === profile.id);
  const closed = !course.published && !isStaff; // taken out of the catalogue: the history stays, the lessons do not open
  const minutes = course.lessons.reduce((a, l) => a + l.duration_min, 0);

  return (
    <>
    <section className="banner" style={{ background: `linear-gradient(120deg, ${course.cover_color}, var(--navy) 75%)` }}>
      <div className="wrap">
        <Link href="/" className="small">← კატალოგი</Link>
        {course.categories && <div style={{ marginTop: 14 }}><span className="tag" style={{ background: "#ffffff22", color: "#fff" }}>{course.categories.name}</span></div>}
        <h1 style={{ marginTop: 10, maxWidth: "24ch" }}>{course.title}</h1>
        <div className="meta">
          {trainer?.full_name && <span>ტრენერი: <Link href={`/trainers/${course.trainer_id}`}>{trainer.full_name}</Link></span>}
          <span>{course.lessons.length} გაკვეთილი</span>
          <span>{course.hours} საათი</span>
          <span>{course.level}</span>
          {course.source === "erp" && <span>აკადემიის ტრენინგი</span>}
        </div>
        {enrolled && (
          <div style={{ maxWidth: 420, marginTop: 16 }}>
            <div className="pb a" style={{ background: "#ffffff26", height: 10 }}><i style={{ width: `${pct}%` }} /></div>
            <span className="small">{pct}% გავლილია · {done.size}/{course.lessons.length}</span>
          </div>
        )}
      </div>
    </section>
    <section className="band">
      <div className="wrap">
        <div className="two">
          <div className="pane">
            <h2>კურსის შესახებ</h2>
            <p style={{ whiteSpace: "pre-wrap" }}>{course.description || "აღწერა ჯერ არ არის."}</p>
            <div className="stats" style={{ margin: "18px 0" }}>
              <div className="stat"><b>{course.lessons.length}</b><span>გაკვეთილი</span></div>
              <div className="stat"><b>{minutes}</b><span>წუთი ჯამში</span></div>
              <div className="stat"><b>{course.lessons.filter((l) => l.kind === "quiz" || l.kind === "exam").length}</b><span>ქვიზი / გამოცდა</span></div>
            </div>
            {isStaff && !course.published && <div className="notice">კურსი მონახაზია: კატალოგში არ ჩანს.</div>}
            {closed ? (
              <div className="notice">{course.source !== "erp" || course.erp_closed_at ? "კურსი დროებით დახურულია. შენი პროგრესი შენახულია." : "ამ ტრენინგზე უკვე ჩარიცხული ხარ. ტრენერი მასალას ამზადებს და გაკვეთილები მალე გაიხსნება."}</div>
            ) : enrolled ? (
              next && <Link className="btn acc" href={`/courses/${id}/lessons/${next.id}`}>{pct === 100 ? "გაკვეთილების ნახვა" : done.size ? "გაგრძელება" : "დაწყება"}</Link>
            ) : isStaff ? (
              next && <Link className="btn acc" href={`/courses/${id}/lessons/${next.id}`}>გაკვეთილების ნახვა</Link>
            ) : (
              user ? (
                <form action={enroll.bind(null, id)}>
                  <SubmitButton className="acc">კურსზე ჩარიცხვა</SubmitButton>
                </form>
              ) : (
                <Link className="btn acc" href={`/login?next=/courses/${id}`}>შედი და ჩაირიცხე</Link>
              )
            )}
            {course.source === "erp" && enrolled && !closed && (
              <p className="small muted">{completed ? `ონლაინ ნაწილი დასრულებულია ${fmtDate(completed)}. ` : ""}ამ ტრენინგის სერტიფიკატს აკადემია გასცემს.</p>
            )}
            {cert && (
              <div className="notice">
                კურსი დასრულებულია {fmtDate(cert.issued_at)}.{" "}
                <Link href={`/verify/${cert.code}`}>სერტიფიკატი {cert.code}</Link>
              </div>
            )}
          </div>
          <aside style={{ display: "grid", gap: 18 }}>
            <div className="pane">
              <h3>პროგრამა</h3>
              <ul className="lessons">
                {course.lessons.map((l, i) => (
                  <li key={l.id}>
                    <Link href={(enrolled && !closed) || isStaff || (course.published && l.is_preview && l.kind !== "quiz" && l.kind !== "exam") ? `/courses/${id}/lessons/${l.id}` : `/courses/${id}`}>
                      <span className={`dot ${done.has(l.id) ? "d" : ""}`}>{done.has(l.id) ? "✓" : i + 1}</span>
                      <span>
                        {l.title}{!enrolled && l.is_preview && l.kind !== "quiz" && l.kind !== "exam" && <span className="tag" style={{ marginInlineStart: 6 }}>უფასო პრევიუ</span>}
                        <br />
                        <span className="small muted">{KIND_LABEL[l.kind]} · {l.duration_min} წთ</span>
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
              {!course.lessons.length && <p className="small muted">გაკვეთილები ჯერ არ არის დამატებული.</p>}
            </div>
            {!!sessions?.length && (
              <div className="pane">
                <h3>📅 შეხვედრები</h3>
                {sessions.map((x) => (
                  <div key={x.id} style={{ padding: "8px 0", borderTop: "1px solid var(--line)" }}>
                    <b>{x.title}</b>
                    <div className="small muted">{tbilisi(x.starts_at)} · {x.duration_min} წთ{x.location && ` · ${x.location}`}</div>
                    <div className="row" style={{ gap: 6, marginTop: 6 }}>
                      <a className="btn ghost sm" target="_blank" rel="noreferrer" href={gcalUrl({ ...x, course_title: course.title }, `${site}/courses/${id}`)}>+ Google კალენდარი</a>
                      <a className="btn ghost sm" href={`/sessions/${x.id}/ics`}>.ics</a>
                    </div>
                  </div>
                ))}
              </div>
            )}
            {enrolled && (
              <div className="pane">
                <h3>სასწავლო მასალები</h3>
                {materials.length ? (
                  <ul className="lessons">
                    {materials.map((m, i) => (
                      <li key={i}>
                        <a href={m.url}>{m.name} <span className="small muted">{fmtSize(m.size_bytes)}</span></a>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="small muted">ტრენერს მასალა ჯერ არ აუტვირთავს.</p>
                )}
              </div>
            )}
          </aside>
        </div>
        <Community supabase={supabase} courseId={id} userId={user?.id ?? null} canTalk={enrolled || isStaff} isStaff={isStaff} />
      </div>
    </section>
    </>
  );
}
